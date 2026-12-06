import { useEffect, type MutableRefObject } from "react";
import { useThree } from "@react-three/fiber";
import { useSimulador3DStore } from "@/lib/cubagem/simuladorStore";

/** Wake a demand-rendered scene when playback controls change outside the canvas. */
export function useAtualizacaoAnimacao3D(progressoRef: MutableRefObject<number>, estatico: boolean) {
  const invalidate = useThree((estado) => estado.invalidate);
  const reproduzindo = useSimulador3DStore((s) => estatico ? false : s.reproduzindo);
  const progresso = useSimulador3DStore((s) => estatico ? 1 : s.progressoAnimacao);

  useEffect(() => {
    progressoRef.current = progresso;
    invalidate();
  }, [progressoRef, progresso, reproduzindo, invalidate]);
}