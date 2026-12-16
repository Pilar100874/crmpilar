import { describe, expect, it } from "vitest";
import { descreverProgresso, dividirPedido } from "./separacaoParcial";

const itens = [
  { produtoId: "a", nome: "Bobina", unidade: "kg", quantidade: 11 },
  { produtoId: "b", nome: "Caixa", unidade: "un", quantidade: 3 },
  { produtoId: "c", nome: "Fita", unidade: "un", quantidade: 2 },
];

describe("separação parcial do pedido", () => {
  it("o que foi separado fica no pedido e o que faltou vai para o pedido de saldo", () => {
    const d = dividirPedido(itens, [{ produtoId: "a", quantidade: 3 }, { produtoId: "a", quantidade: 2 }, { produtoId: "c", quantidade: 2 }]);
    expect(d.pode).toBe(true);
    expect(d.fica.map(l => [l.produtoId, l.separada])).toEqual([["a", 5], ["c", 2]]);
    expect(d.saldo.map(l => [l.produtoId, l.saldo])).toEqual([["a", 6], ["b", 3]]);
    expect(descreverProgresso(d)).toBe("1 de 3 itens separados por inteiro");
  });
  it("sem nada separado não há o que faturar", () => {
    const d = dividirPedido(itens, []);
    expect(d.pode).toBe(false);
    expect(d.motivo).toBe("Nada deste pedido foi separado ainda.");
  });
  it("pedido separado por inteiro não gera saldo", () => {
    const d = dividirPedido(itens, [{ produtoId: "a", quantidade: 11 }, { produtoId: "b", quantidade: 3 }, { produtoId: "c", quantidade: 2 }]);
    expect(d.pode).toBe(false);
    expect(d.saldo).toEqual([]);
  });
  it("linhas repetidas do mesmo produto somam antes de dividir", () => {
    const d = dividirPedido([{ produtoId: "a", nome: "Bobina", quantidade: 4 }, { produtoId: "a", nome: "Bobina", quantidade: 6 }], [{ produtoId: "a", quantidade: 7 }]);
    expect(d.linhas).toHaveLength(1);
    expect(d.saldo[0].saldo).toBe(3);
  });
});
