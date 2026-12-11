import { describe, expect, it } from "vitest";
import { modalidadeFreteNfe, normalizarPlaca, pendenciaTransporteFob, resumoCarga } from "./transporteFob";

const solto = { id: "a", nome: "Bobina", peso_unitario: 2.5, tipo_agrupamento: "individual" } as any;
const caixa = { id: "b", nome: "Copo", peso_unitario: 0.1, tipo_agrupamento: "caixa", quantidade_por_agrupamento: 100, embalagem_peso: 11 } as any;

describe("transporte do pedido", () => {
  it("soma volumes, peso bruto e peso líquido dos itens", () => {
    const r = resumoCarga([{ produto: solto, quantidade: 4 }, { produto: caixa, quantidade: 250 }]);
    expect(r.volumes).toBe(4 + 3); // 250 unidades em caixas de 100 = 3 caixas
    expect(r.pesoLiquidoKg).toBe(4 * 2.5 + 250 * 0.1);
    expect(r.pesoBrutoKg).toBe(4 * 2.5 + 11 * 2.5);
    expect(r.semPeso).toBe(0);
  });
  it("conta o item sem peso cadastrado e deixa fora da soma", () => {
    const r = resumoCarga([{ produto: { id: "c", nome: "Sem peso", tipo_agrupamento: "individual" } as any, quantidade: 2 }]);
    expect(r).toMatchObject({ volumes: 2, pesoBrutoKg: 0, pesoLiquidoKg: 0, semPeso: 1 });
  });
  it("FOB exige transportadora; placa é opcional, mas precisa ser válida e ter UF", () => {
    expect(pendenciaTransporteFob({ tipoFrete: "cif" })).toBeNull();
    expect(pendenciaTransporteFob({ tipoFrete: "fob" })?.campo).toBe("transportadora");
    expect(pendenciaTransporteFob({ tipoFrete: "fob", transportadoraId: "t" })).toBeNull();
    expect(pendenciaTransporteFob({ tipoFrete: "fob", transportadoraId: "t", placa: "AB1234" })?.campo).toBe("placa");
    expect(pendenciaTransporteFob({ tipoFrete: "fob", transportadoraId: "t", placa: "ABC1D23" })?.campo).toBe("uf");
    expect(pendenciaTransporteFob({ tipoFrete: "fob", transportadoraId: "t", placa: "abc-1234", uf: "SP" })).toBeNull();
  });
  it("normaliza a placa e traduz o tipo de frete para a nota", () => {
    expect(normalizarPlaca("abc-1d23")).toBe("ABC1D23");
    expect(modalidadeFreteNfe("cif")).toBe(0);
    expect(modalidadeFreteNfe("fob")).toBe(1);
    expect(modalidadeFreteNfe(null)).toBeNull();
  });
});
