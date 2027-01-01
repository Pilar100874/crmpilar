import { describe, expect, it } from 'vitest';
import { CONFIG_PADRAO } from './dadosProducao';
import { calcularAjusteAtividade, cessaoDiaTodo, destinoDaCessao, fimAtividadeComIntervalo, horaDeMinutos, limitesDoTurno, montarLinhaDoTempo, partesAtividade, podeAgendar, posicaoBlocoNoTurno, rotuloPapelNaOp } from './agendaVisualTempoLivre';

const config = { ...CONFIG_PADRAO, hora_inicio: '07:00', hora_fim: '17:00', intervalo_minutos: 60, dias_semana: [1, 2, 3, 4, 5] };
const item = { ordemId: 'o1', numero: 10, etapa: 'Produção', parte: 1, inicio: '07:00', fim: '09:00', maquinaId: 'm1' } as any;
const pessoa = (atividades: any[] = []) => ({ id: 'f1', itensProducao: [{ item, responsavel: true }], minutosProducao: 120, atividades, minutosAvulsos: atividades.reduce((s, a) => s + a.minutos, 0), capacidade: 540, minutosLivres: 420 - atividades.reduce((s, a) => s + a.minutos, 0), livreAPartirDe: '09:00' });

describe('agenda visual do tempo livre', () => {
  it('posiciona OPs consecutivas pelo minuto exato sem arredondar para o mesmo espaço', () => {
    const limites = limitesDoTurno(config);
    const primeira = posicaoBlocoNoTurno(420, 547, limites);
    const proxima = posicaoBlocoNoTurno(547, 603, limites);
    expect(primeira.esquerda + primeira.largura).toBeCloseTo(proxima.esquerda, 10);
    expect(primeira.largura).toBeCloseTo(127 / 600 * 100, 10);
    expect(proxima.largura).toBeCloseTo(56 / 600 * 100, 10);
  });
  it('mantém uma OP curta na sua duração real e limita blocos às bordas do turno', () => {
    const limites = limitesDoTurno(config);
    expect(posicaoBlocoNoTurno(547, 548, limites).largura).toBeCloseTo(1 / 600 * 100, 10);
    expect(posicaoBlocoNoTurno(400, 1050, limites)).toEqual({ esquerda: 0, largura: 100 });
  });
  it('identifica também o segundo membro da equipe como operador, não auxiliar', () => {
    const p = { ...pessoa(), itensProducao: [{ item: { ...item, equipe: ['responsavel', 'f1'] }, responsavel: false }] };
    expect(montarLinhaDoTempo(p, config).blocos.find(b => b.tipo === 'producao')?.papel).toBe('operador');
    expect(rotuloPapelNaOp('operador', true)).toBe('Operador');
  });
  it('identifica o auxiliar pelo serviço e destaca o operador que atua como auxiliar', () => {
    const p = { ...pessoa(), itensProducao: [{ item: { ...item, equipe: ['responsavel'], inicio: '10:00', fim: '14:00' }, responsavel: false, servico: 'Embalar' }] };
    const blocos = montarLinhaDoTempo(p, config).blocos.filter(b => b.tipo === 'producao');
    expect(blocos.map(b => b.papel)).toEqual(['auxiliar', 'auxiliar']);
    expect(blocos.every(b => b.detalhe.includes('Embalar'))).toBe(true);
    expect(rotuloPapelNaOp('auxiliar', false)).toBe('Auxiliar');
    expect(rotuloPapelNaOp('auxiliar', true)).toBe('Operador como auxiliar');
  });
  it('divide a OP antes e depois do intervalo sem alterar o término planejado', () => {
    const p = { ...pessoa(), itensProducao: [{ item: { ...item, inicio: '10:00', fim: '14:00' }, responsavel: true }] };
    const linha = montarLinhaDoTempo(p, config);
    const op = linha.blocos.filter(b => b.tipo === 'producao');
    expect(op.map(b => [b.inicio, b.fim, b.parte])).toEqual([[600, 690, 'antes'], [750, 840, 'depois']]);
    expect(new Set(op.map(b => b.id)).size).toBe(2);
    expect(op.reduce((s, b) => s + b.fim - b.inicio, 0)).toBe(180);
    expect(linha.blocos.find(b => b.tipo === 'intervalo')).toMatchObject({ inicio: 690, fim: 750 });
  });
  it('não divide OPs fora da pausa nem cria trechos vazios nas bordas do intervalo', () => {
    const trechos = (inicio: string, fim: string, c = config) => montarLinhaDoTempo({ ...pessoa(), itensProducao: [{ item: { ...item, inicio, fim }, responsavel: true }] }, c).blocos.filter(b => b.tipo === 'producao').map(b => [b.inicio, b.fim]);
    expect(trechos('10:00', '11:30')).toEqual([[600, 690]]);
    expect(trechos('12:30', '14:00')).toEqual([[750, 840]]);
    expect(trechos('10:00', '14:00', { ...config, intervalo_minutos: 0 })).toEqual([[600, 840]]);
  });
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

 describe('cessão de funcionário', () => {
  it('reserva o dia todo sem contar o intervalo como trabalho', () => {
    const cessao = cessaoDiaTodo(config);
    expect(cessao).toEqual({ inicio: '07:00', minutos: 540 });
    expect(partesAtividade(420, cessao.minutos, limitesDoTurno(config))).toEqual([
      { inicio: 420, fim: 690, parte: 'antes' }, { inicio: 750, fim: 1020, parte: 'depois' },
    ]);
  });
  it('preserva o destino salvo sem confundir um serviço comum com cessão', () => {
    expect(destinoDaCessao('Cedido para: Expedição')).toBe('Expedição');
    expect(destinoDaCessao('Limpeza do setor')).toBeNull();
  });
  it('recusa ceder o dia todo quando o funcionário já tem produção', () => {
    expect(podeAgendar(pessoa(), config, 420, cessaoDiaTodo(config).minutos)).toMatchObject({ ok: false });
    expect(podeAgendar(pessoa(), config, 900, 60)).toEqual({ ok: true });
  });
});
