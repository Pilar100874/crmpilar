import { describe, expect, it } from 'vitest';
import { candidatosTrocaAuxiliar } from './trocaAuxiliar';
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
