import { describe, expect, it } from "vitest";
import { assinaturaCarga, compararFretes, cotacaoVigente, lerFreteTerceiros, novaCotacaoManual, prepararCargaCotacao, substituirCotacoesAutomaticas, type CotacaoFrete } from "./freteTerceiros";

const caixa = { id: "p1", nome: "Parafuso", tipo_agrupamento: "caixa", quantidade_por_agrupamento: 10, peso_unitario: 1, embalagem_peso: 11, embalagem_comprimento: 40, embalagem_largura: 30, embalagem_altura: 20 };
const solto = { id: "p2", nome: "Tubo", formato_geometrico: "cilindrico", diametro: 15, altura: 200, peso_unitario: 8 };
const cot = (id: string, valor: number, extra: Partial<CotacaoFrete> = {}): CotacaoFrete => ({ id, origem: "manual", nome: id, valor, carga: "A", ...extra });

describe("prepararCargaCotacao", () => {
  it("usa a embalagem fechada e conta os volumes como a análise de carga", () => {
    const carga = prepararCargaCotacao([{ produto: caixa, quantidade: 25, preco: 4 }, { produto: solto, quantidade: 2, preco: 50 }]);
    expect(carga.volumes[0]).toEqual({ pesoKg: 11, alturaCm: 20, larguraCm: 30, comprimentoCm: 40, quantidade: 3, valor: 33.33 });
    expect(carga.volumes[1]).toMatchObject({ pesoKg: 8, alturaCm: 200, larguraCm: 15, comprimentoCm: 15, quantidade: 2, valor: 50 });
    expect(carga.totalVolumes).toBe(5);
    expect(carga.pesoKg).toBe(49);
    expect(carga.faltando).toEqual([]);
  });
  it("deixa fora da cotação o produto sem peso ou medidas e diz o que falta", () => {
    const carga = prepararCargaCotacao([{ produto: { id: "x", nome: "Sem medida", peso_unitario: 2, comprimento: 10 }, quantidade: 1, preco: 5 }]);
    expect(carga.volumes).toEqual([]);
    expect(carga.faltando).toEqual([{ nome: "Sem medida", campos: ["largura", "altura"] }]);
  });
});

describe("cotação escolhida", () => {
  const carga = prepararCargaCotacao([{ produto: solto, quantidade: 2, preco: 50 }]);
  it("vale só para a mesma carga e o mesmo destino", () => {
    const assinatura = assinaturaCarga(carga, "06800-000", "18000000");
    const ft = { cotacoes: [cot("a", 100, { carga: assinatura })], escolhidaId: "a" };
    expect(cotacaoVigente(ft, assinatura)?.valor).toBe(100);
    expect(cotacaoVigente(ft, assinaturaCarga(carga, "06800000", "13000000"))).toBeNull();
    expect(cotacaoVigente(ft, assinaturaCarga({ ...carga, pesoKg: 20 }, "06800000", "18000000"))).toBeNull();
  });
  it("descarta dados gravados inválidos", () => {
    const ft = lerFreteTerceiros({ cotacoes: [cot("a", 100), { id: "b", nome: "x", valor: 0, carga: "A" }, null], escolhidaId: "b" });
    expect(ft.cotacoes.map((c) => c.id)).toEqual(["a"]);
    expect(ft.escolhidaId).toBeNull();
    expect(lerFreteTerceiros(null)).toEqual({ cotacoes: [], escolhidaId: null });
  });
  it("nova consulta troca as automáticas e mantém as manuais e a escolhida", () => {
    const ft = { cotacoes: [cot("m", 90), cot("i1", 80, { origem: "integracao" }), cot("i2", 70, { origem: "integracao" })], escolhidaId: "i2" };
    const novo = substituirCotacoesAutomaticas(ft, [cot("i3", 60, { origem: "integracao" })]);
    expect(novo.cotacoes.map((c) => c.id)).toEqual(["m", "i2", "i3"]);
    expect(novo.escolhidaId).toBe("i2");
  });
});

describe("novaCotacaoManual", () => {
  it("exige transportadora e valor", () => {
    expect(novaCotacaoManual({ id: "1", nome: " ", valor: 10, carga: "A" })).toBe("Informe a transportadora.");
    expect(novaCotacaoManual({ id: "1", nome: "Rápido", valor: 0, carga: "A" })).toBe("Informe o valor do frete.");
    expect(novaCotacaoManual({ id: "1", nome: "Rápido", valor: 120.456, prazoDias: 3, carga: "A" })).toMatchObject({ nome: "Rápido", valor: 120.46, prazoDias: 3, origem: "manual" });
  });
});

describe("compararFretes", () => {
  it("no CIF mostra a diferença para o custo da nossa frota", () => {
    const linhas = compararFretes([cot("caro", 500, { prazoDias: 1 }), cot("barato", 300, { prazoDias: 4 })], "A", 400);
    expect(linhas.map((l) => [l.cotacao.id, l.diferenca, l.menorValor, l.menorPrazo])).toEqual([["barato", -100, true, false], ["caro", 100, false, true]]);
  });
  it("nenhum terceiro ganha o destaque quando a nossa frota é a mais barata", () => {
    expect(compararFretes([cot("a", 500)], "A", 400)[0].menorValor).toBe(false);
  });
  it("no FOB compara com a cotação mais barata e põe as desatualizadas no fim, sem diferença", () => {
    const linhas = compararFretes([cot("velha", 100, { carga: "B" }), cot("a", 300), cot("b", 250)], "A");
    expect(linhas.map((l) => [l.cotacao.id, l.atual, l.diferenca])).toEqual([["b", true, 0], ["a", true, 50], ["velha", false, null]]);
  });
});
