-- 075 · Admin com rede: pedidos, vendas e saúde somam todas as unidades da empresa (antes, só a primeira loja).

create or replace function public.admin_clientes()
returns table (
  org_id uuid, empresa text, loja text, slug text, bairro text, publicada boolean,
  plano text, status text, valor numeric, proximo_vencimento date, teste_ate date,
  responsavel text, telefone text, email text, observacao text, criado_em timestamptz,
  pedidos_30d bigint, vendas_30d numeric, fregueses bigint, ultimo_pedido timestamptz, usuarios bigint, convites_pendentes bigint,
  demo boolean
) language plpgsql stable security definer set search_path = public as $$
begin
  perform public.exigir_admin();
  return query
  select o.id, o.nome, s.nome, s.slug, s.bairro, s.publicada,
         sub.plan_id, coalesce(sub.status, 'teste'), sub.valor, sub.proximo_vencimento, sub.teste_ate,
         sub.responsavel, sub.telefone, sub.email, sub.observacao, o.created_at,
         (select count(*) from public.orders x where x.store_id in (select st2.id from public.stores st2 where st2.org_id = o.id) and x.created_at > now() - interval '30 days' and x.status <> 'cancelado'),
         coalesce((select sum(x.total) from public.orders x where x.store_id in (select st2.id from public.stores st2 where st2.org_id = o.id) and x.created_at > now() - interval '30 days' and x.status <> 'cancelado'), 0),
         (select count(*) from public.customers c where c.org_id = o.id),
         (select max(x.created_at) from public.orders x where x.store_id in (select st2.id from public.stores st2 where st2.org_id = o.id)),
         (select count(*) from public.memberships m where m.org_id = o.id),
         (select count(*) from public.invites i where i.org_id = o.id and i.aceito_em is null),
         o.demo
  from public.organizations o
  left join lateral (select * from public.stores st where st.org_id = o.id order by st.created_at limit 1) s on true
  left join public.subscriptions sub on sub.org_id = o.id
  order by o.demo, o.created_at desc;
end $$;
revoke all on function public.admin_clientes() from public, anon;
grant execute on function public.admin_clientes() to authenticated;

create or replace function public.admin_saude()
returns table (
  org_id uuid,
  pedidos_7d bigint,
  pedidos_7d_antes bigint,
  primeiro_pedido_em timestamptz,
  ultimo_login timestamptz,
  usuarios bigint,
  primeira_paga_em timestamptz,
  et_publicada boolean,
  et_cardapio boolean,
  et_visual boolean,
  et_horarios boolean,
  et_pagamento boolean,
  et_entrega boolean,
  et_whatsapp boolean,
  rec_automacoes boolean,
  rec_cupons boolean,
  rec_fidelidade boolean,
  rec_mesas boolean,
  rec_whatsapp_auto boolean,
  rec_pagamento_online boolean,
  rec_nota_fiscal boolean,
  rec_meta boolean,
  rec_link boolean
) language plpgsql stable security definer set search_path = public as $$
begin
  perform public.exigir_admin();
  return query
  select o.id,
    (select count(*) from public.orders x where x.store_id in (select st2.id from public.stores st2 where st2.org_id = o.id) and x.status <> 'cancelado' and x.created_at > now() - interval '7 days'),
    (select count(*) from public.orders x where x.store_id in (select st2.id from public.stores st2 where st2.org_id = o.id) and x.status <> 'cancelado' and x.created_at <= now() - interval '7 days' and x.created_at > now() - interval '14 days'),
    (select min(x.created_at) from public.orders x where x.store_id in (select st2.id from public.stores st2 where st2.org_id = o.id) and x.status <> 'cancelado'),
    (select max(u.last_sign_in_at) from public.memberships m join auth.users u on u.id = m.user_id where m.org_id = o.id),
    (select count(*) from public.memberships m where m.org_id = o.id),
    (select min(i.pago_em) from public.invoices i where i.org_id = o.id and i.status = 'paga'),
    coalesce(s.publicada, false),
    (select count(*) from public.products p where p.store_id = s.id) >= 5,
    coalesce(s.logo_url, '') <> '',
    s.horarios is not null and s.horarios::text not in ('null', '{}', '[]', ''),
    coalesce(s.aceita_dinheiro, false) or coalesce(s.aceita_cartao, false) or coalesce(s.pix_chave, '') <> '' or coalesce(s.pagamento_online_ok, false) or coalesce(s.pix_na_entrega, false),
    exists (select 1 from public.delivery_zones z where z.store_id = s.id) or (coalesce(s.retirada_ativa, false) and not coalesce(s.entrega_ativa, true)),
    coalesce(s.whatsapp, '') <> '',
    exists (select 1 from public.automacoes a where a.store_id = s.id and a.ligada),
    exists (select 1 from public.cupons c where c.store_id = s.id),
    coalesce(s.cashback_ativo, false),
    exists (select 1 from public.dining_tables t where t.store_id = s.id),
    coalesce(s.whatsapp_ok, false),
    coalesce(s.pagamento_online_ok, false),
    coalesce(s.nfce_ok, false),
    coalesce(s.meta_pixel_id, '') <> '',
    exists (select 1 from public.link_pages l where l.store_id = s.id)
  from public.organizations o
  left join lateral (select * from public.stores st where st.org_id = o.id order by st.created_at limit 1) s on true;
end $$;
revoke all on function public.admin_saude() from public, anon;
grant execute on function public.admin_saude() to authenticated;
