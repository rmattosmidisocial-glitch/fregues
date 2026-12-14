// Relatórios da rede: faturamento por unidade dia a dia, produtos mais vendidos, horários, pagamentos e cancelamentos.
import { useMemo, useState } from "react";
import { brl } from "../../data/mock";
import { DEMO_REDE, num, useRede, type FregRede, type RelRede } from "../../data/rede";
import { useDados } from "../../data/dados";
import { Barra, Caixa, Carregando, CORES_UNIDADE, Kpi, Periodo, Titulo } from "./comum";

const FORMA: Record<string, string> = { pix: "Pix", cartao: "Cartão", dinheiro: "Dinheiro", outro: "Outro" };

export function RelatoriosRede() {
  const d = useDados();
  const [dias, setDias] = useState(30);
  const { dado, erro } = useRede<RelRede>("rede_relatorio", { p_dias: dias }, () => DEMO_REDE.rede_relatorio(dias));
  // nomes das unidades (vêm junto com os fregueses na central)
  const nomes = useRede<FregRede>("rede_fregueses", {}, DEMO_REDE.rede_fregueses).dado;
  const unidades = useMemo(() => (nomes?.unidades ?? []).map((u, i) => ({ id: u.id, rotulo: u.unidade, cor: CORES_UNIDADE[i % CORES_UNIDADE.length] })), [nomes]);
  const rot = (id: string) => unidades.find((u) => u.id === id)?.rotulo ?? (d.lojas.find((l) => l.id === id)?.nome || "Unidade");
  const cor = (id: string) => unidades.find((u) => u.id === id)?.cor ?? "#9a8a7d";

  const porDia = useMemo(() => {
    const m = new Map<string, Record<string, number>>();
    for (const x of dado?.dias ?? []) {
      const r = m.get(x.dia) ?? {};
      r[x.store_id] = (r[x.store_id] ?? 0) + num(x.valor);
      m.set(x.dia, r);
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [dado]);

  if (!dado) return <Carregando erro={erro} />;
  const porUnid = new Map<string, { valor: number; pedidos: number }>();
  for (const x of dado.dias) {
    const r = porUnid.get(x.store_id) ?? { valor: 0, pedidos: 0 };
    r.valor += num(x.valor);
    r.pedidos += num(x.pedidos);
    porUnid.set(x.store_id, r);
  }
  const fat = [...porUnid.values()].reduce((t, u) => t + u.valor, 0);
  const ped = [...porUnid.values()].reduce((t, u) => t + u.pedidos, 0);
  const maxDia = Math.max(1, ...porDia.map(([, r]) => Object.values(r).reduce((t, v) => t + v, 0)));
  const maxHora = Math.max(1, ...dado.horas.map((h) => num(h.pedidos)));
  const pagTot = Math.max(
    1,
    dado.pagamentos.reduce((t, p) => t + num(p.valor), 0),
  );
  const canc = dado.cancelamentos.reduce((t, c) => t + num(c.n), 0);
  const ids = [...porUnid.keys()];

  return (
    <div className="space-y-5">
      <Titulo titulo="Relatórios da rede" sub="Todas as unidades juntas, comparando uma com a outra.">
        <Periodo dias={dias} setDias={setDias} />
      </Titulo>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Kpi k={`Faturamento em ${dias} dias`} v={brl(fat)} />
        <Kpi k="Pedidos" v={String(ped)} s={`${Math.round(ped / dias)} por dia`} />
        <Kpi k="Ticket médio" v={ped ? brl(fat / ped) : "—"} />
        <Kpi k="Cancelados" v={String(canc)} s={ped ? `${((canc / (ped + canc)) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% dos pedidos` : undefined} cor={canc ? "#f0524a" : undefined} />
      </div>

      <Caixa titulo="Faturamento por dia" sub="Cada cor é uma unidade.">
        <div className="mt-4 flex h-[180px] items-end gap-[3px]" role="img" aria-label="Faturamento por dia e unidade">
          {porDia.map(([dia, r]) => (
            <div key={dia} className="flex h-full min-w-0 flex-1 flex-col justify-end" title={`${new Date(dia + "T12:00").toLocaleDateString("pt-BR")}: ${ids.map((id) => `${rot(id)} ${brl(r[id] ?? 0)}`).join(" · ")}`}>
              {ids.map((id) => (
                <span key={id} style={{ height: `${((r[id] ?? 0) / maxDia) * 100}%`, background: cor(id) }} className="block w-full first:rounded-t" />
              ))}
            </div>
          ))}
        </div>
        <p className="mt-2 flex justify-between text-[11px] text-areia">
          <span>{porDia[0] && new Date(porDia[0][0] + "T12:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}</span>
          <span>hoje</span>
        </p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-3">
          {ids.map((id) => {
            const u = porUnid.get(id)!;
            return (
              <li key={id} className="rounded-xl bg-grafite p-3 text-[13px]">
                <span className="flex items-center gap-1.5 font-semibold">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: cor(id) }} /> {rot(id)}
                </span>
                <span className="tabular mt-1 block text-[17px] font-extrabold">{brl(u.valor)}</span>
                <span className="text-areia">
                  {u.pedidos} pedidos · ticket {u.pedidos ? brl(u.valor / u.pedidos) : "—"} · {fat ? Math.round((u.valor / fat) * 100) : 0}%
                </span>
              </li>
            );
          })}
        </ul>
      </Caixa>

      <div className="grid gap-4 lg:grid-cols-2">
        <Caixa titulo="Mais vendidos da rede" sub="Somando todas as unidades.">
          <ul className="mt-3 space-y-3">
            {dado.produtos.slice(0, 10).map((p) => {
              const partes = Object.entries(p.por_unidade).sort((a, b) => b[1] - a[1]);
              const tot = Math.max(
                1,
                partes.reduce((t, [, n]) => t + n, 0),
              );
              return (
                <li key={p.produto} className="text-[14px]">
                  <span className="flex justify-between gap-2">
                    <span className="truncate font-semibold">{p.produto}</span>
                    <span className="tabular shrink-0">
                      {num(p.qtd)} · {brl(num(p.valor))}
                    </span>
                  </span>
                  <span className="mt-1 flex h-2 overflow-hidden rounded-full bg-grafite" title={partes.map(([id, n]) => `${rot(id)}: ${n}`).join(" · ")}>
                    {partes.map(([id, n]) => (
                      <span key={id} style={{ width: `${(n / tot) * 100}%`, background: cor(id) }} />
                    ))}
                  </span>
                </li>
              );
            })}
            {dado.produtos.length === 0 && <li className="text-[14px] text-areia">Sem vendas no período.</li>}
          </ul>
        </Caixa>

        <Caixa titulo="Horários de pico" sub="Pedidos por hora do dia, rede toda.">
          <div className="mt-4 flex h-[140px] items-end gap-1">
            {dado.horas.map((h) => (
              <div key={h.hora} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${h.hora}h: ${h.pedidos} pedidos`}>
                <span className="block w-full rounded-t bg-brasa" style={{ height: `${(num(h.pedidos) / maxHora) * 100}%` }} />
                <span className="text-[10px] text-areia">{h.hora}</span>
              </div>
            ))}
          </div>
          <h3 className="mt-5 text-[14px] font-semibold">Como pagam</h3>
          <ul className="mt-2 space-y-2">
            {dado.pagamentos.map((p) => (
              <li key={p.forma} className="grid grid-cols-[80px_1fr_auto] items-center gap-3 text-[14px]">
                <span className="text-areia">{FORMA[p.forma] ?? p.forma}</span>
                <Barra v={num(p.valor)} max={pagTot} cor="#2f7d77" />
                <span className="tabular text-right">{Math.round((num(p.valor) / pagTot) * 100)}%</span>
              </li>
            ))}
          </ul>
        </Caixa>
      </div>

      {canc > 0 && (
        <Caixa titulo="Cancelamentos por unidade">
          <ul className="mt-3 divide-y divide-linha">
            {dado.cancelamentos.map((c) => (
              <li key={c.store_id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[14px]">
                <span className="font-semibold">{rot(c.store_id)}</span>
                <span className="text-areia">{(c.motivos ?? []).slice(0, 3).join(" · ") || "sem motivo informado"}</span>
                <span className="tabular font-semibold text-tomate">{c.n}</span>
              </li>
            ))}
          </ul>
        </Caixa>
      )}
    </div>
  );
}
