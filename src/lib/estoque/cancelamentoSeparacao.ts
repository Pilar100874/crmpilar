export interface LocalCancelamento { id: string; deposito: string; codigo: string }
/** Only a saved picking slot is accepted; recording it never moves stock. */
export function validarLocalCancelamento(local: string, locais: LocalCancelamento[]): string | null {
  if (!locais.some(l => l.id === local)) return 'Escolha uma posição de separação de um depósito.';
  return null;
}