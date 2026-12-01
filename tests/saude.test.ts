import { describe, expect, it } from "vitest";
import { ETAPAS, funil, notaSaude, proximaEtapa } from "../src/pages/admin/saudeCalc";
import type { Cliente, Saude } from "../src/pages/admin/adminDados";

const AGORA = new Date("2026-11-30T12:00:00Z").getTime();
const dias = (n: number) => new Date(AGORA - n * 86400000).toISOString();
const base: Saude = {
  org_id: "o1",
  pedidos_7d: 20,
  pedidos_7d_antes: 18,
  primeiro_pedido_em: dias(60),
  ultimo_login: dias(0),
  usuarios: 2,
  primeira_paga_em: dias(30),
  et_publicada: true,
  et_cardapio: true,
  et_visual: true,
  et_horarios: true,
  et_pagamento: true,
  et_entrega: true,
  et_whatsapp: true,
  rec_automacoes: true,
  rec_cupons: true,
  rec_fidelidade: true,
  rec_mesas: true,
  rec_whatsapp_auto: false,
  rec_pagamento_online: false,
  rec_nota_fiscal: false,
  rec_meta: false,
  rec_link: false,
};

describe("nota de saúde", () => {
  it("cliente completo e ativo tira 100", () => {
    const n = notaSaude(base, AGORA);
    expect(n.nota).toBe(100);
    expect(n.faixa).toBe("bem");
    expect(n.motivos).toEqual([]);
  });

  it("sem pedidos, dono sumido e implantação parada fica em risco com os motivos", () => {
    const n = notaSaude({ ...base, pedidos_7d: 0, pedidos_7d_antes: 0, ultimo_login: dias(20), primeiro_pedido_em: null, et_entrega: false, rec_automacoes: false, rec_cupons: false, rec_fidelidade: false, rec_mesas: false }, AGORA);
    expect(n.faixa).toBe("risco");
    expect(n.motivos).toContain("nenhum pedido nos últimos 7 dias");
    expect(n.motivos).toContain("o dono não entra no painel há 20 dias");
    expect(n.motivos).toContain("implantação em 6 de 8 etapas");
    expect(n.motivos).toContain("não usa nenhum recurso extra");
  });

  it("queda de pedidos aparece como motivo", () => {
    const n = notaSaude({ ...base, pedidos_7d: 10, pedidos_7d_antes: 20 }, AGORA);
    expect(n.motivos).toContain("pedidos caíram 50% na semana");
    expect(n.nota).toBeLessThan(100);
  });

  it("a próxima etapa segue a ordem da implantação", () => {
    expect(proximaEtapa({ ...base, et_horarios: false, et_whatsapp: false })?.rotulo).toBe("Horários");
    expect(proximaEtapa(base)).toBeNull();
    expect(ETAPAS).toHaveLength(8);
  });
});

describe("funil de teste", () => {
  const cli = (id: string, status: Cliente["status"], criado: number, publicada = true) => ({ org_id: id, status, criado_em: dias(criado), publicada, demo: false }) as Cliente;
  it("conta cadastros recentes e a conversão só de quem terminou o teste", () => {
    const clientes = [cli("a", "ativa", 40), cli("b", "teste", 5), cli("c", "cancelada", 50, false), cli("d", "ativa", 200)];
    const saude = [
      { ...base, org_id: "a" },
      { ...base, org_id: "b", primeira_paga_em: null },
      { ...base, org_id: "c", primeira_paga_em: null, primeiro_pedido_em: null, et_publicada: false },
    ];
    const f = funil(clientes, saude, 90, AGORA);
    expect(f.etapas.map((e) => e.n)).toEqual([3, 2, 2, 1]);
    expect(f.terminaram).toBe(2);
    expect(f.converteram).toBe(1);
  });
});
