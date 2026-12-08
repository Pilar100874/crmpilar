import { describe, expect, it } from 'vitest';
import { conhecimentoMaquinaValido, podeRemoverConhecimento } from './conhecimentoMaquina';

describe('conhecimento obrigatório da máquina', () => {
  it('exige um usuário cadastrado', () => {
    expect(conhecimentoMaquinaValido('', 'iniciante')).toBe(false);
    expect(conhecimentoMaquinaValido('usuario-1', 'iniciante')).toBe(true);
  });
  it('exige um grau de conhecimento válido', () => {
    expect(conhecimentoMaquinaValido('usuario-1', '')).toBe(false);
    expect(conhecimentoMaquinaValido('usuario-1', 'invalido')).toBe(false);
    expect(conhecimentoMaquinaValido('usuario-1', 'avancado')).toBe(true);
  });
  it('preserva pelo menos um usuário com conhecimento', () => {
    expect(podeRemoverConhecimento(1)).toBe(false);
    expect(podeRemoverConhecimento(2)).toBe(true);
  });
});