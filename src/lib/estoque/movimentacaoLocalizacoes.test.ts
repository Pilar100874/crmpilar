import { describe, expect, it } from "vitest";
import { prepararMovimentacao, type DadosMovimentacao } from "./movimentacaoLocalizacoes";
import type { VinculoWMS } from "./referenciasProdutos";

const vinculos: VinculoWMS[] = [
  { id: "v1", localizacao_id: "a", produto_id: "p1", quantidade: 10, produtos: { nome: "Produto A", codigo: "A" } },
  { id: "v2", localizacao_id: "a", produto_id: "p2", quantidade: 4, produtos: { nome: "Produto B", codigo: "B" } },
];
const dados: DadosMovimentacao = { origem: "a", destino: "b", escopo: "produto", produtoId: "p1", quantidade: "3" };

describe("movimentação entre localizações", () => {
  it("move todo o conteúdo sem quantidade avulsa", () => {
    expect(prepararMovimentacao({ ...dados, escopo: "tudo" }, vinculos)).toEqual({
      parametros: { p_origem: "a", p_destino: "b", p_produto: null, p_quantidade: null },
    });
  });
  it("move somente o produto e a quantidade escolhidos", () => {
    expect(prepararMovimentacao(dados, vinculos)).toEqual({
      parametros: { p_origem: "a", p_destino: "b", p_produto: "p1", p_quantidade: 3 },
    });
  });
  it.each(["", "0", "-1", "11"])("bloqueia quantidade inválida ou acima do disponível: %s", quantidade => {
    expect(prepararMovimentacao({ ...dados, quantidade }, vinculos).erro).toBeTruthy();
  });
  it("bloqueia origem e destino iguais", () => {
    expect(prepararMovimentacao({ ...dados, destino: "a" }, vinculos).erro).toBe("Escolha um destino diferente da origem.");
  });
  it("exige produto quando a movimentação não é total", () => {
    expect(prepararMovimentacao({ ...dados, produtoId: "" }, vinculos).erro).toBe("Selecione qual produto deseja mover.");
  });
  it("não move tudo enquanto houver quantidade antiga desconhecida", () => {
    const antigos = [{ ...vinculos[0], quantidade: null }];
    expect(prepararMovimentacao({ ...dados, escopo: "tudo" }, antigos).erro).toContain("Preencha uma quantidade");
  });
});
