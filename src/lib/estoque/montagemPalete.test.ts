import { describe, expect, it } from "vitest";
import { arranjarNaCaixa } from "./arranjoCaixa";
import type { ItemSeparado, VolumePedido } from "./embalagem";
import { etiquetasDosVolumes } from "./etiquetaSeparacao";
import { diferencaDePeso, interpretarLeituraPalete, alturaDaCarga, avaliarSoltoPalete, caixasLivres, camadasDoPalete, idCaixa, itensDoPalete, pesoDoPalete, soltoDisponivel, type PaletePedido } from "./montagemPalete";

const item = (produtoId: string, separado: number, extra: Partial<ItemSeparado> = {}): ItemSeparado => ({ produtoId, nome: produtoId, codigo: null, unidade: "un", separado, pesoUnitario: 2, exigeLeitura: false, codigos: [], ...extra });
const volume = (id: string, numero: number, fechado: boolean, itens: [string, number][], pesoKg: number | null = 10): VolumePedido => ({ id, numero, embalagemId: "cx", embalagemNome: "Caixa M", pesoKg, fechadoEm: fechado ? "2026-12-17T10:00:00Z" : null, itens: itens.map(([produtoId, quantidade]) => ({ produtoId, quantidade, lido: false })) });
const palete = (id: string, itens: PaletePedido["itens"]): PaletePedido => ({ id, numero: 1, baseId: "pbr", baseNome: "PBR", pesoKg: null, fechadoEm: null, itens });
const base = { id: "pbr", nome: "PBR", comprimento_cm: 120, largura_cm: 100, altura_cm: 150, peso_kg: 25, ativo: true };
const caixaM = () => ({ comprimento_cm: 40, largura_cm: 30, altura_cm: 20 });

describe("montagem no palete", () => {
  it("só oferece caixas fechadas que ainda não estão em palete", () => {
    const volumes = [volume("v1", 1, true, [["a", 2]]), volume("v2", 2, false, [["a", 1]]), volume("v3", 3, true, [["b", 1]])];
    expect(caixasLivres(volumes, [palete("p1", [{ volumeId: "v1", produtoId: null, quantidade: 1 }])]).map(v => v.id)).toEqual(["v3"]);
  });
  it("o produto solto disponível desconta o que está em caixas e solto em paletes", () => {
    const r = soltoDisponivel([item("a", 10), item("b", 3)], [volume("v1", 1, true, [["a", 4]])], [palete("p1", [{ volumeId: null, produtoId: "a", quantidade: 5 }, { volumeId: "v1", produtoId: null, quantidade: 1 }])]);
    expect(r).toEqual([{ produtoId: "a", disponivel: 1 }, { produtoId: "b", disponivel: 3 }]);
    expect(avaliarSoltoPalete(1, 2)).toContain("Só há 1"); expect(avaliarSoltoPalete(1, 1)).toBeNull(); expect(avaliarSoltoPalete(0, 1)).toContain("já está todo");
  });
  it("empilha caixas e produtos soltos e orienta por camadas, de baixo para cima", () => {
    const volumes = [volume("v1", 1, true, [["a", 1]]), volume("v2", 2, true, [["a", 1]])];
    const p = palete("p1", [{ volumeId: "v1", produtoId: null, quantidade: 1 }, { volumeId: "v2", produtoId: null, quantidade: 1 }, { volumeId: null, produtoId: "b", quantidade: 13 }]);
    const lista = itensDoPalete(p, volumes, caixaM, [item("b", 13, { medidas: { comprimento: 60, largura: 50, altura: 30, pesoKg: 5, podeTombar: false, aceitaEmCima: true, pesoMaxEmCima: null } })]);
    expect(lista[0]).toMatchObject({ produtoId: idCaixa("v1"), quantidade: 1, medidas: { comprimento: 40, largura: 30, altura: 20, pesoKg: 10 } });
    const arranjo = arranjarNaCaixa({ comprimento_cm: 120, largura_cm: 100, altura_cm: 150 }, lista);
    expect(arranjo.fora).toEqual({}); expect(arranjo.colocadas).toHaveLength(15);
    const camadas = camadasDoPalete(arranjo.colocadas);
    expect(camadas[0]).toMatchObject({ numero: 1, base: 0, itens: [{ id: "b", quantidade: 4 }] });
    expect(camadas.map(c => c.base)).toEqual([...camadas.map(c => c.base)].sort((a, b) => a - b));
    expect(camadas.flatMap(c => c.itens).reduce((s, i) => s + i.quantidade, 0)).toBe(15);
    expect(alturaDaCarga(arranjo.colocadas)).toBeLessThanOrEqual(150);
  });
  it("avisa o que passa da altura máxima do palete e deixa de fora a caixa sem medidas", () => {
    const lista = itensDoPalete(palete("p1", [{ volumeId: null, produtoId: "b", quantidade: 3 }, { volumeId: "v1", produtoId: null, quantidade: 1 }]), [volume("v1", 1, true, [["a", 1]])], () => null,
      [item("b", 3, { medidas: { comprimento: 120, largura: 100, altura: 60, pesoKg: 5, podeTombar: false, aceitaEmCima: true, pesoMaxEmCima: null } })]);
    const arranjo = arranjarNaCaixa({ comprimento_cm: 120, largura_cm: 100, altura_cm: 150 }, lista);
    expect(arranjo.fora).toEqual({ b: 1 }); expect(arranjo.semMedida).toEqual([idCaixa("v1")]);
  });
  it("o peso soma o palete vazio, o peso fechado das caixas e os produtos soltos", () => {
    const p = palete("p1", [{ volumeId: "v1", produtoId: null, quantidade: 1 }, { volumeId: null, produtoId: "b", quantidade: 3 }]);
    expect(pesoDoPalete(p, [volume("v1", 1, true, [["a", 1]], 7.5)], [item("b", 3)], [base])).toBe(38.5);
  });
  it("a leitura identifica a caixa pela etiqueta ou por V e o número, e recusa caixa aberta, repetida ou de outro pedido", () => {
    const PED = "11111111-aaaa-4bbb-8ccc-000000000001", link = `https://crm.pilar.com.br/separacao?tela=embalar&pedido=${PED}`;
    const volumes = [volume("v1", 1, true, [["a", 1]]), volume("v2", 2, false, [["a", 1]]), volume("v3", 3, true, [["a", 1]])];
    const paletes = [palete("p1", [{ volumeId: "v3", produtoId: null, quantidade: 1 }])];
    const ler = (t: string) => interpretarLeituraPalete(t, PED, [item("a", 5)], volumes, paletes);
    // The QR printed on the label is what the station reads.
    const qrDoVolume = (l: string, n: number) => etiquetasDosVolumes({ pedido: "#1", cliente: "c" }, [{ numero: n }], l)[0].qr!;
    expect(ler(qrDoVolume(link, 1))).toMatchObject({ tipo: "caixa", volume: { id: "v1" } });
    expect(ler("volume 01")).toMatchObject({ tipo: "caixa", volume: { id: "v1" } });
    expect(ler("v1")).toMatchObject({ tipo: "caixa", volume: { id: "v1" } });
    expect(ler(qrDoVolume(link, 2))).toMatchObject({ erro: expect.stringContaining("ainda está aberto") });
    expect(ler("V3")).toMatchObject({ erro: expect.stringContaining("já está no palete 1") });
    expect(ler(link)).toMatchObject({ erro: expect.stringContaining("não traz o número do volume") });
    expect(ler(qrDoVolume(link.replace(PED, "22222222-aaaa-4bbb-8ccc-000000000002"), 1))).toMatchObject({ erro: expect.stringContaining("outro pedido") });
  });
  it("a leitura do código do produto libera o saco solto só enquanto houver fora de caixa e palete", () => {
    const itens = [item("a", 5, { codigos: ["7891234567895"] })];
    expect(interpretarLeituraPalete("7891234567895", "x", itens, [], [])).toEqual({ tipo: "produto", produtoId: "a", disponivel: 5 });
    expect(interpretarLeituraPalete("7891234567895", "x", itens, [volume("v1", 1, true, [["a", 2]])], [palete("p1", [{ volumeId: null, produtoId: "a", quantidade: 3 }])])).toMatchObject({ erro: expect.stringContaining("já está todo") });
    expect(interpretarLeituraPalete("0000", "x", itens, [], [])).toMatchObject({ erro: expect.stringContaining("Item errado") });
  });
  it("compara o peso da balança com o estimado", () => {
    expect(diferencaDePeso(210, 200)).toBeCloseTo(0.05); expect(diferencaDePeso(150, 200)).toBeCloseTo(-0.25); expect(diferencaDePeso(150, 0)).toBeNull();
  });
});
