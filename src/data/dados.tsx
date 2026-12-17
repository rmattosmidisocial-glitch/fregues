import { grupoTamanho, precoNoCanal } from "../lib/canal";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { guardarOrigem, rastreioDoPedido, temOrigem } from "../lib/meta";
import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import * as M from "./mock";
import type { Freguês, Pedido, Produto, StatusPedido, Zona } from "./mock";
import { nomeBairro } from "./bairrosNomes";
import { cardapioDoHorario, dentroDoHorario, textoHorario, type Horarios } from "../lib/horario";

const URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
// Cada restaurante tem um endereço: tobrocado.fregues.com.br (com domínio próprio), fregues.app/to-brocado
// ou ?r=to-brocado. Sem nada disso, abre a última loja usada ou a de demonstração.
export const DOMINIO = ((import.meta.env.VITE_DOMINIO as string | undefined) || "").replace(/^\.+|\/+$/g, "").toLowerCase();
const RESERVADOS = new Set(["www", "app", "painel", "admin", "api", "assets", "icones", "loja", "rede"]);
const SLUG_OK = /^[a-z0-9-]{3,60}$/;
/** Slug que veio no endereço (subdomínio ou caminho), ou "" se não veio. */
export const slugDoEndereco = (() => {
  try {
    const h = window.location.hostname.toLowerCase();
    if (DOMINIO && h.endsWith("." + DOMINIO)) {
      const sub = h.slice(0, -DOMINIO.length - 1);
      if (SLUG_OK.test(sub) && !RESERVADOS.has(sub)) return sub;
    }
    const seg = decodeURIComponent(window.location.pathname.split("/")[1] || "").toLowerCase();
    if (SLUG_OK.test(seg) && !RESERVADOS.has(seg)) return seg;
  } catch {
    /* segue */
  }
  return "";
})();
const lerSlug = () => {
  try {
    return new URLSearchParams(window.location.search).get("r") || slugDoEndereco || localStorage.getItem("fregues-loja") || "brasa-burger";
  } catch {
    return "brasa-burger";
  }
};
/** Rede: abre o painel de outra unidade (a mesma tela, na unidade escolhida). */
export function trocarUnidade(slug: string, rota = "painel") {
  try {
    localStorage.setItem("fregues-loja", slug);
    // quem é da central entrou numa unidade: o painel da unidade abre (com o botão de voltar para a central)
    sessionStorage.setItem("fregues-na-unidade", slug);
  } catch {
    /* segue pelo endereço */
  }
  window.location.href = `/?r=${encodeURIComponent(slug)}#${rota}`;
}
/** Central da rede: sai da unidade e volta para a visão da rede. */
export function voltarParaCentral() {
  try {
    sessionStorage.removeItem("fregues-na-unidade");
  } catch {
    /* segue */
  }
  window.location.hash = "#rede";
}
export function estaNaUnidade() {
  try {
    return !!sessionStorage.getItem("fregues-na-unidade");
  } catch {
    return false;
  }
}
/** Endereço curto da loja para mandar aos clientes. */
export const linkDaLoja = (slug: string) => (DOMINIO ? `https://${slug}.${DOMINIO}` : `${window.location.origin}/${slug}`);
export const SLUG = lerSlug();
// Quem chegou pela página de links (bio) leva essa origem até o pedido.
try {
  if (new URLSearchParams(window.location.search).get("o") === "bio") sessionStorage.setItem("fregues-origem", "bio");
} catch {
  /* sem sessionStorage */
}
// Quem chegou por anúncio da Meta (clique com fbclid ou utm_source) leva essa origem até o pedido.
guardarOrigem();
export const supabase: SupabaseClient | null = URL && KEY ? createClient(URL, KEY) : null;
/** Cliente só do Admin, com a sessão guardada à parte: entrar no Admin não troca o login do painel do dono (e vice-versa). */
export const supabaseAdmin: SupabaseClient | null = URL && KEY ? createClient(URL, KEY, { auth: { storageKey: "fregues-admin-auth" } }) : null;
export const MODO: "real" | "demo" = supabase ? "real" : "demo";

export type Loja = typeof M.LOJA & {
  id?: string;
  publicada?: boolean;
  demonstracao?: boolean;
  pix_chave?: string | null;
  pix_nome?: string | null;
  pix_cidade?: string | null;
  descricao?: string | null;
  whatsapp?: string | null;
  instagram?: string | null;
  logo_url?: string | null;
  capa_url?: string | null;
  rua?: string | null;
  numero?: string | null;
  cep?: string | null;
  lon?: number | null;
  lat?: number | null;
  ligada?: boolean;
  horarios?: Horarios | null;
  pausa_ate?: string | null;
  extra_min?: number;
  extra_ate?: string | null;
  aceita_pix?: boolean;
  aceita_cartao?: boolean;
  aceita_dinheiro?: boolean;
  entrega_ativa?: boolean;
  retirada_ativa?: boolean;
  pedido_minimo_geral?: number;
  taxa_embalagem?: number;
  cashback_ativo?: boolean;
  cashback_percentual?: number;
  cashback_minimo_uso?: number;
  cashback_validade_dias?: number | null;
  servico_padrao?: number;
  couvert_padrao?: number;
  org_id?: string;
  relatorios_ativo?: boolean;
  /** aviso no Pulso quando o prejuízo da semana passar deste valor */
  prejuizo_alerta?: number | null;
  /** dois cardápios (ex.: dia e noite), um no ar por vez */
  cardapios_duplos?: boolean;
  cardapio_ativo?: 1 | 2;
  cardapio_nomes?: string[];
  /** troca sozinho pelo horário: cardapio_horas = [início do 1, início do 2] */
  cardapio_auto?: boolean;
  cardapio_horas?: string[];
  pagamento_online?: boolean;
  pagamento_online_ok?: boolean;
  /** aceita Pix pago na entrega enquanto não cadastra a chave Pix */
  pix_na_entrega?: boolean;
  /** distância em linha reta × este fator ≈ caminho pelas ruas (1 = linha reta) */
  fator_trajeto?: number;
  /** Pixel da Meta (anúncios no Facebook e Instagram) */
  meta_pixel_id?: string | null;
  /** API de Conversões ligada (token conferido no servidor) */
  meta_capi?: boolean;
  whatsapp_ativo?: boolean;
  whatsapp_ok?: boolean;
  whatsapp_eventos?: Record<string, boolean>;
  nfce_ativo?: boolean;
  nfce_ok?: boolean;
  nfce_automatica?: boolean;
  nfce_cnpj?: string | null;
  nfce_producao?: boolean;
  nfce_ncm?: string;
  cor_marca?: string | null;
  maquininha_ativo?: boolean;
  maquininha_provedor?: "mp" | "stone";
  maquininha_aparelhos?: Aparelho[];
};
export type Aparelho = { id: string; nome: string };
export type Integracoes = { mp: boolean; mp_final: string | null; wa: boolean; wa_phone_id: string | null; wa_modelos: Record<string, string>; focus: boolean; focus_final: string | null; stone?: boolean; meta?: boolean; meta_final?: string | null; meta_teste?: string | null };
export type Relatorio = {
  pedidos: number;
  cancelados: number;
  valor_cancelado: number;
  bruto: number;
  descontos: number;
  taxas_entrega: number;
  embalagens: number;
  total: number;
  recebido: number;
  a_receber: number;
  clientes: number;
  notas: number;
  por_forma: Record<string, number>;
  por_canal: Record<string, { pedidos: number; total: number }>;
  por_dia: { dia: string; pedidos: number; total: number }[];
  produtos: { nome: string; qtd: number; total: number }[];
};
export type NotaFiscal = { order_id: string; status: "processando" | "autorizada" | "erro" | "cancelada"; numero: string | null; url_danfe: string | null; mensagem: string | null };
export type Pulso = { risco: number; recuperado: number; voltaram: number; ritmo: number; atrasado: number; sumindo: number; total: number; comissao: number };
export type DiaSemana = { dia: string; propria: number; marketplace: number };
export type Entrega = {
  atende: boolean;
  bairro: string | null;
  municipio?: string | null;
  zona?: string | null;
  taxa?: number;
  tempo_min?: number;
  tempo_max?: number;
  pedido_minimo?: number;
  gratis_acima?: number | null;
};
/** O que o cliente vê do pedido dele na loja online. */
export type StatusPublico = {
  status: StatusPedido;
  pago: boolean;
  canceladoPor?: "loja" | "cliente" | null;
  canceladoMotivo?: string | null;
  cancelamentoPedido?: boolean;
  cancelamentoRecusado?: boolean;
  estorno?: "processando" | "feito" | "falhou" | "pendente" | "verificar" | null;
  estornoValor?: number | null;
};
export type NovoPedido = {
  modo: "entrega" | "retirada";
  cliente: { nome: string; telefone: string; aceita_marketing: boolean };
  itens: { product_id: string; qtd: number; escolhas: string[]; obs?: string }[];
  ponto?: { lon: number; lat: number };
  endereco?: { rua: string; numero: string; complemento: string };
  pagamento: "pix" | "cartao" | "dinheiro" | "maquininha";
  /** Pix pago na entrega (loja sem chave Pix cadastrada) */
  pix_na_entrega?: boolean;
  usar_cashback: boolean;
  avisar_quando_atender?: boolean;
  troco_para?: number;
  cupom?: string;
};
export type Cupom = { id: string; codigo: string; tipo: "percentual" | "valor" | "entrega"; valor: number; minimo: number; validade: string | null; limite_total: number | null; uma_por_cliente: boolean; primeiro_pedido: boolean; ativo: boolean; usos?: number; desconto?: number; vendas?: number };
export type Papel = "dono" | "gerente" | "caixa" | "cozinha" | "garcom" | "entregador" | "analista" | null;
export type NovoFregues = { nome: string; telefone: string; aniversario?: string; tags?: string[]; obs?: string; aceitaMarketing?: boolean };
export type ZonaCampos = Partial<{ nome: string; cor: string; taxa: number; tempoMin: number; tempoMax: number; minimo: number; gratisAcima: number | null; raioKm: number | null }>;
export type Lead = { id: string; telefone: string; nome: string | null; quando: string; avisadoEm: string | null };

export type ProdutoEdit = {
  id?: string;
  categoria: string;
  nome: string;
  descricao: string;
  preco: number;
  promo?: number;
  foto?: string;
  maisPedido: boolean;
  esgotado: boolean;
  grupos: M.Grupo[];
  precoDelivery?: number;
  dias?: number[];
};

/** Reduz a foto no próprio aparelho (lado maior 900px, WebP) antes de enviar. */
async function reduzirFoto(arquivo: File): Promise<Blob> {
  const url = URL_.createObjectURL(arquivo);
  try {
    const img = await new Promise<HTMLImageElement>((ok, falha) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => falha(new Error("img"));
      i.src = url;
    });
    const esc = Math.min(1, 900 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * esc);
    c.height = Math.round(img.height * esc);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise<Blob>((ok, falha) => c.toBlob((b) => (b ? ok(b) : falha(new Error("blob"))), "image/webp", 0.82));
  } finally {
    URL_.revokeObjectURL(url);
  }
}
const URL_ = globalThis.URL;

export type Modulo = "ia" | "automacoes" | "formularios" | "links";
/** Uma unidade (loja) que o login pode abrir. Rede = várias unidades na mesma empresa. */
export type MinhaLoja = { id: string; slug: string; nome: string; unidade: string | null; regiao: string | null; bairro: string | null; aberta: boolean; org_id: string; central: boolean; papel: string };
/** Nome curto da unidade para menus: "Unidade 2 · Tijuca" ou o nome da loja. */
export const nomeUnidade = (l: { nome: string; unidade?: string | null; regiao?: string | null }) => (l.unidade ? `${l.unidade}${l.regiao ? " · " + l.regiao : ""}` : l.nome);
export type PlanoLoja = { plano: string | null; nome?: string; usuarios_max?: number | null; lojas_max?: number | null; usuarios: number; modulos: Modulo[] };
const PLANO_COMPLETO: PlanoLoja = { plano: null, usuarios: 0, modulos: ["ia", "automacoes", "formularios", "links"] };
/** Nome do plano que libera cada parte (para o aviso de "disponível no plano…"). */
export const MODULO_INFO: Record<Modulo, { nome: string; plano: string }> = {
  ia: { nome: "Atendimento com IA e Copiloto", plano: "Completo" },
  automacoes: { nome: "Automações", plano: "Completo" },
  formularios: { nome: "Formulários", plano: "Completo" },
  links: { nome: "Links da bio", plano: "Completo" },
};

export type PedidoCriado = { id: string; numero: number; total: number; desconto: number; taxa: number; tempo_min: number; tempo_max: number; erro?: string; fora_da_area?: boolean };

type Dados = {
  modo: "real" | "demo";
  carregando: boolean;
  erro: string | null;
  sessao: Session | null;
  /** Entrou com um login que não é desta loja (por exemplo, o do administrador). */
  semAcesso: boolean;
  papel: Papel;
  /** unidades da rede que este login abre (1 = loja comum) */
  lojas: MinhaLoja[];
  /** login da central da rede: vê todas as unidades */
  central: boolean;
  /** O que o plano da loja libera (Completo, Rede). */
  plano: PlanoLoja;
  loja: Loja;
  zonas: Zona[];
  cardapio: Produto[];
  /** cardápio e categorias que estão no ar (com dois cardápios, só os do ativo) */
  categorias: string[];
  /** todos os produtos e categorias, dos dois cardápios (para editar) */
  cardapioTodo: Produto[];
  categoriasTodas: string[];
  /** a qual cardápio cada categoria pertence: 1, 2 ou 0 (os dois) */
  catCardapio: Record<string, 0 | 1 | 2>;
  /** onde cada categoria aparece: os dois cardápios, só salão ou só delivery */
  catCanal: Record<string, M.Canal>;
  fregueses: Freguês[];
  pedidos: Pedido[];
  pulso: Pulso;
  semana: DiaSemana[];
  demanda: Record<string, number>;
  acoes: {
    entrar: (email: string, senha: string) => Promise<string | null>;
    sair: () => Promise<void>;
    /** Grava campos da loja (configurações do dono). */
    salvarLoja: (
      c: Partial<
        Pick<
          Loja,
          | "maquininha_ativo"
          | "maquininha_provedor"
          | "maquininha_aparelhos"
          | "cor_marca"
          | "cardapios_duplos"
          | "cardapio_ativo"
          | "cardapio_nomes"
          | "cardapio_auto"
          | "cardapio_horas"
          | "relatorios_ativo"
          | "prejuizo_alerta"
          | "pagamento_online"
          | "pagamento_online_ok"
          | "meta_pixel_id"
          | "pix_na_entrega"
          | "fator_trajeto"
          | "meta_capi"
          | "whatsapp_ativo"
          | "whatsapp_ok"
          | "whatsapp_eventos"
          | "nfce_ativo"
          | "nfce_ok"
          | "nfce_automatica"
          | "nfce_cnpj"
          | "nfce_producao"
          | "nfce_ncm"
          | "nome"
          | "pix_chave"
          | "pix_nome"
          | "pix_cidade"
          | "descricao"
          | "whatsapp"
          | "instagram"
          | "logo_url"
          | "capa_url"
          | "cidade"
          | "bairro"
          | "rua"
          | "numero"
          | "cep"
          | "lon"
          | "lat"
          | "horarios"
          | "pausa_ate"
          | "extra_min"
          | "extra_ate"
          | "aceita_pix"
          | "aceita_cartao"
          | "aceita_dinheiro"
          | "entrega_ativa"
          | "retirada_ativa"
          | "pedido_minimo_geral"
          | "taxa_embalagem"
          | "cashback_ativo"
          | "cashback_percentual"
          | "cashback_minimo_uso"
          | "cashback_validade_dias"
          | "servico_padrao"
          | "couvert_padrao"
        >
      >,
    ) => Promise<string | null>;
    /** Coloca a loja no ar (ou tira). Devolve o erro, ou null. */
    publicarLoja: (noAr: boolean) => Promise<string | null>;
    /** Minha conta: troca a senha (e tira o aviso de senha provisória). */
    trocarSenha: (nova: string) => Promise<string | null>;
    /** Minha conta: troca o e-mail de login (confirma com a senha atual). */
    trocarEmail: (novo: string, senhaAtual: string) => Promise<string | null>;
    moverBairro: (bairroId: string, destino: string | null) => Promise<void>;
    /** Coloca vários bairros numa zona de uma vez (e tira outros dela). */
    pintarBairros: (zonaId: string, colocar: string[], tirar: string[]) => Promise<string | null>;
    /** Taxa própria do bairro (null = usa a taxa da zona). */
    taxaDoBairro: (bairroId: string, taxa: number | null) => Promise<string | null>;
    /** Cor própria do bairro no mapa (null = cor da zona). */
    corDoBairro: (bairroId: string, cor: string | null) => Promise<string | null>;
    atenderMunicipio: (cod: string, destino: string | null) => Promise<void>;
    editarZona: (id: string, campo: "taxa" | "minimo" | "t1", valor: number) => Promise<void>;
    salvarZona: (id: string, campos: ZonaCampos) => Promise<string | null>;
    /** Cadastra/atualiza fregueses pelo telefone (novo freguês e importação). Devolve quantos entraram ou o erro. */
    salvarFregueses: (lista: NovoFregues[]) => Promise<{ n?: number; erro?: string }>;
    editarFregues: (id: string, c: Partial<Pick<Freguês, "nome" | "obs" | "tags" | "aceitaMarketing" | "aniversarioISO">>) => Promise<string | null>;
    etapaFregues: (id: string, etapa: Freguês["etapa"] | null) => Promise<void>;
    criarZona: (nome: string, cor: string) => Promise<string | null>;
    excluirZona: (id: string) => Promise<string | null>;
    /** Loja: cliente fora da área deixa o WhatsApp para ser avisado. */
    interesseFora: (coord: [number, number], telefone: string, nome: string) => Promise<string | null>;
    leadsBairro: (bairroId: string) => Promise<Lead[]>;
    marcarAvisados: (ids: string[]) => Promise<void>;
    toggleEsgotado: (id: string) => Promise<void>;
    /** Cria ou edita um produto (com complementos). Devolve a mensagem de erro, ou null. */
    salvarProduto: (p: ProdutoEdit, opcoes?: { semRecarregar?: boolean }) => Promise<string | null>;
    criarCategoria: (nome: string, cardapio?: 0 | 1 | 2) => Promise<string | null>;
    /** passa a categoria para o cardápio 1, 2 ou os dois (0) */
    cardapioDaCategoria: (nome: string, cardapio: 0 | 1 | 2) => Promise<string | null>;
    canalDaCategoria: (nome: string, canal: M.Canal) => Promise<string | null>;
    excluirProduto: (id: string) => Promise<string | null>;
    enviarFoto: (arquivo: File) => Promise<{ url?: string; erro?: string }>;
    renomearCategoria: (antigo: string, novo: string) => Promise<string | null>;
    moverCategoria: (nome: string, direcao: -1 | 1) => Promise<void>;
    excluirCategoria: (nome: string) => Promise<string | null>;
    avancarPedido: (num: number, status: StatusPedido, motoboy?: string) => Promise<void>;
    pagarPedido: (num: number, forma: NonNullable<Pedido["forma"]>) => Promise<string | null>;
    cancelarPedido: (num: number, motivo: string) => Promise<string | null>;
    setAberta: (v: boolean) => Promise<void>;
    resolverEntrega: (coord: [number, number], bairroLocalId: string | null) => Promise<Entrega>;
    fazerPedido: (p: NovoPedido) => Promise<PedidoCriado>;
    statusPedido: (id: string) => Promise<StatusPublico | null>;
    /** Loja: o cliente cancela (antes da loja aceitar) ou pede o cancelamento (depois). */
    clienteCancelar: (id: string, motivo: string) => Promise<{ resultado?: "cancelado" | "pedido"; erro?: string }>;
    /** Painel: responde ao pedido de cancelamento do cliente. */
    responderCancelamento: (num: number, aceitar: boolean) => Promise<string | null>;
    confirmarPixDemo: (id: string) => Promise<void>;
    /** Loja: o cliente avalia o pedido entregue (devolve "ok" ou o motivo). */
    avaliarPedido: (id: string, nota: number, comentario: string) => Promise<string>;
    /** Loja: o cliente informa o aniversário (dia e mês) depois do pedido. */
    salvarAniversario: (orderId: string, dia: number, mes: number) => Promise<void>;
    /** Loja: nota que o cliente já deu a este pedido (ou null). */
    avaliacaoDoPedido: (id: string) => Promise<number | null>;
    /** Painel: avaliações recentes dos clientes. */
    avaliacoes: () => Promise<Avaliacao[]>;
    saldoCashback: (tel: string) => Promise<number>;
    /** Loja: confere o cupom e devolve o desconto (ou o motivo de não valer). */
    conferirCupom: (codigo: string, tel: string, subtotal: number) => Promise<{ tipo?: Cupom["tipo"]; desconto?: number; codigo?: string; erro?: string }>;
    /** Painel: cupons da loja com uso e vendas. */
    listarCupons: () => Promise<Cupom[]>;
    salvarCupom: (c: Omit<Cupom, "id" | "usos" | "desconto" | "vendas"> & { id?: string }) => Promise<string | null>;
    removerCupom: (id: string) => Promise<string | null>;
    recarregar: () => Promise<void>;
    /** Chama as integrações do servidor (/api/loja/...) com a sessão de quem está no painel. */
    servidorLoja: <T = Record<string, unknown>>(acao: string, corpo: Record<string, unknown>) => Promise<T & { erro?: string }>;
    integracoes: () => Promise<Integracoes | null>;
    /** Pedidos e vendas que vieram de anúncio da Meta (30 dias) */
    metaVendas: () => Promise<{ pedidos: number; receita: number; avisadas: number } | null>;
    relatorio: (de: string, ate: string) => Promise<{ dados?: Relatorio; erro?: string }>;
    relatorioPedidos: (de: string, ate: string) => Promise<Record<string, unknown>[]>;
    notas: (orderIds: string[]) => Promise<NotaFiscal[]>;
    emitirNota: (orderId: string) => Promise<{ erro?: string; status?: string; url_danfe?: string | null; mensagem?: string | null }>;
    /** Demonstração: coloca um pedido no quadro da cozinha (o modo real recebe pelo banco). */
    pedidoLocal: (p: Pedido) => void;
  };
};

/** Rotas de integração da loja no servidor. Leva a sessão de quem está logado (o servidor confere o papel). */
async function chamarServidor<T = Record<string, unknown>>(acao: string, corpo: Record<string, unknown>): Promise<T & { erro?: string }> {
  const { data } = supabase ? await supabase.auth.getSession() : { data: { session: null } };
  const tok = data.session?.access_token;
  try {
    const r = await fetch(`/api/loja/${acao}`, { method: "POST", headers: { "Content-Type": "application/json", ...(tok ? { Authorization: `Bearer ${tok}` } : {}) }, body: JSON.stringify(corpo) });
    const j = await r.json().catch(() => ({ erro: `Servidor respondeu ${r.status}` }));
    return (r.ok ? j : { ...j, erro: j.erro || `Servidor respondeu ${r.status}` }) as T & { erro?: string };
  } catch {
    return { erro: "Não consegui falar com o servidor." } as T & { erro?: string };
  }
}

/** Distância em linha reta (km) entre dois pontos [lon, lat]. */
function distanciaKm(a: [number, number], b: [number, number]) {
  const r = Math.PI / 180;
  const dLat = (b[1] - a[1]) * r;
  const dLon = (b[0] - a[0]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Demonstração: relatório montado com os pedidos de exemplo. */
function relatorioDemo(ps: Pedido[], de: string, ate: string): Relatorio {
  const val = ps;
  const soma = (f: (p: Pedido) => number, l = val) => Math.round(l.reduce((s, p) => s + f(p), 0) * 100) / 100;
  const por_forma: Record<string, number> = {};
  const por_canal: Record<string, { pedidos: number; total: number }> = {};
  for (const p of val) {
    const f = p.forma ?? "pix";
    por_forma[f] = (por_forma[f] ?? 0) + p.total;
    const c = String(p.modo).startsWith("Mesa") ? "Salão" : String(p.modo);
    por_canal[c] = { pedidos: (por_canal[c]?.pedidos ?? 0) + 1, total: (por_canal[c]?.total ?? 0) + p.total };
  }
  const dias: { dia: string; pedidos: number; total: number }[] = [];
  const ini = new Date(de + "T12:00:00"),
    fim = new Date(ate + "T12:00:00");
  for (let d = new Date(ini), k = 0; d <= fim && k < 400; d.setDate(d.getDate() + 1), k++) {
    const n = 8 + ((d.getDate() * 7) % 13);
    dias.push({ dia: d.toISOString().slice(0, 10), pedidos: n, total: Math.round(n * 58.9 * 100) / 100 });
  }
  const total = dias.reduce((s, x) => s + x.total, 0),
    pedidosN = dias.reduce((s, x) => s + x.pedidos, 0);
  const fator = soma((p) => p.total) ? total / soma((p) => p.total) : 1;
  return {
    pedidos: pedidosN,
    cancelados: Math.round(pedidosN * 0.02),
    valor_cancelado: Math.round(total * 0.02),
    bruto: Math.round(total * 0.93),
    descontos: Math.round(total * 0.03),
    taxas_entrega: Math.round(total * 0.08),
    embalagens: Math.round(total * 0.02),
    total: Math.round(total * 100) / 100,
    recebido: Math.round(total * 0.97),
    a_receber: Math.round(total * 0.03),
    clientes: Math.round(pedidosN * 0.6),
    notas: 0,
    por_forma: Object.fromEntries(Object.entries(por_forma).map(([k, v]) => [k, Math.round(v * fator)])),
    por_canal: Object.fromEntries(Object.entries(por_canal).map(([k, v]) => [k, { pedidos: Math.round((v.pedidos * fator) / 60) || 1, total: Math.round(v.total * fator) }])),
    por_dia: dias,
    produtos: [
      ["X-Bacon Duplo", 0.22],
      ["Smash Bacon", 0.17],
      ["Combo Casal", 0.14],
      ["Batata Rústica", 0.09],
      ["Milkshake", 0.06],
    ].map(([n, f]) => ({ nome: n as string, qtd: Math.round(pedidosN * (f as number) * 1.4), total: Math.round(total * (f as number)) })),
  };
}

const Ctx = createContext<Dados | null>(null);
export const useDados = () => {
  const d = useContext(Ctx);
  if (!d) throw new Error("useDados fora do provedor");
  return d;
};

const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const PAG: Record<string, Pedido["pag"]> = { pix: "Pix pago", cartao: "Cartão online", dinheiro: "Dinheiro (troco p/ 100)", maquininha: "Maquininha" };
export type Avaliacao = { pedidoId: string; num: number; cliente: string; tel?: string; nota: number; comentario: string | null; quando: string };
const haDias = (d: number, h = 0) => new Date(Date.now() - d * 86400e3 - h * 3600e3).toISOString();
// exemplos da demonstração (e o que o visitante avaliar na loja de teste)
const AVALIACOES_DEMO: Avaliacao[] = [
  { pedidoId: "demo-a1", num: 1046, cliente: "Juliana Prado", tel: "(21) 98123-4410", nota: 5, comentario: "Chegou quentinho e muito rápido. O smash da Penha é o melhor da região!", quando: haDias(0, 2) },
  { pedidoId: "demo-a2", num: 1043, cliente: "Marcos Vinícius", tel: "(21) 98160-4523", nota: 3, comentario: "Batata chegou meio murcha, o burger estava ótimo.", quando: haDias(0, 5) },
  { pedidoId: "demo-a3", num: 1039, cliente: "Ana Beatriz", tel: "(21) 98197-4636", nota: 5, comentario: null, quando: haDias(1) },
  { pedidoId: "demo-a4", num: 1031, cliente: "Rafael Costa", tel: "(21) 98234-4749", nota: 4, comentario: "Muito bom, só demorou um pouco mais que a previsão.", quando: haDias(2) },
  { pedidoId: "demo-a5", num: 1024, cliente: "Camila Rocha", tel: "(21) 98271-4862", nota: 5, comentario: "Perfeito como sempre ❤️", quando: haDias(4) },
  { pedidoId: "demo-a6", num: 1017, cliente: "Bruno Lima", tel: "(21) 98308-4975", nota: 2, comentario: "Veio sem o molho que pedi.", quando: haDias(6) },
];
const fmtTel = (t: string) => (t.length === 11 ? `(${t.slice(0, 2)}) ${t.slice(2, 7)}-${t.slice(7)}` : t);

const pulsoDemo: Pulso = { ...M.pulsoResumo, voltaram: 41, total: M.FREGUESES.length, comissao: 0.12 };
// Loja real começa vazia: nada do restaurante de demonstração aparece enquanto carrega (ou se não carregar).
const REAL = MODO === "real";
const LOJA_VAZIA: Loja = { ...M.LOJA, nome: "", slug: SLUG, bairro: "", nota: 0, avaliacoes: 0, horario: "" };
const PULSO_VAZIO: Pulso = { risco: 0, recuperado: 0, voltaram: 0, ritmo: 0, atrasado: 0, sumindo: 0, total: 0, comissao: 0.12 };

export function DadosProvider({ children }: { children: React.ReactNode }) {
  const [sessao, setSessao] = useState<Session | null>(null);
  const [carregando, setCarregando] = useState(MODO === "real");
  const [erro, setErro] = useState<string | null>(null);
  const [semAcesso, setSemAcesso] = useState(false);
  // função de quem entrou: dono, gerente, caixa, cozinha, garcom ou entregador
  const [papel, setPapel] = useState<Papel>(MODO === "demo" ? "dono" : null);
  // rede: unidades que este login abre; central = vê todas (sem unidade fixa)
  const [lojas, setLojas] = useState<MinhaLoja[]>(MODO === "demo" ? M.UNIDADES_DEMO : []);
  const [central, setCentral] = useState(MODO === "demo");
  const [plano, setPlano] = useState<PlanoLoja>(PLANO_COMPLETO);
  const [loja, setLoja] = useState<Loja>(REAL ? LOJA_VAZIA : M.LOJA);
  const [zonas, setZonas] = useState<Zona[]>(() => (REAL ? [] : M.ZONAS).map((z) => ({ ...z, bairros: [...z.bairros] })));
  const [cardapio, setCardapio] = useState<Produto[]>(REAL ? [] : M.CARDAPIO);
  const [categorias, setCategorias] = useState<string[]>(REAL ? [] : M.CATEGORIAS);
  const [catCardapio, setCatCardapio] = useState<Record<string, 0 | 1 | 2>>({});
  const [catCanal, setCatCanal] = useState<Record<string, M.Canal>>({});
  const [fregueses, setFregueses] = useState<Freguês[]>(REAL ? [] : M.FREGUESES);
  const [pedidos, setPedidos] = useState<Pedido[]>(REAL ? [] : M.PEDIDOS);
  const [pulso, setPulso] = useState<Pulso>(REAL ? PULSO_VAZIO : pulsoDemo);
  const [semana, setSemana] = useState<DiaSemana[]>(REAL ? [] : M.VENDAS_SEMANA);
  const [demanda, setDemanda] = useState<Record<string, number>>(REAL ? {} : M.DEMANDA_FORA);

  // ---------- leitura pública: loja, zonas, cardápio ----------
  const carregarPublico = useCallback(async () => {
    if (!supabase) return;
    const { data: s, error } = await supabase
      .from("stores")
      .select(
        "id,nome,slug,bairro,cidade,lon,lat,nota,avaliacoes,horario,aberta,publicada,demonstracao,pix_chave,pix_nome,pix_cidade,descricao,whatsapp,instagram,logo_url,capa_url,rua,numero,cep,horarios,pausa_ate,extra_min,extra_ate,aceita_pix,aceita_cartao,aceita_dinheiro,entrega_ativa,retirada_ativa,pedido_minimo_geral,taxa_embalagem,cashback_ativo,cashback_percentual,cashback_minimo_uso,cashback_validade_dias,servico_padrao,couvert_padrao,org_id,relatorios_ativo,prejuizo_alerta,cardapios_duplos,cardapio_ativo,cardapio_nomes,cardapio_auto,cardapio_horas,pagamento_online,pagamento_online_ok,pix_na_entrega,fator_trajeto,meta_pixel_id,meta_capi,whatsapp_ativo,whatsapp_ok,whatsapp_eventos,nfce_ativo,nfce_ok,nfce_automatica,nfce_cnpj,nfce_producao,nfce_ncm,cor_marca,maquininha_ativo,maquininha_provedor,maquininha_aparelhos",
      )
      .eq("slug", SLUG)
      .single();
    if (error || !s) {
      // sem linha = endereço errado ou loja fora do ar (só a equipe vê loja fora do ar)
      setErro(error && error.code !== "PGRST116" ? "Não foi possível abrir a loja agora. Tente de novo em instantes." : "FORA_DO_AR");
      setCarregando(false);
      return;
    }
    const coord: [number, number] = s.lon != null && s.lat != null ? [Number(s.lon), Number(s.lat)] : M.LOJA.coord;
    setLoja({
      ...M.LOJA,
      ...s,
      cidade: s.cidade || M.LOJA.cidade,
      coord,
      nota: Number(s.nota),
      ligada: s.aberta,
      aberto: s.aberta,
      pedido_minimo_geral: Number(s.pedido_minimo_geral ?? 0),
      taxa_embalagem: Number(s.taxa_embalagem ?? 0),
      fator_trajeto: Number(s.fator_trajeto ?? 1),
      cashback_percentual: Number(s.cashback_percentual ?? 0),
      cashback_minimo_uso: Number(s.cashback_minimo_uso ?? 0),
    } as Loja);
    const [{ data: zs }, { data: zb }, { data: zm }, { data: cats }, { data: prods }] = await Promise.all([
      supabase.from("delivery_zones").select("*").eq("store_id", s.id).order("ordem"),
      supabase.from("zone_bairros").select("zone_id, bairro_id, taxa, cor").eq("store_id", s.id),
      supabase.from("zone_municipios").select("zone_id, municipio_cod").eq("store_id", s.id),
      supabase.from("categories").select("id,nome,ordem,cardapio,canal").eq("store_id", s.id).order("ordem"),
      supabase.from("products").select("id,nome,descricao,preco,preco_promo,preco_delivery,dias,foto_url,arte,tags,esgotado,mais_pedido,ordem,categories(nome),option_groups(id,nome,min,max,ordem,tamanho,options(id,nome,preco,ordem))").eq("store_id", s.id).order("ordem"),
    ]);
    setZonas(
      (zs ?? []).map((z) => ({
        id: z.id,
        nome: z.nome,
        cor: z.cor,
        taxa: Number(z.taxa),
        tempo: [z.tempo_min, z.tempo_max] as [number, number],
        minimo: Number(z.pedido_minimo),
        gratisAcima: z.gratis_acima ? Number(z.gratis_acima) : undefined,
        raioKm: z.raio_km != null ? Number(z.raio_km) : undefined,
        bairros: (zb ?? []).filter((x) => x.zone_id === z.id).map((x) => x.bairro_id as string),
        taxasBairro: Object.fromEntries((zb ?? []).filter((x) => x.zone_id === z.id && x.taxa != null).map((x) => [x.bairro_id as string, Number(x.taxa)])),
        coresBairro: Object.fromEntries((zb ?? []).filter((x) => x.zone_id === z.id && x.cor).map((x) => [x.bairro_id as string, x.cor as string])),
        municipios: (zm ?? []).filter((x) => x.zone_id === z.id).map((x) => x.municipio_cod as string),
      })),
    );
    setCategorias((cats ?? []).map((c) => c.nome));
    setCatCardapio(Object.fromEntries((cats ?? []).map((c) => [c.nome, (c.cardapio === 2 ? 2 : c.cardapio === 0 ? 0 : 1) as 0 | 1 | 2])));
    setCatCanal(Object.fromEntries((cats ?? []).map((c) => [c.nome, (c.canal === "salao" || c.canal === "delivery" ? c.canal : "todos") as M.Canal])));
    setCardapio(
      (prods ?? []).map((p) => ({
        id: p.id,
        cat: (p.categories as unknown as { nome: string }).nome,
        nome: p.nome,
        desc: p.descricao ?? "",
        preco: Number(p.preco),
        promo: p.preco_promo ? Number(p.preco_promo) : undefined,
        arte: p.arte as M.Arte,
        foto: p.foto_url ?? undefined,
        tags: p.tags,
        esgotado: p.esgotado,
        maisPedido: p.mais_pedido,
        precoDelivery: p.preco_delivery != null ? Number(p.preco_delivery) : undefined,
        dias: p.dias?.length ? (p.dias as number[]) : undefined,
        grupos: ((p.option_groups as unknown as { id: string; nome: string; min: number; max: number; ordem: number; tamanho: boolean; options: { id: string; nome: string; preco: number; ordem: number }[] }[]) ?? [])
          .sort((a, b) => a.ordem - b.ordem)
          .map((g) => ({ nome: g.nome, min: g.min, max: g.max, tamanho: !!g.tamanho || undefined, itens: g.options.sort((a, b) => a.ordem - b.ordem).map((o) => ({ id: o.id, nome: o.nome, preco: Number(o.preco) })) })),
      })),
    );
  }, []);

  // ---------- leitura do painel (precisa estar logado) ----------
  const carregarPainel = useCallback(async (storeId?: string, orgId?: string) => {
    if (!supabase || !storeId || !orgId) return;
    const desde = new Date(Date.now() - 14 * 3600 * 1000).toISOString();
    const [{ data: cp, error: e1 }, { data: ps }, { data: ords }, { data: dem }] = await Promise.all([
      // só os fregueses desta empresa (quem tem acesso a duas empresas não pode ver uma na outra)
      supabase.from("customer_lista").select("*").eq("org_id", orgId).order("gasto", { ascending: false }).limit(2000),
      supabase.rpc("pulse_summary", { p_store: storeId }),
      supabase
        .from("orders")
        .select(
          "id,numero,status,modo,mesa,total,subtotal,taxa_entrega,taxa_embalagem,desconto,servico,couvert,zone_id,pagamento,pago,motoboy,observacao,created_at,endereco,troco_para,canal,pix_na_entrega,cancelamento_pedido_em,cancelamento_pedido_motivo,customers(nome,telefone),order_items(nome,qtd,unit,escolhas,obs)",
        )
        .eq("store_id", storeId)
        .gte("created_at", desde)
        .order("created_at", { ascending: false })
        .limit(80),
      supabase.rpc("demanda_fora", { p_store: storeId }),
    ]);
    if (e1) {
      setErro("Sua conta ainda não tem acesso a esta loja.");
      return;
    }
    setFregueses(
      (cp ?? []).map((c) => ({
        id: c.id,
        nome: c.nome,
        tel: fmtTel(c.telefone),
        bairro: c.bairro ?? "Sem bairro",
        bairroId: c.bairro_id ?? undefined,
        pedidos: c.pedidos,
        ticket: Number(c.ticket),
        intervalo: c.intervalo,
        diasDesde: c.dias_desde,
        favorito: c.favorito ?? "—",
        status: c.status,
        nivel: c.nivel,
        canal: c.canal ?? "Loja própria",
        horario: c.dow !== null ? `${["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"][c.dow]}, ${c.hora}h` : "—",
        aniversario: c.aniversario ? new Date(c.aniversario + "T12:00").toLocaleDateString("pt-BR", { day: "numeric", month: "short" }) : undefined,
        tags: c.tags ?? [],
        pontos: Math.round(Number(c.gasto)),
        etapa: c.etapa ?? undefined,
        obs: c.obs ?? undefined,
        aceitaMarketing: !!c.aceita_marketing,
        aniversarioISO: c.aniversario ?? undefined,
      })),
    );
    if (ps) {
      setPulso(ps as Pulso);
      setSemana(
        ((ps as { semana: { dia: string; propria: number }[] }).semana ?? []).map((d) => ({
          dia: DIAS[new Date(d.dia + "T12:00").getDay()],
          propria: Number(d.propria),
          marketplace: 0,
        })),
      );
    }
    setPedidos(
      (ords ?? [])
        .filter((o) => o.status !== "cancelado")
        .map((o) => ({
          id: o.id,
          num: o.numero,
          cliente: o.modo === "mesa" ? `Mesa ${o.mesa ?? ""}` : ((o.customers as unknown as { nome: string } | null)?.nome ?? (o.modo === "balcao" ? o.observacao || "Balcão" : "Cliente")),
          bairro: o.modo === "retirada" ? "Retirada" : o.modo === "balcao" ? "Balcão" : o.modo === "mesa" ? "Salão" : ((o.endereco as { bairro?: string } | null)?.bairro ?? ""),
          itens: ((o.order_items as unknown as { nome: string; qtd: number; escolhas: string[] }[]) ?? []).flatMap((i) => [`${i.qtd}x ${i.nome}`, ...(i.escolhas?.length ? [`+ ${i.escolhas.join(", ")}`] : [])]),
          total: Number(o.total),
          pag: o.pagamento === "pix" && !o.pago ? ("Pix pendente" as Pedido["pag"]) : o.pagamento === "dinheiro" ? ((o.troco_para ? `Dinheiro (troco p/ ${Number(o.troco_para)})` : "Dinheiro") as Pedido["pag"]) : PAG[o.pagamento],
          troco: o.troco_para ? Number(o.troco_para) : undefined,
          modo: o.modo === "entrega" ? "Entrega" : o.modo === "retirada" ? "Retirada" : o.modo === "balcao" ? "Balcão" : (`Mesa ${o.mesa ?? ""}` as Pedido["modo"]),
          min: Math.max(0, Math.round((Date.now() - new Date(o.created_at).getTime()) / 60000)),
          status: o.status,
          motoboy: o.motoboy ?? undefined,
          nota: o.observacao ?? undefined,
          tel: (o.customers as unknown as { telefone?: string } | null)?.telefone ? fmtTel((o.customers as unknown as { telefone: string }).telefone) : undefined,
          endereco: (o.endereco as Pedido["endereco"]) ?? undefined,
          pago: o.pago,
          forma: o.pagamento,
          criadoEm: o.created_at,
          anuncio: o.canal === "Anúncio da Meta",
          pixEntrega: !!o.pix_na_entrega,
          pedidoCancelamento: o.cancelamento_pedido_em ? (o.cancelamento_pedido_motivo ?? "") : undefined,
          linhas: ((o.order_items as unknown as { nome: string; qtd: number; unit: number; escolhas: unknown[]; obs: string | null }[]) ?? []).map((i) => ({
            qtd: i.qtd,
            nome: i.nome,
            valor: Number(i.unit) * i.qtd,
            escolhas: (i.escolhas ?? []).map((e) => (typeof e === "string" ? e : String((e as { nome?: string }).nome ?? ""))).filter(Boolean),
            obs: i.obs,
          })),
          subtotal: Number(o.subtotal ?? 0),
          taxaEntrega: Number(o.taxa_entrega ?? 0),
          taxaEmbalagem: Number(o.taxa_embalagem ?? 0),
          desconto: Number(o.desconto ?? 0),
          servico: Number(o.servico ?? 0),
          couvert: Number(o.couvert ?? 0),
          zonaId: o.zone_id ?? null,
        })),
    );
    setDemanda(Object.fromEntries(((dem as { bairro_id: string; tentativas: number }[]) ?? []).filter((d) => d.bairro_id).map((d) => [d.bairro_id, Number(d.tentativas)])));
  }, []);

  const recarregar = useCallback(async () => {
    await carregarPublico();
  }, [carregarPublico]);

  useEffect(() => {
    if (!supabase) return;
    (async () => {
      const { data } = await supabase.auth.getSession();
      setSessao(data.session);
      await carregarPublico();
      setCarregando(false);
    })();
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSessao(s));
    return () => sub.subscription.unsubscribe();
  }, [carregarPublico]);

  // Entrou (ou saiu): a loja que ainda não está no ar só é lida por quem é dono dela.
  const usuario = sessao?.user.id;
  useEffect(() => {
    if (!supabase || !usuario) return;
    setErro(null);
    carregarPublico();
  }, [usuario, carregarPublico]);

  // Ao entrar: aceita convites do e-mail e abre a loja da qual a pessoa é dona ou equipe.
  useEffect(() => {
    if (!supabase || !sessao) return;
    (async () => {
      await supabase.rpc("aceitar_convites");
      const publica = /^#(loja|mesa|bio|pesquisa|termos|privacidade)/.test(window.location.hash) || (!window.location.hash.replace("#", "") && !!slugDoEndereco);
      // rede: o login pode ter várias unidades (central) ou só uma (equipe de unidade)
      const { data: ml, error: eml } = await supabase.rpc("minhas_lojas");
      if (!eml && Array.isArray(ml)) {
        const lista = ml as MinhaLoja[];
        const aqui = lista.find((l) => l.slug === SLUG);
        if (aqui) {
          const daEmpresa = lista.filter((l) => l.org_id === aqui.org_id);
          setLojas(daEmpresa);
          setCentral(aqui.central);
          setSemAcesso(false);
          setPapel((aqui.papel as Papel) ?? null);
          const { data: pl } = await supabase.rpc("meu_plano", { p_org: aqui.org_id });
          if (pl) setPlano(pl as PlanoLoja);
          return;
        }
        if (lista.length && !publica) {
          // abre a unidade a que tem acesso (a última usada, se ainda tiver acesso a ela)
          let guardada: string | null = null;
          try {
            guardada = localStorage.getItem("fregues-loja");
          } catch {
            /* segue */
          }
          const destino = (lista.find((l) => l.slug === guardada) ?? lista[0]).slug;
          if (destino !== SLUG) {
            try {
              localStorage.setItem("fregues-loja", destino);
            } catch {
              /* segue pelo endereço */
            }
            window.location.search = `?r=${destino}`;
            return;
          }
        }
        setSemAcesso(true);
        return;
      }
      const { data: ms } = await supabase.from("memberships").select("org_id").eq("user_id", sessao.user.id);
      const orgs = (ms ?? []).map((m) => m.org_id as string);
      // já está na loja dele: segue
      const { data: atual } = await supabase.from("stores").select("org_id").eq("slug", SLUG).maybeSingle();
      if (atual && orgs.includes(atual.org_id as string)) {
        setSemAcesso(false);
        const [{ data: pp }, { data: pl }] = await Promise.all([supabase.rpc("meu_papel", { p_org: atual.org_id }), supabase.rpc("meu_plano", { p_org: atual.org_id })]);
        setPapel((pp as Papel) ?? null);
        if (pl) setPlano(pl as PlanoLoja);
        return;
      }
      // tem loja, mas o endereço é de outra: vai para a dele (só no painel; nas telas públicas, como a loja de outro restaurante, fica onde está)
      if (orgs.length && !publica) {
        const { data: st } = await supabase.from("stores").select("slug").in("org_id", orgs).order("created_at").limit(1);
        const slug = st?.[0]?.slug;
        if (slug && slug !== SLUG) {
          try {
            localStorage.setItem("fregues-loja", slug);
          } catch {
            /* sem armazenamento: segue pelo endereço */
          }
          window.location.search = `?r=${slug}`;
          return;
        }
      }
      // este login não é de nenhuma loja (ou não é desta)
      setSemAcesso(true);
    })();
  }, [sessao]);

  useEffect(() => {
    if (!supabase || !sessao || !loja.id) return;
    carregarPainel(loja.id, loja.org_id);
    const canal = supabase
      .channel("pedidos-" + loja.id)
      .on("postgres_changes", { event: "*", schema: "public", table: "orders", filter: `store_id=eq.${loja.id}` }, () => carregarPainel(loja.id, loja.org_id))
      .subscribe();
    const t = setInterval(() => carregarPainel(loja.id, loja.org_id), 60000);
    return () => {
      supabase.removeChannel(canal);
      clearInterval(t);
    };
  }, [sessao, loja.id, loja.org_id, carregarPainel]);

  // ---------- ações ----------
  const acoes: Dados["acoes"] = useMemo(
    () => ({
      async entrar(email, senha) {
        if (!supabase) return null;
        const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
        return error ? "E-mail ou senha incorretos." : null;
      },
      async salvarLoja(c) {
        if (!supabase || !loja.id) {
          setLoja((l) => ({ ...l, ...c }));
          return null;
        }
        const { error } = await supabase.from("stores").update(c).eq("id", loja.id);
        if (error) return error.message;
        setLoja((l) => ({ ...l, ...c, ...(c.lon != null && c.lat != null ? { coord: [c.lon, c.lat] as [number, number] } : {}) }));
        return null;
      },
      async publicarLoja(noAr) {
        if (!supabase || !loja.id) return null;
        const { error } = await supabase.rpc("loja_publicar", { p_store: loja.id, p_no_ar: noAr });
        if (error) return error.message;
        setLoja((l) => ({ ...l, publicada: noAr }));
        return null;
      },
      async trocarSenha(nova) {
        if (!supabase) return null;
        if (nova.length < 8) return "A senha precisa ter pelo menos 8 caracteres.";
        const { error } = await supabase.auth.updateUser({ password: nova, data: { trocar_senha: false } });
        if (!error) return null;
        return /different from the old/i.test(error.message) ? "A nova senha precisa ser diferente da atual." : /weak|short/i.test(error.message) ? "Senha fraca: use pelo menos 8 caracteres, misturando letras e números." : error.message;
      },
      async trocarEmail(novo, senhaAtual) {
        if (!supabase) return null;
        const { data } = await supabase.auth.getSession();
        const r = await fetch("/api/conta/email", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` },
          body: JSON.stringify({ novo, senha: senhaAtual }),
        }).catch(() => null);
        const c = r ? await r.json().catch(() => ({})) : {};
        if (!r || !r.ok) return c.erro || "Não consegui trocar o e-mail agora.";
        await supabase.auth.refreshSession();
        return null;
      },
      async sair() {
        await supabase?.auth.signOut();
        try {
          localStorage.removeItem("fregues-loja");
        } catch {
          /* nada */
        }
      },
      async moverBairro(id, destino) {
        setZonas((zs) => zs.map((z) => ({ ...z, bairros: z.id === destino ? [...z.bairros.filter((b) => b !== id), id] : z.bairros.filter((b) => b !== id) })));
        if (!supabase || !loja.id) return;
        await supabase.from("zone_bairros").delete().eq("store_id", loja.id).eq("bairro_id", id);
        if (destino) await supabase.from("zone_bairros").insert({ zone_id: destino, bairro_id: id, store_id: loja.id });
      },
      async pintarBairros(zonaId, colocar, tirar) {
        setZonas((zs) =>
          zs.map((z) => ({
            ...z,
            bairros: z.id === zonaId ? [...z.bairros.filter((b) => !tirar.includes(b) && !colocar.includes(b)), ...colocar] : z.bairros.filter((b) => !colocar.includes(b)),
          })),
        );
        if (!supabase || !loja.id) return null;
        if (tirar.length) {
          const { error } = await supabase.from("zone_bairros").delete().eq("store_id", loja.id).eq("zone_id", zonaId).in("bairro_id", tirar);
          if (error) return error.message;
        }
        if (colocar.length) {
          await supabase.from("zone_bairros").delete().eq("store_id", loja.id).in("bairro_id", colocar);
          const { error } = await supabase.from("zone_bairros").insert(colocar.map((b) => ({ zone_id: zonaId, bairro_id: b, store_id: loja.id })));
          if (error) return error.message;
        }
        return null;
      },
      async taxaDoBairro(bairroId, taxa) {
        setZonas((zs) =>
          zs.map((z) => {
            if (!z.bairros.includes(bairroId)) return z;
            const t = { ...(z.taxasBairro ?? {}) };
            if (taxa == null) delete t[bairroId];
            else t[bairroId] = taxa;
            return { ...z, taxasBairro: t };
          }),
        );
        if (!supabase || !loja.id) return null;
        const { error } = await supabase.from("zone_bairros").update({ taxa }).eq("store_id", loja.id).eq("bairro_id", bairroId);
        return error ? error.message : null;
      },
      async corDoBairro(bairroId, cor) {
        setZonas((zs) =>
          zs.map((z) => {
            if (!z.bairros.includes(bairroId)) return z;
            const c = { ...(z.coresBairro ?? {}) };
            if (cor == null) delete c[bairroId];
            else c[bairroId] = cor;
            return { ...z, coresBairro: c };
          }),
        );
        if (!supabase || !loja.id) return null;
        const { error } = await supabase.from("zone_bairros").update({ cor }).eq("store_id", loja.id).eq("bairro_id", bairroId);
        return error ? error.message : null;
      },
      async atenderMunicipio(cod, destino) {
        setZonas((zs) =>
          zs.map((z) => {
            const ms = (z.municipios ?? []).filter((m) => m !== cod);
            return { ...z, municipios: z.id === destino ? [...ms, cod] : ms };
          }),
        );
        if (!supabase || !loja.id) return;
        await supabase.from("zone_municipios").delete().eq("store_id", loja.id).eq("municipio_cod", cod);
        if (destino) await supabase.from("zone_municipios").insert({ zone_id: destino, municipio_cod: cod, store_id: loja.id });
      },
      async editarZona(id, campo, valor) {
        setZonas((zs) => zs.map((z) => (z.id !== id ? z : campo === "t1" ? { ...z, tempo: [z.tempo[0], valor] } : { ...z, [campo]: valor })));
        if (!supabase || Number.isNaN(valor)) return;
        const col = campo === "taxa" ? { taxa: valor } : campo === "minimo" ? { pedido_minimo: valor } : { tempo_max: valor };
        await supabase.from("delivery_zones").update(col).eq("id", id);
      },
      async salvarFregueses(lista) {
        if (!lista.length) return { erro: "Nenhum freguês para salvar" };
        if (!supabase) {
          const novos = lista.map((x) => ({ ...x, tel: x.telefone.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "") })).filter((x) => x.nome.trim() && x.tel.length >= 10 && x.tel.length <= 11);
          setFregueses((fs) => {
            const porTel = new Map(fs.map((f) => [f.tel.replace(/\D/g, ""), f]));
            for (const x of novos) {
              const ja = porTel.get(x.tel);
              if (ja) porTel.set(x.tel, { ...ja, nome: x.nome.trim(), tags: x.tags?.length ? x.tags : ja.tags, obs: x.obs ?? ja.obs, aceitaMarketing: ja.aceitaMarketing || x.aceitaMarketing });
              else
                porTel.set(x.tel, {
                  id: "f" + x.tel,
                  nome: x.nome.trim(),
                  tel: fmtTel(x.tel),
                  bairro: "Sem bairro",
                  pedidos: 0,
                  ticket: 0,
                  intervalo: 14,
                  diasDesde: 0,
                  favorito: "—",
                  status: "ritmo",
                  nivel: "Visitante",
                  canal: "Salão",
                  horario: "—",
                  tags: x.tags ?? [],
                  pontos: 0,
                  obs: x.obs,
                  aceitaMarketing: !!x.aceitaMarketing,
                  aniversarioISO: x.aniversario,
                  aniversario: x.aniversario ? new Date(x.aniversario + "T12:00").toLocaleDateString("pt-BR", { day: "numeric", month: "short" }) : undefined,
                });
            }
            return [...porTel.values()];
          });
          return { n: novos.length };
        }
        if (!loja.id) return { erro: "Loja não carregada" };
        let total = 0;
        for (let i = 0; i < lista.length; i += 500) {
          const parte = lista.slice(i, i + 500).map((x) => ({ nome: x.nome, telefone: x.telefone, aniversario: x.aniversario ?? "", tags: x.tags ?? [], obs: x.obs ?? "", aceita_marketing: !!x.aceitaMarketing }));
          const { data, error } = await supabase.rpc("fregueses_salvar", { p_store: loja.id, p_lista: parte });
          if (error) return { erro: error.message, n: total };
          total += Number(data ?? 0);
        }
        await carregarPainel(loja.id, loja.org_id);
        return { n: total };
      },
      async editarFregues(id, c) {
        setFregueses((fs) =>
          fs.map((f) =>
            f.id !== id
              ? f
              : {
                  ...f,
                  ...c,
                  ...(c.aniversarioISO !== undefined ? { aniversario: c.aniversarioISO ? new Date(c.aniversarioISO + "T12:00").toLocaleDateString("pt-BR", { day: "numeric", month: "short" }) : undefined } : {}),
                },
          ),
        );
        if (!supabase) return null;
        const col: Record<string, unknown> = {};
        if (c.nome !== undefined) col.nome = c.nome.trim();
        if (c.obs !== undefined) col.obs = c.obs.trim() || null;
        if (c.tags !== undefined) col.tags = c.tags;
        if (c.aniversarioISO !== undefined) col.aniversario = c.aniversarioISO || null;
        if (c.aceitaMarketing !== undefined) {
          col.aceita_marketing = c.aceitaMarketing;
          if (c.aceitaMarketing) col.aceita_marketing_em = new Date().toISOString();
        }
        const { error } = await supabase.from("customers").update(col).eq("id", id);
        return error ? error.message : null;
      },
      async etapaFregues(id, etapa) {
        setFregueses((fs) => fs.map((f) => (f.id === id ? { ...f, etapa: etapa ?? undefined } : f)));
        if (supabase) await supabase.from("customers").update({ etapa }).eq("id", id);
      },
      async salvarZona(id, c) {
        if (c.nome !== undefined && !c.nome.trim()) return "Dê um nome à zona";
        if (c.tempoMin !== undefined && c.tempoMax !== undefined && c.tempoMin > c.tempoMax) return "O tempo mínimo não pode passar do máximo";
        setZonas((zs) =>
          zs.map((z) =>
            z.id !== id
              ? z
              : {
                  ...z,
                  ...(c.nome !== undefined ? { nome: c.nome.trim() } : {}),
                  ...(c.cor !== undefined ? { cor: c.cor } : {}),
                  ...(c.taxa !== undefined ? { taxa: c.taxa } : {}),
                  ...(c.minimo !== undefined ? { minimo: c.minimo } : {}),
                  ...(c.gratisAcima !== undefined ? { gratisAcima: c.gratisAcima ?? undefined } : {}),
                  ...(c.raioKm !== undefined ? { raioKm: c.raioKm ?? undefined } : {}),
                  tempo: [c.tempoMin ?? z.tempo[0], c.tempoMax ?? z.tempo[1]] as [number, number],
                },
          ),
        );
        if (!supabase) return null;
        const col: Record<string, unknown> = {};
        if (c.nome !== undefined) col.nome = c.nome.trim();
        if (c.cor !== undefined) col.cor = c.cor;
        if (c.taxa !== undefined) col.taxa = c.taxa;
        if (c.minimo !== undefined) col.pedido_minimo = c.minimo;
        if (c.tempoMin !== undefined) col.tempo_min = c.tempoMin;
        if (c.tempoMax !== undefined) col.tempo_max = c.tempoMax;
        if (c.raioKm !== undefined) col.raio_km = c.raioKm;
        if (c.gratisAcima !== undefined) col.gratis_acima = c.gratisAcima;
        const { error } = await supabase.from("delivery_zones").update(col).eq("id", id);
        return error ? error.message : null;
      },
      async criarZona(nome, cor) {
        const n = nome.trim();
        if (!n) return "Dê um nome à zona";
        if (zonas.some((z) => z.nome.toLowerCase() === n.toLowerCase())) return "Já existe uma zona com esse nome";
        if (!supabase) {
          const km = n.match(/(\d+(?:[.,]\d+)?)\s*km/i);
          setZonas((zs) => [...zs, { id: "z" + Date.now(), nome: n, cor, taxa: 0, tempo: [30, 45], minimo: 0, raioKm: km ? Number(km[1].replace(",", ".")) : undefined, bairros: [], municipios: [] }]);
          return null;
        }
        if (!loja.id) return "Loja não carregada";
        const km = n.match(/(\d+(?:[.,]\d+)?)\s*km/i);
        const { error } = await supabase.from("delivery_zones").insert({ store_id: loja.id, nome: n, cor, taxa: 0, tempo_min: 30, tempo_max: 45, pedido_minimo: 0, ordem: zonas.length, raio_km: km ? Number(km[1].replace(",", ".")) : null });
        if (error) return error.message;
        await recarregar();
        return null;
      },
      async excluirZona(id) {
        setZonas((zs) => zs.filter((z) => z.id !== id));
        if (!supabase) return null;
        const { error } = await supabase.from("delivery_zones").delete().eq("id", id);
        if (error) {
          await recarregar();
          return error.message;
        }
        return null;
      },
      async interesseFora(coord, telefone, nome) {
        const tel = telefone.replace(/\D/g, "");
        if (tel.length < 10 || tel.length > 11) return "Informe seu WhatsApp com DDD";
        if (!supabase) return null;
        const { error } = await supabase.rpc("interesse_fora", { p_slug: SLUG, p_lon: coord[0], p_lat: coord[1], p_telefone: tel, p_nome: nome });
        return error ? error.message : null;
      },
      async leadsBairro(bairroId) {
        if (!supabase || !loja.id) {
          const n = demanda[bairroId] ?? 0;
          return Array.from({ length: Math.min(n, 6) }, (_, i) => ({
            id: `demo-${bairroId}-${i}`,
            telefone: `2198${String(7000000 + i * 13579).slice(0, 7)}`,
            nome: ["Ana", "Bruno", null, "Carla", "Diego", null][i] ?? null,
            quando: new Date(Date.now() - (i + 1) * 86400000 * 3).toISOString(),
            avisadoEm: null,
          }));
        }
        const { data } = await supabase.rpc("leads_bairro", { p_store: loja.id, p_bairro: bairroId });
        return ((data as { id: string; telefone: string; nome: string | null; quando: string; avisado_em: string | null }[]) ?? [])
          .map((l) => ({ id: l.id, telefone: l.telefone, nome: l.nome, quando: l.quando, avisadoEm: l.avisado_em }))
          .sort((a, b) => (a.avisadoEm ? 1 : 0) - (b.avisadoEm ? 1 : 0) || b.quando.localeCompare(a.quando));
      },
      async marcarAvisados(ids) {
        if (!supabase || !loja.id || !ids.length) return;
        await supabase.rpc("lead_avisado", { p_store: loja.id, p_ids: ids });
      },
      async toggleEsgotado(id) {
        let novo = false;
        setCardapio((l) =>
          l.map((p) => {
            if (p.id !== id) return p;
            novo = !p.esgotado;
            return { ...p, esgotado: novo };
          }),
        );
        if (supabase) await supabase.from("products").update({ esgotado: novo }).eq("id", id);
      },
      async criarCategoria(nome, qual = 1) {
        const n = nome.trim();
        if (!n) return "Dê um nome à categoria";
        if (categorias.some((c) => c.toLowerCase() === n.toLowerCase())) return "Já existe uma categoria com esse nome";
        setCategorias((cs) => [...cs, n]);
        setCatCardapio((m) => ({ ...m, [n]: qual }));
        if (!supabase || !loja.id) return null;
        const { error } = await supabase.from("categories").insert({ store_id: loja.id, nome: n, ordem: categorias.length, cardapio: qual });
        return error ? error.message : null;
      },
      async cardapioDaCategoria(nome, qual) {
        setCatCardapio((m) => ({ ...m, [nome]: qual }));
        if (!supabase || !loja.id) return null;
        const { error } = await supabase.from("categories").update({ cardapio: qual }).eq("store_id", loja.id).eq("nome", nome);
        return error ? error.message : null;
      },
      async canalDaCategoria(nome, canal) {
        setCatCanal((m) => ({ ...m, [nome]: canal }));
        if (!supabase || !loja.id) return null;
        const { error } = await supabase.from("categories").update({ canal }).eq("store_id", loja.id).eq("nome", nome);
        return error ? error.message : null;
      },
      async salvarProduto(p, opcoes) {
        const nome = p.nome.trim();
        const cat = p.categoria.trim();
        if (nome.length < 2) return "Dê um nome ao produto";
        if (!cat) return "Escolha uma categoria";
        const grupos = p.grupos.filter((g) => g.nome.trim()).map((g) => ({ ...g, nome: g.nome.trim(), itens: g.itens.filter((o) => o.nome.trim()) }));
        const tam = grupos.find((g) => g.tamanho);
        if (tam) {
          if (!tam.itens.length) return "Coloque o nome e o preço de cada tamanho";
          if (tam.itens.some((o) => !(o.preco > 0))) return "Coloque o preço de cada tamanho";
          p = { ...p, preco: Math.min(...tam.itens.map((o) => o.preco)), promo: undefined, precoDelivery: undefined };
        }
        if (!(p.preco >= 0)) return "Preço inválido";
        if (p.promo != null && p.promo >= p.preco) return "O preço promocional precisa ser menor que o preço normal";
        if (p.precoDelivery != null && !(p.precoDelivery >= 0)) return "Preço do delivery inválido";
        const dias = p.dias && p.dias.length > 0 && p.dias.length < 7 ? [...p.dias].sort() : undefined;
        if (!supabase) {
          setCategorias((cs) => (cs.some((c) => c.toLowerCase() === cat.toLowerCase()) ? cs : [...cs, cat]));
          const catFinal = categorias.find((c) => c.toLowerCase() === cat.toLowerCase()) ?? cat;
          const base = { cat: catFinal, nome, desc: p.descricao.trim(), preco: p.preco, promo: p.promo, foto: p.foto, esgotado: p.esgotado, maisPedido: p.maisPedido, grupos, precoDelivery: p.precoDelivery !== p.preco ? p.precoDelivery : undefined, dias };
          setCardapio((l) => (p.id ? l.map((x) => (x.id === p.id ? { ...x, ...base } : x)) : [...l, { id: "n" + Date.now() + Math.random().toString(36).slice(2, 6), arte: "sem", ...base }]));
          return null;
        }
        if (!loja.id) return "Loja não carregada";
        const { error } = await supabase.rpc("produto_salvar", {
          p_store: loja.id,
          p: {
            id: p.id ?? "",
            categoria: cat,
            nome,
            descricao: p.descricao,
            preco: p.preco,
            preco_promo: p.promo ?? "",
            preco_delivery: p.precoDelivery ?? "",
            dias: dias ?? [],
            foto_url: p.foto ?? "",
            mais_pedido: p.maisPedido,
            esgotado: p.esgotado,
            grupos: grupos.map((g) => ({ nome: g.nome, min: g.min, max: g.max, tamanho: !!g.tamanho, itens: g.itens.map((o) => ({ nome: o.nome, preco: o.preco })) })),
          },
        });
        if (error) return error.message;
        if (!opcoes?.semRecarregar) await recarregar();
        return null;
      },
      async excluirProduto(id) {
        setCardapio((l) => l.filter((p) => p.id !== id));
        if (!supabase) return null;
        const { error } = await supabase.from("products").delete().eq("id", id);
        if (error) {
          await recarregar();
          return error.message;
        }
        return null;
      },
      async enviarFoto(arquivo) {
        let blob: Blob;
        try {
          blob = await reduzirFoto(arquivo);
        } catch {
          return { erro: "Não consegui abrir essa imagem. Tente uma foto JPG ou PNG." };
        }
        if (!supabase) return { url: URL_.createObjectURL(blob) };
        if (!loja.id) return { erro: "Loja não carregada" };
        const caminho = `${loja.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.webp`;
        const { error } = await supabase.storage.from("produtos").upload(caminho, blob, { contentType: "image/webp", upsert: false });
        if (error) return { erro: "Não consegui enviar a foto: " + error.message };
        return { url: supabase.storage.from("produtos").getPublicUrl(caminho).data.publicUrl };
      },
      async renomearCategoria(antigo, novo) {
        const n = novo.trim();
        if (!n) return "Dê um nome à categoria";
        if (n !== antigo && categorias.some((c) => c.toLowerCase() === n.toLowerCase())) return "Já existe uma categoria com esse nome";
        setCategorias((cs) => cs.map((c) => (c === antigo ? n : c)));
        setCatCardapio((m) => {
          const { [antigo]: q, ...resto } = m;
          return q ? { ...resto, [n]: q } : resto;
        });
        setCatCanal((m) => {
          const { [antigo]: q, ...resto } = m;
          return q ? { ...resto, [n]: q } : resto;
        });
        setCardapio((l) => l.map((p) => (p.cat === antigo ? { ...p, cat: n } : p)));
        if (!supabase || !loja.id) return null;
        const { error } = await supabase.from("categories").update({ nome: n }).eq("store_id", loja.id).eq("nome", antigo);
        return error ? error.message : null;
      },
      async moverCategoria(nome, direcao) {
        const i = categorias.indexOf(nome);
        const j = i + direcao;
        if (i < 0 || j < 0 || j >= categorias.length) return;
        const nova = [...categorias];
        [nova[i], nova[j]] = [nova[j], nova[i]];
        setCategorias(nova);
        if (!supabase || !loja.id) return;
        await Promise.all(nova.map((c, ordem) => supabase!.from("categories").update({ ordem }).eq("store_id", loja.id).eq("nome", c)));
      },
      async excluirCategoria(nome) {
        if (cardapio.some((p) => p.cat === nome)) return "Mova ou exclua os produtos dessa categoria antes";
        setCategorias((cs) => cs.filter((c) => c !== nome));
        if (!supabase || !loja.id) return null;
        const { error } = await supabase.from("categories").delete().eq("store_id", loja.id).eq("nome", nome);
        return error ? error.message : null;
      },
      async avancarPedido(num, status, motoboy) {
        setPedidos((l) => l.map((p) => (p.num === num ? { ...p, status, motoboy: motoboy ?? p.motoboy } : p)));
        if (supabase && loja.id) {
          const { error } = await supabase
            .from("orders")
            .update({ status, ...(motoboy ? { motoboy } : {}) })
            .eq("store_id", loja.id)
            .eq("numero", num);
          const p = pedidos.find((x) => x.num === num);
          if (error || !p?.id) return;
          // WhatsApp oficial: avisa o cliente da nova etapa (só sai se o dono ligou esse aviso)
          const evento = status === "preparo" ? "preparo" : status === "rota" ? "rota" : status === "pronto" && p.modo === "Retirada" ? "pronto" : null;
          if (evento && loja.whatsapp_ativo) chamarServidor("whatsapp", { order_id: p.id, evento }).catch(() => {});
          // nota fiscal automática ao entregar (opcional)
          if (status === "entregue" && loja.nfce_ativo && loja.nfce_automatica) chamarServidor("nfce", { order_id: p.id }).catch(() => {});
          // Pixel da Meta: pedido aceito conta como compra (o servidor manda uma vez só)
          if (status === "preparo" && loja.meta_pixel_id) chamarServidor("meta", { op: "compra", order_id: p.id }).catch(() => {});
        }
      },
      async pagarPedido(num, forma) {
        const p = pedidos.find((x) => x.num === num);
        if (supabase && p?.id) {
          const { error } = await supabase.rpc("pedido_pagar", { p_pedido: p.id, p_forma: forma });
          if (error) return error.message.replace(/^.*?:\s*/, "");
          if (loja.meta_pixel_id) chamarServidor("meta", { op: "compra", order_id: p.id }).catch(() => {});
        }
        const rot: Record<string, Pedido["pag"]> = { pix: "Pix pago", cartao: "Cartão online", dinheiro: "Dinheiro (troco p/ 100)", maquininha: "Maquininha" };
        setPedidos((l) => l.map((x) => (x.num === num ? { ...x, pago: true, forma, pag: rot[forma] } : x)));
        return null;
      },
      async cancelarPedido(num, motivo) {
        const p = pedidos.find((x) => x.num === num);
        if (supabase && p?.id) {
          const { error } = await supabase.rpc("pedido_cancelar", { p_pedido: p.id, p_motivo: motivo });
          if (error) return error.message.replace(/^.*?:\s*/, "");
          // Pix pago pelo Mercado Pago: o servidor devolve sozinho
          chamarServidor("estorno", { order_id: p.id }).catch(() => {});
        }
        setPedidos((l) => l.filter((x) => x.num !== num));
        return null;
      },
      async setAberta(v) {
        setLoja((l) => ({ ...l, aberto: v, ligada: v }));
        if (supabase && loja.id) await supabase.rpc("loja_ligar", { p_store: loja.id, p_ligada: v });
      },
      async resolverEntrega(coord, bairroLocalId) {
        if (supabase && loja.id) {
          const { data } = await supabase.rpc("resolve_delivery", { p_store: loja.id, p_lon: coord[0], p_lat: coord[1] });
          if (data) {
            const d = data as Entrega & Record<string, unknown>;
            return { ...d, taxa: Number(d.taxa ?? 0), pedido_minimo: Number(d.pedido_minimo ?? 0), gratis_acima: d.gratis_acima ? Number(d.gratis_acima) : null };
          }
        }
        let z = bairroLocalId ? zonas.find((x) => x.bairros.includes(bairroLocalId)) : undefined;
        const bairro = bairroLocalId ? nomeBairro(bairroLocalId) : null;
        // bairro dividido pelo km nos dois sentidos: vale a menor zona por km que cobre a distância real
        const dist = loja.coord ? distanciaKm(loja.coord as [number, number], coord) * (loja.fator_trajeto ?? 1) : null;
        let porKm = false;
        if (z?.raioKm && dist != null) {
          const pelaDistancia = zonas.filter((x) => x.raioKm && dist <= x.raioKm).sort((a, b) => a.raioKm! - b.raioKm!)[0];
          if (pelaDistancia !== z) {
            z = pelaDistancia;
            porKm = true;
          }
        }
        return z ? { atende: true, bairro, zona: z.nome, taxa: (bairroLocalId && !porKm ? z.taxasBairro?.[bairroLocalId] : undefined) ?? z.taxa, tempo_min: z.tempo[0], tempo_max: z.tempo[1], pedido_minimo: z.minimo, gratis_acima: z.gratisAcima ?? null } : { atende: false, bairro };
      },
      servidorLoja: chamarServidor,
      async metaVendas() {
        if (!supabase || !loja.id) return { pedidos: 23, receita: 1486.3, avisadas: 21 };
        const { data } = await supabase.rpc("meta_vendas", { p_store: loja.id });
        return data ? { pedidos: Number(data.pedidos), receita: Number(data.receita), avisadas: Number(data.avisadas) } : null;
      },
      async integracoes() {
        if (!supabase || !loja.id) return null;
        const { data } = await supabase.rpc("loja_integracoes", { p_store: loja.id });
        return (data as Integracoes) ?? null;
      },
      async relatorio(de, ate) {
        if (!supabase || !loja.id) return { dados: relatorioDemo(pedidos, de, ate) };
        const { data, error } = await supabase.rpc("relatorio_periodo", { p_store: loja.id, p_de: de, p_ate: ate });
        if (error) return { erro: error.message.replace(/^.*?:\s*/, "") };
        return { dados: data as Relatorio };
      },
      async relatorioPedidos(de, ate) {
        if (!supabase || !loja.id) return pedidos.map((p) => ({ data: p.criadoEm, numero: p.num, canal: p.modo, status: p.status, forma: p.forma, pago: p.pago, total: p.total, cliente: p.cliente }));
        const { data } = await supabase.rpc("relatorio_pedidos", { p_store: loja.id, p_de: de, p_ate: ate });
        return (data as Record<string, unknown>[]) ?? [];
      },
      async notas(ids) {
        if (!supabase || !ids.length) return [];
        const { data } = await supabase.from("notas").select("order_id,status,numero,url_danfe,mensagem").in("order_id", ids).order("criado_em", { ascending: false });
        return (data as NotaFiscal[]) ?? [];
      },
      async emitirNota(orderId) {
        if (!supabase) return { erro: "A nota fiscal funciona na versão publicada, com a conta da Focus NFe ligada." };
        return chamarServidor("nfce", { order_id: orderId });
      },
      pedidoLocal(p) {
        if (!supabase) setPedidos((ps) => [p, ...ps]);
      },
      async fazerPedido(p) {
        if (supabase) {
          const { data, error } = await supabase.rpc("place_order", { p_slug: SLUG, p });
          if (error) return { erro: error.message.replace(/^.*?:\s*/, "") } as PedidoCriado;
          const criado = data as PedidoCriado;
          // WhatsApp oficial: confirma o pedido para o cliente (se a loja ligou)
          if (criado?.id && !criado.erro && loja.whatsapp_ativo) chamarServidor("whatsapp", { order_id: criado.id, evento: "recebido" }).catch(() => {});
          // de onde o cliente veio (anúncio da Meta) e os dados para a API de Conversões
          if (criado?.id && !criado.erro && (loja.meta_pixel_id || temOrigem())) chamarServidor("meta", { op: "origem", order_id: criado.id, ...rastreioDoPedido() }).catch(() => {});
          try {
            if (criado?.id && !criado.erro && sessionStorage.getItem("fregues-origem") === "bio") supabase.rpc("pedido_origem", { p_id: criado.id, p_origem: "Link da bio" }).then(() => {});
          } catch {
            /* sem sessionStorage */
          }
          return criado;
        }
        // demonstração: calcula aqui mesmo
        await new Promise((r) => setTimeout(r, 600));
        let sub = 0;
        for (const i of p.itens) {
          const prod = cardapio.find((x) => x.id === i.product_id)!;
          const extras = (prod.grupos ?? []).flatMap((g) => g.itens).filter((o) => i.escolhas.includes(o.id ?? o.nome));
          sub += ((grupoTamanho(prod) ? 0 : precoNoCanal(prod, "delivery")) + extras.reduce((s, o) => s + o.preco, 0)) * i.qtd;
        }
        const num = 1048 + Math.floor(Math.random() * 20);
        return { id: "demo-" + num, numero: num, total: sub, desconto: 0, taxa: 0, tempo_min: 25, tempo_max: 35 };
      },
      async statusPedido(id) {
        if (!supabase || id.startsWith("demo")) return null;
        const { data } = await supabase.rpc("order_public", { p_id: id });
        if (!data) return null;
        const x = data as Record<string, unknown>;
        return {
          status: x.status as StatusPedido,
          pago: !!x.pago,
          canceladoPor: (x.cancelado_por as "loja" | "cliente" | null) ?? null,
          canceladoMotivo: (x.cancelado_motivo as string | null) ?? null,
          cancelamentoPedido: !!x.cancelamento_pedido,
          cancelamentoRecusado: !!x.cancelamento_recusado,
          estorno: (x.estorno_status as StatusPublico["estorno"]) ?? null,
          estornoValor: x.estorno_valor != null ? Number(x.estorno_valor) : null,
        };
      },
      async clienteCancelar(id, motivo) {
        if (!supabase || id.startsWith("demo")) return { resultado: "cancelado" };
        const { data, error } = await supabase.rpc("cliente_cancelar", { p_id: id, p_motivo: motivo });
        if (error) return { erro: error.message.replace(/^.*?:\s*/, "") };
        const r = (data as { resultado: "cancelado" | "pedido" }).resultado;
        if (r === "cancelado") chamarServidor("estorno", { order_id: id }).catch(() => {});
        return { resultado: r };
      },
      async responderCancelamento(num, aceitar) {
        const p = pedidos.find((x) => x.num === num);
        if (supabase && p?.id) {
          const { error } = await supabase.rpc("pedido_cancelamento_responder", { p_pedido: p.id, p_aceitar: aceitar });
          if (error) return error.message.replace(/^.*?:\s*/, "");
          if (aceitar) chamarServidor("estorno", { order_id: p.id }).catch(() => {});
        }
        setPedidos((l) => (aceitar ? l.filter((x) => x.num !== num) : l.map((x) => (x.num === num ? { ...x, pedidoCancelamento: undefined } : x))));
        return null;
      },
      async avaliarPedido(id, nota, comentario) {
        if (!supabase || id.startsWith("demo")) {
          AVALIACOES_DEMO.unshift({ pedidoId: id, num: Number(id.replace(/\D/g, "")) || 0, cliente: "Você (teste)", nota, comentario: comentario.trim() || null, quando: new Date().toISOString() });
          return "ok";
        }
        const { data, error } = await supabase.rpc("avaliar_pedido", { p_id: id, p_nota: nota, p_comentario: comentario });
        return error ? "erro" : String(data);
      },
      async salvarAniversario(orderId, dia, mes) {
        if (!supabase || orderId.startsWith("demo") || !dia || !mes) return;
        await supabase.rpc("cliente_aniversario", { p_order: orderId, p_dia: dia, p_mes: mes });
      },
      async avaliacaoDoPedido(id) {
        if (!supabase || id.startsWith("demo")) return AVALIACOES_DEMO.find((a) => a.pedidoId === id)?.nota ?? null;
        const { data } = await supabase.rpc("avaliacao_do_pedido", { p_id: id });
        return data == null ? null : Number(data);
      },
      async avaliacoes() {
        if (MODO === "demo" || !supabase || !loja.id) return AVALIACOES_DEMO;
        const { data } = await supabase.from("order_reviews").select("order_id,nota,comentario,criado_em,orders(numero,customers(nome,telefone))").eq("store_id", loja.id).order("criado_em", { ascending: false }).limit(200);
        return ((data as unknown as { order_id: string; nota: number; comentario: string | null; criado_em: string; orders: { numero: number; customers: { nome: string; telefone: string } | null } | null }[]) ?? []).map((r) => ({
          pedidoId: r.order_id,
          num: r.orders?.numero ?? 0,
          cliente: r.orders?.customers?.nome ?? "Cliente",
          tel: r.orders?.customers?.telefone ? fmtTel(r.orders.customers.telefone) : undefined,
          nota: r.nota,
          comentario: r.comentario,
          quando: r.criado_em,
        }));
      },
      async confirmarPixDemo(id) {
        if (supabase && !id.startsWith("demo")) await supabase.rpc("confirmar_pix_demo", { p_id: id });
      },
      async conferirCupom(codigo, tel, subtotal) {
        const c = codigo.trim().toUpperCase();
        if (!c) return { erro: "Digite o código do cupom" };
        if (!supabase) return c === "BEMVINDO10" ? { tipo: "percentual", desconto: Math.round(subtotal * 10) / 100, codigo: c } : { erro: "Cupom não encontrado" };
        const { data, error } = await supabase.rpc("cupom_conferir", { p_slug: SLUG, p_codigo: c, p_telefone: tel, p_subtotal: subtotal });
        if (error) return { erro: "Não consegui conferir o cupom agora" };
        const r = data as { tipo?: Cupom["tipo"]; desconto?: number; codigo?: string; erro?: string };
        return r.erro ? { erro: r.erro } : { ...r, desconto: Number(r.desconto ?? 0) };
      },
      async listarCupons() {
        if (!supabase || !loja.id) return [];
        const [{ data: cs }, { data: rs }] = await Promise.all([supabase.from("cupons").select("*").eq("store_id", loja.id).order("criado_em", { ascending: false }), supabase.rpc("cupons_resumo", { p_store: loja.id })]);
        const res = new Map(((rs as { id: string; usos: number; desconto: number; vendas: number }[]) ?? []).map((r) => [r.id, r]));
        return ((cs as Cupom[]) ?? []).map((c) => ({ ...c, valor: Number(c.valor), minimo: Number(c.minimo), usos: Number(res.get(c.id)?.usos ?? 0), desconto: Number(res.get(c.id)?.desconto ?? 0), vendas: Number(res.get(c.id)?.vendas ?? 0) }));
      },
      async salvarCupom(c) {
        const codigo = c.codigo.trim().toUpperCase();
        if (!/^[A-Z0-9]{3,20}$/.test(codigo)) return "Código com 3 a 20 letras ou números, sem espaço (ex.: BEMVINDO10)";
        if (c.tipo === "percentual" && (c.valor <= 0 || c.valor > 100)) return "A porcentagem vai de 1 a 100";
        if (c.tipo === "valor" && c.valor <= 0) return "Informe o valor do desconto";
        if (!supabase || !loja.id) return null;
        const linha = { store_id: loja.id, codigo, tipo: c.tipo, valor: c.tipo === "entrega" ? 0 : c.valor, minimo: c.minimo, validade: c.validade || null, limite_total: c.limite_total || null, uma_por_cliente: c.uma_por_cliente, primeiro_pedido: c.primeiro_pedido, ativo: c.ativo };
        const { error } = c.id ? await supabase.from("cupons").update(linha).eq("id", c.id) : await supabase.from("cupons").insert(linha);
        if (error) return /duplicate|unique/i.test(error.message) ? "Já existe um cupom com esse código" : error.message;
        return null;
      },
      async removerCupom(id) {
        if (!supabase) return null;
        const { error } = await supabase.from("cupons").delete().eq("id", id);
        return error ? error.message : null;
      },
      async saldoCashback(tel) {
        if (!supabase) return 12.4;
        const { data } = await supabase.rpc("cashback_saldo", { p_slug: SLUG, p_telefone: tel });
        return Number(data ?? 0);
      },
      recarregar,
    }),
    [loja.id, zonas, cardapio, categorias, pedidos, demanda, recarregar],
  );

  const [minuto, setMinuto] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setMinuto((m) => m + 1), 60000);
    return () => clearInterval(t);
  }, []);
  const lojaAgora = useMemo(() => {
    const auto = loja.cardapios_duplos && loja.cardapio_auto ? { cardapio_ativo: cardapioDoHorario(loja.cardapio_horas) } : {};
    if (MODO === "demo" || loja.ligada === undefined) return { ...loja, ...auto };
    const pausada = !!loja.pausa_ate && new Date(loja.pausa_ate).getTime() > Date.now();
    const aberto = !!loja.ligada && !pausada && dentroDoHorario(loja.horarios);
    const extra = loja.extra_ate && new Date(loja.extra_ate).getTime() > Date.now() ? (loja.extra_min ?? 0) : 0;
    const horario = pausada ? `Pausada até ${new Date(loja.pausa_ate!).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : textoHorario(loja.horarios) || loja.horario;
    return { ...loja, aberto, horario, extra_min: extra, ...auto };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loja, minuto]);
  // hora prevista de cada pedido: criado + tempo máximo da zona (ou 40 min sem zona) + tempo extra da loja
  const pedidosComPrevisao = useMemo(
    () =>
      pedidos.map((p) => {
        if (!p.criadoEm || (p.modo !== "Entrega" && p.modo !== "Retirada")) return p;
        const z = zonas.find((x) => x.id === p.zonaId);
        const min = (p.modo === "Entrega" ? (z?.tempo[1] ?? 40) : 20) + (lojaAgora.extra_min ?? 0);
        return { ...p, previsao: new Date(new Date(p.criadoEm).getTime() + min * 60000).toISOString() };
      }),
    [pedidos, zonas, lojaAgora.extra_min],
  );
  // com dois cardápios, a loja, o salão e o caixa só enxergam o que está no ar
  const duplo = !!lojaAgora.cardapios_duplos;
  const ativo: 1 | 2 = lojaAgora.cardapio_ativo === 2 ? 2 : 1;
  const categoriasVis = useMemo(() => (duplo ? categorias.filter((c) => [0, ativo].includes(catCardapio[c] ?? 1)) : categorias), [duplo, ativo, categorias, catCardapio]);
  const cardapioVis = useMemo(() => (duplo ? cardapio.filter((p) => categoriasVis.includes(p.cat)) : cardapio), [duplo, cardapio, categoriasVis]);
  const valor: Dados = {
    modo: MODO,
    carregando,
    erro,
    sessao,
    semAcesso,
    papel,
    lojas,
    central,
    plano,
    loja: lojaAgora,
    zonas,
    cardapio: cardapioVis,
    categorias: categoriasVis,
    cardapioTodo: cardapio,
    categoriasTodas: categorias,
    catCardapio,
    catCanal,
    fregueses,
    pedidos: pedidosComPrevisao,
    pulso,
    semana,
    demanda,
    acoes,
  };
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}
