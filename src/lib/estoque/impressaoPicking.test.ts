import { describe, expect, it } from "vitest";
import { dadosPicking, gerarPdfPicking } from "./impressaoPicking";
import type { LinhaProdutoLocalizacao } from "./localizarProduto";

const produto = { id: "p1", nome: "Bobina", codigo: "B01", unidade: "un" };
const linha = (id: string, rua: number, quantidade: number | null): LinhaProdutoLocalizacao => ({
  produto_id: "p1", localizacao_id: id, setor_id: "s1", setor: "SL", quantidade,
  endereco: { rua, modulo: 1, nivel: 1, posicao: 1, temporaria: false },
});
describe("impressão de picking", () => {
  it("preserva solicitação, disponibilidade e falta do pedido sem somar quantidade desconhecida", () => {
    const [dados] = dadosPicking([{ ...produto, necessario: 12 }], [linha("b", 2, null), linha("a", 1, 10)]);
    expect([dados.solicitado, dados.disponivel, dados.falta, dados.semQuantidade]).toEqual([12, 10, 2, 1]);
    expect(dados.enderecos.map(e => e.disponivel)).toEqual([10, null]);
  });
  it("inclui vários produtos pesquisados sem inventar quantidade solicitada", () => {
    const dados = dadosPicking([produto, { ...produto, id: "p2", nome: "Caixa" }], [linha("a", 1, 4.5)]);
    expect(dados.map(d => [d.produto.id, d.solicitado, d.disponivel, d.enderecos.length])).toEqual([["p1", null, 4.5, 1], ["p2", null, 0, 0]]);
  });
  it("gera PDF paginado para listas extensas e recusa lista vazia", () => {
    const doc = gerarPdfPicking([produto], Array.from({ length: 100 }, (_, i) => linha(`l${i}`, i + 1, 2)), null);
    expect(doc.getNumberOfPages()).toBeGreaterThan(1);
    expect(doc.output().startsWith("%PDF-")).toBe(true);
    expect(() => gerarPdfPicking([], [], null)).toThrow();
  });
});