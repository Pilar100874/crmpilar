import { describe, expect, it } from "vitest";
import { enderecosNaArea, juntarContagem } from "./contagemArea";
import { resumoLeitura } from "./leituraEndereco";
import type { LocalizacaoEstoque } from "./localizacoes";
import type { VinculoWMS } from "./referenciasProdutos";

const pontos = [
  { id: "a", x: 100, y: 100, visivel: true },
  { id: "b", x: 200, y: 150, visivel: true },
  { id: "c", x: 400, y: 300, visivel: true },
  { id: "atras", x: 150, y: 120, visivel: false },
];

describe("contagem de estoque por área", () => {
  it("relaciona só os endereços dentro do retângulo, em qualquer direção de arraste", () => {
    expect(enderecosNaArea(pontos, { x1: 50, y1: 50, x2: 250, y2: 200 })).toEqual(["a", "b"]);
    expect(enderecosNaArea(pontos, { x1: 250, y1: 200, x2: 50, y2: 50 })).toEqual(["a", "b"]);
  });
  it("ignora o que está atrás da câmera e um arraste curto demais", () => {
    expect(enderecosNaArea(pontos, { x1: 0, y1: 0, x2: 500, y2: 500 })).not.toContain("atras");
    expect(enderecosNaArea(pontos, { x1: 99, y1: 99, x2: 102, y2: 102 })).toEqual([]);
  });
  it("soma uma nova área sem repetir endereços, ou substitui a contagem", () => {
    expect(juntarContagem(["a", "b"], ["b", "c"], true)).toEqual(["a", "b", "c"]);
    expect(juntarContagem(["a", "b"], ["c"], false)).toEqual(["c"]);
  });
  it("conta por produto o que está nos endereços da área", () => {
    const local = (id: string, posicao: number): LocalizacaoEstoque => ({ id, setor_id: "s", rua: 1, modulo: 1, nivel: 1, posicao });
    const vinculo = (id: string, localizacao_id: string, produto_id: string, quantidade: number): VinculoWMS => ({ id, localizacao_id, produto_id, quantidade, produtos: { nome: produto_id, codigo: produto_id, unidade: "UN" } as VinculoWMS["produtos"] });
    const vinculos = [vinculo("1", "a", "bobina", 4), vinculo("2", "b", "bobina", 6), vinculo("3", "b", "caixa", 10), vinculo("4", "c", "caixa", 99)];
    const dentro = enderecosNaArea(pontos, { x1: 50, y1: 50, x2: 250, y2: 200 });
    const resumo = resumoLeitura([local("a", 1), local("b", 2), local("c", 3)].filter(l => dentro.includes(l.id)), vinculos);
    expect(resumo.produtos.map(p => [p.nome, p.total, p.enderecos])).toEqual([["bobina", 10, 2], ["caixa", 10, 1]]);
  });
});
