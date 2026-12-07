import { describe, expect, it } from "vitest";
import { produtosDoPedido, resumoProdutoLocalizacoes, resumoSeparacao, type LinhaProdutoLocalizacao } from "./localizarProduto";

const linha = (id: string, setor: string, rua: number, quantidade: number | null): LinhaProdutoLocalizacao => ({
  localizacao_id: id, quantidade, setor_id: setor, setor, endereco: { rua, modulo: 1, nivel: 1, posicao: 1, temporaria: false },
});

describe("localizar produto nos endereços", () => {
  it("soma a quantidade de todas as localizações do produto", () => {
    const resumo = resumoProdutoLocalizacoes([linha("a", "SL", 1, 10), linha("b", "SL", 2, 4.5), linha("c", "Pátio", 1, 20)]);
    expect(resumo.total).toBe(34.5);
    expect(resumo.semQuantidade).toBe(0);
  });
  it("lista o endereço sem quantidade, mas não o soma no total", () => {
    const resumo = resumoProdutoLocalizacoes([linha("a", "SL", 1, 10), linha("b", "SL", 2, null)]);
    expect(resumo.linhas).toHaveLength(2);
    expect(resumo.total).toBe(10);
    expect(resumo.semQuantidade).toBe(1);
  });
  it("ordena por setor e endereço em ordem numérica", () => {
    const resumo = resumoProdutoLocalizacoes([linha("a", "SL", 10, 1), linha("b", "SL", 2, 1), linha("c", "Pátio", 3, 1)]);
    expect(resumo.linhas.map(l => l.localizacao_id)).toEqual(["c", "b", "a"]);
  });
  it("mostra onde separar cada produto do pedido e quanto falta", () => {
    const p = (id: string) => ({ id, nome: id, codigo: id, unidade: "un" });
    const produtos = produtosDoPedido([{ produto: p("p1"), quantidade: 8 }, { produto: p("p1"), quantidade: 4 }, { produto: p("p2"), quantidade: 3 }]);
    expect(produtos.map(x => x.necessario)).toEqual([12, 3]);
    const separacao = resumoSeparacao(produtos, [{ ...linha("a", "SL", 1, 10), produto_id: "p1" }, { ...linha("b", "SL", 2, 5), produto_id: "p2" }]);
    expect(separacao.map(s => [s.total, s.falta])).toEqual([[10, 2], [5, 0]]);
  });
});
