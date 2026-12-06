import { act, renderHook, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSimulador3DStore } from "@/lib/cubagem/simuladorStore";
import { useAtualizacaoAnimacao3D } from "./useAtualizacaoAnimacao3D";

const { invalidate } = vi.hoisted(() => ({ invalidate: vi.fn() }));
vi.mock("@react-three/fiber", () => ({
  useThree: (selector: (state: { invalidate: () => void }) => unknown) => selector({ invalidate }),
}));

describe("atualização da animação sob demanda", () => {
  beforeEach(() => {
    useSimulador3DStore.getState().configurarAnimacao(10);
    useSimulador3DStore.getState().setProgressoAnimacao(0.3);
    invalidate.mockClear();
  });
  afterEach(cleanup);

  it("agenda um quadro ao reproduzir e retomar depois da pausa", () => {
    renderHook(() => useAtualizacaoAnimacao3D({ current: 0.3 }, false));
    invalidate.mockClear();
    act(() => useSimulador3DStore.getState().setReproduzindo(true));
    expect(invalidate).toHaveBeenCalledTimes(1);
    act(() => useSimulador3DStore.getState().setReproduzindo(false));
    invalidate.mockClear();
    act(() => useSimulador3DStore.getState().setReproduzindo(true));
    expect(invalidate).toHaveBeenCalledTimes(1);
  });

  it("atualiza a posição e agenda um quadro ao mover o progresso pausado", () => {
    const ref = { current: 0.3 };
    renderHook(() => useAtualizacaoAnimacao3D(ref, false));
    invalidate.mockClear();
    act(() => useSimulador3DStore.getState().setProgressoAnimacao(0.75));
    expect(ref.current).toBe(0.75);
    expect(invalidate).toHaveBeenCalledTimes(1);
  });

  it("não desperta apresentação estática por comandos de reprodução", () => {
    const ref = { current: 0 };
    renderHook(() => useAtualizacaoAnimacao3D(ref, true));
    invalidate.mockClear();
    act(() => {
      useSimulador3DStore.getState().setReproduzindo(true);
      useSimulador3DStore.getState().setProgressoAnimacao(0.75);
    });
    expect(ref.current).toBe(1);
    expect(invalidate).not.toHaveBeenCalled();
  });
});