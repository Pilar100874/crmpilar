import { describe, expect, it } from "vitest";
import {
  encontrarUnidadeSaldo,
  parseNumeroSaldo,
  prepararLinhasSaldosIniciais,
  type ProdutoSaldoRef,
  type UnidadeSaldoRef,
} from "./importacaoSaldos";

const unidades: UnidadeSaldoRef[] = [
  { id: "u-sp", nome: "Matriz São Paulo", cnpj: "12.345.678/0001-90" },
  { id: "u-rj", nome: "Filial Rio", cnpj: "98.765.432/0001-10" },
];

const produtos: ProdutoSaldoRef[] = [
  { id: "p-1", nome: "Bobina Kraft", codigo: "SKU-001", sku_secundario: "IMP-10", unidade: "KG" },
  { id: "p-2", nome: "Caixa Média", codigo: "SKU-002", sku_secundario: null, unidade: "UN" },
];

describe("importacaoSaldos", () => {
  it("interpreta números em formato brasileiro e decimal", () => {
    expect(parseNumeroSaldo("1.250,75")).toBe(1250.75);
    expect(parseNumeroSaldo("12,5")).toBe(12.5);
    expect(parseNumeroSaldo("0")).toBe(0);
    expect(parseNumeroSaldo(-5)).toBe(-5);
    expect(parseNumeroSaldo("abc")).toBeNull();
  });

  it("localiza filial por nome sem acento ou CNPJ", () => {
    expect(encontrarUnidadeSaldo("matriz sao paulo", unidades)?.id).toBe("u-sp");
    expect(encontrarUnidadeSaldo("98765432000110", unidades)?.id).toBe("u-rj");
    expect(encontrarUnidadeSaldo("Filial Inexistente", unidades)).toBeUndefined();
  });

  it("prepara saldos por filial fixa, usa SKU secundário e ignora duplicados no lote", () => {
    const saldosAtuais = new Map<string, number>([["p-1:u-sp", 5]]);
    const res = prepararLinhasSaldosIniciais({
      rawData: [
        { sku_imp: "IMP-10", qtd: "12,5", custo: "4,20" },
        { sku_imp: "IMP-10", qtd: "20", custo: "4,20" },
        { sku_imp: "INEXISTENTE", qtd: "3" },
      ],
      filters: [],
      fieldMapping: {
        sku_secundario: { type: "field", value: "sku_imp" },
        saldo: { type: "field", value: "qtd" },
        custo_unitario: { type: "field", value: "custo" },
      },
      unidadeModo: "fixa",
      unidadeFixaId: "u-sp",
      produtos,
      unidades,
      saldosAtuais,
    });

    expect(res.validas).toHaveLength(1);
    expect(res.validas[0].produto?.id).toBe("p-1");
    expect(res.validas[0].unidade?.id).toBe("u-sp");
    expect(res.validas[0].saldoAtual).toBe(5);
    expect(res.validas[0].saldoNovo).toBe(12.5);
    expect(res.validas[0].diferenca).toBe(7.5);
    expect(res.validas[0].custoUnitario).toBe(4.2);
    expect(res.duplicadas).toHaveLength(1);
    expect(res.erros).toHaveLength(1);
  });

  it("aceita múltiplas filiais por coluna e bloqueia saldo negativo", () => {
    const res = prepararLinhasSaldosIniciais({
      rawData: [
        { cod: "SKU-002", fil: "Filial Rio", saldo: "15" },
        { cod: "SKU-002", fil: "Matriz São Paulo", saldo: "-2" },
      ],
      filters: [],
      fieldMapping: {
        codigo: { type: "field", value: "cod" },
        filial: { type: "field", value: "fil" },
        saldo: { type: "field", value: "saldo" },
      },
      unidadeModo: "coluna",
      unidadeFixaId: "",
      produtos,
      unidades,
      saldosAtuais: new Map(),
    });

    expect(res.validas).toHaveLength(1);
    expect(res.validas[0].unidade?.id).toBe("u-rj");
    expect(res.erros).toHaveLength(1);
    expect(res.erros[0].mensagem).toContain("Saldo inicial inválido");
  });

  it("calcula a diferença de um produto depois dos primeiros 1.000 sem zerar o saldo atual", () => {
    const catalogo: ProdutoSaldoRef[] = Array.from({ length: 1001 }, (_, indice) => ({
      id: `p-${indice + 1}`,
      nome: `Produto ${indice + 1}`,
      codigo: `SKU-${indice + 1}`,
      sku_secundario: null,
    }));
    const res = prepararLinhasSaldosIniciais({
      rawData: [{ cod: "SKU-1001", saldo: "50" }],
      filters: [],
      fieldMapping: {
        codigo: { type: "field", value: "cod" },
        saldo: { type: "field", value: "saldo" },
      },
      unidadeModo: "fixa",
      unidadeFixaId: "u-sp",
      produtos: catalogo,
      unidades,
      saldosAtuais: new Map([["p-1001:u-sp", 30]]),
    });

    expect(res.erros).toHaveLength(0);
    expect(res.validas[0]?.saldoAtual).toBe(30);
    expect(res.validas[0]?.saldoNovo).toBe(50);
    expect(res.validas[0]?.diferenca).toBe(20);
  });
});