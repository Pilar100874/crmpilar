export interface ImagemProdutoWMS {
  url: string;
  is_principal?: boolean | null;
  ordem?: number | null;
}

export interface ProdutoWMS {
  nome: string;
  codigo: string | null;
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

export interface ReferenciaProdutoWMS {
  id: string;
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

/** Side-by-side layout that shrinks cards instead of hiding products. */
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
