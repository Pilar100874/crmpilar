import { describe, expect, it } from 'vitest';
import { pendenciaApontamento } from './chaoDeFabrica';

const base = { temOrdem: true, maquinaId: 'm1', boa: 100, perda: 0, motivoPerda: '', materiasPendentes: 0 };

describe('pendenciaApontamento', () => {
  it('aceita o lançamento mais simples: só o produzido', () => expect(pendenciaApontamento(base)).toBeNull());
  it('aceita só perda quando o motivo foi informado', () => expect(pendenciaApontamento({ ...base, boa: 0, perda: 5, motivoPerda: 'Corte errado' })).toBeNull());
  it('exige a máquina', () => expect(pendenciaApontamento({ ...base, maquinaId: '' })).toBe('Escolha a máquina'));
  it('exige produzido ou perda', () => expect(pendenciaApontamento({ ...base, boa: 0 })).toBe('Informe a quantidade produzida ou a perda'));
  it('recusa quantidade negativa', () => expect(pendenciaApontamento({ ...base, boa: 10, perda: -2 })).toBe('Informe a quantidade produzida ou a perda'));
  it('exige o motivo quando há perda', () => expect(pendenciaApontamento({ ...base, perda: 3 })).toBe('Informe o motivo da perda'));
  it('bloqueia enquanto a matéria-prima não foi conferida no local', () => expect(pendenciaApontamento({ ...base, materiasPendentes: 2 })).toBe('Confira as matérias-primas no local antes de iniciar a produção'));
});
