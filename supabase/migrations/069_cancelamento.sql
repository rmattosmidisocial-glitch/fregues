-- 069 · Cancelamento de pedido: o cliente vê quando a loja cancela, cancela sozinho antes da loja aceitar,
-- pede o cancelamento depois que a loja aceitou, e sabe o que acontece com o Pix (estorno).

alter table public.orders add column if not exists cancelado_por text check (cancelado_por is null or cancelado_por in ('loja', 'cliente'));
alter table public.orders add column if not exists cancelado_em timestamptz;
alter table public.orders add column if not exists cancelamento_pedido_em timestamptz;   -- o cliente pediu e a loja ainda não respondeu
alter table public.orders add column if not exists cancelamento_pedido_motivo text;
alter table public.orders add column if not exists cancelamento_recusado_em timestamptz;
-- estorno: processando (Mercado Pago, o servidor devolve) · feito · falhou · pendente (a loja devolve o Pix) · verificar (Pix na chave sem baixa: a loja confere se caiu)
alter table public.orders add column if not exists estorno_status text check (estorno_status is null or estorno_status in ('processando', 'feito', 'falhou', 'pendente', 'verificar'));
alter table public.orders add column if not exists estorno_valor numeric(10,2);
alter table public.orders add column if not exists estorno_em timestamptz;
alter table public.orders add column if not exists estorno_detalhe text;

-- o que fazer com o dinheiro quando o pedido é cancelado
create or replace function public._estorno_ao_cancelar(o public.orders) returns text
language sql immutable as $$
  select case
    when o.pago and coalesce(o.pagamento_ref, '') like 'mp:%' then 'processando'
    when o.pago and o.pagamento = 'pix' then 'pendente'
    when not o.pago and o.pagamento = 'pix' and not coalesce(o.pix_na_entrega, false) and o.modo in ('entrega', 'retirada') then 'verificar'
    else null end;
$$;

create or replace function public._cancelar(p_pedido uuid, p_motivo text, p_por text) returns void
language plpgsql security definer set search_path = public as $$
declare o public.orders; v_est text;
begin
  select * into o from public.orders where id = p_pedido for update;
  v_est := public._estorno_ao_cancelar(o);
  update public.orders set status = 'cancelado', cancelado_motivo = nullif(trim(p_motivo), ''), cancelado_por = p_por, cancelado_em = now(),
    cancelamento_pedido_em = null, estorno_status = v_est, estorno_valor = case when v_est is not null then o.total end
  where id = p_pedido;
end $$;
revoke all on function public._cancelar(uuid, text, text), public._estorno_ao_cancelar(public.orders) from public, anon, authenticated;

-- a loja cancela (mesma assinatura de antes)
create or replace function public.pedido_cancelar(p_pedido uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_pedido;
  if o.id is null or not public.is_member(public.store_org(o.store_id)) then raise exception 'Sem permissão'; end if;
  if o.status = 'entregue' then raise exception 'Pedido já entregue não pode ser cancelado'; end if;
  if o.status = 'cancelado' then return; end if;
  perform public._cancelar(p_pedido, p_motivo, case when o.cancelamento_pedido_em is not null then 'cliente' else 'loja' end);
end $$;

-- o cliente cancela sozinho (só enquanto a loja não aceitou) ou pede o cancelamento (depois de aceito)
create or replace function public.cliente_cancelar(p_id uuid, p_motivo text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_id for update;
  if o.id is null then raise exception 'Pedido não encontrado'; end if;
  if o.modo not in ('entrega', 'retirada') then raise exception 'Peça ao garçom para cancelar'; end if;
  if o.status = 'cancelado' then return jsonb_build_object('resultado', 'cancelado'); end if;
  if o.status = 'novo' then
    perform public._cancelar(p_id, coalesce(nullif(trim(p_motivo), ''), 'Cancelado pelo cliente'), 'cliente');
    return jsonb_build_object('resultado', 'cancelado');
  end if;
  if o.status in ('preparo', 'pronto') then
    if o.cancelamento_recusado_em is not null then raise exception 'A loja já respondeu: o pedido segue. Fale com a loja pelo chat.'; end if;
    update public.orders set cancelamento_pedido_em = coalesce(cancelamento_pedido_em, now()), cancelamento_pedido_motivo = left(nullif(trim(p_motivo), ''), 200) where id = p_id;
    return jsonb_build_object('resultado', 'pedido');
  end if;
  raise exception 'O pedido já saiu. Fale com a loja pelo chat.';
end $$;

-- a loja responde ao pedido de cancelamento do cliente
create or replace function public.pedido_cancelamento_responder(p_pedido uuid, p_aceitar boolean) returns void
language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_pedido;
  if o.id is null or not public.is_member(public.store_org(o.store_id)) then raise exception 'Sem permissão'; end if;
  if o.cancelamento_pedido_em is null then return; end if;
  if p_aceitar then
    perform public._cancelar(p_pedido, coalesce(o.cancelamento_pedido_motivo, 'Pedido do cliente'), 'cliente');
  else
    update public.orders set cancelamento_pedido_em = null, cancelamento_recusado_em = now() where id = p_pedido;
  end if;
end $$;

-- a loja avisa que devolveu o Pix (ou que o Pix não tinha caído)
create or replace function public.pedido_estorno_feito(p_pedido uuid, p_devolveu boolean default true) returns void
language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_pedido;
  if o.id is null or not public.is_member(public.store_org(o.store_id)) then raise exception 'Sem permissão'; end if;
  if p_devolveu then
    update public.orders set estorno_status = 'feito', estorno_em = now(), estorno_detalhe = 'Devolvido pela loja' where id = p_pedido;
  else
    update public.orders set estorno_status = null, estorno_valor = null, estorno_detalhe = 'O Pix não tinha caído' where id = p_pedido;
  end if;
end $$;

revoke all on function public.cliente_cancelar(uuid, text), public.pedido_cancelamento_responder(uuid, boolean), public.pedido_estorno_feito(uuid, boolean) from public, anon;
grant execute on function public.cliente_cancelar(uuid, text) to anon, authenticated;
grant execute on function public.pedido_cancelamento_responder(uuid, boolean), public.pedido_estorno_feito(uuid, boolean), public.pedido_cancelar(uuid, text) to authenticated;

-- o que o cliente vê do pedido (mesma função de antes, com o cancelamento)
create or replace function public.order_public(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('numero', o.numero, 'status', o.status, 'modo', o.modo, 'total', o.total, 'pago', o.pago,
                            'pagamento', o.pagamento, 'criado', o.created_at, 'motoboy', o.motoboy,
                            'cancelado_por', o.cancelado_por, 'cancelado_motivo', o.cancelado_motivo,
                            'cancelamento_pedido', o.cancelamento_pedido_em is not null, 'cancelamento_recusado', o.cancelamento_recusado_em is not null,
                            'estorno_status', o.estorno_status, 'estorno_valor', o.estorno_valor, 'pix_na_entrega', o.pix_na_entrega)
  from orders o where o.id = p_id;
$$;
grant execute on function public.order_public(uuid) to anon, authenticated;
