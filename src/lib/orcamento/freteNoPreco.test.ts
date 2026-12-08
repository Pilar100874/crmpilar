import { describe, expect, it } from "vitest";
import { avaliarFreteCif, calcularFreteNoPreco, etapaFreteCif, freteCifSugerido, lerValorFrete } from "./freteNoPreco";

describe("Frete embutido no preço por grupo", () => {
  const grupos = new Map([["a", 10], ["b", 0]]);
  it("aplica o percentual do grupo ao preço de cada item", () => {
    const r = calcularFreteNoPreco([
      { grupoId: "a", quantidade: 2, preco: 100 },
      { grupoId: "b", quantidade: 1, preco: 300 },
    ], grupos);
    expect(r.valor).toBe(20);
    expect(r.percentualDoTotal).toBe(4);
  });
  it("item sem grupo não tem frete no preço", () => {
    expect(calcularFreteNoPreco([{ grupoId: null, quantidade: 1, preco: 50 }], grupos)).toEqual({ valor: 0, percentualDoTotal: 0 });
  });
});

describe("Frete CIF mínimo", () => {
  it("libera quando o frete no preço é igual ou maior que pedágios + custo do veículo", () => {
    expect(avaliarFreteCif(340, 100, 240)).toEqual({ minimo: 340, falta: 0, saldo: 0, cobre: true });
    expect(avaliarFreteCif(400, 100, 240).cobre).toBe(true);
    expect(avaliarFreteCif(400, 100, 240).saldo).toBe(60);
  });
  it("bloqueia e informa quanto falta quando o frete no preço é menor", () => {
    expect(avaliarFreteCif(300, 100, 240)).toEqual({ minimo: 340, falta: 40, saldo: -40, cobre: false });
  });
});

describe("Frete CIF cobrado pelo vendedor", () => {
  it("soma o frete digitado ao frete no preço para cobrir o custo", () => {
    expect(avaliarFreteCif(3, 100, 0, 97)).toEqual({ minimo: 100, falta: 0, saldo: 0, cobre: true });
    expect(avaliarFreteCif(3, 100, 0, 50)).toEqual({ minimo: 100, falta: 47, saldo: -47, cobre: false });
  });
  it("sugere cobrar a diferença que falta entre o custo do frete e o frete no preço", () => {
    expect(freteCifSugerido(3, 100)).toBe(97);
    expect(freteCifSugerido(100, 100)).toBe(0);
    expect(freteCifSugerido(150, 100)).toBe(0);
  });
  it("lê o valor digitado em reais e ignora valores inválidos", () => {
    expect(lerValorFrete("1.250,50")).toBe(1250.5);
    expect(lerValorFrete("97")).toBe(97);
    expect(lerValorFrete("")).toBe(0);
    expect(lerValorFrete("-10")).toBe(10);
    expect(lerValorFrete("abc")).toBe(0);
  });
});

describe("Botão do orçamento no frete CIF", () => {
  const base = { tipoFrete: "cif" as const, temItens: true, assinaturaPedido: "a", assinaturaCalculada: null, custoCalculado: false };
  it("pede o cálculo do custo do frete antes de liberar o salvar", () => {
    expect(etapaFreteCif(base)).toBe("calcular");
  });
  it("libera a avaliação depois de calculado para o pedido atual", () => {
    expect(etapaFreteCif({ ...base, assinaturaCalculada: "a", custoCalculado: true })).toBe("calculado");
  });
  it("qualquer alteração do pedido volta ao botão de calcular", () => {
    expect(etapaFreteCif({ ...base, assinaturaPedido: "b", assinaturaCalculada: "a", custoCalculado: true })).toBe("calcular");
  });
  it("cálculo que falhou não libera", () => {
    expect(etapaFreteCif({ ...base, assinaturaCalculada: "a", custoCalculado: false })).toBe("calcular");
  });
  it("FOB ou sem tipo de frete não exige cálculo", () => {
    expect(etapaFreteCif({ ...base, tipoFrete: "fob" })).toBe("livre");
    expect(etapaFreteCif({ ...base, tipoFrete: null })).toBe("livre");
  });
});
