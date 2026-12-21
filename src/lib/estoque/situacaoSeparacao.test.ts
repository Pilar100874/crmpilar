import { describe, expect, it } from 'vitest';
import { analisarSituacaoSeparacao, chaveSituacaoSeparacao } from './situacaoSeparacao';
import type { EstoqueEndereco, PedidoPicking } from './picking';

const pedido = (itens: Array<{ produtoId: string; nome?: string; quantidade: number; produzido?: boolean }>): PedidoPicking => ({ id: 'pedido1', rotulo: 'Pedido 1', itens: itens.map(item => ({ ...item, nome: item.nome ?? item.produtoId, codigo: null, unidade: 'UN' })) });
const estoque = (produtoId: string, quantidade: number): EstoqueEndereco => ({ localizacaoId: `local-${produtoId}`, setorId: 'deposito1', setor: 'Depósito 1', codigo: 'A01', produtoId, quantidade, x: 0, z: 0 });
const ler = (mapa: ReturnType<typeof analisarSituacaoSeparacao>, produtoId = 'p1') => mapa.get(chaveSituacaoSeparacao('pedido1', produtoId));

describe('situação dos itens da separação', () => {
  it('marca como totalmente disponível quando o estoque cobre o que falta', () => {
    const mapa = analisarSituacaoSeparacao({ pedidos: [pedido([{ produtoId: 'p1', nome: 'Produto', quantidade: 4 }])], coletas: [], estoque: [estoque('p1', 4)] });
    expect(ler(mapa)).toMatchObject({ situacao: 'em_estoque', doEstoque: 4, falta: 0 });
  });

  it('marca produção interna e traz a previsão quando a ordem cobre a falta', () => {
    const mapa = analisarSituacaoSeparacao({
      pedidos: [pedido([{ produtoId: 'p1', nome: 'Produto', quantidade: 6, produzido: true }])], coletas: [], estoque: [estoque('p1', 2)],
      producao: [{ id: 'op1', numero: 7, produtoId: 'p1', pedidoId: 'pedido1', quantidade: 4, dataPrevista: '2027-01-15' }],
    });
    expect(ler(mapa)).toMatchObject({ situacao: 'em_producao', doEstoque: 2, falta: 0, previsao: '2027-01-15' });
  });

  it('marca compra aguardando recebimento e traz a previsão', () => {
    const mapa = analisarSituacaoSeparacao({
      pedidos: [pedido([{ produtoId: 'p1', nome: 'Produto', quantidade: 5 }])], coletas: [], estoque: [],
      compras: [{ id: 'compra1', numero: 12, produtoId: 'p1', quantidade: 5, dataPrevista: '2027-02-10' }],
    });
    expect(ler(mapa)).toMatchObject({ situacao: 'comprado', previsao: '2027-02-10' });
  });

  it('marca sem estoque quando não há cobertura e considera só os depósitos escolhidos', () => {
    const mapa = analisarSituacaoSeparacao({
      pedidos: [pedido([{ produtoId: 'p1', nome: 'Produto', quantidade: 3 }])], coletas: [], estoque: [{ ...estoque('p1', 3), setorId: 'outro' }], depositos: ['deposito1'],
    });
    expect(ler(mapa)).toMatchObject({ situacao: 'sem_cobertura', falta: 3 });
  });
});
