export interface ConsumoApontamento {
  produto_id: string;
  previsto: number;
  consumido: number;
  perda: number;
  unidade: string;
}
export interface ExecucaoApontamento {
  consumos: ConsumoApontamento[];
  limpeza: 'feita' | 'nao_feita' | 'nao_aplica';
}

export function pendenciaExecucao(minutos: number, pessoas: string[], limpeza: string, consumos: ConsumoApontamento[]): string | null {
  if (!Number.isFinite(minutos) || minutos <= 0) return 'Informe as horas realmente trabalhadas';
  if (!pessoas.length) return 'Confirme pelo menos uma pessoa que trabalhou';
  if (!['feita', 'nao_feita', 'nao_aplica'].includes(limpeza)) return 'Informe se a limpeza foi feita';
  if (consumos.some(c => [c.previsto, c.consumido, c.perda].some(n => !Number.isFinite(n) || n < 0))) return 'Confira o consumo e a perda de cada matéria-prima';
  return null;
}

/** Only a suggestion for the existing stock-conclusion operation; never a stock write. */
export function consumoRegistrado(notas: { execucao?: ExecucaoApontamento | null }[], produtoId: string): number | null {
  const linhas = notas.flatMap(n => n.execucao?.consumos ?? []).filter(c => c.produto_id === produtoId);
  return linhas.length ? linhas.reduce((s, c) => s + c.consumido + c.perda, 0) : null;
}