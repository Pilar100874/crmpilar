import { describe, expect, it } from 'vitest';
import type { FichaProducao } from './fichaProducao';
import { planejar, type EntradaPlano, type OrdemPlano } from './planejamento';
import { agendaProducao, cicloDoDia, horarioDoDia } from './agendaProducao';

// 2026-01-05 é segunda-feira; turno 08:00–17:00 com 60 min de pausa (480 min); 1 unidade por minuto; 1 bobina por unidade.
const ficha: FichaProducao = {
  quantidade_base: 1, unidade_produto: 'un',
  materiais: [{ id: 'g', nome: 'Bobina', opcoes: [{ id: 'b', produto_id: 'BOB', quantidade: 1, unidade: 'un' }] }],
  etapas: [{ id: 'e', nome: 'Rebobinar', opcoes: [{ id: 'o', maquina_id: 'M1', capacidade_minuto: 1, operadores_necessarios: 2 }] }],
};
const ordem = (id: string, quantidade: number, dataNecessaria: string, mais: Partial<OrdemPlano> = {}): OrdemPlano => ({ id, numero: Number(id.slice(1)), produtoId: 'A', quantidade, dataNecessaria, ...mais });
const entrada = (mais: Partial<EntradaPlano> = {}): EntradaPlano => ({
  hoje: '2026-01-05', calendario: { horaInicio: '08:00', horaFim: '17:00', intervaloMinutos: 60, diasSemana: [1, 2, 3, 4, 5] },
  maquinas: [{ id: 'M1', nome: 'M1', limpezaMinutos: 0, limpezaQuando: 'fim_ordem', operadores: ['ana', 'bia', 'caio'] }], fichas: { A: ficha }, unidades: { BOB: 'un' },
  ordens: [ordem('o1', 120, '2026-01-05'), ordem('o2', 600, '2026-01-09')], saldos: { BOB: 1000 }, compras: [], paradas: [], faltas: [], horasExtras: [], ...mais,
});
const agenda = (mais: Partial<EntradaPlano> = {}) => { const e = entrada(mais); return agendaProducao(planejar(e), e); };

describe('agenda de produção', () => {
  it('dá o horário de cada item e pula a pausa no meio do turno', () => {
    const [hoje] = agenda().dias, itens = hoje.colaboradores.flatMap(c => c.itens);
    expect(itens.map(i => [i.numero, i.inicio, i.fim])).toEqual([[1, '08:00', '10:00'], [2, '10:00', '17:00']]);
    const c = entrada().calendario;
    expect([horarioDoDia(c, '2026-01-05', 240, true), horarioDoDia(c, '2026-01-05', 240)]).toEqual(['12:00', '13:00']);
  });
  it('divide a ordem que não cabe no dia e diz quanto produzir em cada dia', () => {
    const dias = agenda().dias, o2 = dias.flatMap(d => d.colaboradores.flatMap(c => c.itens)).filter(i => i.numero === 2);
    expect(o2.map(i => [i.dia, i.quantidade, i.total, i.parte, i.partes])).toEqual([['2026-01-05', 360, 600, 1, 2], ['2026-01-06', 240, 600, 2, 2]]);
  });
  it('calcula a matéria-prima do dia com o saldo que sobra para o seguinte', () => {
    const o2 = agenda().dias.flatMap(d => d.colaboradores.flatMap(c => c.itens)).filter(i => i.numero === 2);
    // A ordem 1 usa 120 das 1000; a ordem 2 chega com 880, usa 360 no primeiro dia e 240 no segundo.
    expect(o2.map(i => i.materiais[0])).toEqual([
      { produtoId: 'BOB', unidade: 'un', necessario: 360, disponivel: 880, sobra: 520 },
      { produtoId: 'BOB', unidade: 'un', necessario: 240, disponivel: 520, sobra: 280 },
    ]);
  });
  it('agrupa por responsável, mantém a equipe da máquina no dia e não escala quem faltou', () => {
    const [hoje] = agenda({ faltas: [{ funcionarioId: 'ana', data: '2026-01-05' }] }).dias;
    expect(hoje.colaboradores.map(c => [c.id, c.itens.map(i => i.equipe)])).toEqual([['bia', [['bia', 'caio'], ['bia', 'caio']]]]);
  });
  it('avisa quantas pessoas faltam e separa o que ficou sem agenda', () => {
    const a = agenda({ maquinas: [{ id: 'M1', nome: 'M1', limpezaMinutos: 0, limpezaQuando: 'fim_ordem', operadores: ['ana', 'bia'] }], faltas: [{ funcionarioId: 'ana', data: '2026-01-05' }], saldos: { BOB: 120 } });
    expect(a.semAgenda.map(o => o.numero)).toEqual([2]);
    expect(a.dias.every(d => d.dia !== '2026-01-05')).toBe(true); // sem as duas pessoas a máquina não roda hoje
    expect(agenda({ maquinas: [{ id: 'M1', nome: 'M1', limpezaMinutos: 0, limpezaQuando: 'fim_ordem', operadores: [] }] }).dias[0].colaboradores[0].id).toBeNull();
  });
  it('não coloca a mesma pessoa em duas máquinas ao mesmo tempo', () => {
    const f2: FichaProducao = { ...ficha, etapas: [{ id: 'e', nome: 'Cortar', opcoes: [{ id: 'o', maquina_id: 'M2', capacidade_minuto: 1 }] }] };
    const umaPessoa: FichaProducao = { ...ficha, etapas: [{ id: 'e', nome: 'Rebobinar', opcoes: [{ id: 'o', maquina_id: 'M1', capacidade_minuto: 1 }] }] };
    const maquina = (id: string) => ({ id, nome: id, limpezaMinutos: 0, limpezaQuando: 'fim_ordem' as const, operadores: ['ana'] });
    const [hoje] = agenda({ maquinas: [maquina('M1'), maquina('M2')], fichas: { A: umaPessoa, B: f2 }, ordens: [ordem('o1', 120, '2026-01-05'), { ...ordem('o2', 120, '2026-01-05'), produtoId: 'B' }] }).dias;
    expect(hoje.colaboradores.map(c => [c.id, c.itens.map(i => [i.maquinaId, i.faltamPessoas])])).toEqual([['ana', [['M1', 0]]], [null, [['M2', 1]]]]);
  });
  it('informa quando terminam os pedidos de clientes e a fila inteira', () => {
    const a = agenda({ ordens: [ordem('o1', 120, '2026-01-05', { prioridadePedido: true }), ordem('o2', 600, '2026-01-09')] });
    expect([a.terminaPedidos, a.terminaTudo, a.ordensPedido, a.ordensDemais]).toEqual(['2026-01-05', '2026-01-06', 1, 1]);
  });
  it('separa o ciclo do item em preparação, produção com trocas de bobina e limpeza, com horário', () => {
    // 20 min de preparação antes de rodar e 30 min de limpeza ao fim da ordem.
    const comCiclo: FichaProducao = { ...ficha,
      etapas: [{ id: 'e', nome: 'Rebobinar', opcoes: [{ id: 'o', maquina_id: 'M1', capacidade_minuto: 1, setup_minutos: 20 }] }] };
    const e = entrada({ fichas: { A: comCiclo }, ordens: [ordem('o1', 120, '2026-01-05')], maquinas: [{ id: 'M1', nome: 'M1', limpezaMinutos: 30, limpezaQuando: 'fim_ordem', operadores: ['ana'] }] });
    const a = agendaProducao(planejar(e), e), [item] = a.dias[0].colaboradores[0].itens;
    expect(item.fila).toBe(1);
    expect(item.fases.reduce((s, f) => s + f.minutos, 0)).toBe(item.minutos);
    expect(item.fases[item.fases.length - 1]).toEqual({ tipo: 'limpeza', inicio: horarioDoDia(e.calendario, '2026-01-05', item.minutos - 30), fim: item.fim, minutos: 30 });
    expect(item.fases.map(f => [f.tipo, f.inicio, f.fim, f.minutos])).toEqual([['preparacao', '08:00', '08:20', 20], ['producao', '08:20', '10:20', 120], ['limpeza', '10:20', '10:50', 30]]);
    expect(cicloDoDia(a, e, '2026-01-05').tempos.limpeza).toBe(30);
  });
  it('lê o ciclo do dia por máquina, pessoas e matéria-prima', () => {
    const e = entrada({ faltas: [{ funcionarioId: 'caio', data: '2026-01-05' }], compras: [{ produtoId: 'BOB', quantidade: 50, data: '2026-01-06', numero: 7 }] });
    const a = agendaProducao(planejar(e), e), hoje = cicloDoDia(a, e, '2026-01-05', [{ ordem_id: 'o1', produto_id: 'BOB', status: 'conferida' }]), amanha = cicloDoDia(a, e, '2026-01-06');
    expect(hoje.maquinas.map(m => [m.maquinaId, m.itens.map(i => i.numero), m.minutos, m.capacidade])).toEqual([['M1', [1, 2], 480, 480]]);
    expect(hoje.pessoas.map(p => [p.id, p.minutos, p.itens.map(x => x.responsavel)])).toEqual([['ana', 480, [true, true]], ['bia', 480, [false, false]]]);
    expect([hoje.ausentes, hoje.livres]).toEqual([['caio'], []]);
    // 1000 em estoque; o dia usa 120 + 360; a ordem 2 ainda não foi solicitada, então é a situação que vale.
    expect(hoje.materiais).toEqual([{ produtoId: 'BOB', unidade: 'un', saldoInicio: 1000, consumo: 480, sobra: 520, situacao: 'nao_solicitada', ordens: [1, 2], chegadas: [] }]);
    // No dia seguinte chegam 50 da compra: 520 + 50 no início, menos 240.
    expect(amanha.materiais[0]).toMatchObject({ saldoInicio: 570, consumo: 240, sobra: 330, chegadas: [{ quantidade: 50, numero: 7 }] });
    expect(amanha.livres).toEqual(['caio']);
    expect(cicloDoDia(a, e, '2026-01-05', [], new Set(['M2'])).itens).toEqual([]);
  });
  it('marca a matéria-prima que não cobre o dia e a máquina parada', () => {
    const e = entrada({ ordens: [ordem('o1', 120, '2026-01-05')], saldos: { BOB: 500 }, paradas: [{ maquinaId: 'M9', inicio: '2026-01-05', retorno: null }] });
    const a = agendaProducao(planejar(e), e);
    a.dias[0].colaboradores[0].itens[0].materiais[0].disponivel = 100;
    const c = cicloDoDia(a, e, '2026-01-05');
    expect([c.materiais[0].situacao, c.materiais[0].sobra, c.paradas]).toEqual(['sem_saldo', -20, ['M9']]);
  });
});


describe('ajudantes automáticos da produção', () => {
  const comApoio: FichaProducao = { ...ficha, unidade_id: 'u', funcionarios_extras: [{ id: 'apoio', quantidade: 1, servico: 'Embalar' }] };
  const auxiliares = ['ajuda', 'reserva'].map(id => ({ id, nome: id, unidade_id: 'u', setor_produtivo: true, operador_maquina: false }));
  it('o auxiliar escolhido substitui a sugestão sem adicionar outra pessoa à vaga', () => {
    const e = entrada({ fichas: { A: comApoio }, funcionarios: auxiliares, escala: [{ data: '2026-01-05', funcionarioId: 'reserva', maquinaId: 'M1', papel: 'extra' }] });
    const itens = agendaProducao(planejar(e), e).dias[0].colaboradores.flatMap(c => c.itens);
    expect(itens.every(i => i.apoios?.length === 1 && i.apoios[0].id === 'reserva' && i.apoios[0].servico === 'Embalar')).toBe(true);
    expect(itens.every(i => i.faltamAjudantes === 0)).toBe(true);
  });
  it('mantém o mesmo apoio com o operador do início ao fim, inclusive no dia seguinte', () => {
    const e = entrada({ fichas: { A: comApoio }, funcionarios: auxiliares });
    const itens = agendaProducao(planejar(e), e).dias.flatMap(d => d.colaboradores.flatMap(c => c.itens));
    expect(itens).toHaveLength(3);
    expect(itens.map(i => i.apoios?.map(a => a.id))).toEqual([['ajuda'], ['ajuda'], ['ajuda']]);
  });
  it('troca o apoio quando o parceiro falta, sem deixar a equipe descoberta', () => {
    const e = entrada({ fichas: { A: comApoio }, funcionarios: auxiliares, faltas: [{ funcionarioId: 'ajuda', data: '2026-01-06' }] });
    const dias = agendaProducao(planejar(e), e).dias;
    expect(dias.map(d => d.colaboradores.flatMap(c => c.itens).map(i => i.apoios?.[0].id))).toEqual([['ajuda', 'ajuda'], ['reserva']]);
    expect(dias.flatMap(d => d.colaboradores.flatMap(c => c.itens)).every(i => i.faltamAjudantes === 0)).toBe(true);
  });
  it('concentra trabalhos consecutivos no apoio disponível em vez de alternar pessoas livres', () => {
    const f = (m: string): FichaProducao => ({ ...comApoio, etapas: [{ id: 'e', nome: 'Corte', opcoes: [{ id: m, maquina_id: m, capacidade_minuto: 1 }] }] });
    const e = entrada({ funcionarios: auxiliares, fichas: { A: f('M1'), B: f('M2') }, maquinas: ['M1', 'M2'].map(id => ({ id, nome: id, limpezaMinutos: 0, limpezaQuando: 'fim_ordem' as const, operadores: [id] })), ordens: [ordem('o1', 120, '2026-01-05'), { ...ordem('o2', 120, '2026-01-05'), produtoId: 'B' }] });
    const plano = planejar(e);
    // The second machine starts only after the first job ends: one helper can cover both.
    plano.ordens[1].etapas[0].fatias![0].inicio = 120;
    const itens = agendaProducao(plano, e).dias[0].colaboradores.flatMap(c => c.itens);
    expect(itens.map(i => i.apoios?.[0].id)).toEqual(['ajuda', 'ajuda']);
  });
  it('mantém cada parceria em máquinas simultâneas sem sobrepor o apoio', () => {
    const f = (m: string): FichaProducao => ({ ...comApoio, etapas: [{ id: 'e', nome: 'Corte', opcoes: [{ id: m, maquina_id: m, capacidade_minuto: 1 }] }] });
    const e = entrada({ funcionarios: auxiliares, fichas: { A: f('M1'), B: f('M2') }, maquinas: ['M1', 'M2'].map(id => ({ id, nome: id, limpezaMinutos: 0, limpezaQuando: 'fim_ordem' as const, operadores: [id] })), ordens: [ordem('o1', 60, '2026-01-05'), { ...ordem('o2', 120, '2026-01-05'), produtoId: 'B' }, ordem('o3', 180, '2026-01-05')] });
    const itens = agendaProducao(planejar(e), e).dias[0].colaboradores.flatMap(c => c.itens).sort((a, b) => a.numero - b.numero);
    expect(itens.map(i => i.apoios?.[0].id)).toEqual(['ajuda', 'reserva', 'ajuda']);
    expect(itens.every(i => i.faltamAjudantes === 0)).toBe(true);
  });
  it('o apoio acompanha o mesmo operador ao mudar de máquina antes de considerar a carga', () => {
    const f = (m: string): FichaProducao => ({ ...comApoio, etapas: [{ id: 'e', nome: 'Corte', opcoes: [{ id: m, maquina_id: m, capacidade_minuto: 1 }] }] });
    const e = entrada({ funcionarios: auxiliares, fichas: { A: f('M1'), B: f('M2'), C: f('M3') }, maquinas: ['M1', 'M2', 'M3'].map(id => ({ id, nome: id, limpezaMinutos: 0, limpezaQuando: 'fim_ordem' as const, operadores: [id === 'M2' ? 'bia' : 'ana'] })), ordens: [ordem('o1', 60, '2026-01-05'), { ...ordem('o2', 120, '2026-01-05'), produtoId: 'B' }, { ...ordem('o3', 60, '2026-01-05'), produtoId: 'C' }] });
    const plano = planejar(e);
    plano.ordens.find(o => o.id === 'o3')!.etapas[0].fatias![0].inicio = 120;
    const itens = agendaProducao(plano, e).dias[0].colaboradores.flatMap(c => c.itens).sort((a, b) => a.numero - b.numero);
    expect(itens.map(i => [i.equipe[0], i.maquinaId, i.apoios?.[0].id])).toEqual([['ana', 'M1', 'ajuda'], ['bia', 'M2', 'reserva'], ['ana', 'M3', 'ajuda']]);
  });
  it('escolhe ajudante da unidade, sem exigir habilitação de máquina, e mostra o serviço', () => {
    const e = entrada({ fichas: { A: comApoio }, ajudantes: [{ id: 'ajuda', nome: 'Ajudante', unidade_id: 'u' }, { id: 'outra', nome: 'Outra unidade', unidade_id: 'v' }] });
    const a = agendaProducao(planejar(e), e), item = a.dias[0].colaboradores[0].itens[0];
    expect(item.apoios).toEqual([{ id: 'ajuda', servico: 'Embalar' }]);
    expect(item.faltamAjudantes).toBe(0);
    expect(cicloDoDia(a, e, e.hoje).pessoas.find(p => p.id === 'ajuda')?.itens[0].servico).toBe('Embalar');
  });
  it('não usa ajudante ausente ou de outra unidade e informa falta', () => {
    const e = entrada({ fichas: { A: comApoio }, ajudantes: [{ id: 'ajuda', nome: 'Ajudante', unidade_id: 'u' }, { id: 'outra', nome: 'Outra unidade', unidade_id: 'v' }], faltas: [{ funcionarioId: 'ajuda', data: '2026-01-05' }] });
    const item = agendaProducao(planejar(e), e).dias[0].colaboradores[0].itens[0];
    expect(item.apoios).toEqual([]); expect(item.faltamAjudantes).toBe(1); expect(item.faltamPessoas).toBe(1);
  });
  it('não escala o mesmo ajudante em máquinas simultâneas', () => {
    const f = (m: string): FichaProducao => ({ ...comApoio, etapas: [{ id: 'e', nome: 'Corte', opcoes: [{ id: m, maquina_id: m, capacidade_minuto: 1 }] }] });
    const e = entrada({ ordens: [ordem('o1', 120, '2026-01-05'), { ...ordem('o2', 120, '2026-01-05'), produtoId: 'B' }], fichas: { A: f('M1'), B: f('M2') }, maquinas: ['M1', 'M2'].map(id => ({ id, nome: id, limpezaMinutos: 0, limpezaQuando: 'fim_ordem', operadores: [id] })), ajudantes: [{ id: 'ajuda', nome: 'Ajudante', unidade_id: 'u' }] });
    const itens = agendaProducao(planejar(e), e).dias[0].colaboradores.flatMap(c => c.itens);
    expect(itens.map(i => i.apoios?.length)).toEqual([1, 0]); expect(itens[1].faltamAjudantes).toBe(1);
  });
  it('avisa que falta operador quando a máquina não tem nenhum habilitado', () => {
    const item = agenda({ maquinas: [{ id: 'M1', nome: 'M1', limpezaMinutos: 0, limpezaQuando: 'fim_ordem', operadores: [] }] }).dias[0].colaboradores[0].itens[0];
    expect(item.equipe).toEqual([]); expect(item.faltamPessoas).toBe(2);
  });
});

describe('menos troca de funcionário', () => {
  it('a máquina fica no dia seguinte com quem a operou na véspera, mesmo que outra pessoa esteja mais folgada', () => {
    const umaPessoa: FichaProducao = { ...ficha, etapas: [{ id: 'e', nome: 'Rebobinar', opcoes: [{ id: 'o', maquina_id: 'M1', capacidade_minuto: 1, operadores_necessarios: 1 }] }] };
    // Ana falta na segunda: Bia opera. Na terça Ana volta (e vem antes na ordem alfabética), mas Bia continua na máquina.
    const a = agenda({ fichas: { A: umaPessoa }, ordens: [ordem('o1', 600, '2026-01-09')], faltas: [{ funcionarioId: 'ana', data: '2026-01-05' }] });
    expect(a.dias.map(d => [d.dia, d.colaboradores[0].id])).toEqual([['2026-01-05', 'bia'], ['2026-01-06', 'bia']]);
  });
});


describe('prioridade de pessoas na produção', () => {
  const umaPessoa: FichaProducao = { ...ficha, etapas: [{ id: 'e', nome: 'Rebobinar', opcoes: [{ id: 'o', maquina_id: 'M1', capacidade_minuto: 1, operadores_necessarios: 1 }] }] };
  it('coloca na máquina quem tem o maior conhecimento, mesmo que outra pessoa esteja mais folgada', () => {
    const e = entrada({ fichas: { A: umaPessoa }, ordens: [ordem('o1', 120, '2026-01-05')], maquinas: [{ id: 'M1', nome: 'M1', limpezaMinutos: 0, limpezaQuando: 'fim_ordem', operadores: ['ana', 'bia', 'caio'], conhecimento: { ana: 1, bia: 5, caio: 3 } }] });
    const item = agendaProducao(planejar(e), e).dias[0].colaboradores[0].itens[0];
    expect(item.equipe[0]).toBe('bia');
  });
  it('exige setor produtivo no apoio e chama primeiro quem não opera máquinas', () => {
    const comApoio: FichaProducao = { ...umaPessoa, unidade_id: 'u', funcionarios_extras: [{ id: 'apoio', quantidade: 1, servico: 'Embalar' }] };
    const funcionarios = [
      { id: 'operador-apoio', nome: 'Operador de apoio', unidade_id: 'u', operador_maquina: true, setor_produtivo: true },
      { id: 'nao-operador', nome: 'Auxiliar produtivo', unidade_id: 'u', operador_maquina: false, setor_produtivo: true },
    ];
    const e = entrada({ fichas: { A: comApoio }, ordens: [ordem('o1', 120, '2026-01-05')], maquinas: [{ id: 'M1', nome: 'M1', unidadeId: 'u', limpezaMinutos: 0, limpezaQuando: 'fim_ordem', operadores: ['ana'] }], funcionarios });
    const item = agendaProducao(planejar(e), e).dias[0].colaboradores[0].itens[0];
    expect(item.apoios).toEqual([{ id: 'nao-operador', servico: 'Embalar' }]);
    const foraDoSetor = { ...e, funcionarios: [{ ...funcionarios[1], setor_produtivo: false }] };
    const semApoio = agendaProducao(planejar(foraDoSetor), foraDoSetor).dias[0].colaboradores[0].itens[0];
    expect(semApoio.apoios).toEqual([]);
    expect(semApoio.faltamAjudantes).toBe(1);
    const manualInvalido = { ...foraDoSetor, escala: [{ data: '2026-01-05', funcionarioId: 'nao-operador', maquinaId: 'M1', papel: 'extra' as const }] };
    expect(agendaProducao(planejar(manualInvalido), manualInvalido).dias[0].colaboradores[0].itens[0].apoios).toEqual([]);
    const soOperador = { ...e, funcionarios: [funcionarios[0]] };
    expect(agendaProducao(planejar(soOperador), soOperador).dias[0].colaboradores[0].itens[0].apoios).toEqual([{ id: 'operador-apoio', servico: 'Embalar' }]);
  });
});
