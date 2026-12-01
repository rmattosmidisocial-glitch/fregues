-- O caixa só fecha quando não há mesa aberta nem pedido sem entregar.
-- Pedidos contados: os feitos desde 12 horas antes da abertura do caixa (pedido esquecido de dias atrás não trava para sempre).

create or replace function public.caixa_pendencias(p_caixa uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c public.cash_sessions;
begin
  select * into c from public.cash_sessions where id = p_caixa;
  if c.id is null or not public.is_member(public.store_org(c.store_id)) then raise exception 'Caixa não encontrado ou sem permissão'; end if;
  return jsonb_build_object(
    'mesas', coalesce((
      select jsonb_agg(jsonb_build_object('numero', t.numero, 'status', tb.status, 'garcom', tb.garcom) order by t.numero)
      from public.tabs tb join public.dining_tables t on t.id = tb.table_id
      where tb.store_id = c.store_id and tb.status in ('aberta', 'conta')), '[]'::jsonb),
    'pedidos', coalesce((
      select jsonb_agg(jsonb_build_object('numero', o.numero, 'status', o.status, 'modo', o.modo, 'cliente', cu.nome, 'criado_em', o.created_at) order by o.created_at)
      from public.orders o left join public.customers cu on cu.id = o.customer_id
      where o.store_id = c.store_id and o.status in ('novo', 'preparo', 'pronto', 'rota')
        and o.created_at >= c.aberto_em - interval '12 hours'), '[]'::jsonb)
  );
end $$;
revoke all on function public.caixa_pendencias(uuid) from public, anon;
grant execute on function public.caixa_pendencias(uuid) to authenticated;

create or replace function public.caixa_fechar(p_caixa uuid, p_dinheiro_contado numeric, p_obs text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.cash_sessions; r jsonb; p jsonb; nm int; np int;
begin
  select * into c from public.cash_sessions where id = p_caixa and status = 'aberto' for update;
  if c.id is null or not public.is_member(public.store_org(c.store_id)) then raise exception 'Caixa já fechado ou sem permissão'; end if;
  p := public.caixa_pendencias(c.id);
  nm := jsonb_array_length(p->'mesas');
  np := jsonb_array_length(p->'pedidos');
  if nm > 0 or np > 0 then
    raise exception 'Não dá para fechar o caixa: %',
      concat_ws(' e ',
        case when nm = 1 then '1 mesa aberta' when nm > 1 then nm || ' mesas abertas' end,
        case when np = 1 then '1 pedido não entregue' when np > 1 then np || ' pedidos não entregues' end);
  end if;
  update public.cash_sessions set fechado_em = now() where id = c.id;
  r := public.caixa_resumo(c.id);
  r := r || jsonb_build_object('dinheiro_contado', p_dinheiro_contado, 'diferenca', p_dinheiro_contado - (r->>'dinheiro_esperado')::numeric);
  update public.cash_sessions set status = 'fechado', dinheiro_contado = p_dinheiro_contado, resumo = r, observacao = p_obs where id = c.id;
  return r;
end $$;
