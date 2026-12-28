// Aviso de pedido novo em qualquer tela do painel: o sino toca a cada poucos segundos
// enquanto houver pedido esperando ser aceito, e só para quando todos forem aceitos.
import { useEffect, useRef, useState } from "react";
import { BellRing, AlertTriangle } from "lucide-react";
import { useDados } from "../data/dados";
import { usePref } from "../data/prefs";
import { tocarSino } from "../lib/sino";
import { avisar } from "../lib/avisos";
import { brl } from "../data/mock";
import { useRota } from "../router";

const INTERVALO = 6000;

export function AlertaPedidos() {
  const d = useDados();
  const rota = useRota();
  const [som] = usePref("pedidos-som", true);
  const vistos = useRef<Set<number> | null>(null);
  const novos = d.pedidos.filter((p) => p.status === "novo" && !p.modo.startsWith("Mesa"));
  // na demonstração só toca quando chega pedido novo (os de exemplo não ficam tocando)
  const chegouAgora = useRef(false);

  // pedido que acabou de chegar: aviso do sistema (aparece mesmo com o navegador minimizado)
  useEffect(() => {
    if (d.carregando) return;
    if (vistos.current === null) {
      vistos.current = new Set(d.pedidos.map((p) => p.num));
      return;
    }
    const chegaram = novos.filter((p) => !vistos.current!.has(p.num));
    d.pedidos.forEach((p) => vistos.current!.add(p.num));
    if (!chegaram.length) return;
    chegouAgora.current = true;
    avisar(chegaram.length === 1 ? `Pedido novo #${chegaram[0].num}` : `${chegaram.length} pedidos novos`, chegaram.map((p) => `${p.cliente} · ${brl(p.total)}`).join("\n"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.pedidos, d.carregando]);

  const tocando = som && novos.length > 0 && (d.modo === "real" || chegouAgora.current);
  useEffect(() => {
    if (!tocando) {
      chegouAgora.current = false;
      return;
    }
    tocarSino();
    const t = window.setInterval(() => tocarSino(), INTERVALO);
    return () => window.clearInterval(t);
  }, [tocando]);

  if (!novos.length || rota === "pedidos") return null;
  return (
    <a href="#pedidos" className="fixed bottom-24 right-4 z-40 flex items-center gap-3 rounded-2xl bg-brasa px-4 py-3 font-semibold text-carvao shadow-2xl md:bottom-6" role="status">
      <BellRing className={`h-5 w-5 ${tocando ? "animate-bounce" : ""}`} />
      <span>
        {novos.length === 1 ? `Pedido novo #${novos[0].num}` : `${novos.length} pedidos esperando`}
        <span className="block text-[12px] font-normal">Toque para ver e aceitar</span>
      </span>
    </a>
  );
}

/** Rajada de pedidos pelo link (mais de 15 em 5 minutos): não bloqueia nada, só pede para a loja conferir antes de preparar. */
export function AlertaRajada() {
  const d = useDados();
  const [fechadoAte, setFechadoAte] = useState(0);
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setAgora(Date.now()), 30000);
    return () => window.clearInterval(t);
  }, []);
  const recentes = d.pedidos.filter((p) => !p.modo.startsWith("Mesa") && p.criadoEm && agora - new Date(p.criadoEm).getTime() < 5 * 60000);
  if (d.modo !== "real" || recentes.length <= 15 || agora < fechadoAte) return null;
  return (
    <div role="alert" className="fixed inset-x-3 top-3 z-50 mx-auto flex max-w-xl items-start gap-3 rounded-2xl bg-[#fcefd9] px-4 py-3 text-[14px] text-[#7a4600] shadow-2xl">
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
      <span className="min-w-0 flex-1">
        <b>Chegaram {recentes.length} pedidos em 5 minutos.</b> Confira se são de verdade antes de preparar (mesmo nome, endereço estranho, telefone que não atende).
      </span>
      <button onClick={() => setFechadoAte(Date.now() + 10 * 60000)} className="shrink-0 rounded-lg px-2 py-1 font-semibold underline">
        Ok
      </button>
    </div>
  );
}
