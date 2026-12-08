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

import { contatoDoOrcamento } from "./empresaOrcamento";

describe("Contato do orçamento é um dos contatos da empresa", () => {
  const contatos = [{ id: "a" }, { id: "b" }];
  it("mantém o contato escolhido quando pertence à empresa", () => {
    expect(contatoDoOrcamento("b", contatos)).toBe("b");
  });
  it("recusa contato de outra empresa e exige nova escolha", () => {
    expect(contatoDoOrcamento("x", contatos)).toBe("");
  });
  it("com vários contatos e nenhum escolhido, exige a escolha", () => {
    expect(contatoDoOrcamento("", contatos)).toBe("");
  });
  it("sugere o contato selecionado no Atendimento quando é da empresa", () => {
    expect(contatoDoOrcamento("", contatos, "a")).toBe("a");
    expect(contatoDoOrcamento("", contatos, "x")).toBe("");
  });
  it("empresa com um único contato já fica com ele", () => {
    expect(contatoDoOrcamento("", [{ id: "a" }])).toBe("a");
  });
});
