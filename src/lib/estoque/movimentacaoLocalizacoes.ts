import { quantidadeLancamentoValida } from "./digitalTwin";
import type { VinculoWMS } from "./referenciasProdutos";

export type EscopoMovimentacao = "tudo" | "produto";
/** One product chosen to move, with the quantity typed for it. */
export interface ItemMovimentacao { produtoId: string; quantidade: string }
export interface DadosMovimentacao {
  origem: string;
  destino: string;
  escopo: EscopoMovimentacao;
  itens: ItemMovimentacao[];
}
/** Moves everything stored in the origin. */
export interface ParametrosMovimentacao {
  p_origem: string;
  p_destino: string;
  p_produto: string | null;
  p_quantidade: number | null;
}
/** Moves the chosen products, each with its own quantity, all together or none. */
export interface ParametrosItens {
  p_origem: string;
  p_destino: string;
  p_itens: { produto: string; quantidade: number | null }[];
}

export function prepararMovimentacao(
  dados: DadosMovimentacao,
  vinculos: VinculoWMS[],
): { erro: string; parametros?: never } | { erro?: never; parametros: ParametrosMovimentacao | ParametrosItens } {
  if (!dados.origem || !dados.destino) return { erro: "Selecione a origem e o destino." };
  if (dados.origem === dados.destino) return { erro: "Escolha um destino diferente da origem." };
  const itens = vinculos.filter(v => v.localizacao_id === dados.origem);
  if (!itens.length) return { erro: "A origem não possui produtos para mover." };

  // Links saved before quantities became mandatory move whole, but cannot be merged into a link of the same product.
  const semQuantidade = (v: VinculoWMS) => v.quantidade == null || v.quantidade <= 0;
  const noDestino = vinculos.filter(v => v.localizacao_id === dados.destino);
  const conflito = (movidos: VinculoWMS[]) => movidos.some(v => {
    const igual = noDestino.find(d => d.produto_id === v.produto_id);
    return !!igual && (semQuantidade(v) || semQuantidade(igual));
  });
  const erroConflito = "O destino já tem este produto e falta a quantidade em um dos endereços. Informe a quantidade antes de juntar.";

  if (dados.escopo === "tudo") {
    if (conflito(itens)) return { erro: erroConflito };
    return { parametros: { p_origem: dados.origem, p_destino: dados.destino, p_produto: null, p_quantidade: null } };
  }

  if (!dados.itens.length) return { erro: "Selecione ao menos um produto para mover." };
  const p_itens: ParametrosItens["p_itens"] = [];
  for (const escolhido of dados.itens) {
    const item = itens.find(v => v.produto_id === escolhido.produtoId);
    if (!item || p_itens.some(i => i.produto === item.produto_id)) return { erro: "Selecione quais produtos deseja mover." };
    const nome = item.produtos?.nome || "produto";
    if (conflito([item])) return { erro: erroConflito };
    if (semQuantidade(item)) { p_itens.push({ produto: item.produto_id, quantidade: null }); continue; }
    const quantidade = quantidadeLancamentoValida(escolhido.quantidade);
    if (quantidade === null) return { erro: `Informe uma quantidade maior que zero para ${nome}.` };
    if (quantidade > item.quantidade) return { erro: `A quantidade máxima disponível de ${nome} é ${item.quantidade.toLocaleString("pt-BR")}.` };
    p_itens.push({ produto: item.produto_id, quantidade });
  }
  return { parametros: { p_origem: dados.origem, p_destino: dados.destino, p_itens } };
}
