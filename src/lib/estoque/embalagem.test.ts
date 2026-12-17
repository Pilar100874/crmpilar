import { describe, expect, it } from "vitest";
import { avaliarItemVolume, faltaEmbalar, litrosDaEmbalagem, pesoDoVolume, pesoParaFechar, proximoNumero, resumoEmbalagem, volumesParaEtiqueta, type Embalagem, type ItemSeparado, type VolumePedido } from "./embalagem";

const item = (produtoId: string, separado: number, extra: Partial<ItemSeparado> = {}): ItemSeparado => ({ produtoId, nome: produtoId, codigo: null, unidade: "un", separado, pesoUnitario: 2, exigeLeitura: false, codigos: [], ...extra });
const volume = (numero: number, itens: VolumePedido["itens"], fechado = false, embalagemId: string | null = null): VolumePedido => ({ id: `v${numero}`, numero, embalagemId, embalagemNome: null, pesoKg: null, fechadoEm: fechado ? "2026-12-17" : null, itens });
const caixa: Embalagem = { id: "m", nome: "Caixa M", comprimento_cm: 40, largura_cm: 30, altura_cm: 20, peso_kg: 0.5, ativo: true };

describe("embalagem do pedido separado", () => {
  it("preserva peso medido ao reabrir e usa estimativa só sem pesagem válida", () => {
    expect(pesoParaFechar(2.8, 2.5)).toBe(2.8);
    expect(pesoParaFechar(null, 2.5)).toBe(2.5);
    expect(pesoParaFechar(0, 2.5)).toBe(0);
  });
  it("soma o que já está nos volumes e mostra o que falta embalar", () => {
    const faltas = faltaEmbalar([item("a", 10), item("b", 3)], [volume(1, [{ produtoId: "a", quantidade: 4, lido: false }]), volume(2, [{ produtoId: "a", quantidade: 2, lido: false }])]);
    expect(faltas).toEqual([{ produtoId: "a", separado: 10, embalado: 6, noPalete: 0, falta: 4 }, { produtoId: "b", separado: 3, embalado: 0, noPalete: 0, falta: 3 }]);
  });
  it("o que foi solto para um palete não espera mais por caixa", () => {
    const volumes = [volume(1, [{ produtoId: "a", quantidade: 4, lido: false }])].map(v => ({ ...v, fechadoEm: "x" }));
    expect(faltaEmbalar([item("a", 10), item("b", 3)], volumes, { a: 6, b: 3 })).toEqual([{ produtoId: "a", separado: 10, embalado: 4, noPalete: 6, falta: 0 }, { produtoId: "b", separado: 3, embalado: 0, noPalete: 3, falta: 0 }]);
    expect(resumoEmbalagem([item("a", 10), item("b", 3)], volumes, { a: 6, b: 3 })).toMatchObject({ tudoEmbalado: true, pronto: true });
    expect(resumoEmbalagem([item("a", 10), item("b", 3)], volumes, { a: 5, b: 3 }).tudoEmbalado).toBe(false);
  });
  it("não deixa embalar mais do que foi separado", () => {
    expect(avaliarItemVolume({ falta: 4, digitada: 5, exigeLeitura: false, lido: false })).toMatch(/Só faltam 4/);
    expect(avaliarItemVolume({ falta: 4, digitada: 4, exigeLeitura: false, lido: false })).toBeNull();
    expect(avaliarItemVolume({ falta: 0, digitada: 1, exigeLeitura: false, lido: false })).toMatch(/já está todo embalado/);
  });
  it("produto que exige leitura só entra no volume depois de lido", () => {
    expect(avaliarItemVolume({ falta: 2, digitada: 1, exigeLeitura: true, lido: false })).toMatch(/Leia o código/);
    expect(avaliarItemVolume({ falta: 2, digitada: 1, exigeLeitura: true, lido: true })).toBeNull();
  });
  it("o peso do volume é a embalagem vazia mais o que está dentro", () => {
    expect(pesoDoVolume(volume(1, [{ produtoId: "a", quantidade: 3, lido: false }], false, "m"), [item("a", 3)], [caixa])).toBe(6.5);
    expect(litrosDaEmbalagem(caixa)).toBe(24);
  });
  it("só fica pronto para etiquetar com tudo embalado e todos os volumes fechados", () => {
    const itens = [item("a", 2), item("b", 1)];
    const aberto = [volume(1, [{ produtoId: "a", quantidade: 2, lido: false }], true), volume(2, [{ produtoId: "b", quantidade: 1, lido: false }])];
    expect(resumoEmbalagem(itens, aberto)).toMatchObject({ tudoEmbalado: true, pronto: false, abertos: 1, fechados: 1 });
    expect(resumoEmbalagem(itens, aberto.map(v => ({ ...v, fechadoEm: "x" }))).pronto).toBe(true);
    expect(resumoEmbalagem(itens, [aberto[0]])).toMatchObject({ tudoEmbalado: false, pronto: false, linhasEmbaladas: 1 });
  });
  it("etiquetas saem só dos volumes fechados, em ordem, e o próximo volume continua a numeração", () => {
    const volumes = [volume(3, [{ produtoId: "a", quantidade: 1, lido: false }], true), volume(1, [{ produtoId: "a", quantidade: 1, lido: false }], true), volume(2, [], false)];
    expect(volumesParaEtiqueta(volumes).map(v => v.numero)).toEqual([1, 3]);
    expect(proximoNumero(volumes)).toBe(4);
  });
});
