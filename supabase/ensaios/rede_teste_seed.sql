-- Rede de teste: "Rede Teste Freguês" com 3 unidades (Penha, Tijuca, Barra), para testar a central antes de vender.
-- Empresa marcada como demonstração: não gera cobrança nem entra nos números do Admin.
-- Roda uma vez só (se a rede já existir, não faz nada).
alter table public.orders disable trigger pedido_loja_aberta;  -- pedidos dos dias anteriores, com a loja fechada agora

do $seed$
declare
  v_org uuid; v_base uuid; v_lojas uuid[] := '{}'; v_loja uuid; v_z1 uuid; v_z2 uuid;
  c record; p record; g record; v_cat uuid; v_prod uuid; v_grp uuid;
  v_clientes uuid[] := '{}'; v_cli uuid; v_ped uuid; v_dia int; v_n int; v_qtd int; v_i int; v_j int;
  v_sub numeric; v_taxa numeric; v_modo text; v_status text; v_quando timestamptz; v_prods record;
  v_nomes text[] := array['Ana','Bruno','Carla','Diego','Eduarda','Felipe','Gabriela','Henrique','Isabela','João','Karina','Lucas','Mariana','Nicolas','Olívia','Paulo','Queila','Rafael','Sabrina','Thiago','Úrsula','Vinícius','Wesley','Yasmin','Zeca','Aline','Bernardo','Cecília','Davi','Elisa'];
  v_sobre text[] := array['Souza','Lima','Costa','Pereira','Alves','Rocha','Martins','Gomes','Barbosa','Ribeiro'];
  v_unid record;
begin
  if exists (select 1 from organizations where rede_slug = 'rede-teste') then
    raise notice 'A rede de teste já existe';
    return;
  end if;
  select id into v_base from stores where slug = 'brasa-burger';
  perform setseed(0.42);

  insert into organizations (nome, demo, rede_slug) values ('Rede Teste Freguês', true, 'rede-teste') returning id into v_org;
  insert into subscriptions (org_id, plan_id, status, valor, responsavel)
  values (v_org, 'rede', 'ativa', 599, 'Renan (teste da rede)');

  for v_unid in
    select * from (values
      (1, 'Rede Teste Penha',  'rede-teste-penha',  'Unidade 1', 'Zona Norte',     'Penha',            -43.2775::float8, -22.8420::float8, 26),
      (2, 'Rede Teste Tijuca', 'rede-teste-tijuca', 'Unidade 2', 'Grande Tijuca',  'Tijuca',           -43.2335::float8, -22.9245::float8, 20),
      (3, 'Rede Teste Barra',  'rede-teste-barra',  'Unidade 3', 'Zona Oeste',     'Barra da Tijuca',  -43.3650::float8, -23.0000::float8, 12)
    ) t(ordem, nome, slug, unidade, regiao, bairro, lon, lat, ritmo)
  loop
    v_loja := gen_random_uuid();
    insert into stores
    select (jsonb_populate_record(null::public.stores, to_jsonb(s) || jsonb_build_object(
      'id', v_loja, 'org_id', v_org, 'slug', v_unid.slug, 'nome', v_unid.nome, 'unidade', v_unid.unidade, 'regiao', v_unid.regiao,
      'bairro', v_unid.bairro, 'cidade', 'Rio de Janeiro', 'localizacao', null, 'lon', v_unid.lon, 'lat', v_unid.lat,
      'rua', null, 'numero', null, 'cep', null, 'publicada', true, 'aberta', true, 'demonstracao', true,
      'nota', 4.8, 'avaliacoes', 0, 'created_at', now() - make_interval(days => 90 - v_unid.ordem), 'fator_trajeto', 1.3,
      'meta_pixel_id', null, 'meta_capi', false, 'whatsapp_ativo', false, 'whatsapp_ok', false, 'nfce_ativo', false, 'nfce_ok', false,
      'pagamento_online', false, 'pagamento_online_ok', false, 'maquininha_ativo', false))).*
    from stores s where s.id = v_base;
    v_lojas := v_lojas || v_loja;

    -- cardápio igual ao da Brasa Burger (cada unidade pode mudar o seu depois)
    for c in select * from categories where store_id = v_base loop
      v_cat := gen_random_uuid();
      insert into categories select (jsonb_populate_record(null::public.categories, to_jsonb(c) || jsonb_build_object('id', v_cat, 'store_id', v_loja))).*;
      for p in select * from products where category_id = c.id loop
        v_prod := gen_random_uuid();
        insert into products select (jsonb_populate_record(null::public.products, to_jsonb(p) || jsonb_build_object('id', v_prod, 'store_id', v_loja, 'category_id', v_cat, 'esgotado', false))).*;
        for g in select * from option_groups where product_id = p.id loop
          v_grp := gen_random_uuid();
          insert into option_groups select (jsonb_populate_record(null::public.option_groups, to_jsonb(g) || jsonb_build_object('id', v_grp, 'product_id', v_prod))).*;
          insert into options select (jsonb_populate_record(null::public.options, to_jsonb(op) || jsonb_build_object('id', gen_random_uuid(), 'group_id', v_grp))).* from options op where op.group_id = g.id;
        end loop;
      end loop;
    end loop;

    -- entrega por km (trajeto ×1,3): até 3 km R$ 5,90 · até 6 km R$ 9,90 (a Barra, de bairros grandes, depois foi para 5 e 10 km)
    insert into delivery_zones (store_id, nome, cor, taxa, tempo_min, tempo_max, pedido_minimo, ordem, raio_km)
    values (v_loja, 'Até 3 km', '#ff5b1f', 5.90, 25, 40, 25, 0, 3) returning id into v_z1;
    insert into delivery_zones (store_id, nome, cor, taxa, tempo_min, tempo_max, pedido_minimo, ordem, raio_km)
    values (v_loja, 'Até 6 km', '#e0a100', 9.90, 35, 55, 35, 1, 6) returning id into v_z2;
    insert into zone_bairros (zone_id, bairro_id, store_id)
    select case when d <= 3 then v_z1 else v_z2 end, id, v_loja from (
      select b.id, st_distance(st_centroid(b.geom)::geography, st_setsrid(st_makepoint(v_unid.lon, v_unid.lat), 4326)::geography) / 1000 * 1.3 as d
      from geo_bairros b where b.municipio_nome = 'Rio de Janeiro') x
    where d <= 6;

    -- salão
    insert into dining_tables (store_id, numero, area, lugares, forma)
    select v_loja, n, case when n <= 6 then 'Salão' else 'Varanda' end, case when n % 3 = 0 then 6 else 4 end, case when n % 4 = 0 then 'redonda' else 'quadrada' end
    from generate_series(1, 8) n;
  end loop;

  -- fregueses da rede (valem em todas as unidades)
  for v_i in 1..60 loop
    insert into customers (org_id, nome, telefone, aceita_marketing, created_at, canal_origem)
    values (v_org, v_nomes[1 + (v_i - 1) % 30] || ' ' || v_sobre[1 + (v_i * 7) % 10], '2199' || lpad((7000000 + v_i * 131)::text, 7, '0'),
            v_i % 3 <> 0, now() - make_interval(days => (v_i * 37) % 60, hours => v_i % 12), 'Loja própria')
    returning id into v_cli;
    v_clientes := v_clientes || v_cli;
  end loop;

  -- uma semana de pedidos em cada unidade (hoje até a hora atual)
  for v_i in 1..3 loop
    v_loja := v_lojas[v_i];
    select id into v_z1 from delivery_zones where store_id = v_loja and raio_km = 3;
    select id into v_z2 from delivery_zones where store_id = v_loja and raio_km = 6;
    for v_dia in 0..6 loop
      v_n := case v_i when 1 then 26 when 2 then 20 else 12 end + floor(random() * 6)::int - 3;
      if v_dia = 0 then v_n := greatest(2, round(v_n * least(1, extract(hour from now() at time zone 'America/Sao_Paulo') / 23.0))::int); end if;
      for v_j in 1..v_n loop
        -- 15 fregueses compram nas três unidades; os outros ficam mais na unidade "deles"
        v_cli := case when random() < 0.3 then v_clientes[1 + floor(random() * 15)::int] else v_clientes[16 + ((v_i - 1) * 15 + floor(random() * 15)::int) % 45] end;
        v_modo := case when random() < case v_i when 1 then 0.6 when 2 then 0.45 else 0.75 end then 'entrega' when random() < 0.45 then 'retirada' when v_i = 3 then 'retirada' else 'mesa' end;
        v_quando := (date_trunc('day', now() at time zone 'America/Sao_Paulo') - make_interval(days => v_dia) + make_interval(hours => 11 + floor(random() * 11)::int, mins => floor(random() * 60)::int)) at time zone 'America/Sao_Paulo';
        if v_quando > now() then v_quando := now() - make_interval(mins => 5 + floor(random() * 90)::int); end if;
        v_status := case when v_dia > 0 or v_quando < now() - interval '2 hours' then case when random() < 0.04 then 'cancelado' else 'entregue' end
                         else (array['novo','preparo','pronto','rota','entregue'])[1 + floor(random() * 5)::int] end;
        if v_modo <> 'entrega' and v_status = 'rota' then v_status := 'pronto'; end if;
        v_taxa := case when v_modo = 'entrega' then case when random() < 0.6 then 5.90 else 9.90 end else 0 end;
        insert into orders (store_id, customer_id, status, modo, mesa, zone_id, subtotal, taxa_entrega, total, pagamento, pago, canal, created_at, updated_at)
        values (v_loja, v_cli, v_status, v_modo, case when v_modo = 'mesa' then (1 + floor(random() * 8)::int)::text end,
                case when v_modo = 'entrega' then case when v_taxa = 5.90 then v_z1 else v_z2 end end,
                0, v_taxa, 0, (array['pix','cartao','dinheiro','pix','cartao'])[1 + floor(random() * 5)::int], v_status = 'entregue', 'Loja própria', v_quando, v_quando)
        returning id into v_ped;
        v_sub := 0;
        for v_prods in select id, nome, coalesce(preco_promo, preco) as preco from products where store_id = v_loja order by random() limit 1 + floor(random() * 3)::int loop
          v_qtd := 1 + floor(random() * 2)::int;
          insert into order_items (order_id, product_id, nome, qtd, unit) values (v_ped, v_prods.id, v_prods.nome, v_qtd, v_prods.preco);
          v_sub := v_sub + v_qtd * v_prods.preco;
        end loop;
        update orders set subtotal = v_sub, total = v_sub + v_taxa where id = v_ped;
      end loop;
    end loop;
  end loop;
end $seed$;

alter table public.orders enable trigger pedido_loja_aberta;
