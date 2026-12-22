import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LIMITE_CALCULO_CARGA_MS, vigiarCalculoCarga } from './vigiaCalculoCarga';

describe('prazo do cálculo de carga', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('encerra o cálculo depois de 2 minutos sem resposta', () => {
    const aoEstourar = vi.fn();
    vigiarCalculoCarga(aoEstourar);
    vi.advanceTimersByTime(LIMITE_CALCULO_CARGA_MS - 1);
    expect(aoEstourar).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(aoEstourar).toHaveBeenCalledTimes(1);
    expect(LIMITE_CALCULO_CARGA_MS).toBe(120_000);
  });

  it('recomeça o prazo a cada aviso de progresso', () => {
    const aoEstourar = vi.fn();
    const vigia = vigiarCalculoCarga(aoEstourar, 1000);
    vi.advanceTimersByTime(900);
    vigia.renovar();
    vi.advanceTimersByTime(900);
    expect(aoEstourar).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(aoEstourar).toHaveBeenCalledTimes(1);
  });

  it('não dispara depois que o cálculo termina, nem se renovado em seguida', () => {
    const aoEstourar = vi.fn();
    const vigia = vigiarCalculoCarga(aoEstourar, 1000);
    vigia.parar();
    vigia.renovar();
    vi.advanceTimersByTime(5000);
    expect(aoEstourar).not.toHaveBeenCalled();
  });
});
