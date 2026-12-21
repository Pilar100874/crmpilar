export const OPCOES_RECEBIMENTO_PALETE = [
  { id: 'sem_exigencia', rotulo: 'Sem exigência de palete' },
  { id: 'pbr', rotulo: 'Somente em paletes PBR' },
  { id: 'descartavel', rotulo: 'Somente em paletes descartáveis' },
] as const;

const OPCAO_PALETE_GENERICA_ANTIGA = { id: 'palete', rotulo: 'Somente em paletes (cadastro antigo)' } as const;

export type RecebimentoPalete = typeof OPCOES_RECEBIMENTO_PALETE[number]['id'] | typeof OPCAO_PALETE_GENERICA_ANTIGA.id;
export function lerRecebimentoPalete(valor: unknown): RecebimentoPalete {
  const chave = String(valor ?? '').toLowerCase();
  if (chave === OPCAO_PALETE_GENERICA_ANTIGA.id) return OPCAO_PALETE_GENERICA_ANTIGA.id;
  return OPCOES_RECEBIMENTO_PALETE.find(o => o.id === chave)?.id ?? 'sem_exigencia';
}

/** A opção genérica só aparece para preservar cadastros antigos; novas escolhas usam PBR ou descartável. */
export function opcoesRecebimentoPalete(valor?: unknown): { id: RecebimentoPalete; rotulo: string }[] {
  const opcoes: { id: RecebimentoPalete; rotulo: string }[] = [...OPCOES_RECEBIMENTO_PALETE];
  if (lerRecebimentoPalete(valor) === 'palete') opcoes.unshift(OPCAO_PALETE_GENERICA_ANTIGA);
  return opcoes;
}
export function faltaOrdemCompra(exige: boolean, numero?: string | null) {
  return exige && !numero?.trim();
}