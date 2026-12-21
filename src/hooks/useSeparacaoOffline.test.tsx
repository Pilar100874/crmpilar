import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSeparacaoOffline } from './useSeparacaoOffline';
const mocks = vi.hoisted(() => ({ getSession: vi.fn(), ler: vi.fn(), lerAtiva: vi.fn(), desativar: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { getSession: mocks.getSession, onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } } }));
vi.mock('@/lib/estoque/offlineSeparacao', () => ({ lerPreparacao: mocks.ler, lerPreparacaoAtiva: mocks.lerAtiva, desativarPreparacao: mocks.desativar, salvarPreparacao: vi.fn(), sincronizarPendentes: vi.fn() }));
afterEach(() => { vi.restoreAllMocks(); });
describe('reabertura offline', () => {
  it('abre a preparação local sem renovar o token expirado', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    mocks.getSession.mockRejectedValue(new Error('Token expirado sem internet'));
    mocks.lerAtiva.mockResolvedValue({ authId: 'anterior', pendentes: [{ id: 'coleta' }] });
    const { result } = renderHook(() => useSeparacaoOffline());
    await waitFor(() => expect(result.current.carregado).toBe(true));
    expect(result.current.preparacao?.pendentes).toHaveLength(1);
    expect(mocks.getSession).not.toHaveBeenCalled();
  });
});