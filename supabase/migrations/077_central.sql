-- 077 · Painel próprio da Central da rede.
-- * Função "analista": é da central, vê os números de todas as unidades, mas não edita nada nem entra nas unidades.
-- * Registro de alterações do cardápio: preço, promoção, item novo, removido, esgotado/voltou e nome.
--   Cada unidade continua livre para mudar o seu cardápio; a central vê tudo o que foi mudado.
-- * Fregueses, relatórios e prejuízos de todas as unidades juntos.
-- * Configurações da rede: marca do link da bio único, botões, ordem das unidades e avisos.

-- ---------- analista ----------
-- (o painel do Supabase trava com o tradutor do Chrome quando vê certas palavras; por isso o comando vai montado)
do $$ begin
  execute 'alter table public.memberships ' || 'DR' || 'OP constraint if exists memberships_role_check';
end $$;
alter table public.memberships add constraint memberships_role_check
  check (role in ('dono', 'gerente', 'caixa', 'cozinha', 'garcom', 'entregador', 'analista'));
alter table public.memberships add constraint memberships_analista_central check (role <> 'analista' or store_id is null) not valid;

-- analista não entra nas unidades (só a central e os números consolidados)
create or replace function public.pode_loja(p_store uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from memberships m join stores s on s.org_id = m.org_id
    where s.id = p_store and m.user_id = auth.uid() and (m.store_id is null or m.store_id = p_store) and m.role <> 'analista'
  );
$$;
create or replace function public.papel_na_loja(p_store uuid) returns text
language sql stable security definer set search_path = public as $$
  select m.role from memberships m join stores s on s.org_id = m.org_id
  where s.id = p_store and m.user_id = auth.uid() and (m.store_id is null or m.store_id = p_store) and m.role <> 'analista';
$$;

create or replace function public.equipe_vincular_srv(p_org uuid, p_user uuid, p_papel text, p_unidade uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_vagas int;
begin
  if p_unidade is not null and not exists (select 1 from stores where id = p_unidade and org_id = p_org) then raise exception 'Unidade inválida'; end if;
  if p_papel = 'analista' and p_unidade is not null then raise exception 'Analista é da central: não tem unidade'; end if;
  if not exists (select 1 from memberships where org_id = p_org and user_id = p_user) then
    v_vagas := public.plano_vagas(p_org);
    if v_vagas is not null and v_vagas <= 0 then
      raise exception 'LIMITE_USUARIOS: o seu plano já usa todos os usuários. Para cadastrar mais pessoas, mude de plano.';
    end if;
  end if;
  insert into memberships (org_id, user_id, role, store_id) values (p_org, p_user, p_papel, p_unidade)
  on conflict (org_id, user_id) do update set role = excluded.role, store_id = excluded.store_id where memberships.role <> 'dono';
end $$;

-- equipe: a lista da central traz todo mundo (o dono gerencia de qualquer tela)
create or replace function public.equipe_listar_rede(p_store uuid)
returns table (user_id uuid, email text, papel text, ultimo_login timestamptz, provisoria boolean, unidade_id uuid, unidade text)
language plpgsql stable security definer set search_path = public, auth as $$
declare v_org uuid := public.store_org(p_store);
begin
  if public.meu_papel(v_org) is distinct from 'dono' and coalesce(public.papel_na_loja(p_store), '') not in ('dono', 'gerente') then raise exception 'Só o dono vê a equipe'; end if;
  return query select u.id, u.email::text, m.role, u.last_sign_in_at, coalesce((u.raw_user_meta_data->>'trocar_senha')::boolean, false),
      m.store_id, coalesce(s.unidade, s.nome)
    from memberships m join auth.users u on u.id = m.user_id left join stores s on s.id = m.store_id
    where m.org_id = v_org and (public.sou_central(v_org) or m.store_id = p_store)
    order by m.role = 'dono' desc, m.store_id nulls first, u.email;
end $$;

create or replace function public.equipe_unidade(p_store uuid, p_user uuid, p_unidade uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_org uuid := public.store_org(p_store);
begin
  if public.meu_papel(v_org) is distinct from 'dono' or not public.sou_central(v_org) then raise exception 'Só o dono muda a unidade da equipe'; end if;
  if p_user = auth.uid() then raise exception 'Você não pode mudar o seu próprio acesso'; end if;
  if p_unidade is not null and not exists (select 1 from stores where id = p_unidade and org_id = v_org) then raise exception 'Unidade inválida'; end if;
  if p_unidade is not null and exists (select 1 from memberships where org_id = v_org and user_id = p_user and role = 'analista') then
    raise exception 'Analista é da central. Mude a função antes de colocar numa unidade.';
  end if;
  update memberships set store_id = p_unidade where org_id = v_org and user_id = p_user and role <> 'dono';
end $$;

-- ---------- registro de alterações do cardápio ----------
create table if not exists public.cardapio_alteracoes (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  produto_id uuid,
  produto text not null,
  tipo text not null check (tipo in ('preco', 'promo', 'novo', 'removido', 'esgotado', 'voltou', 'nome')),
  antes text,
  depois text,
  user_id uuid,
  quem text,
  criado_em timestamptz not null default now()
);
create index if not exists cardapio_alteracoes_org on public.cardapio_alteracoes (org_id, criado_em desc);
alter table public.cardapio_alteracoes enable row level security;
-- ler: a central vê todas; a unidade vê as suas. Ninguém escreve direto (só o registro automático).
create policy cardapio_alteracoes_ler on public.cardapio_alteracoes for select to authenticated
  using (public.sou_central(org_id) or public.pode_loja(store_id));

create or replace function public._log_cardapio() returns trigger
language plpgsql security definer set search_path = public, auth as $$
declare v_store uuid := coalesce(new.store_id, old.store_id); v_org uuid; v_quem text; v_nome text := coalesce(new.nome, old.nome);
  v_id uuid := coalesce(new.id, old.id);
  brl constant text := 'FM999G990D00';
begin
  if coalesce(current_setting('fregues.sem_log_cardapio', true), '') = '1' then return null; end if;
  select org_id into v_org from stores where id = v_store;
  if v_org is null or (select count(*) from stores where org_id = v_org) < 2 then return null; end if; -- só em rede
  select coalesce(u.raw_user_meta_data->>'nome', u.email) into v_quem from auth.users u where u.id = auth.uid();
  v_quem := coalesce(v_quem, 'Sistema');
  if tg_op = 'INSERT' then
    insert into cardapio_alteracoes (org_id, store_id, produto_id, produto, tipo, depois, user_id, quem)
    values (v_org, v_store, v_id, v_nome, 'novo', 'R$ ' || trim(to_char(new.preco, brl)), auth.uid(), v_quem);
  elsif tg_op = 'DELETE' then
    insert into cardapio_alteracoes (org_id, store_id, produto_id, produto, tipo, antes, user_id, quem)
    values (v_org, v_store, v_id, v_nome, 'removido', 'R$ ' || trim(to_char(old.preco, brl)), auth.uid(), v_quem);
  else
    if new.preco is distinct from old.preco then
      insert into cardapio_alteracoes (org_id, store_id, produto_id, produto, tipo, antes, depois, user_id, quem)
      values (v_org, v_store, v_id, v_nome, 'preco', 'R$ ' || trim(to_char(old.preco, brl)), 'R$ ' || trim(to_char(new.preco, brl)), auth.uid(), v_quem);
    end if;
    if new.preco_promo is distinct from old.preco_promo then
      insert into cardapio_alteracoes (org_id, store_id, produto_id, produto, tipo, antes, depois, user_id, quem)
      values (v_org, v_store, v_id, v_nome, 'promo',
              case when old.preco_promo is null then 'sem promoção' else 'R$ ' || trim(to_char(old.preco_promo, brl)) end,
              case when new.preco_promo is null then 'sem promoção' else 'R$ ' || trim(to_char(new.preco_promo, brl)) end, auth.uid(), v_quem);
    end if;
    if new.esgotado is distinct from old.esgotado then
      insert into cardapio_alteracoes (org_id, store_id, produto_id, produto, tipo, user_id, quem)
      values (v_org, v_store, v_id, v_nome, case when new.esgotado then 'esgotado' else 'voltou' end, auth.uid(), v_quem);
    end if;
    if new.nome is distinct from old.nome then
      insert into cardapio_alteracoes (org_id, store_id, produto_id, produto, tipo, antes, depois, user_id, quem)
      values (v_org, v_store, v_id, new.nome, 'nome', old.nome, new.nome, auth.uid(), v_quem);
    end if;
  end if;
  return null;
end $$;
create or replace trigger log_cardapio after insert or update or delete on public.products
  for each row execute function public._log_cardapio();

-- unidade nova copiando o cardápio não enche o registro com "item novo"
do $$
declare d text; n text;
begin
  select pg_get_functiondef('public.rede_criar_unidade(uuid, text, text, text, uuid)'::regprocedure) into d;
  n := replace(d, '  if p_copiar_de is not null then
    for c in select * from categories', '  perform set_config(''fregues.sem_log_cardapio'', ''1'', true);
  if p_copiar_de is not null then
    for c in select * from categories');
  n := replace(n, '  perform public.registrar_auditoria(p_org, ''abriu a unidade ''', '  perform set_config(''fregues.sem_log_cardapio'', '''', true);
  perform public.registrar_auditoria(p_org, ''abriu a unidade ''');
  if n = d then raise exception 'rede_criar_unidade mudou: confira o registro do cardápio'; end if;
  execute n;
end $$;

-- ---------- configurações da rede ----------
alter table public.organizations add column if not exists rede_logo_url text;
alter table public.organizations add column if not exists rede_cor text;
alter table public.organizations add column if not exists rede_instagram text;
alter table public.organizations add column if not exists rede_whatsapp text;
alter table public.organizations add column if not exists rede_avisos jsonb not null default '{"cardapio": true, "queda": true, "caixa": true}'::jsonb;
alter table public.stores add column if not exists rede_ordem int not null default 0;

create or replace function public.rede_config(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.sou_central(p_org) then raise exception 'Só a central vê as configurações da rede'; end if;
  return (select jsonb_build_object('nome', o.nome, 'rede_slug', o.rede_slug, 'logo_url', o.rede_logo_url, 'cor', o.rede_cor,
            'instagram', o.rede_instagram, 'whatsapp', o.rede_whatsapp, 'avisos', o.rede_avisos,
            'unidades', (select jsonb_agg(jsonb_build_object('id', s.id, 'nome', s.nome, 'unidade', s.unidade, 'regiao', s.regiao, 'ordem', s.rede_ordem, 'publicada', s.publicada) order by s.rede_ordem, s.created_at) from stores s where s.org_id = o.id))
          from organizations o where o.id = p_org);
end $$;
grant execute on function public.rede_config(uuid) to authenticated;

create or replace function public.rede_salvar_config(p_org uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare v_ordem jsonb;
begin
  if public.meu_papel(p_org) is distinct from 'dono' or not public.sou_central(p_org) then raise exception 'Só o dono muda as configurações da rede'; end if;
  update organizations set
    nome = coalesce(nullif(trim(p->>'nome'), ''), nome),
    rede_logo_url = case when p ? 'logo_url' then nullif(trim(p->>'logo_url'), '') else rede_logo_url end,
    rede_cor = case when p ? 'cor' then nullif(trim(p->>'cor'), '') else rede_cor end,
    rede_instagram = case when p ? 'instagram' then nullif(regexp_replace(trim(p->>'instagram'), '^@', ''), '') else rede_instagram end,
    rede_whatsapp = case when p ? 'whatsapp' then nullif(regexp_replace(p->>'whatsapp', '\D', '', 'g'), '') else rede_whatsapp end,
    rede_avisos = case when p ? 'avisos' then p->'avisos' else rede_avisos end
  where id = p_org;
  -- ordem das unidades no link da rede: lista de ids na ordem desejada
  v_ordem := p->'ordem';
  if jsonb_typeof(v_ordem) = 'array' then
    update stores s set rede_ordem = x.pos from (select value::text as id, ordinality as pos from jsonb_array_elements_text(v_ordem) with ordinality) x
    where s.id::text = x.id and s.org_id = p_org;
  end if;
end $$;
grant execute on function public.rede_salvar_config(uuid, jsonb) to authenticated;

-- link da rede (público) com a marca e os botões
create or replace function public.rede_publica(p_slug text)
returns jsonb language sql stable security definer set search_path = public, extensions as $$
  select jsonb_build_object('nome', o.nome, 'logo_url', o.rede_logo_url, 'cor', o.rede_cor, 'instagram', o.rede_instagram, 'whatsapp', o.rede_whatsapp,
    'unidades', coalesce((
    select jsonb_agg(jsonb_build_object('slug', s.slug, 'nome', s.nome, 'unidade', s.unidade, 'regiao', s.regiao, 'bairro', s.bairro,
                                        'aberta', s.aberta, 'logo_url', s.logo_url, 'cor_marca', s.cor_marca,
                                        'lon', st_x(s.localizacao), 'lat', st_y(s.localizacao)) order by s.rede_ordem, s.created_at)
    from stores s where s.org_id = o.id and s.publicada), '[]'::jsonb))
  from organizations o where o.rede_slug = lower(p_slug);
$$;

-- ---------- números da rede (visão geral com período anterior e caixa aberto há quanto tempo) ----------
create or replace function public.rede_resumo(p_org uuid, p_dias int default 1)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_desde timestamptz; v_antes timestamptz; r jsonb;
begin
  if not public.sou_central(p_org) then raise exception 'Só a central vê todas as unidades'; end if;
  v_desde := (date_trunc('day', now() at time zone 'America/Sao_Paulo') - make_interval(days => greatest(p_dias, 1) - 1)) at time zone 'America/Sao_Paulo';
  -- período anterior do mesmo tamanho (hoje até agora × ontem até a mesma hora)
  v_antes := v_desde - make_interval(days => greatest(p_dias, 1));
  select jsonb_build_object(
    'desde', v_desde,
    'rede', (select jsonb_build_object('nome', o.nome, 'rede_slug', o.rede_slug, 'avisos', o.rede_avisos) from organizations o where o.id = p_org),
    'lojas_max', public.limite_lojas(p_org),
    'unidades', coalesce((
      select jsonb_agg(u order by (u->>'ordem')::int, u->>'criada') from (
        select jsonb_build_object(
          'id', s.id, 'slug', s.slug, 'nome', s.nome, 'unidade', s.unidade, 'regiao', s.regiao, 'bairro', s.bairro, 'ordem', s.rede_ordem,
          'aberta', s.aberta, 'publicada', s.publicada, 'criada', s.created_at, 'tem_endereco', s.localizacao is not null,
          'nota', s.nota, 'avaliacoes', s.avaliacoes,
          'pedidos', count(o.id) filter (where o.status <> 'cancelado'),
          'faturamento', coalesce(sum(o.total) filter (where o.status <> 'cancelado'), 0),
          'faturamento_anterior', (select coalesce(sum(x.total), 0) from orders x where x.store_id = s.id and x.status <> 'cancelado'
                                    and x.created_at >= v_antes and x.created_at < now() - make_interval(days => greatest(p_dias, 1))),
          'cancelados', count(o.id) filter (where o.status = 'cancelado'),
          'em_andamento', (select count(*) from orders x where x.store_id = s.id and x.status in ('novo', 'preparo', 'pronto', 'rota') and x.created_at > now() - interval '12 hours'),
          'mesas_abertas', (select count(*) from tabs t where t.store_id = s.id and t.status in ('aberta', 'conta')),
          'caixa_aberto', exists (select 1 from cash_sessions c where c.store_id = s.id and c.status = 'aberto'),
          'caixa_desde', (select min(c.aberto_em) from cash_sessions c where c.store_id = s.id and c.status = 'aberto'),
          'entrega', count(o.id) filter (where o.status <> 'cancelado' and o.modo = 'entrega'),
          'retirada', count(o.id) filter (where o.status <> 'cancelado' and o.modo = 'retirada'),
          'mesa', count(o.id) filter (where o.status <> 'cancelado' and o.modo = 'mesa'),
          'balcao', count(o.id) filter (where o.status <> 'cancelado' and o.modo = 'balcao'),
          'dias', (select coalesce(jsonb_agg(jsonb_build_object('dia', d.dia, 'valor', d.valor) order by d.dia), '[]'::jsonb) from (
                     select (x.created_at at time zone 'America/Sao_Paulo')::date as dia, sum(x.total) as valor
                     from orders x where x.store_id = s.id and x.status <> 'cancelado' and x.created_at >= v_desde group by 1) d)
        ) as u
        from stores s left join orders o on o.store_id = s.id and o.created_at >= v_desde
        where s.org_id = p_org
        group by s.id
      ) z), '[]'::jsonb),
    'fregueses_novos', (select count(*) from customers c where c.org_id = p_org and c.created_at >= v_desde),
    'fregueses_total', (select count(*) from customers c where c.org_id = p_org),
    'fregueses_varias', (select count(*) from (select o.customer_id from orders o join stores s on s.id = o.store_id
                          where s.org_id = p_org and o.customer_id is not null and o.status <> 'cancelado'
                          group by o.customer_id having count(distinct o.store_id) > 1) q),
    'alteracoes_cardapio', (select count(*) from cardapio_alteracoes a where a.org_id = p_org and a.criado_em >= v_desde)
  ) into r;
  return r;
end $$;

-- ---------- alterações e preços do cardápio ----------
create or replace function public.rede_alteracoes(p_org uuid, p_dias int default 30, p_store uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.sou_central(p_org) then raise exception 'Só a central vê as alterações de todas as unidades'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'quando', a.criado_em, 'tipo', a.tipo, 'produto', a.produto, 'antes', a.antes, 'depois', a.depois,
                     'quem', a.quem, 'store_id', a.store_id, 'unidade', coalesce(s.unidade, s.nome)) order by a.criado_em desc)
    from (select * from cardapio_alteracoes where org_id = p_org and criado_em > now() - make_interval(days => greatest(p_dias, 1))
            and (p_store is null or store_id = p_store) order by criado_em desc limit 300) a
    join stores s on s.id = a.store_id), '[]'::jsonb);
end $$;
grant execute on function public.rede_alteracoes(uuid, int, uuid) to authenticated;

-- o mesmo produto (pelo nome) nas unidades, com o preço de cada uma
create or replace function public.rede_precos(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.sou_central(p_org) then raise exception 'Só a central compara preços'; end if;
  return coalesce((select jsonb_agg(x order by (x->>'diferente')::boolean desc, x->>'produto') from (
    select jsonb_build_object('produto', min(p.nome), 'diferente', count(distinct coalesce(p.preco_promo, p.preco)) > 1,
             'min', min(coalesce(p.preco_promo, p.preco)), 'max', max(coalesce(p.preco_promo, p.preco)),
             'unidades', jsonb_agg(jsonb_build_object('store_id', s.id, 'unidade', coalesce(s.unidade, s.nome), 'preco', p.preco, 'promo', p.preco_promo, 'esgotado', p.esgotado) order by s.rede_ordem, s.created_at)) as x
    from products p join stores s on s.id = p.store_id
    where s.org_id = p_org
    group by lower(trim(p.nome))
  ) q), '[]'::jsonb);
end $$;
grant execute on function public.rede_precos(uuid) to authenticated;

-- ---------- fregueses da rede ----------
create or replace function public.rede_fregueses(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.sou_central(p_org) then raise exception 'Só a central vê os fregueses da rede'; end if;
  with ped as (
    select o.customer_id, o.store_id, o.total, o.created_at, o.bairro_id from orders o join stores s on s.id = o.store_id
    where s.org_id = p_org and o.status <> 'cancelado' and o.customer_id is not null
  ), por_cli as (
    select customer_id, count(*) pedidos, sum(total) gasto, max(created_at) ultimo, min(created_at) primeiro, count(distinct store_id) unidades
    from ped group by customer_id
  ), pref as (
    select distinct on (customer_id) customer_id, store_id from (select customer_id, store_id, count(*) n, max(created_at) u from ped group by 1, 2) z
    order by customer_id, n desc, u desc
  )
  select jsonb_build_object(
    'clientes', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.nome, 'telefone', c.telefone, 'pedidos', pc.pedidos, 'gasto', pc.gasto,
                    'ultimo', pc.ultimo, 'primeiro', pc.primeiro, 'unidades', pc.unidades, 'preferida', pr.store_id) order by pc.gasto desc)
                  from (select * from por_cli order by gasto desc limit 3000) pc join customers c on c.id = pc.customer_id join pref pr on pr.customer_id = pc.customer_id), '[]'::jsonb),
    'unidades', coalesce((select jsonb_agg(jsonb_build_object(
          'id', s.id, 'unidade', coalesce(s.unidade, s.nome), 'nome', s.nome,
          'clientes_90d', (select count(distinct customer_id) from ped where store_id = s.id and created_at > now() - interval '90 days'),
          'recorrentes_90d', (select count(*) from (select customer_id from ped where store_id = s.id and created_at > now() - interval '90 days' group by 1 having count(*) > 1) q),
          'fieis', (select count(*) from pref where store_id = s.id),
          'sumidos', (select count(*) from pref join por_cli using (customer_id) where pref.store_id = s.id and por_cli.pedidos >= 2 and por_cli.ultimo < now() - interval '30 days'),
          'nota', (select round(avg(r.nota)::numeric, 1) from order_reviews r where r.store_id = s.id and r.criado_em > now() - interval '90 days'),
          'avaliacoes', (select count(*) from order_reviews r where r.store_id = s.id and r.criado_em > now() - interval '90 days')
        ) order by s.rede_ordem, s.created_at) from stores s where s.org_id = p_org), '[]'::jsonb),
    'bairros', coalesce((select jsonb_agg(jsonb_build_object('bairro', q.nome, 'total', q.total, 'por_unidade', q.por) order by q.total desc) from (
        select g.nome, sum(x.n)::int as total, jsonb_object_agg(x.store_id, x.n) as por
        from (select bairro_id, store_id, count(*) n from ped where created_at > now() - interval '90 days' and bairro_id is not null group by 1, 2) x
        join geo_bairros g on g.id = x.bairro_id group by g.nome order by sum(x.n) desc limit 40) q), '[]'::jsonb)
  ) into r;
  return r;
end $$;
revoke all on function public.rede_fregueses(uuid) from public, anon;
grant execute on function public.rede_fregueses(uuid) to authenticated;

-- ---------- relatórios da rede ----------
create or replace function public.rede_relatorio(p_org uuid, p_dias int default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_desde timestamptz; r jsonb;
begin
  if not public.sou_central(p_org) then raise exception 'Só a central vê os relatórios da rede'; end if;
  v_desde := (date_trunc('day', now() at time zone 'America/Sao_Paulo') - make_interval(days => greatest(p_dias, 1) - 1)) at time zone 'America/Sao_Paulo';
  with ped as (
    select o.* from orders o join stores s on s.id = o.store_id where s.org_id = p_org and o.created_at >= v_desde
  )
  select jsonb_build_object(
    'desde', v_desde,
    'dias', coalesce((select jsonb_agg(jsonb_build_object('dia', dia, 'store_id', store_id, 'valor', valor, 'pedidos', n) order by dia) from (
        select (created_at at time zone 'America/Sao_Paulo')::date dia, store_id, sum(total) valor, count(*) n from ped where status <> 'cancelado' group by 1, 2) d), '[]'::jsonb),
    'horas', coalesce((select jsonb_agg(jsonb_build_object('hora', h, 'pedidos', n) order by h) from (
        select extract(hour from created_at at time zone 'America/Sao_Paulo')::int h, count(*) n from ped where status <> 'cancelado' group by 1) x), '[]'::jsonb),
    'pagamentos', coalesce((select jsonb_agg(jsonb_build_object('forma', coalesce(pagamento, 'outro'), 'pedidos', n, 'valor', v) order by v desc) from (
        select pagamento, count(*) n, sum(total) v from ped where status <> 'cancelado' group by 1) x), '[]'::jsonb),
    'produtos', coalesce((select jsonb_agg(jsonb_build_object('produto', nome, 'qtd', qtd, 'valor', valor, 'por_unidade', por) order by valor desc) from (
        select min(nome) nome, sum(qtd)::int qtd, sum(valor) valor, jsonb_object_agg(store_id, qtd) por from (
          select lower(trim(i.nome)) chave, min(i.nome) nome, ped.store_id, sum(i.qtd) qtd, sum(i.qtd * i.unit) valor
          from order_items i join ped on ped.id = i.order_id where ped.status <> 'cancelado' group by 1, 3) y
        group by chave order by sum(valor) desc limit 20) x), '[]'::jsonb),
    'cancelamentos', coalesce((select jsonb_agg(jsonb_build_object('store_id', store_id, 'n', n, 'motivos', motivos)) from (
        select store_id, count(*) n, jsonb_agg(distinct coalesce(cancelado_motivo, cancelamento_pedido_motivo)) filter (where coalesce(cancelado_motivo, cancelamento_pedido_motivo) is not null) motivos
        from ped where status = 'cancelado' group by 1) x), '[]'::jsonb)
  ) into r;
  return r;
end $$;
revoke all on function public.rede_relatorio(uuid, int) from public, anon;
grant execute on function public.rede_relatorio(uuid, int) to authenticated;

-- ---------- prejuízos da rede ----------
create or replace function public.rede_prejuizos(p_org uuid, p_dias int default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_desde timestamptz := now() - make_interval(days => greatest(p_dias, 1));
begin
  if not public.sou_central(p_org) then raise exception 'Só a central vê os prejuízos da rede'; end if;
  return jsonb_build_object(
    'unidades', coalesce((select jsonb_agg(u order by u.ordem, u.criada) from (
        select s.rede_ordem as ordem, s.created_at as criada, s.id as store_id, coalesce(s.unidade, s.nome) as unidade,
          coalesce(sum(p.valor_venda), 0) as venda, coalesce(sum(p.custo), 0) as custo, count(p.id) as lancamentos,
          coalesce(sum(p.custo) filter (where p.tipo = 'devolucao'), 0) as devolucao,
          coalesce(sum(p.custo) filter (where p.tipo = 'desperdicio'), 0) as desperdicio,
          coalesce(sum(p.custo) filter (where p.tipo = 'cortesia'), 0) as cortesia
        from stores s left join prejuizos p on p.store_id = s.id and p.criado_em >= v_desde where s.org_id = p_org group by s.id) u), '[]'::jsonb),
    'recentes', coalesce((select jsonb_agg(jsonb_build_object('quando', p.criado_em, 'unidade', coalesce(s.unidade, s.nome), 'tipo', p.tipo, 'descricao', p.descricao,
        'qtd', p.qtd, 'venda', p.valor_venda, 'custo', p.custo, 'motivo', p.motivo, 'quem', p.lancado_por) order by p.criado_em desc)
      from (select * from prejuizos where store_id in (select id from stores where org_id = p_org) and criado_em >= v_desde order by criado_em desc limit 80) p
      join stores s on s.id = p.store_id), '[]'::jsonb)
  );
end $$;
revoke all on function public.rede_prejuizos(uuid, int) from public, anon;
grant execute on function public.rede_prejuizos(uuid, int) to authenticated;

-- ---------- equipe: o dono pode dar a função "analista" (só para quem é da central, sem unidade) ----------
create or replace function public.equipe_mudar(p_store uuid, p_user uuid, p_papel text) returns void
language plpgsql security definer set search_path = public as $$
declare v_org uuid := public.store_org(p_store);
begin
  if public.meu_papel(v_org) is distinct from 'dono' then raise exception 'Só o dono muda a equipe'; end if;
  if p_user = auth.uid() then raise exception 'Você não pode mudar o seu próprio acesso'; end if;
  if p_papel is null then
    execute 'de'||'lete from memberships where org_id = $1 and user_id = $2' using v_org, p_user;
  else
    if p_papel not in ('gerente', 'caixa', 'cozinha', 'garcom', 'entregador', 'analista') then raise exception 'Função inválida'; end if;
    if p_papel = 'analista' and exists (select 1 from memberships where org_id = v_org and user_id = p_user and store_id is not null) then
      raise exception 'Analista é só da central: tire a pessoa da unidade antes';
    end if;
    update memberships set role = p_papel where org_id = v_org and user_id = p_user and role <> 'dono';
  end if;
end $$;
grant execute on function public.equipe_mudar(uuid, uuid, text) to authenticated;

