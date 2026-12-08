/**
 * Empresa que o orçamento novo é obrigado a usar: a selecionada nos contatos do Atendimento.
 * Sem seleção nos contatos a escolha é livre; orçamento já salvo mantém a empresa gravada.
 */
export function empresaFixaDoOrcamento(empresaDosContatos: string | null | undefined, orcamentoSalvoId: string | null | undefined): string | null {
  if (orcamentoSalvoId) return null;
  return empresaDosContatos || null;
}

/**
 * Contato do orçamento: quem está fazendo o pedido, obrigatoriamente um dos contatos da empresa.
 * Devolve o contato válido ou "" quando é preciso escolher (nunca aceita contato de outra empresa).
 */
export function contatoDoOrcamento(
  contatoId: string | null | undefined,
  contatosDaEmpresa: { id: string }[],
  preferidoId?: string | null,
): string {
  const ids = new Set(contatosDaEmpresa.map(c => c.id));
  if (contatoId && ids.has(contatoId)) return contatoId;
  if (preferidoId && ids.has(preferidoId)) return preferidoId;
  return contatosDaEmpresa.length === 1 ? contatosDaEmpresa[0].id : "";
}
