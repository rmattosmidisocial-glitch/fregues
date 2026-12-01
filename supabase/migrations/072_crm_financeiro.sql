-- CRM de vendas do Freguês (restaurantes que ainda não são clientes) e controle financeiro da plataforma.
-- Tudo só para administradores. Nada aqui toca nos dados de operação dos restaurantes.

-- ---------- CRM ----------
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  loja text not null check (length(trim(loja)) between 2 and 120),
  responsavel text,
  telefone text,
  email text,
  bairro text,
  nicho text,
  origem text not null default 'outro' check (origem in ('site', 'instagram', 'indicacao', 'visita', 'whatsapp', 'evento', 'outro')),
  etapa text not null default 'contato' check (etapa in ('contato', 'demo', 'proposta', 'teste', 'cliente', 'perdido')),
  valor numeric(10, 2),
  proximo_contato date,
  proximo_texto text,
  motivo_perda text,
  mensagem text,
  indicado_por uuid references public.organizations(id) on delete set null,
  recompensa_em timestamptz,
  org_id uuid references public.organizations(id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  etapa_em timestamptz not null default now()
);
create index if not exists leads_etapa_idx on public.leads(etapa);
create index if not exists leads_tel_idx on public.leads(telefone);

create table if not exists public.lead_notas (
  id bigint generated always as identity primary key,
  lead_id uuid not null references public.leads(id) on delete cascade,
  texto text not null check (length(trim(texto)) between 1 and 2000),
  autor text,
  criado_em timestamptz not null default now()
);
create index if not exists lead_notas_lead_idx on public.lead_notas(lead_id, criado_em desc);

alter table public.leads enable row level security;
alter table public.lead_notas enable row level security;
drop policy if exists leads_admin on public.leads;
drop policy if exists lead_notas_admin on public.lead_notas;
create policy leads_admin on public.leads for all to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin());
create policy lead_notas_admin on public.lead_notas for all to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin());

-- origem do cliente (de onde veio) fica na assinatura
alter table public.subscriptions add column if not exists origem text;

create or replace function public._lead_mudou() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.atualizado_em := now();
  if tg_op = 'INSERT' or new.etapa is distinct from old.etapa then new.etapa_em := now(); end if;
  if new.etapa <> 'perdido' then new.motivo_perda := null; end if;
  -- virou cliente ligado a uma empresa: leva a origem para a assinatura (se ainda não tiver)
  if new.org_id is not null and (tg_op = 'INSERT' or new.org_id is distinct from old.org_id) then
    update public.subscriptions set origem = coalesce(origem, new.origem) where org_id = new.org_id;
  end if;
  return new;
end $$;
drop trigger if exists lead_mudou on public.leads;
create trigger lead_mudou before insert or update on public.leads for each row execute function public._lead_mudou();

-- formulário do site: só o servidor chama (com a chave de servidor). Mesmo telefone em 24 h atualiza, não duplica.
create or replace function public.lead_do_site(p_loja text, p_responsavel text, p_telefone text, p_email text, p_bairro text, p_mensagem text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_tel text := public.so_digitos(p_telefone); v_id uuid;
begin
  if length(coalesce(trim(p_loja), '')) < 2 or length(v_tel) < 10 then raise exception 'Informe o nome da casa e um WhatsApp válido'; end if;
  select id into v_id from public.leads where telefone = v_tel and criado_em > now() - interval '24 hours' limit 1;
  if v_id is not null then
    update public.leads set loja = left(trim(p_loja), 120), responsavel = coalesce(nullif(left(trim(p_responsavel), 120), ''), responsavel),
      email = coalesce(nullif(left(trim(p_email), 160), ''), email), bairro = coalesce(nullif(left(trim(p_bairro), 120), ''), bairro),
      mensagem = coalesce(nullif(left(trim(p_mensagem), 1000), ''), mensagem)
    where id = v_id;
    return v_id;
  end if;
  insert into public.leads (loja, responsavel, telefone, email, bairro, mensagem, origem, proximo_contato, proximo_texto)
  values (left(trim(p_loja), 120), nullif(left(trim(p_responsavel), 120), ''), v_tel, nullif(left(trim(p_email), 160), ''), nullif(left(trim(p_bairro), 120), ''),
          nullif(left(trim(p_mensagem), 1000), ''), 'site', current_date, 'Responder o contato do site')
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.lead_do_site(text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.lead_do_site(text, text, text, text, text, text) to service_role;

-- origem e motivo de cancelamento de cada cliente (para os gráficos do CRM)
create or replace function public.admin_origens()
returns table (org_id uuid, origem text, status text, cancelamento_motivo text, cancelado_em timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.exigir_admin();
  return query select s.org_id, s.origem, s.status, s.cancelamento_motivo, case when s.status = 'cancelada' then s.atualizado_em end
  from public.subscriptions s join public.organizations o on o.id = s.org_id where not coalesce(o.demo, false);
end $$;
revoke all on function public.admin_origens() from public, anon;
grant execute on function public.admin_origens() to authenticated;

create or replace function public.admin_definir_origem(p_org uuid, p_origem text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_admin();
  if p_origem is not null and p_origem not in ('site', 'instagram', 'indicacao', 'visita', 'whatsapp', 'evento', 'outro') then raise exception 'Origem inválida'; end if;
  update public.subscriptions set origem = p_origem where org_id = p_org;
end $$;
revoke all on function public.admin_definir_origem(uuid, text) from public, anon;
grant execute on function public.admin_definir_origem(uuid, text) to authenticated;

-- ---------- Financeiro ----------
alter table public.platform_config add column if not exists custo_cobranca numeric(10, 2) not null default 1.99;
alter table public.platform_config add column if not exists indicacao_desconto numeric(10, 2) not null default 50;

create table if not exists public.custos_plataforma (
  id bigint generated always as identity primary key,
  mes date not null check (extract(day from mes) = 1),
  item text not null check (length(trim(item)) between 1 and 80),
  valor numeric(10, 2) not null check (valor >= 0),
  unique (mes, item)
);
alter table public.custos_plataforma enable row level security;
drop policy if exists custos_admin on public.custos_plataforma;
create policy custos_admin on public.custos_plataforma for all to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin());
