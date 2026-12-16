import { describe, expect, it } from "vitest";
import { etiquetasDaSeparacao, numeroNfeDoPedido, volumesValidos } from "./etiquetaSeparacao";

const base = { pedido: "#00006E56", cliente: "PILAR PAPEIS", ordemCompra: "OC-77", nfe: "1234", vaga: "F04" };
describe("etiquetas da separação", () => {
  it("com mais de um volume numera 1/5, 2/5 ... 5/5", () => {
    const e = etiquetasDaSeparacao({ ...base, volumes: 5 });
    expect(e.map(x => x.sequencia)).toEqual(["1/5", "2/5", "3/5", "4/5", "5/5"]);
    expect(e[2]).toMatchObject({ pedido: "#00006E56", cliente: "PILAR PAPEIS", ordemCompra: "OC-77", nfe: "1234", volumes: 5 });
  });
  it("um volume só gera uma etiqueta sem fração", () => {
    expect(etiquetasDaSeparacao({ ...base, volumes: 1 })).toEqual([expect.objectContaining({ volumes: 1, sequencia: "" })]);
  });
  it("não gera com quantidade de volumes inválida", () => {
    expect(etiquetasDaSeparacao({ ...base, volumes: 0 })).toEqual([]);
    expect([volumesValidos("3"), volumesValidos("2,5"), volumesValidos(""), volumesValidos(501)]).toEqual([3, null, null, null]);
  });
  it("usa a nota autorizada e ignora cancelada ou sem número", () => {
    expect(numeroNfeDoPedido([{ numero: "10", situacao: "cancelada" }, { numero: null, situacao: "rascunho" }, { numero: "12", serie: "1", situacao: "autorizada" }])).toBe("12 / série 1");
    expect(numeroNfeDoPedido([{ numero: null, situacao: "rascunho" }])).toBe("");
  });
});
