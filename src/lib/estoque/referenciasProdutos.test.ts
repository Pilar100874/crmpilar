import { describe, expect, it } from "vitest";
import { dimensoesProduto3D, distribuirReferencias, imagensProdutoWMS, quantidadePilha3D, referenciasPorLocalizacao, type VinculoWMS } from "./referenciasProdutos";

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

  it("monta o produto retangular com as proporções das medidas cadastradas", () => {
    const modelo = dimensoesProduto3D({ nome: "Caixa alta", codigo: "CX", formato_geometrico: "retangular", largura: 50, comprimento: 100, altura: 200 });
    expect(modelo.cilindro).toBe(false);
    expect(modelo.h).toBeCloseTo(0.95);
    expect(modelo.w).toBeCloseTo(0.2375);
    expect(modelo.d).toBeCloseTo(0.475);
  });

  it("preserva o formato cilíndrico e as medidas do vínculo até o modelo do mapa", () => {
    const grupos = referenciasPorLocalizacao([{
      id: "v-bobina", localizacao_id: "endereco", produto_id: "bobina",
      produtos: { nome: "Bobina", codigo: "BOB", formato_geometrico: "cilindrico", diametro: 40, altura: 90 },
    }]);
    const modelo = dimensoesProduto3D(grupos.endereco[0]);
    expect(modelo.cilindro).toBe(true);
    expect(modelo.w).toBeCloseTo(0.95 * 40 / 90);
    expect(modelo.d).toBeCloseTo(modelo.w);
    expect(modelo.h).toBeCloseTo(0.95);
  });

  it("preserva as medidas de caixas e paletes agrupados no caminho até o mapa", () => {
    const grupos = referenciasPorLocalizacao([{
      id: "v-palete", localizacao_id: "endereco", produto_id: "palete",
      produtos: { nome: "Palete", codigo: "PAL", tipo_agrupamento: "palete", formato_geometrico: "cilindrico", diametro: 40, altura: 90, embalagem_largura: 100, embalagem_comprimento: 120, embalagem_altura: 80 },
    }]);
    const modelo = dimensoesProduto3D(grupos.endereco[0]);
    expect(modelo.cilindro).toBe(false);
    expect(modelo.h / modelo.d).toBeCloseTo(80 / 120);
    expect(modelo.w / modelo.d).toBeCloseTo(100 / 120);
  });

  it("monta cilindros pelo diâmetro e respeita as medidas da embalagem agrupada", () => {
    const cilindro = dimensoesProduto3D({ nome: "Bobina", codigo: "BOB", formato_geometrico: "cilindrico", diametro: 40, altura: 90 });
    expect(cilindro.cilindro).toBe(true);
    expect(cilindro.w).toBeCloseTo(cilindro.d);
    expect(cilindro.h).toBeCloseTo(0.95);
    const palete = dimensoesProduto3D({ nome: "Palete", codigo: "PAL", tipo_agrupamento: "palete", formato_geometrico: "cilindrico", diametro: 40, altura: 90, embalagem_largura: 100, embalagem_comprimento: 120, embalagem_altura: 80 });
    expect(palete.cilindro).toBe(false);
    expect(palete.h / palete.d).toBeCloseTo(80 / 120);
    expect(palete.w / palete.d).toBeCloseTo(100 / 120);
  });

  it("reduz os modelos sem ocultar produtos quando há vários no endereço", () => {
    const dois = distribuirReferencias(2);
    const quatro = distribuirReferencias(4);
    expect(dois.deslocamentos).toHaveLength(2);
    expect(quatro.deslocamentos).toHaveLength(4);
    expect(quatro.largura).toBeLessThan(dois.largura);
    expect(new Set(quatro.deslocamentos).size).toBe(4);
  });
  it("preserva o diâmetro real das bobinas em uma área de chão ampla",()=>{
    const pequena=dimensoesProduto3D({nome:"Bobina",codigo:"B",formato_geometrico:"cilindrico",diametro:60,altura:100},4,3,4,0.01);
    const grande=dimensoesProduto3D({nome:"Bobina",codigo:"B",formato_geometrico:"cilindrico",diametro:120,altura:100},4,3,4,0.01);
    expect(pequena.w).toBeCloseTo(0.6);
    expect(grande.w).toBeCloseTo(1.2);
    expect(grande.h).toBeCloseTo(1);
  });
  it("empilha bobinas em unidades respeitando quantidade e altura disponível",()=>{
    const referencia=referenciasPorLocalizacao([{id:"v",localizacao_id:"a",produto_id:"p",quantidade:5,produtos:{nome:"Bobina",codigo:"B",formato_geometrico:"cilindrico",unidade:"un"}}]).a[0];
    expect(quantidadePilha3D(referencia,1,3)).toBe(3);
    expect(quantidadePilha3D({...referencia,quantidade:2},1,3)).toBe(2);
  });
  it("não interpreta quilos de papel como quantidade de bobinas",()=>{
    const referencia=referenciasPorLocalizacao([{id:"v",localizacao_id:"a",produto_id:"p",quantidade:1000,produtos:{nome:"Bobina",codigo:"B",formato_geometrico:"cilindrico",unidade:"kg"}}]).a[0];
    expect(quantidadePilha3D(referencia,1,3)).toBe(1);
  });
});
