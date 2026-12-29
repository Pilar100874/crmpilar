import { describe, expect, it } from 'vitest';
import { solucoesDaQuebra } from './solucoesQuebras';
import type { OrdemPlanejada } from './planejamento';
describe('soluções sugeridas para quebras', () => {
  it('falta de funcionário propõe equipe ou temporário habilitado, sem prometer resolver com horas', () => {
    const s = solucoesDaQuebra({ tipo: 'funcionario', ordemId: 'o', maquinaId: 'm', datas: [] });
    expect(s[0].destino).toBe('rotina');
    expect(s[0].orientacao).toContain('temporário habilitado');
    expect(s[1].orientacao).toContain('não resolvem um turno sem operador');
  });
  it('máquina sem alternativa precisa de manutenção e não de mais horas na máquina parada', () => {
    const s = solucoesDaQuebra({ tipo: 'maquina_parada', ordemId: 'o', maquinaId: 'm' });
    expect(s[0].orientacao).toContain('retorno da manutenção');
    expect(s[1].orientacao).toContain('após liberar a máquina');
  });
  it('reconhece alternativa já planejada em vez de propor a troca de novo', () => {
    const s = solucoesDaQuebra({ tipo: 'maquina_parada', ordemId: 'o', maquinaId: 'm' }, { remanejada: true, bloqueio: null } as OrdemPlanejada);
    expect(s).toHaveLength(1);
    expect(s[0].titulo).toBe('Remanejamento já previsto');
  });
  it('atraso oferece simulação e sequência sem ultrapassar entregas travadas', () => {
    const a = { tipo: 'atraso' as const, ordemId: 'o', dias: 2 };
    expect(solucoesDaQuebra(a)[0].destino).toBe('horas');
    expect(solucoesDaQuebra(a)[1].orientacao).toContain('agrupar');
    expect(solucoesDaQuebra(a, undefined, true)[1].orientacao).toContain('permissão');
  });
  it('ficha inválida exige corrigir o cadastro, não horas extras', () => {
    const s = solucoesDaQuebra({ tipo: 'sem_ficha', ordemId: 'o' });
    expect(s[0].titulo).toBe('Completar a ficha de produção');
    expect(s[0].destino).toBeUndefined();
  });
  it('falta de material aponta compra ou substituto permitido na ficha', () => {
    expect(solucoesDaQuebra({ tipo: 'materia_prima', ordemId: 'o', produtoId: 'p', ate: null })[0].orientacao).toContain('substituto permitido');
  });
});