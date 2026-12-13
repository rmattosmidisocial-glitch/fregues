// Dados da área de administração do Freguês (dono da plataforma).
// Modo real: funções admin_* do banco. Modo demonstração: carteira fictícia de restaurantes.
import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { MODO, supabaseAdmin as supabase } from "../../data/dados";
import type { Endereco } from "./EnderecoLoja";

const enderecoArgs = (org: string, e: Endereco) => ({
  p_org: org,
  p_cidade: e.cidade,
  p_bairro: e.bairro,
  p_rua: e.rua,
  p_numero: e.numero,
  p_cep: e.cep,
  p_lon: e.lon ?? null,
  p_lat: e.lat ?? null,
});

export type Regras = {
  tolerancia_dias: number;
  suspender_dias: number;
  multa_pct: number;
  juros_pct: number;
  aviso_dias: number;
  teste_dias: number;
};
export const REGRAS_PADRAO: Regras = {
  tolerancia_dias: 3,
  suspender_dias: 15,
  multa_pct: 2,
  juros_pct: 1,
  aviso_dias: 3,
  teste_dias: 14,
};

/** Modelos de mensagem do WhatsApp. Entre chaves, o que o sistema troca sozinho. */
export type ChaveModelo = "acesso" | "link_painel" | "cobranca" | "lembrete" | "atraso" | "boas_vindas";
export const MODELOS_INFO: {
  id: ChaveModelo;
  titulo: string;
  quando: string;
  campos: string[];
}[] = [
  {
    id: "acesso",
    titulo: "Acesso ao painel (com senha)",
    quando: "Ao criar o login do dono ou gerar senha nova",
    campos: ["nome", "loja", "link", "email", "senha", "assinatura"],
  },
  {
    id: "link_painel",
    titulo: "Link do painel (sem senha)",
    quando: "Quando o dono já criou a senha dele",
    campos: ["nome", "loja", "link", "email", "assinatura"],
  },
  {
    id: "boas_vindas",
    titulo: "Boas-vindas e link da loja",
    quando: "Depois de cadastrar o cliente",
    campos: ["nome", "loja", "link_loja", "assinatura"],
  },
  {
    id: "cobranca",
    titulo: "Forma de pagamento da mensalidade",
    quando: "Ao ativar a cobrança automática",
    campos: ["nome", "loja", "link", "valor", "assinatura"],
  },
  {
    id: "lembrete",
    titulo: "Lembrete de vencimento",
    quando: "Mensalidade vencendo nos próximos dias",
    campos: ["nome", "loja", "valor", "vencimento", "link", "assinatura"],
  },
  {
    id: "atraso",
    titulo: "Mensalidade em atraso",
    quando: "Cliente com fatura atrasada",
    campos: ["nome", "loja", "valor", "vencimento", "dias_suspensao", "link", "assinatura"],
  },
];
export const MODELOS_PADRAO: Record<ChaveModelo, string> = {
  acesso: "Olá {nome}! O painel do Freguês da {loja} está pronto.\n\nAcesse: {link}\nE-mail: {email}\nSenha provisória: {senha}\n\nNo primeiro acesso, o sistema pede para você criar a sua própria senha. Depois disso, só você sabe a senha.\n\nQualquer dúvida, fale comigo.\n{assinatura}",
  link_painel: "Olá {nome}! Este é o link do painel do Freguês da {loja}:\n\n{link}\n\nEntre com o seu e-mail ({email}) e a sua senha.\n\n{assinatura}",
  boas_vindas: "Olá {nome}! Seja bem-vindo ao Freguês. 🎉\n\nA loja da {loja} fica neste link, é só mandar para os seus clientes:\n{link_loja}\n\nQualquer dúvida, fale comigo.\n{assinatura}",
  cobranca: "Olá {nome}! Para manter a {loja} no ar, cadastre a forma de pagamento da mensalidade de {valor} (Pix, boleto ou cartão) neste link:\n{link}\n\n{assinatura}",
  lembrete: "Olá {nome}! Passando para lembrar que a mensalidade do Freguês da {loja}, de {valor}, vence em {vencimento}.\n{link}\n\nObrigado!\n{assinatura}",
  atraso: "Olá {nome}! A mensalidade do Freguês da {loja}, de {valor}, venceu em {vencimento} e ainda não consta como paga. Para a loja não sair do ar, o pagamento precisa acontecer em até {dias_suspensao} dias do vencimento.\n{link}\n\nSe já pagou, desconsidere.\n{assinatura}",
};
/** Troca {campo} pelos valores; linhas que ficariam vazias (ex.: {link} sem link) somem. */
export function preencher(modelo: string, v: Record<string, string | number | null | undefined>) {
  return modelo
    .split("\n")
    .map((linha) => {
      let vazio = false;
      const r = linha.replace(/\{(\w+)\}/g, (_, k) => {
        const x = v[k];
        if (x === undefined || x === null || x === "") {
          vazio = true;
          return "";
        }
        return String(x);
      });
      return vazio && !r.trim() ? null : r.replace(/ {2,}/g, " ").replace(/\s+([!,.])/g, "$1");
    })
    .filter((l) => l !== null)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export type Config = {
  empresa: string;
  responsavel: string;
  email: string;
  whatsapp: string;
  assinatura: string;
  /** WhatsApp e horário do suporte técnico (aparecem no botão Ajuda do painel dos restaurantes) */
  suporte_whatsapp: string;
  suporte_horario: string;
} & Regras & { modelos: Partial<Record<ChaveModelo, string>> };
export const CONFIG_PADRAO: Config = {
  empresa: "MMATTOS Assessoria de MKT",
  responsavel: "",
  email: "",
  whatsapp: "21967640607",
  assinatura: "",
  suporte_whatsapp: "",
  suporte_horario: "Segunda a sábado, das 9h às 18h",
  ...REGRAS_PADRAO,
  modelos: {},
};
/** Texto pronto de um modelo, com os seus dados. */
export function mensagem(c: Config, chave: ChaveModelo, v: Record<string, string | number | null | undefined>) {
  const m = c.modelos?.[chave]?.trim() || MODELOS_PADRAO[chave];
  return preencher(m, {
    assinatura: assinaturaDe(c),
    dias_suspensao: c.suspender_dias,
    ...v,
  });
}
/** Linha que vai no fim das mensagens para os clientes. */
export function assinaturaDe(c: Config) {
  if (c.assinatura.trim()) return c.assinatura.trim();
  const d = c.whatsapp.replace(/\D/g, "");
  const tel = d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d;
  return [c.responsavel || c.empresa, tel && `WhatsApp ${tel}`].filter(Boolean).join(" · ");
}

export type StatusAssin = "teste" | "ativa" | "atrasada" | "suspensa" | "cancelada";
export type Plano = {
  id: string;
  nome: string;
  preco: number;
  descricao: string;
  recursos: string[];
  ordem?: number;
  ativo?: boolean;
  /** preço de entrada no primeiro mês (null = sem preço de entrada) */
  preco_primeiro_mes?: number | null;
  /** limite de usuários (null = ilimitado) */
  usuarios?: number | null;
  lojas?: number | null;
  /** partes liberadas além do básico: ia, automacoes, formularios, links */
  modulos?: string[];
};
export type Cliente = {
  org_id: string;
  empresa: string;
  loja: string;
  slug: string;
  bairro: string;
  publicada: boolean;
  plano: string;
  status: StatusAssin;
  valor: number;
  proximo_vencimento: string | null;
  teste_ate: string | null;
  responsavel: string;
  telefone: string;
  email: string;
  observacao: string;
  criado_em: string;
  pedidos_30d: number;
  vendas_30d: number;
  fregueses: number;
  ultimo_pedido: string | null;
  usuarios: number;
  convites_pendentes: number;
  nicho?: string;
  /** Loja de demonstração: fica fora do financeiro. */
  demo?: boolean;
};
/** Saúde e implantação de um cliente: só números e "sim/não", nada da operação do dono. */
export type Saude = {
  org_id: string;
  pedidos_7d: number;
  pedidos_7d_antes: number;
  primeiro_pedido_em: string | null;
  ultimo_login: string | null;
  usuarios: number;
  primeira_paga_em: string | null;
  et_publicada: boolean;
  et_cardapio: boolean;
  et_visual: boolean;
  et_horarios: boolean;
  et_pagamento: boolean;
  et_entrega: boolean;
  et_whatsapp: boolean;
  rec_automacoes: boolean;
  rec_cupons: boolean;
  rec_fidelidade: boolean;
  rec_mesas: boolean;
  rec_whatsapp_auto: boolean;
  rec_pagamento_online: boolean;
  rec_nota_fiscal: boolean;
  rec_meta: boolean;
  rec_link: boolean;
};
/** Demonstração: saúde fictícia, coerente com a carteira fictícia. */
export function saudeDemo(clientes: Cliente[], faturas: Fatura[]): Saude[] {
  let k = 7;
  const r = () => ((k = (k * 1103515245 + 12345) % 2147483648), k / 2147483648);
  const dia = 86400000;
  return clientes.map((c, i) => {
    const ativo = c.status === "ativa" || c.status === "atrasada";
    const teste = c.status === "teste";
    const parado = c.ultimo_pedido && Date.now() - new Date(c.ultimo_pedido).getTime() > 7 * dia;
    const esfriando = ativo && i % 7 === 3;
    const p7 = parado || esfriando || !c.publicada ? 0 : Math.round(c.pedidos_30d / 4.3);
    const queda = i % 5 === 2;
    const avanco = ativo ? 0.75 + r() * 0.25 : teste ? 0.25 + r() * 0.6 : 0.5;
    const et = () => r() < avanco;
    const pagas = faturas
      .filter((f) => f.org_id === c.org_id && f.status === "paga")
      .map((f) => f.pago_em ?? "")
      .filter(Boolean)
      .sort();
    return {
      org_id: c.org_id,
      pedidos_7d: p7,
      pedidos_7d_antes: queda ? Math.round(p7 * 1.9) + 3 : Math.round(p7 * (0.85 + r() * 0.3)),
      primeiro_pedido_em: c.pedidos_30d > 0 || c.ultimo_pedido ? new Date(new Date(c.criado_em).getTime() + (1 + Math.round(r() * 6)) * dia).toISOString() : null,
      ultimo_login: new Date(Date.now() - (esfriando ? 18 : Math.round(r() * (ativo ? (i % 6 === 1 ? 20 : 4) : 15))) * dia).toISOString(),
      usuarios: c.usuarios,
      primeira_paga_em: pagas[0] ?? null,
      et_publicada: c.publicada,
      et_cardapio: ativo || et(),
      et_visual: et(),
      et_horarios: ativo || et(),
      et_pagamento: ativo || et(),
      et_entrega: et(),
      et_whatsapp: et(),
      rec_automacoes: r() < 0.5,
      rec_cupons: r() < 0.45,
      rec_fidelidade: r() < 0.4,
      rec_mesas: r() < 0.3,
      rec_whatsapp_auto: r() < 0.35,
      rec_pagamento_online: r() < 0.4,
      rec_nota_fiscal: r() < 0.2,
      rec_meta: r() < 0.15,
      rec_link: r() < 0.5,
    };
  });
}
export type Fatura = {
  id: string;
  org_id: string;
  competencia: string;
  vencimento: string;
  valor: number;
  status: "aberta" | "paga" | "atrasada" | "cancelada";
  pago_em: string | null;
  forma: string | null;
  link?: string | null;
};
export type Cobranca = {
  ativa: boolean;
  link: string | null;
  documento: string | null;
  assinatura: string | null;
};
export type Auditoria = {
  id: number;
  org_id: string | null;
  acao: string;
  criado_em: string;
};
export type Visao = {
  mrr: number;
  clientes_ativos: number;
  em_teste: number;
  atrasados: number;
  suspensos: number;
  cancelados_30d: number;
  a_receber: number;
  recebido_mes: number;
  pedidos_30d: number;
  vendas_30d: number;
  fregueses: number;
};
export type AdminUser = {
  user_id: string;
  email: string;
  criado_em: string;
  ultimo_login: string | null;
  provisoria: boolean;
  eu: boolean;
};
export type ItemSaude = { nome: string; ok: boolean | null; detalhe: string };
export type LinhaRelatorio = {
  mes: string;
  recebido: number;
  faturado: number;
  em_atraso: number;
  novos: number;
  cancelados: number;
  clientes: number;
};
export type FichaExtra = {
  cancelamento_em: string | null;
  cancelamento_motivo: string | null;
  termos: { email: string; versao: string; aceito_em: string }[];
};
export type GrupoErro = { origem: string; mensagem: string; vezes: number; pessoas: number; primeira: string; ultima: string; rotas: string[] | null; lojas: string[] | null; exemplo_pilha: string | null; exemplo_navegador: string | null };
export type NovoCliente = {
  empresa: string;
  loja: string;
  slug: string;
  bairro: string;
  plano: string;
  responsavel: string;
  telefone: string;
  email: string;
  dias_teste: number;
  endereco?: Endereco;
};

/** Limites de um cliente: o do plano + os extras liberados só para ele. */
export type Limites = {
  plano: string;
  plano_nome: string;
  plano_usuarios: number | null;
  plano_lojas: number | null;
  usuarios_extra: number;
  lojas_extra: number;
  usuarios_limite: number | null;
  lojas_limite: number | null;
  usuarios_uso: number;
  lojas_uso: number;
  valor: number;
  preco_plano: number;
};

export const PLANOS_PADRAO: Plano[] = [
  {
    id: "completo",
    nome: "Completo",
    preco: 197,
    preco_primeiro_mes: 60,
    descricao: "Tudo para vender mais sem marketplace.",
    recursos: ["Loja própria e cardápio digital", "Pix automático, cupons e cashback", "Pedidos, salão, caixa e balcão", "Ficha técnica, CMV, estoque e prejuízos", "Fregueses, Pulso e automações", "Atendimento com IA", "Até 6 usuários"],
    usuarios: 6,
    lojas: 1,
    modulos: ["ia", "automacoes", "formularios", "links"],
  },
  {
    id: "rede",
    nome: "Rede",
    preco: 599,
    descricao: "Para quem tem mais de uma loja.",
    recursos: ["Tudo do Completo", "Até 5 lojas", "Usuários ilimitados", "Suporte prioritário"],
    usuarios: null,
    lojas: 5,
    modulos: ["ia", "automacoes", "formularios", "links"],
  },
];

// extras liberados na demonstração (só na memória da tela)
const extrasDemo: Record<string, { u: number; l: number }> = {};

// ---------------- carteira de demonstração ----------------
let seed = 7731;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296), seed / 4294967296);
const hoje = new Date();
const dia = (d: number) => new Date(hoje.getTime() + d * 86400000).toISOString().slice(0, 10);
const proximo10 = () => {
  const d = new Date(hoje.getFullYear(), hoje.getMonth() + (hoje.getDate() > 10 ? 1 : 0), 10);
  return d.toISOString().slice(0, 10);
};
const NOMES: [string, string, string][] = [
  ["Brasa Burger", "Vila da Penha", "Hamburgueria"],
  ["Forno Velho Pizzaria", "Méier", "Pizzaria"],
  ["Boteco do Alemão", "Tijuca", "Bar"],
  ["Sushi Kaigan", "Barra da Tijuca", "Japonês"],
  ["Cantina da Nonna", "Grajaú", "Italiano"],
  ["Açaí da Praia", "Recreio dos Bandeirantes", "Açaí"],
  ["Smash Bros", "Campo Grande", "Hamburgueria"],
  ["Pizzaria Bella Napoli", "Niterói - Icaraí", "Pizzaria"],
  ["Churrascaria Gaúcha Prime", "Madureira", "Churrascaria"],
  ["Point do Pastel", "Bangu", "Lanchonete"],
  ["Bar do Zé Rio", "Botafogo", "Bar"],
  ["Temaki Express", "Copacabana", "Japonês"],
  ["Cozinha da Vó Lourdes", "Nova Iguaçu - Centro", "Restaurante"],
  ["Burger Lab", "Duque de Caxias - Centro", "Hamburgueria"],
  ["Pizza na Brasa", "São Gonçalo - Alcântara", "Pizzaria"],
  ["Marmitaria Sabor Caseiro", "Penha", "Marmitaria"],
  ["Espetinho do Gordo", "Irajá", "Bar"],
  ["Doce Encanto Confeitaria", "Laranjeiras", "Doceria"],
  ["Tapiocaria Nordestina", "Olaria", "Lanchonete"],
  ["Poke House", "Leblon", "Saudável"],
  ["Hot Dog do Bigode", "Mesquita - Centro", "Lanchonete"],
  ["Restaurante Mar & Terra", "Ilha do Governador", "Restaurante"],
  ["Pastelaria Liberdade", "Centro", "Lanchonete"],
  ["Esfiha Damasco", "Vila Isabel", "Árabe"],
];
const RESP = ["Carlos", "Juliana", "Ricardo", "Fernanda", "Marcos", "Patrícia", "Anderson", "Luciana", "Roberto", "Camila", "Diego", "Tatiane"];

function carteira(): {
  clientes: Cliente[];
  faturas: Fatura[];
  auditoria: Auditoria[];
} {
  const clientes: Cliente[] = NOMES.map(([loja, bairro, nicho], i) => {
    const r = rnd();
    const status: StatusAssin = i === 0 ? "ativa" : r < 0.62 ? "ativa" : r < 0.75 ? "teste" : r < 0.86 ? "atrasada" : r < 0.94 ? "suspensa" : "cancelada";
    const plano = i === 0 ? "completo" : rnd() < 0.8 ? "completo" : "rede";
    const p = PLANOS_PADRAO.find((x) => x.id === plano)!;
    const idade = Math.round(10 + rnd() * 300);
    const ativo = status !== "suspensa" && status !== "cancelada";
    const pedidos = i === 0 ? 437 : ativo ? Math.round((status === "teste" ? 20 : 60) + rnd() * (plano === "rede" ? 900 : 380)) : Math.round(rnd() * 12);
    const ticket = 38 + rnd() * 50;
    const resp = RESP[i % RESP.length];
    const slug = loja
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    const semPedido = status === "ativa" && i % 9 === 4;
    return {
      org_id: `org${i + 1}`,
      empresa: `${loja} LTDA`,
      loja,
      slug,
      bairro,
      nicho,
      publicada: ativo,
      plano,
      status,
      valor: p.preco,
      proximo_vencimento: status === "cancelada" ? null : status === "atrasada" || status === "suspensa" ? dia(-Math.round(4 + rnd() * 20)) : proximo10(),
      teste_ate: status === "teste" ? dia(Math.round(1 + rnd() * 13)) : null,
      responsavel: `${resp} ${["Silva", "Souza", "Costa", "Lima", "Rocha"][i % 5]}`,
      telefone: `(21) 9${8000 + i * 37}-${String(1000 + i * 113).slice(0, 4)}`,
      email: `${resp.toLowerCase()}@${slug.replace(/-/g, "")}.com.br`,
      observacao: status === "atrasada" ? "Prometeu pagar até sexta." : status === "suspensa" ? "Suspensa por falta de pagamento." : status === "cancelada" ? "Voltou para o marketplace." : "",
      criado_em: dia(-idade),
      pedidos_30d: semPedido ? 0 : pedidos,
      vendas_30d: Math.round((semPedido ? 0 : pedidos) * ticket * 100) / 100,
      fregueses: i === 0 ? 309 : Math.round(pedidos * (0.5 + rnd() * 0.6) + idade * 0.4),
      ultimo_pedido: semPedido ? dia(-9) : ativo ? dia(0) : dia(-Math.round(20 + rnd() * 40)),
      usuarios: 1 + Math.floor(rnd() * (plano === "rede" ? 9 : 4)),
      convites_pendentes: status === "teste" && rnd() < 0.5 ? 1 : 0,
    };
  });
  const faturas: Fatura[] = [];
  clientes.forEach((c) => {
    for (let m = 0; m < 3; m++) {
      const venc = new Date(hoje.getFullYear(), hoje.getMonth() - m, 10);
      const comp = new Date(hoje.getFullYear(), hoje.getMonth() - m, 1);
      if (new Date(c.criado_em) > venc || c.status === "teste") continue;
      const adiantou = rnd() < 0.55;
      const st: Fatura["status"] = m === 0 && (c.status === "atrasada" || c.status === "suspensa") ? "atrasada" : m === 0 && venc > hoje && !adiantou ? "aberta" : c.status === "suspensa" && m === 1 ? "atrasada" : "paga";
      faturas.push({
        id: `${c.org_id}-${m}`,
        org_id: c.org_id,
        competencia: comp.toISOString().slice(0, 10),
        vencimento: venc.toISOString().slice(0, 10),
        valor: c.valor,
        status: st,
        pago_em: st === "paga" ? new Date(Math.min(hoje.getTime() - 3600_000, venc.getTime() - 86400000 * Math.round(rnd() * 3))).toISOString() : null,
        forma: st === "paga" ? (rnd() < 0.7 ? "Pix" : "Boleto") : null,
      });
    }
  });
  const auditoria: Auditoria[] = [
    {
      id: 5,
      org_id: "org2",
      acao: "registrou pagamento",
      criado_em: new Date(hoje.getTime() - 3600_000 * 3).toISOString(),
    },
    {
      id: 4,
      org_id: clientes.find((c) => c.status === "suspensa")?.org_id ?? "org3",
      acao: "mudou status para suspensa",
      criado_em: new Date(hoje.getTime() - 86400_000).toISOString(),
    },
    {
      id: 3,
      org_id: clientes.find((c) => c.status === "teste")?.org_id ?? "org4",
      acao: "criou cliente",
      criado_em: new Date(hoje.getTime() - 86400_000 * 2).toISOString(),
    },
    {
      id: 2,
      org_id: "org8",
      acao: "mudou plano para completo",
      criado_em: new Date(hoje.getTime() - 86400_000 * 5).toISOString(),
    },
  ];
  return { clientes, faturas, auditoria };
}

function visaoDe(cs: Cliente[], fs: Fatura[]): Visao {
  const mes = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
  return {
    mrr: cs.filter((c) => c.status === "ativa" || c.status === "atrasada").reduce((s, c) => s + c.valor, 0),
    clientes_ativos: cs.filter((c) => c.status === "ativa").length,
    em_teste: cs.filter((c) => c.status === "teste").length,
    atrasados: cs.filter((c) => c.status === "atrasada").length,
    suspensos: cs.filter((c) => c.status === "suspensa").length,
    cancelados_30d: cs.filter((c) => c.status === "cancelada").length,
    a_receber: fs.filter((f) => f.status === "aberta" || f.status === "atrasada").reduce((s, f) => s + f.valor, 0),
    recebido_mes: fs.filter((f) => f.status === "paga" && f.pago_em && new Date(f.pago_em) >= mes).reduce((s, f) => s + f.valor, 0),
    pedidos_30d: cs.reduce((s, c) => s + c.pedidos_30d, 0),
    vendas_30d: cs.reduce((s, c) => s + c.vendas_30d, 0),
    fregueses: cs.reduce((s, c) => s + c.fregueses, 0),
  };
}

/** Relatório mês a mês montado com a carteira de demonstração. */
function relatorioDemo(cs: Cliente[], fs: Fatura[], meses: number): LinhaRelatorio[] {
  const reais = cs.filter((c) => !c.demo);
  const ids = new Set(reais.map((c) => c.org_id));
  const linhas: LinhaRelatorio[] = [];
  for (let i = meses - 1; i >= 0; i--) {
    const ini = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
    const fim = new Date(hoje.getFullYear(), hoje.getMonth() - i + 1, 1);
    const mes = ini.toISOString().slice(0, 10);
    const no = (d?: string | null) => !!d && new Date(d) >= ini && new Date(d) < fim;
    const ff = fs.filter((f) => ids.has(f.org_id));
    // carteira fictícia: cresce até hoje, com uma saída de vez em quando
    const ativos = reais.filter((c) => new Date(c.criado_em) < fim).length;
    linhas.push({
      mes,
      recebido: ff.filter((f) => f.status === "paga" && no(f.pago_em)).reduce((s, f) => s + f.valor, 0),
      faturado: ff.filter((f) => f.status !== "cancelada" && f.competencia.slice(0, 7) === mes.slice(0, 7)).reduce((s, f) => s + f.valor, 0),
      em_atraso: ff.filter((f) => f.status === "atrasada" && f.competencia.slice(0, 7) === mes.slice(0, 7)).reduce((s, f) => s + f.valor, 0),
      novos: reais.filter((c) => no(c.criado_em)).length,
      cancelados: i === 2 ? 1 : 0,
      clientes: ativos,
    });
  }
  return linhas;
}

export function useAdmin() {
  const [sessao, setSessao] = useState<Session | null>(null);
  const [admin, setAdmin] = useState<boolean | null>(MODO === "demo" ? true : null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [faturas, setFaturas] = useState<Fatura[]>([]);
  const [auditoria, setAuditoria] = useState<Auditoria[]>([]);
  const [planos, setPlanos] = useState<Plano[]>(PLANOS_PADRAO);
  const [visao, setVisao] = useState<Visao | null>(null);
  const [saude, setSaude] = useState<Saude[]>([]);
  const [config, setConfig] = useState<Config>(CONFIG_PADRAO);
  const jaCarregou = useRef(false);

  const recarregar = useCallback(async () => {
    if (!supabase) {
      setCarregando(false);
      return;
    }
    // só mostra "carregando" na primeira vez; depois atualiza por baixo, sem fechar o que está aberto na tela
    if (!jaCarregou.current) setCarregando(true);
    const { data: ok } = await supabase.rpc("is_platform_admin");
    setAdmin(!!ok);
    if (!ok) {
      setCarregando(false);
      return;
    }
    const [v, c, f, a, p, sd] = await Promise.all([supabase.rpc("admin_visao_geral"), supabase.rpc("admin_clientes"), supabase.rpc("admin_faturas"), supabase.rpc("admin_auditoria"), supabase.from("plans").select("*").order("ordem"), supabase.rpc("admin_saude")]);
    // a saúde é um extra: se falhar, o resto do Admin continua
    if (sd.data) setSaude((sd.data as Saude[]).map((x) => ({ ...x, pedidos_7d: Number(x.pedidos_7d), pedidos_7d_antes: Number(x.pedidos_7d_antes), usuarios: Number(x.usuarios) })));
    const { data: cf } = await supabase.from("platform_config").select("*").eq("id", 1).maybeSingle();
    if (cf) {
      const x = cf as Config;
      setConfig({
        ...CONFIG_PADRAO,
        ...x,
        multa_pct: Number(x.multa_pct),
        juros_pct: Number(x.juros_pct),
        modelos: (x.modelos as Config["modelos"]) ?? {},
      });
    }
    const e = v.error ?? c.error ?? f.error;
    if (e) setErro(e.message);
    if (v.data) setVisao(v.data as Visao);
    setClientes(
      ((c.data ?? []) as Cliente[]).map((x) => ({
        ...x,
        valor: Number(x.valor ?? 0),
        vendas_30d: Number(x.vendas_30d),
        pedidos_30d: Number(x.pedidos_30d),
        fregueses: Number(x.fregueses),
      })),
    );
    setFaturas(
      ((f.data ?? []) as Fatura[]).map((x) => ({
        ...x,
        valor: Number(x.valor),
      })),
    );
    setAuditoria((a.data ?? []) as Auditoria[]);
    if (p.data?.length)
      setPlanos(
        p.data.map((x) => ({
          ...x,
          preco: Number(x.preco),
          preco_primeiro_mes: x.preco_primeiro_mes == null ? null : Number(x.preco_primeiro_mes),
          recursos: Array.isArray(x.recursos) ? x.recursos : [],
        })) as Plano[],
      );
    jaCarregou.current = true;
    setCarregando(false);
  }, []);

  useEffect(() => {
    if (MODO === "demo") {
      const d = carteira();
      setClientes(d.clientes);
      setFaturas(d.faturas);
      setAuditoria(d.auditoria);
      setSaude(saudeDemo(d.clientes, d.faturas));
      setCarregando(false);
      return;
    }
    supabase!.auth.getSession().then(({ data }) => {
      setSessao(data.session);
      if (data.session) recarregar();
      else setCarregando(false);
    });
    const { data: sub } = supabase!.auth.onAuthStateChange((_e, s) => {
      setSessao(s);
      if (s) recarregar();
    });
    return () => sub.subscription.unsubscribe();
  }, [recarregar]);

  const v = MODO === "demo" ? visaoDe(clientes, faturas) : visao;
  const log = (org_id: string, acao: string) => setAuditoria((a) => [{ id: Date.now(), org_id, acao, criado_em: new Date().toISOString() }, ...a]);
  const setC = (id: string, p: Partial<Cliente>) => setClientes((cs) => cs.map((c) => (c.org_id === id ? { ...c, ...p } : c)));

  const acoes = {
    async entrar(email: string, senha: string) {
      if (!supabase) return null;
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password: senha,
      });
      return error ? "E-mail ou senha incorretos." : null;
    },
    async criarConta(email: string, senha: string) {
      if (!supabase) return null;
      const { error } = await supabase.auth.signUp({ email, password: senha });
      return error ? error.message : "Conta criada. Confirme pelo link que chegou no seu e-mail e depois peça para liberar o acesso de administrador.";
    },
    async sair() {
      await supabase?.auth.signOut();
    },
    async criarCliente(n: NovoCliente): Promise<{ erro?: string; id?: string }> {
      if (supabase) {
        const { data, error } = await supabase.rpc("admin_criar_cliente", {
          p_empresa: n.empresa,
          p_loja: n.loja,
          p_slug: n.slug,
          p_bairro: n.bairro,
          p_plano: n.plano,
          p_responsavel: n.responsavel,
          p_telefone: n.telefone,
          p_email: n.email,
          p_dias_teste: n.dias_teste,
        });
        if (error) return { erro: error.message };
        if (n.endereco) await supabase.rpc("admin_endereco_salvar", enderecoArgs(data as string, n.endereco));
        await recarregar();
        return { id: data as string };
      }
      if (clientes.some((c) => c.slug === n.slug)) return { erro: "Esse endereço já está em uso" };
      const p = planos.find((x) => x.id === n.plano)!;
      const id = `org${Date.now()}`;
      setClientes((cs) => [
        {
          org_id: id,
          empresa: n.empresa,
          loja: n.loja,
          slug: n.slug,
          bairro: n.bairro,
          publicada: false,
          plano: n.plano,
          status: n.dias_teste > 0 ? "teste" : "ativa",
          valor: p.preco,
          proximo_vencimento: dia(n.dias_teste),
          teste_ate: n.dias_teste > 0 ? dia(n.dias_teste) : null,
          responsavel: n.responsavel,
          telefone: n.telefone,
          email: n.email,
          observacao: "",
          criado_em: dia(0),
          pedidos_30d: 0,
          vendas_30d: 0,
          fregueses: 0,
          ultimo_pedido: null,
          usuarios: 0,
          convites_pendentes: n.email ? 1 : 0,
        },
        ...cs,
      ]);
      log(id, "criou cliente");
      return { id };
    },
    async editarCliente(
      org_id: string,
      f: {
        empresa: string;
        loja: string;
        slug: string;
        bairro: string;
        responsavel: string;
        telefone: string;
        email: string;
      },
    ): Promise<string | null> {
      if (!f.empresa.trim() || !f.loja.trim()) return "Preencha empresa e nome da loja";
      if (!/^[a-z0-9-]{3,60}$/.test(f.slug)) return "Endereço inválido: use letras minúsculas, números e hífen";
      if (supabase) {
        const { error } = await supabase.rpc("admin_editar_cliente", {
          p_org: org_id,
          p_empresa: f.empresa,
          p_loja: f.loja,
          p_slug: f.slug,
          p_bairro: f.bairro,
          p_responsavel: f.responsavel,
          p_telefone: f.telefone,
          p_email: f.email,
        });
        if (error) return error.message;
        await recarregar();
        return null;
      }
      if (clientes.some((c) => c.slug === f.slug && c.org_id !== org_id)) return "Esse endereço já está em uso";
      setC(org_id, f);
      log(org_id, "editou cadastro");
      return null;
    },
    async salvarConfig(c: Config): Promise<string | null> {
      setConfig(c);
      if (!supabase) return null;
      const { error } = await supabase
        .from("platform_config")
        .update({
          empresa: c.empresa.trim(),
          responsavel: c.responsavel.trim(),
          email: c.email.trim().toLowerCase(),
          whatsapp: c.whatsapp.replace(/\D/g, ""),
          assinatura: c.assinatura.trim(),
          suporte_whatsapp: (c.suporte_whatsapp ?? "").replace(/\D/g, ""),
          suporte_horario: (c.suporte_horario ?? "").trim() || CONFIG_PADRAO.suporte_horario,
          atualizado_em: new Date().toISOString(),
        })
        .eq("id", 1);
      return error ? error.message : null;
    },
    async salvarRegras(r: Regras): Promise<string | null> {
      if (r.suspender_dias <= r.tolerancia_dias) return "Os dias para tirar do ar precisam ser maiores que a tolerância.";
      if (r.multa_pct > 2) return "A multa pode ser de no máximo 2% (Código de Defesa do Consumidor).";
      if (r.juros_pct > 1) return "Os juros podem ser de no máximo 1% ao mês.";
      setConfig((c) => ({ ...c, ...r }));
      if (!supabase) return null;
      const { error } = await supabase
        .from("platform_config")
        .update({ ...r, atualizado_em: new Date().toISOString() })
        .eq("id", 1);
      return error ? (/config_regras_ok/.test(error.message) ? "Confira os números: algum está fora do limite." : error.message) : null;
    },
    async salvarModelos(m: Config["modelos"]): Promise<string | null> {
      const limpo = Object.fromEntries(Object.entries(m).filter(([k, v]) => v && v.trim() && v.trim() !== MODELOS_PADRAO[k as ChaveModelo]));
      setConfig((c) => ({ ...c, modelos: limpo }));
      if (!supabase) return null;
      const { error } = await supabase.from("platform_config").update({ modelos: limpo, atualizado_em: new Date().toISOString() }).eq("id", 1);
      return error ? error.message : null;
    },
    async salvarPlano(p: Plano): Promise<string | null> {
      if (!supabase) {
        setPlanos((ps) => (ps.some((x) => x.id === p.id) ? ps.map((x) => (x.id === p.id ? p : x)) : [...ps, p]));
        return null;
      }
      const { error } = await supabase.rpc("admin_plano_salvar", {
        p_id: p.id,
        p_nome: p.nome,
        p_preco: p.preco,
        p_descricao: p.descricao,
        p_recursos: p.recursos,
        p_ordem: p.ordem ?? 0,
        p_ativo: p.ativo !== false,
      });
      if (error) return error.message;
      const { error: e2 } = await supabase.rpc("admin_plano_limites", { p_id: p.id, p_usuarios: p.usuarios ?? null, p_lojas: p.lojas ?? null, p_modulos: p.modulos ?? [] });
      if (e2) return e2.message;
      const { error: e3 } = await supabase.rpc("admin_plano_primeiro_mes", { p_id: p.id, p_valor: p.preco_primeiro_mes ?? null });
      if (e3) return e3.message;
      await recarregar();
      return null;
    },
    async excluirPlano(id: string): Promise<string | null> {
      if (!supabase) {
        if (clientes.some((c) => c.plano === id)) return "Esse plano tem clientes. Desative em vez de excluir.";
        setPlanos((ps) => ps.filter((x) => x.id !== id));
        return null;
      }
      const { error } = await supabase.rpc("admin_plano_excluir", { p_id: id });
      if (error) return error.message;
      await recarregar();
      return null;
    },
    /** Chama /api/admin/geral (servidor). */
    async geral<T>(corpo: Record<string, unknown>): Promise<T & { erro?: string }> {
      if (!supabase)
        return { erro: "Funciona na versão publicada." } as T & {
          erro?: string;
        };
      const { data } = await supabase.auth.getSession();
      const r = await fetch("/api/admin/geral", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data.session?.access_token ?? ""}`,
        },
        body: JSON.stringify(corpo),
      }).catch(() => null);
      const c = r ? await r.json().catch(() => ({})) : {};
      if (!r || !r.ok)
        return { erro: c.erro || "Não consegui falar com o servidor." } as T & {
          erro?: string;
        };
      return c as T & { erro?: string };
    },
    async admins(): Promise<AdminUser[]> {
      if (!supabase)
        return [
          {
            user_id: "eu",
            email: "voce@fregues.app",
            criado_em: dia(-90),
            ultimo_login: new Date().toISOString(),
            provisoria: false,
            eu: true,
          },
        ];
      const { data } = await supabase.rpc("admin_listar_admins");
      return (data as AdminUser[]) ?? [];
    },
    async removerAdmin(user_id: string): Promise<string | null> {
      if (!supabase) return null;
      const { error } = await supabase.rpc("admin_remover_admin", {
        p_user: user_id,
      });
      return error ? error.message : null;
    },
    async relatorio(meses: number): Promise<LinhaRelatorio[]> {
      if (!supabase) return relatorioDemo(clientes, faturas, meses);
      const { data } = await supabase.rpc("admin_relatorio", {
        p_meses: meses,
      });
      return ((data as LinhaRelatorio[]) ?? []).map((l) => ({
        ...l,
        recebido: Number(l.recebido),
        faturado: Number(l.faturado),
        em_atraso: Number(l.em_atraso),
      }));
    },
    async erros(dias: number, resolvidos = false): Promise<GrupoErro[]> {
      if (!supabase) return [];
      const { data } = await supabase.rpc("admin_erros", { p_dias: dias, p_resolvidos: resolvidos });
      return (data as GrupoErro[]) ?? [];
    },
    async resolverErro(origem: string, mensagem: string): Promise<string | null> {
      if (!supabase) return null;
      const { error } = await supabase.rpc("admin_erro_resolver", { p_origem: origem, p_mensagem: mensagem });
      return error ? error.message : null;
    },
    async fichaExtra(org_id: string): Promise<FichaExtra | null> {
      if (!supabase) return null;
      const { data } = await supabase.rpc("admin_ficha_extra", {
        p_org: org_id,
      });
      return (data as FichaExtra) ?? null;
    },
    async resolverCancelamento(org_id: string): Promise<string | null> {
      if (!supabase) return null;
      const { error } = await supabase.rpc("admin_cancelamento_resolver", {
        p_org: org_id,
      });
      if (error) return error.message;
      await recarregar();
      return null;
    },
    async trocarMinhaSenha(nova: string): Promise<string | null> {
      if (!supabase) return null;
      if (nova.length < 8) return "A senha precisa ter pelo menos 8 caracteres.";
      const { error } = await supabase.auth.updateUser({
        password: nova,
        data: { trocar_senha: false },
      });
      if (!error) return null;
      return /different from the old/i.test(error.message) ? "A nova senha precisa ser diferente da atual." : error.message;
    },
    async enderecoLer(org_id: string): Promise<Endereco | null> {
      if (!supabase) return null;
      const { data } = await supabase.rpc("admin_endereco_ler", {
        p_org: org_id,
      });
      const e = (data as Endereco[] | null)?.[0];
      return e
        ? {
            cidade: e.cidade ?? "Rio de Janeiro",
            bairro: e.bairro ?? "",
            rua: e.rua ?? "",
            numero: e.numero ?? "",
            cep: e.cep ?? "",
            lon: e.lon,
            lat: e.lat,
          }
        : null;
    },
    async enderecoSalvar(org_id: string, e: Endereco): Promise<string | null> {
      if (!supabase) return null;
      const { error } = await supabase.rpc("admin_endereco_salvar", enderecoArgs(org_id, e));
      if (error) return error.message;
      await recarregar();
      return null;
    },
    /** Exclui o cliente de vez (assinatura na Asaas, loja, dados e login do dono). */
    async excluirCliente(org_id: string): Promise<{ erro?: string; aviso?: string }> {
      if (!supabase) {
        setClientes((cs) => cs.filter((c) => c.org_id !== org_id));
        return {};
      }
      const { data } = await supabase.auth.getSession();
      const r = await fetch("/api/admin/excluir", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data.session?.access_token ?? ""}`,
        },
        body: JSON.stringify({ org_id }),
      }).catch(() => null);
      const c = r ? await r.json().catch(() => ({})) : {};
      if (!r || !r.ok) return { erro: c.erro || "Não consegui excluir agora. Tente de novo." };
      await recarregar();
      return { aviso: c.aviso };
    },
    /** Logins ligados ao cliente (e-mail, último acesso, se ainda está com a senha provisória). */
    async logins(org_id: string): Promise<
      {
        email: string;
        papel: string;
        ultimo_login: string | null;
        provisoria: boolean;
      }[]
    > {
      if (!supabase) return [];
      const { data } = await supabase.rpc("admin_logins", { p_org: org_id });
      return (
        (data as {
          email: string;
          papel: string;
          ultimo_login: string | null;
          provisoria: boolean;
        }[]) ?? []
      );
    },
    /** Cria o login do dono com senha provisória (ou vincula um login que já existe). */
    async criarAcesso(
      org_id: string,
      email: string,
      senha: string,
      redefinir = false,
    ): Promise<{
      erro?: string;
      ja_existia?: boolean;
      senha_trocada?: boolean;
      enviado?: boolean;
      aviso?: string;
      link?: string;
    }> {
      if (!supabase)
        return {
          senha_trocada: true,
          link: `${window.location.origin}/?r=demo#painel`,
        };
      const { data } = await supabase.auth.getSession();
      const r = await fetch("/api/admin/acesso", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data.session?.access_token ?? ""}`,
        },
        body: JSON.stringify({ org_id, email, senha, redefinir }),
      }).catch(() => null);
      const c = r ? await r.json().catch(() => ({})) : {};
      if (!r || !r.ok)
        return {
          erro: c.erro || "Não consegui criar o acesso agora. Tente de novo.",
        };
      await recarregar();
      return c;
    },
    async mudarStatus(id: string, status: StatusAssin, motivo = "") {
      if (supabase) {
        const { error } = await supabase.rpc("admin_mudar_status", {
          p_org: id,
          p_status: status,
          p_motivo: motivo,
        });
        if (error) return error.message;
        await recarregar();
        return null;
      }
      setC(id, {
        status,
        publicada: ["teste", "ativa", "atrasada"].includes(status),
        ...(motivo ? { observacao: motivo } : {}),
      });
      log(id, `mudou status para ${status}`);
      return null;
    },
    async limites(id: string): Promise<Limites | null> {
      if (supabase) {
        const { data, error } = await supabase.rpc("admin_limites", { p_org: id });
        if (error || !data) return null;
        const d = data as Limites;
        return { ...d, valor: Number(d.valor), preco_plano: Number(d.preco_plano) };
      }
      const c = clientes.find((x) => x.org_id === id);
      const p = planos.find((x) => x.id === c?.plano);
      if (!c || !p) return null;
      const ex = extrasDemo[id] ?? { u: 0, l: 0 };
      return {
        plano: p.id,
        plano_nome: p.nome,
        plano_usuarios: p.usuarios ?? null,
        plano_lojas: p.lojas ?? null,
        usuarios_extra: ex.u,
        lojas_extra: ex.l,
        usuarios_limite: p.usuarios == null ? null : p.usuarios + ex.u,
        lojas_limite: p.lojas == null ? null : p.lojas + ex.l,
        usuarios_uso: c.usuarios,
        lojas_uso: 1,
        valor: c.valor,
        preco_plano: p.preco,
      };
    },
    async extras(id: string, usuarios: number, lojas: number, valor?: number): Promise<string | null> {
      if (supabase) {
        const { error } = await supabase.rpc("admin_extras", { p_org: id, p_usuarios_extra: usuarios, p_lojas_extra: lojas, p_valor: valor ?? null });
        if (error) return error.message.replace(/^.*?:\s*/, "");
        await recarregar();
        return null;
      }
      extrasDemo[id] = { u: usuarios, l: lojas };
      if (valor != null) setC(id, { valor });
      log(id, `liberou ${usuarios} usuários e ${lojas} unidades extras`);
      return null;
    },
    async mudarPlano(id: string, plano: string, valor?: number) {
      if (supabase) {
        const { error } = await supabase.rpc("admin_mudar_plano", {
          p_org: id,
          p_plano: plano,
          p_valor: valor ?? null,
        });
        if (error) return error.message;
        await recarregar();
        return null;
      }
      setC(id, {
        plano,
        valor: valor ?? planos.find((p) => p.id === plano)!.preco,
      });
      log(id, `mudou plano para ${plano}`);
      return null;
    },
    async gerarFatura(id: string) {
      if (supabase) {
        const { error } = await supabase.rpc("admin_gerar_fatura", {
          p_org: id,
        });
        if (error) return error.message;
        await recarregar();
        return null;
      }
      const c = clientes.find((x) => x.org_id === id)!;
      const comp = new Date(hoje.getFullYear(), hoje.getMonth(), 1).toISOString().slice(0, 10);
      if (faturas.some((f) => f.org_id === id && f.competencia === comp)) return "A fatura deste mês já existe";
      setFaturas((fs) => [
        {
          id: `${id}-${Date.now()}`,
          org_id: id,
          competencia: comp,
          vencimento: new Date(hoje.getFullYear(), hoje.getMonth(), 10).toISOString().slice(0, 10),
          valor: c.valor,
          status: "aberta",
          pago_em: null,
          forma: null,
        },
        ...fs,
      ]);
      log(id, "gerou fatura");
      return null;
    },
    async registrarPagamento(faturaId: string, forma = "Pix") {
      if (supabase) {
        const { error } = await supabase.rpc("admin_registrar_pagamento", {
          p_fatura: faturaId,
          p_forma: forma,
        });
        if (error) return error.message;
        await recarregar();
        return null;
      }
      const f = faturas.find((x) => x.id === faturaId)!;
      setFaturas((fs) => fs.map((x) => (x.id === faturaId ? { ...x, status: "paga", pago_em: new Date().toISOString(), forma } : x)));
      const prox = new Date(f.vencimento);
      prox.setMonth(prox.getMonth() + 1);
      setC(f.org_id, {
        status: "ativa",
        publicada: true,
        proximo_vencimento: prox.toISOString().slice(0, 10),
      });
      log(f.org_id, "registrou pagamento");
      return null;
    },
    async cobranca(id: string): Promise<Cobranca | null> {
      if (!supabase) return null;
      const { data } = await supabase.rpc("admin_cobranca", { p_org: id });
      return (data as Cobranca) ?? null;
    },
    // chama o servidor (pasta /api), que fala com a Asaas
    async servidor(
      rota: "ativar" | "atualizar",
      corpo: Record<string, unknown>,
    ): Promise<{
      erro?: string;
      link?: string;
      vencimento?: string;
      aviso?: string;
      cobrancas?: unknown[];
    }> {
      if (!supabase)
        return {
          erro: "A cobrança automática funciona na versão publicada, com a conta Asaas ligada.",
        };
      const { data } = await supabase.auth.getSession();
      try {
        const r = await fetch(`/api/cobranca/${rota}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${data.session?.access_token ?? ""}`,
          },
          body: JSON.stringify(corpo),
        });
        const j = await r.json().catch(() => ({ erro: `Servidor respondeu ${r.status}` }));
        if (r.ok) await recarregar();
        return j;
      } catch {
        return { erro: "Não consegui falar com o servidor." };
      }
    },
    recarregar,
  };

  return {
    modo: MODO,
    sessao,
    admin,
    carregando,
    erro,
    clientes,
    faturas,
    auditoria,
    planos,
    visao: v,
    saude,
    config,
    acoes,
  };
}
