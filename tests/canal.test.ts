import { describe, expect, it } from "vitest";
import { doCanal, opcoesDeVenda, precoNoCanal, textoDias, textoTamanhos } from "../src/lib/canal";
import type { Produto } from "../src/data/mock";

const base = { arte: "sem", desc: "" } as const;
const quent: Produto = {
  ...base,
  id: "q",
  cat: "Quentinhas",
  nome: "Frango",
  preco: 18,
  grupos: [
    {
      nome: "Tamanho",
      min: 1,
      max: 1,
      tamanho: true,
      itens: [
        { id: "m", nome: "M", preco: 18 },
        { id: "g", nome: "G", preco: 23 },
      ],
    },
  ],
};
const exec: Produto = { ...base, id: "e", cat: "Executivos", nome: "Estrogonofe", preco: 23, dias: [1] };
const coca: Produto = { ...base, id: "c", cat: "Bebidas", nome: "Coca", preco: 8, precoDelivery: 9 };
const canais = { Quentinhas: "delivery", Executivos: "salao" } as const;
const brl = (n: number) => `R$${n}`;

describe("cardápio salão × delivery", () => {
  it("cada canal mostra o seu, e o prato do dia só no dia", () => {
    expect(doCanal([quent, exec, coca], canais, "delivery", 1).map((p) => p.id)).toEqual(["q", "c"]);
    expect(doCanal([quent, exec, coca], canais, "salao", 1).map((p) => p.id)).toEqual(["e", "c"]);
    expect(doCanal([quent, exec, coca], canais, "salao", 2).map((p) => p.id)).toEqual(["c"]);
  });
  it("preço do delivery e promoção", () => {
    expect(precoNoCanal(coca, "delivery")).toBe(9);
    expect(precoNoCanal(coca, "salao")).toBe(8);
    expect(precoNoCanal({ ...coca, promo: 7 }, "delivery")).toBe(7);
  });
  it("tamanhos viram uma opção de venda cada", () => {
    expect(opcoesDeVenda(quent, "salao").map((o) => [o.nome, o.preco, o.tamanho])).toEqual([
      ["Frango M", 18, "m"],
      ["Frango G", 23, "g"],
    ]);
    expect(opcoesDeVenda(coca, "balcao")).toHaveLength(1);
    expect(textoTamanhos(quent, brl)).toBe("M R$18 · G R$23");
  });
  it("texto dos dias", () => {
    expect(textoDias([1])).toBe("Só segunda");
    expect(textoDias([1, 3])).toBe("Seg e Qua");
    expect(textoDias([])).toBe("");
  });
});

describe("tamanho do jeito antigo", () => {
  it("complemento Tamanho com valor a mais vira tamanhos com preço cheio", async () => {
    const { normalizarTamanhos } = await import("../src/lib/canal");
    const r = normalizarTamanhos(
      [
        { nome: "Acompanha", min: 1, max: 1, itens: [{ nome: "Fritas", preco: 0 }] },
        {
          nome: "Tamanho",
          min: 1,
          max: 1,
          itens: [
            { nome: "M", preco: 0 },
            { nome: "G", preco: 4 },
          ],
        },
      ],
      16,
    );
    expect(r[0]).toMatchObject({
      nome: "Tamanho",
      tamanho: true,
      itens: [
        { nome: "M", preco: 16 },
        { nome: "G", preco: 20 },
      ],
    });
    expect(r[1].nome).toBe("Acompanha");
  });
});
