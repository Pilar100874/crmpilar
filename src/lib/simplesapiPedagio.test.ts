import { describe, expect, it } from 'vitest';
import { lerRotaSimplesApi, mensagemErroSimplesApi, montarConsultaSimplesApi, veiculoSimplesApi } from '../../supabase/functions/calcular-pedagio/simplesapi';

const rota = (extra: Record<string, unknown> = {}) => ({
  distance_meters: 98500, duration_seconds: 5400, total_cents: 7400, currency: 'BRL', complete: true, legal: true, warnings: [],
  tolls: [
    { type: 'plaza', name: 'Atibaia - 2', operator: 'Rota das Bandeiras', road: 'SP-065', km: 79.9, lat: -23.1, lng: -46.5, price_cents: 5550, axles: 5 },
    { type: 'free_flow', name: 'Dutra expressa', operator: null, road: 'BR-116', km: null, lat: null, lng: null, price_cents: 1850, axles: 5 },
  ],
  ...extra,
});

describe('pedágio pela SimplesAPI', () => {
  it('consulta como caminhão com os eixos da carga, de 2 a 9', () => {
    expect(veiculoSimplesApi(5, { vehicle_type: 'car' })).toEqual({ type: 'truck', axles: 5 });
    expect(veiculoSimplesApi(12, null)).toEqual({ type: 'truck', axles: 9 });
  });

  it('sem eixos da carga usa o veículo padrão da configuração', () => {
    expect(veiculoSimplesApi(null, { vehicle_type: 'bus', axles: '3' })).toEqual({ type: 'bus', axles: 3 });
    expect(veiculoSimplesApi(null, { vehicle_type: 'car', axles: '6' })).toEqual({ type: 'car', axles: 4 });
    expect(veiculoSimplesApi(undefined, {})).toEqual({ type: 'truck', axles: 2 });
  });

  it('monta a consulta com origem, destino, veículo e TAG', () => {
    expect(montarConsultaSimplesApi({ lat: -23, lng: -46 }, { lat: -22, lng: -47 }, { type: 'truck', axles: 3 }, true)).toEqual({
      origin: { lat: -23, lng: -46 }, destination: { lat: -22, lng: -47 }, vehicle: { type: 'truck', axles: 3 }, tag: true,
    });
  });

  it('lê total em reais, distância, tempo e cada praça, inclusive cobrança sem posição', () => {
    const lida = lerRotaSimplesApi(rota(), 'ida');
    expect(lida.pedagio).toBe(74);
    expect(lida.distanciaKm).toBe(98.5);
    expect(lida.tempoMin).toBe(90);
    expect(lida.pracas).toEqual([
      { nome: 'Atibaia - 2', rodovia: 'SP-065 · km 79,9', concessionaria: 'Rota das Bandeiras', lat: -23.1, lng: -46.5, valor: 55.5, eixos: 5, sentido: 'ida' },
      { nome: 'Dutra expressa', rodovia: 'BR-116', concessionaria: null, lat: null, lng: null, valor: 18.5, eixos: 5, sentido: 'ida' },
    ]);
    expect(lida.pracas.reduce((s, p) => s + p.valor, 0)).toBe(lida.pedagio);
  });

  it('recusa rota com praça sem tarifa ou sem caminho permitido, para não cobrar a menos', () => {
    expect(() => lerRotaSimplesApi(rota({ complete: false, warnings: [{ code: 'TARIFF_MISSING', message: 'Praça X sem tarifa' }] }), 'volta')).toThrow(/tarifa de todas as praças da volta: Praça X sem tarifa/);
    expect(() => lerRotaSimplesApi(rota({ legal: false }), 'ida')).toThrow(/caminho permitido/);
    expect(() => lerRotaSimplesApi({}, 'ida')).toThrow(/rota válida/);
  });

  it('explica chave recusada, falta de saldo e rota não encontrada', () => {
    expect(mensagemErroSimplesApi(401, { code: 'INVALID_API_KEY' })).toMatch(/recusou a chave/);
    expect(mensagemErroSimplesApi(402, { code: 'INSUFFICIENT_BALANCE' })).toMatch(/sem saldo/);
    expect(mensagemErroSimplesApi(402, { code: 'PLAN_QUOTA_EXCEEDED' })).toMatch(/franquia/);
    expect(mensagemErroSimplesApi(404, null)).toMatch(/não encontrou rota/);
  });
});
