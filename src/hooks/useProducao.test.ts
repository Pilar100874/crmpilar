import { beforeEach, describe, expect, it, vi } from 'vitest';

const invoke = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke } } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { recalcularAposProducao } from './useProducao';

describe('recálculo após o apontamento da produção', () => {
  beforeEach(() => invoke.mockReset());
  it('sempre pede o recálculo informando que veio da produção e devolve o que mudou', async () => {
    invoke.mockResolvedValue({ data: { resultados: [{ ajustado: true, criadas: 0, resumo: '2 previsão(ões) atualizada(s)' }] }, error: null });
    expect(await recalcularAposProducao()).toEqual({ resumo: '2 previsão(ões) atualizada(s)' });
    expect(invoke).toHaveBeenCalledWith('producao-piloto', { body: { origem: 'producao' } });
  });
  it('avisa quando a produção foi registrada mas o planejamento não pôde ser recalculado', async () => {
    invoke.mockResolvedValue({ data: null, error: new Error('falha') });
    expect((await recalcularAposProducao()).erro).toContain('não foi possível recalcular');
  });
});
