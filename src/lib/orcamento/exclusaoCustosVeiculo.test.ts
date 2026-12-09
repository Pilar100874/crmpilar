import { describe, expect, it } from "vitest";
import { bloqueioExclusaoCusto, bloqueioExclusaoFormula, nomeDaCopia } from "./exclusaoCustosVeiculo";

describe("exclusão de fórmulas", () => {
  it("permite excluir uma fórmula que nenhum custo de veículo usa", () => {
    expect(bloqueioExclusaoFormula("Frete curto", 0)).toBeNull();
  });
  it("impede excluir uma fórmula vinculada a um custo de veículo", () => {
    expect(bloqueioExclusaoFormula("Frete curto", 1)).toContain("não pode ser excluída");
    expect(bloqueioExclusaoFormula("Frete curto", 3)).toContain("3 custos de veículo usam");
  });
});

describe("exclusão de custo por tipo de veículo", () => {
  it("permite excluir um custo sem veículo da frota ligado", () => {
    expect(bloqueioExclusaoCusto([])).toBeNull();
  });
  it("impede excluir um custo amarrado a um veículo", () => {
    expect(bloqueioExclusaoCusto(["ABC1D23"])).toContain("vinculado a o veículo ABC1D23");
    expect(bloqueioExclusaoCusto(["A", "B", "C", "D", "E", "F", "G"])).toContain("e mais 2");
  });
});

describe("nome da fórmula duplicada", () => {
  it("acrescenta (cópia) e numera quando o nome já existe", () => {
    expect(nomeDaCopia("Frete curto", ["Frete curto"])).toBe("Frete curto (cópia)");
    expect(nomeDaCopia("Frete curto", ["Frete curto", "frete curto (cópia)"])).toBe("Frete curto (cópia 2)");
    expect(nomeDaCopia("Frete curto (cópia)", ["Frete curto", "Frete curto (cópia)"])).toBe("Frete curto (cópia 2)");
  });
  it("tira o (Padrão) ao duplicar a fórmula padrão", () => {
    expect(nomeDaCopia("Frete Completo (Padrão)", ["Frete Completo (Padrão)"])).toBe("Frete Completo (cópia)");
  });
});
