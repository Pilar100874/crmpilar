import { useEffect, useMemo, useState } from "react";
import { perfilGraficoCanvas3D } from "@/lib/cubagem/desempenhoCanvas3D";
import type { QualidadeGrafica3D } from "@/lib/cubagem/simuladorStore";

function medidasAparelho() {
  return {
    largura: typeof window === "undefined" ? 1440 : window.innerWidth,
    ponteiroGrosso: typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches,
  };
}

export function usePerfilGraficoCanvas3D(qualidade: QualidadeGrafica3D) {
  const [medidas, setMedidas] = useState(medidasAparelho);

  useEffect(() => {
    const consulta = window.matchMedia("(pointer: coarse)");
    const atualizar = () => setMedidas(medidasAparelho());
    window.addEventListener("resize", atualizar, { passive: true });
    consulta.addEventListener("change", atualizar);
    atualizar();
    return () => {
      window.removeEventListener("resize", atualizar);
      consulta.removeEventListener("change", atualizar);
    };
  }, []);

  return useMemo(
    () => perfilGraficoCanvas3D(qualidade, medidas.largura, medidas.ponteiroGrosso),
    [qualidade, medidas],
  );
}
