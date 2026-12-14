do $t$
declare v_user uuid; v_org uuid; v_loja uuid; v_prod uuid; r jsonb := '{}'::jsonb; x jsonb;
begin
  select id into v_user from auth.users where email = 'demo@fregues.app';
  select id into v_org from organizations where rede_slug = 'rede-teste';
  select id into v_loja from stores where slug = 'rede-teste-tijuca';
  insert into memberships (org_id, user_id, role, store_id) values (v_org, v_user, 'dono', null);
  perform set_config('request.jwt.claims', json_build_object('sub', v_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  x := rede_resumo(v_org, 7);
  r := r || jsonb_build_object('resumo_unid', jsonb_array_length(x->'unidades'), 'tem_anterior', (x->'unidades'->0) ? 'faturamento_anterior', 'caixa_desde', (x->'unidades'->0) ? 'caixa_desde');
  x := rede_fregueses(v_org);
  r := r || jsonb_build_object('fregueses', jsonb_array_length(x->'clientes'), 'fr_unid', x->'unidades'->0, 'bairros', jsonb_array_length(x->'bairros'), 'bairro1', x->'bairros'->0);
  x := rede_relatorio(v_org, 7);
  r := r || jsonb_build_object('rel_dias', jsonb_array_length(x->'dias'), 'rel_horas', jsonb_array_length(x->'horas'), 'rel_prod1', x->'produtos'->0, 'rel_pag', jsonb_array_length(x->'pagamentos'));
  x := rede_prejuizos(v_org, 30);
  r := r || jsonb_build_object('prej_unid', jsonb_array_length(x->'unidades'));
  -- muda um preço na Tijuca como dono
  select id into v_prod from products where store_id = v_loja order by nome limit 1;
  update products set preco = preco + 3 where id = v_prod;
  update products set esgotado = true where id = v_prod;
  x := rede_alteracoes(v_org, 30, null);
  r := r || jsonb_build_object('alteracoes', jsonb_array_length(x), 'alt1', x->0);
  x := rede_precos(v_org);
  r := r || jsonb_build_object('precos', jsonb_array_length(x), 'preco1', x->0);
  perform rede_salvar_config(v_org, '{"instagram":"@redeteste","whatsapp":"(21) 99999-0000","avisos":{"cardapio":true,"queda":false,"caixa":true}}'::jsonb);
  r := r || jsonb_build_object('config', rede_config(v_org) - 'unidades', 'publica', rede_publica('rede-teste') - 'unidades');
  -- vira analista
  execute 'reset role';
  update memberships set role = 'analista' where org_id = v_org and user_id = v_user;
  execute 'set local role authenticated';
  r := r || jsonb_build_object('analista_pode_loja', pode_loja(v_loja), 'analista_central', sou_central(v_org),
    'analista_resumo', jsonb_array_length(rede_resumo(v_org, 1)->'unidades'),
    'analista_ve_pedidos', (select count(*) from orders where store_id = v_loja));
  begin perform rede_salvar_config(v_org, '{"nome":"x"}'::jsonb); r := r || '{"analista_edita":"EDITOU (ERRO)"}';
  exception when others then r := r || '{"analista_edita":"bloqueado ok"}'; end;
  execute 'reset role';
  raise exception 'RESULTADO %', r;
end $t$;
