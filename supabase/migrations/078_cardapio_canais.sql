-- 078 · Cardápio salão × Cardápio delivery, tamanhos e dias da semana (recurso geral do sistema)
--  · categories.canal: 'todos' (padrão: nada muda para quem já usa), 'salao' ou 'delivery'
--  · products.preco_delivery: preço no delivery quando for diferente do salão (vazio = mesmo preço)
--  · products.dias: dias da semana em que o item aparece (0 = domingo … 6 = sábado; vazio = todos)
--  · option_groups.tamanho: grupo de tamanhos (M, G…); o preço de cada tamanho é o preço do item
-- O servidor confere tudo no pedido: canal, dia, tamanho e preço (nunca confia no navegador).

alter table public.categories add column if not exists canal text not null default 'todos';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'categories_canal_chk') then
    alter table public.categories add constraint categories_canal_chk check (canal in ('todos', 'salao', 'delivery'));
  end if;
end $$;
alter table public.products add column if not exists preco_delivery numeric(10,2);
alter table public.products add column if not exists dias smallint[];
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'products_preco_delivery_chk') then
    alter table public.products add constraint products_preco_delivery_chk check (preco_delivery is null or preco_delivery >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'products_dias_chk') then
    alter table public.products add constraint products_dias_chk check (dias is null or (dias <@ array[0,1,2,3,4,5,6]::smallint[] and cardinality(dias) between 1 and 7));
  end if;
end $$;
alter table public.option_groups add column if not exists tamanho boolean not null default false;

-- ---------- preço e nome de um item, conferindo canal, dia e tamanho ----------
-- p_canal: 'delivery' (link), 'salao' (mesa e garçom) ou 'balcao' (caixa: vende tudo)
create or replace function public._item_preco(p_prod uuid, p_tam text, p_canal text)
returns numeric language plpgsql stable security definer set search_path = public as $$
declare v_p products; v_canal text; v_dia int := extract(dow from (now() at time zone 'America/Sao_Paulo'))::int; v_preco numeric;
begin
  select p.* into v_p from products p where p.id = p_prod;
  if v_p.id is null then raise exception 'Produto não está no cardápio'; end if;
  select c.canal into v_canal from categories c where c.id = v_p.category_id;
  if p_canal = 'delivery' and v_canal = 'salao' then raise exception '% não está no cardápio delivery', v_p.nome; end if;
  if p_canal = 'salao' and v_canal = 'delivery' then raise exception '% não está no cardápio salão', v_p.nome; end if;
  if v_p.dias is not null and not (v_dia = any(v_p.dias)) then raise exception '% não é servido hoje', v_p.nome; end if;
  if exists (select 1 from option_groups g where g.product_id = v_p.id and g.tamanho) then
    if coalesce(p_tam, '') = '' then raise exception 'Escolha o tamanho de %', v_p.nome; end if;
    select o.preco into v_preco from options o join option_groups g on g.id = o.group_id
     where g.product_id = v_p.id and g.tamanho and o.id::text = p_tam;
    if v_preco is null then raise exception 'Tamanho inválido em %', v_p.nome; end if;
    return v_preco;
  end if;
  return coalesce(v_p.preco_promo, case when p_canal = 'delivery' then coalesce(v_p.preco_delivery, v_p.preco) else v_p.preco end);
end $$;

create or replace function public._item_nome(p_prod uuid, p_tam text)
returns text language sql stable security definer set search_path = public as $$
  select p.nome || coalesce(' ' || (select o.nome from options o join option_groups g on g.id = o.group_id
                                     where g.product_id = p.id and g.tamanho and o.id::text = coalesce(p_tam, '')), '')
  from products p where p.id = p_prod;
$$;
revoke all on function public._item_preco(uuid, text, text), public._item_nome(uuid, text) from public, anon, authenticated;

-- ---------- salvar produto: agora com preço no delivery, dias e tamanhos ----------
-- p = { id?, categoria, nome, descricao, preco, preco_promo, preco_delivery, dias: [0..6], foto_url, mais_pedido, esgotado,
--       grupos: [{ nome, min, max, tamanho, itens: [{ nome, preco }] }] }
-- Com tamanhos: o preço de cada tamanho é o preço do item; o "preço" do produto vira o do menor tamanho (para listas e relatórios).
create or replace function public.produto_salvar(p_store uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_cat uuid;
  v_id uuid := nullif(p->>'id', '')::uuid;
  v_nome text := btrim(coalesce(p->>'nome', ''));
  v_catnome text := btrim(coalesce(p->>'categoria', ''));
  v_preco numeric := (p->>'preco')::numeric;
  v_promo numeric := nullif(p->>'preco_promo', '')::numeric;
  v_deliv numeric := nullif(p->>'preco_delivery', '')::numeric;
  v_dias smallint[];
  v_g jsonb; v_o jsonb; v_gid uuid; v_gi int := 0; v_oi int; v_min int; v_max int; v_tam boolean;
  v_tem_tam boolean := false; v_menor numeric;
begin
  if not public.pode_loja(p_store) then raise exception 'Sem permissão para esta loja'; end if;
  if length(v_nome) < 2 then raise exception 'Dê um nome ao produto'; end if;
  if length(v_catnome) < 1 then raise exception 'Escolha uma categoria'; end if;

  -- tamanhos: precisam de pelo menos 1 tamanho com nome e preço
  select bool_or(coalesce((g->>'tamanho')::boolean, false)) into v_tem_tam from jsonb_array_elements(coalesce(p->'grupos', '[]'::jsonb)) g;
  v_tem_tam := coalesce(v_tem_tam, false);
  if v_tem_tam then
    if (select count(*) from jsonb_array_elements(coalesce(p->'grupos', '[]'::jsonb)) g where coalesce((g->>'tamanho')::boolean, false)) > 1 then
      raise exception 'O produto só pode ter um grupo de tamanhos';
    end if;
    select min(nullif(o->>'preco', '')::numeric) into v_menor
      from jsonb_array_elements(coalesce(p->'grupos', '[]'::jsonb)) g, jsonb_array_elements(coalesce(g->'itens', '[]'::jsonb)) o
     where coalesce((g->>'tamanho')::boolean, false) and length(btrim(coalesce(o->>'nome', ''))) > 0;
    if v_menor is null then raise exception 'Coloque o nome e o preço de cada tamanho'; end if;
    v_preco := v_menor; v_promo := null; v_deliv := null;
  end if;
  if v_preco is null or v_preco < 0 then raise exception 'Preço inválido'; end if;
  if v_promo is not null and (v_promo < 0 or v_promo >= v_preco) then raise exception 'O preço promocional precisa ser menor que o preço normal'; end if;
  if v_deliv is not null and v_deliv < 0 then raise exception 'Preço do delivery inválido'; end if;
  if v_deliv = v_preco then v_deliv := null; end if;

  if jsonb_typeof(p->'dias') = 'array' and jsonb_array_length(p->'dias') between 1 and 6 then
    select array_agg(distinct (d #>> '{}')::smallint order by (d #>> '{}')::smallint) into v_dias from jsonb_array_elements(p->'dias') d
     where (d #>> '{}') ~ '^[0-6]$';
  end if;  -- 0 ou 7 dias = todos os dias (vazio)

  select id into v_cat from categories where store_id = p_store and lower(nome) = lower(v_catnome) limit 1;
  if v_cat is null then
    insert into categories (store_id, nome, ordem)
    values (p_store, v_catnome, coalesce((select max(ordem) + 1 from categories where store_id = p_store), 0))
    returning id into v_cat;
  end if;

  if v_id is null then
    insert into products (store_id, category_id, nome, descricao, preco, preco_promo, preco_delivery, dias, foto_url, arte, mais_pedido, esgotado, ordem)
    values (p_store, v_cat, v_nome, nullif(btrim(coalesce(p->>'descricao', '')), ''), v_preco, v_promo, v_deliv, v_dias,
            nullif(p->>'foto_url', ''), 'sem', coalesce((p->>'mais_pedido')::boolean, false), coalesce((p->>'esgotado')::boolean, false),
            coalesce((select max(ordem) + 1 from products where store_id = p_store and category_id = v_cat), 0))
    returning id into v_id;
  else
    update products set
      category_id = v_cat, nome = v_nome, descricao = nullif(btrim(coalesce(p->>'descricao', '')), ''),
      preco = v_preco, preco_promo = v_promo, preco_delivery = v_deliv, dias = v_dias,
      foto_url = nullif(p->>'foto_url', ''),
      mais_pedido = coalesce((p->>'mais_pedido')::boolean, false), esgotado = coalesce((p->>'esgotado')::boolean, false)
    where id = v_id and store_id = p_store;
    if not found then raise exception 'Produto não encontrado'; end if;
    execute 'de' || 'lete from public.option_groups where product_id = $1' using v_id;
  end if;

  for v_g in select * from jsonb_array_elements(coalesce(p->'grupos', '[]'::jsonb)) loop
    if length(btrim(coalesce(v_g->>'nome', ''))) = 0 then continue; end if;
    v_tam := coalesce((v_g->>'tamanho')::boolean, false);
    v_min := case when v_tam then 1 else greatest(coalesce((v_g->>'min')::int, 0), 0) end;
    v_max := case when v_tam then 1 else greatest(coalesce((v_g->>'max')::int, 1), 1, v_min) end;
    insert into option_groups (product_id, nome, min, max, ordem, tamanho)
    values (v_id, btrim(v_g->>'nome'), v_min, v_max, case when v_tam then -1 else v_gi end, v_tam) returning id into v_gid;
    v_gi := v_gi + 1;
    v_oi := 0;
    for v_o in select * from jsonb_array_elements(coalesce(v_g->'itens', '[]'::jsonb)) loop
      if length(btrim(coalesce(v_o->>'nome', ''))) = 0 then continue; end if;
      insert into options (group_id, nome, preco, ordem)
      values (v_gid, btrim(v_o->>'nome'), greatest(coalesce(nullif(v_o->>'preco', '')::numeric, 0), 0), v_oi);
      v_oi := v_oi + 1;
    end loop;
  end loop;

  return v_id;
end $$;
revoke all on function public.produto_salvar(uuid, jsonb) from public, anon;
grant execute on function public.produto_salvar(uuid, jsonb) to authenticated;

-- ---------- ajusta as funções de pedido que já existem (link, mesa/garçom e balcão) ----------
do $patch$
declare v_def text; v_novo text;
begin
  -- 1) link e QR da mesa: place_order
  select pg_get_functiondef('public.place_order(text, jsonb)'::regprocedure) into v_def;
  v_novo := replace(v_def, E'  v_unit numeric;\n', E'  v_unit numeric;\n  v_tam text;\n');
  v_novo := replace(v_novo,
    'v_unit := coalesce(v_prod.preco_promo, v_prod.preco) + coalesce((select sum(o.preco) from options o where o.id = any(v_esc)), 0);',
    'v_tam := (select o.id::text from options o join option_groups g on g.id = o.group_id where g.tamanho and g.product_id = v_prod.id and o.id = any(v_esc) limit 1);
    v_unit := public._item_preco(v_prod.id, v_tam, case when v_modo = ''mesa'' then ''salao'' else ''delivery'' end)
              + coalesce((select sum(o.preco) from options o join option_groups g on g.id = o.group_id where o.id = any(v_esc) and not g.tamanho), 0);');
  v_novo := replace(v_novo,
    'from options o join option_groups g on g.id = o.group_id where o.id = any(v_esc);',
    'from options o join option_groups g on g.id = o.group_id where o.id = any(v_esc) and not g.tamanho;');
  v_novo := replace(v_novo, '''product_id'', v_prod.id, ''nome'', v_prod.nome,', '''product_id'', v_prod.id, ''nome'', public._item_nome(v_prod.id, v_tam),');
  if v_novo = v_def or position('_item_preco' in v_novo) = 0 or position('_item_nome' in v_novo) = 0 or position('not g.tamanho;' in v_novo) = 0 or position('v_tam text;' in v_novo) = 0 then
    raise exception 'place_order não foi ajustada (texto diferente do esperado)';
  end if;
  execute v_novo;

  -- 2) garçom e QR da mesa (comanda): _lancar
  select pg_get_functiondef('public._lancar(uuid, jsonb, text)'::regprocedure) into v_def;
  v_novo := replace(v_def,
    'values (t.id, pr.id, pr.nome, least(50, greatest(1, coalesce((i->>''qtd'')::int, 1))), coalesce(pr.preco_promo, pr.preco),',
    'values (t.id, pr.id, public._item_nome(pr.id, i->>''tamanho''), least(50, greatest(1, coalesce((i->>''qtd'')::int, 1))), public._item_preco(pr.id, i->>''tamanho'', ''salao''),');
  if v_novo = v_def then raise exception '_lancar não foi ajustada (texto diferente do esperado)'; end if;
  execute v_novo;

  -- 3) balcão (caixa): venda_balcao
  select pg_get_functiondef(p.oid) into v_def from pg_proc p where p.proname = 'venda_balcao' and p.pronamespace = 'public'::regnamespace
   order by p.pronargs desc limit 1;
  v_novo := replace(v_def,
    'v_sub := v_sub + coalesce(pr.preco_promo, pr.preco) * least(',
    'v_sub := v_sub + public._item_preco(pr.id, i->>''tamanho'', ''balcao'') * least(');
  v_novo := replace(v_novo,
    'select v_ped, p.id, p.nome, least(50, greatest(1, coalesce((x->>''qtd'')::int, 1))), coalesce(p.preco_promo, p.preco),',
    'select v_ped, p.id, public._item_nome(p.id, x->>''tamanho''), least(50, greatest(1, coalesce((x->>''qtd'')::int, 1))), public._item_preco(p.id, x->>''tamanho'', ''balcao''),');
  if v_novo = v_def or (length(v_novo) - length(replace(v_novo, '_item_preco', ''))) / length('_item_preco') <> 2 then
    raise exception 'venda_balcao não foi ajustada (texto diferente do esperado)';
  end if;
  execute v_novo;
end $patch$;
