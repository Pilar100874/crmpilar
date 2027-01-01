import { describe, expect, it } from 'vitest';
import { CONFIG_PADRAO } from './dadosProducao';
import { calcularAjusteAtividade, fimAtividadeComIntervalo, horaDeMinutos, limitesDoTurno, montarLinhaDoTempo, partesAtividade, podeAgendar } from './agendaVisualTempoLivre';

const config = { ...CONFIG_PADRAO, hora_inicio: '07:00', hora_fim: '17:00', intervalo_minutos: 60, dias_semana: [1, 2, 3, 4, 5] };
const item = { ordemId: 'o1', numero: 10, etapa: 'Produção', parte: 1, inicio: '07:00', fim: '09:00', maquinaId: 'm1' } as any;
const pessoa = (atividades: any[] = []) => ({ id: 'f1', itensProducao: [{ item, responsavel: true }], minutosProducao: 120, atividades, minutosAvulsos: atividades.reduce((s, a) => s + a.minutos, 0), capacidade: 540, minutosLivres: 420 - atividades.reduce((s, a) => s + a.minutos, 0), livreAPartirDe: '09:00' });

describe('agenda visual do tempo livre', () => {
  it('encaixa uma atividade antiga sem horário no primeiro espaço livre', () => {
    const linha = montarLinhaDoTempo(pessoa([{ id: 'a1', titulo: 'Limpeza', minutos: 60, data: '2026-01-05', funcionario_id: 'f1' }]), config);
    expect(linha.blocos.find(b => b.id === 'atividade:a1')).toMatchObject({ inicio: 540, fim: 600 });
    expect(horaDeMinutos(540)).toBe('09:00');
  });

  it('não permite arrastar uma atividade para cima da produção e sugere o próximo horário', () => {
    const resultado = podeAgendar(pessoa(), config, 420, 60);
    expect(resultado).toMatchObject({ ok: false, sugestao: '09:00' });
  });

  it('permite salvar no mesmo lugar ao editar, ignorando a própria atividade no conflito', () => {
    const p = pessoa([{ id: 'a1', titulo: 'Limpeza', minutos: 60, hora_inicio: '09:00', data: '2026-01-05', funcionario_id: 'f1' }]);
    expect(podeAgendar(p, config, 540, 60, 'a1').ok).toBe(true);
  });

  it('continua depois do intervalo sem contar a pausa como trabalho', () => {
    const limites = limitesDoTurno(config);
    expect(fimAtividadeComIntervalo(600, 180, limites)).toBe(840);
    expect(podeAgendar(pessoa(), config, 600, 180).ok).toBe(true);
    const p = pessoa([{ id: 'a1', titulo: 'Limpeza', minutos: 180, hora_inicio: '10:00', data: '2026-01-05', funcionario_id: 'f1' }]);
    expect(montarLinhaDoTempo(p, config).blocos.find(b => b.id === 'atividade:a1')).toMatchObject({ inicio: 600, fim: 840, conflito: false });
    expect(podeAgendar(p, config, 600, 180, 'a1').ok).toBe(true);
  });

  it('divide a atividade antes e depois do intervalo, sem contar a pausa', () => {
    const limites = limitesDoTurno(config);
    expect(partesAtividade(600, 180, limites)).toEqual([
      { inicio: 600, fim: 690, parte: 'antes' },
      { inicio: 750, fim: 840, parte: 'depois' },
    ]);
  });

  it('não deixa começar dentro do intervalo nem sobrepor outra atividade', () => {
    expect(podeAgendar(pessoa(), config, 720, 30)).toMatchObject({ ok: false, sugestao: '12:30' });
    const p = pessoa([{ id: 'a1', titulo: 'Limpeza', minutos: 180, hora_inicio: '10:00', data: '2026-01-05', funcionario_id: 'f1' }]);
    expect(podeAgendar(p, config, 765, 30).ok).toBe(false);
  });

  it('não deixa uma atividade passar do fim do turno', () => {
    expect(podeAgendar(pessoa(), config, 990, 60).ok).toBe(false);
  });

  it('aumenta a duração arrastando a borda final em passos de 15 minutos', () => {
    expect(calcularAjusteAtividade(540, 600, 'fim', 32)).toEqual({ inicio: 540, minutos: 90 });
  });

  it('ajusta o início arrastando a borda inicial sem mudar o fim', () => {
    expect(calcularAjusteAtividade(540, 600, 'inicio', -16)).toEqual({ inicio: 525, minutos: 75 });
    expect(calcularAjusteAtividade(540, 600, 'inicio', 16)).toEqual({ inicio: 555, minutos: 45 });
  });

  it('mantém uma duração mínima ao arrastar a borda para dentro', () => {
    expect(calcularAjusteAtividade(540, 600, 'fim', -120)).toEqual({ inicio: 540, minutos: 15 });
  });
});
