import { describe, expect, it } from 'vitest';
import type { Tables } from '@/integrations/supabase/types';
import { dadosParaDuplicarMaquina } from './duplicarMaquina';

const original = {
  id: 'maquina-original',
  nome: 'Rebobinadeira 01',
  fabricante: 'Pilar',
  modelo: 'RB-100',
  setor_id: 'setor-rebobinagem',
  observacoes: 'Conferir alinhamento',
  ativo: true,
  em_manutencao: false,
  unidade_id: 'unidade-sp',
} as Tables<'producao_maquinas'>;

describe('duplicação de máquinas', () => {
  it('prepara uma nova ficha com os dados copiados, sem reutilizar a identidade da original', () => {
    const copia = dadosParaDuplicarMaquina(original, [original]);

    expect(copia).toEqual({
      nome: 'Rebobinadeira 01 (cópia)',
      fabricante: 'Pilar',
      modelo: 'RB-100',
      setor_id: 'setor-rebobinagem',
      observacoes: 'Conferir alinhamento',
      ativo: true,
      em_manutencao: false,
      unidade_id: 'unidade-sp',
    });
    expect(copia).not.toHaveProperty('id');
    expect(copia).not.toHaveProperty('codigo');
    expect(original.nome).toBe('Rebobinadeira 01');
  });

  it('numera a cópia quando o nome sugerido já existe', () => {
    const copia = dadosParaDuplicarMaquina(original, [
      original,
      { nome: 'Rebobinadeira 01 (cópia)' },
      { nome: 'rebobinadeira 01 (CÓPIA 2)' },
    ]);

    expect(copia.nome).toBe('Rebobinadeira 01 (cópia 3)');
  });
});
