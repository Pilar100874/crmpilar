/**
 * Regras de exclusão da tela Custos de Veículos.
 * Devolvem o aviso que impede a exclusão, ou null quando ela é permitida.
 */

/** Uma fórmula escolhida em algum custo de veículo não pode ser excluída. */
export function bloqueioExclusaoFormula(nome: string, custosQueUsam: number): string | null {
  if (custosQueUsam <= 0) return null;
  const quem = custosQueUsam === 1 ? "1 custo de veículo usa" : `${custosQueUsam} custos de veículo usam`;
  return `A fórmula "${nome}" não pode ser excluída: ${quem} esta fórmula. Troque a fórmula desses custos antes de excluir.`;
}

/** Um custo por tipo de veículo ligado a veículos da frota não pode ser excluído. */
export function bloqueioExclusaoCusto(placasLigadas: readonly string[]): string | null {
  if (!placasLigadas.length) return null;
  const mostradas = placasLigadas.slice(0, 5).join(", ");
  const resto = placasLigadas.length > 5 ? ` e mais ${placasLigadas.length - 5}` : "";
  const quem = placasLigadas.length === 1 ? "o veículo" : "os veículos";
  return `Este custo não pode ser excluído: está vinculado a ${quem} ${mostradas}${resto}.`;
}

/** Nome de uma fórmula duplicada, sem repetir nenhum nome já existente. */
export function nomeDaCopia(nome: string, existentes: readonly string[]): string {
  const usados = new Set(existentes.map(n => n.trim().toLowerCase()));
  const base = nome.trim().replace(/\s*\(cópia(?: \d+)?\)$/i, "").replace(/\s*\(Padrão\)$/i, "");
  for (let n = 1; ; n++) {
    const candidato = n === 1 ? `${base} (cópia)` : `${base} (cópia ${n})`;
    if (!usados.has(candidato.toLowerCase())) return candidato;
  }
}
