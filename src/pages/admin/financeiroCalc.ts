import type { Cliente, Fatura } from "./adminDados";
import type { Custo } from "./crmDados";

const DIA = 86400000;
const dataDe = (s: string) => new Date(s.length === 10 ? s + "T12:00:00" : s);
const iso = (d: Date) => d.toISOString().slice(0, 10);

export type Entrada = { data: string; valor: number; org_id: string; tipo: "fatura" | "mensalidade"; atrasada: boolean };

/**
 * O que deve entrar nos próximos `dias`: faturas em aberto (inclusive as atrasadas, que podem ser pagas a qualquer momento)
 * e mensalidades de clientes ativos que ainda não viraram fatura.
 */
export function previsao(clientes: Cliente[], faturas: Fatura[], dias = 30, agora = Date.now()): { entradas: Entrada[]; semanas: { rotulo: string; valor: number }[]; total: number; atrasado: number } {
  const hoje = iso(new Date(agora));
  const limite = iso(new Date(agora + dias * DIA));
  const entradas: Entrada[] = [];
  const reais = new Set(clientes.filter((c) => !c.demo).map((c) => c.org_id));
  for (const f of faturas) {
    if (!reais.has(f.org_id) || (f.status !== "aberta" && f.status !== "atrasada") || f.vencimento > limite) continue;
    entradas.push({ data: f.vencimento < hoje ? hoje : f.vencimento, valor: f.valor, org_id: f.org_id, tipo: "fatura", atrasada: f.vencimento < hoje });
  }
  for (const c of clientes) {
    if (c.demo || (c.status !== "ativa" && c.status !== "atrasada") || !c.proximo_vencimento) continue;
    if (c.proximo_vencimento < hoje || c.proximo_vencimento > limite) continue;
    const jaTem = faturas.some((f) => f.org_id === c.org_id && f.vencimento === c.proximo_vencimento && f.status !== "cancelada");
    if (!jaTem) entradas.push({ data: c.proximo_vencimento, valor: c.valor, org_id: c.org_id, tipo: "mensalidade", atrasada: false });
  }
  const semanas = [0, 1, 2, 3].map((i) => {
    const de = iso(new Date(agora + i * 7 * DIA));
    const ate = i === 3 ? limite : iso(new Date(agora + (i + 1) * 7 * DIA - DIA));
    const valor = entradas.filter((e) => e.data >= de && e.data <= ate).reduce((t, e) => t + e.valor, 0);
    return { rotulo: i === 0 ? "Esta semana" : `${dataDe(de).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} a ${dataDe(ate).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}`, valor };
  });
  return { entradas: entradas.sort((a, b) => a.data.localeCompare(b.data)), semanas, total: entradas.reduce((t, e) => t + e.valor, 0), atrasado: entradas.filter((e) => e.atrasada).reduce((t, e) => t + e.valor, 0) };
}

export const FAIXAS_ATRASO = [
  { rotulo: "Até 15 dias", de: 1, ate: 15, cor: "#e0a100" },
  { rotulo: "16 a 30 dias", de: 16, ate: 30, cor: "#ff7a3d" },
  { rotulo: "Mais de 30 dias", de: 31, ate: 99999, cor: "#f0524a" },
];

/** Faturas vencidas e não pagas, por tempo de atraso. Inadimplência = atrasado ÷ receita mensal. */
export function atrasos(faturas: Fatura[], mrr: number, agora = Date.now()) {
  const hoje = iso(new Date(agora));
  // "atrasada" conta sempre (é o que a rotina de cobrança marcou); "aberta" só depois do vencimento
  const vencidas = faturas.filter((f) => f.status === "atrasada" || (f.status === "aberta" && f.vencimento < hoje)).map((f) => ({ ...f, dias: Math.max(1, Math.floor((agora - dataDe(f.vencimento).getTime()) / DIA)) }));
  const faixas = FAIXAS_ATRASO.map((fx) => {
    const l = vencidas.filter((f) => f.dias >= fx.de && f.dias <= fx.ate);
    return { ...fx, qtd: l.length, valor: l.reduce((t, f) => t + f.valor, 0), faturas: l };
  });
  const total = vencidas.reduce((t, f) => t + f.valor, 0);
  return { faixas, total, pct: mrr > 0 ? total / mrr : 0 };
}

/** Resultado do mês (mes = "AAAA-MM-01"): recebido, taxa da cobrança, custos e lucro. */
export function resultadoMes(faturas: Fatura[], custos: Custo[], mes: string, custoCobranca: number, taxaReal?: number | null) {
  const ym = mes.slice(0, 7);
  const pagas = faturas.filter((f) => f.status === "paga" && (f.pago_em ?? "").slice(0, 7) === ym);
  const recebido = pagas.reduce((t, f) => t + f.valor, 0);
  const taxaUnit = taxaReal ?? custoCobranca;
  const taxas = Math.round(pagas.length * taxaUnit * 100) / 100;
  const liquido = recebido - taxas;
  const doMes = custos.filter((c) => c.mes === mes);
  const totalCustos = doMes.reduce((t, c) => t + c.valor, 0);
  return { pagas, recebido, taxas, liquido, custos: doMes, totalCustos, lucro: liquido - totalCustos, margem: recebido > 0 ? (liquido - totalCustos) / recebido : 0 };
}

const celula = (v: unknown) => {
  const t = String(v ?? "");
  return /[";\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
const n = (v: number) => v.toFixed(2).replace(".", ",");

/** Planilha do mês para o contador (CSV com ; que o Excel abre direto). */
export function csvContador(clientes: Cliente[], faturas: Fatura[], r: ReturnType<typeof resultadoMes>, mes: string) {
  const nome = (id: string) => clientes.find((c) => c.org_id === id);
  const linhas: unknown[][] = [[`Freguês · fechamento de ${mes.slice(5, 7)}/${mes.slice(0, 4)}`], [], ["RECEBIMENTOS"], ["Cliente", "Razão social", "Competência", "Vencimento", "Pago em", "Forma", "Valor (R$)"]];
  for (const f of r.pagas) {
    const c = nome(f.org_id);
    linhas.push([c?.loja ?? "", c?.empresa ?? "", f.competencia, f.vencimento, (f.pago_em ?? "").slice(0, 10), f.forma ?? "", n(f.valor)]);
  }
  linhas.push([], ["CUSTOS DA PLATAFORMA"], ["Item", "Valor (R$)"]);
  for (const c of r.custos) linhas.push([c.item, n(c.valor)]);
  linhas.push(["Taxas de cobrança (estimadas)", n(r.taxas)]);
  linhas.push([], ["RESUMO"], ["Recebido", n(r.recebido)], ["Taxas de cobrança", n(r.taxas)], ["Custos", n(r.totalCustos)], ["Lucro", n(r.lucro)]);
  const abertas = faturas.filter((f) => f.competencia.slice(0, 7) === mes.slice(0, 7) && f.status !== "paga" && f.status !== "cancelada");
  if (abertas.length) {
    linhas.push([], ["FATURAS DO MÊS AINDA NÃO PAGAS"], ["Cliente", "Vencimento", "Situação", "Valor (R$)"]);
    for (const f of abertas) linhas.push([nome(f.org_id)?.loja ?? "", f.vencimento, f.status, n(f.valor)]);
  }
  return "﻿" + linhas.map((l) => l.map(celula).join(";")).join("\r\n");
}
