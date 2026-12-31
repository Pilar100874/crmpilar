import { describe, expect, it } from 'vitest';
import { encarregadoPertenceAUnidade, encarregadosDaUnidade, maquinasPorSetor, meusSetores, resumoDosSetores, rotuloSetor, setoresParaMaquina, type SetorProducao } from './setoresProducao';

const setores: SetorProducao[] = [
  { id: 's1', nome: 'Rebobinagem', unidade_id: 'u1', encarregado_id: 'ana', encarregado_nome: 'Ana' },
  { id: 's2', nome: 'Interfolha', unidade_id: 'u1', encarregado_id: 'bia', encarregado_nome: 'Bia' },
  { id: 's3', nome: 'Rebobinagem', unidade_id: 'u2', encarregado_id: null, ativo: false },
];
const maquinas = [{ id: 'm1', nome: 'Rebobinadeira 1', setor_id: 's1' }, { id: 'm2', nome: 'Interfolha 1', setor_id: 's2' }, { id: 'm3', nome: 'Interfolha 2', setor_id: 's2' }, { id: 'm4', nome: 'Antiga', setor_id: null }];

describe('setores de produção', () => {
  it('agrupa as máquinas pelo setor, com as sem setor por último', () => {
    const g = maquinasPorSetor(maquinas, setores);
    expect(g.map(x => [x.setor?.nome ?? null, x.maquinas.map(m => m.id)])).toEqual([['Interfolha', ['m2', 'm3']], ['Rebobinagem', ['m1']], [null, ['m4']]]);
  });
  it('mostra primeiro os setores do encarregado que está usando', () => {
    const g = maquinasPorSetor(maquinas, setores, 'ana');
    expect(g[0].setor?.id).toBe('s1');
    expect(g.map(x => x.meu)).toEqual([true, false, false]);
    expect(meusSetores(setores, 'bia').map(s => s.id)).toEqual(['s2']);
    expect(meusSetores(setores, null)).toEqual([]);
  });
  it('só permite encarregado que pertence à unidade do setor', () => {
    const pessoas = [
      { id: 'ana', nome: 'Ana', unidade_id: 'u1' },
      { id: 'bia', nome: 'Bia', unidade_id: 'u2' },
      { id: 'caio', nome: 'Caio', unidade_id: null },
    ];
    expect(encarregadosDaUnidade(pessoas, 'u1').map(p => p.id)).toEqual(['ana']);
    expect(encarregadosDaUnidade(pessoas, 'u2').map(p => p.id)).toEqual(['bia']);
    expect(encarregadosDaUnidade(pessoas, '')).toEqual([]);
    expect(encarregadoPertenceAUnidade(pessoas[0], 'u1')).toBe(true);
    expect(encarregadoPertenceAUnidade(pessoas[0], 'u2')).toBe(false);
    expect(encarregadoPertenceAUnidade(pessoas[2], 'u1')).toBe(false);
  });
  it('só oferece à máquina os setores ativos da unidade dela, mantendo o já gravado', () => {
    expect(setoresParaMaquina(setores, 'u1').map(s => s.id)).toEqual(['s1', 's2']);
    expect(setoresParaMaquina(setores, 'u2')).toEqual([]);
    expect(setoresParaMaquina(setores, 'u2', 's3').map(s => s.id)).toEqual(['s3']);
  });
  it('resume por setor as máquinas paradas, as ordens planejadas e a matéria-prima a conferir', () => {
    const r = resumoDosSetores(maquinas, setores, null, { paradas: [{ maquina_id: 'm3' }], requisicoes: [{ maquina_id: 'm2', status: 'entregue' }, { maquina_id: 'm2', status: 'conferida' }, { maquina_id: 'm1', status: 'solicitada' }], ordens: [{ etapas: [{ maquinaId: 'm2' }, { maquinaId: 'm3' }] }, { etapas: [{ maquinaId: 'm1' }] }] });
    expect(r.map(x => [x.setor?.nome ?? null, x.paradas, x.ordens, x.aConferir])).toEqual([['Interfolha', 1, 1, 1], ['Rebobinagem', 0, 1, 1], [null, 0, 0, 0]]);
  });
  it('descreve o setor com o encarregado', () => {
    expect(rotuloSetor(setores[0])).toBe('Rebobinagem · Encarregado: Ana');
    expect(rotuloSetor(setores[2])).toBe('Rebobinagem · sem encarregado');
    expect(rotuloSetor(undefined)).toBe('Sem setor');
  });
});
