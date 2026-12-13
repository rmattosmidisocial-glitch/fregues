import { useEffect, useMemo, useState } from "react";
import { CalendarClock, Gift, MessageCircle, PieChart, Plus, Target, Trash2, X } from "lucide-react";
import { brl } from "../../data/mock";
import { dataBR, telFmt, zapDe } from "./comum";
import type { useAdmin } from "./adminDados";
import { ETAPAS_CRM, MOTIVOS_PERDA, ORIGENS, atrasado, paraHoje, type Etapa, type Lead, type Nota, type Origem, type useCrm } from "./crmDados";

type A = ReturnType<typeof useAdmin>;
type C = ReturnType<typeof useCrm>;
const VAZIO: Partial<Lead> & { loja: string } = { loja: "", origem: "outro", etapa: "contato", valor: 189 };
const primeiro = (n?: string | null) => (n || "").trim().split(/\s+/)[0] || "";
const zapLink = (tel: string | null, msg: string) => `https://wa.me/${zapDe(tel ?? "")}?text=${encodeURIComponent(msg)}`;

function Chip({ cor, children }: { cor: string; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ background: cor + "22", color: cor }}>
      {children}
    </span>
  );
}

function Barras({ itens, cor }: { itens: { rotulo: string; n: number; sub?: string }[]; cor: string }) {
  const max = Math.max(1, ...itens.map((i) => i.n));
  if (!itens.length) return <p className="mt-2 text-[14px] text-areia">Sem dados ainda.</p>;
  return (
    <ul className="mt-3 space-y-2">
      {itens.map((i) => (
        <li key={i.rotulo} className="grid grid-cols-[120px_1fr_auto] items-center gap-3 text-[14px]">
          <span className="truncate text-areia">{i.rotulo}</span>
          <span className="block h-2.5 overflow-hidden rounded-full bg-grafite">
            <span className="block h-full rounded-full" style={{ width: `${Math.round((i.n / max) * 100)}%`, background: cor }} />
          </span>
          <span className="tabular text-right font-semibold">
            {i.n}
            {i.sub && <span className="ml-1 text-[11px] font-normal text-areia">{i.sub}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

function FichaLead({ a, crm, lead, fechar }: { a: A; crm: C; lead: Partial<Lead> & { loja: string }; fechar: () => void }) {
  const [l, setL] = useState(lead);
  const [notas, setNotas] = useState<Nota[]>([]);
  const [nota, setNota] = useState("");
  const [erro, setErro] = useState("");
  useEffect(() => {
    if (lead.id) crm.notas(lead.id).then(setNotas);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lead.id]);
  const set = (p: Partial<Lead>) => setL((x) => ({ ...x, ...p }));
  const campo = "mt-1 w-full rounded-xl border border-linha bg-carvao px-3 py-2 text-[14px]";
  const clientes = a.clientes.filter((c) => !c.demo);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-3" onClick={fechar}>
      <div role="dialog" aria-label="Contato" className="max-h-[92vh] w-full max-w-[560px] overflow-y-auto rounded-3xl border border-linha bg-forno p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="font-display text-[22px] font-extrabold">{lead.id ? l.loja : "Novo contato"}</h2>
          <button onClick={fechar} aria-label="Fechar" className="rounded-full p-1 hover:bg-grafite">
            <X className="h-5 w-5" />
          </button>
        </div>
        {l.mensagem && <p className="mt-2 rounded-xl bg-grafite p-3 text-[13px]">Mensagem pelo site: “{l.mensagem}”</p>}
        <div className="mt-3 grid grid-cols-2 gap-3 text-[13px] font-semibold">
          <label className="col-span-2">
            Nome da casa
            <input value={l.loja} onChange={(e) => set({ loja: e.target.value })} className={campo} />
          </label>
          <label>
            Responsável
            <input value={l.responsavel ?? ""} onChange={(e) => set({ responsavel: e.target.value })} className={campo} />
          </label>
          <label>
            WhatsApp
            <input inputMode="tel" value={l.telefone ?? ""} onChange={(e) => set({ telefone: e.target.value })} className={campo} />
          </label>
          <label>
            Bairro
            <input value={l.bairro ?? ""} onChange={(e) => set({ bairro: e.target.value })} className={campo} />
          </label>
          <label>
            E-mail
            <input value={l.email ?? ""} onChange={(e) => set({ email: e.target.value })} className={campo} />
          </label>
          <label>
            Como chegou
            <select value={l.origem} onChange={(e) => set({ origem: e.target.value as Origem })} className={campo}>
              {Object.entries(ORIGENS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          {l.origem === "indicacao" ? (
            <label>
              Quem indicou
              <select value={l.indicado_por ?? ""} onChange={(e) => set({ indicado_por: e.target.value || null })} className={campo}>
                <option value="">—</option>
                {clientes.map((c) => (
                  <option key={c.org_id} value={c.org_id}>
                    {c.loja}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label>
              Mensalidade esperada
              <input inputMode="decimal" value={l.valor ?? ""} onChange={(e) => set({ valor: Number(e.target.value.replace(",", ".")) || null })} className={campo} />
            </label>
          )}
          <label>
            Etapa
            <select value={l.etapa} onChange={(e) => set({ etapa: e.target.value as Etapa })} className={campo}>
              {ETAPAS_CRM.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.rotulo}
                </option>
              ))}
            </select>
          </label>
          {l.etapa === "perdido" && (
            <label>
              Por que perdeu
              <select value={l.motivo_perda ?? ""} onChange={(e) => set({ motivo_perda: e.target.value || null })} className={campo}>
                <option value="">Escolha</option>
                {MOTIVOS_PERDA.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
          )}
          {l.etapa === "cliente" && (
            <label>
              Qual cliente virou
              <select value={l.org_id ?? ""} onChange={(e) => set({ org_id: e.target.value || null })} className={campo}>
                <option value="">Ainda não cadastrado</option>
                {clientes.map((c) => (
                  <option key={c.org_id} value={c.org_id}>
                    {c.loja}
                  </option>
                ))}
              </select>
            </label>
          )}
          {l.etapa !== "cliente" && l.etapa !== "perdido" && (
            <>
              <label>
                Próximo contato
                <input type="date" value={l.proximo_contato ?? ""} onChange={(e) => set({ proximo_contato: e.target.value || null })} className={campo} />
              </label>
              <label className="col-span-2">
                O que fazer
                <input value={l.proximo_texto ?? ""} onChange={(e) => set({ proximo_texto: e.target.value })} placeholder="Ex.: ligar para marcar a demonstração" className={campo} />
              </label>
            </>
          )}
        </div>
        {erro && <p className="mt-3 rounded-xl bg-[#fbe4e0] p-3 text-[14px] text-[#8e2f2a]">{erro}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            onClick={async () => {
              const e = await crm.salvarLead(l);
              if (e) return setErro(e);
              fechar();
            }}
            className="flex-1 rounded-xl bg-brasa py-3 font-bold text-carvao"
          >
            Salvar
          </button>
          {l.telefone && (
            <a href={zapLink(l.telefone, `Oi${primeiro(l.responsavel) ? ", " + primeiro(l.responsavel) : ""}! Aqui é do Freguês. `)} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-xl bg-[#25d366] px-4 py-3 font-bold text-[#0b2e17]">
              <MessageCircle className="h-4 w-4" /> WhatsApp
            </a>
          )}
          {lead.id && (
            <button
              onClick={async () => {
                if (!confirm(`Apagar o contato ${lead.loja}? As anotações também somem.`)) return;
                await crm.excluirLead(lead.id!);
                fechar();
              }}
              aria-label="Apagar contato"
              className="rounded-xl border border-linha px-3 text-fumo hover:text-tomate"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
        {lead.id && (
          <div className="mt-5">
            <p className="text-[14px] font-semibold">Histórico de conversas</p>
            <form
              className="mt-2 flex gap-2"
              onSubmit={async (e) => {
                e.preventDefault();
                const er = await crm.anotar(lead.id!, nota);
                if (er) return setErro(er);
                setNotas([{ id: Date.now(), lead_id: lead.id!, texto: nota.trim(), autor: "você", criado_em: new Date().toISOString() }, ...notas]);
                setNota("");
              }}
            >
              <input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="O que foi conversado?" aria-label="Anotação" className="min-w-0 flex-1 rounded-xl border border-linha bg-carvao px-3 py-2 text-[14px]" />
              <button className="rounded-xl bg-papel px-4 text-[14px] font-bold text-carvao">Anotar</button>
            </form>
            <ul className="mt-2 space-y-2">
              {notas.map((n) => (
                <li key={n.id} className="rounded-xl bg-grafite p-3 text-[14px]">
                  {n.texto}
                  <span className="mt-1 block text-[12px] text-areia">
                    {new Date(n.criado_em).toLocaleString("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                    {n.autor ? ` · ${n.autor}` : ""}
                  </span>
                </li>
              ))}
              {notas.length === 0 && <li className="text-[13px] text-areia">Nenhuma anotação ainda.</li>}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

/** Pergunta o que falta quando o card é arrastado para "Perdido" ou "Cliente". */
function Confirmar({ a, lead, etapa, ok, fechar }: { a: A; lead: Lead; etapa: Etapa; ok: (extra: Partial<Lead>) => void; fechar: () => void }) {
  const [v, setV] = useState("");
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClick={fechar}>
      <div className="w-full max-w-[400px] rounded-3xl bg-forno p-5" onClick={(e) => e.stopPropagation()}>
        <h3 className="font-semibold">{etapa === "perdido" ? `Por que perdeu ${lead.loja}?` : `${lead.loja} virou qual cliente?`}</h3>
        <select autoFocus value={v} onChange={(e) => setV(e.target.value)} className="mt-3 w-full rounded-xl border border-linha bg-carvao px-3 py-2.5 text-[14px]">
          <option value="">{etapa === "perdido" ? "Escolha o motivo" : "Ainda não cadastrado"}</option>
          {etapa === "perdido"
            ? MOTIVOS_PERDA.map((m) => <option key={m}>{m}</option>)
            : a.clientes
                .filter((c) => !c.demo)
                .map((c) => (
                  <option key={c.org_id} value={c.org_id}>
                    {c.loja}
                  </option>
                ))}
        </select>
        <button disabled={etapa === "perdido" && !v} onClick={() => ok(etapa === "perdido" ? { motivo_perda: v } : { org_id: v || null })} className="mt-3 w-full rounded-xl bg-brasa py-3 font-bold text-carvao disabled:opacity-40">
          Confirmar
        </button>
      </div>
    </div>
  );
}

export function CrmVendas({ a, crm }: { a: A; crm: C }) {
  const [aberto, setAberto] = useState<(Partial<Lead> & { loja: string }) | null>(null);
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [pendente, setPendente] = useState<{ lead: Lead; etapa: Etapa } | null>(null);
  const [busca, setBusca] = useState("");
  const L = crm.leads;
  const q = busca.trim().toLowerCase();
  const visiveis = L.filter((l) => !q || `${l.loja} ${l.responsavel ?? ""} ${l.bairro ?? ""} ${l.telefone ?? ""}`.toLowerCase().includes(q));
  const abertos = L.filter((l) => l.etapa !== "cliente" && l.etapa !== "perdido");
  const ligar = L.filter((l) => atrasado(l) || paraHoje(l)).sort((x, y) => (x.proximo_contato ?? "").localeCompare(y.proximo_contato ?? ""));
  const ganhos = L.filter((l) => l.etapa === "cliente").length;
  const perdidos = L.filter((l) => l.etapa === "perdido").length;
  const loja = (id: string | null) => a.clientes.find((c) => c.org_id === id);
  const recompensar = L.filter((l) => l.etapa === "cliente" && l.indicado_por && !l.recompensa_em);

  const porOrigem = useMemo(() => {
    const ativos = crm.origens.filter((o) => ["ativa", "atrasada", "teste"].includes(o.status));
    const conta = new Map<string, number>();
    for (const o of ativos) conta.set(o.origem ?? "sem", (conta.get(o.origem ?? "sem") ?? 0) + 1);
    const clientes = [...conta.entries()].map(([k, n]) => ({ rotulo: k === "sem" ? "Sem origem" : ORIGENS[k as Origem], n })).sort((x, y) => y.n - x.n);
    const conv = (Object.keys(ORIGENS) as Origem[])
      .map((o) => {
        const fim = L.filter((l) => l.origem === o && (l.etapa === "cliente" || l.etapa === "perdido"));
        const g = fim.filter((l) => l.etapa === "cliente").length;
        return { rotulo: ORIGENS[o], n: g, sub: fim.length ? `de ${fim.length} (${Math.round((g / fim.length) * 100)}%)` : undefined, total: fim.length };
      })
      .filter((x) => x.total > 0)
      .sort((x, y) => y.n - x.n);
    return { clientes, conv };
  }, [crm.origens, L]);

  const contar = (lista: (string | null)[]) => {
    const m = new Map<string, number>();
    for (const x of lista) if (x) m.set(x, (m.get(x) ?? 0) + 1);
    return [...m.entries()].map(([rotulo, n]) => ({ rotulo, n })).sort((x, y) => y.n - x.n);
  };
  const motivosPerda = contar(L.filter((l) => l.etapa === "perdido").map((l) => l.motivo_perda ?? "Sem motivo"));
  const motivosCanc = contar(crm.origens.filter((o) => o.status === "cancelada").map((o) => o.cancelamento_motivo?.trim() || "Sem motivo"));
  const semOrigem = a.clientes.filter((c) => !c.demo && c.status !== "cancelada" && !crm.origens.find((o) => o.org_id === c.org_id)?.origem);

  const soltar = (etapa: Etapa) => {
    const l = L.find((x) => x.id === arrastando);
    setArrastando(null);
    if (!l || l.etapa === etapa) return;
    if (etapa === "perdido" || etapa === "cliente") return setPendente({ lead: l, etapa });
    crm.mover(l.id, etapa);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[clamp(2rem,4vw,2.8rem)] font-extrabold tracking-[-0.015em]">Vendas</h1>
          <p className="text-[15px] text-areia">Restaurantes que você quer trazer para o Freguês. Quem preenche o formulário do site cai aqui sozinho.</p>
        </div>
        <button onClick={() => setAberto({ ...VAZIO })} className="flex items-center gap-2 rounded-full bg-brasa px-5 py-3 text-[15px] font-semibold text-carvao hover:bg-mostarda">
          <Plus className="h-4 w-4" /> Novo contato
        </button>
      </div>
      {crm.erro && <p className="rounded-2xl bg-[#fbe4e0] p-4 text-[#8e2f2a]">{crm.erro}</p>}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[
          ["Em negociação", String(abertos.length), `${L.filter((l) => l.etapa === "teste").length} em teste`],
          ["Para chamar", String(ligar.length), `${ligar.filter(atrasado).length} atrasados`],
          ["Conversão", ganhos + perdidos ? `${Math.round((ganhos / (ganhos + perdidos)) * 100)}%` : "—", `${ganhos} ganhos · ${perdidos} perdidos`],
          ["Valor em negociação", brl(abertos.reduce((t, l) => t + (l.valor ?? 0), 0)), "por mês, se todos fecharem"],
        ].map(([k, v, s]) => (
          <div key={k} className="rounded-3xl border border-linha bg-forno p-5">
            <p className="text-[13px] text-areia">{k}</p>
            <p className="mt-1 break-words font-display text-[clamp(20px,6vw,30px)] font-extrabold leading-none">{v}</p>
            <p className="mt-1 text-[13px] text-areia">{s}</p>
          </div>
        ))}
      </div>

      {ligar.length > 0 && (
        <section className="rounded-3xl border border-linha bg-forno p-5">
          <h3 className="flex items-center gap-2 font-semibold">
            <CalendarClock className="h-4 w-4 text-brasa" /> Para chamar hoje
          </h3>
          <ul className="mt-3 divide-y divide-linha">
            {ligar.map((l) => (
              <li key={l.id} className="flex items-center gap-3 py-2.5 text-[14px]">
                <button onClick={() => setAberto(l)} className="min-w-0 flex-1 text-left">
                  <span className="block truncate font-semibold hover:text-brasa">{l.loja}</span>
                  <span className={`block truncate text-[12px] ${atrasado(l) ? "font-semibold text-tomate" : "text-areia"}`}>
                    {atrasado(l) ? `atrasado desde ${dataBR(l.proximo_contato)}` : "hoje"} · {l.proximo_texto || "retornar"}
                  </span>
                </button>
                {l.telefone && (
                  <a href={zapLink(l.telefone, `Oi${primeiro(l.responsavel) ? ", " + primeiro(l.responsavel) : ""}! Aqui é do Freguês. `)} target="_blank" rel="noreferrer" title={telFmt(l.telefone)} className="shrink-0 rounded-full bg-[#25d366] p-2 text-[#0b2e17]">
                    <MessageCircle className="h-4 w-4" />
                  </a>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 font-semibold">
            <Target className="h-4 w-4 text-brasa" /> Funil
          </h3>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar contato" aria-label="Buscar contato" className="w-full rounded-full border border-linha bg-forno px-3 py-1.5 text-[13px] sm:w-[200px]" />
        </div>
        <p className="mt-1 text-[13px] text-areia">Arraste o card para mudar de etapa (no celular, abra o card e troque a etapa).</p>
        <div className="mt-3 flex gap-3 overflow-x-auto pb-2">
          {ETAPAS_CRM.map((e) => {
            const cards = visiveis.filter((l) => l.etapa === e.id);
            return (
              <div key={e.id} onDragOver={(ev) => ev.preventDefault()} onDrop={() => soltar(e.id)} className={`flex w-[230px] shrink-0 flex-col rounded-3xl border bg-forno p-3 ${arrastando ? "border-dashed border-areia" : "border-linha"}`}>
                <p className="flex items-center justify-between px-1 text-[13px] font-semibold">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: e.cor }} /> {e.rotulo}
                  </span>
                  <span className="tabular rounded-full bg-grafite px-2 text-[12px] text-areia">{cards.length}</span>
                </p>
                <ul className="mt-2 min-h-[60px] space-y-2">
                  {cards.map((l) => (
                    <li key={l.id}>
                      <button draggable onDragStart={() => setArrastando(l.id)} onDragEnd={() => setArrastando(null)} onClick={() => setAberto(l)} className={`w-full cursor-grab rounded-2xl bg-grafite p-3 text-left text-[13px] hover:bg-linha ${arrastando === l.id ? "opacity-40" : ""}`}>
                        <span className="block truncate text-[14px] font-semibold">{l.loja}</span>
                        <span className="block truncate text-areia">
                          {l.responsavel || "—"}
                          {l.bairro ? ` · ${l.bairro}` : ""}
                        </span>
                        <span className="mt-1.5 flex flex-wrap items-center gap-1">
                          <Chip cor="#8f7b6c">{ORIGENS[l.origem]}</Chip>
                          {l.etapa === "perdido" && l.motivo_perda && <Chip cor="#9a8a7d">{l.motivo_perda}</Chip>}
                          {l.etapa === "cliente" && l.org_id && <Chip cor="#2f9e6b">{loja(l.org_id)?.loja ?? "cliente"}</Chip>}
                          {l.proximo_contato && l.etapa !== "cliente" && l.etapa !== "perdido" && <Chip cor={atrasado(l) ? "#f0524a" : paraHoje(l) ? "#e0a100" : "#3b82c4"}>{atrasado(l) ? "atrasado" : paraHoje(l) ? "hoje" : dataBR(l.proximo_contato)}</Chip>}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      {recompensar.length > 0 && (
        <section className="rounded-3xl border-2 border-[#2f9e6b] bg-forno p-5">
          <h3 className="flex items-center gap-2 font-semibold">
            <Gift className="h-4 w-4 text-[#2f9e6b]" /> Indicações para recompensar
          </h3>
          <p className="mt-1 text-[13px] text-areia">Quem indicou ganha {brl(crm.fin.indicacao_desconto)} de desconto na próxima mensalidade. Dê o desconto na ficha do cliente (valor da fatura) e marque como dado.</p>
          <ul className="mt-3 divide-y divide-linha">
            {recompensar.map((l) => {
              const quem = loja(l.indicado_por);
              return (
                <li key={l.id} className="flex flex-wrap items-center gap-2 py-2.5 text-[14px]">
                  <span className="min-w-0 flex-1">
                    <b>{quem?.loja ?? "Cliente"}</b> indicou <b>{l.loja}</b>
                  </span>
                  {quem && (
                    <a
                      href={zapLink(quem.telefone, `Oi, ${primeiro(quem.responsavel)}! A ${l.loja} entrou no Freguês por sua indicação. Obrigado! Você ganhou ${brl(crm.fin.indicacao_desconto)} de desconto na próxima mensalidade. 🧡`)}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-full bg-[#25d366] px-3 py-1.5 text-[12px] font-bold text-[#0b2e17]"
                    >
                      Avisar
                    </a>
                  )}
                  <button onClick={() => crm.recompensaDada(l.id)} className="rounded-full bg-manjericao px-3 py-1.5 text-[12px] font-bold text-carvao">
                    Recompensa dada
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-3xl border border-linha bg-forno p-5">
          <h3 className="flex items-center gap-2 font-semibold">
            <PieChart className="h-4 w-4 text-brasa" /> De onde vêm os clientes
          </h3>
          <p className="mt-1 text-[13px] text-areia">Clientes ativos e em teste, por origem.</p>
          <Barras itens={porOrigem.clientes} cor="#ff7a3d" />
          <p className="mt-5 text-[13px] font-semibold">Qual origem fecha mais</p>
          <Barras itens={porOrigem.conv} cor="#2f9e6b" />
          {semOrigem.length > 0 && (
            <div className="mt-5">
              <p className="text-[13px] font-semibold">Clientes sem origem ({semOrigem.length})</p>
              <ul className="mt-2 space-y-1.5">
                {semOrigem.slice(0, 8).map((c) => (
                  <li key={c.org_id} className="flex items-center gap-2 text-[14px]">
                    <span className="min-w-0 flex-1 truncate">{c.loja}</span>
                    <select defaultValue="" onChange={(e) => e.target.value && crm.definirOrigem(c.org_id, e.target.value as Origem)} aria-label={`Origem de ${c.loja}`} className="rounded-full border border-linha bg-carvao px-2 py-1 text-[12px]">
                      <option value="">Como chegou?</option>
                      {Object.entries(ORIGENS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
        <section className="rounded-3xl border border-linha bg-forno p-5">
          <h3 className="font-semibold">Por que perdemos</h3>
          <p className="mt-1 text-[13px] text-areia">Vendas que não fecharam.</p>
          <Barras itens={motivosPerda} cor="#9a8a7d" />
          <p className="mt-5 text-[13px] font-semibold">Por que cancelaram</p>
          <p className="text-[13px] text-areia">Clientes que saíram, pelo motivo informado no cancelamento.</p>
          <Barras itens={motivosCanc} cor="#f0524a" />
        </section>
      </div>

      {aberto && <FichaLead a={a} crm={crm} lead={aberto} fechar={() => setAberto(null)} />}
      {pendente && (
        <Confirmar
          a={a}
          lead={pendente.lead}
          etapa={pendente.etapa}
          fechar={() => setPendente(null)}
          ok={(extra) => {
            crm.mover(pendente.lead.id, pendente.etapa, extra);
            setPendente(null);
          }}
        />
      )}
    </div>
  );
}
