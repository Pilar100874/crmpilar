import { describe, expect, it } from "vitest";
import { prepararMovimentacao, type DadosMovimentacao } from "./movimentacaoLocalizacoes";
import type { VinculoWMS } from "./referenciasProdutos";

const vinculos: VinculoWMS[] = [
  { id: "v1", localizacao_id: "a", produto_id: "p1", quantidade: 10, produtos: { nome: "Produto A", codigo: "A" } },
  { id: "v2", localizacao_id: "a", produto_id: "p2", quantidade: 4, produtos: { nome: "Produto B", codigo: "B" } },
];
const dados: DadosMovimentacao = { origem: "a", destino: "b", escopo: "produto", itens: [{ produtoId: "p1", quantidade: "3" }] };

describe("movimentação entre localizações", () => {
  it("move todo o conteúdo sem quantidade avulsa", () => {
    expect(prepararMovimentacao({ ...dados, escopo: "tudo" }, vinculos)).toEqual({
      parametros: { p_origem: "a", p_destino: "b", p_produto: null, p_quantidade: null },
    });
  });
  it("move somente o produto e a quantidade escolhidos", () => {
    expect(prepararMovimentacao(dados, vinculos)).toEqual({
      parametros: { p_origem: "a", p_destino: "b", p_itens: [{ produto: "p1", quantidade: 3 }] },
    });
  });
  it("move vários produtos, cada um com a quantidade digitada", () => {
    expect(prepararMovimentacao({ ...dados, itens: [{ produtoId: "p1", quantidade: "3" }, { produtoId: "p2", quantidade: "4" }] }, vinculos)).toEqual({
      parametros: { p_origem: "a", p_destino: "b", p_itens: [{ produto: "p1", quantidade: 3 }, { produto: "p2", quantidade: 4 }] },
    });
  });
  it("bloqueia tudo quando um dos produtos escolhidos passa do disponível", () => {
    expect(prepararMovimentacao({ ...dados, itens: [{ produtoId: "p1", quantidade: "3" }, { produtoId: "p2", quantidade: "5" }] }, vinculos).erro).toContain("Produto B");
  });
  it.each(["", "0", "-1", "11"])("bloqueia quantidade inválida ou acima do disponível: %s", quantidade => {
    expect(prepararMovimentacao({ ...dados, itens: [{ produtoId: "p1", quantidade }] }, vinculos).erro).toBeTruthy();
  });
  it("bloqueia origem e destino iguais", () => {
    expect(prepararMovimentacao({ ...dados, destino: "a" }, vinculos).erro).toBe("Escolha um destino diferente da origem.");
  });
  it("exige produto quando a movimentação não é total", () => {
    expect(prepararMovimentacao({ ...dados, itens: [] }, vinculos).erro).toBe("Selecione ao menos um produto para mover.");
  });
  it("move tudo mesmo quando o produto antigo não tem quantidade registrada", () => {
    const antigos = [{ ...vinculos[0], quantidade: null }];
    expect(prepararMovimentacao({ ...dados, escopo: "tudo" }, antigos)).toEqual({
      parametros: { p_origem: "a", p_destino: "b", p_produto: null, p_quantidade: null },
    });
  });
  it("move inteiro o produto sem quantidade registrada", () => {
    const antigos = [{ ...vinculos[0], quantidade: null }];
    expect(prepararMovimentacao({ ...dados, itens: [{ produtoId: "p1", quantidade: "" }] }, antigos)).toEqual({
      parametros: { p_origem: "a", p_destino: "b", p_itens: [{ produto: "p1", quantidade: null }] },
    });
  });
  it("não junta produto sem quantidade com o mesmo produto no destino", () => {
    const antigos = [{ ...vinculos[0], quantidade: null }, { ...vinculos[0], id: "v3", localizacao_id: "b" }];
    expect(prepararMovimentacao({ ...dados, escopo: "tudo" }, antigos).erro).toContain("Informe a quantidade antes de juntar");
  });
});
