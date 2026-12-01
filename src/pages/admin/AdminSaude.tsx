import { useMemo, useState } from "react";
import { Check, ChevronRight, HeartPulse, MessageCircle, X } from "lucide-react";
import { Enviar, dataBR, desde, diasAte } from "./comum";
import type { Cliente, Saude, useAdmin } from "./adminDados";
import { ETAPAS, FAIXA, RECURSOS, etapaFeita, etapasFeitas, funil, notaSaude, proximaEtapa, type Nota } from "./saudeCalc";

type A = ReturnType<typeof useAdmin>;
const ATIVOS = new Set(["ativa", "teste", "atrasada"]);
const primeiroNome = (n: string) => (n || "").trim().split(/\s+/)[0] || "tudo bem";

export function NotaBadge({ n, grande }: { n: Nota | null; grande?: boolean }) {
  if (!n) return <span className="text-areia">—</span>;
  const f = FAIXA[n.faixa];
  return (
    <span title={`${f.rotulo}${n.motivos.length ? ": " + n.motivos.join("; ") : ""}`} className={`tabular inline-flex items-center gap-1.5 rounded-full font-bold ${grande ? "px-3 py-1 text-[18px]" : "px-2 py-0.5 text-[13px]"}`} style={{ background: f.cor + "22", color: f.cor }}>
      <span className={`rounded-full ${grande ? "h-2.5 w-2.5" : "h-2 w-2"}`} style={{ background: f.cor }} />
      {n.nota}
    </span>
  );
}

function Barra({ v, max, cor = "var(--color-brasa, #ff5b1f)" }: { v: number; max: number; cor?: string }) {
  return (
    <span className="block h-2 w-full overflow-hidden rounded-full bg-grafite">
      <span className="block h-full rounded-full" style={{ width: `${max ? Math.round((v / max) * 100) : 0}%`, background: cor }} />
    </span>
  );
}

/** Hook simples: saúde por org e a nota já calculada. */
export function useNotas(a: A) {
  return useMemo(() => {
    const m = new Map<string, { s: Saude; n: Nota }>();
    for (const s of a.saude) m.set(s.org_id, { s, n: notaSaude(s) });
    return m;
  }, [a.saude]);
}

function msgEtapa(c: Cliente, dica: string) {
  return `Oi, ${primeiroNome(c.responsavel)}! Aqui é da equipe do Freguês. Vi que ainda falta ${dica} para a ${c.loja} ficar redondinha. Posso te ajudar agora? Leva uns 10 minutinhos.`;
}
function msgTeste(c: Cliente, falta: string | null) {
  const d = diasAte(c.teste_ate);
  const quando = d === null ? "está acabando" : d <= 0 ? "termina hoje" : d === 1 ? "termina amanhã" : `termina em ${d} dias (${dataBR(c.teste_ate)})`;
  return `Oi, ${primeiroNome(c.responsavel)}! Aqui é da equipe do Freguês. O teste da ${c.loja} ${quando}.${falta ? ` Ainda falta ${falta}; posso te ajudar a deixar pronto?` : " Como está sendo até aqui? Quer que eu já deixe o plano ativo para não parar nada?"}`;
}

/** Aba "Saúde": quem precisa de atenção, implantação e funil de teste. */
export function SaudeCarteira({ a, abrir }: { a: A; abrir: (id: string) => void }) {
  const notas = useNotas(a);
  const [msg, setMsg] = useState<{ c: Cliente; texto: string } | null>(null);
  const carteira = a.clientes.filter((c) => !c.demo && ATIVOS.has(c.status) && notas.has(c.org_id));
  const comNota = carteira.map((c) => ({ c, ...notas.get(c.org_id)! })).sort((x, y) => x.n.nota - y.n.nota);
  const media = comNota.length ? Math.round(comNota.reduce((t, x) => t + x.n.nota, 0) / comNota.length) : 0;
  const risco = comNota.filter((x) => x.n.faixa === "risco");
  const atencao = comNota.filter((x) => x.n.faixa === "atencao");
  const travados = comNota.filter((x) => proximaEtapa(x.s)).sort((x, y) => etapasFeitas(x.s) - etapasFeitas(y.s));
  const porEtapa = ETAPAS.map((e) => ({ e, n: travados.filter((x) => proximaEtapa(x.s)?.id === e.id).length }));
  const maxEtapa = Math.max(1, ...porEtapa.map((x) => x.n));
  const testes = comNota.filter((x) => x.c.status === "teste").sort((x, y) => (diasAte(x.c.teste_ate) ?? 99) - (diasAte(y.c.teste_ate) ?? 99));
  const f = funil(a.clientes, a.saude);
  const topo = Math.max(1, f.etapas[0].n);

  if (!a.saude.length)
    return (
      <div>
        <h1 className="font-display text-[clamp(2rem,4vw,2.8rem)] font-extrabold tracking-[-0.015em]">Saúde dos clientes</h1>
        <p className="mt-3 rounded-2xl bg-grafite p-4 text-areia">Os números de saúde ainda não chegaram. Recarregue a página em instantes.</p>
      </div>
    );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-[clamp(2rem,4vw,2.8rem)] font-extrabold tracking-[-0.015em]">Saúde dos clientes</h1>
        <p className="text-[15px] text-areia">Quem está esfriando, quem travou na implantação e quem está em teste. Só números: nada da operação de cada loja.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="rounded-3xl border border-linha bg-forno p-5">
          <p className="text-[13px] text-areia">Nota média da carteira</p>
          <p className="mt-1 font-display text-[34px] font-extrabold leading-none">{media}</p>
          <p className="mt-1 text-[13px] text-areia">de 0 a 100 · {comNota.length} clientes</p>
        </div>
        <div className="rounded-3xl border border-linha bg-forno p-5">
          <p className="text-[13px] text-areia">Em risco</p>
          <p className="mt-1 font-display text-[34px] font-extrabold leading-none" style={{ color: FAIXA.risco.cor }}>
            {risco.length}
          </p>
          <p className="mt-1 text-[13px] text-areia">{atencao.length} pedindo atenção</p>
        </div>
        <div className="rounded-3xl border border-linha bg-forno p-5">
          <p className="text-[13px] text-areia">Implantação incompleta</p>
          <p className="mt-1 font-display text-[34px] font-extrabold leading-none">{travados.length}</p>
          <p className="mt-1 text-[13px] text-areia">{comNota.length - travados.length} com tudo pronto</p>
        </div>
        <div className="rounded-3xl border border-linha bg-forno p-5">
          <p className="text-[13px] text-areia">Viraram pagantes (90 dias)</p>
          <p className="mt-1 font-display text-[34px] font-extrabold leading-none">{f.terminaram ? `${Math.round((f.converteram / f.terminaram) * 100)}%` : "—"}</p>
          <p className="mt-1 text-[13px] text-areia">
            {f.converteram} de {f.terminaram} que terminaram o teste
          </p>
        </div>
      </div>

      <section className="rounded-3xl border border-linha bg-forno p-5">
        <h3 className="flex items-center gap-2 font-semibold">
          <HeartPulse className="h-4 w-4 text-brasa" /> Quem precisa de atenção
        </h3>
        <p className="mt-1 text-[13px] text-areia">Nota = pedidos na semana (40) + tendência (15) + dono entrando no painel (20) + implantação (15) + recursos usados (10).</p>
        <ul className="mt-3 space-y-1.5">
          {[...risco, ...atencao].slice(0, 10).map((x) => (
            <li key={x.c.org_id}>
              <button onClick={() => abrir(x.c.org_id)} className="flex w-full items-center gap-3 rounded-xl bg-grafite px-3 py-2.5 text-left text-[14px] hover:bg-linha">
                <NotaBadge n={x.n} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{x.c.loja}</span>
                  <span className="block truncate text-[12px] text-areia">{x.n.motivos.slice(0, 2).join(" · ") || "sem alertas"}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-fumo" />
              </button>
            </li>
          ))}
          {risco.length + atencao.length === 0 && <li className="text-[14px] text-areia">Todo mundo saudável. 👌</li>}
        </ul>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-3xl border border-linha bg-forno p-5">
          <h3 className="font-semibold">Implantação: onde cada um travou</h3>
          <p className="mt-1 text-[13px] text-areia">Cada cliente aparece na primeira etapa que ainda falta.</p>
          <ul className="mt-3 space-y-2">
            {porEtapa.map(({ e, n }) => (
              <li key={e.id} className="grid grid-cols-[90px_1fr_28px] items-center gap-3 text-[14px]">
                <span className="text-areia">{e.rotulo}</span>
                <Barra v={n} max={maxEtapa} cor={n ? "#e0a100" : undefined} />
                <span className="tabular text-right font-semibold">{n}</span>
              </li>
            ))}
          </ul>
          <ul className="mt-4 divide-y divide-linha">
            {travados.slice(0, 8).map((x) => {
              const p = proximaEtapa(x.s)!;
              return (
                <li key={x.c.org_id} className="flex items-center gap-3 py-2.5 text-[14px]">
                  <button onClick={() => abrir(x.c.org_id)} className="min-w-0 flex-1 text-left">
                    <span className="block truncate font-semibold hover:text-brasa">{x.c.loja}</span>
                    <span className="mt-1 flex items-center gap-2 text-[12px] text-areia">
                      <span className="w-20">
                        <Barra v={etapasFeitas(x.s)} max={ETAPAS.length} />
                      </span>
                      {etapasFeitas(x.s)}/{ETAPAS.length} · falta {p.rotulo.toLowerCase()}
                    </span>
                  </button>
                  <button onClick={() => setMsg({ c: x.c, texto: msgEtapa(x.c, p.dica) })} title="Chamar no WhatsApp" className="shrink-0 rounded-full bg-[#25d366] p-2 text-[#0b2e17] hover:brightness-95">
                    <MessageCircle className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
            {travados.length === 0 && <li className="py-2 text-[14px] text-areia">Ninguém travado. 👌</li>}
          </ul>
        </section>

        <section className="rounded-3xl border border-linha bg-forno p-5">
          <h3 className="font-semibold">Quem está em teste</h3>
          <p className="mt-1 text-[13px] text-areia">
            Cadastros dos últimos 90 dias · este mês: {f.novosMes} {f.novosMes === 1 ? "entrou" : "entraram"}, {f.pagaramMes} {f.pagaramMes === 1 ? "pagou" : "pagaram"} a primeira mensalidade.
          </p>
          <ul className="mt-3 space-y-2">
            {f.etapas.map((e, i) => (
              <li key={e.rotulo} className="grid grid-cols-[90px_1fr_64px] items-center gap-3 text-[14px]">
                <span className="text-areia">{e.rotulo}</span>
                <Barra v={e.n} max={topo} cor={i === 3 ? FAIXA.bem.cor : undefined} />
                <span className="tabular text-right font-semibold">
                  {e.n}
                  {i > 0 && <span className="ml-1 text-[11px] font-normal text-areia">{Math.round((e.n / topo) * 100)}%</span>}
                </span>
              </li>
            ))}
          </ul>
          <ul className="mt-4 divide-y divide-linha">
            {testes.map((x) => {
              const d = diasAte(x.c.teste_ate);
              const p = proximaEtapa(x.s);
              return (
                <li key={x.c.org_id} className="flex items-center gap-3 py-2.5 text-[14px]">
                  <NotaBadge n={x.n} />
                  <button onClick={() => abrir(x.c.org_id)} className="min-w-0 flex-1 text-left">
                    <span className="block truncate font-semibold hover:text-brasa">{x.c.loja}</span>
                    <span className="block truncate text-[12px] text-areia">
                      {d === null ? "sem data" : d < 0 ? `acabou há ${-d} dias` : d === 0 ? "acaba hoje" : `faltam ${d} dias`} · {x.s.pedidos_7d} pedidos na semana · {etapasFeitas(x.s)}/{ETAPAS.length} etapas
                    </span>
                  </button>
                  <button onClick={() => setMsg({ c: x.c, texto: msgTeste(x.c, p?.dica ?? null) })} title="Chamar no WhatsApp" className="shrink-0 rounded-full bg-[#25d366] p-2 text-[#0b2e17] hover:brightness-95">
                    <MessageCircle className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
            {testes.length === 0 && <li className="py-2 text-[14px] text-areia">Ninguém em teste agora.</li>}
          </ul>
        </section>
      </div>

      {msg && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" onClick={() => setMsg(null)}>
          <div className="w-full max-w-[460px] rounded-3xl bg-forno p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Mensagem para {msg.c.loja}</h3>
              <button onClick={() => setMsg(null)} aria-label="Fechar" className="rounded-full p-1 hover:bg-grafite">
                <X className="h-5 w-5" />
              </button>
            </div>
            <textarea value={msg.texto} onChange={(e) => setMsg({ ...msg, texto: e.target.value })} rows={5} className="mt-3 w-full rounded-xl border border-linha bg-carvao p-3 text-[14px]" />
            <Enviar msg={msg.texto} telefone={msg.c.telefone} />
          </div>
        </div>
      )}
    </div>
  );
}

/** Bloco na ficha do cliente: nota, motivos, etapas e recursos. */
export function FichaSaude({ a, c }: { a: A; c: Cliente }) {
  const s = a.saude.find((x) => x.org_id === c.org_id);
  if (!s) return null;
  const n = notaSaude(s);
  return (
    <section className="rounded-2xl border border-linha p-4">
      <div className="flex items-center justify-between gap-3">
        <h4 className="flex items-center gap-2 font-semibold">
          <HeartPulse className="h-4 w-4 text-brasa" /> Saúde
        </h4>
        <span className="flex items-center gap-2 text-[13px] text-areia">
          {FAIXA[n.faixa].rotulo} <NotaBadge n={n} grande />
        </span>
      </div>
      {n.motivos.length > 0 && (
        <ul className="mt-2 list-disc pl-5 text-[13px] text-areia">
          {n.motivos.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[12px] text-areia">
        {s.pedidos_7d} pedidos nesta semana ({s.pedidos_7d_antes} na anterior) · dono entrou no painel {desde(s.ultimo_login)} · {s.usuarios} {s.usuarios === 1 ? "usuário" : "usuários"}
      </p>
      <p className="mt-3 text-[13px] font-semibold">
        Implantação {etapasFeitas(s)}/{ETAPAS.length}
      </p>
      <ul className="mt-1.5 flex flex-wrap gap-1.5">
        {ETAPAS.map((e) => {
          const ok = etapaFeita(s, e.id);
          return (
            <li key={e.id} title={ok ? "Pronto" : `Falta: ${e.dica}`} className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold ${ok ? "bg-[#2f9e6b22] text-[#2f9e6b]" : "bg-grafite text-areia"}`}>
              {ok ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
              {e.rotulo}
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-[13px] font-semibold">Recursos ligados</p>
      <p className="mt-1 text-[13px] text-areia">
        {RECURSOS.filter((r) => s[r.id])
          .map((r) => r.rotulo)
          .join(", ") || "nenhum ainda"}
      </p>
    </section>
  );
}
