import { describe, expect, it } from "vitest";
import { MAX_UNIDADES_SIMULADAS, arranjarNaCaixa, cabeTudo, medidasDoProduto, sugerirEmbalagem, type MedidasProduto } from "./arranjoCaixa";

const m = (c: number, l: number, a: number, extra: Partial<MedidasProduto> = {}): MedidasProduto => ({ comprimento: c, largura: l, altura: a, pesoKg: 1, podeTombar: false, aceitaEmCima: true, pesoMaxEmCima: null, ...extra });
const caixa = (c: number, l: number, a: number) => ({ comprimento_cm: c, largura_cm: l, altura_cm: a });
const semSobreposicao = (u: { x: number; y: number; z: number; cx: number; cy: number; cz: number }[]) => u.every((a, i) => u.every((b, j) => i >= j ||
  a.x + a.cx <= b.x + 1e-6 || b.x + b.cx <= a.x + 1e-6 || a.y + a.cy <= b.y + 1e-6 || b.y + b.cy <= a.y + 1e-6 || a.z + a.cz <= b.z + 1e-6 || b.z + b.cz <= a.z + 1e-6));

describe("arranjo dos produtos na embalagem", () => {
  it("arruma todas as unidades dentro da caixa, sem sobrepor e sem unidade no ar", () => {
    const r = arranjarNaCaixa(caixa(40, 30, 20), [{ produtoId: "a", quantidade: 8, medidas: m(20, 15, 10) }]);
    expect(r.colocadas).toHaveLength(8); expect(cabeTudo(r)).toBe(true); expect(r.ocupacao).toBeCloseTo(1);
    expect(semSobreposicao(r.colocadas)).toBe(true);
    expect(r.colocadas.every(u => u.x + u.cx <= 40 && u.y + u.cy <= 30 && u.z + u.cz <= 20)).toBe(true);
    expect(r.colocadas.filter(u => u.z === 0)).toHaveLength(4);
  });
  it("gira a unidade no chão quando só cabe virada, e só deita quando o cadastro permite", () => {
    expect(arranjarNaCaixa(caixa(10, 30, 10), [{ produtoId: "a", quantidade: 1, medidas: m(30, 10, 10) }]).colocadas[0]).toMatchObject({ cx: 10, cy: 30 });
    const alto = { produtoId: "a", quantidade: 1, medidas: m(10, 10, 30) };
    expect(arranjarNaCaixa(caixa(30, 10, 10), [alto]).fora).toEqual({ a: 1 });
    expect(cabeTudo(arranjarNaCaixa(caixa(30, 10, 10), [{ ...alto, medidas: m(10, 10, 30, { podeTombar: true }) }]))).toBe(true);
  });
  it("informa quantas unidades ficam fora quando a embalagem é pequena", () => {
    const r = arranjarNaCaixa(caixa(20, 20, 10), [{ produtoId: "a", quantidade: 6, medidas: m(10, 10, 10) }]);
    expect(r.colocadas).toHaveLength(4); expect(r.fora).toEqual({ a: 2 });
  });
  it("não põe nada sobre o que não aceita peso em cima nem passa do peso máximo", () => {
    const r = arranjarNaCaixa(caixa(10, 10, 30), [{ produtoId: "frag", quantidade: 1, medidas: m(10, 10, 10, { aceitaEmCima: false }) }, { produtoId: "b", quantidade: 2, medidas: m(10, 10, 10) }]);
    expect(cabeTudo(r)).toBe(true);
    expect(r.colocadas.find(u => u.produtoId === "frag")!.z).toBe(20);
    const leve = arranjarNaCaixa(caixa(10, 10, 20), [{ produtoId: "a", quantidade: 2, medidas: m(10, 10, 10, { pesoKg: 5, pesoMaxEmCima: 2 }) }]);
    expect(leve.fora).toEqual({ a: 1 });
  });
  it("soma o peso de toda a pilha sobre a unidade de baixo", () => {
    const r = arranjarNaCaixa(caixa(10, 10, 30), [{ produtoId: "base", quantidade: 1, medidas: m(10, 10, 10, { pesoKg: 9, pesoMaxEmCima: 2 }) }, { produtoId: "b", quantidade: 1, medidas: m(10, 10, 9, { pesoKg: 1.5 }) }, { produtoId: "c", quantidade: 1, medidas: m(10, 10, 8, { pesoKg: 1.4 }) }]);
    expect(r.colocadas).toHaveLength(2); expect(r.fora).toEqual({ c: 1 });
  });
  it("acima do limite de unidades simuladas não diz que não cabe", () => {
    const r = arranjarNaCaixa(caixa(60, 40, 40), [{ produtoId: "p", quantidade: MAX_UNIDADES_SIMULADAS + 30, medidas: m(2, 2, 2) }]);
    expect(r.fora).toEqual({}); expect(r.naoSimuladas).toEqual({ p: 30 }); expect(r.limite).toBe(true); expect(cabeTudo(r)).toBe(false);
  });
  it("deixa fora da simulação o produto sem medidas ou vendido por peso", () => {
    const r = arranjarNaCaixa(caixa(40, 30, 20), [{ produtoId: "sem", quantidade: 2, medidas: null }, { produtoId: "kg", quantidade: 1.5, medidas: m(5, 5, 5) }]);
    expect(r.semMedida).toEqual(["sem", "kg"]); expect(r.colocadas).toHaveLength(0); expect(cabeTudo(r)).toBe(false);
  });
  it("sugere a menor embalagem em que cabe tudo e, sem nenhuma, a que deixa menos de fora", () => {
    const P = { id: "p", ...caixa(20, 20, 10) }, M = { id: "m", ...caixa(40, 30, 20) }, G = { id: "g", ...caixa(60, 40, 35) };
    const itens = [{ produtoId: "a", quantidade: 6, medidas: m(10, 10, 10) }];
    expect(sugerirEmbalagem([G, P, M], itens)).toMatchObject({ embalagem: { id: "m" }, cabeTudo: true });
    expect(sugerirEmbalagem([P], itens)).toMatchObject({ embalagem: { id: "p" }, cabeTudo: false });
    expect(sugerirEmbalagem([P, M], [{ produtoId: "x", quantidade: 1, medidas: null }])).toBeNull();
  });
  it("lê as medidas do cadastro; o cilindro usa o diâmetro e produto sem medida não entra", () => {
    expect(medidasDoProduto({ formato_geometrico: "cilindrico", diametro: 40, altura: 90, peso_unitario: 20, permite_empilhamento_acima: true })).toMatchObject({ comprimento: 40, largura: 40, altura: 90, pesoKg: 20, aceitaEmCima: true, pesoMaxEmCima: null });
    expect(medidasDoProduto({ formato_geometrico: "retangular", comprimento: 10, largura: 0, altura: 5 })).toBeNull();
  });
});
