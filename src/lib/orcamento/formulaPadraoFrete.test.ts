import { describe, expect, it } from "vitest";
import { ID_FORMULA_PADRAO_FRETE, formulaParaGravarNoCusto, idFormulaDoCusto } from "./formulaPadraoFrete";

const padraoDaEmpresa = { id: "linha-padrao", tokens: ["a"] };
const propria = { id: "formula-propria", tokens: ["b"] };

describe("fórmula padrão editável", () => {
  it("custo sem fórmula, ou com a cópia da padrão da empresa, usa a padrão", () => {
    expect(idFormulaDoCusto(null, null)).toBe(ID_FORMULA_PADRAO_FRETE);
    expect(idFormulaDoCusto(null, padraoDaEmpresa)).toBe(ID_FORMULA_PADRAO_FRETE);
    expect(idFormulaDoCusto({ id: "linha-padrao" }, padraoDaEmpresa)).toBe(ID_FORMULA_PADRAO_FRETE);
    expect(idFormulaDoCusto(propria, padraoDaEmpresa)).toBe("formula-propria");
  });

  it("custo na padrão grava a versão editada da empresa, para o orçamento calcular com ela", () => {
    expect(formulaParaGravarNoCusto(null, padraoDaEmpresa)).toBe(padraoDaEmpresa);
    expect(formulaParaGravarNoCusto(null, null)).toBeNull();
  });

  it("custo com fórmula própria mantém a própria", () => {
    expect(formulaParaGravarNoCusto(propria, padraoDaEmpresa)).toBe(propria);
  });
});
