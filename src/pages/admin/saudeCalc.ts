import type { Cliente, Saude } from "./adminDados";

const DIA = 86400000;

/** Etapas da implantação, na ordem em que a equipe ajuda o dono. */
export const ETAPAS: { id: keyof Saude | "primeiro_pedido"; rotulo: string; dica: string }[] = [
  { id: "et_cardapio", rotulo: "Cardápio", dica: "cadastrar pelo menos 5 itens no cardápio" },
  { id: "et_visual", rotulo: "Logo", dica: "colocar a logo da loja" },
  { id: "et_horarios", rotulo: "Horários", dica: "preencher os horários de funcionamento" },
  { id: "et_pagamento", rotulo: "Pagamento", dica: "escolher as formas de pagamento (Pix, cartão, dinheiro)" },
  { id: "et_entrega", rotulo: "Entrega", dica: "desenhar as zonas de entrega no mapa" },
  { id: "et_whatsapp", rotulo: "WhatsApp", dica: "informar o WhatsApp da loja" },
  { id: "et_publicada", rotulo: "Loja no ar", dica: "publicar a loja" },
  { id: "primeiro_pedido", rotulo: "1º pedido", dica: "divulgar o link e receber o primeiro pedido" },
];

export const RECURSOS: { id: keyof Saude; rotulo: string }[] = [
  { id: "rec_automacoes", rotulo: "Automações" },
  { id: "rec_cupons", rotulo: "Cupons" },
  { id: "rec_fidelidade", rotulo: "Cashback" },
  { id: "rec_mesas", rotulo: "Mesas" },
  { id: "rec_whatsapp_auto", rotulo: "WhatsApp automático" },
  { id: "rec_pagamento_online", rotulo: "Pagamento online" },
  { id: "rec_nota_fiscal", rotulo: "Nota fiscal" },
  { id: "rec_meta", rotulo: "Anúncios da Meta" },
  { id: "rec_link", rotulo: "Link na bio" },
];

export const etapaFeita = (s: Saude, id: (typeof ETAPAS)[number]["id"]) => (id === "primeiro_pedido" ? !!s.primeiro_pedido_em : !!s[id]);
export const etapasFeitas = (s: Saude) => ETAPAS.filter((e) => etapaFeita(s, e.id)).length;
export const proximaEtapa = (s: Saude) => ETAPAS.find((e) => !etapaFeita(s, e.id)) ?? null;
export const recursosLigados = (s: Saude) => RECURSOS.filter((r) => s[r.id]);

export type Faixa = "bem" | "atencao" | "risco";
export type Nota = { nota: number; faixa: Faixa; motivos: string[] };

export const FAIXA: Record<Faixa, { rotulo: string; cor: string }> = {
  bem: { rotulo: "Saudável", cor: "#2f9e6b" },
  atencao: { rotulo: "Atenção", cor: "#e0a100" },
  risco: { rotulo: "Risco", cor: "#f0524a" },
};

/**
 * Nota de 0 a 100. Pesos: uso na semana 40, tendência 15, dono entrando 20, implantação 15, recursos 10.
 * Os motivos dizem o que puxou a nota para baixo, do mais grave para o menos.
 */
export function notaSaude(s: Saude, agora = Date.now()): Nota {
  const motivos: string[] = [];
  const uso = 40 * Math.min(1, s.pedidos_7d / 15);
  if (s.pedidos_7d === 0) motivos.push("nenhum pedido nos últimos 7 dias");
  else if (s.pedidos_7d < 5) motivos.push(`só ${s.pedidos_7d} ${s.pedidos_7d === 1 ? "pedido" : "pedidos"} na semana`);

  let tend = 15;
  if (s.pedidos_7d_antes > 0 && s.pedidos_7d < s.pedidos_7d_antes * 0.8) {
    tend = 15 * (s.pedidos_7d / s.pedidos_7d_antes);
    if (s.pedidos_7d > 0) motivos.push(`pedidos caíram ${Math.round((1 - s.pedidos_7d / s.pedidos_7d_antes) * 100)}% na semana`);
  } else if (s.pedidos_7d === 0 && s.pedidos_7d_antes === 0) tend = 0;

  const dias = s.ultimo_login ? Math.floor((agora - new Date(s.ultimo_login).getTime()) / DIA) : null;
  const acesso = dias === null ? 0 : dias <= 2 ? 20 : dias <= 7 ? 12 : dias <= 14 ? 5 : 0;
  if (dias === null) motivos.push("o dono nunca entrou no painel");
  else if (dias > 7) motivos.push(`o dono não entra no painel há ${dias} dias`);

  const feitas = etapasFeitas(s);
  const impl = 15 * (feitas / ETAPAS.length);
  if (feitas < ETAPAS.length) motivos.push(`implantação em ${feitas} de ${ETAPAS.length} etapas`);

  const rec = recursosLigados(s).length;
  const recursos = Math.min(10, rec * 2.5);
  if (rec <= 1) motivos.push(rec === 0 ? "não usa nenhum recurso extra" : "usa só 1 recurso extra");

  const nota = Math.round(uso + tend + acesso + impl + recursos);
  return { nota, faixa: nota >= 70 ? "bem" : nota >= 40 ? "atencao" : "risco", motivos };
}

/** Funil dos cadastros recentes: cadastrou → loja no ar → 1º pedido → pagou. */
export function funil(clientes: Cliente[], saude: Saude[], dias = 90, agora = Date.now()) {
  const porOrg = new Map(saude.map((s) => [s.org_id, s]));
  const novos = clientes.filter((c) => !c.demo && agora - new Date(c.criado_em).getTime() <= dias * DIA);
  const s = (c: Cliente) => porOrg.get(c.org_id);
  const publicou = novos.filter((c) => s(c)?.et_publicada || c.publicada);
  const pedido = novos.filter((c) => s(c)?.primeiro_pedido_em);
  const pagou = novos.filter((c) => s(c)?.primeira_paga_em || c.status === "ativa");
  // conversão: só quem já terminou o teste (os que ainda estão testando não contam contra)
  const terminaram = novos.filter((c) => c.status !== "teste");
  const converteram = terminaram.filter((c) => s(c)?.primeira_paga_em || c.status === "ativa");
  const mesAtual = new Date(agora).toISOString().slice(0, 7);
  return {
    etapas: [
      { rotulo: "Cadastraram", n: novos.length },
      { rotulo: "Loja no ar", n: publicou.length },
      { rotulo: "1º pedido", n: pedido.length },
      { rotulo: "Pagaram", n: pagou.length },
    ],
    terminaram: terminaram.length,
    converteram: converteram.length,
    novosMes: clientes.filter((c) => !c.demo && c.criado_em.slice(0, 7) === mesAtual).length,
    pagaramMes: saude.filter((x) => x.primeira_paga_em?.slice(0, 7) === mesAtual && !clientes.find((c) => c.org_id === x.org_id)?.demo).length,
  };
}
