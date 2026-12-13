// Ficha do cliente: quantos acessos e unidades ele tem (plano + extras) e onde o Admin libera mais.
// Extras valem só para este cliente; o plano dos outros não muda.
import { useEffect, useState } from "react";
import { Minus, Plus, Store, Users } from "lucide-react";
import { brl } from "../../data/mock";
import type { Cliente, Limites, useAdmin } from "./adminDados";

type A = ReturnType<typeof useAdmin>;

function Contador({ v, set, min = 0 }: { v: number; set: (n: number) => void; min?: number }) {
  return (
    <span className="flex items-center gap-1">
      <button type="button" onClick={() => set(Math.max(min, v - 1))} disabled={v <= min} aria-label="Menos" className="grid h-8 w-8 place-items-center rounded-full border border-linha disabled:opacity-40">
        <Minus className="h-4 w-4" />
      </button>
      <span className="tabular w-8 text-center text-[16px] font-bold">{v}</span>
      <button type="button" onClick={() => set(v + 1)} aria-label="Mais" className="grid h-8 w-8 place-items-center rounded-full border border-linha">
        <Plus className="h-4 w-4" />
      </button>
    </span>
  );
}

export function AcessosExtras({ c, a }: { c: Cliente; a: A }) {
  const [l, setL] = useState<Limites | null>(null);
  const [u, setU] = useState(0);
  const [lo, setLo] = useState(0);
  const [valor, setValor] = useState("");
  const [msg, setMsg] = useState("");
  const [salvando, setSalvando] = useState(false);

  const carregar = async () => {
    const r = await a.acoes.limites(c.org_id);
    setL(r);
    if (r) {
      setU(r.usuarios_extra);
      setLo(r.lojas_extra);
      setValor(String(r.valor).replace(".", ","));
    }
  };
  useEffect(() => {
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.org_id, c.plano]);

  if (!l) return null;
  const mudou = u !== l.usuarios_extra || lo !== l.lojas_extra || Number(valor.replace(",", ".")) !== l.valor;
  const limU = l.plano_usuarios == null ? null : l.plano_usuarios + u;
  const limL = l.plano_lojas == null ? null : l.plano_lojas + lo;

  return (
    <section className="mt-4 rounded-2xl border border-linha p-4">
      <h3 className="font-semibold">Acessos e unidades</h3>
      <p className="mt-1 text-[13px] text-areia">O plano {l.plano_nome} dá a base. Para este cliente ter mais, libere extras aqui: só ele muda.</p>

      <div className="mt-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-grafite p-3">
          <span className="flex items-start gap-2.5">
            <Users className="mt-0.5 h-4 w-4 shrink-0 text-brasa" />
            <span>
              <b className="block text-[14px]">Usuários (logins)</b>
              <span className="text-[13px] text-areia">{l.plano_usuarios == null ? "ilimitados no plano" : `usa ${l.usuarios_uso} de ${limU} · plano ${l.plano_usuarios}${u ? ` + ${u} extra${u > 1 ? "s" : ""}` : ""}`}</span>
            </span>
          </span>
          {l.plano_usuarios != null && <Contador v={u} set={setU} />}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-grafite p-3">
          <span className="flex items-start gap-2.5">
            <Store className="mt-0.5 h-4 w-4 shrink-0 text-brasa" />
            <span>
              <b className="block text-[14px]">Unidades (lojas)</b>
              <span className="text-[13px] text-areia">{l.plano_lojas == null ? "ilimitadas no plano" : `usa ${l.lojas_uso} de ${limL} · plano ${l.plano_lojas}${lo ? ` + ${lo} extra${lo > 1 ? "s" : ""}` : ""}`}</span>
            </span>
          </span>
          {l.plano_lojas != null && <Contador v={lo} set={setLo} />}
        </div>
        {l.plano === "completo" && lo > 0 && <p className="rounded-xl bg-[#fcefd9] p-3 text-[13px] text-[#7a4600]">Com unidade extra, este cliente ganha a Central da rede para abrir a segunda loja. Se ele vai crescer mais, vale passar para o plano Rede.</p>}

        <label className="block text-[13px] font-semibold">
          Mensalidade deste cliente
          <span className="mt-1 flex items-center gap-2">
            <span className="text-areia">R$</span>
            <input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value.replace(/[^\d,.]/g, ""))} aria-label="Mensalidade" className="tabular w-28 rounded-xl border border-linha bg-carvao px-3 py-2 text-[15px]" />
            <span className="text-[12px] font-normal text-areia">plano: {brl(l.preco_plano)}</span>
          </span>
        </label>
      </div>

      {msg && <p className="mt-3 rounded-xl bg-grafite p-3 text-[14px]">{msg}</p>}
      <button
        disabled={!mudou || salvando}
        onClick={async () => {
          const v = Number(valor.replace(",", "."));
          if (!(v >= 0)) return setMsg("Mensalidade inválida.");
          setSalvando(true);
          const e = await a.acoes.extras(c.org_id, u, lo, v !== l.valor ? v : undefined);
          setSalvando(false);
          if (e) return setMsg(e);
          setMsg("Liberado. Vale na próxima vez que o cliente abrir o painel.");
          carregar();
        }}
        className="mt-3 w-full rounded-xl bg-brasa py-2.5 text-[14px] font-bold text-carvao disabled:opacity-40"
      >
        {salvando ? "Salvando…" : "Salvar acessos"}
      </button>
    </section>
  );
}
