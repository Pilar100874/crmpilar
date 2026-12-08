/** Ctrl/⌘ + click on an address: adds it to the selection, or takes it out when it was already there. */
export function alternarSelecao(atual: string[], id: string): string[] {
  return atual.includes(id) ? atual.filter(x => x !== id) : [...atual, id];
}
/** Positions whose content is moved together: only the selected ones that hold products, never the destination itself. */
export function origensParaMover(selecionados: string[], comProduto: Set<string>, destino?: string): string[] {
  return selecionados.filter(id => id !== destino && comProduto.has(id));
}
