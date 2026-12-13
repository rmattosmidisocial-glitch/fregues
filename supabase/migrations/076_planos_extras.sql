-- 076 · Planos: só Completo e Rede; Completo com 6 acessos; extras por cliente.
-- Extras: o Admin libera "+N usuários" e "+N unidades" para um cliente, sem mexer no plano dos outros.
-- Limite do cliente = limite do plano + extras (plano sem limite continua sem limite).

-- Completo: 6 acessos de verdade (a descrição já dizia 6, o limite estava em 4)
update public.plans set usuarios = 6,
  recursos = array_replace(recursos, 'Até 4 usuários', 'Até 6 usuários')
where id = 'completo';
-- Essencial não existe mais: fica guardado e desativado (nenhum cliente usa), sem aparecer em lugar nenhum
update public.plans set ativo = false where id = 'essencial';

alter table public.subscriptions add column if not exists usuarios_extra int not null default 0 check (usuarios_extra between 0 and 200);
alter table public.subscriptions add column if not exists lojas_extra int not null default 0 check (lojas_extra between 0 and 50);

create or replace function public.limite_usuarios(p_org uuid) returns int
language sql stable security definer set search_path = public as $$
  select case when p.usuarios is null then null else p.usuarios + s.usuarios_extra end
  from subscriptions s join plans p on p.id = s.plan_id where s.org_id = p_org;
$$;
create or replace function public.limite_lojas(p_org uuid) returns int
language sql stable security definer set search_path = public as $$
  select case when p.lojas is null then null else p.lojas + s.lojas_extra end
  from subscriptions s join plans p on p.id = s.plan_id where s.org_id = p_org;
$$;
revoke all on function public.limite_usuarios(uuid), public.limite_lojas(uuid) from public, anon;
grant execute on function public.limite_usuarios(uuid), public.limite_lojas(uuid) to authenticated, service_role;

create or replace function public.plano_vagas(p_org uuid) returns int
language sql stable security definer set search_path = public as $$
  select case when public.limite_usuarios(p_org) is null then null
              else public.limite_usuarios(p_org) - (select count(*)::int from memberships m where m.org_id = p_org) end;
$$;

create or replace function public.meu_plano(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.is_member(p_org) then raise exception 'Sem acesso'; end if;
  select jsonb_build_object('plano', p.id, 'nome', p.nome, 'usuarios_max', public.limite_usuarios(p_org), 'lojas_max', public.limite_lojas(p_org),
                            'usuarios_extra', s.usuarios_extra, 'lojas_extra', s.lojas_extra, 'modulos', to_jsonb(p.modulos),
                            'usuarios', (select count(*) from memberships m where m.org_id = p_org))
    into r from subscriptions s join plans p on p.id = s.plan_id where s.org_id = p_org;
  return coalesce(r, jsonb_build_object('plano', null, 'modulos', '["ia","automacoes","formularios","links"]'::jsonb, 'usuarios', (select count(*) from memberships m where m.org_id = p_org)));
end $$;

-- Admin: ver e liberar extras de um cliente (e, se quiser, ajustar a mensalidade junto)
create or replace function public.admin_limites(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.exigir_admin();
  return (select jsonb_build_object(
    'plano', p.id, 'plano_nome', p.nome, 'plano_usuarios', p.usuarios, 'plano_lojas', p.lojas,
    'usuarios_extra', s.usuarios_extra, 'lojas_extra', s.lojas_extra,
    'usuarios_limite', public.limite_usuarios(p_org), 'lojas_limite', public.limite_lojas(p_org),
    'usuarios_uso', (select count(*) from memberships m where m.org_id = p_org),
    'lojas_uso', (select count(*) from stores st where st.org_id = p_org),
    'valor', s.valor, 'preco_plano', p.preco)
  from subscriptions s join plans p on p.id = s.plan_id where s.org_id = p_org);
end $$;
revoke all on function public.admin_limites(uuid) from public, anon;
grant execute on function public.admin_limites(uuid) to authenticated;

create or replace function public.admin_extras(p_org uuid, p_usuarios_extra int, p_lojas_extra int, p_valor numeric default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_antes jsonb;
begin
  perform public.exigir_admin();
  if p_usuarios_extra < 0 or p_lojas_extra < 0 then raise exception 'Os extras não podem ser negativos'; end if;
  if p_valor is not null and p_valor < 0 then raise exception 'Valor inválido'; end if;
  select jsonb_build_object('usuarios_extra', usuarios_extra, 'lojas_extra', lojas_extra, 'valor', valor) into v_antes from subscriptions where org_id = p_org;
  if v_antes is null then raise exception 'Cliente sem assinatura'; end if;
  update subscriptions set usuarios_extra = p_usuarios_extra, lojas_extra = p_lojas_extra, valor = coalesce(p_valor, valor), atualizado_em = now()
  where org_id = p_org;
  perform public.registrar_auditoria(p_org, 'mudou os acessos extras',
    jsonb_build_object('antes', v_antes, 'usuarios_extra', p_usuarios_extra, 'lojas_extra', p_lojas_extra, 'valor', p_valor));
end $$;
revoke all on function public.admin_extras(uuid, int, int, numeric) from public, anon;
grant execute on function public.admin_extras(uuid, int, int, numeric) to authenticated;

-- a central e a criação de unidades usam o limite com extras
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
    'lojas_max', public.limite_lojas(p_org),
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

create or replace function public.rede_criar_unidade(p_org uuid, p_nome text, p_unidade text, p_regiao text, p_copiar_de uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_max int; v_qtd int; v_base public.stores; v_slug text; v_novo uuid; v_i int := 1;
  c record; p record; g record; v_cat uuid; v_prod uuid; v_grp uuid;
begin
  if public.meu_papel(p_org) is distinct from 'dono' or not public.sou_central(p_org) then raise exception 'Só o dono cria unidades'; end if;
  if length(trim(coalesce(p_nome, ''))) < 2 then raise exception 'Informe o nome da unidade'; end if;
  v_max := public.limite_lojas(p_org);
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
