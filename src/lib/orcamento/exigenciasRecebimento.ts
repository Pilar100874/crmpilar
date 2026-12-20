export const OPCOES_RECEBIMENTO_PALETE = [
  { id: 'sem_exigencia', rotulo: 'Sem exigência de palete' },
  { id: 'palete', rotulo: 'Somente em paletes' },
  { id: 'pbr', rotulo: 'Somente em paletes PBR' },
  { id: 'descartavel', rotulo: 'Somente em paletes descartáveis' },
] as const;

export type RecebimentoPalete = typeof OPCOES_RECEBIMENTO_PALETE[number]['id'];
export function lerRecebimentoPalete(valor: unknown): RecebimentoPalete {
  const chave = String(valor ?? '').toLowerCase();
  return OPCOES_RECEBIMENTO_PALETE.find(o => o.id === chave)?.id ?? 'sem_exigencia';
}
export function faltaOrdemCompra(exige: boolean, numero?: string | null) {
  return exige && !numero?.trim();
}