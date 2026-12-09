import { describe, expect, it } from 'vitest';
import { lerPracasTollGuru, mensagemErroTollGuru } from '../../supabase/functions/calcular-pedagio/tollguru';

describe('praças de pedágio do TollGuru', () => {
  it('lê nome, rodovia, valor e posição de cada praça', () => {
    const rota = { tolls: [
      { name: 'Praça Sorocaba', road: 'SP-280', lat: -23.4, lng: -47.3, tagCost: 21.6, cashCost: 22 },
      { name: 'Praça Itu', lat: -23.2, lng: -47.2, cashCost: 15 },
    ] };
    expect(lerPracasTollGuru(rota, 'ida')).toEqual([
      { nome: 'Praça Sorocaba', rodovia: 'SP-280', lat: -23.4, lng: -47.3, valor: 21.6, sentido: 'ida' },
      { nome: 'Praça Itu', rodovia: null, lat: -23.2, lng: -47.2, valor: 15, sentido: 'ida' },
    ]);
  });

  it('usa o ponto de saída quando a praça é de tíquete', () => {
    const rota = { tolls: [{ tagCost: 30, start: { lat: -22, lng: -47, name: 'Entrada' }, end: { lat: -21, lng: -46, name: 'Saída' } }] };
    expect(lerPracasTollGuru(rota, 'volta')).toEqual([
      { nome: 'Saída', rodovia: null, lat: -21, lng: -46, valor: 30, sentido: 'volta' },
    ]);
  });

  it('ignora praça sem coordenada e rota sem lista', () => {
    expect(lerPracasTollGuru({ tolls: [{ name: 'Sem ponto', tagCost: 10 }] }, 'ida')).toEqual([]);
    expect(lerPracasTollGuru({}, 'ida')).toEqual([]);
    expect(lerPracasTollGuru(null, 'ida')).toEqual([]);
  });

  it('explica a conta sem assinatura ativa', () => {
    expect(mensagemErroTollGuru(403, { message: 'Request denied. No active subscription found' })).toMatch(/sem assinatura ativa/);
    expect(mensagemErroTollGuru(401, { message: 'Invalid key' })).toMatch(/recusou a chave/);
  });
});
