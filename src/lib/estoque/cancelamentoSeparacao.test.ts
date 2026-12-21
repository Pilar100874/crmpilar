import { describe, expect, it } from 'vitest';
import { validarLocalCancelamento } from './cancelamentoSeparacao';
import { descreverEtapa } from './travasSeparacao';

describe('cancelamento com local obrigatório', () => {
  const locais = [{id:'vaga-1',deposito:'SL',codigo:'CHÃO · F02'}];
  it('recusa seleção vazia, texto livre e posição fora da lista', () => {
    for (const local of ['', '   ', 'Depósito SL, vaga F02', 'outra-vaga']) {
      expect(validarLocalCancelamento(local,locais)).toBe('Escolha uma posição de separação de um depósito.');
    }
  });
  it('aceita somente a posição cadastrada, inclusive quando ocupada', () => {
    expect(validarLocalCancelamento('vaga-1',locais)).toBeNull();
    expect(validarLocalCancelamento('vaga-1',[])).toBe('Escolha uma posição de separação de um depósito.');
  });
  it('histórico mostra local e quem cancelou, inclusive vários destinos', () => {
    expect(descreverEtapa({ etapa:'cancelamento',usuario_id:'u',created_at:'',detalhes:{local_material:'Caixas em F02; sacos em F03'} },new Map([['u','Ana']])))
      .toBe('Ana cancelou a separação, embalagens e paletes; local informado do material: Caixas em F02; sacos em F03');
  });
});