export type ErroObrigatorioCadastroUsuario = 'dados_basicos' | 'unidade' | 'grupo' | 'senha' | null;

/** Regras de preenchimento do cadastro; produção pode ser apenas um registro de equipe, sem login. */
export function validarObrigatoriosCadastroUsuario(dados: {
  nome: string;
  telefone: string;
  horaInicial: string;
  horaFinal: string;
  unidadeId: string;
  grupoAcessoId: string;
  senha: string;
  editando: boolean;
  producao: boolean;
}): ErroObrigatorioCadastroUsuario {
  if (!dados.nome.trim() || (!dados.producao && !dados.telefone.trim()) || !dados.horaInicial || !dados.horaFinal) return 'dados_basicos';
  if (!dados.unidadeId) return 'unidade';
  if (!dados.producao && !dados.grupoAcessoId) return 'grupo';
  if (!dados.producao && !dados.editando && !dados.senha) return 'senha';
  return null;
}
