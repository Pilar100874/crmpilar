import { describe, expect, it } from 'vitest';
import { lerRotaGoogle, montarRotaGoogle } from '../../supabase/functions/calcular-pedagio/googleRoutes';

describe('Google Routes para pedágios', () => {
  it('solicita pedágios por endereço sem inventar eixos de caminhão', () => {
    const request = montarRotaGoogle('São Paulo, Brasil', 'Campinas, Brasil', 'DIESEL');
    expect(request.extraComputations).toEqual(['TOLLS']);
    expect(request.origin.address).toBe('São Paulo, Brasil');
    expect(request.routeModifiers).toEqual({ vehicleInfo: { emissionType: 'DIESEL' } });
  });
  it('converte reais, metros e segundos fracionários', () => {
    expect(lerRotaGoogle({ routes: [{ distanceMeters: 1500, duration: '90.5s', travelAdvisory: { tollInfo: { estimatedPrice: [{ currencyCode: 'BRL', units: '12', nanos: 500000000 }] } } }] })).toEqual({ pedagio: 12.5, distanciaKm: 1.5, tempoMin: 90.5 / 60 });
  });
  it('não trata preço desconhecido como pedágio grátis', () => {
    expect(() => lerRotaGoogle({ routes: [{ duration: '60s', travelAdvisory: { tollInfo: {} } }] })).toThrow('não informou o preço');
  });
  it('preserva zeros omitidos e recusa rota ausente ou outra moeda', () => {
    expect(lerRotaGoogle({ routes: [{ duration: '0s' }] })).toEqual({ pedagio: 0, distanciaKm: 0, tempoMin: 0 });
    expect(() => lerRotaGoogle({})).toThrow();
    expect(() => lerRotaGoogle({ routes: [{ duration: '60s', travelAdvisory: { tollInfo: { estimatedPrice: [{ currencyCode: 'USD', units: '5' }] } } }] })).toThrow('BRL');
  });
});