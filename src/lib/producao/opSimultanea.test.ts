import { describe, expect, it } from 'vitest';
import { CONFIG_PADRAO, montarEntrada, type DadosProducao, type OrdemProducao } from './dadosProducao';
import { maquinasSimultaneas, MOTIVO_QUALIDADE_MAQUINA, planejar } from './planejamento';
import { lerFicha } from './fichaProducao';
import { agendaProducao } from './agendaProducao';

const HOJE = '2026-01-05';
const ordem = (prazo: string, quantidade = 4000): OrdemProducao => ({
  id: 'p1', numero: 1, produto_id: 'A', quantidade, quantidade_produzida: 0, quantidade_perda: 0, data_prevista: null as any, data_necessaria: prazo,
  created_at: '2026-01-01T12:00:00Z', status: 'aberta', orcamento_id: 'p1', motivo: 'pedido_cliente', motivo_detalhe: null, unidade_id: null, reposicao_unidade_id: null,
  sequencia: 1, sequencia_aprovada: true, maquina_id: null, observacoes: null,
});
const dados = (prazo: string, maquinasFicha = ['M1', 'M2']): DadosProducao => ({
  config: { ...CONFIG_PADRAO }, maquinas: ['M1', 'M2'].map(id => ({ id, nome: id, em_manutencao: false, unidade_id: null, limpeza_minutos: 0, limpeza_quando: 'fim_ordem' as const })),
  habilitados: [], operadores: [], unidades: [], materias: [], compras: [], paradas: [], faltas: [], horasExtras: [], requisicoes: [], saldosUnidade: [],
  pedidos: [{ id: 'p1', cliente: 'Cliente', data_entrega_cliente: null }],
  produzidos: [{ id: 'A', nome: 'A', codigo: null, unidade: 'un', ficha_producao: { quantidade_base: 1, unidade_produto: 'un', materiais: [], etapas: [{ id: 'e', nome: 'Corte', opcoes: maquinasFicha.map(m => ({ id: 'o' + m, maquina_id: m, capacidade_minuto: 1, setup_minutos: 60 })) }] } }],
  ordens: [ordem(prazo)],
} as DadosProducao);
const plano = (d: DadosProducao) => { const e = montarEntrada(d, HOJE); return { e, o: planejar(e).ordens[0] }; };

describe('OP em mais de uma máquina ao mesmo tempo', () => {
  it('preserva o bloqueio de qualidade ao reler a ficha e impede dividir mesmo para antecipar', () => {
    const d = dados('2026-06-30');
    d.produzidos[0].ficha_producao = lerFicha({ ...(d.produzidos[0].ficha_producao as object), nao_dividir_entre_maquinas: true });
    expect(lerFicha(d.produzidos[0].ficha_producao).nao_dividir_entre_maquinas).toBe(true);
    const o = plano(d).o;
    expect(maquinasSimultaneas(o)).toEqual([]);
    expect(o.motivoNaoDistribuida).toBe(MOTIVO_QUALIDADE_MAQUINA);
    expect(o.fim).toBe(plano(dados('2026-06-30', ['M1'])).o.fim);
  });
  it('desmarcar o bloqueio permite novamente antecipar por divisão', () => {
    const d = dados('2026-06-30');
    d.produzidos[0].ficha_producao = lerFicha({ ...(d.produzidos[0].ficha_producao as object), nao_dividir_entre_maquinas: false });
    const o = plano(d).o;
    expect(maquinasSimultaneas(o)).toHaveLength(2);
    expect(o.motivoNaoDistribuida).toBeUndefined();
  });
  it('se cabe no turno a OP roda em uma máquina só, mesmo com entrega vencida', () => {
    const d = dados('2026-01-04'); d.ordens = [ordem('2026-01-04', 400)];
    const { o } = plano(d);
    expect(o.atrasoDias).toBeGreaterThan(0);
    expect(o.etapas).toHaveLength(1);
    expect(maquinasSimultaneas(o)).toEqual([]);
  });
  it('quando não cabe no turno divide mesmo com entrega futura e termina antes', () => {
    const sozinha = plano(dados('2026-06-30', ['M1'])).o.fim!;
    const { o, e } = plano(dados('2026-06-30'));
    expect(o.atrasoDias).toBe(0);
    expect(maquinasSimultaneas(o).sort()).toEqual(['M1', 'M2']);
    expect(o.etapas.reduce((t, x) => t + (x.quantidade ?? 0), 0)).toBe(4000);
    expect(o.fim! < sozinha).toBe(true);
    // A agenda mostra em cada máquina só a parte que cabe a ela.
    const total = agendaProducao(planejar(e), e).dias.flatMap(d => d.colaboradores.flatMap(c => c.itens)).reduce((t, i) => t + i.quantidade, 0);
    expect(total).toBe(4000);
  });
  it('não divide quando a ficha só tem uma máquina', () => {
    const { o } = plano(dados(HOJE, ['M1']));
    expect(o.atrasoDias).toBeGreaterThan(0);
    expect(maquinasSimultaneas(o)).toEqual([]);
  });
  it('considera o tempo já ocupado por outra OP no dia', () => {
    const d = dados('2026-06-30');
    d.ordens = [{ ...ordem('2026-06-30', 350), id: 'anterior', numero: 2, maquina_id: 'M1' }, ordem('2026-06-30', 600)];
    const e = montarEntrada(d, HOJE);
    const o = planejar(e).ordens.find(x => x.id === 'p1')!;
    expect(maquinasSimultaneas(o).sort()).toEqual(['M1', 'M2']);
    expect(o.etapas.reduce((total, etapa) => total + (etapa.quantidade ?? 0), 0)).toBe(600);
  });
  it('não divide se a segunda máquina não antecipa o término', () => {
    const d = dados('2026-06-30');
    const e = montarEntrada(d, HOJE);
    e.paradas = [{ maquinaId: 'M2', inicio: HOJE, retorno: '2026-06-01' }];
    expect(maquinasSimultaneas(planejar(e).ordens[0])).toEqual([]);
  });
});
