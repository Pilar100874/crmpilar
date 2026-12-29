import { describe, expect, it } from 'vitest';
import { CONFIG_PADRAO, montarEntrada, prazoPadrao, ajusteAutomatico, type DadosProducao, type OrdemProducao } from './dadosProducao';
import { planejar, sugerirAgrupamentos } from './planejamento';

const ordem = (id: string, motivo: string, prazo: string | null, sequencia: number): OrdemProducao => ({
  id, numero: sequencia, produto_id: id === 'reposicao' ? 'B' : 'A', quantidade: 100, quantidade_produzida: 0, quantidade_perda: 0,
  data_prevista: '2026-02-20', data_necessaria: prazo, created_at: '2026-01-01T12:00:00Z', status: 'aberta',
  orcamento_id: motivo === 'pedido_cliente' ? id : null, motivo, motivo_detalhe: null, unidade_id: null, reposicao_unidade_id: null,
  sequencia, maquina_id: null, observacoes: null,
});
const dados = (): DadosProducao => ({
  config: { ...CONFIG_PADRAO }, maquinas: [{ id: 'M', nome: 'M', em_manutencao: false, unidade_id: null, limpeza_minutos: 0, limpeza_quando: 'fim_ordem' }],
  habilitados: [], operadores: [], unidades: [], materias: [], compras: [], paradas: [], faltas: [], horasExtras: [], requisicoes: [], saldosUnidade: [], pedidos: [],
  produzidos: ['A', 'B'].map(id => ({ id, nome: id, codigo: null, unidade: 'un', ficha_producao: { quantidade_base: 1, unidade_produto: 'un', materiais: [], etapas: [{ id: 'e', nome: 'Corte', opcoes: [{ id: 'm', maquina_id: 'M', capacidade_minuto: 1, setup_minutos: 60 }] }] } })),
  ordens: [ordem('reposicao', 'reposicao_estoque', '2026-01-01', 1), ordem('tardio', 'pedido_cliente', '2026-01-20', 2), ordem('urgente', 'pedido_cliente', '2026-01-05', 3)],
});

describe('prioridade de pedidos e prazo padrão', () => {
  it('prioriza todos os pedidos sobre estoque mínimo e ordena os pedidos por entrega', () => {
    const e = montarEntrada(dados(), '2026-01-05');
    expect(e.ordens.map(o => o.id)).toEqual(['urgente', 'tardio', 'reposicao']);
    expect(planejar(e).ordens.map(o => o.id)).toEqual(['urgente', 'tardio', 'reposicao']);
  });
  it('simulação não coloca reposição antes de pedidos, mas permite simular prioridade entre pedidos', () => {
    const e = montarEntrada(dados(), '2026-01-05', ['reposicao', 'tardio', 'urgente'].map(id => ({ id, maquinaId: null })));
    expect(e.ordens.map(o => o.id)).toEqual(['tardio', 'urgente', 'reposicao']);
    expect(planejar({ ...e, ordens: [...e.ordens].reverse() }).ordens.map(o => o.id)).toEqual(['urgente', 'tardio', 'reposicao']);
  });
  it('agrupa pedidos do mesmo produto sem incluir a reposição e sem aumentar atrasos', () => {
    const d = dados();
    d.ordens = [ordem('p1', 'pedido_cliente', '2026-01-30', 1), ordem('p2', 'pedido_cliente', '2026-01-30', 2), ordem('p3', 'pedido_cliente', '2026-01-30', 3), ordem('reposicao', 'reposicao_estoque', '2026-01-30', 4)];
    d.ordens[1].produto_id = 'B';
    const e = montarEntrada(d, '2026-01-05');
    const [s] = sugerirAgrupamentos(e);
    expect(s.ordemIds).toEqual(['p1', 'p3']);
    expect(s.sequencia).toEqual(['p1', 'p3', 'p2', 'reposicao']);
    // A reposição de B já roda junto do pedido de B (nenhuma entrega em risco), então resta uma preparação a poupar.
    expect(e.ordens.map(o => o.id)).toEqual(['p1', 'p2', 'reposicao', 'p3']);
    expect(s.economiaMinutos).toBe(60);
  });
  it('mantém prioridades aprovadas e insere pedidos novos pelo prazo sem desfazer a aprovação', () => {
    const d = dados();
    d.ordens.forEach(o => { o.sequencia_aprovada = true; });
    expect(montarEntrada(d, '2026-01-05').ordens.map(o => o.id)).toEqual(['tardio', 'urgente', 'reposicao']);
    d.ordens.push(ordem('novo', 'pedido_cliente', '2026-01-10', 4));
    expect(montarEntrada(d, '2026-01-05').ordens.map(o => o.id)).toEqual(['novo', 'tardio', 'urgente', 'reposicao']);
  });
  it('usa 10 dias da criação do pedido e não adia o prazo quando a previsão é recalculada', () => {
    const d = dados(); d.ordens = [ordem('urgente', 'pedido_cliente', null, 1)];
    d.pedidos = [{ id: 'urgente', created_at: '2026-01-02T12:00:00Z', data_entrega_cliente: null, cliente: 'Cliente' }];
    expect(montarEntrada(d, '2026-01-05').ordens[0].dataNecessaria).toBe('2026-01-12');
    expect(montarEntrada(d, '2026-01-09').ordens[0].dataNecessaria).toBe('2026-01-12');
  });
  it('preserva a entrega do cliente e o prazo específico quando não há entrega no pedido', () => {
    const d = dados(); d.pedidos = [{ id: 'urgente', data_entrega_cliente: '2026-01-08', cliente: 'Cliente' }];
    expect(montarEntrada(d, '2026-01-05').ordens.find(o => o.id === 'urgente')?.dataNecessaria).toBe('2026-01-08');
    expect(montarEntrada(d, '2026-01-05').ordens.find(o => o.id === 'tardio')?.dataNecessaria).toBe('2026-01-20');
  });
  it('aceita prazo configurado e dias de trabalho', () => {
    expect(prazoPadrao({ ...CONFIG_PADRAO, prazo_padrao_dias: 3 }, '2026-01-09')).toBe('2026-01-12');
    expect(prazoPadrao({ ...CONFIG_PADRAO, prazo_padrao_dias: 3, prazo_dias_trabalho: true }, '2026-01-09')).toBe('2026-01-14');
  });
  it('piloto automático detecta a mudança de prioridade mesmo com previsões iguais', () => {
    const d = dados(); d.ordens.forEach(o => { o.data_prevista = '2026-01-05'; });
    const a = ajusteAutomatico(d, '2026-01-05');
    expect(a.mudou).toBe(true);
    expect(a.itens.map(o => o.id)).toEqual(['urgente', 'tardio', 'reposicao']);
  });
});