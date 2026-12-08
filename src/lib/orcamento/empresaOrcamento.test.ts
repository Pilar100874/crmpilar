import { describe, expect, it } from "vitest";
import { empresaFixaDoOrcamento } from "./empresaOrcamento";

describe("Empresa do orçamento segue a seleção dos contatos", () => {
  it("orçamento novo usa sempre a empresa selecionada nos contatos", () => {
    expect(empresaFixaDoOrcamento("emp-1", null)).toBe("emp-1");
  });
  it("sem seleção nos contatos a escolha fica livre", () => {
    expect(empresaFixaDoOrcamento(null, null)).toBeNull();
  });
  it("orçamento já salvo mantém a empresa gravada", () => {
    expect(empresaFixaDoOrcamento("emp-1", "orc-9")).toBeNull();
  });
});
