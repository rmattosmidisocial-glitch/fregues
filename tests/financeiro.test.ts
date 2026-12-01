import { describe, expect, it } from "vitest";
import { atrasos, csvContador, previsao, resultadoMes } from "../src/pages/admin/financeiroCalc";
import type { Cliente, Fatura } from "../src/pages/admin/adminDados";

const AGORA = new Date("2026-12-01T12:00:00Z").getTime();
const cli = (id: string, p: Partial<Cliente> = {}) => ({ org_id: id, loja: `Loja ${id}`, empresa: `Empresa ${id}`, status: "ativa", valor: 189, proximo_vencimento: "2026-12-10", demo: false, ...p }) as Cliente;
const fat = (id: string, org: string, p: Partial<Fatura>) => ({ id, org_id: org, competencia: "2026-11-01", vencimento: "2026-11-10", valor: 189, status: "aberta", pago_em: null, forma: null, ...p }) as Fatura;

describe("previsão", () => {
  it("soma faturas abertas, vencidas e mensalidades sem fatura, sem contar em dobro", () => {
    const clientes = [cli("a"), cli("b", { proximo_vencimento: "2026-12-20" }), cli("demo", { demo: true })];
    const faturas = [fat("f1", "a", { vencimento: "2026-12-10" }), fat("f2", "b", { vencimento: "2026-11-20", status: "atrasada" }), fat("f3", "demo", { vencimento: "2026-12-05" })];
    const p = previsao(clientes, faturas, 30, AGORA);
    // f1 (a), f2 vencida (b) e a mensalidade de b do dia 20 (sem fatura); a do dia 10 já tem fatura
    expect(p.total).toBe(189 * 3);
    expect(p.atrasado).toBe(189);
    expect(p.semanas.reduce((t, s) => t + s.valor, 0)).toBe(p.total);
  });
});

describe("atrasos", () => {
  it("separa por faixa e calcula a inadimplência sobre a receita do mês", () => {
    const f = [fat("1", "a", { vencimento: "2026-11-25" }), fat("2", "a", { vencimento: "2026-11-10", status: "atrasada" }), fat("3", "a", { vencimento: "2026-10-01", status: "atrasada" }), fat("4", "a", { vencimento: "2026-10-01", status: "paga" })];
    const r = atrasos(f, 1890, AGORA);
    expect(r.faixas.map((x) => x.qtd)).toEqual([1, 1, 1]);
    expect(r.total).toBe(567);
    expect(r.pct).toBeCloseTo(0.3);
  });
});

describe("resultado do mês", () => {
  it("recebido menos taxas menos custos", () => {
    const f = [fat("1", "a", { status: "paga", pago_em: "2026-12-02T10:00:00Z" }), fat("2", "b", { status: "paga", pago_em: "2026-11-30T10:00:00Z" })];
    const r = resultadoMes(f, [{ id: 1, mes: "2026-12-01", item: "Vercel", valor: 100 }], "2026-12-01", 2);
    expect(r.recebido).toBe(189);
    expect(r.taxas).toBe(2);
    expect(r.lucro).toBe(87);
    const csv = csvContador([cli("a")], f, r, "2026-12-01");
    expect(csv).toContain("Loja a;Empresa a");
    expect(csv).toContain("Lucro;87,00");
  });
});
