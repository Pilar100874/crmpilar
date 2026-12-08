/**
 * Empresa que o orçamento novo é obrigado a usar: a selecionada nos contatos do Atendimento.
 * Sem seleção nos contatos a escolha é livre; orçamento já salvo mantém a empresa gravada.
 */
export function empresaFixaDoOrcamento(empresaDosContatos: string | null | undefined, orcamentoSalvoId: string | null | undefined): string | null {
  if (orcamentoSalvoId) return null;
  return empresaDosContatos || null;
}
