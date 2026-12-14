// Fregueses da rede: base única, unidade preferida, quem compra em várias, sumidos, VIPs, bairros e satisfação por unidade.
import { useMemo, useState } from "react";
import { MessageCircle, Star } from "lucide-react";
import { useDados } from "../../data/dados";
import { brl } from "../../data/mock";
import { DEMO_REDE, num, useRede, type FregRede } from "../../data/rede";
import { Barra, Caixa, Carregando, CORES_UNIDADE, FiltroUnidade, Kpi, Titulo } from "./comum";

const DIA = 86400000;
type Aba = "vip" | "varias" | "sumidos" | "todos";

export function FreguesesRede() {
  const d = useDados();
  const { dado, erro } = useRede<FregRede>("rede_fregueses", {}, DEMO_REDE.rede_fregueses);
  const [unid, setUnid] = useState("");
  const [aba, setAba] = useState<Aba>("vip");
  const [busca, setBusca] = useState("");

  const unidades = useMemo(() => (dado?.unidades ?? []).map((u, i) => ({ ...u, cor: CORES_UNIDADE[i % CORES_UNIDADE.length], rotulo: u.unidade })), [dado]);
  const rotulo = (id: string) => unidades.find((u) => u.id === id)?.rotulo ?? "—";
  const cor = (id: string) => unidades.find((u) => u.id === id)?.cor ?? "#9a8a7d";

  const clientes = useMemo(() => {
    const l = (dado?.clientes ?? []).map((c) => ({ ...c, gasto: num(c.gasto), pedidos: num(c.pedidos), unidades: num(c.unidades) }));
    const sumido = (c: (typeof l)[number]) => c.pedidos >= 2 && Date.now() - new Date(c.ultimo).getTime() > 30 * DIA;
    let r = l.filter((c) => !unid || c.preferida === unid);
    if (aba === "varias") r = r.filter((c) => c.unidades > 1);
    if (aba === "sumidos") r = r.filter(sumido).sort((a, b) => b.gasto - a.gasto);
    const q = busca.trim().toLowerCase();
    if (q) r = r.filter((c) => `${c.nome} ${c.telefone ?? ""}`.toLowerCase().includes(q));
    return r;
  }, [dado, unid, aba, busca]);

  if (!dado) return <Carregando erro={erro} />;
  const total = dado.clientes.length;
  const varias = dado.clientes.filter((c) => num(c.unidades) > 1).length;
  const sumidosTot = dado.unidades.reduce((t, u) => t + num(u.sumidos), 0);
  const maxFieis = Math.max(1, ...dado.unidades.map((u) => num(u.fieis)));
  const ABAS: [Aba, string][] = [
    ["vip", "VIPs da rede"],
    ["varias", "Compram em várias"],
    ["sumidos", "Sumidos"],
    ["todos", "Todos"],
  ];

  return (
    <div className="space-y-5">
      <Titulo titulo="Fregueses da rede" sub="Uma base só para todas as unidades. O cashback e o cadastro valem em qualquer uma." />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Kpi k="Fregueses que já compraram" v={String(total)} />
        <Kpi k="Compram em mais de uma unidade" v={String(varias)} s={total ? `${Math.round((varias / total) * 100)}% da base` : undefined} />
        <Kpi k="Sumidos" v={String(sumidosTot)} s="2+ pedidos e nada há mais de 30 dias" cor="#e0a100" />
        <Kpi k="Unidades" v={String(dado.unidades.length)} />
      </div>

      <Caixa titulo="Por unidade" sub="Fiéis = clientes que compram mais nesta unidade. Recorrentes = pediram 2 vezes ou mais nos últimos 90 dias.">
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[620px] text-[14px]">
            <thead className="text-left text-[12px] text-areia">
              <tr>
                <th className="py-2 font-medium">Unidade</th>
                <th className="py-2 font-medium">Fiéis</th>
                <th className="py-2 font-medium">Clientes 90 dias</th>
                <th className="py-2 font-medium">Voltaram</th>
                <th className="py-2 font-medium">Sumidos</th>
                <th className="py-2 font-medium">Nota</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-linha">
              {unidades.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 pr-3">
                    <span className="flex items-center gap-2 font-semibold">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: u.cor }} /> {u.rotulo}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3">
                    <span className="flex items-center gap-2">
                      <span className="w-20">
                        <Barra v={num(u.fieis)} max={maxFieis} cor={u.cor} />
                      </span>
                      <span className="tabular">{u.fieis}</span>
                    </span>
                  </td>
                  <td className="tabular py-2.5 pr-3">{u.clientes_90d}</td>
                  <td className="tabular py-2.5 pr-3">{num(u.clientes_90d) ? `${Math.round((num(u.recorrentes_90d) / num(u.clientes_90d)) * 100)}%` : "—"}</td>
                  <td className="tabular py-2.5 pr-3" style={{ color: num(u.sumidos) ? "#e0a100" : undefined }}>
                    {u.sumidos}
                  </td>
                  <td className="py-2.5">
                    {u.nota != null ? (
                      <span className="tabular flex items-center gap-1 font-semibold">
                        <Star className="h-3.5 w-3.5 fill-mostarda text-mostarda" /> {Number(u.nota).toLocaleString("pt-BR")} <span className="text-[12px] font-normal text-areia">({u.avaliacoes})</span>
                      </span>
                    ) : (
                      <span className="text-areia">sem avaliações</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Caixa>

      <Caixa titulo="Onde moram os clientes de cada unidade" sub="Pedidos de entrega dos últimos 90 dias por bairro. Bairro atendido por mais de uma unidade aparece como disputado.">
        <ul className="mt-3 space-y-2.5">
          {dado.bairros.length === 0 && <li className="text-[14px] text-areia">Ainda sem pedidos de entrega com bairro.</li>}
          {dado.bairros.slice(0, 15).map((b) => {
            const partes = Object.entries(b.por_unidade).sort((x, y) => y[1] - x[1]);
            const disputado = partes.length > 1;
            return (
              <li key={b.bairro} className="grid grid-cols-[minmax(0,150px)_1fr_auto] items-center gap-3 text-[14px]">
                <span className="truncate">
                  {b.bairro}
                  {disputado && <span className="ml-1.5 rounded-full bg-[#fcefd9] px-1.5 py-0.5 text-[10px] font-bold text-[#7a4600]">disputado</span>}
                </span>
                <span className="flex h-3 overflow-hidden rounded-full bg-grafite" title={partes.map(([id, n]) => `${rotulo(id)}: ${n}`).join(" · ")}>
                  {partes.map(([id, n]) => (
                    <span key={id} style={{ width: `${(n / b.total) * 100}%`, background: cor(id) }} />
                  ))}
                </span>
                <span className="tabular text-right text-[13px] text-areia">{b.total} ped.</span>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-areia">
          {unidades.map((u) => (
            <span key={u.id} className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full" style={{ background: u.cor }} /> {u.rotulo}
            </span>
          ))}
        </p>
      </Caixa>

      <Caixa
        titulo="Clientes"
        extra={
          <span className="flex flex-wrap gap-2">
            <FiltroUnidade unidades={unidades.map((u) => ({ id: u.id, rotulo: u.rotulo }))} valor={unid} set={setUnid} />
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar nome ou telefone" aria-label="Buscar cliente" className="w-full rounded-full border border-linha bg-carvao px-3 py-2 text-[14px] sm:w-[220px]" />
          </span>
        }
      >
        <div className="mt-3 flex flex-wrap gap-1.5">
          {ABAS.map(([k, t]) => (
            <button key={k} onClick={() => setAba(k)} className={`rounded-full px-3 py-1.5 text-[13px] font-semibold ${aba === k ? "bg-papel text-carvao" : "bg-grafite text-areia"}`}>
              {t}
            </button>
          ))}
        </div>
        <p className="mt-2 text-[12px] text-areia">{unid ? `Clientes que têm a ${rotulo(unid)} como preferida.` : "Unidade preferida = onde o cliente mais compra."}</p>
        <ul className="mt-2 divide-y divide-linha">
          {clientes.slice(0, 60).map((c) => (
            <li key={c.id} className="flex items-center gap-3 py-2.5 text-[14px]">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{c.nome}</span>
                <span className="block truncate text-[12px] text-areia">
                  <span style={{ color: cor(c.preferida) }}>●</span> {rotulo(c.preferida)}
                  {c.unidades > 1 ? ` · compra em ${c.unidades} unidades` : ""} · {c.pedidos} pedidos · último {new Date(c.ultimo).toLocaleDateString("pt-BR")}
                </span>
              </span>
              <span className="tabular shrink-0 font-semibold">{brl(c.gasto)}</span>
              {c.telefone && d.papel !== "analista" && (
                <a href={`https://wa.me/55${String(c.telefone).replace(/\D/g, "")}`} target="_blank" rel="noreferrer" aria-label={`WhatsApp de ${c.nome}`} className="shrink-0 rounded-full bg-[#25d366] p-2 text-[#0b2e17]">
                  <MessageCircle className="h-4 w-4" />
                </a>
              )}
            </li>
          ))}
          {clientes.length === 0 && <li className="py-3 text-[14px] text-areia">Ninguém nesta lista.</li>}
        </ul>
        {clientes.length > 60 && <p className="mt-2 text-[12px] text-areia">Mostrando 60 de {clientes.length}. Use a busca para achar alguém.</p>}
      </Caixa>
    </div>
  );
}
