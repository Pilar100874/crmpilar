// Consulta de pedágio na SimplesAPI (POST /v1/toll/route): tarifa oficial de cada praça, por tipo de veículo e eixos.
import type { PracaPedagio } from './tollguru.ts';

export type VeiculoSimplesApi = { type: 'car' | 'truck' | 'bus'; axles: number };

const numero = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(v)));

/**
 * Veículo da consulta: com os eixos vindos da análise de carga é sempre caminhão desse porte (a API aceita de 2 a 9);
 * sem eles, vale o tipo e os eixos padrão da configuração (caminhão de 2 eixos quando nada foi escolhido).
 */
export function veiculoSimplesApi(eixos: number | null | undefined, configuracoes: Record<string, unknown> | null | undefined): VeiculoSimplesApi {
  if (typeof eixos === 'number' && Number.isFinite(eixos)) return { type: 'truck', axles: limitar(eixos, 2, 9) };
  const tipo = configuracoes?.vehicle_type;
  const type: VeiculoSimplesApi['type'] = tipo === 'car' || tipo === 'bus' ? tipo : 'truck';
  const padrao = Number(configuracoes?.axles);
  const base = Number.isFinite(padrao) && padrao > 0 ? padrao : 2;
  return { type, axles: limitar(base, 2, type === 'car' ? 4 : 9) };
}

export function montarConsultaSimplesApi(origem: { lat: number; lng: number }, destino: { lat: number; lng: number }, veiculo: VeiculoSimplesApi, tag: boolean) {
  return {
    origin: { lat: origem.lat, lng: origem.lng },
    destination: { lat: destino.lat, lng: destino.lng },
    vehicle: { type: veiculo.type, axles: veiculo.axles },
    tag,
  };
}

/**
 * Lê uma rota (ida ou volta). Rota sem caminho permitido ao veículo ou com praça sem tarifa é recusada:
 * o total viria menor que o real e o frete CIF seria liberado com custo errado.
 */
export function lerRotaSimplesApi(dados: unknown, sentido: 'ida' | 'volta') {
  const d = (dados ?? {}) as Record<string, any>;
  const totalCentavos = numero(d.total_cents);
  const distancia = numero(d.distance_meters);
  const duracao = numero(d.duration_seconds);
  if (totalCentavos == null || totalCentavos < 0 || distancia == null || distancia < 0 || duracao == null || duracao < 0 || !Array.isArray(d.tolls)) {
    throw new Error('A SimplesAPI não retornou uma rota válida');
  }
  if (d.currency && d.currency !== 'BRL') throw new Error('A SimplesAPI retornou pedágio em outra moeda; o cálculo exige reais (BRL)');
  const avisos = Array.isArray(d.warnings) ? d.warnings.map((a: any) => String(a?.message || a?.code || '').trim()).filter(Boolean) : [];
  if (d.legal === false) {
    throw new Error(`Não há caminho permitido para este veículo na ${sentido} (restrição a veículos pesados)${avisos.length ? `: ${avisos.join('; ')}` : ''}`);
  }
  if (d.complete === false) {
    throw new Error(`A SimplesAPI não tem a tarifa de todas as praças da ${sentido}${avisos.length ? `: ${avisos.join('; ')}` : ''}`);
  }
  const pracas: PracaPedagio[] = d.tolls.map((item: unknown) => {
    const t = (item ?? {}) as Record<string, any>;
    const centavos = numero(t.price_cents) ?? 0;
    const trecho = t.type === 'free_flow';
    const km = numero(t.km);
    const rodovia = [t.road, km != null ? `km ${String(km).replace('.', ',')}` : null].filter(Boolean).join(' · ');
    return {
      nome: String(t.name || (trecho ? 'Free flow' : 'Praça de pedágio')).trim(),
      rodovia: rodovia || null,
      concessionaria: t.operator ? String(t.operator).trim() : null,
      lat: numero(t.lat),
      lng: numero(t.lng),
      valor: centavos < 0 ? 0 : centavos / 100,
      eixos: numero(t.axles),
      sentido,
    };
  });
  return { pedagio: totalCentavos / 100, distanciaKm: distancia / 1000, tempoMin: duracao / 60, pracas };
}

/** Mensagem para o vendedor quando a SimplesAPI recusa a consulta. */
export function mensagemErroSimplesApi(status: number, corpo: { code?: string; message?: string } | null): string {
  const codigo = String(corpo?.code || '');
  const texto = String(corpo?.message || '').trim();
  if (status === 401) return 'A SimplesAPI recusou a chave informada; confira a chave em API de Pedágio.';
  if (status === 402) {
    if (codigo === 'PLAN_QUOTA_EXCEEDED') return 'A franquia do plano da SimplesAPI acabou; recarregue o saldo ou troque de plano.';
    return 'A conta da SimplesAPI está sem saldo; recarregue para voltar a calcular o pedágio.';
  }
  if (status === 403) return 'A conta da SimplesAPI precisa aceitar os termos de uso e confirmar o e-mail antes de calcular.';
  if (status === 404) return 'A SimplesAPI não encontrou rota entre a origem e o destino; confira os endereços.';
  if (status === 429) return 'O limite de consultas da SimplesAPI foi atingido; tente novamente em instantes.';
  if (status === 503) return 'O cálculo de rota da SimplesAPI está indisponível no momento; tente novamente em instantes.';
  return `Erro SimplesAPI: ${texto || `resposta ${status}`}`;
}
