import { useState } from "react";
import { AlertTriangle, CalendarClock, Check, Download, RefreshCw, Scale, Trash2, Wallet } from "lucide-react";
import { brl } from "../../data/mock";
import { dataBR } from "./comum";
import type { useAdmin } from "./adminDados";
import { CUSTOS_SUGERIDOS, mesAtual, type useCrm } from "./crmDados";
import { atrasos, csvContador, previsao, resultadoMes } from "./financeiroCalc";

type A = ReturnType<typeof useAdmin>;
type C = ReturnType<typeof useCrm>;
type Conferencia = {
  conferidas: number;
  pagas_la: { fatura_id: string; org_id: string; valor: number; pago_em: string; forma: string }[];
  pagas_aqui: { fatura_id: string; org_id: string; valor: number; status_asaas: string }[];
  sem_fatura: { asaas_id: string; valor: number; status: string; vencimento: string; descricao: string }[];
  taxa_media: number | null;
};

const Caixa = ({ titulo, icone, children, extra }: { titulo: string; icone: React.ReactNode; children: React.ReactNode; extra?: React.ReactNode }) => (
  <section className="rounded-3xl border border-linha bg-forno p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className="flex items-center gap-2 font-semibold">
        {icone} {titulo}
      </h3>
      {extra}
    </div>
    {children}
  </section>
);
const Barra = ({ v, max, cor }: { v: number; max: number; cor: string }) => (
  <span className="block h-2.5 w-full overflow-hidden rounded-full bg-grafite">
    <span className="block h-full rounded-full" style={{ width: `${max > 0 ? Math.max(v > 0 ? 3 : 0, Math.round((v / max) * 100)) : 0}%`, background: cor }} />
  </span>
);

function meses(n = 12) {
  const l: string[] = [];
  const d = new Date();
  d.setDate(1);
  for (let i = 0; i < n; i++) {
    l.push(d.toISOString().slice(0, 7) + "-01");
    d.setMonth(d.getMonth() - 1);
  }
  return l;
}
const nomeMes = (m: string) => new Date(m + "T12:00:00").toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

export function FinanceiroPainel({ a, crm }: { a: A; crm: C }) {
  const v = a.visao!;
  const prev = previsao(a.clientes, a.faturas);
  const atr = atrasos(a.faturas, v.mrr);
  const [faixaAberta, setFaixaAberta] = useState<number | null>(null);
  const [mes, setMes] = useState(mesAtual());
  const [conf, setConf] = useState<Conferencia | null>(null);
  const [conferindo, setConferindo] = useState(false);
  const [erroConf, setErroConf] = useState("");
  const [novoItem, setNovoItem] = useState("");
  const [novoValor, setNovoValor] = useState("");
  const [msg, setMsg] = useState("");
  const r = resultadoMes(a.faturas, crm.custos, mes, crm.fin.custo_cobranca, conf?.taxa_media);
  const maxSemana = Math.max(1, ...prev.semanas.map((s) => s.valor));
  const maxFaixa = Math.max(1, ...atr.faixas.map((f) => f.valor));
  const loja = (id: string) => a.clientes.find((c) => c.org_id === id)?.loja ?? "—";
  const anterior = (() => {
    const d = new Date(mes + "T12:00:00");
    d.setMonth(d.getMonth() - 1);
    return d.toISOString().slice(0, 7) + "-01";
  })();

  const baixar = () => {
    const blob = new Blob([csvContador(a.clientes, a.faturas, r, mes)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const el = document.createElement("a");
    el.href = url;
    el.download = `fregues-financeiro-${mes.slice(0, 7)}.csv`;
    el.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Caixa titulo="Previsão dos próximos 30 dias" icone={<CalendarClock className="h-4 w-4 text-brasa" />}>
          <p className="mt-2 font-display text-[30px] font-extrabold leading-none">{brl(prev.total)}</p>
          <p className="mt-1 text-[13px] text-areia">
            {prev.entradas.length} {prev.entradas.length === 1 ? "cobrança" : "cobranças"}
            {prev.atrasado > 0 ? ` · ${brl(prev.atrasado)} são faturas já vencidas` : ""}
          </p>
          <ul className="mt-4 space-y-2.5">
            {prev.semanas.map((s) => (
              <li key={s.rotulo} className="grid grid-cols-[110px_1fr_96px] items-center gap-3 text-[14px]">
                <span className="text-areia">{s.rotulo}</span>
                <Barra v={s.valor} max={maxSemana} cor="#2f9e6b" />
                <span className="tabular text-right font-semibold">{brl(s.valor)}</span>
              </li>
            ))}
          </ul>
        </Caixa>

        <Caixa titulo="Atrasos por faixa" icone={<AlertTriangle className="h-4 w-4 text-mostarda" />} extra={<span className="tabular rounded-full bg-grafite px-2.5 py-1 text-[12px] font-semibold">{Math.round(atr.pct * 1000) / 10}% de inadimplência</span>}>
          <p className="mt-2 font-display text-[30px] font-extrabold leading-none">{brl(atr.total)}</p>
          <p className="mt-1 text-[13px] text-areia">vencido e não pago · inadimplência = atrasado ÷ receita do mês</p>
          <ul className="mt-4 space-y-2">
            {atr.faixas.map((f, i) => (
              <li key={f.rotulo}>
                <button onClick={() => setFaixaAberta(faixaAberta === i ? null : i)} className="grid w-full grid-cols-[110px_1fr_96px] items-center gap-3 text-left text-[14px]">
                  <span className="text-areia">
                    {f.rotulo} <span className="tabular text-[12px]">({f.qtd})</span>
                  </span>
                  <Barra v={f.valor} max={maxFaixa} cor={f.cor} />
                  <span className="tabular text-right font-semibold">{brl(f.valor)}</span>
                </button>
                {faixaAberta === i && (
                  <ul className="mt-2 space-y-1 rounded-xl bg-grafite p-2 text-[13px]">
                    {f.faturas.map((x) => (
                      <li key={x.id} className="flex justify-between gap-2">
                        <span className="truncate">
                          {loja(x.org_id)}{" "}
                          <span className="text-areia">
                            · venceu {dataBR(x.vencimento)} ({x.dias} dias)
                          </span>
                        </span>
                        <span className="tabular font-semibold">{brl(x.valor)}</span>
                      </li>
                    ))}
                    {f.faturas.length === 0 && <li className="text-areia">Ninguém nesta faixa.</li>}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </Caixa>
      </div>

      <Caixa
        titulo="Lucro do mês"
        icone={<Wallet className="h-4 w-4 text-brasa" />}
        extra={
          <span className="flex flex-wrap items-center gap-2">
            <select value={mes} onChange={(e) => setMes(e.target.value)} aria-label="Mês" className="rounded-full border border-linha bg-carvao px-3 py-1.5 text-[13px] capitalize">
              {meses().map((m) => (
                <option key={m} value={m}>
                  {nomeMes(m)}
                </option>
              ))}
            </select>
            <button onClick={baixar} className="flex items-center gap-1.5 rounded-full bg-papel px-3 py-1.5 text-[13px] font-semibold text-carvao">
              <Download className="h-4 w-4" /> Planilha do contador
            </button>
          </span>
        }
      >
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            ["Recebido", brl(r.recebido), `${r.pagas.length} ${r.pagas.length === 1 ? "fatura paga" : "faturas pagas"}`],
            ["Taxas da cobrança", `− ${brl(r.taxas)}`, conf?.taxa_media != null ? `taxa real da Asaas: ${brl(conf.taxa_media)} cada` : `estimativa: ${brl(crm.fin.custo_cobranca)} cada`],
            ["Custos da plataforma", `− ${brl(r.totalCustos)}`, `${r.custos.length} itens`],
            ["Lucro", brl(r.lucro), r.recebido > 0 ? `margem de ${Math.round(r.margem * 100)}%` : "sem recebimentos"],
          ].map(([k, val, sub], i) => (
            <div key={k} className={`rounded-2xl p-4 ${i === 3 ? (r.lucro >= 0 ? "bg-[#e2f2ea] text-[#1b6149]" : "bg-[#fbe4e0] text-[#8e2f2a]") : "bg-grafite"}`}>
              <p className="text-[12px] opacity-80">{k}</p>
              <p className="tabular mt-0.5 text-[20px] font-extrabold">{val}</p>
              <p className="text-[12px] opacity-80">{sub}</p>
            </div>
          ))}
        </div>

        <div className="mt-5 grid gap-5 md:grid-cols-[1fr_280px]">
          <div>
            <p className="flex items-center justify-between text-[14px] font-semibold">
              Custos de {nomeMes(mes)}
              {r.custos.length === 0 && (
                <button onClick={async () => setMsg((await crm.copiarCustos(anterior, mes)) ?? "Custos copiados do mês anterior.")} className="text-[13px] font-semibold text-brasa hover:underline">
                  Copiar do mês anterior
                </button>
              )}
            </p>
            <ul className="mt-2 divide-y divide-linha rounded-2xl border border-linha">
              {r.custos.map((c) => (
                <li key={c.id} className="flex items-center gap-2 px-3 py-2 text-[14px]">
                  <span className="flex-1">{c.item}</span>
                  <span className="tabular font-semibold">{brl(c.valor)}</span>
                  <button onClick={() => crm.removerCusto(c.id)} aria-label={`Tirar ${c.item}`} className="rounded-full p-1 text-fumo hover:bg-grafite hover:text-tomate">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
              {r.custos.length === 0 && <li className="px-3 py-3 text-[14px] text-areia">Nenhum custo lançado neste mês.</li>}
            </ul>
            <form
              className="mt-2 flex gap-2"
              onSubmit={async (e) => {
                e.preventDefault();
                const e2 = await crm.salvarCusto(mes, novoItem, Number(novoValor.replace(",", ".")));
                if (e2) return setMsg(e2);
                setNovoItem("");
                setNovoValor("");
                setMsg("");
              }}
            >
              <input list="custos-sugeridos" value={novoItem} onChange={(e) => setNovoItem(e.target.value)} placeholder="Custo (ex.: Vercel)" aria-label="Custo" className="min-w-0 flex-1 rounded-xl border border-linha bg-carvao px-3 py-2 text-[14px]" />
              <datalist id="custos-sugeridos">
                {CUSTOS_SUGERIDOS.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
              <input inputMode="decimal" value={novoValor} onChange={(e) => setNovoValor(e.target.value.replace(/[^\d,.]/g, ""))} placeholder="R$" aria-label="Valor" className="tabular w-24 rounded-xl border border-linha bg-carvao px-3 py-2 text-[14px]" />
              <button className="rounded-xl bg-brasa px-4 text-[14px] font-bold text-carvao">Lançar</button>
            </form>
            {msg && <p className="mt-2 text-[13px] text-areia">{msg}</p>}
          </div>
          <div className="rounded-2xl bg-grafite p-4 text-[14px]">
            <p className="font-semibold">Taxa por cobrança</p>
            <p className="mt-1 text-[13px] text-areia">Quanto a Asaas desconta de cada mensalidade paga. Use enquanto a conferência não traz a taxa real.</p>
            <label className="mt-3 flex items-center gap-2">
              R$
              <input
                key={crm.fin.custo_cobranca}
                defaultValue={String(crm.fin.custo_cobranca).replace(".", ",")}
                inputMode="decimal"
                onBlur={(e) => {
                  const n = Number(e.target.value.replace(",", "."));
                  if (n >= 0 && n !== crm.fin.custo_cobranca) crm.salvarFin({ ...crm.fin, custo_cobranca: n });
                }}
                aria-label="Taxa por cobrança"
                className="tabular w-24 rounded-xl border border-linha bg-carvao px-3 py-2"
              />
            </label>
            <p className="mt-4 font-semibold">Desconto por indicação</p>
            <p className="mt-1 text-[13px] text-areia">Quanto o cliente ganha quando indica um restaurante que vira cliente.</p>
            <label className="mt-3 flex items-center gap-2">
              R$
              <input
                key={"i" + crm.fin.indicacao_desconto}
                defaultValue={String(crm.fin.indicacao_desconto).replace(".", ",")}
                inputMode="decimal"
                onBlur={(e) => {
                  const n = Number(e.target.value.replace(",", "."));
                  if (n >= 0 && n !== crm.fin.indicacao_desconto) crm.salvarFin({ ...crm.fin, indicacao_desconto: n });
                }}
                aria-label="Desconto por indicação"
                className="tabular w-24 rounded-xl border border-linha bg-carvao px-3 py-2"
              />
            </label>
          </div>
        </div>
      </Caixa>

      <Caixa
        titulo="Conferência com a Asaas"
        icone={<Scale className="h-4 w-4 text-brasa" />}
        extra={
          <button
            disabled={conferindo}
            onClick={async () => {
              setConferindo(true);
              setErroConf("");
              const c = await a.acoes.geral<Conferencia>({ acao: "conferir_asaas" });
              setConferindo(false);
              if (c.erro) return setErroConf(c.erro);
              setConf(c);
            }}
            className="flex items-center gap-1.5 rounded-full bg-papel px-3 py-1.5 text-[13px] font-semibold text-carvao disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${conferindo ? "animate-spin" : ""}`} /> {conferindo ? "Conferindo…" : "Conferir agora"}
          </button>
        }
      >
        <p className="mt-1 text-[13px] text-areia">Compara as cobranças da Asaas dos últimos 90 dias com as faturas daqui e mostra o que não bate.</p>
        {erroConf && <p className="mt-3 rounded-xl bg-[#fbe4e0] p-3 text-[14px] text-[#8e2f2a]">{erroConf}</p>}
        {conf && (
          <div className="mt-3 space-y-3 text-[14px]">
            {conf.pagas_la.length + conf.pagas_aqui.length + conf.sem_fatura.length === 0 ? (
              <p className="flex items-center gap-2 rounded-xl bg-[#e2f2ea] p-3 font-semibold text-[#1b6149]">
                <Check className="h-4 w-4" /> Tudo bate: {conf.conferidas} cobranças conferidas.
              </p>
            ) : (
              <p className="text-areia">{conf.conferidas} cobranças conferidas. O que não bate:</p>
            )}
            {conf.pagas_la.length > 0 && (
              <div>
                <p className="font-semibold">Pagas na Asaas, abertas aqui ({conf.pagas_la.length})</p>
                <ul className="mt-1.5 divide-y divide-linha rounded-xl border border-linha">
                  {conf.pagas_la.map((x) => (
                    <li key={x.fatura_id} className="flex items-center justify-between gap-2 px-3 py-2">
                      <span>
                        {loja(x.org_id)}{" "}
                        <span className="text-areia">
                          · {brl(x.valor)} · pago {dataBR(x.pago_em)}
                        </span>
                      </span>
                      <button
                        onClick={async () => {
                          const e = await a.acoes.registrarPagamento(x.fatura_id, x.forma === "PIX" ? "Pix" : x.forma === "BOLETO" ? "Boleto" : x.forma === "CREDIT_CARD" ? "Cartão" : "Asaas");
                          if (!e) setConf({ ...conf, pagas_la: conf.pagas_la.filter((y) => y.fatura_id !== x.fatura_id) });
                        }}
                        className="shrink-0 rounded-full bg-manjericao px-3 py-1 text-[12px] font-bold text-carvao"
                      >
                        Marcar paga aqui
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {conf.pagas_aqui.length > 0 && (
              <div>
                <p className="font-semibold">Pagas aqui, sem pagamento na Asaas ({conf.pagas_aqui.length})</p>
                <p className="text-[13px] text-areia">Normal quando o cliente pagou por fora (Pix direto, dinheiro). Se não foi isso, confira.</p>
                <ul className="mt-1.5 divide-y divide-linha rounded-xl border border-linha">
                  {conf.pagas_aqui.map((x) => (
                    <li key={x.fatura_id} className="px-3 py-2">
                      {loja(x.org_id)}{" "}
                      <span className="text-areia">
                        · {brl(x.valor)} · na Asaas: {x.status_asaas}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {conf.sem_fatura.length > 0 && (
              <div>
                <p className="font-semibold">Cobranças na Asaas sem fatura aqui ({conf.sem_fatura.length})</p>
                <ul className="mt-1.5 divide-y divide-linha rounded-xl border border-linha">
                  {conf.sem_fatura.map((x) => (
                    <li key={x.asaas_id} className="px-3 py-2">
                      {x.descricao || x.asaas_id}{" "}
                      <span className="text-areia">
                        · {brl(x.valor)} · vence {dataBR(x.vencimento)} · {x.status}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Caixa>
    </div>
  );
}
