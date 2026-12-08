import { codigoLocalizacao, type ComPlanta, type LocalizacaoEstoque } from "./localizacoes";

/** One saved link between the searched product and an address, in any sector. */
export interface LinhaProdutoLocalizacao {
  produto_id?: string;
  localizacao_id: string;
  quantidade: number | null;
  setor_id: string;
  setor: string;
  endereco: Pick<LocalizacaoEstoque, "rua" | "modulo" | "nivel" | "posicao" | "temporaria">;
  /** The sector plan, so the code follows the sequence defined for that sector. */
  planta?: ComPlanta["planta_modulos"];
  /** Positions per rack level of that sector, so positions are numbered along the line. */
  posicoesPorNivel?: number;
  /** Racks per line of that sector, for lines the user did not form. */
  modulosPorLinha?: number;
  /** Storage type of that sector: floor sectors keep one street per row. */
  tipo?: ComPlanta["tipo_armazenagem"];
}
export interface ResumoProdutoLocalizacoes {
  linhas: (LinhaProdutoLocalizacao & { codigo: string })[];
  total: number;
  /** Addresses whose link has no quantity yet; they are listed but cannot be added to the total. */
  semQuantidade: number;
}

/** Quantity per address and its total; links without a quantity never count as zero silently. */
export function resumoProdutoLocalizacoes(linhas: LinhaProdutoLocalizacao[]): ResumoProdutoLocalizacoes {
  const ordenadas = linhas
    .map(l => ({ ...l, codigo: codigoLocalizacao(l.endereco, { planta_modulos: l.planta, posicoes: l.posicoesPorNivel, modulos: l.modulosPorLinha, tipo_armazenagem: l.tipo }) }))
    .sort((a, b) => a.setor.localeCompare(b.setor, "pt-BR") || a.codigo.localeCompare(b.codigo, "pt-BR", { numeric: true }));
  const validas = ordenadas.filter(l => l.quantidade != null && l.quantidade > 0);
  return {
    linhas: ordenadas,
    total: validas.reduce((soma, l) => soma + Number(l.quantidade), 0),
    semQuantidade: ordenadas.length - validas.length,
  };
}

/** A product being located; `necessario` is the quantity an order asks for. */
export interface ProdutoProcurado { id: string; nome: string; codigo: string | null; unidade: string | null; necessario?: number }
export interface SeparacaoProduto extends ResumoProdutoLocalizacoes { produto: ProdutoProcurado; falta: number }

/** Where to pick each product: its addresses, what is available and how much the order still lacks. */
export function resumoSeparacao(produtos: ProdutoProcurado[], linhas: LinhaProdutoLocalizacao[]): SeparacaoProduto[] {
  return produtos.map(produto => {
    const resumo = resumoProdutoLocalizacoes(linhas.filter(l => l.produto_id === produto.id));
    return { ...resumo, produto, falta: produto.necessario == null ? 0 : Math.max(0, produto.necessario - resumo.total) };
  });
}
/** Order lines of the same product become one picking line with the summed quantity. */
export function produtosDoPedido(itens: { produto: Omit<ProdutoProcurado, "necessario"> | null; quantidade: number | null }[]): ProdutoProcurado[] {
  const mapa = new Map<string, ProdutoProcurado>();
  for (const item of itens) {
    if (!item.produto) continue;
    const atual = mapa.get(item.produto.id) ?? { ...item.produto, necessario: 0 };
    atual.necessario = (atual.necessario ?? 0) + Number(item.quantidade ?? 0);
    mapa.set(item.produto.id, atual);
  }
  return [...mapa.values()];
}
