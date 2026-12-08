import { describe, expect, it } from "vitest";
import { prepararAlocacao, produtosSemEndereco, type ProdutoSemEndereco } from "./produtosSemEndereco";

const p = (id: string, nome: string, grupo_id: string | null = null, codigo: string | null = null): ProdutoSemEndereco => ({ id, nome, codigo, unidade: "un", estoque: 0, grupo_id });
const produtos = [p("a", "Bobina Kraft", "g1", "BK-01"), p("b", "Caixa Papelão", "g2"), p("c", "Bobina Branca", "g1")];

describe("produtos sem endereço", () => {
  it("lista só quem não tem endereço em nenhum setor", () => {
    expect(produtosSemEndereco(produtos, new Set(["a"])).map(x => x.id)).toEqual(["b", "c"]);
  });
  it("filtra por grupo e por nome ou código, sem diferenciar acentos", () => {
    expect(produtosSemEndereco(produtos, new Set(), { grupo: "g1" }).map(x => x.id)).toEqual(["a", "c"]);
    expect(produtosSemEndereco(produtos, new Set(), { texto: "papelao" }).map(x => x.id)).toEqual(["b"]);
    expect(produtosSemEndereco(produtos, new Set(), { texto: "bk-01" }).map(x => x.id)).toEqual(["a"]);
  });
  it("exige quantidade maior que zero para cada produto selecionado", () => {
    expect(prepararAlocacao({}).erro).toBeTruthy();
    expect(prepararAlocacao({ a: "5", b: "" }).erro).toBeTruthy();
    expect(prepararAlocacao({ a: "5", b: "0" }).erro).toBeTruthy();
    expect(prepararAlocacao({ a: "5", b: "2.5" }).itens).toEqual([{ produto_id: "a", quantidade: 5 }, { produto_id: "b", quantidade: 2.5 }]);
  });
});
