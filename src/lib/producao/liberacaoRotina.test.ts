import { describe, expect, it } from 'vitest';
import { CONFIG_PADRAO, rotinaAtivaNoDia } from './dadosProducao';
import { aberturaPendente, liberacaoConferida, liberacaoDeHoje, pendenciasDaLiberacao } from './liberacaoRotina';

// 2026-01-05 é segunda-feira; turno 07:00-17:00 menos 60 min = 540 min.
const config = { ...CONFIG_PADRAO, hora_inicio: '07:00', hora_fim: '17:00', intervalo_minutos: 60, dias_semana: [1, 2, 3, 4, 5] };
const item = (faltamPessoas: number) => ({ ordemId: 'o1', numero: 7, produtoId: 'p1', maquinaId: 'm1', etapa: 'Corte', inicio: '07:00', fim: '17:00', faltamPessoas, faltamAjudantes: 0 }) as any;
const atividade = (minutos: number) => ({ id: 'a1', data: '2026-01-05', funcionario_id: 'ana', servico_id: null, titulo: 'Limpeza do setor', setor_id: null, minutos, observacao: null }) as any;

describe('liberação da Rotina do Dia', () => {
  it('não libera o dia enquanto faltar pessoa na equipe de um serviço', () => {
    const p = pendenciasDaLiberacao({ itens: [item(1)], pessoas: [{ id: 'ana', minutos: 540, itens: [] }], livres: [], ausentes: [] }, config, '2026-01-05');
    expect(p.liberavel).toBe(false);
    expect(p.equipe).toEqual([expect.objectContaining({ numero: 7, maquinaId: 'm1', faltam: 1 })]);
    expect(p.tempoLivre).toHaveLength(0);
  });
  it('libera quando o serviço do auxiliar foi deixado para depois, mas não quando falta operador', () => {
    const pessoas = [{ id: 'ana', minutos: 540, itens: [] }];
    const adiado = { id: 'x1', data: '2026-01-05', ordem_id: 'o1', maquina_id: 'm1', etapa: 'Corte', titulo: 'Embalar depois', funcionario_id: 'ana', data_prevista: '2026-01-06', minutos: 60, observacao: null, concluido_em: null };
    const soAjudante = { itens: [{ ...item(1), faltamAjudantes: 1 }], pessoas, livres: [], ausentes: [] };
    expect(pendenciasDaLiberacao(soAjudante, config, '2026-01-05').liberavel).toBe(false);
    const p = pendenciasDaLiberacao(soAjudante, config, '2026-01-05', [], [adiado]);
    expect(p.liberavel).toBe(true);
    expect(p.equipeAdiada).toHaveLength(1);
    // Adiamento de outro dia não vale para este.
    expect(pendenciasDaLiberacao(soAjudante, config, '2026-01-05', [], [{ ...adiado, data: '2026-01-06' }]).liberavel).toBe(false);
    const comOperador = pendenciasDaLiberacao({ itens: [{ ...item(2), faltamAjudantes: 1 }], pessoas, livres: [], ausentes: [] }, config, '2026-01-05', [], [adiado]);
    expect(comOperador.liberavel).toBe(false);
    expect(comOperador.equipe).toEqual([expect.objectContaining({ faltam: 1, faltamAjudantes: 0 })]);
    // Sem ajudante faltando, o adiamento não libera a falta de operador.
    expect(pendenciasDaLiberacao({ itens: [item(1)], pessoas, livres: [], ausentes: [] }, config, '2026-01-05', [], [adiado]).liberavel).toBe(false);
  });
  it('não libera o dia enquanto houver funcionário com tempo ocioso sem atividade definida', () => {
    const ciclo = { itens: [item(0)], pessoas: [{ id: 'ana', minutos: 300, itens: [] }], livres: ['bruno'], ausentes: [] };
    const p = pendenciasDaLiberacao(ciclo, config, '2026-01-05');
    expect(p.liberavel).toBe(false);
    expect(p.tempoLivre.map(x => x.id).sort()).toEqual(['ana', 'bruno']);
    expect(p.minutosLivres).toBe(240 + 540);
  });
  it('libera quando a equipe está completa e todo o tempo livre foi planejado', () => {
    const ciclo = { itens: [item(0)], pessoas: [{ id: 'ana', minutos: 300, itens: [] }], livres: [], ausentes: [] };
    expect(pendenciasDaLiberacao(ciclo, config, '2026-01-05', [atividade(240)]).liberavel).toBe(true);
    // Sobra de poucos minutos é arredondamento do plano, não tempo ocioso.
    expect(pendenciasDaLiberacao(ciclo, config, '2026-01-05', [atividade(230)]).liberavel).toBe(true);
    // Menos de 30 minutos livres não trava; a partir de 30 minutos trava.
    expect(pendenciasDaLiberacao(ciclo, config, '2026-01-05', [atividade(215)]).liberavel).toBe(true);
    expect(pendenciasDaLiberacao(ciclo, config, '2026-01-05', [atividade(210)]).liberavel).toBe(false);
    expect(pendenciasDaLiberacao(ciclo, config, '2026-01-05', [atividade(200)]).liberavel).toBe(false);
  });
  it('ignora quem faltou: ausente não trava a liberação', () => {
    const p = pendenciasDaLiberacao({ itens: [item(0)], pessoas: [{ id: 'ana', minutos: 540, itens: [] }], livres: [], ausentes: ['bruno'] }, config, '2026-01-05');
    expect(p.liberavel).toBe(true);
  });
});

describe('abertura do dia', () => {
  const dia = (extra: object) => ({ id: 'd', data: '2026-01-05', aprovado_em: '', aprovado_por: null, aprovador: null, itens: [], ...extra }) as any;
  it('liberação automática só vale depois da abertura feita pelo encarregado', () => {
    expect(liberacaoConferida(dia({ automatico: true, conferido_em: null }))).toBe(false);
    expect(liberacaoConferida(dia({ automatico: true, conferido_em: '2026-01-05T10:00:00Z' }))).toBe(true);
    expect(liberacaoConferida(undefined)).toBe(false);
    expect(liberacaoDeHoje({ diasAprovados: [dia({ automatico: true, conferido_em: null })] }, '2026-01-05')).toBeUndefined();
  });
  it('a abertura é devida todo dia de trabalho, e também em folga com serviço agendado, até ser concluída', () => {
    expect(aberturaPendente({ config, diasAprovados: [] }, '2026-01-05', 0)).toBe(true);
    expect(aberturaPendente({ config, diasAprovados: [] }, '2026-01-04', 0)).toBe(false); // domingo sem serviço
    expect(aberturaPendente({ config, diasAprovados: [] }, '2026-01-04', 2)).toBe(true);
    expect(aberturaPendente({ config, diasAprovados: [dia({ automatico: true, conferido_em: '2026-01-05T10:00:00Z' })] }, '2026-01-05', 3)).toBe(false);
  });
  it('fim de semana vem desativado por padrão, mas pode ser habilitado; dia útil desativado não exige abertura nem trava', () => {
    // 2026-01-03 é sábado; 2026-01-05 é segunda-feira.
    expect(rotinaAtivaNoDia({ config }, '2026-01-03')).toMatchObject({ ativa: false, motivo: 'fim_de_semana' });
    expect(aberturaPendente({ config, diasAprovados: [] }, '2026-01-03', 0)).toBe(false);
    const sabadoAtivo = [{ id: 'c1', data: '2026-01-03', ativo: true, motivo: 'Turno extra' }];
    expect(rotinaAtivaNoDia({ config, diasCalendario: sabadoAtivo }, '2026-01-03')).toMatchObject({ ativa: true, motivo: 'habilitada_usuario' });
    expect(aberturaPendente({ config, diasAprovados: [], diasCalendario: sabadoAtivo }, '2026-01-03', 0)).toBe(true);
    const segundaDesativada = [{ id: 'c2', data: '2026-01-05', ativo: false, motivo: 'Feriado' }];
    expect(rotinaAtivaNoDia({ config, diasCalendario: segundaDesativada }, '2026-01-05')).toMatchObject({ ativa: false, motivo: 'desativada_usuario', observacao: 'Feriado' });
    expect(aberturaPendente({ config, diasAprovados: [], diasCalendario: segundaDesativada }, '2026-01-05', 2)).toBe(false);
    const p = pendenciasDaLiberacao({ itens: [item(1)], pessoas: [{ id: 'ana', minutos: 0, itens: [] }], livres: ['bruno'], ausentes: [] }, config, '2026-01-05', [], [], segundaDesativada);
    expect(p).toMatchObject({ liberavel: true, equipe: [], tempoLivre: [], minutosLivres: 0 });
  });
});
