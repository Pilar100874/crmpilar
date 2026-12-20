import { describe, expect, it } from 'vitest';
import { validarLocalCancelamento } from './cancelamentoSeparacao';
import { descreverEtapa } from './travasSeparacao';

describe('cancelamento com local obrigatório', () => {
  it('recusa local vazio ou só espaços', () => {
    expect(validarLocalCancelamento('')).toBe('Informe onde os produtos foram colocados.');
    expect(validarLocalCancelamento('   ')).toBe('Informe onde os produtos foram colocados.');
    expect(validarLocalCancelamento('\n\t\r')).toBe('Informe onde os produtos foram colocados.');
  });
  it('aceita o local descrito e limita o tamanho do registro', () => {
    expect(validarLocalCancelamento('Depósito SL, vaga F02: caixas e sacos')).toBeNull();
    expect(validarLocalCancelamento('x'.repeat(501))).toBe('Descreva o local em até 500 caracteres.');
  });
  it('histórico mostra local e quem cancelou, inclusive vários destinos', () => {
    expect(descreverEtapa({ etapa:'cancelamento',usuario_id:'u',created_at:'',detalhes:{local_material:'Caixas em F02; sacos em F03'} },new Map([['u','Ana']])))
      .toBe('Ana cancelou a separação, embalagens e paletes; local informado do material: Caixas em F02; sacos em F03');
  });
});