import { describe, expect, it } from 'vitest';
import { GRUPO_ALL, grupoValido } from './grupoFilter';

describe('filtro de unidade do rastreamento', () => {
  const unidades = [{ id: 'embu', nome: 'SP Embu' }, { id: 'pr', nome: 'PR' }];
  it('mantém a unidade que está na relação', () => {
    expect(grupoValido('embu', unidades)).toBe('embu');
  });
  it('troca por "todas" a unidade que não está na relação', () => {
    expect(grupoValido('outra-empresa', unidades)).toBe(GRUPO_ALL);
  });
  it('não mexe no filtro enquanto a relação ainda não carregou', () => {
    expect(grupoValido('embu', [])).toBe('embu');
    expect(grupoValido('', [])).toBe(GRUPO_ALL);
  });
});
