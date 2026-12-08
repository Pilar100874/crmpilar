import { describe, expect, it } from "vitest";
import { avaliarFreteCif, calcularFreteNoPreco, custoVeiculoDia } from "./freteNoPreco";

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
  const config = { manutencaoMensal: 1100, extrasMensais: 1100, salarioMotorista: 4400, valorAjudanteDia: 150, jornadaBaseDia: 8, horasMensais: 220 };
  it("custo do dia rateia os custos mensais pela jornada, sem ajudante", () => {
    expect(custoVeiculoDia(config, 0)).toEqual({ veiculo: 240, ajudantes: 0, total: 240 });
  });
  it("soma a diária de cada ajudante quando a entrega usa ajudante", () => {
    expect(custoVeiculoDia(config, 2)).toEqual({ veiculo: 240, ajudantes: 300, total: 540 });
  });
  it("libera quando o frete no preço é igual ou maior que pedágios + custo do dia", () => {
    expect(avaliarFreteCif(340, 100, 240)).toEqual({ minimo: 340, falta: 0, cobre: true });
    expect(avaliarFreteCif(400, 100, 240).cobre).toBe(true);
  });
  it("bloqueia e informa quanto falta quando o frete no preço é menor", () => {
    expect(avaliarFreteCif(300, 100, 240)).toEqual({ minimo: 340, falta: 40, cobre: false });
  });
});
