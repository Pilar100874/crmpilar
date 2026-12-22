import { describe, expect, it } from 'vitest';
import type { FichaProducao } from './fichaProducao';
import { compararPlanos, moverNaFila, planejar, sugerirAgrupamentos, sugerirHorasExtras, type EntradaPlano, type OrdemPlano } from './planejamento';
import { ajusteAutomatico, CONFIG_PADRAO, type DadosProducao } from './dadosProducao';
import { conciliarBobina, consumoTeorico, diasDoQuadro, quadroProducao, pendentesParaIniciar, requisicoesDaOrdem, rotuloMotivo, sugerirReposicao } from './chaoDeFabrica';

// 2026-01-05 é segunda-feira; turno de 8 h úteis (480 min); 1 unidade por minuto.
const ficha = (maquinas: string[], extra: Partial<{ setup: number; materiais: FichaProducao['materiais'] }> = {}): FichaProducao => ({
  quantidade_base: 1, unidade_produto: 'un', materiais: extra.materiais ?? [],
  etapas: [{ id: 'e1', nome: 'Corte', opcoes: maquinas.map(m => ({ id: 'o' + m, maquina_id: m, capacidade_minuto: 1, setup_minutos: extra.setup ?? 0 })) }],
});
const maquina = (id: string, mais: Partial<EntradaPlano['maquinas'][number]> = {}) => ({ id, nome: id, limpezaMinutos: 0, limpezaQuando: 'fim_ordem' as const, operadores: [], ...mais });
const ordem = (id: string, produtoId: string, quantidade: number, dataNecessaria: string, maquinaId?: string): OrdemPlano => ({ id, numero: Number(id.replace(/\D/g, '')) || 1, produtoId, quantidade, dataNecessaria, maquinaId });
const base = (mais: Partial<EntradaPlano>): EntradaPlano => ({
  hoje: '2026-01-05', calendario: { horaInicio: '08:00', horaFim: '17:00', intervaloMinutos: 60, diasSemana: [1, 2, 3, 4, 5] },
  maquinas: [maquina('M1')], ordens: [], fichas: { A: ficha(['M1']), B: ficha(['M1']) }, unidades: {}, saldos: {}, compras: [], paradas: [], faltas: [], horasExtras: [], ...mais,
});
const fim = (e: EntradaPlano, id: string) => planejar(e).ordens.find(o => o.id === id)!;

describe('planejamento da produção', () => {
  it('mostra quais pedidos atrasam antes de aprovar uma mudança de prioridade', () => {
    const e = base({ ordens: [ordem('o1', 'A', 480, '2026-01-05'), ordem('o2', 'B', 480, '2026-01-06'), ordem('o3', 'A', 480, '2026-01-09')] });
    const atual = planejar(e);
    expect(atual.ordens.map(o => o.fim)).toEqual(['2026-01-05', '2026-01-06', '2026-01-07']);
    const simulado = planejar({ ...e, ordens: moverNaFila(e.ordens, 'o3', 0) });
    const impacto = compararPlanos(atual, simulado);
    expect(impacto.novasAtrasadas.map(o => o.id)).toEqual(['o1', 'o2']);
    expect(impacto.ordens.find(o => o.id === 'o3')!.dias).toBe(-2);
  });

  it('pula fim de semana e soma a limpeza ao fim de cada ordem', () => {
    const e = base({ hoje: '2026-01-09', ordens: [ordem('o1', 'A', 480, '2026-01-20'), ordem('o2', 'A', 60, '2026-01-20')] });
    expect(fim(e, 'o2').fim).toBe('2026-01-12');
    const comLimpeza = { ...e, maquinas: [maquina('M1', { limpezaMinutos: 30 })] };
    expect(fim(comLimpeza, 'o1').fim).toBe('2026-01-12');
    expect(fim(comLimpeza, 'o1').etapas[0].limpeza).toBe(30);
  });

  it('remaneja para a máquina alternativa quando a máquina definida está parada com defeito', () => {
    const e = base({ maquinas: [maquina('M1'), maquina('M2')], fichas: { A: ficha(['M1', 'M2']) }, ordens: [ordem('o1', 'A', 100, '2026-01-05', 'M1')] });
    expect(fim(e, 'o1').etapas[0].maquinaId).toBe('M1');
    const parada = planejar({ ...e, paradas: [{ maquinaId: 'M1', inicio: '2026-01-05', retorno: null }] });
    expect(parada.ordens[0]).toMatchObject({ remanejada: true, fim: '2026-01-05' });
    expect(parada.ordens[0].etapas[0].maquinaId).toBe('M2');
    const semSaida = planejar({ ...e, fichas: { A: ficha(['M1']) }, paradas: [{ maquinaId: 'M1', inicio: '2026-01-05', retorno: null }] });
    expect(semSaida.ordens[0].bloqueio).toBe('sem_maquina');
  });

  it('prevê quebra por falta de funcionário e não quebra quando há outro operador habilitado', () => {
    const e = base({ maquinas: [maquina('M1', { operadores: ['ana'] })], ordens: [ordem('o1', 'A', 100, '2026-01-05')], faltas: [{ funcionarioId: 'ana', data: '2026-01-05' }] });
    const p = planejar(e);
    expect(p.ordens[0].fim).toBe('2026-01-06');
    expect(p.alertas).toContainEqual({ tipo: 'funcionario', ordemId: 'o1', maquinaId: 'M1', datas: ['2026-01-05'] });
    expect(fim({ ...e, maquinas: [maquina('M1', { operadores: ['ana', 'bia'] })] }, 'o1').fim).toBe('2026-01-05');
  });

  it('usa o insumo substituto disponível e, sem substituto, espera a compra chegar', () => {
    const materiais: FichaProducao['materiais'] = [{ id: 'g', nome: 'Bobina', opcoes: [{ id: 'p', produto_id: 'papel', quantidade: 2, unidade: 'kg' }, { id: 's', produto_id: 'papel2', quantidade: 3, unidade: 'kg' }] }];
    const e = base({ fichas: { A: ficha(['M1'], { materiais }) }, ordens: [ordem('o1', 'A', 100, '2026-01-05')], saldos: { papel: 50, papel2: 300 } });
    const p = planejar(e);
    expect(p.ordens[0].materiais[0]).toMatchObject({ produtoId: 'papel2', substitutoDe: 'papel', quantidade: 300 });
    const espera = planejar({ ...e, saldos: { papel: 50 }, compras: [{ produtoId: 'papel', quantidade: 500, data: '2026-01-07' }] });
    expect(espera.ordens[0]).toMatchObject({ inicio: '2026-01-07', atrasoDias: 2 });
    expect(espera.alertas).toContainEqual({ tipo: 'materia_prima', ordemId: 'o1', produtoId: 'papel', ate: '2026-01-07' });
    expect(planejar({ ...e, saldos: {} }).ordens[0].bloqueio).toBe('sem_materia');
  });

  it('sugere agrupar o mesmo produto só quando economiza setup sem atrasar ninguém', () => {
    const fichas = { A: ficha(['M1'], { setup: 60 }), B: ficha(['M1'], { setup: 60 }) };
    const e = base({ fichas, ordens: [ordem('o1', 'A', 100, '2026-01-30'), ordem('o2', 'B', 100, '2026-01-30'), ordem('o3', 'A', 100, '2026-01-30')] });
    const [s] = sugerirAgrupamentos(e);
    expect(s).toMatchObject({ tipo: 'produto', economiaMinutos: 60, sequencia: ['o1', 'o3', 'o2'] });
    const apertado = { ...e, ordens: [ordem('o1', 'A', 100, '2026-01-30'), ordem('o2', 'B', 250, '2026-01-05'), ordem('o3', 'A', 100, '2026-01-30')] };
    expect(sugerirAgrupamentos(apertado)).toEqual([]);
  });

  it('planeja a hora extra necessária para a ordem voltar ao prazo', () => {
    const e = base({ ordens: [ordem('o1', 'A', 600, '2026-01-05')] });
    expect(fim(e, 'o1').atrasoDias).toBe(1);
    const r = sugerirHorasExtras(e, { maxPorDiaMinutos: 120 });
    expect(r.extras).toEqual([{ maquinaId: 'M1', data: '2026-01-05', minutos: 120 }]);
    expect(r.plano.ordens[0].atrasoDias).toBe(0);
    expect(sugerirHorasExtras({ ...e, ordens: [ordem('o1', 'A', 5000, '2026-01-05')] }, { maxPorDiaMinutos: 120 }).semSolucao).toEqual(['o1']);
  });
});

describe('chão de fábrica', () => {
  it('sugere reposição quando saldo mais o que já está em produção fica abaixo do mínimo da unidade', () => {
    const saldos = [{ produtoId: 'A', unidadeId: 'u1', saldo: 120, minimo: 300 }, { produtoId: 'A', unidadeId: 'u2', saldo: 400, minimo: 300 }];
    expect(sugerirReposicao(saldos, [], { A: 50 })).toMatchObject([{ unidadeId: 'u1', sugerido: 200 }]);
    expect(sugerirReposicao(saldos, [{ produtoId: 'A', reposicaoUnidadeId: 'u1', restante: 180 }])).toEqual([]);
  });

  it('concilia a bobina: a perda real é o que a sobra pesada não explica', () => {
    const usos = [{ consumo: 250, perda: 18 }, { consumo: 300, perda: 12 }];
    expect(conciliarBobina(1000, usos)).toMatchObject({ saldoEstimado: 420, perdaOculta: null });
    expect(conciliarBobina(1000, usos, 380)).toMatchObject({ consumoReal: 620, perdaOculta: 40, perdaTotal: 70 });
  });

  it('calcula o consumo teórico do dia pela ficha', () => {
    const f = ficha(['M1'], { materiais: [{ id: 'g', nome: 'Bobina', opcoes: [{ id: 'p', produto_id: 'papel', quantidade: 250, unidade: 'g' }] }] });
    expect(consumoTeorico(f, 'papel', 1000, { papel: 'kg' })).toBe(250);
  });

  it('pede a matéria-prima com antecedência e só libera o início com tudo conferido', () => {
    const materiais: FichaProducao['materiais'] = [{ id: 'g', nome: 'Bobina', opcoes: [{ id: 'p', produto_id: 'papel', quantidade: 2, unidade: 'kg' }] }];
    const e = base({ hoje: '2026-01-05', fichas: { A: ficha(['M1'], { materiais }), B: ficha(['M1']) }, saldos: { papel: 9999 }, unidades: { papel: 'kg' }, ordens: [ordem('o1', 'B', 960, '2026-01-30'), ordem('o2', 'A', 100, '2026-01-30')] });
    const o2 = planejar(e).ordens[1];
    expect(o2.inicio).toBe('2026-01-07');
    expect(requisicoesDaOrdem(o2, 24, id => 'Extrusora ' + id, '2026-01-05')).toEqual([{ produtoId: 'papel', quantidade: 200, unidade: 'kg', necessarioEm: '2026-01-06', maquinaId: 'M1', localEntrega: 'Baia da Extrusora M1' }]);
    expect(pendentesParaIniciar([{ status: 'conferida' }, { status: 'entregue' }, { status: 'cancelada' }])).toHaveLength(1);
  });

  it('mostra o motivo da produção em cada ordem', () => {
    expect(rotuloMotivo({ motivo: 'pedido_cliente', pedido: 'A1B2C3D4', cliente: 'Construtora Alfa' })).toBe('Pedido A1B2C3D4 · Construtora Alfa');
    expect(rotuloMotivo({ motivo: 'reposicao_estoque', unidade: 'SP Embu' })).toBe('Reposição de estoque · SP Embu');
  });

  it('piloto automático: tira a ordem da máquina parada com defeito e atualiza a previsão', () => {
    const ficha2 = { quantidade_base: 1, unidade_produto: 'un', materiais: [], etapas: [{ id: 'e1', nome: 'Corte', opcoes: [{ id: 'a', maquina_id: 'M1', capacidade_minuto: 1 }, { id: 'b', maquina_id: 'M2', capacidade_minuto: 1 }] }] };
    const maq = (id: string) => ({ id, nome: id, em_manutencao: false, unidade_id: null, limpeza_minutos: 0, limpeza_quando: 'fim_ordem' as const });
    const d: DadosProducao = {
      config: { ...CONFIG_PADRAO, dias_semana: [0, 1, 2, 3, 4, 5, 6] }, maquinas: [maq('M1'), maq('M2')], habilitados: [], operadores: [], unidades: [], materias: [], pedidos: [], compras: [], faltas: [], horasExtras: [], requisicoes: [], saldosUnidade: [],
      produzidos: [{ id: 'A', nome: 'A', codigo: null, unidade: 'un', ficha_producao: ficha2 }],
      ordens: [{ id: 'o1', numero: 1, produto_id: 'A', quantidade: 100, quantidade_produzida: 0, quantidade_perda: 0, data_prevista: '2026-01-05', data_necessaria: '2026-01-05', status: 'aberta', orcamento_id: null, motivo: 'uso_interno', motivo_detalhe: null, unidade_id: null, reposicao_unidade_id: null, sequencia: 1, maquina_id: 'M1', observacoes: null }],
      paradas: [],
    };
    expect(ajusteAutomatico(d, '2026-01-05').mudou).toBe(false);
    const parada = ajusteAutomatico({ ...d, paradas: [{ id: 'p', maquina_id: 'M1', motivo: 'defeito', descricao: null, inicio: '2026-01-05T12:00:00Z', previsao_retorno: null }] }, '2026-01-05');
    expect(parada).toMatchObject({ mudou: true, remanejadas: 1, itens: [{ id: 'o1', maquina_id: 'M2', data_prevista: '2026-01-05' }] });
  });

  it('quadro da TV: mostra a ordem em cada dia que ela ocupa a máquina e a situação da matéria-prima no local', () => {
    const materiais: FichaProducao['materiais'] = [{ id: 'g', nome: 'Bobina', opcoes: [{ id: 'p', produto_id: 'papel', quantidade: 1, unidade: 'kg' }] }];
    const e = base({ hoje: '2026-01-09', fichas: { A: ficha(['M1'], { materiais }), B: ficha(['M1']) }, saldos: { papel: 700 }, unidades: { papel: 'kg' }, ordens: [ordem('o1', 'A', 700, '2026-01-30'), ordem('o2', 'B', 100, '2026-01-30')] });
    const dias = diasDoQuadro('2026-01-09', [1, 2, 3, 4, 5], 3);
    expect(dias).toEqual(['2026-01-09', '2026-01-12', '2026-01-13']);
    const quadro = quadroProducao(planejar(e).ordens, [], dias).M1;
    expect(quadro['2026-01-09'].map(i => i.numero)).toEqual([1]);
    expect(quadro['2026-01-12'].map(i => i.numero)).toEqual([1, 2]);
    expect(quadro['2026-01-13']).toBeUndefined();
    expect(quadro['2026-01-09'][0].materiais[0].situacao).toBe('nao_solicitada');
    const conferido = quadroProducao(planejar(e).ordens, [{ ordem_id: 'o1', produto_id: 'papel', status: 'conferida' }], dias).M1;
    expect(conferido['2026-01-09'][0].materiais[0].situacao).toBe('conferida');
    const semSaldo = quadroProducao(planejar({ ...e, saldos: {}, compras: [{ produtoId: 'papel', quantidade: 900, data: '2026-01-12' }] }).ordens, [], dias).M1;
    expect(semSaldo['2026-01-09']).toBeUndefined();
    expect(semSaldo['2026-01-12'][0].materiais[0]).toMatchObject({ situacao: 'nao_solicitada' });
  });
});


it('planejamento respeita exceção individual sem grupo e usa rendimento da máquina alternativa', () => {
  const f = ficha(['M1', 'M2'], { materiais: [{ id: 'g', nome: 'Papel', opcoes: [{ id: 'mp', produto_id: 'papel', quantidade: 1, unidade: 'kg' }] }] });
  f.etapas[0].opcoes[0].regras_materiais = [{ material_opcao_id: 'mp', permitida: false, simultaneos: 1 }];
  f.etapas[0].opcoes[1].regras_materiais = [{ material_opcao_id: 'mp', permitida: true, simultaneos: 1, capacidade_minuto: 2 }];
  const p = planejar(base({ maquinas: [maquina('M1'), maquina('M2')], fichas: { A: f }, saldos: { papel: 100 }, ordens: [ordem('o1', 'A', 100, '2026-01-05', 'M1')] }));
  expect(p.ordens[0]).toMatchObject({ bloqueio: null, remanejada: true });
  expect(p.ordens[0].etapas[0]).toMatchObject({ maquinaId: 'M2', minutos: 50 });
});
