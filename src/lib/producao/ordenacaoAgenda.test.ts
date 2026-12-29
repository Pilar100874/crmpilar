import { describe, expect, it } from 'vitest';
import type { LinhaAgenda } from './linhasAgenda';
import { ordenarLinhasAgenda } from './ordenacaoAgenda';

const linha = (id: string, solicitada: string, fim: string | null, reposicao = false): LinhaAgenda => ({
  id, produtoId: 'p', cliente: id, reposicao, quantidade: 1, numero: 1, posicao: 1, materiais: [],
  plano: { id, numero: 1, produtoId: 'p', dataNecessaria: solicitada, inicio: null, fim, atrasoDias: 0, bloqueio: null, etapas: [], materiais: [], remanejada: false },
});
const ids = (linhas: LinhaAgenda[]) => linhas.map(l => l.id);

describe('ordenação visual de O que produzir', () => {
  it('ordena pela data de solicitação e deixa itens sem data por último', () => {
    const linhas = [linha('a', '2027-01-12', '2027-01-15'), linha('b', '2027-01-08', '2027-01-20'), linha('c', '2027-01-09', null)];
    expect(ids(ordenarLinhasAgenda(linhas, 'solicitacao', '2027-01-01'))).toEqual(['b', 'c', 'a']);
  });
  it('ordena pelo término provável e deixa itens sem previsão por último', () => {
    const linhas = [linha('a', '2027-01-12', '2027-01-15'), linha('b', '2027-01-08', '2027-01-20'), linha('c', '2027-01-09', null)];
    expect(ids(ordenarLinhasAgenda(linhas, 'termino', '2027-01-01'))).toEqual(['a', 'b', 'c']);
  });
  it('coloca primeiro os atrasados, do mais antigo ao mais recente', () => {
    const linhas = [linha('a', '2027-01-08', null), linha('b', '2027-01-05', null), linha('c', '2027-01-20', null)];
    expect(ids(ordenarLinhasAgenda(linhas, 'atrasado', '2027-01-10'))).toEqual(['b', 'a', 'c']);
  });
  it('preserva pedidos antes das reposições e mantém a sequência atual sem ordenação', () => {
    const linhas = [linha('pedido', '2027-01-12', null), linha('reposicao', '2027-01-01', null, true)];
    expect(ids(ordenarLinhasAgenda(linhas, 'solicitacao', '2027-01-10'))).toEqual(['pedido', 'reposicao']);
    expect(ordenarLinhasAgenda(linhas, 'fila', '2027-01-10')).toBe(linhas);
  });
});
