// Link da bio da rede e Configurações da rede (marca, avisos e assinatura). Horários, pagamentos, entrega etc. ficam em cada unidade.
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { ArrowDown, ArrowUp, Check, Copy, Download, ExternalLink, ImagePlus, AtSign, MessageCircle, Printer } from "lucide-react";
import { supabase, useDados } from "../../data/dados";
import { DEMO_REDE, useRede, type ConfigRede as TConfig } from "../../data/rede";
import { Assinatura } from "../painel/Configuracoes";
import { Caixa, Carregando, Titulo } from "./comum";

const campo = "mt-1 w-full rounded-xl border border-linha bg-carvao px-3 py-2.5 text-[15px] outline-none focus:border-areia";

function useConfigRede() {
  const d = useDados();
  const r = useRede<TConfig>("rede_config", {}, DEMO_REDE.rede_config);
  const dono = d.papel === "dono" || d.modo === "demo";
  async function salvar(p: Record<string, unknown>): Promise<string | null> {
    if (d.modo !== "real" || !supabase) return "Na demonstração nada é salvo.";
    const { error } = await supabase.rpc("rede_salvar_config", { p_org: d.loja.org_id, p });
    if (error) return error.message.replace(/^.*?:\s*/, "");
    r.recarregar();
    return null;
  }
  return { ...r, dono, salvar };
}

const Msg = ({ m }: { m: { ok: boolean; t: string } | null }) => (m ? <p className={`mt-2 text-[14px] ${m.ok ? "text-manjericao" : "text-[#e8846f]"}`}>{m.t}</p> : null);

/** Cartaz simples para imprimir: nome da rede, QR grande e o link escrito. */
function imprimirQr(qr: string, nome: string, link: string) {
  const w = window.open("", "_blank");
  if (!w) return;
  const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  w.document.write(
    `<!doctype html><html><head><meta charset="utf-8"><title>QR ${esc(nome)}</title><style>body{font-family:system-ui,sans-serif;text-align:center;padding:40px;color:#17110e}h1{font-size:42px;margin:0}p{font-size:20px}img{width:70vmin;max-width:520px}</style></head><body><h1>${esc(nome)}</h1><p>Aponte a câmera e faça o seu pedido na unidade mais perto</p><img src="${qr}" alt=""><p><b>${esc(link.replace(/^https?:\/\//, ""))}</b></p><script>window.onload=()=>setTimeout(()=>print(),300)</script></body></html>`,
  );
  w.document.close();
}

export function BioRede() {
  const d = useDados();
  const { dado, erro, dono, salvar } = useConfigRede();
  const [slug, setSlug] = useState("");
  const [insta, setInsta] = useState("");
  const [zap, setZap] = useState("");
  const [ordem, setOrdem] = useState<TConfig["unidades"]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [qr, setQr] = useState("");
  const linkQr = dado?.rede_slug ? `${window.location.origin}/rede/${dado.rede_slug}` : "";
  useEffect(() => {
    if (!linkQr) return setQr("");
    QRCode.toDataURL(linkQr, { margin: 2, width: 900, color: { dark: "#17110e", light: "#ffffff" } }).then(setQr);
  }, [linkQr]);
  useEffect(() => {
    if (!dado) return;
    setSlug(dado.rede_slug ?? "");
    setInsta(dado.instagram ?? "");
    setZap(dado.whatsapp ?? "");
    setOrdem([...(dado.unidades ?? [])].sort((a, b) => a.ordem - b.ordem));
  }, [dado]);
  if (!dado) return <Carregando erro={erro} />;
  const link = dado.rede_slug ? `${window.location.origin}/rede/${dado.rede_slug}` : "";
  const mover = (i: number, k: number) => {
    const n = [...ordem];
    [n[i], n[i + k]] = [n[i + k], n[i]];
    setOrdem(n);
  };

  async function gravar(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (d.modo === "real" && supabase && slug !== (dado!.rede_slug ?? "")) {
      const { error } = await supabase.rpc("rede_definir_link", { p_org: d.loja.org_id, p_slug: slug });
      if (error) return setMsg({ ok: false, t: error.message.replace(/^.*?:\s*/, "") });
    }
    const z = zap.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
    if (z && z.length < 10) return setMsg({ ok: false, t: "WhatsApp com DDD, ex.: (21) 99999-9999." });
    const r = await salvar({ instagram: insta, whatsapp: z, ordem: ordem.map((u) => u.id) });
    setMsg(r ? { ok: false, t: r } : { ok: true, t: "Link da bio salvo." });
  }

  return (
    <div className="space-y-5">
      <Titulo titulo="Link da bio" sub="Um link só para o Instagram da rede. O cliente escolhe a unidade ou digita o CEP e cai no cardápio certo." />
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <form onSubmit={gravar} className="space-y-4">
          <Caixa titulo="Endereço do link">
            {link && (
              <div className="mt-3 flex items-center gap-2 rounded-xl bg-grafite p-2 pl-3 text-[14px]">
                <span className="min-w-0 flex-1 truncate font-semibold">{link}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(link);
                    setCopiado(true);
                    setTimeout(() => setCopiado(false), 1500);
                  }}
                  className="flex items-center gap-1 rounded-lg bg-papel px-3 py-1.5 text-[13px] font-bold text-carvao"
                >
                  {copiado ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copiado ? "Copiado" : "Copiar"}
                </button>
                <a href={link} target="_blank" rel="noreferrer" aria-label="Abrir o link" className="rounded-lg p-1.5 text-areia hover:text-papel">
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>
            )}
            <label className="mt-3 block text-[14px] font-semibold">
              Nome no link
              <span className="mt-1 flex items-center rounded-xl border border-linha bg-carvao px-3 text-[15px]">
                <span className="shrink-0 text-areia">/rede/</span>
                <input disabled={!dono} value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} placeholder="nome-da-rede" className="min-w-0 flex-1 bg-transparent py-2.5 outline-none" />
              </span>
            </label>
          </Caixa>
          {qr && (
            <Caixa titulo="QR code" sub="Para mesa, balcão, sacola, cardápio impresso e panfleto. O cliente lê e escolhe a unidade.">
              <div className="mt-3 flex flex-wrap items-center gap-4">
                <img src={qr} alt="QR code do link da rede" className="h-36 w-36 rounded-xl bg-white p-1" />
                <div className="flex flex-col gap-2">
                  <a href={qr} download={`qr-${dado.rede_slug}.png`} className="flex items-center gap-2 rounded-xl bg-papel px-4 py-2.5 text-[14px] font-bold text-carvao">
                    <Download className="h-4 w-4" /> Baixar QR code
                  </a>
                  <button type="button" onClick={() => imprimirQr(qr, dado.nome, linkQr)} className="flex items-center gap-2 rounded-xl border border-linha px-4 py-2.5 text-[14px] font-semibold">
                    <Printer className="h-4 w-4" /> Imprimir cartaz
                  </button>
                </div>
              </div>
            </Caixa>
          )}
          <Caixa titulo="Botões" sub="Aparecem embaixo da lista de unidades.">
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="block text-[14px] font-semibold">
                Instagram da rede
                <input disabled={!dono} value={insta} onChange={(e) => setInsta(e.target.value.replace(/^@/, ""))} placeholder="nomedarede" className={campo} />
              </label>
              <label className="block text-[14px] font-semibold">
                WhatsApp da central
                <input disabled={!dono} value={zap} onChange={(e) => setZap(e.target.value)} placeholder="(21) 99999-9999" inputMode="tel" className={campo} />
              </label>
            </div>
          </Caixa>
          <Caixa titulo="Ordem das unidades" sub="Como aparecem para o cliente. Só aparecem as unidades publicadas.">
            <ul className="mt-3 space-y-2">
              {ordem.map((u, i) => (
                <li key={u.id} className="flex items-center gap-2 rounded-xl bg-grafite px-3 py-2 text-[14px]">
                  <span className="tabular w-5 text-areia">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <b className="block truncate">{u.unidade || u.nome}</b>
                    <span className="block truncate text-[12px] text-areia">
                      {u.regiao || u.nome}
                      {!u.publicada && " · fora do ar"}
                    </span>
                  </span>
                  {dono && (
                    <>
                      <button type="button" disabled={i === 0} onClick={() => mover(i, -1)} aria-label={`Subir ${u.unidade || u.nome}`} className="rounded-lg p-1.5 text-areia hover:text-papel disabled:opacity-30">
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button type="button" disabled={i === ordem.length - 1} onClick={() => mover(i, 1)} aria-label={`Descer ${u.unidade || u.nome}`} className="rounded-lg p-1.5 text-areia hover:text-papel disabled:opacity-30">
                        <ArrowDown className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </Caixa>
          {dono ? <button className="w-full rounded-xl bg-brasa py-3 font-bold text-carvao hover:bg-mostarda">Salvar o link da bio</button> : <p className="text-[13px] text-areia">Só o dono muda o link da bio.</p>}
          <Msg m={msg} />
        </form>

        {/* prévia do que o cliente vê */}
        <div className="lg:sticky lg:top-6 lg:self-start">
          <p className="mb-2 text-[13px] font-semibold text-areia">Como o cliente vê</p>
          <div className="rounded-[28px] border border-linha bg-[#fbf7f2] p-5 text-[#2a1d14]">
            <div className="flex flex-col items-center text-center">
              {dado.logo_url ? (
                <img src={dado.logo_url} alt="" className="h-16 w-16 rounded-full object-cover" />
              ) : (
                <span className="grid h-16 w-16 place-items-center rounded-full font-display text-[26px] font-extrabold text-white" style={{ background: dado.cor || "#ff5b1f" }}>
                  {(dado.nome[0] || "R").toUpperCase()}
                </span>
              )}
              <p className="mt-2 font-display text-[20px] font-extrabold">{dado.nome}</p>
              <p className="text-[13px] opacity-70">Escolha a unidade ou digite o seu CEP</p>
            </div>
            <div className="mt-4 rounded-xl border border-black/10 bg-white px-3 py-2.5 text-[14px] opacity-60">CEP de entrega</div>
            <ul className="mt-3 space-y-2">
              {ordem
                .filter((u) => u.publicada)
                .map((u) => (
                  <li key={u.id} className="rounded-xl px-3 py-2.5 text-[14px] font-semibold text-white" style={{ background: dado.cor || "#ff5b1f" }}>
                    {u.unidade || u.nome}
                    {u.regiao && <span className="block text-[12px] font-normal opacity-85">{u.regiao}</span>}
                  </li>
                ))}
            </ul>
            <div className="mt-4 flex justify-center gap-2 text-[13px]">
              {insta && (
                <span className="flex items-center gap-1 rounded-full border border-black/15 px-3 py-1.5">
                  <AtSign className="h-4 w-4" /> Instagram
                </span>
              )}
              {zap && (
                <span className="flex items-center gap-1 rounded-full border border-black/15 px-3 py-1.5">
                  <MessageCircle className="h-4 w-4" /> WhatsApp
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ConfigRede() {
  const d = useDados();
  const { dado, erro, dono, salvar } = useConfigRede();
  const [nome, setNome] = useState("");
  const [cor, setCor] = useState("#ff5b1f");
  const [logo, setLogo] = useState("");
  const [avisos, setAvisos] = useState({ cardapio: true, queda: true, caixa: true });
  const [enviando, setEnviando] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  useEffect(() => {
    if (!dado) return;
    setNome(dado.nome);
    setCor(dado.cor || "#ff5b1f");
    setLogo(dado.logo_url ?? "");
    setAvisos({ cardapio: dado.avisos?.cardapio !== false, queda: dado.avisos?.queda !== false, caixa: dado.avisos?.caixa !== false });
  }, [dado]);
  if (!dado) return <Carregando erro={erro} />;

  async function foto(arquivo?: File) {
    if (!arquivo) return;
    setEnviando(true);
    const r = await d.acoes.enviarFoto(arquivo);
    setEnviando(false);
    if (r.erro || !r.url) return setMsg({ ok: false, t: r.erro ?? "Não consegui enviar a imagem." });
    setLogo(r.url);
  }
  async function gravar(e: React.FormEvent) {
    e.preventDefault();
    if (!nome.trim()) return setMsg({ ok: false, t: "O nome da rede não pode ficar vazio." });
    const r = await salvar({ nome: nome.trim(), cor, logo_url: logo, avisos });
    setMsg(r ? { ok: false, t: r } : { ok: true, t: "Configurações da rede salvas." });
  }
  const AVISOS: [keyof typeof avisos, string, string][] = [
    ["cardapio", "Mudanças no cardápio", "Quando uma unidade muda preço, promoção ou tira um produto"],
    ["queda", "Queda nas vendas", "Quando uma unidade vende bem menos que no período anterior"],
    ["caixa", "Caixa esquecido aberto", "Quando o caixa de uma unidade está aberto há mais de um dia"],
  ];

  return (
    <div className="space-y-5">
      <Titulo titulo="Configurações da rede" sub="O que vale para a rede toda. Horários, pagamentos, entrega, WhatsApp e impressora ficam em cada unidade." />
      <form onSubmit={gravar} className="space-y-4">
        <Caixa titulo="Marca da rede" sub="Aparece no link da bio e no topo da central.">
          <div className="mt-3 grid gap-4 sm:grid-cols-[120px_1fr]">
            <label className={`block ${dono ? "cursor-pointer" : ""}`}>
              <span className="text-[14px] font-semibold">Logo</span>
              <span className="mt-1 grid aspect-square place-items-center overflow-hidden rounded-2xl border border-dashed border-linha bg-carvao text-areia hover:border-areia">
                {logo ? (
                  <img src={logo} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="flex flex-col items-center gap-1 p-2 text-center text-[12px]">
                    <ImagePlus className="h-5 w-5" /> {enviando ? "Enviando…" : "Escolher"}
                  </span>
                )}
              </span>
              {dono && <input type="file" accept="image/*" className="sr-only" onChange={(e) => foto(e.target.files?.[0])} />}
            </label>
            <div className="space-y-3">
              <label className="block text-[14px] font-semibold">
                Nome da rede
                <input disabled={!dono} value={nome} onChange={(e) => setNome(e.target.value)} className={campo} />
              </label>
              <label className="block text-[14px] font-semibold">
                Cor principal
                <span className="mt-1 flex items-center gap-2">
                  <input disabled={!dono} type="color" value={cor} onChange={(e) => setCor(e.target.value)} className="h-11 w-14 cursor-pointer rounded-lg border border-linha bg-carvao" />
                  <span className="tabular text-[14px] text-areia">{cor}</span>
                </span>
              </label>
            </div>
          </div>
        </Caixa>
        <Caixa titulo="Avisos na central" sub="Aparecem no topo da Visão da rede.">
          <ul className="mt-3 space-y-2">
            {AVISOS.map(([k, t, s]) => (
              <li key={k}>
                <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-grafite px-3 py-2.5 text-[14px]">
                  <input disabled={!dono} type="checkbox" checked={avisos[k]} onChange={(e) => setAvisos({ ...avisos, [k]: e.target.checked })} className="mt-1 accent-[#ff5b1f]" />
                  <span>
                    <b>{t}</b>
                    <span className="block text-[12px] text-areia">{s}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </Caixa>
        {dono ? <button className="w-full rounded-xl bg-brasa py-3 font-bold text-carvao hover:bg-mostarda">Salvar configurações</button> : <p className="text-[13px] text-areia">Só o dono muda as configurações da rede.</p>}
        <Msg m={msg} />
      </form>
      {d.papel === "dono" && d.modo === "real" && <Assinatura />}
    </div>
  );
}
