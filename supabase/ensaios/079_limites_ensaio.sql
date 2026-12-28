-- Ensaio da 079 (dentro de begin … rollback): nada fica gravado.
do $t$
declare
  r jsonb := '{}'; v_store uuid; v_prod uuid; v_res jsonb; i int; v_ok int := 0; v_msg text; v_mesa int;
begin
  select id into v_store from stores where slug = 'rede-teste-tijuca';
  update stores set demonstracao = false, horarios = null, pausa_ate = null, aberta = true, publicada = true, retirada_ativa = true, aceita_dinheiro = true where id = v_store;
  select p.id into v_prod from products p join categories c on c.id = p.category_id
   where p.store_id = v_store and not p.esgotado and c.canal <> 'salao' and p.dias is null
     and not exists (select 1 from option_groups g where g.product_id = p.id and (g.tamanho or g.min > 0)) limit 1;
  perform set_config('request.headers', '{"x-forwarded-for":"200.1.2.3, 10.0.0.1"}', true);
  r := r || jsonb_build_object('ip_lido', public._ip_requisicao());

  -- 1) mesmo telefone: 3 passam, o 4º para
  for i in 1..4 loop
    begin
      perform place_order('rede-teste-tijuca', jsonb_build_object('modo', 'retirada', 'pagamento', 'dinheiro',
        'cliente', jsonb_build_object('nome', 'Ensaio', 'telefone', '21999990001'), 'itens', jsonb_build_array(jsonb_build_object('product_id', v_prod, 'qtd', 1))));
      v_ok := v_ok + 1;
    exception when others then v_msg := sqlerrm;
    end;
  end loop;
  r := r || jsonb_build_object('mesmo_tel_passaram', v_ok, 'mesmo_tel_msg', v_msg);

  -- 2) telefones diferentes, mesma conexão: soma 3 já feitos; até 10 passam, o 11º para
  v_ok := 0; v_msg := null;
  for i in 2..9 loop
    begin
      perform place_order('rede-teste-tijuca', jsonb_build_object('modo', 'retirada', 'pagamento', 'dinheiro',
        'cliente', jsonb_build_object('nome', 'Ensaio', 'telefone', '2199999' || lpad(i::text, 4, '0')), 'itens', jsonb_build_array(jsonb_build_object('product_id', v_prod, 'qtd', 1))));
      v_ok := v_ok + 1;
    exception when others then v_msg := sqlerrm;
    end;
  end loop;
  r := r || jsonb_build_object('mesma_conexao_passaram_mais', v_ok, 'mesma_conexao_msg', v_msg);

  -- 3) outra conexão continua pedindo normal
  perform set_config('request.headers', '{"cf-connecting-ip":"177.9.9.9"}', true);
  begin
    perform place_order('rede-teste-tijuca', jsonb_build_object('modo', 'retirada', 'pagamento', 'dinheiro',
      'cliente', jsonb_build_object('nome', 'Outro', 'telefone', '21988887777'), 'itens', jsonb_build_array(jsonb_build_object('product_id', v_prod, 'qtd', 1))));
    r := r || '{"outra_conexao":"passou"}';
  exception when others then r := r || jsonb_build_object('outra_conexao', sqlerrm); end;

  -- 4) QR da mesa: 10 passam, o 11º para
  select numero into v_mesa from dining_tables where store_id = v_store and ativa order by numero limit 1;
  v_ok := 0; v_msg := null;
  for i in 1..11 loop
    begin
      perform mesa_pedir('rede-teste-tijuca', v_mesa, jsonb_build_array(jsonb_build_object('produto', v_prod, 'qtd', 1)));
      v_ok := v_ok + 1;
    exception when others then v_msg := sqlerrm;
    end;
    -- o limite de 10 itens por minuto já existia: tira os itens da conta para testar o novo limite
    update tab_items set criado_em = now() - interval '2 minutes' where tab_id in (select id from tabs where table_id in (select id from dining_tables where store_id = v_store and numero = v_mesa));
  end loop;
  r := r || jsonb_build_object('mesa_passaram', v_ok, 'mesa_msg', v_msg, 'mesa_numero', v_mesa);

  -- 5) formulário do site
  v_ok := 0; v_msg := null;
  for i in 1..4 loop
    begin perform limitar_uso('lead:200.1.2.3', 3, 60); v_ok := v_ok + 1;
    exception when others then v_msg := sqlerrm; end;
  end loop;
  r := r || jsonb_build_object('lead_passaram', v_ok, 'lead_msg', v_msg);
  raise exception 'RESULTADO %', r;
end $t$;
