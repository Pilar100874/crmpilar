import { describe, expect, it } from 'vitest';
import { aguardaProducao, analisarSituacaoSeparacao, chaveSituacaoSeparacao } from './situacaoSeparacao';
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

  it('item em produção trava a finalização até aparecer disponível; os demais itens do pedido seguem livres', () => {
    const itens = [{ produtoId: 'p1', nome: 'Produzido', quantidade: 6, produzido: true }, { produtoId: 'p2', nome: 'Revenda', quantidade: 4 }];
    const ordem = { id: 'op1', numero: 7, produtoId: 'p1', pedidoId: 'pedido1', quantidade: 4, dataPrevista: '2027-01-15' };
    const antes = analisarSituacaoSeparacao({ pedidos: [pedido(itens)], coletas: [], estoque: [estoque('p1', 2), estoque('p2', 4)], producao: [ordem] });
    expect(aguardaProducao(ler(antes, 'p1'), true)).toBe(true);
    expect(aguardaProducao(ler(antes, 'p2'), false)).toBe(false);
    // Produced item without any open production order is still waiting for production.
    const semOrdem = analisarSituacaoSeparacao({ pedidos: [pedido(itens)], coletas: [], estoque: [estoque('p2', 4)] });
    expect(aguardaProducao(ler(semOrdem, 'p1'), true)).toBe(true);
    // Once production puts the material in the addresses, the item is free again.
    const depois = analisarSituacaoSeparacao({ pedidos: [pedido(itens)], coletas: [], estoque: [estoque('p1', 6), estoque('p2', 4)], producao: [ordem] });
    expect(aguardaProducao(ler(depois, 'p1'), true)).toBe(false);
  });
});
