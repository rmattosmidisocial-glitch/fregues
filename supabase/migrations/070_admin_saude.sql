-- Admin: saúde de cada cliente, passo a passo de implantação e funil de teste.
-- Só números e "sim/não" por etapa. Nada da operação do dono (pedidos, clientes, cardápio) sai daqui.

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
    (select count(*) from public.orders x where x.store_id = s.id and x.status <> 'cancelado' and x.created_at > now() - interval '7 days'),
    (select count(*) from public.orders x where x.store_id = s.id and x.status <> 'cancelado' and x.created_at <= now() - interval '7 days' and x.created_at > now() - interval '14 days'),
    (select min(x.created_at) from public.orders x where x.store_id = s.id and x.status <> 'cancelado'),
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
