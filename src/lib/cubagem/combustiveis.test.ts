import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { codigoDoCombustivel, erroCombustivelObrigatorio, erroNomeCombustivel, opcoesCombustivel, precoDoCombustivel, rotuloCombustivel, type Combustivel } from "./combustiveis";

const lista: Combustivel[] = [
  { id: "1", codigo: "diesel", nome: "Diesel", preco: 6 },
  { id: "2", codigo: "diesel_s10", nome: "Diesel S10", preco: 6.4 },
];

describe("cadastro de combustíveis", () => {
  it("o preço vem do combustível cadastrado; sem cadastro é zero", () => {
    expect(precoDoCombustivel(lista, "diesel_s10")).toBe(6.4);
    expect(precoDoCombustivel(lista, null)).toBe(6);
    expect(precoDoCombustivel(lista, "gasolina")).toBe(0);
    expect(precoDoCombustivel(null, "diesel")).toBe(0);
  });
  it("o nome mostrado vem do cadastro", () => {
    expect(rotuloCombustivel("diesel_s10", lista)).toBe("Diesel S10");
    expect(rotuloCombustivel(null, lista)).toBe("Diesel");
    expect(rotuloCombustivel("eletrico")).toBe("Elétrico");
  });
  it("combustível novo ganha código próprio, sem repetir um existente", () => {
    expect(codigoDoCombustivel("Biometano (m³)")).toBe("biometano_m");
    expect(codigoDoCombustivel("Diesel", ["diesel"])).toBe("diesel_2");
    expect(codigoDoCombustivel("Diesel", ["diesel", "diesel_2"])).toBe("diesel_3");
  });
  it("não aceita nome vazio nem repetido", () => {
    expect(erroNomeCombustivel("  ", lista)).toBe("Informe o nome do combustível");
    expect(erroNomeCombustivel(" diesel ", lista)).toBe("Já existe um combustível com este nome");
    expect(erroNomeCombustivel("Diesel", lista, "1")).toBeNull();
    expect(erroNomeCombustivel("Arla", lista)).toBeNull();
  });
  it("o tipo de combustível é obrigatório no veículo", () => {
    expect(erroCombustivelObrigatorio("")).toBe("Selecione o tipo de combustível do veículo");
    expect(erroCombustivelObrigatorio(null)).toBe("Selecione o tipo de combustível do veículo");
    expect(erroCombustivelObrigatorio("diesel_s10")).toBeNull();
  });
  it("o seletor mantém o combustível já gravado mesmo fora do cadastro", () => {
    expect(opcoesCombustivel(lista, "diesel").map(o => o.valor)).toEqual(["diesel", "diesel_s10"]);
    expect(opcoesCombustivel(lista, "gnv")).toContainEqual({ valor: "gnv", rotulo: "GNV (fora do cadastro)" });
  });
});
