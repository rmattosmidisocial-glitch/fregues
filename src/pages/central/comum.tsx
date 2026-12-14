import type { ReactNode } from "react";

export const CORES_UNIDADE = ["#ff5b1f", "#2f7d77", "#e0a100", "#3b82c4", "#8b7cf6", "#2f9e6b", "#c2577a", "#9a8a7d"];

export function Titulo({ titulo, sub, children }: { titulo: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-[clamp(1.9rem,4vw,2.6rem)] font-extrabold tracking-[-0.015em]">{titulo}</h1>
        {sub && <p className="text-[15px] text-areia">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

export function Caixa({ titulo, sub, children, extra }: { titulo?: string; sub?: string; children: ReactNode; extra?: ReactNode }) {
  return (
    <section className="rounded-3xl border border-linha bg-forno p-5">
      {(titulo || extra) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {titulo && <h2 className="font-semibold">{titulo}</h2>}
          {extra}
        </div>
      )}
      {sub && <p className="mt-1 text-[13px] text-areia">{sub}</p>}
      {children}
    </section>
  );
}

export function Kpi({ k, v, s, cor }: { k: string; v: string; s?: string; cor?: string }) {
  return (
    <div className="rounded-3xl border border-linha bg-forno p-5">
      <p className="text-[13px] text-areia">{k}</p>
      <p className="tabular mt-1 break-words font-display text-[clamp(20px,6vw,30px)] font-extrabold leading-none" style={cor ? { color: cor } : undefined}>
        {v}
      </p>
      {s && <p className="mt-1 text-[13px] text-areia">{s}</p>}
    </div>
  );
}

export function Barra({ v, max, cor }: { v: number; max: number; cor: string }) {
  return (
    <span className="block h-2.5 overflow-hidden rounded-full bg-grafite">
      <span className="block h-full rounded-full" style={{ width: `${max > 0 ? Math.max(v > 0 ? 2 : 0, Math.round((v / max) * 100)) : 0}%`, background: cor }} />
    </span>
  );
}

export function Periodo({ dias, setDias, opcoes = [7, 30, 90] }: { dias: number; setDias: (n: number) => void; opcoes?: number[] }) {
  return (
    <div className="flex rounded-full border border-linha bg-forno p-1" role="tablist" aria-label="Período">
      {opcoes.map((d) => (
        <button key={d} role="tab" aria-selected={dias === d} onClick={() => setDias(d)} className={`rounded-full px-3.5 py-1.5 text-[14px] font-semibold ${dias === d ? "bg-papel text-carvao" : "text-areia"}`}>
          {d === 1 ? "Hoje" : `${d} dias`}
        </button>
      ))}
    </div>
  );
}

export function FiltroUnidade({ unidades, valor, set }: { unidades: { id: string; rotulo: string }[]; valor: string; set: (v: string) => void }) {
  return (
    <select value={valor} onChange={(e) => set(e.target.value)} aria-label="Unidade" className="rounded-full border border-linha bg-forno px-3 py-2 text-[14px]">
      <option value="">Todas as unidades</option>
      {unidades.map((u) => (
        <option key={u.id} value={u.id}>
          {u.rotulo}
        </option>
      ))}
    </select>
  );
}

export const Carregando = ({ erro }: { erro?: string }) => (erro ? <p className="rounded-2xl bg-[#fbe4e0] p-4 text-[#8e2f2a]">{erro}</p> : <p className="text-areia">Carregando…</p>);

export const quando = (s: string) => {
  const d = new Date(s);
  const min = Math.round((Date.now() - d.getTime()) / 60000);
  if (min < 60) return `há ${Math.max(1, min)} min`;
  if (min < 24 * 60) return `há ${Math.round(min / 60)} h`;
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }) + " " + d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
};
