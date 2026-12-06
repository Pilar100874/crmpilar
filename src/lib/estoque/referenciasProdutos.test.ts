import { describe, expect, it } from "vitest";
import { distribuirReferencias, imagensProdutoWMS, referenciasPorLocalizacao, type VinculoWMS } from "./referenciasProdutos";

const produto = { nome: "Interfolha", codigo: "INT-01", foto_url: "legada.jpg", foto_url_2: "legada-2.jpg", foto_url_3: null };

describe("referências visuais dos produtos", () => {
  it("usa a foto principal da galeria e mantém os demais ângulos sem duplicar", () => {
    expect(imagensProdutoWMS({ ...produto, produto_imagens: [
      { url: "segunda.jpg", ordem: 2 },
      { url: "principal.jpg", is_principal: true, ordem: 1 },
      { url: "legada.jpg", ordem: 3 },
    ] })).toEqual(["principal.jpg", "segunda.jpg", "legada.jpg", "legada-2.jpg"]);
  });

  it("usa as fotos antigas quando o produto não tem galeria", () => {
    expect(imagensProdutoWMS(produto)).toEqual(["legada.jpg", "legada-2.jpg"]);
  });

  it("mantém todos os produtos da mesma posição lado a lado", () => {
    const vinculos: VinculoWMS[] = [
      { id: "1", localizacao_id: "endereco", produto_id: "p1", produtos: produto },
      { id: "2", localizacao_id: "endereco", produto_id: "p2", produtos: { nome: "Saco", codigo: "SACO", foto_url: "saco.jpg" } },
      { id: "3", localizacao_id: "outro", produto_id: "p3", produtos: { nome: "Seda", codigo: "SEDA" } },
    ];
    const grupos = referenciasPorLocalizacao(vinculos);
    expect(grupos.endereco.map((item) => item.nome)).toEqual(["Interfolha", "Saco"]);
    expect(grupos.endereco[0].url).toBe("legada.jpg");
    expect(grupos.outro[0].url).toBeNull();
  });

  it("não inventa uma imagem para produto sem foto", () => {
    const grupos = referenciasPorLocalizacao([{ id: "1", localizacao_id: "a", produto_id: "p", produtos: { nome: "Sem foto", codigo: null } }]);
    expect(grupos.a[0].imagens).toEqual([]);
    expect(grupos.a[0].nome).toBe("Sem foto");
  });

  it("reduz os cartões sem ocultar produtos quando há vários no endereço", () => {
    const dois = distribuirReferencias(2);
    const quatro = distribuirReferencias(4);
    expect(dois.deslocamentos).toHaveLength(2);
    expect(quatro.deslocamentos).toHaveLength(4);
    expect(quatro.largura).toBeLessThan(dois.largura);
    expect(new Set(quatro.deslocamentos).size).toBe(4);
  });
});
