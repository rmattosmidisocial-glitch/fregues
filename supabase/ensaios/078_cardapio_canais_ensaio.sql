-- Ensaio da 078 (roda dentro de begin … rollback): nada fica gravado.
do $t$
declare
  r jsonb := '{}'; v_store uuid; v_org uuid; v_user uuid; v_q uuid; v_e uuid; v_b uuid; v_g text; v_m text; v_amanha int; v_res jsonb;
begin
  select id, org_id into v_store, v_org from stores where slug = 'rede-teste-tijuca';
  select id into v_user from auth.users order by created_at limit 1;
  insert into memberships (org_id, user_id, role) values (v_org, v_user, 'dono') on conflict do nothing;
  update memberships set role = 'dono', store_id = null where org_id = v_org and user_id = v_user;
  v_amanha := (extract(dow from (now() at time zone 'America/Sao_Paulo'))::int + 1) % 7;

  perform set_config('request.jwt.claims', json_build_object('sub', v_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  v_q := produto_salvar(v_store, jsonb_build_object('categoria', 'Quentinhas TESTE', 'nome', 'Frango TESTE', 'preco', 0,
           'grupos', jsonb_build_array(jsonb_build_object('nome', 'Tamanho', 'tamanho', true, 'itens', jsonb_build_array(jsonb_build_object('nome', 'M', 'preco', 18), jsonb_build_object('nome', 'G', 'preco', 23))),
                                       jsonb_build_object('nome', 'Acompanha', 'min', 1, 'max', 1, 'itens', jsonb_build_array(jsonb_build_object('nome', 'Fritas', 'preco', 0), jsonb_build_object('nome', 'Purê', 'preco', 0))))));
  v_e := produto_salvar(v_store, jsonb_build_object('categoria', 'Executivos TESTE', 'nome', 'Estrogonofe TESTE', 'preco', 23, 'dias', jsonb_build_array(v_amanha)));
  v_b := produto_salvar(v_store, jsonb_build_object('categoria', 'Bebidas TESTE', 'nome', 'Coca TESTE', 'preco', 8, 'preco_delivery', 9));
  update categories set canal = 'delivery' where store_id = v_store and nome = 'Quentinhas TESTE';
  update categories set canal = 'salao' where store_id = v_store and nome = 'Executivos TESTE';
  execute 'reset role';

  select o.id::text into v_g from options o join option_groups g on g.id = o.group_id where g.product_id = v_q and g.tamanho and o.nome = 'G';
  select o.id::text into v_m from options o join option_groups g on g.id = o.group_id where g.product_id = v_q and g.tamanho and o.nome = 'M';
  r := r || jsonb_build_object(
    'q_preco_base', (select preco from products where id = v_q),
    'q_grupos', (select jsonb_agg(jsonb_build_object('nome', nome, 'tam', tamanho, 'min', min, 'max', max, 'ordem', ordem) order by ordem) from option_groups where product_id = v_q),
    'q_G_delivery', _item_preco(v_q, v_g, 'delivery'),
    'q_M_balcao', _item_preco(v_q, v_m, 'balcao'),
    'q_nome_G', _item_nome(v_q, v_g),
    'e_dias', (select dias from products where id = v_e),
    'b_salao', _item_preco(v_b, null, 'salao'),
    'b_delivery', _item_preco(v_b, null, 'delivery'));
  begin perform _item_preco(v_q, null, 'delivery'); r := r || '{"q_sem_tamanho":"PASSOU (ERRO)"}';
  exception when others then r := r || jsonb_build_object('q_sem_tamanho', sqlerrm); end;
  begin perform _item_preco(v_q, v_g, 'salao'); r := r || '{"q_no_salao":"PASSOU (ERRO)"}';
  exception when others then r := r || jsonb_build_object('q_no_salao', sqlerrm); end;
  begin perform _item_preco(v_e, null, 'salao'); r := r || '{"e_outro_dia":"PASSOU (ERRO)"}';
  exception when others then r := r || jsonb_build_object('e_outro_dia', sqlerrm); end;
  update products set dias = null where id = v_e;
  begin perform _item_preco(v_e, null, 'delivery'); r := r || '{"e_no_delivery":"PASSOU (ERRO)"}';
  exception when others then r := r || jsonb_build_object('e_no_delivery', sqlerrm); end;
  r := r || jsonb_build_object('e_salao', _item_preco(v_e, null, 'salao'), 'e_balcao', _item_preco(v_e, null, 'balcao'));

  -- pedido de retirada pelo link (loja aberta só durante o ensaio)
  update stores set aberta = true, publicada = true, retirada_ativa = true, aceita_dinheiro = true where id = v_store;
  v_res := place_order('rede-teste-tijuca', jsonb_build_object('modo', 'retirada', 'pagamento', 'dinheiro',
             'cliente', jsonb_build_object('nome', 'Ensaio', 'telefone', '21999990001'),
             'itens', jsonb_build_array(
               jsonb_build_object('product_id', v_q, 'qtd', 2, 'escolhas', jsonb_build_array(v_g, (select o.id from options o join option_groups g on g.id = o.group_id where g.product_id = v_q and not g.tamanho and o.nome = 'Purê'))),
               jsonb_build_object('product_id', v_b, 'qtd', 1))));
  r := r || jsonb_build_object('pedido_total', v_res->'total',
    'pedido_itens', (select jsonb_agg(jsonb_build_object('nome', nome, 'unit', unit, 'esc', escolhas)) from order_items where order_id = (v_res->>'id')::uuid));
  begin
    perform place_order('rede-teste-tijuca', jsonb_build_object('modo', 'retirada', 'pagamento', 'dinheiro',
             'cliente', jsonb_build_object('nome', 'Ensaio', 'telefone', '21999990001'),
             'itens', jsonb_build_array(jsonb_build_object('product_id', v_e, 'qtd', 1))));
    r := r || '{"link_item_salao":"PASSOU (ERRO)"}';
  exception when others then r := r || jsonb_build_object('link_item_salao', sqlerrm); end;

  -- balcão e comanda usam o tamanho
  r := r || jsonb_build_object('balcao_patch', position('_item_preco' in pg_get_functiondef(
            (select p.oid from pg_proc p where p.proname = 'venda_balcao' and p.pronamespace = 'public'::regnamespace order by p.pronargs desc limit 1))) > 0,
    'lancar_patch', position('_item_preco' in pg_get_functiondef('public._lancar(uuid, jsonb, text)'::regprocedure)) > 0);
  raise exception 'RESULTADO %', r;
end $t$;
