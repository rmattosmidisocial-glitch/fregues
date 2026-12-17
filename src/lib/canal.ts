// Cardápio salão × Cardápio delivery: o que aparece em cada canal, o preço em cada um, tamanhos e dias da semana.
import type { Canal, Produto } from "../data/mock";

export const NOME_CANAL: Record<Canal, string> = { todos: "Salão e delivery", salao: "Cardápio salão", delivery: "Cardápio delivery" };
export const DIAS_CURTOS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

/** Dia da semana agora, no horário de Brasília (0 = domingo). */
export function diaHoje(agora = new Date()): number {
  const nome = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "America/Sao_Paulo" }).format(agora);
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(nome);
}

/** A categoria aparece neste canal? (o caixa/balcão vende tudo) */
export const categoriaNoCanal = (catCanal: Record<string, Canal>, cat: string, canal: "salao" | "delivery") => {
  const c = catCanal[cat] ?? "todos";
  return c === "todos" || c === canal;
};

/** Serve hoje? (sem dias marcados = todos os dias) */
export const serveHoje = (p: Pick<Produto, "dias">, dia = diaHoje()) => !p.dias?.length || p.dias.includes(dia);

/** Só o que aparece neste canal e hoje. */
export function doCanal(cardapio: Produto[], catCanal: Record<string, Canal>, canal: "salao" | "delivery", dia = diaHoje()) {
  return cardapio.filter((p) => categoriaNoCanal(catCanal, p.cat, canal) && serveHoje(p, dia));
}

export const grupoTamanho = (p: Pick<Produto, "grupos">) => p.grupos?.find((g) => g.tamanho && g.itens.length);

/** Preço do item no canal (sem tamanho): promoção vale nos dois; no delivery pode ter preço próprio. */
export function precoNoCanal(p: Pick<Produto, "preco" | "promo" | "precoDelivery">, canal: "salao" | "delivery" | "balcao") {
  if (p.promo != null) return p.promo;
  return canal === "delivery" && p.precoDelivery != null ? p.precoDelivery : p.preco;
}

/** "M R$ 16,00 · G R$ 20,00" */
export function textoTamanhos(p: Pick<Produto, "grupos">, brl: (n: number) => string) {
  const g = grupoTamanho(p);
  return g ? g.itens.map((o) => `${o.nome} ${brl(o.preco)}`).join(" · ") : "";
}

/** Texto curto dos dias: "Seg e Qua", "Só segunda". */
export function textoDias(dias?: number[]) {
  if (!dias?.length || dias.length === 7) return "";
  const longos = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  if (dias.length === 1) return `Só ${longos[dias[0]]}`;
  const n = [...dias].sort().map((d) => DIAS_CURTOS[d]);
  return n.slice(0, -1).join(", ") + " e " + n[n.length - 1];
}

/** Como o item é vendido no salão/caixa: uma linha por tamanho (ou uma só, sem tamanhos). */
export type OpcaoVenda = { chave: string; p: Produto; nome: string; rotulo: string; preco: number; tamanho?: string };
export function opcoesDeVenda(p: Produto, canal: "salao" | "balcao"): OpcaoVenda[] {
  const g = grupoTamanho(p);
  if (!g) return [{ chave: p.id, p, nome: p.nome, rotulo: "", preco: precoNoCanal(p, canal) }];
  return g.itens.map((o) => ({ chave: `${p.id}:${o.id ?? o.nome}`, p, nome: `${p.nome} ${o.nome}`, rotulo: o.nome, preco: o.preco, tamanho: o.id ?? o.nome }));
}

/**
 * Tamanhos guardados do jeito antigo (complemento "Tamanho" com valor A MAIS, ex.: M +0, G +4)
 * viram tamanhos de verdade, cada um com o seu preço (M R$ 16, G R$ 20).
 */
export function normalizarTamanhos<G extends { nome: string; min: number; max: number; tamanho?: boolean; itens: { nome: string; preco: number; id?: string }[] }>(grupos: G[], preco: number): G[] {
  if (grupos.some((g) => g.tamanho)) return grupos;
  const i = grupos.findIndex((g) => /tamanh/i.test(g.nome) && g.max === 1 && g.itens.length > 0);
  if (i < 0) return grupos;
  const g = grupos[i];
  const tam = { ...g, nome: "Tamanho", min: 1, max: 1, tamanho: true, itens: g.itens.map((o) => ({ ...o, preco: Math.round((preco + o.preco) * 100) / 100 })) };
  return [tam, ...grupos.filter((_, j) => j !== i)];
}
