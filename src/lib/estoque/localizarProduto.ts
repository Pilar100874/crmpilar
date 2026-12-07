import { codigoLocalizacao, type LocalizacaoEstoque } from "./localizacoes";

/** One saved link between the searched product and an address, in any sector. */
export interface LinhaProdutoLocalizacao {
  localizacao_id: string;
  quantidade: number | null;
  setor_id: string;
  setor: string;
  endereco: Pick<LocalizacaoEstoque, "rua" | "modulo" | "nivel" | "posicao" | "temporaria">;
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
    .map(l => ({ ...l, codigo: codigoLocalizacao(l.endereco) }))
    .sort((a, b) => a.setor.localeCompare(b.setor, "pt-BR") || a.codigo.localeCompare(b.codigo, "pt-BR", { numeric: true }));
  const validas = ordenadas.filter(l => l.quantidade != null && l.quantidade > 0);
  return {
    linhas: ordenadas,
    total: validas.reduce((soma, l) => soma + Number(l.quantidade), 0),
    semQuantidade: ordenadas.length - validas.length,
  };
}
