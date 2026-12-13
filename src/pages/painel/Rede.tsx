// Central da rede: os números de todas as unidades juntos e de cada uma, e a gestão das unidades.
// Só aparece para quem é da central (login sem unidade fixa) numa empresa com mais de uma unidade (ou plano Rede).
import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Building2, Check, Copy, Link2, Pencil, Plus, Store, Users } from "lucide-react";
import { nomeUnidade, supabase, trocarUnidade, useDados } from "../../data/dados";
import { brl, resumoRedeDemo, type ResumoRede } from "../../data/mock";

type U = ResumoRede["unidades"][number];
const PERIODOS = [
  { d: 1, t: "Hoje" },
  { d: 7, t: "7 dias" },
  { d: 30, t: "30 dias" },
];
const CORES = ["#ff5b1f", "#2f7d77", "#e0a100", "#3b82c4", "#8b7cf6", "#2f9e6b", "#c2577a", "#9a8a7d"];

function Kpi({ k, v, s }: { k: string; v: string; s?: string }) {
  return (
    <div className="rounded-3xl border border-linha bg-forno p-5">
      <p className="text-[13px] text-areia">{k}</p>
      <p className="tabular mt-1 break-words font-display text-[clamp(20px,6vw,30px)] font-extrabold leading-none">{v}</p>
      {s && <p className="mt-1 text-[13px] text-areia">{s}</p>}
    </div>
  );
}

export function Rede() {
  const d = useDados();
  const [dias, setDias] = useState(1);
  const [r, setR] = useState<ResumoRede | null>(null);
  const [erro, setErro] = useState("");
  const real = d.modo === "real" && !!supabase;

  const carregar = useCallback(async () => {
    if (!real) return setR(resumoRedeDemo(dias));
    const { data, error } = await supabase!.rpc("rede_resumo", { p_org: d.loja.org_id, p_dias: dias });
    if (error) return setErro(error.message.replace(/^.*?:\s*/, ""));
    setErro("");
    const x = data as ResumoRede;
    setR({ ...x, unidades: x.unidades.map((u) => ({ ...u, faturamento: Number(u.faturamento), dias: u.dias.map((y) => ({ ...y, valor: Number(y.valor) })) })) });
  }, [real, dias, d.loja.org_id]);

  useEffect(() => {
    carregar();
    const t = setInterval(carregar, 60_000);
    return () => clearInterval(t);
  }, [carregar]);

  if (!d.central) return <p className="rounded-2xl bg-grafite p-4 text-areia">A central da rede é só para quem cuida de todas as unidades.</p>;
  if (erro) return <p className="rounded-2xl bg-[#fbe4e0] p-4 text-[#8e2f2a]">{erro}</p>;
  if (!r) return <p className="text-areia">Carregando a rede…</p>;

  const U = r.unidades;
  const fat = U.reduce((t, u) => t + u.faturamento, 0);
  const ped = U.reduce((t, u) => t + u.pedidos, 0);
  const canc = U.reduce((t, u) => t + u.cancelados, 0);
  const maxFat = Math.max(1, ...U.map((u) => u.faturamento));
  const ranking = [...U].sort((a, b) => b.faturamento - a.faturamento);
  const cor = (u: U) => CORES[U.findIndex((x) => x.id === u.id) % CORES.length];
  const rotulo = (u: U) => nomeUnidade(u);
  const per = PERIODOS.find((p) => p.d === dias)!.t.toLowerCase();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-wide text-brasa">
            <Building2 className="h-4 w-4" /> Central da rede
          </p>
          <h1 className="font-display text-[clamp(2rem,4vw,2.8rem)] font-extrabold tracking-[-0.015em]">{r.rede.nome}</h1>
          <p className="text-[15px] text-areia">
            {U.length} {U.length === 1 ? "unidade" : "unidades"}
            {r.lojas_max ? ` de ${r.lojas_max} do plano` : ""} · atualiza sozinho a cada minuto
          </p>
        </div>
        <div className="flex rounded-full border border-linha bg-forno p-1" role="tablist" aria-label="Período">
          {PERIODOS.map((p) => (
            <button key={p.d} role="tab" aria-selected={dias === p.d} onClick={() => setDias(p.d)} className={`rounded-full px-4 py-1.5 text-[14px] font-semibold ${dias === p.d ? "bg-papel text-carvao" : "text-areia"}`}>
              {p.t}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Kpi k={`Faturamento da rede (${per})`} v={brl(fat)} s={`${ped} pedidos`} />
        <Kpi k="Ticket médio" v={ped ? brl(fat / ped) : "—"} s={canc ? `${canc} ${canc === 1 ? "cancelado" : "cancelados"}` : "nenhum cancelado"} />
        <Kpi k="Agora" v={`${U.reduce((t, u) => t + u.em_andamento, 0)} pedidos`} s={`em andamento · ${U.reduce((t, u) => t + u.mesas_abertas, 0)} mesas abertas`} />
        <Kpi k="Fregueses da rede" v={String(r.fregueses_total)} s={`${r.fregueses_novos} novos ${per === "hoje" ? "hoje" : `em ${per}`} · ${r.fregueses_varias} compram em mais de uma unidade`} />
      </div>

      <section className="rounded-3xl border border-linha bg-forno p-5">
        <h2 className="font-semibold">Faturamento por unidade</h2>
        <ul className="mt-4 space-y-3">
          {ranking.map((u, i) => (
            <li key={u.id} className="grid grid-cols-[minmax(0,150px)_1fr_auto] items-center gap-3 text-[14px]">
              <span className="truncate">
                <span className="tabular mr-1.5 text-areia">{i + 1}º</span>
                {rotulo(u)}
              </span>
              <span className="block h-3 overflow-hidden rounded-full bg-grafite">
                <span className="block h-full rounded-full" style={{ width: `${Math.max(u.faturamento > 0 ? 2 : 0, Math.round((u.faturamento / maxFat) * 100))}%`, background: cor(u) }} />
              </span>
              <span className="tabular text-right font-semibold">
                {brl(u.faturamento)}
                <span className="ml-1.5 text-[12px] font-normal text-areia">{fat ? Math.round((u.faturamento / fat) * 100) : 0}%</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="font-semibold">Unidades</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {U.map((u) => (
            <Unidade key={u.id} u={u} cor={cor(u)} aqui={u.slug === d.loja.slug} recarregar={carregar} />
          ))}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <LinkDaRede r={r} recarregar={carregar} />
        {d.papel === "dono" && <NovaUnidade unidades={U} max={r.lojas_max} recarregar={carregar} />}
      </div>
    </div>
  );
}

function Unidade({ u, cor, aqui, recarregar }: { u: U; cor: string; aqui: boolean; recarregar: () => void }) {
  const d = useDados();
  const [editar, setEditar] = useState(false);
  const [rot, setRot] = useState(u.unidade ?? "");
  const [reg, setReg] = useState(u.regiao ?? "");
  const [erro, setErro] = useState("");
  const canais = [
    { k: "Entrega", n: u.entrega, c: "#ff5b1f" },
    { k: "Retirada", n: u.retirada, c: "#e0a100" },
    { k: "Mesa", n: u.mesa, c: "#2f7d77" },
    { k: "Balcão", n: u.balcao, c: "#8b7cf6" },
  ];
  const tot = Math.max(1, canais.reduce((t, c) => t + c.n, 0));
  const avisos = [!u.publicada && "fora do ar", !u.tem_endereco && "sem endereço", !u.caixa_aberto && u.aberta && "caixa fechado"].filter(Boolean) as string[];
  return (
    <article className="rounded-3xl border border-linha bg-forno p-4" style={{ borderTop: `4px solid ${cor}` }}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-display text-[18px] font-bold leading-tight">{nomeUnidade(u)}</p>
          <p className="truncate text-[13px] text-areia">
            {u.nome}
            {u.bairro ? ` · ${u.bairro}` : ""}
          </p>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold ${u.aberta ? "bg-[#e2f2ea] text-[#1b6149]" : "bg-grafite text-areia"}`}>{u.aberta ? "Aberta" : "Fechada"}</span>
      </div>
      {avisos.length > 0 && <p className="mt-2 rounded-xl bg-[#fcefd9] px-3 py-1.5 text-[12px] font-semibold text-[#7a4600]">Atenção: {avisos.join(" · ")}</p>}
      <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
        {[
          ["Vendas", brl(u.faturamento)],
          ["Pedidos", String(u.pedidos)],
          ["Ticket", u.pedidos ? brl(u.faturamento / u.pedidos) : "—"],
          ["Agora", `${u.em_andamento} ped.`],
          ["Mesas", `${u.mesas_abertas} abertas`],
          ["Cancel.", String(u.cancelados)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl bg-grafite px-1 py-2">
            <dt className="text-[11px] text-areia">{k}</dt>
            <dd className="tabular truncate text-[14px] font-bold">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-3">
        <span className="flex h-2 overflow-hidden rounded-full bg-grafite" aria-hidden="true">
          {canais.map((c) => (
            <span key={c.k} style={{ width: `${(c.n / tot) * 100}%`, background: c.c }} />
          ))}
        </span>
        <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-areia">
          {canais.map((c) => (
            <span key={c.k} className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full" style={{ background: c.c }} /> {c.k} {c.n}
            </span>
          ))}
        </p>
      </div>
      {editar ? (
        <form
          className="mt-3 space-y-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (d.modo === "real" && supabase) {
              const { error } = await supabase.rpc("rede_editar_unidade", { p_store: u.id, p_unidade: rot, p_regiao: reg });
              if (error) return setErro(error.message.replace(/^.*?:\s*/, ""));
            }
            setEditar(false);
            recarregar();
          }}
        >
          <div className="grid grid-cols-2 gap-2">
            <input value={rot} onChange={(e) => setRot(e.target.value)} placeholder="Unidade 1" aria-label="Rótulo da unidade" className="rounded-xl border border-linha bg-carvao px-3 py-2 text-[14px]" />
            <input value={reg} onChange={(e) => setReg(e.target.value)} placeholder="Região (ex.: Zona Norte)" aria-label="Região" className="rounded-xl border border-linha bg-carvao px-3 py-2 text-[14px]" />
          </div>
          {erro && <p className="text-[13px] text-tomate">{erro}</p>}
          <div className="flex gap-2">
            <button className="flex-1 rounded-xl bg-brasa py-2 text-[14px] font-bold text-carvao">Salvar</button>
            <button type="button" onClick={() => setEditar(false)} className="rounded-xl border border-linha px-3 text-[14px]">
              Cancelar
            </button>
          </div>
        </form>
      ) : (
        <div className="mt-3 flex gap-2">
          <button onClick={() => trocarUnidade(u.slug, "painel")} disabled={aqui} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-papel py-2.5 text-[14px] font-bold text-carvao disabled:opacity-50">
            {aqui ? "Você está nela" : "Abrir painel"} {!aqui && <ArrowRight className="h-4 w-4" />}
          </button>
          <button onClick={() => setEditar(true)} aria-label={`Renomear ${nomeUnidade(u)}`} title="Rótulo e região" className="rounded-xl border border-linha px-3 text-areia hover:text-papel">
            <Pencil className="h-4 w-4" />
          </button>
        </div>
      )}
    </article>
  );
}

function LinkDaRede({ r, recarregar }: { r: ResumoRede; recarregar: () => void }) {
  const d = useDados();
  const [slug, setSlug] = useState(r.rede.rede_slug ?? "");
  const [msg, setMsg] = useState("");
  const [copiado, setCopiado] = useState(false);
  const link = r.rede.rede_slug ? `${window.location.origin}/rede/${r.rede.rede_slug}` : "";
  return (
    <section className="rounded-3xl border border-linha bg-forno p-5">
      <h2 className="flex items-center gap-2 font-semibold">
        <Link2 className="h-4 w-4 text-brasa" /> Link da rede
      </h2>
      <p className="mt-1 text-[13px] text-areia">Um link só para divulgar. O freguês informa o endereço e o pedido cai na unidade que entrega ali.</p>
      {link && (
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-grafite p-2 pl-3 text-[14px]">
          <span className="min-w-0 flex-1 truncate font-semibold">{link}</span>
          <button
            onClick={() => {
              navigator.clipboard?.writeText(link);
              setCopiado(true);
              setTimeout(() => setCopiado(false), 1500);
            }}
            className="flex items-center gap-1 rounded-lg bg-papel px-3 py-1.5 text-[13px] font-bold text-carvao"
          >
            {copiado ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copiado ? "Copiado" : "Copiar"}
          </button>
        </div>
      )}
      {d.papel === "dono" && (
        <form
          className="mt-3 flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (d.modo !== "real" || !supabase) return setMsg("Na demonstração o link não muda.");
            const { error } = await supabase.rpc("rede_definir_link", { p_org: d.loja.org_id, p_slug: slug });
            if (error) return setMsg(error.message.replace(/^.*?:\s*/, ""));
            setMsg("Link salvo.");
            recarregar();
          }}
        >
          <span className="flex min-w-0 flex-1 items-center rounded-xl border border-linha bg-carvao px-3 text-[14px]">
            <span className="shrink-0 text-areia">/rede/</span>
            <input value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} placeholder="nome-da-rede" aria-label="Endereço da rede" className="min-w-0 flex-1 bg-transparent py-2 outline-none" />
          </span>
          <button className="rounded-xl bg-brasa px-4 text-[14px] font-bold text-carvao">Salvar</button>
        </form>
      )}
      {msg && <p className="mt-2 text-[13px] text-areia">{msg}</p>}
    </section>
  );
}

function NovaUnidade({ unidades, max, recarregar }: { unidades: U[]; max: number | null; recarregar: () => void }) {
  const d = useDados();
  const [f, setF] = useState({ nome: "", unidade: `Unidade ${unidades.length + 1}`, regiao: "", copiar: unidades[0]?.id ?? "" });
  const [msg, setMsg] = useState("");
  const [criando, setCriando] = useState(false);
  const cheio = max != null && unidades.length >= max;
  const campo = "mt-1 w-full rounded-xl border border-linha bg-carvao px-3 py-2 text-[14px]";
  return (
    <section className="rounded-3xl border border-linha bg-forno p-5">
      <h2 className="flex items-center gap-2 font-semibold">
        <Store className="h-4 w-4 text-brasa" /> Nova unidade
      </h2>
      <p className="mt-1 text-[13px] text-areia">A unidade nasce com as mesmas configurações e, se quiser, com o cardápio de outra. Ela fica fora do ar até você colocar o endereço e conferir.</p>
      {cheio ? (
        <p className="mt-3 rounded-xl bg-grafite p-3 text-[14px]">O plano permite {max} unidades e todas estão em uso. Para abrir mais, fale com o Freguês.</p>
      ) : (
        <form
          className="mt-3 grid grid-cols-2 gap-3 text-[13px] font-semibold"
          onSubmit={async (e) => {
            e.preventDefault();
            setMsg("");
            if (f.nome.trim().length < 2) return setMsg("Informe o nome da unidade.");
            if (d.modo !== "real" || !supabase) return setMsg("Na demonstração não dá para criar unidades. Na rede de verdade ela aparece aqui na hora.");
            setCriando(true);
            const { data, error } = await supabase.rpc("rede_criar_unidade", { p_org: d.loja.org_id, p_nome: f.nome, p_unidade: f.unidade, p_regiao: f.regiao, p_copiar_de: f.copiar || null });
            setCriando(false);
            if (error) return setMsg(error.message.replace(/^.*?:\s*/, ""));
            const novo = data as { slug: string };
            setMsg(`Unidade criada. Abra o painel dela para colocar o endereço, as zonas de entrega e publicar.`);
            setF({ nome: "", unidade: `Unidade ${unidades.length + 2}`, regiao: "", copiar: f.copiar });
            recarregar();
            if (confirm("Unidade criada! Quer abrir o painel dela agora para completar o endereço?")) trocarUnidade(novo.slug, "config");
          }}
        >
          <label className="col-span-2">
            Nome da loja (como o freguês vê)
            <input value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} placeholder="Ex.: Brasa Burger Méier" className={campo} />
          </label>
          <label>
            Rótulo
            <input value={f.unidade} onChange={(e) => setF({ ...f, unidade: e.target.value })} placeholder="Unidade 4" className={campo} />
          </label>
          <label>
            Região
            <input value={f.regiao} onChange={(e) => setF({ ...f, regiao: e.target.value })} placeholder="Ex.: Zona Norte" className={campo} />
          </label>
          <label className="col-span-2">
            Cardápio
            <select value={f.copiar} onChange={(e) => setF({ ...f, copiar: e.target.value })} className={campo}>
              {unidades.map((u) => (
                <option key={u.id} value={u.id}>
                  Copiar o cardápio de {nomeUnidade(u)}
                </option>
              ))}
              <option value="">Começar com o cardápio vazio</option>
            </select>
          </label>
          <button disabled={criando} className="col-span-2 flex items-center justify-center gap-2 rounded-xl bg-brasa py-3 text-[15px] font-bold text-carvao disabled:opacity-50">
            <Plus className="h-4 w-4" /> {criando ? "Criando…" : "Criar unidade"}
          </button>
        </form>
      )}
      {msg && <p className="mt-2 text-[13px] text-areia">{msg}</p>}
      <p className="mt-3 flex items-start gap-1.5 text-[12px] text-areia">
        <Users className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Para a equipe de uma unidade ver só a dela, escolha a unidade da pessoa em Configurações → Equipe.
      </p>
    </section>
  );
}
