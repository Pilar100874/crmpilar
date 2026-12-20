/** Physical whereabouts declared by the operator, recorded without inferring a stock movement. */
export function validarLocalCancelamento(local: string): string | null {
  if (!local.trim()) return 'Informe onde os produtos foram colocados.';
  if (local.trim().length > 500) return 'Descreva o local em até 500 caracteres.';
  return null;
}