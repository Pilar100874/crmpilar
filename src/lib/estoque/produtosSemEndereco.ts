import { quantidadeLancamentoValida } from "./digitalTwin";

export interface ProdutoSemEndereco { id: string; nome: string; codigo: string | null; unidade: string | null; estoque: number | null; grupo_id: string | null }

const normalizar = (texto: string) => texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Products that have no address in any sector, narrowed by name/code and group. */
export function produtosSemEndereco<T extends ProdutoSemEndereco>(produtos: T[], comEndereco: Set<string>, filtro: { texto?: string; grupo?: string } = {}): T[] {
  const termos = normalizar(filtro.texto ?? "").split(/\s+/).filter(Boolean);
  return produtos.filter(p => !comEndereco.has(p.id)
    && (!filtro.grupo || p.grupo_id === filtro.grupo)
    && termos.every(t => normalizar(`${p.nome} ${p.codigo ?? ""}`).includes(t)));
}

/** Every chosen product needs a quantity greater than zero before anything is allocated. */
export function prepararAlocacao(quantidades: Record<string, string>): { erro: string; itens?: never } | { erro?: never; itens: { produto_id: string; quantidade: number }[] } {
  const ids = Object.keys(quantidades);
  if (!ids.length) return { erro: "Selecione ao menos um produto." };
  const itens = ids.map(id => ({ produto_id: id, quantidade: quantidadeLancamentoValida(quantidades[id]) }));
  if (itens.some(i => i.quantidade === null)) return { erro: "Informe uma quantidade maior que zero para cada produto selecionado." };
  return { itens: itens as { produto_id: string; quantidade: number }[] };
}
