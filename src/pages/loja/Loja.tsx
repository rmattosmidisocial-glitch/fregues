import { useEffect, useMemo, useState } from "react";
import { ChatLoja } from "./ChatLoja";
import { useCrescer } from "../../data/crescer";
import { AvaliarPedido, AvaliarPeloLink } from "./Avaliar";
import { estiloDaMarca } from "../../lib/cor";
import { avisar, avisosLigados, avisosSuportados, pedirAvisos } from "../../lib/avisos";
import { eventoMeta, iniciarPixel } from "../../lib/meta";
import { ArrowLeft, Bell, Bike, Check, ChevronRight, Clock, Copy, CreditCard, Minus, Plus, ShoppingBag, Star, Store, Wallet, X } from "lucide-react";
import { brl, type Grupo, type Produto } from "../../data/mock";
import QRCode from "qrcode";
import { codigoPix, tipoChave } from "../../lib/pix";
import { useDados, type Entrega, type StatusPublico } from "../../data/dados";
import { Foto, FOTOS } from "../../components/Foto";
import type { Feature, Layer } from "../../components/GeoMap";

// O mapa (pesado) chega em segundo plano: o cardápio abre na hora e o mapa já está pronto quando o cliente vai informar o endereço.
type Geo = typeof import("../../components/GeoMap");
let geoPromessa: Promise<Geo> | null = null;
const carregarGeo = () => (geoPromessa ??= import("../../components/GeoMap"));
const PONTO_INICIAL: [number, number] = [-43.3125, -22.8296];
import { Brasinha } from "../../components/Logo";
import { buscarCep, localizar, type EnderecoCep } from "../../data/endereco";
import { doCanal, grupoTamanho, precoNoCanal, textoTamanhos } from "../../lib/canal";

type Item = { uid: number; p: Produto; qtd: number; escolhas: Record<string, string[]>; obs: string; unit: number };
type Etapa = "sacola" | "entrega" | "pagamento" | "pix" | "acompanhar";

// o link é o cardápio delivery: preço do delivery (quando a loja definiu) e, com tamanhos, o preço do tamanho escolhido
const precoBase = (p: Produto) => precoNoCanal(p, "delivery");

function calcUnit(p: Produto, esc: Record<string, string[]>) {
  let t = grupoTamanho(p) ? 0 : precoBase(p);
  for (const g of p.grupos ?? []) for (const n of esc[g.nome] ?? []) t += g.itens.find((i) => i.nome === n)?.preco ?? 0;
  return t;
}

function PrecoLista({ p }: { p: Produto }) {
  if (grupoTamanho(p)) return <>{textoTamanhos(p, brl)}</>;
  if (p.promo != null)
    return (
      <>
        <span className="text-brasa-escura">{brl(p.promo)}</span> <s className="text-[13px] font-normal text-[#8f7b6c]">{brl(p.precoDelivery ?? p.preco)}</s>
      </>
    );
  return <>{brl(precoBase(p))}</>;
}

function SheetProduto({ p, fechar, adicionar }: { p: Produto; fechar: () => void; adicionar: (i: Omit<Item, "uid">) => void }) {
  const [esc, setEsc] = useState<Record<string, string[]>>({});
  const [qtd, setQtd] = useState(1);
  const [obs, setObs] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const unit = calcUnit(p, esc);

  function toggle(g: Grupo, nome: string) {
    setErro(null);
    setEsc((e) => {
      const atual = e[g.nome] ?? [];
      if (g.max === 1) return { ...e, [g.nome]: [nome] };
      if (atual.includes(nome)) return { ...e, [g.nome]: atual.filter((x) => x !== nome) };
      if (atual.length >= g.max) return e;
      return { ...e, [g.nome]: [...atual, nome] };
    });
  }

  function confirmar() {
    const falta = (p.grupos ?? []).find((g) => (esc[g.nome]?.length ?? 0) < g.min);
    if (falta) {
      setErro(`Escolha uma opção em “${falta.nome}”.`);
      return;
    }
    adicionar({ p, qtd, escolhas: esc, obs, unit });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center" onClick={fechar}>
      <div role="dialog" aria-label={p.nome} className="scroll-thin max-h-[92vh] w-full max-w-[480px] overflow-y-auto rounded-t-3xl bg-[#fffaf2] text-carvao sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="relative">
          <Foto nome={p.nome} arte={p.arte} url={p.foto} eager className="h-64 w-full sm:rounded-t-3xl" />
          <button onClick={fechar} aria-label="Fechar" className="absolute right-4 top-4 rounded-full bg-[#fffaf2] p-2 shadow">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-5">
          <h2 className="font-display text-[26px] font-extrabold leading-tight">{p.nome}</h2>
          <p className="mt-1 text-[15px] leading-relaxed text-[#5a4c41]">{p.desc}</p>
          <p className="tabular mt-2 text-[18px] font-semibold text-brasa-escura">
            <PrecoLista p={p} />
          </p>
          {(p.grupos ?? []).map((g) => (
            <fieldset key={g.nome} className="mt-5">
              <legend className="flex w-full items-center justify-between rounded-xl bg-[#f3e8d8] px-3 py-2">
                <span className="font-semibold">{g.nome}</span>
                <span className="text-[12px] text-[#5a4c41]">{g.tamanho ? "Escolha o tamanho" : g.min > 0 ? "Obrigatório" : `Até ${g.max}`}</span>
              </legend>
              <div className="divide-y divide-[#eadccb]">
                {g.itens.map((i) => {
                  const on = esc[g.nome]?.includes(i.nome) ?? false;
                  return (
                    <label key={i.nome} className="flex cursor-pointer items-center justify-between gap-3 px-1 py-3">
                      <span>
                        <span className="block text-[15px]">{i.nome}</span>
                        {g.tamanho ? <span className="tabular text-[13px] font-semibold text-[#5a4c41]">{brl(i.preco)}</span> : i.preco > 0 && <span className="tabular text-[13px] text-[#5a4c41]">+ {brl(i.preco)}</span>}
                      </span>
                      <input type={g.max === 1 ? "radio" : "checkbox"} name={g.nome} checked={on} onChange={() => toggle(g, i.nome)} className="h-5 w-5 accent-[#c2410c]" />
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ))}
          <label className="mt-5 block text-[14px] font-semibold">
            Alguma observação?
            <textarea value={obs} onChange={(e) => setObs(e.target.value)} rows={2} placeholder="Ex.: sem cebola" className="mt-1 w-full rounded-xl border border-[#eadccb] bg-white p-3 text-[15px] font-normal" />
          </label>
        </div>
        <div className="sticky bottom-0 border-t border-[#eadccb] bg-[#fffaf2] p-4">
          {erro && (
            <p role="alert" className="mb-3 text-[14px] font-semibold text-[#b42318]">
              {erro}
            </p>
          )}
          <div className="flex items-center gap-3">
            <div className="flex items-center rounded-full border border-[#eadccb]">
              <button aria-label="Diminuir" onClick={() => setQtd(Math.max(1, qtd - 1))} className="p-3">
                <Minus className="h-4 w-4" />
              </button>
              <span className="tabular w-6 text-center font-semibold">{qtd}</span>
              <button aria-label="Aumentar" onClick={() => setQtd(qtd + 1)} className="p-3">
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <button onClick={confirmar} className="flex flex-1 items-center justify-between rounded-full bg-carvao px-5 py-3.5 font-semibold text-papel hover:bg-brasa-escura">
              <span>Adicionar</span>
              <span className="tabular">
                {(() => {
                  const gt = grupoTamanho(p);
                  return gt && !esc[gt.nome]?.length ? "Escolha o tamanho" : brl(unit * qtd);
                })()}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** QR do Pix de verdade (código copia e cola da loja). */
function QrPix({ codigo }: { codigo: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    QRCode.toDataURL(codigo, { margin: 1, width: 384, errorCorrectionLevel: "M" })
      .then(setSrc)
      .catch(() => setSrc(""));
  }, [codigo]);
  return src ? <img src={src} alt="QR Code do Pix" className="h-52 w-52" /> : <div className="h-52 w-52" />;
}

function QrFake() {
  const cells = useMemo(() => {
    let s = 7;
    const r = () => ((s = (s * 9301 + 49297) % 233280), s / 233280);
    return Array.from({ length: 25 * 25 }, () => r() > 0.52);
  }, []);
  const finder = (x: number, y: number) => (
    <g key={`${x}${y}`}>
      <rect x={x} y={y} width="7" height="7" fill="#17110e" />
      <rect x={x + 1} y={y + 1} width="5" height="5" fill="#fff" />
      <rect x={x + 2} y={y + 2} width="3" height="3" fill="#17110e" />
    </g>
  );
  return (
    <svg viewBox="0 0 25 25" className="h-48 w-48" role="img" aria-label="QR Code do Pix de exemplo" shapeRendering="crispEdges">
      <rect width="25" height="25" fill="#fff" />
      {cells.map((on, i) => {
        const x = i % 25,
          y = Math.floor(i / 25);
        if ((x < 8 && y < 8) || (x > 16 && y < 8) || (x < 8 && y > 16)) return null;
        return on ? <rect key={i} x={x} y={y} width="1" height="1" fill="#17110e" /> : null;
      })}
      {finder(0, 0)}
      {finder(18, 0)}
      {finder(0, 18)}
    </svg>
  );
}

const PASSO: Record<string, number> = { novo: 1, preparo: 2, pronto: 2, rota: 3, entregue: 4 };
// pedido guardado no celular do cliente: ao voltar à loja, ele retoma o acompanhamento
type PedidoSalvo = { id: string; numero: number; total: number; desconto: number; taxa: number; tempo_min: number; tempo_max: number; modo: "entrega" | "retirada"; quando: number; entregue?: boolean };
const chavePedido = () => `fregues-pedido:${new URLSearchParams(location.search).get("r") || location.pathname.split("/")[1] || "loja"}`;
const lerPedidoSalvo = (): PedidoSalvo | null => {
  try {
    const p = JSON.parse(localStorage.getItem(chavePedido()) || "null") as PedidoSalvo | null;
    return p && Date.now() - p.quando < 24 * 3600e3 ? p : null;
  } catch {
    return null;
  }
};
const salvarPedido = (p: PedidoSalvo | null) => {
  try {
    if (p) localStorage.setItem(chavePedido(), JSON.stringify(p));
    else localStorage.removeItem(chavePedido());
  } catch {
    /* sem armazenamento */
  }
};

export function Loja() {
  const d = useDados();
  const { loja: LOJA, zonas: ZONAS } = d;
  // o link mostra o cardápio delivery: só o que é do delivery (ou dos dois) e serve hoje
  const CARDAPIO = useMemo(() => doCanal(d.cardapio, d.catCanal, "delivery"), [d.cardapio, d.catCanal]);
  const turno = d.loja.cardapios_duplos ? (d.loja.cardapio_nomes ?? ["Dia", "Noite"])[(d.loja.cardapio_ativo === 2 ? 2 : 1) - 1] : "";
  // Categoria sem produto não aparece para o cliente.
  const CATEGORIAS = d.categorias.filter((c) => CARDAPIO.some((p) => p.cat === c));
  const [cat, setCat] = useState("");
  const [aberto, setAberto] = useState<Produto | null>(null);
  const [itens, setItens] = useState<Item[]>([]);
  const [etapa, setEtapa] = useState<Etapa | null>(null);
  const [modo, setModo] = useState<"entrega" | "retirada">("entrega");
  const temEntrega = d.loja.entrega_ativa !== false;
  const temRetirada = d.loja.retirada_ativa !== false;
  useEffect(() => {
    if (modo === "entrega" && !temEntrega && temRetirada) setModo("retirada");
    if (modo === "retirada" && !temRetirada && temEntrega) setModo("entrega");
  }, [modo, temEntrega, temRetirada]);
  const [troco, setTroco] = useState("");
  const [geo, setGeo] = useState<Geo | null>(null);
  useEffect(() => {
    let vivo = true;
    const t = setTimeout(() => carregarGeo().then((g) => vivo && setGeo(g)), 400);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, []);
  const [ponto, setPonto] = useState<[number, number]>(() => (LOJA.coord as [number, number] | undefined) ?? PONTO_INICIAL);
  // a loja terminou de carregar: o pino começa no endereço dela
  const lojaLon = LOJA.coord?.[0];
  const lojaLat = LOJA.coord?.[1];
  useEffect(() => {
    if (lojaLon != null && lojaLat != null) setPonto([lojaLon, lojaLat]);
  }, [lojaLon, lojaLat]);
  const [entrega, setEntrega] = useState<Entrega | null>(null);
  const [rua, setRua] = useState("");
  const [cep, setCep] = useState("");
  const [endCep, setEndCep] = useState<EnderecoCep | null>(null);
  const [busca, setBusca] = useState<"" | "cep" | "mapa" | "sem-cep" | "numero" | "rua" | "bairro" | "nao-achou">("");
  const [num, setNum] = useState("");
  const [ref, setRef] = useState("");
  const [erroEnd, setErroEnd] = useState("");
  const [nome, setNome] = useState("");
  const [tel, setTel] = useState("");
  const [aniv, setAniv] = useState({ dia: "", mes: "" });
  const [aceita, setAceita] = useState(false); // LGPD: o cliente escolhe, não vem marcado
  const [saldo, setSaldo] = useState(0);
  // Pix só aparece quando a loja cadastrou a chave dela (na demonstração, sempre)
  const pixPronto = d.modo === "demo" || !!(LOJA.pix_chave && tipoChave(LOJA.pix_chave)) || !!(LOJA.pagamento_online && LOJA.pagamento_online_ok);
  // Pix na entrega: opcional, só enquanto a loja não cadastra a chave Pix (nem liga o Mercado Pago)
  const pixEntregaOk = !pixPronto && LOJA.pix_na_entrega === true;
  const [pag, setPag] = useState<"pix" | "pix_entrega" | "maquininha" | "dinheiro">(pixPronto ? "pix" : "maquininha");
  // forma escolhida deixou de existir (a loja mudou as configurações): pega a primeira que vale
  useEffect(() => {
    const ok = { pix: pixPronto && LOJA.aceita_pix !== false, pix_entrega: pixEntregaOk, maquininha: LOJA.aceita_cartao !== false, dinheiro: LOJA.aceita_dinheiro !== false };
    if (!ok[pag]) setPag((["pix", "pix_entrega", "maquininha", "dinheiro"] as const).find((x) => ok[x]) ?? pag);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pixPronto, pixEntregaOk, LOJA.aceita_pix, LOJA.aceita_cartao, LOJA.aceita_dinheiro]);
  const [cashback, setCashback] = useState(true);
  const [cupomTxt, setCupomTxt] = useState("");
  const [cupom, setCupom] = useState<{ codigo: string; tipo: string; desconto: number } | null>(null);
  const [erroCupom, setErroCupom] = useState("");
  const [conferindo, setConferindo] = useState(false);
  const subAtual = itens.reduce((t, i) => t + i.unit * i.qtd, 0);
  useEffect(() => setCupom(null), [subAtual]); // mudou a sacola: confere o cupom de novo
  const [pago, setPago] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [passo, setPasso] = useState(1);
  const [enviando, setEnviando] = useState(false);
  const [erroPedido, setErroPedido] = useState("");
  const [pedido, setPedido] = useState<{ id: string; numero: number; total: number; desconto: number; taxa: number; tempo_min: number; tempo_max: number } | null>(null);
  const [salvo, setSalvo] = useState<PedidoSalvo | null>(() => (d.modo === "real" ? lerPedidoSalvo() : null));
  const [avisosOk, setAvisosOk] = useState(avisosLigados());
  // link de avaliação mandado pela loja no WhatsApp: ?avaliar=<código do pedido>
  const [avaliarLink, setAvaliarLink] = useState(() => {
    const v = new URLSearchParams(location.search).get("avaliar") ?? "";
    return /^[0-9a-f-]{36}$/i.test(v) || v.startsWith("demo") ? v : "";
  });
  function fecharAvaliarLink() {
    setAvaliarLink("");
    const u = new URL(location.href);
    u.searchParams.delete("avaliar");
    history.replaceState(null, "", u);
  }
  function retomar() {
    if (!salvo) return;
    setModo(salvo.modo);
    setPedido(salvo);
    setPasso(salvo.entregue ? 4 : 1);
    setEtapa("acompanhar");
  }

  const categoriaAtual = cat || CATEGORIAS[0];
  const bairroF = useMemo(() => (geo ? geo.bairroNoPonto(ponto) : null), [geo, ponto]);
  const bairro = bairroF?.properties.id ?? null;
  const mapaBase = useMemo(() => {
    if (!geo) return [] as Feature[];
    const ids = ZONAS.flatMap((z) => z.bairros);
    const alvo = geo.BAIRROS.filter((b) => ids.includes(b.properties.id));
    return geo.vizinhos(alvo.length ? alvo : geo.BAIRROS_RIO, 0.35);
  }, [geo, ZONAS]);

  useEffect(() => {
    let vivo = true;
    d.acoes.resolverEntrega(ponto, bairro).then((r) => vivo && setEntrega(r));
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ponto, bairro, ZONAS]);

  // CEP: preenche a rua e o bairro sozinho
  useEffect(() => {
    const d = cep.replace(/\D/g, "");
    if (d.length !== 8) {
      setEndCep(null);
      return;
    }
    let vivo = true;
    setBusca("cep");
    buscarCep(d).then((e) => {
      if (!vivo) return;
      setEndCep(e);
      if (!e) return setBusca("sem-cep");
      if (e.rua) setRua(e.rua);
      setBusca("");
    });
    return () => {
      vivo = false;
    };
  }, [cep]);

  // CEP + número: acha o ponto no mapa e confere a área de entrega
  useEffect(() => {
    if (!endCep) return;
    let vivo = true;
    const t = setTimeout(() => {
      setBusca("mapa");
      localizar(endCep, num).then((a) => {
        if (!vivo) return;
        if (!a) return setBusca("nao-achou");
        setPonto(a.coord);
        setBusca(a.precisao);
      });
    }, 700);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [endCep, num]);

  const telDigitos = tel.replace(/\D/g, "");
  useEffect(() => {
    if (telDigitos.length < 10) {
      setSaldo(0);
      return;
    }
    let vivo = true;
    d.acoes.saldoCashback(telDigitos).then((v) => vivo && setSaldo(v));
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [telDigitos]);

  const atende = !!entrega?.atende;
  const sub = itens.reduce((s, i) => s + i.unit * i.qtd, 0);
  const qtdTotal = itens.reduce((s, i) => s + i.qtd, 0);
  const taxaZona = modo === "retirada" || !atende ? 0 : entrega?.gratis_acima && sub >= entrega.gratis_acima ? 0 : (entrega?.taxa ?? 0);
  const taxa = cupom?.tipo === "entrega" ? 0 : taxaZona;
  // cashback só se a loja ligou; cupom e cashback não somam
  const cashbackLoja = d.modo === "demo" || !!LOJA.cashback_ativo;
  const podeCashback = cashbackLoja && !cupom && saldo > 0 && sub >= (LOJA.cashback_minimo_uso ?? 0);
  const desconto = cupom ? Math.min(cupom.desconto, sub) : podeCashback && cashback ? Math.min(saldo, sub) : 0;
  const embalagem = itens.length ? (LOJA.taxa_embalagem ?? 0) : 0;
  const total = sub + taxa + embalagem - desconto;
  const abaixoMinimo = modo === "entrega" && atende && sub < (entrega?.pedido_minimo ?? 0);
  const minimoLoja = LOJA.pedido_minimo_geral ?? 0;
  const extra = LOJA.extra_min ?? 0;
  const tempo = modo === "entrega" && atende ? `${(entrega?.tempo_min ?? 0) + extra}–${(entrega?.tempo_max ?? 0) + extra} min` : `cerca de ${20 + extra} min`;

  const ofertaUpsell = CARDAPIO.find((p) => p.nome === "Batata cheddar e bacon" && !p.esgotado && !(p.grupos ?? []).some((g) => g.min > 0));
  const oDeSempreProd = CARDAPIO.find((p) => p.nome === "X-Bacon Duplo");

  // Pixel da Meta (só se a loja colou o ID do Pixel em Configurações)
  const pixelId = d.modo === "real" ? LOJA.meta_pixel_id : null;
  useEffect(() => iniciarPixel(pixelId), [pixelId]);
  useEffect(() => {
    if (aberto) eventoMeta("ViewContent", { content_ids: [aberto.id], content_name: aberto.nome, content_type: "product", value: precoBase(aberto) });
  }, [aberto]);
  const [checkoutContado, setCheckoutContado] = useState(false);
  useEffect(() => {
    if (checkoutContado || (etapa !== "entrega" && etapa !== "pagamento") || !itens.length) return;
    setCheckoutContado(true);
    eventoMeta("InitiateCheckout", { value: subAtual, num_items: itens.reduce((n, i) => n + i.qtd, 0), content_ids: itens.map((i) => i.p.id), content_type: "product" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etapa]);
  // compra confirmada (pago ou aceito pela loja): conta uma vez, com o mesmo ID que o servidor manda à Meta
  useEffect(() => {
    if (!pedido || !(pago || passo >= 2)) return;
    const chave = "fregues-meta-compra-" + pedido.id;
    try {
      if (localStorage.getItem(chave)) return;
      localStorage.setItem(chave, "1");
    } catch {
      /* sem armazenamento: segue */
    }
    eventoMeta("Purchase", { value: pedido.total, num_items: itens.reduce((n, i) => n + i.qtd, 0), content_ids: itens.map((i) => i.p.id), content_type: "product" }, pedido.id);
    if (pixelId) d.acoes.servidorLoja("meta", { op: "compra", order_id: pedido.id }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedido, pago, passo]);

  // cancelamento: o que a loja respondeu e o que acontece com o Pix
  const [canc, setCanc] = useState<StatusPublico | null>(null);
  const [cancelando, setCancelando] = useState<"" | "confirmar" | "enviando">("");
  const [erroCanc, setErroCanc] = useState("");
  useEffect(() => {
    setCanc(null);
    setCancelando("");
    setErroCanc("");
  }, [pedido?.id]);
  const cancelado = (canc?.status as string) === "cancelado";
  async function cancelarPedido(motivo = "") {
    if (!pedido) return;
    setCancelando("enviando");
    setErroCanc("");
    const r = await d.acoes.clienteCancelar(pedido.id, motivo);
    setCancelando("");
    if (r.erro) return setErroCanc(r.erro);
    if (d.modo === "demo") return setCanc({ status: "cancelado" as StatusPublico["status"], pago, canceladoPor: "cliente", estorno: pago ? "feito" : null, estornoValor: pedido.total });
    const s = await d.acoes.statusPedido(pedido.id);
    if (s) setCanc(s);
  }

  // acompanha o pagamento e o status do pedido no banco
  useEffect(() => {
    if (!pedido || d.modo === "demo") return;
    const t = setInterval(async () => {
      const s = await d.acoes.statusPedido(pedido.id);
      if (!s) return;
      setCanc((antes) => {
        if ((s.status as string) === "cancelado" && (antes?.status as string) !== "cancelado") avisar(`${LOJA.nome} · pedido nº ${pedido.numero}`, s.canceladoPor === "loja" ? "A loja cancelou o seu pedido." : "Seu pedido foi cancelado.", location.href);
        return s;
      });
      setPago(s.pago);
      const novo = s.status === "pronto" && modo === "retirada" ? 3 : (PASSO[s.status] ?? 1);
      setPasso((antes) => {
        // aviso no celular quando a etapa muda (se o cliente permitiu)
        if (novo > antes && novo < 4) {
          const txt = novo === 2 ? "Seu pedido está sendo preparado." : modo === "retirada" ? "Seu pedido está pronto para retirar!" : "Seu pedido saiu para entrega!";
          avisar(`${LOJA.nome} · pedido nº ${pedido.numero}`, txt, location.href);
        }
        return novo;
      });
      // entregue: fica guardado até o cliente avaliar (some sozinho em 24 h)
      // cancelado ou entregue: fica guardado para o cliente ver (some sozinho em 24 h)
      if ((s.status as string) === "cancelado" || s.status === "entregue") {
        const g = lerPedidoSalvo();
        if (g && g.id === pedido.id && !g.entregue) salvarPedido({ ...g, entregue: true });
      }
    }, 3000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedido]);

  function adicionar(i: Omit<Item, "uid">) {
    eventoMeta("AddToCart", { content_ids: [i.p.id], content_name: i.p.nome, content_type: "product", value: i.unit * i.qtd, contents: [{ id: i.p.id, quantity: i.qtd, item_price: i.unit }] });
    setItens((l) => [...l, { ...i, uid: Date.now() + Math.random() }]);
    setAberto(null);
  }
  function oDeSempre() {
    const p = oDeSempreProd;
    if (!p) return;
    const esc = { "Ponto da carne": ["Ao ponto"], "Turbine seu burger": ["Bacon crocante"] };
    setItens([{ uid: 1, p, qtd: 1, escolhas: esc, obs: "", unit: calcUnit(p, esc) }]);
    setEtapa("sacola");
  }

  const mapaLayers: Layer[] = useMemo(
    () => [
      {
        id: "b",
        features: mapaBase,
        fill: (f) => {
          const z = ZONAS.find((x) => x.bairros.includes(f.properties.id));
          return f.properties.id === bairro ? "#ffc03a" : z ? "#ffe2cc" : "#efe4d4";
        },
        stroke: () => "#fffaf2",
        strokeWidth: 1.2,
      },
    ],
    [bairro, ZONAS, mapaBase],
  );
  const fitEntrega = useMemo(() => {
    if (!geo) return [] as Feature[];
    const ids = ZONAS.slice(0, 2).flatMap((z) => z.bairros);
    const f = geo.BAIRROS.filter((b) => ids.includes(b.properties.id));
    return f.length ? f : geo.BAIRROS_RIO;
  }, [geo, ZONAS]);

  function avancarEntrega() {
    if (!atende) {
      setErroEnd("Ainda não entregamos nesse ponto. Escolha retirar no balcão ou ajuste o pino.");
      return;
    }
    if (!rua.trim() || !num.trim()) {
      setErroEnd("Informe a rua e o número.");
      return;
    }
    if (abaixoMinimo) {
      setErroEnd(`O pedido mínimo para ${entrega?.bairro} é ${brl(entrega?.pedido_minimo ?? 0)}.`);
      return;
    }
    setErroEnd("");
    setEtapa("pagamento");
  }

  function idsDas(i: Item) {
    const ids: string[] = [];
    for (const g of i.p.grupos ?? []) for (const n of i.escolhas[g.nome] ?? []) ids.push(g.itens.find((o) => o.nome === n)?.id ?? n);
    return ids;
  }

  async function finalizar() {
    if (nome.trim().length < 2) return setErroPedido("Informe seu nome.");
    if (telDigitos.length < 10) return setErroPedido("Informe seu WhatsApp com DDD.");
    setErroPedido("");
    setEnviando(true);
    const r = await d.acoes.fazerPedido({
      modo,
      cliente: { nome: nome.trim(), telefone: telDigitos, aceita_marketing: aceita },
      itens: itens.map((i) => ({ product_id: i.p.id, qtd: i.qtd, escolhas: idsDas(i), obs: i.obs })),
      ponto: modo === "entrega" ? { lon: ponto[0], lat: ponto[1] } : undefined,
      endereco: modo === "entrega" ? { rua: endCep ? [rua, endCep.bairro, endCep.cidade].filter(Boolean).join(", ") : rua, numero: num, complemento: ref, ...(endCep ? { cep: endCep.cep } : {}) } : undefined,
      pagamento: pag === "pix_entrega" ? "pix" : pag,
      ...(pag === "pix_entrega" ? { pix_na_entrega: true } : {}),
      usar_cashback: !cupom && podeCashback && cashback,
      ...(cupom ? { cupom: cupom.codigo } : {}),
      ...(pag === "dinheiro" && Number(troco.replace(",", ".")) > 0 ? { troco_para: Number(troco.replace(",", ".")) } : {}),
    });
    setEnviando(false);
    if (r.erro) return setErroPedido(r.erro);
    const criado = { ...r, total: d.modo === "demo" ? total : Number(r.total), desconto: Number(r.desconto), taxa: Number(r.taxa) };
    if (aniv.dia && aniv.mes) d.acoes.salvarAniversario(r.id, Number(aniv.dia), Number(aniv.mes)).catch(() => {});
    setPedido(criado);
    if (d.modo === "real") salvarPedido({ ...criado, modo, quando: Date.now() });
    setPago(false);
    setPasso(1);
    if (pag === "pix") {
      setEtapa("pix");
      if (d.modo === "demo") setTimeout(() => setPago(true), 3200);
    } else {
      setEtapa("acompanhar");
      if (d.modo === "demo") setTimeout(() => setPasso(2), 2500);
    }
  }

  // Pagamento online (Mercado Pago do restaurante): Pix com confirmação automática
  const [pixOnline, setPixOnline] = useState<{ copia_cola?: string; qr?: string; erro?: string } | null>(null);
  const usaOnline = d.modo === "real" && !!LOJA.pagamento_online;
  useEffect(() => {
    if (etapa !== "pix" || !pedido || !usaOnline || pixOnline) return;
    d.acoes.servidorLoja<{ copia_cola?: string; qr?: string; online?: boolean; pago?: boolean }>("pix", { order_id: pedido.id }).then((r) => {
      if (r.pago) setPago(true);
      setPixOnline(r.erro || r.online === false || !r.copia_cola ? { erro: r.erro || "indisponível" } : r);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etapa, pedido, usaOnline]);
  // confere o pagamento de tempos em tempos (reserva, caso o aviso do Mercado Pago atrase)
  useEffect(() => {
    if (etapa !== "pix" || !pedido || !pixOnline?.copia_cola || pago) return;
    const t = setInterval(() => {
      d.acoes.servidorLoja<{ pago?: boolean }>("conferir", { order_id: pedido.id }).then((r) => r.pago && setPago(true));
    }, 8000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etapa, pedido, pixOnline, pago]);

  const totalFinal = pedido?.total ?? total;
  const codigoEstatico = d.modo === "real" && LOJA.pix_chave && tipoChave(LOJA.pix_chave) && pedido ? codigoPix({ chave: LOJA.pix_chave, nome: LOJA.pix_nome || LOJA.nome, cidade: LOJA.pix_cidade || LOJA.cidade || "Rio de Janeiro", valor: totalFinal, txid: `PED${pedido.numero}` }) : "";
  const codigoDoPix = pixOnline?.copia_cola || (usaOnline && !pixOnline ? "" : codigoEstatico);
  const aguardandoPix = usaOnline && !pixOnline;

  if (d.modo === "real" && d.erro === "FORA_DO_AR")
    return (
      <div className="loja-vidro grid min-h-screen place-items-center bg-[#f6ecdf] p-6 text-center text-carvao">
        <div className="max-w-[360px]">
          <Store className="mx-auto h-10 w-10 text-[#c2410c]" />
          <h1 className="mt-3 font-display text-[26px] font-extrabold">Loja fora do ar</h1>
          <p className="mt-2 text-[#5a4c41]">Esta loja não está recebendo pedidos pelo site agora, ou o endereço está errado. Confira o link com o restaurante.</p>
          {d.sessao && (
            <a href="#painel" className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-carvao px-5 py-3 font-semibold text-papel">
              <ArrowLeft className="h-4 w-4" /> Voltar ao painel
            </a>
          )}
        </div>
      </div>
    );
  if (d.modo === "real" && d.carregando) return <div className="loja-vidro grid min-h-screen place-items-center bg-[#f6ecdf] text-[#5a4c41]">Abrindo o cardápio…</div>;

  return (
    <div className="loja-vidro min-h-screen bg-[#f6ecdf] text-carvao" style={estiloDaMarca(LOJA.cor_marca)}>
      <div className="loja-coluna mx-auto min-h-screen max-w-[480px] bg-[#fffaf2] pb-28 shadow-[0_0_80px_rgba(0,0,0,.08)]">
        <div className="flex items-center justify-between bg-carvao px-4 py-2 text-[12px] text-areia">
          {d.modo === "demo" || (d.sessao && d.papel && !d.semAcesso) ? (
            <a href="#painel" className="flex items-center gap-1.5 rounded-full bg-brasa px-3 py-1 font-semibold text-carvao hover:bg-mostarda">
              <ArrowLeft className="h-3.5 w-3.5" /> Voltar ao painel
            </a>
          ) : (
            <span>{d.loja.nome}</span>
          )}
          <span className="flex items-center gap-1.5">
            Loja feita com <Brasinha className="h-4 w-4" /> freguês
          </span>
        </div>

        <header className="relative overflow-hidden bg-carvao px-5 pb-6 pt-28 text-papel">
          <img src={LOJA.capa_url || FOTOS.grelha} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-carvao via-carvao/70 to-carvao/10" />
          <div className="relative">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brasa px-2.5 py-1 text-[12px] font-bold text-carvao">{LOJA.aberto ? "Aberto agora" : "Fechado"}</span>
            <div className="mt-2 flex items-center gap-3">
              {LOJA.logo_url && <img src={LOJA.logo_url} alt="" className="h-14 w-14 shrink-0 rounded-2xl border-2 border-papel/80 bg-papel object-cover" />}
              <h1 className="font-display text-[42px] font-extrabold leading-none tracking-[-0.015em]" style={{ fontVariationSettings: '"wdth" 80' }}>
                {LOJA.nome}
              </h1>
            </div>
            {LOJA.descricao && <p className="mt-2 max-w-[380px] text-[14px] text-papel/85">{LOJA.descricao}</p>}
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px]">
              {LOJA.avaliacoes > 0 && (
                <span className="flex items-center gap-1">
                  <Star className="h-4 w-4 fill-mostarda text-mostarda" /> {LOJA.nota} ({LOJA.avaliacoes.toLocaleString("pt-BR")})
                </span>
              )}
              {LOJA.whatsapp && (
                <a href={`https://wa.me/55${LOJA.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="underline-offset-2 hover:underline">
                  WhatsApp
                </a>
              )}
              {LOJA.instagram && (
                <a href={`https://instagram.com/${LOJA.instagram.replace(/^@/, "")}`} target="_blank" rel="noreferrer" className="underline-offset-2 hover:underline">
                  @{LOJA.instagram.replace(/^@/, "")}
                </a>
              )}
              <span className="flex items-center gap-1">
                <Clock className="h-4 w-4" /> {LOJA.aberto ? LOJA.horario || "Aberto agora" : LOJA.horario || "Fechado agora"}
              </span>
            </p>
            <div className="mt-4 inline-flex rounded-full bg-papel/15 p-1 text-[14px] font-semibold backdrop-blur" role="tablist" aria-label="Como receber">
              {(
                [
                  ["entrega", "Entrega", <Bike key="b" className="h-4 w-4" />],
                  ["retirada", "Retirar", <Store key="s" className="h-4 w-4" />],
                ] as const
              )
                .filter(([v]) => (v === "entrega" ? temEntrega : temRetirada))
                .map(([v, r, i]) => (
                  <button key={v} role="tab" aria-selected={modo === v} onClick={() => setModo(v)} className={`flex items-center gap-1.5 rounded-full px-4 py-1.5 ${modo === v ? "bg-papel text-carvao" : "text-papel"}`}>
                    {i} {r}
                  </button>
                ))}
            </div>
          </div>
        </header>

        {!LOJA.aberto && <p className="mx-4 mt-4 rounded-2xl bg-[#fde7e4] p-4 text-[15px] font-semibold text-[#9b2c1f]">A loja está fechada agora{LOJA.horario ? ` (${LOJA.horario.toLowerCase()})` : ""}. Você pode olhar o cardápio, mas os pedidos voltam quando abrirmos.</p>}

        {d.modo === "demo" && oDeSempreProd && (
          <div className="mx-4 mt-4 flex items-center gap-3 rounded-2xl bg-carvao p-4 text-papel">
            <Foto nome="X-Bacon Duplo" className="h-14 w-14 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] text-areia">Bem-vindo de volta, Carlos</p>
              <p className="truncate font-semibold">O de sempre: X-Bacon Duplo + bacon</p>
            </div>
            <button onClick={oDeSempre} className="rounded-full bg-brasa px-3 py-2 text-[13px] font-semibold text-carvao">
              Pedir
            </button>
          </div>
        )}

        <p className="mx-4 mt-5 font-display text-[22px] font-extrabold">Cardápio delivery{turno ? <span className="text-[#8f7b6c]"> · {turno}</span> : null}</p>
        <nav className="sticky top-0 z-20 mt-2 flex gap-2 overflow-x-auto bg-[#fffaf2]/95 px-4 py-3 backdrop-blur" aria-label="Categorias">
          {CATEGORIAS.map((c) => (
            <a
              key={c}
              href="#loja"
              onClick={(e) => {
                e.preventDefault();
                setCat(c);
                document.getElementById(`cat-${c}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className={`shrink-0 rounded-full px-4 py-2 text-[14px] font-semibold ${categoriaAtual === c ? "bg-carvao text-papel" : "bg-[#f3e8d8] text-[#5a4c41]"}`}
            >
              {c}
            </a>
          ))}
        </nav>

        <main className="px-4">
          {salvo && !pedido && (
            <button onClick={retomar} className="mt-4 flex w-full items-center justify-between gap-3 rounded-2xl bg-carvao px-4 py-3 text-left text-papel">
              <span>
                <b className="block">{salvo.entregue ? `Avaliar seu pedido nº ${salvo.numero}` : `Acompanhar seu pedido nº ${salvo.numero}`}</b>
                <span className="text-[13px] text-areia">{salvo.entregue ? "Leva 10 segundos e ajuda muito a loja" : "Toque para ver em que etapa está ou falar com a loja"}</span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0" />
            </button>
          )}
          {d.erro && <p className="mt-4 rounded-2xl bg-[#fde7e4] p-4 text-[#9b2c1f]">{d.erro}</p>}
          {CATEGORIAS.map((c) => (
            <section key={c} id={`cat-${c}`} className="scroll-mt-16 pt-4">
              <h2 className="font-display text-[24px] font-extrabold">{c}</h2>
              <ul className="mt-2 divide-y divide-[#eadccb]">
                {CARDAPIO.filter((p) => p.cat === c).map((p) => (
                  <li key={p.id}>
                    <button disabled={p.esgotado || !LOJA.aberto} onClick={() => setAberto(p)} className="flex w-full items-center gap-4 py-4 text-left disabled:opacity-50">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">
                          {p.nome}
                          {p.maisPedido && <span className="ml-2 rounded-full bg-mostarda/40 px-2 py-0.5 text-[11px] font-bold text-[#7a4a00]">Mais pedido</span>}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-[14px] text-[#5a4c41]">{p.desc}</p>
                        <p className="tabular mt-1.5 text-[15px] font-semibold">{p.esgotado ? <span className="text-[#5a4c41]">Esgotado hoje</span> : <PrecoLista p={p} />}</p>
                      </div>
                      <Foto nome={p.nome} arte={p.arte} url={p.foto} className="h-24 w-24 shrink-0 rounded-2xl shadow-[0_6px_16px_rgba(23,17,14,.12)]" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <p className="py-8 text-center text-[13px] text-[#8f7b6c]">{d.modo === "demo" ? "Loja de demonstração. Nenhum pedido é enviado." : "Loja de demonstração: os pedidos aparecem no painel em tempo real."}</p>
        </main>
      </div>

      {qtdTotal > 0 && !etapa && (
        <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[480px] p-4">
          <button onClick={() => setEtapa("sacola")} className="flex w-full items-center justify-between rounded-full bg-carvao px-5 py-4 font-semibold text-papel shadow-2xl">
            <span className="flex items-center gap-2">
              <ShoppingBag className="h-5 w-5" /> Ver sacola ({qtdTotal})
            </span>
            <span className="tabular">{brl(sub)}</span>
          </button>
        </div>
      )}

      {!etapa && !aberto && <ChatLoja subir={qtdTotal > 0} />}
      {avaliarLink && <AvaliarPeloLink id={avaliarLink} fechar={fecharAvaliarLink} />}
      {(etapa === "acompanhar" || etapa === "pix") && pedido && (
        <ChatLoja
          key={pedido.id}
          subir
          pedido={{ id: pedido.id, numero: pedido.numero }}
          cancelar={!cancelado && passo <= 2 && !canc?.cancelamentoPedido && !canc?.cancelamentoRecusado ? { rotulo: passo === 1 ? "Cancelar pedido" : "Pedir cancelamento à loja", acao: () => (setEtapa("acompanhar"), setCancelando("confirmar")) } : undefined}
        />
      )}
      {aberto && <SheetProduto p={aberto} fechar={() => setAberto(null)} adicionar={adicionar} />}

      {etapa && (
        <div className="fixed inset-0 z-40 bg-[#f6ecdf]">
          <div className="mx-auto flex h-full max-w-[480px] flex-col bg-[#fffaf2]">
            <div className="flex items-center gap-3 border-b border-[#eadccb] px-4 py-4">
              {etapa !== "acompanhar" && etapa !== "pix" && (
                <button aria-label="Voltar" onClick={() => setEtapa(etapa === "sacola" ? null : etapa === "entrega" ? "sacola" : modo === "entrega" ? "entrega" : "sacola")} className="rounded-full p-2 hover:bg-[#f3e8d8]">
                  <ArrowLeft className="h-5 w-5" />
                </button>
              )}
              <h2 className="font-display text-[22px] font-extrabold">{{ sacola: "Sua sacola", entrega: "Onde vamos entregar?", pagamento: "Seus dados e pagamento", pix: "Pague com Pix", acompanhar: "Acompanhe seu pedido" }[etapa]}</h2>
            </div>

            <div className="scroll-thin flex-1 overflow-y-auto p-4">
              {etapa === "sacola" && (
                <>
                  {itens.length === 0 && <p className="py-10 text-center text-[#5a4c41]">Sua sacola está vazia. Escolha algo gostoso no cardápio.</p>}
                  <ul className="divide-y divide-[#eadccb]">
                    {itens.map((i) => (
                      <li key={i.uid} className="flex gap-3 py-3">
                        <Foto nome={i.p.nome} arte={i.p.arte} url={i.p.foto} className="h-14 w-14 shrink-0 rounded-xl" />
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold">
                            {i.qtd}x {i.p.nome}
                          </p>
                          <p className="text-[13px] text-[#5a4c41]">{Object.values(i.escolhas).flat().join(", ") || "Sem adicionais"}</p>
                          {i.obs && <p className="text-[13px] text-[#5a4c41]">Obs.: {i.obs}</p>}
                        </div>
                        <div className="text-right">
                          <p className="tabular font-semibold">{brl(i.unit * i.qtd)}</p>
                          <button onClick={() => setItens((l) => l.filter((x) => x.uid !== i.uid))} className="text-[13px] text-brasa-escura hover:underline">
                            Remover
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                  {ofertaUpsell && !itens.some((i) => i.p.id === ofertaUpsell.id) && itens.length > 0 && (
                    <div className="mt-3 flex items-center gap-3 rounded-2xl bg-[#f3e8d8] p-3">
                      <Foto nome={ofertaUpsell.nome} arte={ofertaUpsell.arte} url={ofertaUpsell.foto} className="h-12 w-12 shrink-0 rounded-xl" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[12px] text-[#5a4c41]">Combina com o seu pedido</p>
                        <p className="truncate font-semibold">{ofertaUpsell.nome}</p>
                      </div>
                      <button onClick={() => adicionar({ p: ofertaUpsell, qtd: 1, escolhas: {}, obs: "", unit: precoBase(ofertaUpsell) })} className="rounded-full bg-carvao px-3 py-2 text-[13px] font-semibold text-papel">
                        + {brl(precoBase(ofertaUpsell))}
                      </button>
                    </div>
                  )}
                </>
              )}

              {etapa === "entrega" && (
                <>
                  <div className="grid grid-cols-[1fr_96px] gap-3">
                    <label className="text-[13px] font-semibold">
                      CEP
                      <input
                        value={cep}
                        onChange={(e) => {
                          const d = e.target.value.replace(/\D/g, "").slice(0, 8);
                          setCep(d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d);
                        }}
                        inputMode="numeric"
                        autoComplete="postal-code"
                        placeholder="00000-000"
                        className="mt-1 w-full rounded-xl border border-[#eadccb] bg-white px-3 py-3 text-[15px] font-normal"
                      />
                    </label>
                    <label className="text-[13px] font-semibold">
                      Número
                      <input
                        value={num}
                        onChange={(e) => {
                          setNum(e.target.value);
                          if (erroEnd) setErroEnd("");
                        }}
                        inputMode="numeric"
                        className="mt-1 w-full rounded-xl border border-[#eadccb] bg-white px-3 py-3 text-[15px] font-normal"
                      />
                    </label>
                  </div>
                  <p className="mt-2 text-[13px] text-[#5a4c41]" aria-live="polite">
                    {busca === "cep"
                      ? "Buscando o CEP…"
                      : busca === "mapa"
                        ? "Procurando o endereço no mapa…"
                        : busca === "sem-cep"
                          ? "Não achamos esse CEP. Confira os números ou marque o ponto no mapa."
                          : busca === "nao-achou"
                            ? "Não achamos o endereço no mapa. Toque no mapa para marcar o ponto."
                            : endCep && busca
                              ? `${endCep.rua ? `${endCep.rua}, ` : ""}${endCep.bairro ? `${endCep.bairro}, ` : ""}${endCep.cidade}. ${busca === "numero" ? "Confira o pino no mapa." : busca === "rua" ? "Achamos a rua. Ajuste o pino na sua casa, se precisar." : "Achamos o bairro. Toque no mapa para marcar a sua casa."}`
                              : "Digite o CEP e o número, ou toque no mapa para marcar o ponto."}
                  </p>
                  <div className="mt-3 overflow-hidden rounded-2xl border border-[#eadccb] bg-[#f6ecdf]">
                    {!geo ? (
                      <div className="grid h-[260px] place-items-center text-[14px] text-[#5a4c41]">Carregando o mapa…</div>
                    ) : (
                      <geo.GeoMap
                        width={440}
                        height={340}
                        padding={10}
                        fitTo={fitEntrega}
                        layers={mapaLayers}
                        pins={[
                          { coord: LOJA.coord, kind: "loja" },
                          { coord: ponto, kind: "cliente" },
                        ]}
                        onPointClick={(c) => setPonto(c)}
                        className="h-auto w-full cursor-crosshair"
                        ariaLabel="Mapa para marcar o ponto de entrega"
                      />
                    )}
                  </div>
                  <div className={`mt-3 rounded-2xl p-3 text-[14px] ${atende ? "bg-[#e3f5e9] text-[#1e6b42]" : "bg-[#fde7e4] text-[#9b2c1f]"}`} aria-live="polite">
                    {!entrega ? (
                      "Conferindo o endereço…"
                    ) : atende ? (
                      <>
                        <b>Entregamos em {entrega.bairro}</b> · taxa {taxa === 0 ? "grátis" : brl(taxa)} · {tempo}
                      </>
                    ) : (
                      <>
                        <b>{entrega.bairro ? `Ainda não entregamos em ${entrega.bairro}` : "Esse ponto está fora do mapa"}</b>. Você pode retirar no balcão ou mudar o pino.
                        <AvisarBairro key={entrega.bairro ?? "fora"} ponto={ponto} nome={nome} telInicial={tel} bairro={entrega.bairro} />
                      </>
                    )}
                  </div>
                  <label className="mt-4 block text-[13px] font-semibold">
                    Rua
                    <input value={rua} onChange={(e) => setRua(e.target.value)} autoComplete="address-line1" className="mt-1 w-full rounded-xl border border-[#eadccb] bg-white px-3 py-3 text-[15px] font-normal" />
                  </label>
                  <label className="mt-3 block text-[13px] font-semibold">
                    Complemento e ponto de referência
                    <input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Ex.: casa 2, portão azul, perto da padaria" className="mt-1 w-full rounded-xl border border-[#eadccb] bg-white px-3 py-3 text-[15px] font-normal" />
                  </label>
                  {erroEnd && (
                    <p role="alert" className="mt-3 text-[14px] font-semibold text-[#b42318]">
                      {erroEnd}
                    </p>
                  )}
                </>
              )}

              {etapa === "pagamento" && (
                <div className="space-y-3">
                  <div className="grid gap-3">
                    <label className="text-[13px] font-semibold">
                      Seu nome
                      <input value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" className="mt-1 w-full rounded-xl border border-[#eadccb] bg-white px-3 py-3 text-[15px] font-normal" />
                    </label>
                    <label className="text-[13px] font-semibold">
                      WhatsApp com DDD
                      <input value={tel} onChange={(e) => setTel(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="(21) 9 9999-9999" className="mt-1 w-full rounded-xl border border-[#eadccb] bg-white px-3 py-3 text-[15px] font-normal" />
                    </label>
                    <fieldset className="text-[13px] font-semibold">
                      <legend>
                        Aniversário <span className="font-normal text-[#6b5546]">(opcional, a casa pode te mandar um mimo)</span>
                      </legend>
                      <div className="mt-1 grid grid-cols-2 gap-2">
                        <select value={aniv.dia} onChange={(e) => setAniv({ ...aniv, dia: e.target.value })} aria-label="Dia do aniversário" className="w-full rounded-xl border border-[#eadccb] bg-white px-3 py-3 text-[15px] font-normal">
                          <option value="">Dia</option>
                          {Array.from({ length: 31 }, (_, i) => (
                            <option key={i + 1} value={i + 1}>
                              {i + 1}
                            </option>
                          ))}
                        </select>
                        <select value={aniv.mes} onChange={(e) => setAniv({ ...aniv, mes: e.target.value })} aria-label="Mês do aniversário" className="w-full rounded-xl border border-[#eadccb] bg-white px-3 py-3 text-[15px] font-normal">
                          <option value="">Mês</option>
                          {["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"].map((m, i) => (
                            <option key={m} value={i + 1}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>
                    </fieldset>
                    <label className="flex items-start gap-3 text-[14px] text-[#5a4c41]">
                      <input type="checkbox" checked={aceita} onChange={() => setAceita(!aceita)} className="mt-0.5 h-5 w-5 accent-[#c2410c]" />
                      Quero receber novidades e cupons da {LOJA.nome} no WhatsApp. Posso sair quando quiser.
                    </label>
                    <p className="text-[12px] text-[#6b5546]">
                      Seus dados são usados para entregar o pedido. Veja a{" "}
                      <a href="#privacidade" target="_blank" rel="noreferrer" className="underline">
                        política de privacidade
                      </a>
                      .
                    </p>
                  </div>
                  {cashbackLoja && saldo > 0 && !cupom && (
                    <label className={`flex items-center justify-between rounded-2xl border border-[#eadccb] p-4 ${podeCashback ? "" : "opacity-60"}`}>
                      <span>
                        <span className="block font-semibold">Usar cashback</span>
                        <span className="text-[13px] text-[#5a4c41]">{podeCashback ? `Você tem ${brl(saldo)} de saldo` : `Você tem ${brl(saldo)}. Use em pedidos a partir de ${brl(LOJA.cashback_minimo_uso ?? 0)}`}</span>
                      </span>
                      <input type="checkbox" disabled={!podeCashback} checked={podeCashback && cashback} onChange={() => setCashback(!cashback)} className="h-5 w-5 accent-[#c2410c]" />
                    </label>
                  )}
                  <div className="rounded-2xl border border-[#eadccb] p-4">
                    {cupom ? (
                      <div className="flex items-center justify-between gap-3">
                        <span>
                          <span className="block font-semibold text-[#1e6b42]">Cupom {cupom.codigo} aplicado</span>
                          <span className="text-[13px] text-[#5a4c41]">{cupom.tipo === "entrega" ? "Entrega grátis" : `− ${brl(cupom.desconto)}`}</span>
                        </span>
                        <button type="button" onClick={() => (setCupom(null), setCupomTxt(""))} className="text-[13px] font-semibold underline">
                          Tirar
                        </button>
                      </div>
                    ) : (
                      <>
                        <span className="block text-[13px] font-semibold">Tem cupom?</span>
                        <div className="mt-1 flex gap-2">
                          <input value={cupomTxt} onChange={(e) => (setCupomTxt(e.target.value.toUpperCase()), setErroCupom(""))} placeholder="CÓDIGO" autoCapitalize="characters" className="min-w-0 flex-1 rounded-xl border border-[#eadccb] bg-white px-3 py-2.5 text-[15px] uppercase" />
                          <button
                            type="button"
                            disabled={!cupomTxt.trim() || conferindo}
                            onClick={async () => {
                              setConferindo(true);
                              const r = await d.acoes.conferirCupom(cupomTxt, telDigitos, sub);
                              setConferindo(false);
                              if (r.erro) return setErroCupom(r.erro);
                              setCupom({ codigo: r.codigo ?? cupomTxt.trim().toUpperCase(), tipo: r.tipo ?? "valor", desconto: r.desconto ?? 0 });
                            }}
                            className="rounded-xl bg-carvao px-4 text-[14px] font-semibold text-papel disabled:opacity-40"
                          >
                            {conferindo ? "…" : "Aplicar"}
                          </button>
                        </div>
                        {erroCupom && <span className="mt-1 block text-[13px] font-semibold text-[#b42318]">{erroCupom}</span>}
                        {cashbackLoja && saldo > 0 && <span className="mt-1 block text-[12px] text-[#5a4c41]">Cupom e cashback não somam: usando cupom, o saldo fica guardado.</span>}
                      </>
                    )}
                  </div>
                  <p className="pt-2 text-[13px] font-semibold">Como você quer pagar?</p>
                  {(
                    [
                      ["pix", "Pix", "Pague agora pelo app do banco", <Wallet key="w" className="h-5 w-5" />],
                      ["pix_entrega", modo === "entrega" ? "Pix na entrega" : "Pix na retirada", modo === "entrega" ? "Pague o Pix ao receber o pedido" : "Pague o Pix ao retirar o pedido", <Wallet key="we" className="h-5 w-5" />],
                      ["maquininha", modo === "entrega" ? "Cartão na entrega" : "Cartão na retirada", "Crédito ou débito na maquininha", <CreditCard key="c" className="h-5 w-5" />],
                      ["dinheiro", modo === "entrega" ? "Dinheiro na entrega" : "Dinheiro na retirada", modo === "entrega" ? "Pague ao receber. Se precisar, informe o troco" : "Pague ao retirar. Se precisar, informe o troco", <Bike key="b" className="h-5 w-5" />],
                    ] as const
                  )
                    .filter(([v]) => (v === "pix" ? pixPronto && LOJA.aceita_pix !== false : v === "pix_entrega" ? pixEntregaOk : v === "maquininha" ? LOJA.aceita_cartao !== false : LOJA.aceita_dinheiro !== false))
                    .map(([v, t, ds, i]) => (
                      <label key={v} className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-4 ${pag === v ? "border-carvao bg-white" : "border-[#eadccb]"}`}>
                        <span className="text-brasa-escura">{i}</span>
                        <span className="flex-1">
                          <span className="block font-semibold">{t}</span>
                          <span className="text-[13px] text-[#5a4c41]">{ds}</span>
                        </span>
                        <input type="radio" name="pag" checked={pag === v} onChange={() => setPag(v)} className="h-5 w-5 accent-[#c2410c]" />
                      </label>
                    ))}
                  {pag === "dinheiro" && (
                    <label className="block text-[13px] font-semibold">
                      Se for em dinheiro, troco para quanto? <span className="font-normal text-[#5a4c41]">(deixe vazio se for no Pix ou não precisar)</span>
                      <input value={troco} onChange={(e) => setTroco(e.target.value)} inputMode="decimal" placeholder="Ex.: 100" className="mt-1 w-full rounded-xl border border-[#eadccb] bg-white px-3 py-3 text-[15px] font-normal" />
                    </label>
                  )}
                  <div className="rounded-2xl bg-[#f3e8d8] p-4 text-[14px]">
                    <p className="font-semibold">{modo === "entrega" ? `Entrega em ${entrega?.bairro ?? ""}${num ? `, nº ${num}` : ""}` : `Retirada em ${LOJA.bairro}`}</p>
                    <p className="text-[#5a4c41]">Chega em {tempo}</p>
                  </div>
                  {erroPedido && (
                    <p role="alert" className="text-[14px] font-semibold text-[#b42318]">
                      {erroPedido}
                    </p>
                  )}
                </div>
              )}

              {etapa === "pix" && (
                <div className="flex flex-col items-center text-center">
                  <p className="text-[15px] text-[#5a4c41]">
                    Pedido #{pedido?.numero}. Pague {brl(totalFinal)} pelo app do seu banco.
                  </p>
                  <div className="mt-4 rounded-2xl border border-[#eadccb] bg-white p-4">
                    {aguardandoPix ? <div className="grid h-52 w-52 place-items-center text-[14px] text-[#5a4c41]">Gerando o Pix…</div> : pixOnline?.qr ? <img src={`data:image/png;base64,${pixOnline.qr}`} alt="QR Code do Pix" className="h-52 w-52" /> : codigoDoPix ? <QrPix codigo={codigoDoPix} /> : <QrFake />}
                  </div>
                  {codigoDoPix && <p className="mt-2 text-[13px] text-[#5a4c41]">Pix para {pixOnline?.copia_cola ? LOJA.nome : LOJA.pix_nome || LOJA.nome}</p>}
                  <button
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(codigoDoPix || "00020126580014br.gov.bcb.pix-demonstracao-fregues");
                      } catch {
                        /* sem área de transferência */
                      }
                      setCopiado(true);
                    }}
                    className="mt-4 flex items-center gap-2 rounded-full border border-carvao px-5 py-3 font-semibold"
                  >
                    {copiado ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copiado ? "Código copiado" : "Copiar código Pix"}
                  </button>
                  <div className={`mt-6 w-full rounded-2xl p-4 text-[15px] font-semibold ${pago ? "bg-[#e3f5e9] text-[#1e6b42]" : "bg-[#f3e8d8] text-[#5a4c41]"}`} aria-live="polite">
                    {pago
                      ? "Pagamento confirmado. Seu pedido já foi para a cozinha."
                      : pixOnline?.copia_cola
                        ? "Assim que o banco confirmar, esta tela atualiza sozinha. O Pix vale por 30 minutos."
                        : codigoDoPix
                          ? "Depois de pagar, a loja confere e confirma aqui. Pode deixar esta tela aberta."
                          : "Aguardando o pagamento…"}
                  </div>
                  {codigoDoPix && !pago && (
                    <button onClick={() => setEtapa("acompanhar")} className="mt-3 text-[14px] font-semibold text-brasa-escura underline-offset-4 hover:underline">
                      Já paguei, acompanhar o pedido
                    </button>
                  )}
                  {!pago && d.modo === "real" && LOJA.demonstracao && pedido && (
                    <button
                      onClick={async () => {
                        await d.acoes.confirmarPixDemo(pedido.id);
                        setPago(true);
                      }}
                      className="mt-3 text-[14px] font-semibold text-brasa-escura underline-offset-4 hover:underline"
                    >
                      Simular pagamento (loja de demonstração)
                    </button>
                  )}
                </div>
              )}

              {etapa === "acompanhar" && cancelado && canc && pedido && (
                <div>
                  <div className="rounded-2xl bg-[#fbe4e0] p-5 text-[#7a1f14]">
                    <p className="text-[13px]">Pedido #{pedido.numero}</p>
                    <p className="font-display text-[26px] font-extrabold leading-tight">{canc.canceladoPor === "loja" ? "A loja cancelou seu pedido" : "Pedido cancelado"}</p>
                    {canc.canceladoMotivo && canc.canceladoMotivo !== "Cancelado pelo cliente" && <p className="mt-1 text-[14px]">Motivo: {canc.canceladoMotivo}</p>}
                  </div>
                  {canc.estorno && (
                    <p className={`mt-4 rounded-2xl p-4 text-[14px] ${canc.estorno === "feito" ? "bg-[#e3f5e9] text-[#1e6b42]" : "bg-[#f3e8d8] text-[#5a4c41]"}`}>
                      {canc.estorno === "feito"
                        ? `Pix de ${brl(canc.estornoValor ?? pedido.total)} devolvido. Confira no app do seu banco.`
                        : canc.estorno === "processando"
                          ? `Estamos devolvendo o Pix de ${brl(canc.estornoValor ?? pedido.total)}. O valor volta para a sua conta em instantes.`
                          : canc.estorno === "verificar"
                            ? "Se você já pagou o Pix, a loja vai conferir e devolver o valor para você."
                            : `A loja vai devolver o Pix de ${brl(canc.estornoValor ?? pedido.total)} para você. Esta tela avisa quando for devolvido.`}
                    </p>
                  )}
                  <p className="mt-4 text-[14px] text-[#5a4c41]">Precisa de algo? Fale com a loja pelo botão abaixo.</p>
                  <button
                    onClick={() => {
                      salvarPedido(null);
                      setPedido(null);
                      setItens([]);
                      setEtapa(null);
                    }}
                    className="mt-4 w-full rounded-full bg-carvao py-3 font-semibold text-papel"
                  >
                    Fazer um novo pedido
                  </button>
                </div>
              )}
              {etapa === "acompanhar" && !cancelado && (
                <div>
                  <div className="rounded-2xl bg-carvao p-5 text-papel">
                    <p className="text-[13px] text-areia">Pedido #{pedido?.numero}</p>
                    <p className="font-display text-[26px] font-extrabold leading-tight">{passo >= 4 ? "Entregue. Bom apetite!" : passo === 3 ? "Saiu para entrega" : passo === 2 ? "Na chapa agora" : "Recebemos seu pedido"}</p>
                    <p className="mt-1 text-[14px] text-areia">Previsão: {pedido ? `${pedido.tempo_min + extra}–${pedido.tempo_max + extra} min` : tempo}</p>
                  </div>
                  <ol className="mt-5 space-y-4">
                    {["Pedido recebido", "Em preparo", modo === "entrega" ? "Saiu para entrega" : "Pronto para retirar", "Entregue"].map((t, i) => (
                      <li key={t} className="flex items-center gap-3">
                        <span className={`flex h-8 w-8 items-center justify-center rounded-full text-[14px] font-bold ${i + 1 <= passo ? "bg-brasa text-carvao" : "bg-[#f3e8d8] text-[#8f7b6c]"}`}>{i + 1 < passo ? <Check className="h-4 w-4" /> : i + 1}</span>
                        <span className={i + 1 <= passo ? "font-semibold" : "text-[#8f7b6c]"}>{t}</span>
                      </li>
                    ))}
                  </ol>
                  {passo >= 4 && pedido && (
                    <AvaliarPedido
                      key={pedido.id}
                      id={pedido.id}
                      aoAvaliar={() => {
                        if (lerPedidoSalvo()?.id === pedido.id) salvarPedido(null);
                      }}
                    />
                  )}
                  {/* cancelar: sozinho antes da loja aceitar; depois, pede à loja */}
                  {pedido && passo <= 2 && (
                    <div className="mt-5">
                      {canc?.cancelamentoPedido ? (
                        <p className="rounded-2xl bg-[#f3e8d8] p-4 text-[14px] text-[#5a4c41]">Você pediu para cancelar. Aguardando a resposta da loja.</p>
                      ) : canc?.cancelamentoRecusado ? (
                        <p className="rounded-2xl bg-[#f3e8d8] p-4 text-[14px] text-[#5a4c41]">A loja não pôde cancelar: seu pedido já está sendo preparado. Se precisar, fale com a loja pelo chat.</p>
                      ) : cancelando === "confirmar" ? (
                        <AssistenteCancelamento passo={passo} loja={LOJA.nome} previsao={pedido ? `${pedido.tempo_min + extra}–${pedido.tempo_max + extra} min` : tempo} confirmar={cancelarPedido} voltar={() => setCancelando("")} />
                      ) : (
                        <button disabled={cancelando === "enviando"} onClick={() => setCancelando("confirmar")} className="w-full text-[14px] font-semibold text-[#b42318] underline-offset-4 hover:underline">
                          {cancelando === "enviando" ? "Enviando…" : passo === 1 ? "Cancelar pedido" : "Pedir cancelamento"}
                        </button>
                      )}
                      {erroCanc && <p className="mt-2 text-[13px] font-semibold text-[#b42318]">{erroCanc}</p>}
                    </div>
                  )}
                  {passo < 4 && <p className="mt-6 rounded-2xl bg-[#e3f5e9] p-4 text-[14px] text-[#1e6b42]">{d.modo === "real" ? "Esta tela atualiza sozinha. Se fechar, é só abrir a loja de novo para voltar ao seu pedido." : "Esta tela atualiza sozinha quando a cozinha muda o status no painel."}</p>}
                  {avisosSuportados() && passo < 4 && (
                    <button disabled={avisosOk} onClick={async () => setAvisosOk((await pedirAvisos()) === "granted")} className={`mt-3 flex w-full items-center justify-center gap-2 rounded-full border py-3 text-[14px] font-semibold ${avisosOk ? "border-[#bfe3cc] text-[#1e6b42]" : "border-carvao"}`}>
                      <Bell className="h-4 w-4" /> {avisosOk ? "Você vai receber um aviso a cada etapa" : "Me avisar no celular a cada etapa"}
                    </button>
                  )}
                  {d.modo === "demo" && (
                    <button onClick={() => setPasso(Math.min(4, passo + 1))} className="mt-4 w-full rounded-full border border-[#eadccb] py-3 text-[14px] font-semibold">
                      Avançar etapa (demonstração)
                    </button>
                  )}
                </div>
              )}
            </div>

            {(etapa === "sacola" || etapa === "entrega" || etapa === "pagamento") && (
              <div className="border-t border-[#eadccb] p-4">
                <dl className="space-y-1 text-[14px]">
                  <div className="flex justify-between">
                    <dt className="text-[#5a4c41]">Subtotal</dt>
                    <dd className="tabular">{brl(sub)}</dd>
                  </div>
                  {modo === "entrega" && etapa !== "sacola" && (
                    <div className="flex justify-between">
                      <dt className="text-[#5a4c41]">Entrega {atende ? `(${entrega?.bairro})` : ""}</dt>
                      <dd className="tabular">{atende ? (taxa === 0 ? "Grátis" : brl(taxa)) : "a calcular"}</dd>
                    </div>
                  )}
                  {embalagem > 0 && (
                    <div className="flex justify-between">
                      <dt className="text-[#5a4c41]">Embalagem</dt>
                      <dd className="tabular">{brl(embalagem)}</dd>
                    </div>
                  )}
                  {desconto > 0 && etapa === "pagamento" && (
                    <div className="flex justify-between text-[#1e6b42]">
                      <dt>{cupom ? `Cupom ${cupom.codigo}` : "Cashback"}</dt>
                      <dd className="tabular">− {brl(desconto)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between pt-1 text-[17px] font-bold">
                    <dt>Total</dt>
                    <dd className="tabular">{brl(etapa === "pagamento" ? total : sub + embalagem + (etapa === "entrega" ? taxa : 0))}</dd>
                  </div>
                </dl>
                {etapa === "sacola" && itens.length > 0 && sub < minimoLoja && (
                  <p className="mt-2 text-[13px] font-semibold text-[#b42318]">
                    Pedido mínimo da loja: {brl(minimoLoja)}. Faltam {brl(minimoLoja - sub)}.
                  </p>
                )}
                <button
                  disabled={itens.length === 0 || enviando}
                  onClick={() => (etapa === "sacola" ? (sub < minimoLoja ? null : setEtapa(modo === "entrega" ? "entrega" : "pagamento")) : etapa === "entrega" ? avancarEntrega() : finalizar())}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-carvao py-4 font-semibold text-papel disabled:opacity-40"
                >
                  {enviando ? "Enviando pedido…" : etapa === "sacola" ? "Continuar" : etapa === "entrega" ? "Confirmar endereço" : pag === "pix" ? "Fazer pedido e gerar Pix" : "Fazer pedido"}
                  {!enviando && <ChevronRight className="h-4 w-4" />}
                </button>
              </div>
            )}
            {etapa === "pix" && pago && (
              <div className="border-t border-[#eadccb] p-4">
                <button
                  onClick={() => {
                    setEtapa("acompanhar");
                    if (d.modo === "demo") {
                      setPasso(2);
                      setTimeout(() => setPasso(3), 4000);
                    }
                  }}
                  className="w-full rounded-full bg-carvao py-4 font-semibold text-papel"
                >
                  Acompanhar pedido
                </button>
              </div>
            )}
            {etapa === "acompanhar" && (
              <div className="border-t border-[#eadccb] p-4">
                <button
                  onClick={() => {
                    setEtapa(null);
                    setItens([]);
                    setPedido(null);
                    setSalvo(d.modo === "real" ? lerPedidoSalvo() : null);
                  }}
                  className="w-full rounded-full bg-carvao py-4 font-semibold text-papel"
                >
                  Voltar ao cardápio
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export type { Feature };

/** Fora da área: o cliente deixa o WhatsApp e a loja avisa quando começar a entregar ali. */
function AvisarBairro({ ponto, nome, telInicial, bairro }: { ponto: [number, number]; nome: string; telInicial: string; bairro: string | null }) {
  const d = useDados();
  const [tel, setTel] = useState(telInicial);
  const [feito, setFeito] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [indo, setIndo] = useState(false);
  if (feito) return <p className="mt-2 rounded-xl bg-white/70 px-3 py-2 font-semibold text-[#1e6b42]">✓ {feito}</p>;
  return (
    <form
      className="mt-2 rounded-xl bg-white/70 p-3 text-[#3a2a20]"
      onSubmit={async (e) => {
        e.preventDefault();
        setIndo(true);
        const r = await d.acoes.interesseFora(ponto, tel, nome);
        setIndo(false);
        if (r) setErro(r);
        else setFeito(`Combinado! Avisamos no seu WhatsApp quando começarmos a entregar${bairro ? ` em ${bairro}` : " aí"}.`);
      }}
    >
      <p className="text-[13px] font-semibold">Quer ser avisado quando começarmos a entregar{bairro ? ` em ${bairro}` : " aí"}?</p>
      <div className="mt-2 flex gap-2">
        <input
          value={tel}
          onChange={(e) => {
            setTel(e.target.value);
            setErro(null);
          }}
          inputMode="tel"
          autoComplete="tel"
          placeholder="Seu WhatsApp com DDD"
          aria-label="Seu WhatsApp para aviso"
          className="min-w-0 flex-1 rounded-lg border border-[#eadccb] bg-white px-3 py-2 text-[15px]"
        />
        <button disabled={indo} className="shrink-0 rounded-lg bg-[#1f1712] px-3 py-2 text-[13px] font-semibold text-white disabled:opacity-60">
          {indo ? "…" : "Me avise"}
        </button>
      </div>
      {erro && <p className="mt-1 text-[12px] text-[#9b2c1f]">{erro}</p>}
    </form>
  );
}

/* ---------- Atendente no cancelamento: pergunta o motivo e, quando dá, resolve sem cancelar ---------- */
type Motivo = { id: string; rotulo: string; oferta?: string; alternativa?: string; chat?: string };
const MOTIVOS = (passo: number, previsao: string): Motivo[] => [
  { id: "demora", rotulo: "Está demorando", oferta: passo === 1 ? `A loja ainda vai aceitar o seu pedido. A previsão é de ${previsao}.` : `Seu pedido já está sendo preparado, com previsão de ${previsao}.`, alternativa: "Vou esperar" },
  { id: "errado", rotulo: "Pedi algo errado", oferta: "Se a cozinha ainda não fez, dá para trocar o item sem cancelar o pedido.", alternativa: "Pedir a troca à loja", chat: "Quero trocar um item do meu pedido: " },
  { id: "endereco", rotulo: "Endereço errado", oferta: "Dá para corrigir o endereço sem cancelar o pedido.", alternativa: "Mandar o endereço certo", chat: "O endereço do meu pedido está errado. O certo é: " },
  { id: "pagamento", rotulo: "Trocar o pagamento", oferta: "Dá para trocar a forma de pagamento sem cancelar o pedido.", alternativa: "Falar com a loja", chat: "Quero trocar a forma de pagamento do meu pedido para: " },
  { id: "desisti", rotulo: "Não quero mais" },
  { id: "outro", rotulo: "Outro motivo" },
];
/** Entende o motivo escrito pelo cliente (mesmo jeito da atendente da loja). */
function entenderMotivo(t: string): string | null {
  const x = t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (/demor|atras|tempo|esperando|nao chega|nunca chega/.test(x)) return "demora";
  if (/endereco|rua|numero|bairro|cep|casa errad/.test(x)) return "endereco";
  if (/errad|trocar|troca|faltou|esqueci|tirar|sem cebola|adicionar/.test(x)) return "errado";
  if (/pix|cartao|dinheiro|pagamento|pagar|troco/.test(x)) return "pagamento";
  return null;
}

function AssistenteCancelamento({ passo, loja, previsao, confirmar, voltar }: { passo: number; loja: string; previsao: string; confirmar: (motivo: string) => void; voltar: () => void }) {
  const nome = useCrescer((s) => s.ajustes.nomeAtendente) || "atendente";
  const lista = MOTIVOS(passo, previsao);
  const [motivo, setMotivo] = useState<Motivo | null>(null);
  const [escrito, setEscrito] = useState("");
  const [escrevendo, setEscrevendo] = useState(false);
  const [decidiu, setDecidiu] = useState(false); // viu a oferta e quer cancelar mesmo
  const textoMotivo = motivo ? escrito.trim() || motivo.rotulo : "";
  const bolha = "max-w-[90%] rounded-2xl rounded-tl-sm bg-[#efe3d3] px-3.5 py-2.5 text-[14px] leading-relaxed text-carvao";
  const chip = "rounded-full border border-[#d9c6b1] bg-white px-3 py-1.5 text-[13px] font-semibold text-carvao";
  const abrirChat = (texto: string) => window.dispatchEvent(new CustomEvent("fregues-chat", { detail: { texto } }));

  function escolher(m: Motivo) {
    if (m.id === "outro") return setEscrevendo(true);
    setMotivo(m);
  }
  function enviarEscrito() {
    if (!escrito.trim()) return;
    const id = entenderMotivo(escrito);
    setEscrevendo(false);
    setMotivo(id ? { ...lista.find((x) => x.id === id)!, rotulo: escrito.trim() } : { id: "outro", rotulo: "Outro motivo" });
  }

  const pronto = motivo && (!motivo.oferta || decidiu);
  return (
    <div className="space-y-2.5 rounded-2xl border border-[#eadccb] bg-[#fffaf2] p-4">
      <p className={bolha}>
        Poxa, que pena! 😕 Sou a {nome}, da {loja}. Me conta o motivo? Assim a gente resolve mais rápido.
      </p>
      {!motivo && !escrevendo && (
        <div className="flex flex-wrap gap-1.5">
          {lista.map((m) => (
            <button key={m.id} onClick={() => escolher(m)} className={chip}>
              {m.rotulo}
            </button>
          ))}
        </div>
      )}
      {escrevendo && (
        <div className="flex gap-2">
          <input autoFocus value={escrito} onChange={(e) => setEscrito(e.target.value)} onKeyDown={(e) => e.key === "Enter" && enviarEscrito()} placeholder="Escreva o motivo" aria-label="Motivo do cancelamento" className="min-w-0 flex-1 rounded-full border border-[#e3d3bf] bg-white px-4 py-2 text-[14px] text-carvao" />
          <button onClick={enviarEscrito} className="rounded-full bg-carvao px-4 py-2 text-[14px] font-semibold text-papel">
            Enviar
          </button>
        </div>
      )}
      {motivo && <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-tr-sm bg-carvao px-3.5 py-2 text-[14px] text-papel">{motivo.id === "outro" ? escrito.trim() || "Outro motivo" : motivo.rotulo}</p>}
      {motivo?.oferta && !decidiu && (
        <>
          <p className={bolha}>{motivo.oferta}</p>
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => {
                if (motivo.chat) abrirChat(motivo.chat);
                voltar();
              }}
              className="rounded-full bg-manjericao px-3 py-1.5 text-[13px] font-bold text-white"
            >
              {motivo.alternativa}
            </button>
            <button onClick={() => setDecidiu(true)} className={chip}>
              Quero cancelar mesmo
            </button>
          </div>
        </>
      )}
      {pronto && (
        <>
          <p className={bolha}>{passo === 1 ? "Certo. A loja ainda não começou, então o cancelamento é na hora. Confirma?" : "Entendi. A loja já está preparando, então eu passo o seu pedido de cancelamento com o motivo e ela responde aqui. Confirma?"}</p>
          <div className="flex gap-2">
            <button onClick={() => confirmar(textoMotivo)} className="flex-1 rounded-full bg-[#b42318] py-2.5 text-[14px] font-semibold text-white">
              {passo === 1 ? "Sim, cancelar" : "Pedir cancelamento"}
            </button>
            <button onClick={voltar} className="flex-1 rounded-full border border-[#eadccb] py-2.5 text-[14px] font-semibold text-carvao">
              Desistir
            </button>
          </div>
        </>
      )}
      {!motivo && !escrevendo && (
        <button onClick={voltar} className="text-[13px] font-semibold text-[#5a4c41] underline-offset-4 hover:underline">
          Voltar
        </button>
      )}
    </div>
  );
}
