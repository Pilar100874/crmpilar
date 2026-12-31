import { describe, expect, it } from 'vitest';
import { validarObrigatoriosCadastroUsuario } from './usuariosCadastro';

const base = {
  nome: 'Maria',
  telefone: '',
  horaInicial: '08:00',
  horaFinal: '17:00',
  unidadeId: 'u1',
  grupoAcessoId: '',
  senha: '',
  editando: false,
  producao: true,
};

describe('obrigatórios do cadastro de usuário da produção', () => {
  it('aceita somente nome, jornada e unidade quando Produção está marcada', () => {
    expect(validarObrigatoriosCadastroUsuario(base)).toBeNull();
  });

  it('continua exigindo jornada e unidade para produção', () => {
    expect(validarObrigatoriosCadastroUsuario({ ...base, horaInicial: '' })).toBe('dados_basicos');
    expect(validarObrigatoriosCadastroUsuario({ ...base, unidadeId: '' })).toBe('unidade');
  });

  it('mantém WhatsApp, grupo e senha obrigatórios fora da produção', () => {
    expect(validarObrigatoriosCadastroUsuario({ ...base, producao: false })).toBe('dados_basicos');
    expect(validarObrigatoriosCadastroUsuario({ ...base, producao: false, telefone: '11999999999' })).toBe('grupo');
    expect(validarObrigatoriosCadastroUsuario({ ...base, producao: false, telefone: '11999999999', grupoAcessoId: 'g1' })).toBe('senha');
  });

  it('não exige nova senha ao editar um usuário comum', () => {
    expect(validarObrigatoriosCadastroUsuario({ ...base, producao: false, telefone: '11999999999', grupoAcessoId: 'g1', editando: true })).toBeNull();
  });
});
