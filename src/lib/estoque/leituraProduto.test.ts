import { describe, expect, it } from "vitest";
import { codigosDoProduto, leituraConfere, produtosLidos } from "./leituraProduto";

const bobina = { id: "5c685802-7b73-44e9-9026-a9fdc4c48179", codigo: "BOB-01", sku_secundario: " sk9 ", ean_13: "7891234567895", ean_14_1: null, ean_14_2: "", gtin: "7891234567895" };
describe("leitura do produto antes de separar", () => {
  const produto = { id: bobina.id, codigos: codigosDoProduto(bobina) };
  it("aceita o código, o SKU secundário e o código de barras do produto", () => {
    expect(produto.codigos).toEqual(["bob-01", "sk9", "7891234567895"]);
    expect(leituraConfere("bob-01", produto)).toBe(true);
    expect(leituraConfere(" SK9\n", produto)).toBe(true);
    expect(leituraConfere("7891234567895", produto)).toBe(true);
  });
  it("aceita o QR que traz o produto no endereço", () => {
    expect(leituraConfere(`https://crm.pilar.com.br/produto/${bobina.id.toUpperCase()}`, produto)).toBe(true);
  });
  it("recusa o código de outro produto e leitura vazia", () => {
    expect(leituraConfere("BOB-02", produto)).toBe(false);
    expect(leituraConfere("   ", produto)).toBe(false);
    expect(leituraConfere("", { id: bobina.id, codigos: [] })).toBe(false);
  });
  it("uma leitura libera só o produto lido entre os da parada", () => {
    const outro = { id: "3d2312d5-e9d2-4e9f-a59b-5e9315e44f4d", codigos: ["int-1"] };
    expect(produtosLidos("INT-1", [produto, outro]).map(p => p.id)).toEqual([outro.id]);
    expect(produtosLidos("nada", [produto, outro])).toEqual([]);
  });
});
