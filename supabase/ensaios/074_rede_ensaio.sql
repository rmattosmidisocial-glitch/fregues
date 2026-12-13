do $t$
declare
  v_user uuid; v_org uuid; v_loja uuid; v_nova jsonb; v_nova_id uuid; r jsonb := '{}'::jsonb; n int; x jsonb;
begin
  select id into v_user from auth.users where email = 'demo@fregues.app';
  select s.org_id, s.id into v_org, v_loja from stores s where s.slug = 'brasa-burger';
  r := r || jsonb_build_object('politicas_antigas', (select count(*) from pg_policies where schemaname='public' and (coalesce(qual,'') ~ 'is_member\((public\.)?store_org\(' or coalesce(with_check,'') ~ 'is_member\((public\.)?store_org\(')));
  r := r || jsonb_build_object('funcoes_antigas', (select count(*) from pg_proc p join pg_namespace ns on ns.oid=p.pronamespace where ns.nspname='public' and p.proname not in ('pode_loja','papel_na_loja','sou_central') and (p.prosrc ~ 'is_member\((public\.)?store_org\(' or p.prosrc ~ 'meu_papel\((public\.)?store_org\(')));
  -- vira dono da rede no ensaio
  update memberships set role = 'dono', store_id = null where org_id = v_org and user_id = v_user;
  update subscriptions set plan_id = 'rede' where org_id = v_org;
  perform set_config('request.jwt.claims', json_build_object('sub', v_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  r := r || jsonb_build_object('lojas_antes', (select count(*) from minhas_lojas()));
  r := r || jsonb_build_object('pedidos_visiveis_central', (select count(*) from orders where store_id = v_loja));
  v_nova := rede_criar_unidade(v_org, 'Brasa Ensaio Tijuca', 'Unidade 2', 'Tijuca', v_loja);
  v_nova_id := (v_nova->>'id')::uuid;
  r := r || jsonb_build_object('nova', v_nova, 'lojas_depois', (select count(*) from minhas_lojas()));
  r := r || jsonb_build_object('produtos_origem', (select count(*) from products where store_id = v_loja), 'produtos_copia', (select count(*) from products where store_id = v_nova_id),
                               'opcoes_origem', (select count(*) from options o join option_groups g on g.id=o.group_id join products p on p.id=g.product_id where p.store_id = v_loja),
                               'opcoes_copia', (select count(*) from options o join option_groups g on g.id=o.group_id join products p on p.id=g.product_id where p.store_id = v_nova_id));
  x := rede_resumo(v_org, 7);
  r := r || jsonb_build_object('resumo_unidades', jsonb_array_length(x->'unidades'), 'resumo_fat', (select sum((u->>'faturamento')::numeric) from jsonb_array_elements(x->'unidades') u));
  perform rede_definir_link(v_org, 'brasa-ensaio');
  r := r || jsonb_build_object('publica', (select jsonb_array_length(rede_publica('brasa-ensaio')->'unidades')));
  -- agora vira gerente só da unidade nova
  execute 'reset role';
  update memberships set role = 'gerente', store_id = v_nova_id where org_id = v_org and user_id = v_user;
  execute 'set local role authenticated';
  r := r || jsonb_build_object('gerente_lojas', (select jsonb_agg(slug) from minhas_lojas()),
                               'gerente_ve_pedidos_outra', (select count(*) from orders where store_id = v_loja),
                               'gerente_ve_produtos_outra', (select count(*) from products where store_id = v_loja),
                               'gerente_ve_produtos_dele', (select count(*) from products where store_id = v_nova_id),
                               'gerente_pode_outra', pode_loja(v_loja), 'gerente_pode_dele', pode_loja(v_nova_id),
                               'gerente_fregueses', (select count(*) from customers where org_id = v_org));
  begin
    perform rede_resumo(v_org, 1);
    r := r || jsonb_build_object('gerente_central', 'VIU (ERRO)');
  exception when others then r := r || jsonb_build_object('gerente_central', 'bloqueado ok');
  end;
  begin
    update stores set nome = 'hack' where id = v_loja;
    get diagnostics n = row_count;
    r := r || jsonb_build_object('gerente_edita_outra', n);
  exception when others then r := r || jsonb_build_object('gerente_edita_outra', 'erro: ' || sqlerrm);
  end;
  execute 'reset role';
  raise exception 'RESULTADO %', r;
end $t$;
