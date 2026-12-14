// Dados da Central da rede: busca no servidor (modo real) ou monta números de exemplo (demonstração).
import { useCallback, useEffect, useState } from "react";
import { supabase, useDados } from "./dados";
import { UNIDADES_DEMO } from "./mock";

export type Alteracao = { id: number; quando: string; tipo: "preco" | "promo" | "novo" | "removido" | "esgotado" | "voltou" | "nome"; produto: string; antes: string | null; depois: string | null; quem: string | null; store_id: string; unidade: string };
export type PrecoRede = { produto: string; diferente: boolean; min: number; max: number; unidades: { store_id: string; unidade: string; preco: number; promo: number | null; esgotado: boolean }[] };
export type FregRede = {
  clientes: { id: string; nome: string; telefone: string | null; pedidos: number; gasto: number; ultimo: string; primeiro: string; unidades: number; preferida: string }[];
  unidades: { id: string; unidade: string; nome: string; clientes_90d: number; recorrentes_90d: number; fieis: number; sumidos: number; nota: number | null; avaliacoes: number }[];
  bairros: { bairro: string; total: number; por_unidade: Record<string, number> }[];
};
export type RelRede = {
  desde: string;
  dias: { dia: string; store_id: string; valor: number; pedidos: number }[];
  horas: { hora: number; pedidos: number }[];
  pagamentos: { forma: string; pedidos: number; valor: number }[];
  produtos: { produto: string; qtd: number; valor: number; por_unidade: Record<string, number> }[];
  cancelamentos: { store_id: string; n: number; motivos: string[] | null }[];
};
export type PrejRede = {
  unidades: { store_id: string; unidade: string; venda: number; custo: number; lancamentos: number; devolucao: number; desperdicio: number; cortesia: number }[];
  recentes: { quando: string; unidade: string; tipo: string; descricao: string; qtd: number; venda: number; custo: number; motivo: string | null; quem: string | null }[];
};
export type ConfigRede = {
  nome: string;
  rede_slug: string | null;
  logo_url: string | null;
  cor: string | null;
  instagram: string | null;
  whatsapp: string | null;
  avisos: { cardapio?: boolean; queda?: boolean; caixa?: boolean } | null;
  unidades: { id: string; nome: string; unidade: string | null; regiao: string | null; ordem: number; publicada: boolean }[];
};

const U = UNIDADES_DEMO;
const agoraMenos = (h: number) => new Date(Date.now() - h * 3600000).toISOString();

export const DEMO_REDE = {
  rede_alteracoes: (): Alteracao[] => [
    { id: 6, quando: agoraMenos(2), tipo: "preco", produto: "X-Bacon Duplo", antes: "R$ 39,90", depois: "R$ 42,90", quem: "Marcos (gerente)", store_id: U[2].id, unidade: "Unidade 3" },
    { id: 5, quando: agoraMenos(5), tipo: "esgotado", produto: "Onion rings", antes: null, depois: null, quem: "Carla (caixa)", store_id: U[1].id, unidade: "Unidade 2" },
    { id: 4, quando: agoraMenos(26), tipo: "promo", produto: "Combo Smash", antes: "sem promoção", depois: "R$ 36,90", quem: "Ana (gerente)", store_id: U[0].id, unidade: "Unidade 1" },
    { id: 3, quando: agoraMenos(30), tipo: "novo", produto: "Smash Picanha", antes: null, depois: "R$ 34,90", quem: "Marcos (gerente)", store_id: U[2].id, unidade: "Unidade 3" },
    { id: 2, quando: agoraMenos(52), tipo: "nome", produto: "Batata da casa", antes: "Batata rústica", depois: "Batata da casa", quem: "Ana (gerente)", store_id: U[0].id, unidade: "Unidade 1" },
    { id: 1, quando: agoraMenos(75), tipo: "removido", produto: "Suco de maracujá", antes: "R$ 10,90", depois: null, quem: "Carla (caixa)", store_id: U[1].id, unidade: "Unidade 2" },
  ],
  rede_precos: (): PrecoRede[] =>
    [
      ["X-Bacon Duplo", 39.9, 39.9, 42.9],
      ["Smash da Penha", 27.9, 27.9, 29.9],
      ["Combo Casal", 94.9, 94.9, 99.9],
      ["Batata cheddar e bacon", 26.9, 26.9, 26.9],
      ["Refrigerante lata", 6.5, 6.5, 7],
      ["Milk-shake de Ovomaltine", 19.9, 19.9, 19.9],
    ].map(([produto, a, b, c]) => {
      const ps = [a, b, c] as number[];
      return { produto: produto as string, diferente: new Set(ps).size > 1, min: Math.min(...ps), max: Math.max(...ps), unidades: U.map((u, i) => ({ store_id: u.id, unidade: u.unidade!, preco: ps[i], promo: null, esgotado: i === 1 && produto === "Onion rings" })) };
    }),
  rede_fregueses: (): FregRede => {
    const nomes = ["Ana Souza", "Bruno Lima", "Carla Costa", "Diego Rocha", "Eduarda Alves", "Felipe Gomes", "Gabriela Martins", "Henrique Ribeiro", "Isabela Pereira", "João Barbosa", "Karina Lima", "Lucas Souza"];
    return {
      clientes: nomes.map((nome, i) => ({
        id: `c${i}`,
        nome,
        telefone: `2199${7100000 + i * 37}`,
        pedidos: 24 - i * 2,
        gasto: Math.round((1480 - i * 110) * 100) / 100,
        ultimo: agoraMenos(i < 9 ? i * 30 : 24 * (35 + i)),
        primeiro: agoraMenos(24 * (300 - i * 10)),
        unidades: i % 4 === 0 ? 3 : i % 3 === 0 ? 2 : 1,
        preferida: U[i % 3].id,
      })),
      unidades: U.map((u, i) => ({ id: u.id, unidade: u.unidade!, nome: u.nome, clientes_90d: [812, 640, 355][i], recorrentes_90d: [402, 288, 121][i], fieis: [905, 731, 410][i], sumidos: [64, 91, 38][i], nota: [4.8, 4.4, 4.7][i], avaliacoes: [126, 98, 41][i] })),
      bairros: [
        ["Penha", { [U[0].id]: 188 }],
        ["Tijuca", { [U[1].id]: 164 }],
        ["Olaria", { [U[0].id]: 97, [U[1].id]: 12 }],
        ["Maracanã", { [U[1].id]: 88, [U[0].id]: 31 }],
        ["Barra da Tijuca", { [U[2].id]: 140 }],
        ["Vila Isabel", { [U[1].id]: 61, [U[0].id]: 44 }],
        ["Recreio dos Bandeirantes", { [U[2].id]: 72 }],
        ["Ramos", { [U[0].id]: 58 }],
      ].map(([bairro, por]) => ({ bairro: bairro as string, por_unidade: por as Record<string, number>, total: Object.values(por as Record<string, number>).reduce((t, n) => t + n, 0) })),
    };
  },
  rede_relatorio: (dias: number): RelRede => {
    const d0 = Date.now();
    const out: RelRede["dias"] = [];
    for (let k = dias - 1; k >= 0; k--)
      U.forEach((u, i) => {
        const p = [44, 36, 19][i] + ((k * 7 + i * 3) % 9) - 4;
        out.push({ dia: new Date(d0 - k * 86400000).toISOString().slice(0, 10), store_id: u.id, pedidos: p, valor: Math.round(p * [58.4, 63.9, 71.2][i] * 100) / 100 });
      });
    return {
      desde: new Date(d0 - (dias - 1) * 86400000).toISOString(),
      dias: out,
      horas: Array.from({ length: 13 }, (_, h) => ({ hora: h + 11, pedidos: Math.round(dias * [6, 14, 18, 9, 4, 3, 5, 9, 16, 24, 27, 19, 8][h]) })),
      pagamentos: [
        { forma: "pix", pedidos: 61 * dias, valor: 3790 * dias },
        { forma: "cartao", pedidos: 33 * dias, valor: 2120 * dias },
        { forma: "dinheiro", pedidos: 7 * dias, valor: 390 * dias },
      ],
      produtos: [
        ["X-Bacon Duplo", 31, 26, 14, 39.9],
        ["Combo Casal", 12, 9, 7, 94.9],
        ["Smash da Penha", 28, 17, 6, 27.9],
        ["Batata cheddar e bacon", 22, 16, 9, 26.9],
        ["Combo Smash", 15, 13, 6, 38.9],
      ].map(([produto, a, b, c, p]) => ({
        produto: produto as string,
        qtd: ((a as number) + (b as number) + (c as number)) * dias,
        valor: ((a as number) + (b as number) + (c as number)) * dias * (p as number),
        por_unidade: { [U[0].id]: (a as number) * dias, [U[1].id]: (b as number) * dias, [U[2].id]: (c as number) * dias },
      })),
      cancelamentos: [
        { store_id: U[0].id, n: Math.ceil(dias / 3), motivos: ["Demorou demais"] },
        { store_id: U[1].id, n: Math.ceil(dias / 2), motivos: ["Endereço errado", "Desisti"] },
      ],
    };
  },
  rede_prejuizos: (): PrejRede => ({
    unidades: U.map((u, i) => ({ store_id: u.id, unidade: u.unidade!, venda: [412.6, 655.3, 128.9][i], custo: [168.2, 287.5, 51.4][i], lancamentos: [14, 23, 5][i], devolucao: [60.1, 140.2, 18][i], desperdicio: [78.6, 120.9, 25][i], cortesia: [29.5, 26.4, 8.4][i] })),
    recentes: [
      { quando: agoraMenos(3), unidade: "Unidade 2", tipo: "desperdicio", descricao: "Pão de brioche vencido", qtd: 12, venda: 0, custo: 18, motivo: "Venceu", quem: "Carla" },
      { quando: agoraMenos(20), unidade: "Unidade 2", tipo: "devolucao", descricao: "X-Bacon Duplo", qtd: 1, venda: 39.9, custo: 14.2, motivo: "Chegou frio", quem: "Carla" },
      { quando: agoraMenos(44), unidade: "Unidade 1", tipo: "cortesia", descricao: "Milk-shake", qtd: 2, venda: 39.8, custo: 11.8, motivo: "Aniversário", quem: "Ana" },
    ],
  }),
  rede_config: (): ConfigRede => ({
    nome: "Brasa Burger",
    rede_slug: "brasa",
    logo_url: null,
    cor: null,
    instagram: "brasaburger",
    whatsapp: "21999990000",
    avisos: { cardapio: true, queda: true, caixa: true },
    unidades: U.map((u, i) => ({ id: u.id, nome: u.nome, unidade: u.unidade, regiao: u.regiao, ordem: i, publicada: true })),
  }),
};

/** Chama uma função da central (rede_*) com p_org da empresa; na demonstração devolve o exemplo. */
export function useRede<T>(nome: keyof typeof DEMO_REDE, args: Record<string, unknown> = {}, demo: () => T, ativo = true) {
  const d = useDados();
  const [dado, setDado] = useState<T | null>(null);
  const [erro, setErro] = useState("");
  const chave = JSON.stringify(args);
  const carregar = useCallback(async () => {
    if (!ativo) return;
    if (d.modo !== "real" || !supabase) return setDado(demo());
    const { data, error } = await supabase.rpc(nome, { p_org: d.loja.org_id, ...JSON.parse(chave) });
    if (error) return setErro(error.message.replace(/^.*?:\s*/, ""));
    setErro("");
    setDado(data as T);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.modo, d.loja.org_id, nome, chave, ativo]);
  useEffect(() => {
    carregar();
  }, [carregar]);
  return { dado, erro, recarregar: carregar };
}

export const num = (v: unknown) => Number(v ?? 0);
