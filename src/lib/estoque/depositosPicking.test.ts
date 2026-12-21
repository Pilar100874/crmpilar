import { describe, expect, it } from 'vitest';
import { pedidoNosDepositos, recortarPicking } from './depositosPicking';
import { necessidades, alocarColetas, type PedidoPicking, type EstoqueEndereco } from './picking';
const pedidos: PedidoPicking[] = [{ id: 'pedido', rotulo: 'Pedido', itens: ['a', 'b'].map(produtoId => ({ produtoId, nome: produtoId, codigo: null, unidade: 'UN', quantidade: 10 })) }];
const estoque: EstoqueEndereco[] = ['a', 'b'].map((produtoId, i) => ({ produtoId, setorId: i ? 'industrial' : 'sl', setor: i ? 'Industrial' : 'SL', quantidade: 10, localizacaoId: produtoId, codigo: produtoId, x: i, z: 0 }));
describe('depósitos da separação', () => {
  it('lista somente pedidos que tenham produto em algum depósito escolhido', () => {
    const itens = [{ orcamento_id: 'pedido', produto_id: 'a', setor_id: 'sl' }];
    expect(pedidoNosDepositos('pedido', ['industrial'], itens)).toBe(false);
    expect(pedidoNosDepositos('pedido', ['industrial', 'sl'], itens)).toBe(true);
    expect(pedidoNosDepositos('outro', ['sl'], itens)).toBe(false);
    expect(pedidoNosDepositos('outro', [], itens)).toBe(true);
  });
  it('coleta só o depósito escolhido e informa o item externo sem tentar coletá-lo', () => {
    const recorte = recortarPicking(pedidos, [], estoque, ['sl']);
    const plano = alocarColetas(recorte.pedidos, [], recorte.estoque);
    expect(plano.paradas.map(p => p.setorId)).toEqual(['sl']);
    expect(plano.faltas).toEqual([]);
    expect(recorte.externos.map(i => i.produtoId)).toEqual(['b']);
  });
  it('concluir o depósito não conclui o pedido e preserva a pendência global', () => {
    const coletas = [{ pedidoId: 'pedido', produtoId: 'a', quantidade: 10 }];
    const recorte = recortarPicking(pedidos, coletas, estoque, ['sl']);
    expect(alocarColetas(recorte.pedidos, coletas, recorte.estoque).paradas).toEqual([]);
    expect(necessidades(pedidos, coletas)).toEqual([{ pedidoId: 'pedido', produtoId: 'b', quantidade: 10 }]);
    expect(necessidades(pedidos, [...coletas, { pedidoId: 'pedido', produtoId: 'b', quantidade: 10 }])).toEqual([]);
  });
  it('divide a mesma mercadoria entre depósitos sem alterar a quantidade pedida', () => {
    const repartido = [estoque[0], { ...estoque[0], setorId: 'industrial', localizacaoId: 'outro', quantidade: 6 }].map((e, i) => ({ ...e, quantidade: i ? 6 : 4 }));
    const recorte = recortarPicking([pedidos[0]], [], repartido, ['sl']);
    const plano = alocarColetas(recorte.pedidos, [], recorte.estoque);
    expect(plano.paradas[0].linhas[0].quantidade).toBe(4);
    expect(pedidos[0].itens[0].quantidade).toBe(10);
    expect(recorte.externos[0].produtoId).toBe('a');
  });
  it('sem filtro mantém a coleta de todos os depósitos', () => {
    const recorte = recortarPicking(pedidos, [], estoque, []);
    expect(alocarColetas(recorte.pedidos, [], recorte.estoque).paradas).toHaveLength(2);
    expect(recorte.externos).toEqual([]);
  });
  it('não usa o mesmo saldo local duas vezes para vários pedidos', () => {
    const lista = [pedidos[0], { ...pedidos[0], id: 'segundo' }];
    const repartido = [estoque[0], { ...estoque[0], setorId: 'industrial', localizacaoId: 'outro' }];
    const recorte = recortarPicking(lista, [], repartido, ['sl']);
    const plano = alocarColetas(recorte.pedidos, [], recorte.estoque);
    expect(plano.paradas.flatMap(p => p.linhas).filter(l => l.produtoId === 'a')).toEqual([{ pedidoId: 'pedido', produtoId: 'a', quantidade: 10 }]);
    expect(recorte.externos).toContainEqual({ pedidoId: 'segundo', produtoId: 'a', quantidade: 10 });
  });
});