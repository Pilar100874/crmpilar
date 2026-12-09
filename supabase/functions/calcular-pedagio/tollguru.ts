// Leitura das praças de pedágio devolvidas pelo TollGuru (rota de ida ou de volta).
export type PracaPedagio = {
  nome: string;
  rodovia: string | null;
  /** Posição no mapa; nula quando o serviço cobra por trecho sem ponto único (free flow). */
  lat: number | null;
  lng: number | null;
  valor: number;
  concessionaria?: string | null;
  /** Eixos cobrados nesta praça, quando o serviço informa. */
  eixos?: number | null;
  sentido: 'ida' | 'volta';
};

const numero = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Cada praça com nome, valor e posição; praças sem coordenada válida ficam fora (não dá para marcar no mapa). */
export function lerPracasTollGuru(route: unknown, sentido: 'ida' | 'volta'): PracaPedagio[] {
  const tolls = (route as { tolls?: unknown })?.tolls;
  if (!Array.isArray(tolls)) return [];
  const pracas: PracaPedagio[] = [];
  for (const item of tolls) {
    const t = (item ?? {}) as Record<string, any>;
    // Sistemas com tíquete trazem entrada (start) e saída (end); a cobrança acontece na saída.
    const ponto = numero(t.lat) != null && numero(t.lng) != null ? t : (t.end ?? t.start ?? {});
    const lat = numero(ponto.lat);
    const lng = numero(ponto.lng);
    if (lat == null || lng == null) continue;
    const valor = numero(t.tagCost) ?? numero(t.cashCost) ?? numero(t.prepaidCardCost) ?? 0;
    pracas.push({
      nome: String(t.name || ponto.name || 'Praça de pedágio').trim(),
      rodovia: t.road || ponto.road ? String(t.road || ponto.road).trim() : null,
      lat, lng,
      valor: valor < 0 ? 0 : valor,
      sentido,
    });
  }
  return pracas;
}

/** Mensagem para o vendedor quando o TollGuru recusa a consulta. */
export function mensagemErroTollGuru(status: number, corpo: { message?: string; error?: string } | null): string {
  const texto = String(corpo?.message || corpo?.error || '').trim();
  if (status === 403 && /subscription/i.test(texto)) return 'A conta do TollGuru está sem assinatura ativa; renove a assinatura ou informe outra chave em API de Pedágio.';
  if (status === 401 || status === 403) return 'O TollGuru recusou a chave informada; confira a chave em API de Pedágio.';
  if (status === 429) return 'O limite de consultas do TollGuru foi atingido; tente novamente mais tarde.';
  return `Erro TollGuru: ${texto || `resposta ${status}`}`;
}
