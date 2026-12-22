import { describe, expect, it } from 'vitest';
import { normalizarClassificacaoProduto } from './classificacaoProduto';

describe('classificação de peças para manutenção', () => {
  const produto = { peca_manutencao: false, comercializavel: true, materia_prima: true, produzido: true, nome: 'Peça' };

  it('desmarca as três classificações ao marcar peça de manutenção, preservando os demais dados', () => {
    expect(normalizarClassificacaoProduto({ ...produto, peca_manutencao: true })).toEqual({
      ...produto, peca_manutencao: true, comercializavel: false, materia_prima: false, produzido: false,
    });
  });

  it.each(['comercializavel', 'materia_prima', 'produzido'] as const)('não permite reativar %s numa peça', campo => {
    const peca = normalizarClassificacaoProduto({ ...produto, peca_manutencao: true });
    expect(normalizarClassificacaoProduto({ ...peca, [campo]: true })[campo]).toBe(false);
  });

  it('mantém as classificações independentes dos produtos que não são peças', () => {
    expect(normalizarClassificacaoProduto(produto)).toEqual(produto);
  });

  it('não reativa automaticamente classificações ao desmarcar peça de manutenção', () => {
    const peca = normalizarClassificacaoProduto({ ...produto, peca_manutencao: true });
    expect(normalizarClassificacaoProduto({ ...peca, peca_manutencao: false })).toEqual({
      ...produto, peca_manutencao: false, comercializavel: false, materia_prima: false, produzido: false,
    });
  });
});