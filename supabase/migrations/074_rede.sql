-- 074 · Rede de restaurantes: uma empresa com várias unidades.
-- * Cada unidade é uma loja (stores) da mesma empresa, com cardápio, território e caixa próprios.
-- * Fregueses e cashback já são da empresa: valem em todas as unidades.
-- * Acesso: quem tem memberships.store_id vazio é da central e vê todas as unidades;
--   quem tem store_id só entra na unidade dele.
-- * A central vê os números de todas as unidades juntos (rede_resumo).
-- * Link da rede: /rede/<rede_slug> → o freguês informa o endereço e vai para a unidade que entrega ali.

alter table public.memberships add column if not exists store_id uuid references public.stores(id) on delete cascade;
alter table public.stores add column if not exists unidade text;   -- rótulo: "Unidade 1", "Zona Norte"...
alter table public.stores add column if not exists regiao text;
alter table public.organizations add column if not exists rede_slug text unique check (rede_slug ~ '^[a-z0-9-]{3,60}$');

-- ---------- acesso por unidade ----------
create or replace function public.pode_loja(p_store uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from memberships m join stores s on s.org_id = m.org_id
    where s.id = p_store and m.user_id = auth.uid() and (m.store_id is null or m.store_id = p_store)
  );
$$;
grant execute on function public.pode_loja(uuid) to anon, authenticated;

create or replace function public.papel_na_loja(p_store uuid) returns text
language sql stable security definer set search_path = public as $$
  select m.role from memberships m join stores s on s.org_id = m.org_id
  where s.id = p_store and m.user_id = auth.uid() and (m.store_id is null or m.store_id = p_store);
$$;
grant execute on function public.papel_na_loja(uuid) to authenticated;

-- central = vinculado à empresa sem unidade fixa
create or replace function public.sou_central(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships where org_id = p_org and user_id = auth.uid() and store_id is null);
$$;
grant execute on function public.sou_central(uuid) to authenticated;

-- Regras de acesso às tabelas: "membro da empresa da loja" vira "pode entrar nesta loja".
do $$
declare p record; q text; c text; cmd text;
begin
  for p in select schemaname, tablename, policyname, qual, with_check from pg_policies
           where schemaname = 'public' and (coalesce(qual, '') ~ 'is_member\((public\.)?store_org\(' or coalesce(with_check, '') ~ 'is_member\((public\.)?store_org\(')
  loop
    q := regexp_replace(p.qual, '(public\.)?is_member\((public\.)?store_org\(([^()]+)\)\)', 'public.pode_loja(\3)', 'g');
    c := regexp_replace(p.with_check, '(public\.)?is_member\((public\.)?store_org\(([^()]+)\)\)', 'public.pode_loja(\3)', 'g');
    cmd := format('alter policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
    if q is not null then cmd := cmd || ' using (' || q || ')'; end if;
    if c is not null then cmd := cmd || ' with check (' || c || ')'; end if;
    execute cmd;
  end loop;
end $$;

-- Funções do sistema: a mesma troca (e o papel passa a ser o papel nesta unidade).
do $$
declare f record; d text; n text;
begin
  for f in select p.oid from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
           where ns.nspname = 'public' and p.prokind = 'f'
             and p.proname not in ('pode_loja', 'papel_na_loja', 'sou_central')
             and (p.prosrc ~ 'is_member\((public\.)?store_org\(' or p.prosrc ~ 'meu_papel\((public\.)?store_org\(')
  loop
    d := pg_get_functiondef(f.oid);
    n := regexp_replace(d, '(public\.)?is_member\((public\.)?store_org\(([^()]+)\)\)', 'public.pode_loja(\3)', 'g');
    n := regexp_replace(n, '(public\.)?meu_papel\((public\.)?store_org\(([^()]+)\)\)', 'public.papel_na_loja(\3)', 'g');
    if n <> d then execute n; end if;
  end loop;
end $$;

-- editar a loja: dono/gerente e só da unidade a que tem acesso
drop policy if exists store_editar on public.stores;
create policy store_editar on public.stores for update to authenticated
  using (public.papel_na_loja(id) in ('dono', 'gerente')) with check (public.papel_na_loja(id) in ('dono', 'gerente'));

-- ---------- lojas que o login pode abrir ----------
create or replace function public.minhas_lojas()
returns table (id uuid, slug text, nome text, unidade text, regiao text, bairro text, aberta boolean, org_id uuid, central boolean, papel text)
language sql stable security definer set search_path = public as $$
  select s.id, s.slug, s.nome, s.unidade, s.regiao, s.bairro, s.aberta, s.org_id, m.store_id is null, m.role
  from memberships m join stores s on s.org_id = m.org_id and (m.store_id is null or m.store_id = s.id)
  where m.user_id = auth.uid()
  order by s.org_id, s.created_at;
$$;
revoke all on function public.minhas_lojas() from public, anon;
grant execute on function public.minhas_lojas() to authenticated;

-- ---------- equipe com unidade ----------
create or replace function public.equipe_vincular_srv(p_org uuid, p_user uuid, p_papel text, p_unidade uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_vagas int;
begin
  if p_unidade is not null and not exists (select 1 from stores where id = p_unidade and org_id = p_org) then raise exception 'Unidade inválida'; end if;
  if not exists (select 1 from memberships where org_id = p_org and user_id = p_user) then
    v_vagas := public.plano_vagas(p_org);
    if v_vagas is not null and v_vagas <= 0 then
      raise exception 'LIMITE_USUARIOS: o seu plano já usa todos os usuários. Para cadastrar mais pessoas, mude de plano.';
    end if;
  end if;
  insert into memberships (org_id, user_id, role, store_id) values (p_org, p_user, p_papel, p_unidade)
  on conflict (org_id, user_id) do update set role = excluded.role, store_id = excluded.store_id where memberships.role <> 'dono';
end $$;
revoke all on function public.equipe_vincular_srv(uuid, uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.equipe_vincular_srv(uuid, uuid, text, uuid) to service_role;

drop function if exists public.equipe_listar(uuid);
create or replace function public.equipe_listar(p_store uuid)
returns table (user_id uuid, email text, papel text, ultimo_login timestamptz, provisoria boolean, unidade_id uuid, unidade text)
language plpgsql stable security definer set search_path = public, auth as $$
declare v_org uuid := public.store_org(p_store);
begin
  if coalesce(public.papel_na_loja(p_store), '') not in ('dono', 'gerente') then raise exception 'Só o dono vê a equipe'; end if;
  return query select u.id, u.email::text, m.role, u.last_sign_in_at, coalesce((u.raw_user_meta_data->>'trocar_senha')::boolean, false),
      m.store_id, coalesce(s.unidade, s.nome)
    from memberships m join auth.users u on u.id = m.user_id left join stores s on s.id = m.store_id
    where m.org_id = v_org and (public.sou_central(v_org) or m.store_id = p_store)
    order by m.role = 'dono' desc, m.store_id nulls first, u.email;
end $$;
grant execute on function public.equipe_listar(uuid) to authenticated;

create or replace function public.equipe_unidade(p_store uuid, p_user uuid, p_unidade uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_org uuid := public.store_org(p_store);
begin
  if public.meu_papel(v_org) is distinct from 'dono' or not public.sou_central(v_org) then raise exception 'Só o dono muda a unidade da equipe'; end if;
  if p_user = auth.uid() then raise exception 'Você não pode mudar o seu próprio acesso'; end if;
  if p_unidade is not null and not exists (select 1 from stores where id = p_unidade and org_id = v_org) then raise exception 'Unidade inválida'; end if;
  update memberships set store_id = p_unidade where org_id = v_org and user_id = p_user and role <> 'dono';
end $$;
grant execute on function public.equipe_unidade(uuid, uuid, uuid) to authenticated;

-- ---------- central: números de todas as unidades ----------
create or replace function public.rede_resumo(p_org uuid, p_dias int default 1)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_desde timestamptz; r jsonb;
begin
  if not public.sou_central(p_org) then raise exception 'Só a central vê todas as unidades'; end if;
  -- "hoje" = desde a meia-noite de São Paulo; senão, os últimos N dias
  v_desde := (date_trunc('day', now() at time zone 'America/Sao_Paulo') - make_interval(days => greatest(p_dias, 1) - 1)) at time zone 'America/Sao_Paulo';
  select jsonb_build_object(
    'desde', v_desde,
    'rede', (select jsonb_build_object('nome', o.nome, 'rede_slug', o.rede_slug) from organizations o where o.id = p_org),
    'lojas_max', (select p.lojas from subscriptions su join plans p on p.id = su.plan_id where su.org_id = p_org),
    'unidades', coalesce((
      select jsonb_agg(u order by u->>'criada') from (
        select jsonb_build_object(
          'id', s.id, 'slug', s.slug, 'nome', s.nome, 'unidade', s.unidade, 'regiao', s.regiao, 'bairro', s.bairro,
          'aberta', s.aberta, 'publicada', s.publicada, 'criada', s.created_at, 'tem_endereco', s.localizacao is not null,
          'pedidos', count(o.id) filter (where o.status <> 'cancelado'),
          'faturamento', coalesce(sum(o.total) filter (where o.status <> 'cancelado'), 0),
          'cancelados', count(o.id) filter (where o.status = 'cancelado'),
          'em_andamento', (select count(*) from orders x where x.store_id = s.id and x.status in ('novo', 'preparo', 'pronto', 'rota') and x.created_at > now() - interval '12 hours'),
          'mesas_abertas', (select count(*) from tabs t where t.store_id = s.id and t.status in ('aberta', 'conta')),
          'caixa_aberto', exists (select 1 from cash_sessions c where c.store_id = s.id and c.status = 'aberto'),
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
                          group by o.customer_id having count(distinct o.store_id) > 1) q)
  ) into r;
  return r;
end $$;
revoke all on function public.rede_resumo(uuid, int) from public, anon;
grant execute on function public.rede_resumo(uuid, int) to authenticated;

-- ---------- nova unidade (copia as configurações e, se quiser, o cardápio de outra) ----------
create or replace function public.rede_criar_unidade(p_org uuid, p_nome text, p_unidade text, p_regiao text, p_copiar_de uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_max int; v_qtd int; v_base public.stores; v_slug text; v_novo uuid; v_i int := 1;
  c record; p record; g record; v_cat uuid; v_prod uuid; v_grp uuid;
begin
  if public.meu_papel(p_org) is distinct from 'dono' or not public.sou_central(p_org) then raise exception 'Só o dono cria unidades'; end if;
  if length(trim(coalesce(p_nome, ''))) < 2 then raise exception 'Informe o nome da unidade'; end if;
  select pl.lojas into v_max from subscriptions su join plans pl on pl.id = su.plan_id where su.org_id = p_org;
  select count(*) into v_qtd from stores where org_id = p_org;
  if v_max is not null and v_qtd >= v_max then
    raise exception 'O seu plano permite % %. Para abrir mais unidades, fale com o Freguês.', v_max, case when v_max = 1 then 'loja' else 'lojas' end;
  end if;
  if p_copiar_de is not null then
    select * into v_base from stores where id = p_copiar_de and org_id = p_org;
    if v_base.id is null then raise exception 'Unidade de origem inválida'; end if;
  else
    select * into v_base from stores where org_id = p_org order by created_at limit 1;
  end if;

  -- endereço curto: nome da unidade sem acento
  v_slug := trim(both '-' from regexp_replace(lower(translate(trim(p_nome), 'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ', 'aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN')), '[^a-z0-9]+', '-', 'g'));
  v_slug := left(case when length(v_slug) < 3 then v_slug || '-loja' else v_slug end, 50);
  while exists (select 1 from stores where slug = v_slug) loop
    v_i := v_i + 1;
    v_slug := left(regexp_replace(v_slug, '-\d+$', ''), 46) || '-' || v_i;
  end loop;

  v_novo := gen_random_uuid();
  -- mesma configuração da unidade base (horários, pagamentos, cores...), sem endereço e fora do ar até o dono conferir
  insert into stores
  select (jsonb_populate_record(null::public.stores, to_jsonb(v_base) || jsonb_build_object(
    'id', v_novo, 'slug', v_slug, 'nome', trim(p_nome), 'unidade', nullif(trim(coalesce(p_unidade, '')), ''), 'regiao', nullif(trim(coalesce(p_regiao, '')), ''),
    'localizacao', null, 'lon', null, 'lat', null, 'rua', null, 'numero', null, 'cep', null, 'bairro', null,
    'publicada', false, 'aberta', false, 'nota', 5.0, 'avaliacoes', 0, 'created_at', now(), 'demonstracao', false))).*;

  if p_copiar_de is not null then
    for c in select * from categories where store_id = v_base.id loop
      v_cat := gen_random_uuid();
      insert into categories select (jsonb_populate_record(null::public.categories, to_jsonb(c) || jsonb_build_object('id', v_cat, 'store_id', v_novo))).*;
      for p in select * from products where category_id = c.id loop
        v_prod := gen_random_uuid();
        insert into products select (jsonb_populate_record(null::public.products, to_jsonb(p) || jsonb_build_object('id', v_prod, 'store_id', v_novo, 'category_id', v_cat, 'esgotado', false))).*;
        for g in select * from option_groups where product_id = p.id loop
          v_grp := gen_random_uuid();
          insert into option_groups select (jsonb_populate_record(null::public.option_groups, to_jsonb(g) || jsonb_build_object('id', v_grp, 'product_id', v_prod))).*;
          insert into options select (jsonb_populate_record(null::public.options, to_jsonb(op) || jsonb_build_object('id', gen_random_uuid(), 'group_id', v_grp))).* from options op where op.group_id = g.id;
        end loop;
      end loop;
    end loop;
  end if;

  perform public.registrar_auditoria(p_org, 'abriu a unidade ' || trim(p_nome), jsonb_build_object('store_id', v_novo, 'copiou_de', p_copiar_de));
  return jsonb_build_object('id', v_novo, 'slug', v_slug);
end $$;
revoke all on function public.rede_criar_unidade(uuid, text, text, text, uuid) from public, anon;
grant execute on function public.rede_criar_unidade(uuid, text, text, text, uuid) to authenticated;

create or replace function public.rede_editar_unidade(p_store uuid, p_unidade text, p_regiao text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(public.papel_na_loja(p_store), '') not in ('dono', 'gerente') or not public.sou_central(public.store_org(p_store)) then raise exception 'Só a central renomeia unidades'; end if;
  update stores set unidade = nullif(trim(coalesce(p_unidade, '')), ''), regiao = nullif(trim(coalesce(p_regiao, '')), '') where id = p_store;
end $$;
grant execute on function public.rede_editar_unidade(uuid, text, text) to authenticated;

create or replace function public.rede_definir_link(p_org uuid, p_slug text) returns text
language plpgsql security definer set search_path = public as $$
declare v text := lower(trim(coalesce(p_slug, '')));
begin
  if public.meu_papel(p_org) is distinct from 'dono' or not public.sou_central(p_org) then raise exception 'Só o dono muda o link da rede'; end if;
  if v = '' then update organizations set rede_slug = null where id = p_org; return null; end if;
  if v !~ '^[a-z0-9-]{3,60}$' then raise exception 'Use só letras minúsculas, números e hífen (3 a 60)'; end if;
  if exists (select 1 from organizations where rede_slug = v and id <> p_org) then raise exception 'Esse link já é de outra rede'; end if;
  update organizations set rede_slug = v where id = p_org;
  return v;
end $$;
grant execute on function public.rede_definir_link(uuid, text) to authenticated;

-- ---------- link da rede (público) ----------
create or replace function public.rede_publica(p_slug text)
returns jsonb language sql stable security definer set search_path = public, extensions as $$
  select jsonb_build_object('nome', o.nome, 'unidades', coalesce((
    select jsonb_agg(jsonb_build_object('slug', s.slug, 'nome', s.nome, 'unidade', s.unidade, 'regiao', s.regiao, 'bairro', s.bairro,
                                        'aberta', s.aberta, 'logo_url', s.logo_url, 'cor_marca', s.cor_marca,
                                        'lon', st_x(s.localizacao), 'lat', st_y(s.localizacao)) order by s.created_at)
    from stores s where s.org_id = o.id and s.publicada), '[]'::jsonb))
  from organizations o where o.rede_slug = lower(p_slug);
$$;
grant execute on function public.rede_publica(text) to anon, authenticated;

-- qual unidade entrega neste ponto: a de menor taxa; empate → a mais perto
create or replace function public.rede_escolher(p_slug text, p_lon double precision, p_lat double precision)
returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare s record; r jsonb; melhor jsonb; v_org uuid;
begin
  select id into v_org from organizations where rede_slug = lower(p_slug);
  if v_org is null then return null; end if;
  for s in select id, slug, nome, unidade from stores where org_id = v_org and publicada and localizacao is not null loop
    r := public.resolve_delivery(s.id, p_lon, p_lat);
    if coalesce((r->>'atende')::boolean, false) then
      r := r || jsonb_build_object('slug', s.slug, 'nome', s.nome, 'unidade', s.unidade);
      if melhor is null
         or (r->>'taxa')::numeric < (melhor->>'taxa')::numeric
         or ((r->>'taxa')::numeric = (melhor->>'taxa')::numeric and coalesce((r->>'distancia_km')::numeric, 999) < coalesce((melhor->>'distancia_km')::numeric, 999)) then
        melhor := r;
      end if;
    end if;
  end loop;
  return coalesce(melhor, jsonb_build_object('atende', false));
end $$;
grant execute on function public.rede_escolher(text, double precision, double precision) to anon, authenticated;
