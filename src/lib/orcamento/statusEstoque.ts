export type StatusEstoqueProduto = "desconhecido" | "sem_estoque" | "baixo" | "ok";

/**
 * Classifica a disponibilidade de um produto para venda a partir do saldo em
 * estoque e do estoque mínimo cadastrado.
 *
 * Regras:
 * - saldo desconhecido (nulo) -> "desconhecido" (não mostrar indicador);
 * - saldo zerado ou negativo  -> "sem_estoque";
 * - mínimo informado e saldo menor ou igual a ele -> "baixo";
 * - demais casos -> "ok".
 */
export function statusEstoqueProduto(
  estoque: number | null | undefined,
  estoqueMinimo: number | null | undefined
): StatusEstoqueProduto {
  if (estoque === null || estoque === undefined || Number.isNaN(estoque)) {
    return "desconhecido";
  }
  if (estoque <= 0) {
    return "sem_estoque";
  }

  const minimo =
    estoqueMinimo === null || estoqueMinimo === undefined || Number.isNaN(estoqueMinimo)
      ? 0
      : estoqueMinimo;

  if (minimo > 0 && estoque <= minimo) {
    return "baixo";
  }

  return "ok";
}
