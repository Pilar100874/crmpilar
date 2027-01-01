import { describe, expect, it } from 'vitest';
import { candidatosTrocaAuxiliar, candidatosTrocaOperador, registrosTrocaOperador } from './trocaAuxiliar';
import { CONFIG_PADRAO } from './dadosProducao';
const item = { maquinaId: 'm', inicio: '09:00', fim: '11:00' } as any;
const base = () => ({ config: { ...CONFIG_PADRAO, hora_inicio: '07:00', hora_fim: '17:00', intervalo_minutos: 60 }, maquinas: [{ id: 'm', unidade_id: 'u' }], operadores: [], ajudantes: [], faltas: [], funcionarios: [
  { id: 'antigo', nome: 'Antigo', unidade_id: 'u', setor_produtivo: true },
  { id: 'livre', nome: 'Livre', unidade_id: 'u', setor_produtivo: true },
  { id: 'operador', nome: 'Operador', unidade_id: 'u', setor_produtivo: true, operador_maquina: true },
  { id: 'fora', nome: 'Fora', unidade_id: 'v', setor_produtivo: true },
  { id: 'administrativo', nome: 'Administrativo', unidade_id: 'u', setor_produtivo: false },
] }) as any;
const pessoa = (atividades = [] as any[], itensProducao = [] as any[]) => ({ id: 'livre', atividades, itensProducao }) as any;
describe('troca manual de auxiliar', () => {
  it('aceita setor produtivo da unidade e prioriza quem não opera máquinas', () => {
    expect(candidatosTrocaAuxiliar(base(), [], item, '2027-01-01', 'antigo').map(p => p.id)).toEqual(['livre', 'operador']);
  });
  it('não aceita quem faltou ou já está colocado manualmente', () => {
    const d = base(); d.faltas = [{ data: '2027-01-01', funcionario_id: 'livre' }]; d.escala = [{ data: '2027-01-01', funcionario_id: 'operador' }];
    expect(candidatosTrocaAuxiliar(d, [], item, '2027-01-01', 'antigo')).toEqual([]);
  });
  it('impede sobreposição com serviço avulso ou cessão', () => {
    const p = pessoa([{ id: 'a', hora_inicio: '10:00', minutos: 60, titulo: 'Cedido para: Expedição' }]);
    expect(candidatosTrocaAuxiliar(base(), [p], item, '2027-01-01', 'antigo').map(p => p.id)).not.toContain('livre');
  });
  it('impede sobreposição com produção de outra máquina', () => {
    const p = pessoa([], [{ item: { ...item, maquinaId: 'outra', numero: 1, ordemId: 'o', etapa: 'Produção', equipe: ['livre'] }, responsavel: true }]);
    expect(candidatosTrocaAuxiliar(base(), [p], item, '2027-01-01', 'antigo').map(p => p.id)).not.toContain('livre');
  });
  it('considera também as próximas OPs da máquina durante o dia', () => {
    const p = pessoa([{ id: 'a', hora_inicio: '15:00', minutos: 60, titulo: 'Limpeza' }]);
    const operador = { id: 'antigo', atividades: [], itensProducao: [{ item: { ...item, inicio: '14:00', fim: '16:00' } }] } as any;
    expect(candidatosTrocaAuxiliar(base(), [p, operador], item, '2027-01-01', 'antigo').map(p => p.id)).not.toContain('livre');
  });
});

describe('troca manual de operador', () => {
  const dadosOperador = () => ({ ...base(), operadores: [{ id: 'livre', nome: 'Livre' }, { id: 'operador', nome: 'Operador' }, { id: 'sem', nome: 'Sem habilitação' }], habilitados: [{ maquina_id: 'm', usuario_id: 'livre', grau_conhecimento: 'basico' }, { maquina_id: 'm', usuario_id: 'operador', grau_conhecimento: 'instrutor' }] });
  it('lista somente operadores habilitados em ordem de conhecimento', () => {
    expect(candidatosTrocaOperador(dadosOperador(), [], { ...item, equipe: ['antigo'] }, '2027-01-01', 'antigo').map(p => p.id)).toEqual(['operador', 'livre']);
  });
  it('não aceita colegas já na equipe, ausentes ou ocupados por atividade', () => {
    const d = dadosOperador(); d.faltas = [{ data: '2027-01-01', funcionario_id: 'operador' }];
    expect(candidatosTrocaOperador(d, [], { ...item, equipe: ['antigo', 'livre'] }, '2027-01-01', 'antigo')).toEqual([]);
    expect(candidatosTrocaOperador(d, [pessoa([{ id: 'a', hora_inicio: '10:00', minutos: 60, titulo: 'Limpeza' }])], { ...item, equipe: ['antigo'] }, '2027-01-01', 'antigo')).toEqual([]);
  });
  it('não retira o operador de outra máquina mesmo quando os horários não coincidem', () => {
    const p = pessoa([], [{ item: { ...item, maquinaId: 'outra', inicio: '15:00', fim: '16:00', equipe: ['livre'], numero: 1, ordemId: 'o', etapa: 'Produção' } }]);
    expect(candidatosTrocaOperador(dadosOperador(), [p], { ...item, equipe: ['antigo'] }, '2027-01-01', 'antigo').map(p => p.id)).toEqual(['operador']);
  });
  it('substitui o registro manual pelo mesmo id e mantém os demais operadores numa gravação única', () => {
    const d = { ...dadosOperador(), escala: [{ id: 'escala-antiga', data: '2027-01-01', maquina_id: 'm', funcionario_id: 'antigo', papel: 'operador' }, { id: 'escala-colega', data: '2027-01-01', maquina_id: 'm', funcionario_id: 'colega', papel: 'operador' }] } as any;
    const registros = registrosTrocaOperador(d, { ...item, equipe: ['antigo', 'colega'] }, '2027-01-01', 'empresa', 'antigo', 'livre', () => 'novo-id');
    expect(registros.map(x => [x.id, x.funcionario_id, x.papel])).toEqual([['escala-antiga', 'livre', 'operador'], ['escala-colega', 'colega', 'operador']]);
    expect(registros.every(x => x.estabelecimento_id === 'empresa' && x.maquina_id === 'm' && x.data === '2027-01-01')).toBe(true);
  });
});
