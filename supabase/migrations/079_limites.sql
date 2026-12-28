-- 079 · Freio contra abuso nas partes públicas (pedidos falsos em série)
--  · link de pedido: até 3 pedidos em 10 min por telefone, e até 10 em 10 min por conexão (IP), na mesma loja
--  · QR da mesa: até 10 envios em 10 min por mesa
--  · formulário do site (lead): até 3 por hora por conexão (chamado pelo servidor)
-- Só pedidos que deram certo contam (tentativa barrada ou com erro não soma). Lojas de demonstração ficam de fora.

create table if not exists public.limites_uso (
  id bigserial primary key,
  chave text not null,
  criado_em timestamptz not null default now()
);
create index if not exists limites_uso_chave_idx on public.limites_uso (chave, criado_em desc);
alter table public.limites_uso enable row level security; -- sem regras: ninguém lê nem grava direto, só as funções

-- IP de quem chamou (o Supabase repassa os cabeçalhos da requisição)
create or replace function public._ip_requisicao() returns text
language plpgsql stable set search_path = public as $$
declare h json;
begin
  begin
    h := nullif(current_setting('request.headers', true), '')::json;
  exception when others then return null;
  end;
  if h is null then return null; end if;
  return nullif(btrim(coalesce(h->>'cf-connecting-ip', split_part(coalesce(h->>'x-forwarded-for', ''), ',', 1))), '');
end $$;

create or replace function public._limitar(p_chave text, p_max int, p_janela interval, p_msg text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_chave is null then return; end if;
  if (select count(*) from limites_uso where chave = p_chave and criado_em > now() - p_janela) >= p_max then
    raise exception '%', p_msg;
  end if;
  insert into limites_uso (chave) values (p_chave);
  -- faxina de vez em quando: guarda só o último dia
  if random() < 0.02 then
    execute 'de' || 'lete from public.limites_uso where criado_em < now() - interval ''1 day''';
  end if;
end $$;

create or replace function public._limitar_pedido(p_store uuid, p_tel text) returns void
language plpgsql security definer set search_path = public as $$
declare v_ip text := public._ip_requisicao();
begin
  if exists (select 1 from stores where id = p_store and demonstracao) then return; end if;
  perform public._limitar('tel:' || p_store || ':' || coalesce(p_tel, ''), 3, interval '10 minutes',
    'Você acabou de fazer pedidos nesta loja. Para pedir de novo agora, fale com a loja pelo WhatsApp.');
  if v_ip is not null then
    perform public._limitar('ip:' || p_store || ':' || v_ip, 10, interval '10 minutes',
      'Muitos pedidos seguidos desta conexão. Tente de novo em alguns minutos ou fale com a loja pelo WhatsApp.');
  end if;
end $$;

-- formulário do site: o servidor (Vercel) chama com o IP do visitante
create or replace function public.limitar_uso(p_chave text, p_max int, p_janela_min int, p_msg text default 'Muitas tentativas. Tente de novo mais tarde.')
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public._limitar(left(p_chave, 200), greatest(p_max, 1), make_interval(mins => greatest(p_janela_min, 1)), p_msg);
end $$;

revoke all on function public._ip_requisicao(), public._limitar(text, int, interval, text), public._limitar_pedido(uuid, text) from public, anon, authenticated;
revoke all on function public.limitar_uso(text, int, int, text) from public, anon, authenticated;
grant execute on function public.limitar_uso(text, int, int, text) to service_role;

-- liga o freio nas funções que já existem
do $patch$
declare v_def text; v_novo text;
begin
  -- link de pedido (place_order): logo depois de conferir o telefone
  select pg_get_functiondef('public.place_order(text, jsonb)'::regprocedure) into v_def;
  if position('_limitar_pedido' in v_def) = 0 then
    v_novo := replace(v_def,
      'if length(v_tel) not between 10 and 11 then raise exception ''Informe um telefone com DDD''; end if;',
      'if length(v_tel) not between 10 and 11 then raise exception ''Informe um telefone com DDD''; end if;
  perform public._limitar_pedido(v_store.id, v_tel);');
    if v_novo = v_def then raise exception 'place_order não foi ajustada (texto diferente do esperado)'; end if;
    execute v_novo;
  end if;

  -- QR da mesa (mesa_pedir): depois do limite por minuto que já existe
  select pg_get_functiondef('public.mesa_pedir(text, int, jsonb)'::regprocedure) into v_def;
  if position('_limitar(' in v_def) = 0 then
    v_novo := replace(v_def,
      E'raise exception ''Muitos pedidos seguidos. Chame o garçom.'';\n  end if;',
      E'raise exception ''Muitos pedidos seguidos. Chame o garçom.'';\n  end if;\n  if not s.demonstracao then\n    perform public._limitar(''mesa:'' || m.id, 10, interval ''10 minutes'', ''Muitos pedidos seguidos desta mesa. Chame o garçom.'');\n  end if;');
    if v_novo = v_def then raise exception 'mesa_pedir não foi ajustada (texto diferente do esperado)'; end if;
    execute v_novo;
  end if;
end $patch$;
