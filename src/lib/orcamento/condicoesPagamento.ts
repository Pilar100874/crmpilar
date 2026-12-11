import type { PendenciaAprovacao } from "./pendenciasAprovacao";

/** Regras da condição de pagamento no pedido. O servidor decide (orcamento_pendencia_condicao); aqui é a prévia da tela. */
export interface CondicaoRegra {
  id: string;
  nome: string;
  valor_minimo?: number | null;
  valor_maximo?: number | null;
  ativo?: boolean | null;
  a_vista?: boolean | null;
}

/** Primeira compra: o cliente não tem nenhum outro pedido nesta etapa (mesma regra do servidor). */
export const ETAPA_PRIMEIRA_COMPRA = "finalizado";

/** Motivo de a condição estar fora da regra para este pedido; `null` quando pode ser usada sem aprovação. */
export function motivoForaDaRegra(c: CondicaoRegra, valorPedido: number, primeiraCompra: boolean): string | null {
  const valor = Number(valorPedido) || 0;
  if (primeiraCompra && !c.a_vista) return "Primeira compra exige pagamento à vista";
  if (c.ativo === false) return "Condição de pagamento inativa";
  if (valor < (Number(c.valor_minimo) || 0)) return "Valor do pedido abaixo do mínimo da condição";
  if (c.valor_maximo != null && valor > Number(c.valor_maximo)) return "Valor do pedido acima do máximo da condição";
  return null;
}

export interface OpcaoCondicao { id: string; nome: string; foraDaRegra: string | null }

/**
 * Condições oferecidas ao vendedor: só as que atendem à regra; com "mostrar todas", também as demais ativas.
 * A condição já escolhida continua na lista mesmo fora da regra, para o vendedor ver o que está gravado.
 */
export function opcoesDeCondicao(lista: CondicaoRegra[], valorPedido: number, primeiraCompra: boolean, mostrarTodas: boolean, escolhidaId?: string | null): OpcaoCondicao[] {
  return lista
    .map((c) => ({ c, fora: motivoForaDaRegra(c, valorPedido, primeiraCompra) }))
    .filter(({ c, fora }) => !fora || c.id === escolhidaId || (mostrarTodas && c.ativo !== false))
    .map(({ c, fora }) => ({ id: c.id, nome: c.nome, foraDaRegra: fora }));
}

/** Pendência que manda o pedido para aprovação quando a condição escolhida está fora da regra. */
export function pendenciaCondicao(c: CondicaoRegra | null | undefined, valorPedido: number, primeiraCompra: boolean): PendenciaAprovacao | null {
  if (!c) return null;
  const motivo = motivoForaDaRegra(c, valorPedido, primeiraCompra);
  return motivo ? { tipo: "condicao_fora_regra", detalhe: `${c.nome}: ${motivo}` } : null;
}

/** Condição à vista da empresa, usada como escolha inicial na primeira compra. */
export const condicaoAVista = (lista: CondicaoRegra[]) => lista.find((c) => c.a_vista && c.ativo !== false) ?? null;
