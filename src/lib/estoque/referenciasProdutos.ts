export interface ImagemProdutoWMS {
  url: string;
  is_principal?: boolean | null;
  ordem?: number | null;
}

export interface ProdutoWMS {
  nome: string;
  codigo: string | null;
  formato_geometrico?: string | null;
  unidade?: string | null;
  comprimento?: number | string | null;
  largura?: number | string | null;
  altura?: number | string | null;
  diametro?: number | string | null;
  tipo_agrupamento?: string | null;
  embalagem_comprimento?: number | string | null;
  embalagem_largura?: number | string | null;
  embalagem_altura?: number | string | null;
  foto_url?: string | null;
  foto_url_2?: string | null;
  foto_url_3?: string | null;
  produto_imagens?: ImagemProdutoWMS[] | null;
}

export interface VinculoWMS {
  id: string;
  localizacao_id: string;
  produto_id: string;
  quantidade?: number | null;
  produtos: ProdutoWMS | null;
}

export interface ReferenciaProdutoWMS extends ProdutoWMS {
  id: string;
  quantidade?: number | null;
  localizacaoId: string;
  nome: string;
  codigo: string | null;
  url: string | null;
  imagens: string[];
}

/** Main gallery image first, then other gallery angles and legacy product photos. */
export function imagensProdutoWMS(produto: ProdutoWMS): string[] {
  const galeria = [...(produto.produto_imagens ?? [])]
    .filter((imagem) => typeof imagem.url === "string" && imagem.url.trim())
    .sort((a, b) => Number(Boolean(b.is_principal)) - Number(Boolean(a.is_principal)) || (a.ordem ?? 0) - (b.ordem ?? 0))
    .map((imagem) => imagem.url.trim());
  return [...new Set([...galeria, produto.foto_url, produto.foto_url_2, produto.foto_url_3]
    .filter((url): url is string => typeof url === "string" && Boolean(url.trim()))
    .map((url) => url.trim()))];
}

/** Every saved product remains visible; missing photos use a named fallback in the scene. */
export function referenciasPorLocalizacao(vinculos: VinculoWMS[]): Record<string, ReferenciaProdutoWMS[]> {
  const referencias: Record<string, ReferenciaProdutoWMS[]> = {};
  for (const vinculo of vinculos) {
    if (!vinculo.produtos) continue;
    const imagens = imagensProdutoWMS(vinculo.produtos);
    (referencias[vinculo.localizacao_id] ??= []).push({
      ...vinculo.produtos,
      quantidade: vinculo.quantidade,
      id: vinculo.produto_id,
      localizacaoId: vinculo.localizacao_id,
      nome: vinculo.produtos.nome,
      codigo: vinculo.produtos.codigo,
      url: imagens[0] ?? null,
      imagens,
    });
  }
  return referencias;
}

function medidaPositiva(valor: number | string | null | undefined) {
  const numero = Number(valor);
  return Number.isFinite(numero) && numero > 0 ? numero : null;
}

/** Preserva as proporções cadastradas e apenas ajusta a escala ao espaço do endereço. */
export function dimensoesProduto3D(produto: ProdutoWMS, larguraMaxima = 0.72, alturaMaxima = 0.95, profundidadeMaxima = 0.82, escalaMaxima = Infinity) {
  const consolidado = produto.tipo_agrupamento === "caixa" || produto.tipo_agrupamento === "palete";
  const cilindro = !consolidado && produto.formato_geometrico === "cilindrico";
  const wReal = (cilindro ? medidaPositiva(produto.diametro) : medidaPositiva(consolidado ? produto.embalagem_largura : produto.largura)) ?? 60;
  const hReal = medidaPositiva(consolidado ? produto.embalagem_altura : produto.altura) ?? 50;
  const dReal = (cilindro ? medidaPositiva(produto.diametro) : medidaPositiva(consolidado ? produto.embalagem_comprimento : produto.comprimento)) ?? 80;
  const escala = Math.min(larguraMaxima / wReal, alturaMaxima / hReal, profundidadeMaxima / dReal, escalaMaxima);
  return { w: wReal * escala, h: hReal * escala, d: dReal * escala, cilindro };
}

/** Only unit-counted cylinders can turn stock quantity into a representative vertical stack. */
export function quantidadePilha3D(produto: ReferenciaProdutoWMS, alturaProduto: number, alturaDisponivel: number) {
  const unidade = produto.unidade?.trim().toLocaleLowerCase("pt-BR");
  if (produto.formato_geometrico !== "cilindrico" || produto.tipo_agrupamento === "caixa" || produto.tipo_agrupamento === "palete" || !unidade || !["un", "und", "unid", "unidade", "unidades", "bobina", "bobinas", "pc", "peça"].includes(unidade)) return 1;
  if (!(alturaProduto > 0)) return 1;
  return Math.max(1, Math.min(12, Math.floor(produto.quantidade ?? 1), Math.floor(alturaDisponivel / alturaProduto)));
}

/** Side-by-side layout that shrinks models instead of hiding products. */
export function distribuirReferencias(quantidade: number, larguraMaxima = 0.72, larguraGrupo = 1.65, espacamento = 0.06) {
  const total = Math.max(0, Math.floor(quantidade));
  if (!total) return { largura: 0, altura: 0, deslocamentos: [] as number[] };
  const largura = Math.max(0.08, Math.min(larguraMaxima, (larguraGrupo - espacamento * (total - 1)) / total));
  const passo = largura + espacamento;
  return {
    largura,
    altura: largura * 1.25,
    deslocamentos: Array.from({ length: total }, (_, indice) => (indice - (total - 1) / 2) * passo),
  };
}
