// Cardápio na central: o que cada unidade mudou (preço, promoção, novo, tirou, esgotou…) e o mesmo produto com o preço de cada unidade.
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Store } from "lucide-react";
import { trocarUnidade, useDados } from "../../data/dados";
import { brl } from "../../data/mock";
import { DEMO_REDE, num, useRede, type Alteracao, type PrecoRede } from "../../data/rede";
import { Caixa, Carregando, CORES_UNIDADE, FiltroUnidade, Periodo, quando, Titulo } from "./comum";

const TIPO: Record<Alteracao["tipo"], [string, string]> = {
  preco: ["Preço", "#ff5b1f"],
  promo: ["Promoção", "#e0a100"],
  novo: ["Novo", "#2f9e6b"],
  removido: ["Tirou", "#f0524a"],
  esgotado: ["Esgotou", "#9a8a7d"],
  voltou: ["Voltou", "#2f7d77"],
  nome: ["Nome", "#3b82c4"],
};
const CHAVE_VISTO = "fregues-central-alteracoes-visto";

/** Quantas alterações chegaram desde a última vez que a central abriu o quadro (para o número no menu). */
export function alteracoesNovas(lista: Alteracao[] | null) {
  if (!lista) return 0;
  let visto = 0;
  try {
    visto = Number(localStorage.getItem(CHAVE_VISTO) || 0);
  } catch {
    /* sem memória no navegador */
  }
  return lista.filter((a) => new Date(a.quando).getTime() > visto).length;
}

export function CardapioRede() {
  const d = useDados();
  const [aba, setAba] = useState<"alteracoes" | "precos">("alteracoes");
  const [dias, setDias] = useState(30);
  const [unid, setUnid] = useState("");
  const alt = useRede<Alteracao[]>("rede_alteracoes", { p_dias: dias }, DEMO_REDE.rede_alteracoes);
  const pre = useRede<PrecoRede[]>("rede_precos", {}, DEMO_REDE.rede_precos);
  const [soDiferentes, setSoDiferentes] = useState(false);
  const [busca, setBusca] = useState("");
  const [visto] = useState(() => {
    try {
      return Number(localStorage.getItem(CHAVE_VISTO) || 0);
    } catch {
      return 0;
    }
  });
  // abriu o quadro: tudo que está aqui passa a contar como visto
  useEffect(() => {
    if (!alt.dado) return;
    try {
      localStorage.setItem(CHAVE_VISTO, String(Date.now()));
      window.dispatchEvent(new Event("fregues-alteracoes-vistas"));
    } catch {
      /* sem memória no navegador */
    }
  }, [alt.dado]);

  const unidades = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of pre.dado ?? []) for (const u of p.unidades) m.set(u.store_id, u.unidade);
    for (const a of alt.dado ?? []) m.set(a.store_id, a.unidade);
    return [...m.entries()].map(([id, rotulo], i) => ({ id, rotulo, cor: CORES_UNIDADE[i % CORES_UNIDADE.length] }));
  }, [pre.dado, alt.dado]);
  const cor = (id: string) => unidades.find((u) => u.id === id)?.cor ?? "#9a8a7d";
  const slugDe = (id: string) => d.lojas.find((l) => l.id === id)?.slug;
  const podeEntrar = d.papel !== "analista";

  const lista = (alt.dado ?? []).filter((a) => !unid || a.store_id === unid);
  const precos = (pre.dado ?? []).filter((p) => (!soDiferentes || p.diferente) && (!busca.trim() || p.produto.toLowerCase().includes(busca.trim().toLowerCase())));
  const colunas = unidades.filter((u) => !unid || u.id === unid);

  return (
    <div className="space-y-5">
      <Titulo titulo="Cardápio das unidades" sub="Cada unidade cuida do próprio cardápio. Tudo que muda aparece aqui.">
        <div className="flex rounded-full border border-linha bg-forno p-1" role="tablist">
          {(
            [
              ["alteracoes", "Alterações"],
              ["precos", "Preços lado a lado"],
            ] as const
          ).map(([k, t]) => (
            <button key={k} role="tab" aria-selected={aba === k} onClick={() => setAba(k)} className={`rounded-full px-3.5 py-1.5 text-[14px] font-semibold ${aba === k ? "bg-papel text-carvao" : "text-areia"}`}>
              {t}
            </button>
          ))}
        </div>
      </Titulo>

      {aba === "alteracoes" &&
        (!alt.dado ? (
          <Carregando erro={alt.erro} />
        ) : (
          <Caixa
            titulo="Alterações nas unidades"
            extra={
              <span className="flex flex-wrap gap-2">
                <FiltroUnidade unidades={unidades} valor={unid} set={setUnid} />
                <Periodo dias={dias} setDias={setDias} />
              </span>
            }
          >
            <ul className="mt-3 divide-y divide-linha">
              {lista.map((a) => {
                const nova = new Date(a.quando).getTime() > visto;
                return (
                  <li key={a.id} className="flex items-start gap-3 py-3 text-[14px]">
                    <span className="mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold text-white" style={{ background: TIPO[a.tipo]?.[1] ?? "#9a8a7d" }}>
                      {TIPO[a.tipo]?.[0] ?? a.tipo}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">
                        {a.produto}
                        {nova && <span className="ml-2 rounded-full bg-brasa px-1.5 py-0.5 text-[10px] font-bold text-carvao">nova</span>}
                      </span>
                      {(a.antes || a.depois) && (
                        <span className="flex flex-wrap items-center gap-1.5 text-[13px]">
                          {a.antes && <span className="text-areia line-through">{a.antes}</span>}
                          {a.antes && a.depois && <ArrowRight className="h-3.5 w-3.5 text-areia" />}
                          {a.depois && <b>{a.depois}</b>}
                        </span>
                      )}
                      <span className="block text-[12px] text-areia">
                        <span style={{ color: cor(a.store_id) }}>●</span> {a.unidade} · {a.quem || "Sistema"} · {quando(a.quando)}
                      </span>
                    </span>
                  </li>
                );
              })}
              {lista.length === 0 && <li className="py-3 text-[14px] text-areia">Nenhuma mudança no cardápio neste período.</li>}
            </ul>
          </Caixa>
        ))}

      {aba === "precos" &&
        (!pre.dado ? (
          <Carregando erro={pre.erro} />
        ) : (
          <Caixa
            titulo="O mesmo produto em cada unidade"
            sub="Produtos com o mesmo nome nas unidades. Em destaque, quando o preço muda de uma para outra."
            extra={
              <span className="flex flex-wrap items-center gap-2">
                <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar produto" aria-label="Buscar produto" className="w-full rounded-full border border-linha bg-carvao px-3 py-2 text-[14px] sm:w-[180px]" />
                <label className="flex items-center gap-1.5 text-[13px]">
                  <input type="checkbox" checked={soDiferentes} onChange={(e) => setSoDiferentes(e.target.checked)} className="accent-[#ff5b1f]" /> Só os com preço diferente
                </label>
              </span>
            }
          >
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[520px] text-[14px]">
                <thead className="text-left text-[12px] text-areia">
                  <tr>
                    <th className="py-2 font-medium">Produto</th>
                    {colunas.map((u) => (
                      <th key={u.id} className="py-2 text-right font-medium">
                        <span style={{ color: u.cor }}>●</span> {u.rotulo}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-linha">
                  {precos.map((p) => (
                    <tr key={p.produto} className={p.diferente ? "bg-[#fcefd9]/40" : ""}>
                      <td className="py-2.5 pr-3 font-semibold">
                        {p.produto}
                        {p.diferente && <span className="block text-[11px] font-normal text-[#a55b00]">varia {brl(num(p.max) - num(p.min))}</span>}
                      </td>
                      {colunas.map((u) => {
                        const x = p.unidades.find((y) => y.store_id === u.id);
                        return (
                          <td key={u.id} className="tabular py-2.5 text-right">
                            {!x ? (
                              <span className="text-fumo">não tem</span>
                            ) : (
                              <>
                                {x.promo != null ? (
                                  <>
                                    <span className="mr-1 text-[12px] text-areia line-through">{brl(num(x.preco))}</span>
                                    <b>{brl(num(x.promo))}</b>
                                  </>
                                ) : (
                                  brl(num(x.preco))
                                )}
                                {x.esgotado && <span className="block text-[11px] text-tomate">esgotado</span>}
                              </>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                  {precos.length === 0 && (
                    <tr>
                      <td className="py-3 text-areia" colSpan={colunas.length + 1}>
                        Nenhum produto encontrado.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Caixa>
        ))}

      {podeEntrar && (
        <Caixa titulo="Mudar o cardápio de uma unidade" sub="Entre na unidade para editar. A mudança aparece aqui para a central.">
          <div className="mt-3 flex flex-wrap gap-2">
            {d.lojas.map((l) => (
              <button key={l.id} onClick={() => slugDe(l.id) && trocarUnidade(l.slug, "cardapio")} className="flex items-center gap-2 rounded-full bg-grafite px-3.5 py-2 text-[14px] font-semibold hover:bg-papel hover:text-carvao">
                <Store className="h-4 w-4" /> {l.unidade || l.nome}
              </button>
            ))}
          </div>
        </Caixa>
      )}
    </div>
  );
}
