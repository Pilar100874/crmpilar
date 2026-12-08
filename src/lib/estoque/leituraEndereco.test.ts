import { describe, expect, it } from "vitest";
import { ampliarAlvo, codificarLeitura, decodificarLeitura, enderecosDoAlvo, escoposDisponiveis, etiquetasDoSetor, resumoLeitura, urlLeitura } from "./leituraEndereco";
import type { LocalizacaoEstoque } from "./localizacoes";
import type { VinculoWMS } from "./referenciasProdutos";

const S = "11111111-2222-3333-4444-555555555555";
const local = (id: string, rua: number, modulo: number, nivel: number, posicao: number, temporaria = false): LocalizacaoEstoque => ({ id, setor_id: S, rua, modulo, nivel, posicao, temporaria });
const locais = [local("a", 1, 1, 1, 1), local("b", 1, 1, 2, 1), local("c", 1, 2, 1, 1), local("d", 2, 1, 1, 1), local("t", 1, 1, 1, 1003, true)];
const vinculo = (id: string, localizacao_id: string, produto_id: string, quantidade: number | null): VinculoWMS => ({ id, localizacao_id, produto_id, quantidade, produtos: { nome: produto_id, codigo: produto_id } });

describe("leitura de etiquetas de endereço", () => {
  it("a etiqueta lida volta ao mesmo endereço, pelo link ou só pelo código", () => {
    const alvo = { setorId: S, rua: 3, modulo: 6, nivel: 2, posicao: 1 };
    expect(decodificarLeitura(urlLeitura("https://app.exemplo.com/", alvo))).toEqual(alvo);
    expect(decodificarLeitura(codificarLeitura({ setorId: S, chao: 1003 }))).toEqual({ setorId: S, chao: 1003 });
    expect(decodificarLeitura("texto qualquer")).toBeNull();
  });
  it("lê por posição, coluna, rua e setor", () => {
    const posicao = { setorId: S, rua: 1, modulo: 1, nivel: 1, posicao: 1 };
    expect(enderecosDoAlvo(posicao, locais).map(l => l.id)).toEqual(["a"]);
    expect(enderecosDoAlvo(ampliarAlvo(posicao, "coluna"), locais).map(l => l.id)).toEqual(["a", "b"]);
    expect(enderecosDoAlvo(ampliarAlvo(posicao, "rua"), locais).map(l => l.id)).toEqual(["a", "b", "c"]);
    expect(enderecosDoAlvo(ampliarAlvo(posicao, "setor"), locais).map(l => l.id)).toEqual(["a", "b", "c", "d", "t"]);
    expect(enderecosDoAlvo({ setorId: S, chao: 1003 }, locais).map(l => l.id)).toEqual(["t"]);
  });
  it("uma etiqueta de coluna não permite estreitar para uma posição", () => {
    const coluna = { setorId: S, rua: 1, modulo: 1 };
    expect(escoposDisponiveis(coluna)).toEqual(["coluna", "rua", "setor"]);
    expect(ampliarAlvo(coluna, "posicao")).toEqual(coluna);
  });
  it("soma por produto no escopo lido e separa o que está sem quantidade", () => {
    const resumo = resumoLeitura(enderecosDoAlvo({ setorId: S, rua: 1 }, locais), [vinculo("1", "a", "p1", 10), vinculo("2", "b", "p1", 5), vinculo("3", "c", "p2", null), vinculo("4", "d", "p1", 99)]);
    expect(resumo.produtos).toEqual([
      expect.objectContaining({ produto_id: "p1", total: 15, semQuantidade: 0, enderecos: 2 }),
      expect.objectContaining({ produto_id: "p2", total: 0, semQuantidade: 1, enderecos: 1 }),
    ]);
    expect(resumo.enderecos.map(e => e.id)).toEqual(["a", "b", "c"]);
    expect(resumo.vazios).toBe(0);
  });
  it("gera uma etiqueta por posição, por coluna ou por rua", () => {
    expect(etiquetasDoSetor(S, "SL", locais, "posicao")).toHaveLength(5);
    expect(etiquetasDoSetor(S, "SL", locais, "coluna").map(e => e.titulo)).toEqual(["R01-L01-M01", "R01-L01-M02", "R01-L02-M01"]);
    expect(etiquetasDoSetor(S, "SL", locais, "rua").map(e => e.titulo)).toEqual(["Linha 01", "Linha 02"]);
    expect(etiquetasDoSetor(S, "SL", locais, "posicao", { rua: 1, modulo: 1 }).map(e => e.titulo)).toEqual(["R01-L01-M01-N01-P01", "R01-L01-M01-N02-P01"]);
  });
});
