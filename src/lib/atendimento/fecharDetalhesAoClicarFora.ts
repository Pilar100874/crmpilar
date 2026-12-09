const SELETOR_INTERNO_OU_FLUTUANTE = [
  "[data-painel-detalhes-cliente]",
  "[data-toggle-detalhes-cliente]",
  '[role="dialog"]',
  '[role="alertdialog"]',
  "[data-radix-portal]",
  "[data-radix-popper-content-wrapper]",
  "[data-sonner-toaster]",
].join(", ");

/**
 * Retorna true quando um clique no Atendimento deve fechar o painel de detalhes do cliente.
 * Ignora cliques dentro do próprio painel, no botão que o alterna e em modais/popovers abertos sobre ele.
 */
export function deveFecharDetalhesNoClique(alvo: EventTarget | null): boolean {
  if (!alvo || typeof (alvo as Element).closest !== "function") return false;
  return !(alvo as Element).closest(SELETOR_INTERNO_OU_FLUTUANTE);
}