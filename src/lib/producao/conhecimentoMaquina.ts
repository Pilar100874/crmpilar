import { grausConhecimento } from './regrasProduto';

export function conhecimentoMaquinaValido(usuarioId: string, grau: string): boolean {
  return usuarioId.trim().length > 0 && grausConhecimento.some(g => g.valor === grau);
}

export function podeRemoverConhecimento(quantidadeVinculos: number): boolean {
  return quantidadeVinculos > 1;
}