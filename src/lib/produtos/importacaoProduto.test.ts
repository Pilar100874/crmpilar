import { describe, expect, it } from "vitest";
import { analisarExistenciaImportacao, encontrarProdutoParaEstoque, falhasCubagemImportacao } from "./importacaoProduto";

describe("importacaoProduto", () => {
  it("ignora produto que já existe pelo SKU principal", () => {
    const existentes = [{ id: "1", codigo: "SKU-100", sku_secundario: null, nome: "Bobina A" }];
    const lote = [
      { codigo: "SKU-100", sku_secundario: "IMP-1", nome: "Bobina Nova" },
      { codigo: "SKU-200", sku_secundario: "IMP-2", nome: "Bobina B" },
    ];

    const res = analisarExistenciaImportacao(lote, existentes);
    expect(res.paraImportar).toHaveLength(1);
    expect(res.paraImportar[0]?.codigo).toBe("SKU-200");
    expect(res.ignorados).toHaveLength(1);
    expect(res.ignorados[0]?.motivo).toBe("codigo_existente");
  });

  it("ignora produto que já existe pelo SKU secundário", () => {
    const existentes = [{ id: "1", codigo: "SKU-100", sku_secundario: "EXT-55", nome: "Bobina A" }];
    const lote = [
      { codigo: "SKU-999", sku_secundario: "EXT-55", nome: "Outro Nome" },
      { codigo: "SKU-200", sku_secundario: "", nome: "Produto Sem Secundário" },
    ];

    const res = analisarExistenciaImportacao(lote, existentes);
    expect(res.paraImportar).toHaveLength(1);
    expect(res.paraImportar[0]?.codigo).toBe("SKU-200");
    expect(res.ignorados).toHaveLength(1);
    expect(res.ignorados[0]?.motivo).toBe("sku_secundario_existente");
  });

  it("permite vários produtos sem SKU secundário informado", () => {
    const existentes = [{ id: "1", codigo: "SKU-100", sku_secundario: null, nome: "Bobina A" }];
    const lote = [
      { codigo: "SKU-200", sku_secundario: "", nome: "Bobina B" },
      { codigo: "SKU-300", sku_secundario: "   ", nome: "Bobina C" },
    ];

    const res = analisarExistenciaImportacao(lote, existentes);
    expect(res.paraImportar).toHaveLength(2);
    expect(res.ignorados).toHaveLength(0);
  });

  it("ignora SKU secundário repetido dentro do mesmo lote de importação", () => {
    const lote = [
      { codigo: "SKU-1", sku_secundario: "FORN-10", nome: "Item 1" },
      { codigo: "SKU-2", sku_secundario: "FORN-10", nome: "Item 2" },
    ];

    const res = analisarExistenciaImportacao(lote, []);
    expect(res.paraImportar).toHaveLength(1);
    expect(res.paraImportar[0]?.codigo).toBe("SKU-1");
    expect(res.ignorados).toHaveLength(1);
    expect(res.ignorados[0]?.motivo).toBe("sku_secundario_duplicado_lote");
  });

  it("localiza produto para atualização de estoque pelo SKU secundário", () => {
    const existentes = [
      { id: "p1", codigo: "INT-01", sku_secundario: "FORN-99", nome: "Item 1" },
    ];
    expect(encontrarProdutoParaEstoque({ sku_secundario: "FORN-99" }, existentes)?.id).toBe("p1");
    expect(encontrarProdutoParaEstoque({ codigo: "FORN-99" }, existentes)?.id).toBe("p1");
    expect(encontrarProdutoParaEstoque({ codigo: "INT-01" }, existentes)?.id).toBe("p1");
  });

  it("reconhece como existente um produto depois dos primeiros 1.000", () => {
    const existentes = Array.from({ length: 1001 }, (_, indice) => ({
      id: `p-${indice + 1}`,
      codigo: `SKU-${indice + 1}`,
      sku_secundario: null,
      nome: `Produto ${indice + 1}`,
    }));
    const res = analisarExistenciaImportacao([
      { codigo: "SKU-1001", sku_secundario: null, nome: "Produto 1001" },
    ], existentes);

    expect(res.paraImportar).toHaveLength(0);
    expect(res.ignorados).toHaveLength(1);
    expect(res.ignorados[0]?.motivo).toBe("codigo_existente");
  });
});
describe("cubagem e peso obrigatórios na importação", () => {
  it("aceita produto com peso e as três medidas, inclusive com vírgula", () => {
    expect(falhasCubagemImportacao({ peso_unitario: "1,5", altura: 10, largura: "20", comprimento: 30 })).toEqual([]);
  });
  it("aponta cada campo ausente ou zerado", () => {
    expect(falhasCubagemImportacao({ peso_unitario: 0, altura: 10, largura: "" }).map(f => f.field)).toEqual(["peso_unitario", "largura", "comprimento"]);
  });
});
