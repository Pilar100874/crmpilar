import { describe, expect, it } from 'vitest';
import { CONFIG_PADRAO } from './dadosProducao';
import { pendenciasDaLiberacao } from './liberacaoRotina';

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
