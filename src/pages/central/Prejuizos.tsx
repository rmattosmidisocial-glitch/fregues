// Prejuízos da rede: devoluções, desperdício e cortesias de todas as unidades.
import { useState } from "react";
import { brl } from "../../data/mock";
import { DEMO_REDE, num, useRede, type PrejRede } from "../../data/rede";
import { Barra, Caixa, Carregando, CORES_UNIDADE, Kpi, Periodo, quando, Titulo } from "./comum";

const TIPO: Record<string, [string, string]> = { devolucao: ["Devolução", "#f0524a"], desperdicio: ["Desperdício", "#e0a100"], cortesia: ["Cortesia", "#3b82c4"] };

export function PrejuizosRede() {
  const [dias, setDias] = useState(30);
  const { dado, erro } = useRede<PrejRede>("rede_prejuizos", { p_dias: dias }, DEMO_REDE.rede_prejuizos);
  if (!dado) return <Carregando erro={erro} />;
  const U = dado.unidades.map((u, i) => ({ ...u, custo: num(u.custo), venda: num(u.venda), devolucao: num(u.devolucao), desperdicio: num(u.desperdicio), cortesia: num(u.cortesia), cor: CORES_UNIDADE[i % CORES_UNIDADE.length] }));
  const custo = U.reduce((t, u) => t + u.custo, 0);
  const venda = U.reduce((t, u) => t + u.venda, 0);
  const max = Math.max(1, ...U.map((u) => u.custo));
  const pior = [...U].sort((a, b) => b.custo - a.custo)[0];
  return (
    <div className="space-y-5">
      <Titulo titulo="Prejuízos da rede" sub="O que cada unidade perdeu com devolução, desperdício e cortesia.">
        <Periodo dias={dias} setDias={setDias} />
      </Titulo>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Kpi k="Custo perdido" v={brl(custo)} s="o que custou para a casa" cor={custo ? "#f0524a" : undefined} />
        <Kpi k="Deixou de vender" v={brl(venda)} s="valor de venda dos itens" />
        <Kpi k="Lançamentos" v={String(U.reduce((t, u) => t + num(u.lancamentos), 0))} />
        <Kpi k="Unidade com mais perda" v={pior && pior.custo ? pior.unidade : "—"} s={pior && pior.custo ? brl(pior.custo) : undefined} />
      </div>
      <Caixa titulo="Por unidade">
        <ul className="mt-3 space-y-4">
          {U.map((u) => (
            <li key={u.store_id} className="text-[14px]">
              <span className="flex justify-between gap-2">
                <span className="flex items-center gap-2 font-semibold">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: u.cor }} /> {u.unidade}
                </span>
                <span className="tabular font-semibold">{brl(u.custo)}</span>
              </span>
              <span className="mt-1.5 block">
                <Barra v={u.custo} max={max} cor={u.cor} />
              </span>
              <span className="mt-1.5 flex flex-wrap gap-x-3 text-[12px] text-areia">
                {(["devolucao", "desperdicio", "cortesia"] as const).map((t) => (
                  <span key={t} className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full" style={{ background: TIPO[t][1] }} /> {TIPO[t][0]} {brl(u[t])}
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </Caixa>
      <Caixa titulo="Últimos lançamentos">
        <ul className="mt-2 divide-y divide-linha">
          {dado.recentes.map((p, i) => (
            <li key={i} className="flex items-start gap-3 py-2.5 text-[14px]">
              <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: TIPO[p.tipo]?.[1] ?? "#9a8a7d" }} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">
                  {num(p.qtd) > 1 ? `${num(p.qtd)}× ` : ""}
                  {p.descricao}
                </span>
                <span className="block truncate text-[12px] text-areia">
                  {p.unidade} · {TIPO[p.tipo]?.[0] ?? p.tipo}
                  {p.motivo ? ` · ${p.motivo}` : ""}
                  {p.quem ? ` · ${p.quem}` : ""} · {quando(p.quando)}
                </span>
              </span>
              <span className="tabular shrink-0 font-semibold text-tomate">−{brl(num(p.custo))}</span>
            </li>
          ))}
          {dado.recentes.length === 0 && <li className="py-3 text-[14px] text-areia">Nenhum prejuízo lançado no período.</li>}
        </ul>
      </Caixa>
    </div>
  );
}
