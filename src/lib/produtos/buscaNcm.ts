/** Busca de NCM por código (com ou sem pontos) ou por palavras da descrição. */

export type FiltroNcm =
  | { tipo: "todos" }
  | { tipo: "codigo"; padrao: string }
  | { tipo: "texto"; padroes: string[] };

/** "48051100" ou "4805.1" → "4805.11.00" / "4805.1" (formato gravado, com pontos). */
export function formatarCodigoNcm(digitos: string): string {
  const d = digitos.replace(/\D/g, "").slice(0, 8);
  if (d.length <= 4) return d;
  if (d.length <= 6) return `${d.slice(0, 4)}.${d.slice(4)}`;
  return `${d.slice(0, 4)}.${d.slice(4, 6)}.${d.slice(6)}`;
}

/** Padrão ILIKE que ignora acentos: vogais e "c" viram curinga de um caractere. */
export function padraoSemAcento(palavra: string): string {
  const limpa = palavra
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[%_\\,()]/g, "")
    .toLowerCase();
  return `%${limpa.replace(/[aeiouc]/g, "_")}%`;
}

export function filtroNcm(busca: string): FiltroNcm {
  const termo = busca.trim();
  if (!termo) return { tipo: "todos" };
  if (/^[\d.\s]+$/.test(termo)) {
    return { tipo: "codigo", padrao: `${formatarCodigoNcm(termo)}%` };
  }
  const padroes = termo
    .split(/\s+/)
    .map(padraoSemAcento)
    .filter((p) => p.length > 2);
  return padroes.length ? { tipo: "texto", padroes } : { tipo: "todos" };
}
