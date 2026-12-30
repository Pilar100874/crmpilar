import { describe, expect, it } from 'vitest';
import { CONFIG_PADRAO, type DadosProducao, type OrdemProducao } from './dadosProducao';
import { ordensAGerar } from './geracaoOrdens';

const HOJE = '2026-12-28';
const ficha = { quantidade_base: 1, unidade_produto: 'un', unidade_id: 'u', materiais: [], etapas: [{ id: 'e', nome: 'Corte', opcoes: [{ id: 'o', maquina_id: 'm', capacidade_minuto: 1 }] }] };
const dados = (mais: Partial<DadosProducao> = {}): DadosProducao => ({
  config: CONFIG_PADRAO, ordens: [], maquinas: [{ id: 'm', nome: 'M', em_manutencao: false, unidade_id: 'u', limpeza_minutos: 0, limpeza_quando: 'fim_ordem' }], habilitados: [], operadores: [],
  unidades: [{ id: 'u', nome: 'Matriz' }], produzidos: [{ id: 'p', nome: 'Papel', codigo: null, unidade: 'un', ficha_producao: ficha }], materias: [], pedidos: [], compras: [], paradas: [], faltas: [],
  horasExtras: [], requisicoes: [], saldosUnidade: [], ...mais,
});
const pedido = (entrega: string | null = null) => ({ id: 'ped', criado: '2026-12-20T10:00:00', unidadeId: 'u', dataEntregaCliente: entrega, cliente: 'Cliente', itens: [{ produtoId: 'p', quantidade: 30 }] });
const ordem = (mais: Partial<OrdemProducao>): OrdemProducao => ({ id: 'o1', numero: 1, produto_id: 'p', quantidade: 10, quantidade_produzida: 0, quantidade_perda: 0, data_prevista: HOJE, data_necessaria: HOJE, status: 'aberta', orcamento_id: null, motivo: 'reposicao_estoque', motivo_detalhe: null, unidade_id: 'u', reposicao_unidade_id: 'u', sequencia: 1, maquina_id: null, observacoes: null, ...mais });

describe('ordens criadas sozinhas pelo planejamento', () => {
  it('não completa o estoque mínimo quando o encarregado reduziu a quantidade da ordem aberta', () => {
    const base = dados({ saldosUnidade: [{ produto_id: 'p', unidade_id: 'u', saldo: 0, estoque_minimo: 100 }], ordens: [ordem({ quantidade: 30 })] });
    expect(ordensAGerar(base, HOJE)).toMatchObject([{ reposicao_unidade_id: 'u', quantidade: 70 }]);
    expect(ordensAGerar({ ...base, ajustesItens: [{ item_id: 'o1', data_producao: HOJE, quantidade: 30 }] }, HOJE)).toEqual([]);
    // Só a data ajustada não é decisão de quantidade.
    expect(ordensAGerar({ ...base, ajustesItens: [{ item_id: 'o1', data_producao: HOJE, quantidade: null }] }, HOJE)).toHaveLength(1);
  });
  it('o piloto usa o limite configurado para reposição sem limitar ordens de pedidos', () => {
    const base = dados({ config: { ...CONFIG_PADRAO, reposicao_limite_percentual: 30 }, saldosUnidade: [{ produto_id: 'p', unidade_id: 'u', saldo: 50, estoque_minimo: 100 }] });
    expect(ordensAGerar(base, HOJE)).toEqual([]);
    expect(ordensAGerar({ ...base, config: { ...base.config, reposicao_limite_percentual: 70 } }, HOJE)).toMatchObject([{ reposicao_unidade_id: 'u', quantidade: 50 }]);
    expect(ordensAGerar({ ...base, pedidosAbertos: [pedido()], saldosAcabados: [] }, HOJE).filter(o => o.orcamento_id)).toMatchObject([{ orcamento_id: 'ped', quantidade: 30 }]);
  });
  it('cria a ordem do item de pedido que o estoque não cobre, com a data de entrega do cliente', () => {
    const [o, ...resto] = ordensAGerar(dados({ pedidosAbertos: [pedido('2027-01-08')], saldosAcabados: [{ produtoId: 'p', unidadeId: 'u', saldo: 12 }] }), HOJE);
    expect(resto).toHaveLength(0);
    expect(o).toMatchObject({ produto_id: 'p', orcamento_id: 'ped', reposicao_unidade_id: null, quantidade: 18, data: '2027-01-08', unidade_id: 'u', visto: 0 });
  });
  it('sem entrega combinada usa o prazo padrão contado da criação do pedido', () => {
    const [o] = ordensAGerar(dados({ pedidosAbertos: [pedido()], saldosAcabados: [] }), HOJE);
    expect(o.data).toBe('2026-12-30'); // 10 dias corridos depois de 20/12
  });
  it('cria a reposição de estoque mínimo em 7 dias, ou na data ajustada pelo encarregado, com a quantidade ajustada', () => {
    const base = dados({ saldosUnidade: [{ produto_id: 'p', unidade_id: 'u', saldo: 5, estoque_minimo: 30 }] });
    expect(ordensAGerar(base, HOJE)).toMatchObject([{ orcamento_id: null, reposicao_unidade_id: 'u', quantidade: 25, data: '2027-01-04' }]);
    expect(ordensAGerar({ ...base, ajustesItens: [{ item_id: 'necessidade:p:u', data_producao: '2027-01-15', quantidade: 40 }] }, HOJE)).toMatchObject([{ quantidade: 40, data: '2027-01-15' }]);
  });
  it('não pede de novo o que uma ordem aberta já cobre e informa quanto já estava aberto', () => {
    const base = dados({ saldosUnidade: [{ produto_id: 'p', unidade_id: 'u', saldo: 5, estoque_minimo: 30 }] });
    expect(ordensAGerar({ ...base, ordens: [ordem({ quantidade: 25 })] }, HOJE)).toEqual([]);
    expect(ordensAGerar({ ...base, ordens: [ordem({ quantidade: 10 })] }, HOJE)).toMatchObject([{ quantidade: 15, visto: 10 }]);
  });
  it('respeita as opções da configuração e não cria ordem de produto sem ficha de produção', () => {
    const base = dados({ pedidosAbertos: [pedido()], saldosAcabados: [], saldosUnidade: [{ produto_id: 'p', unidade_id: 'u', saldo: 0, estoque_minimo: 10 }] });
    expect(ordensAGerar({ ...base, config: { ...CONFIG_PADRAO, gerar_ordens_reposicao: false } }, HOJE).every(o => o.orcamento_id)).toBe(true);
    expect(ordensAGerar({ ...base, config: { ...CONFIG_PADRAO, gerar_ordens_pedidos: false } }, HOJE).every(o => !o.orcamento_id)).toBe(true);
    expect(ordensAGerar({ ...base, produzidos: [{ ...base.produzidos[0], ficha_producao: { quantidade_base: 1, materiais: [], etapas: [] } }] }, HOJE)).toEqual([]);
  });
  it('apontar parte da produção sem concluir a ordem não faz o sistema pedir de novo o que já foi produzido', () => {
    const repo = dados({ saldosUnidade: [{ produto_id: 'p', unidade_id: 'u', saldo: 5, estoque_minimo: 30 }], ordens: [ordem({ quantidade: 25, quantidade_produzida: 10 })] });
    expect(ordensAGerar(repo, HOJE)).toEqual([]);
    const doPedido = dados({ pedidosAbertos: [pedido()], saldosAcabados: [], ordens: [ordem({ quantidade: 30, quantidade_produzida: 12, orcamento_id: 'ped', motivo: 'pedido_cliente', reposicao_unidade_id: null })] });
    expect(ordensAGerar(doPedido, HOJE)).toEqual([]);
  });
  it('pedido vendido por uma unidade e produzido em outra não gera reposição a mais na unidade que vende', () => {
    // Filial "v" vende 30 (mínimo 10, saldo 10); a matriz "u" produz. A ordem do pedido cobre o que está prometido na filial.
    const base = dados({ unidades: [{ id: 'u', nome: 'Matriz' }, { id: 'v', nome: 'Filial' }], saldosUnidade: [{ produto_id: 'p', unidade_id: 'v', saldo: 10, estoque_minimo: 10 }],
      comprometidos: [{ produtoId: 'p', unidadeId: 'v', quantidade: 30, pedidos: 1 }], pedidos: [{ id: 'ped', cliente: 'Cliente', data_entrega_cliente: null, unidadeId: 'v' }],
      pedidosAbertos: [{ ...pedido(), unidadeId: 'v' }], saldosAcabados: [{ produtoId: 'p', unidadeId: 'v', saldo: 10 }] });
    const comOrdem = { ...base, ordens: [ordem({ quantidade: 30, orcamento_id: 'ped', motivo: 'pedido_cliente', reposicao_unidade_id: null, unidade_id: 'u' })] };
    expect(ordensAGerar(comOrdem, HOJE).filter(o => o.reposicao_unidade_id)).toEqual([]);
  });
});
