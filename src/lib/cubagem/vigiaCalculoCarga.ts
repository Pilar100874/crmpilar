/** Tempo máximo que um cálculo de carga pode ficar sem dar notícia antes de ser encerrado. */
export const LIMITE_CALCULO_CARGA_MS = 120_000;

/** Acima disso o motor completo já leva segundos: o cálculo não pode rodar direto na tela. */
export const LIMITE_VOLUMES_CALCULO_NA_TELA = 150;

export const AVISO_CALCULO_CARGA_DEMORADO =
  "A carga tem volumes demais e o cálculo demorou mais que o esperado. Reduza as quantidades e tente de novo.";

/**
 * Vigia de um cálculo de carga em segundo plano. O motor fica muito mais lento
 * a cada volume a mais, então nenhuma tela pode esperar por ele sem prazo:
 * passado o limite sem resposta (nem aviso de progresso), `aoEstourar` encerra
 * o cálculo e avisa o usuário, em vez de deixar a tela calculando para sempre.
 */
export function vigiarCalculoCarga(aoEstourar: () => void, limiteMs = LIMITE_CALCULO_CARGA_MS) {
  let prazo: ReturnType<typeof setTimeout> | null = setTimeout(aoEstourar, limiteMs);
  return {
    /** Chegou notícia do cálculo (progresso): o prazo recomeça. */
    renovar() {
      if (prazo === null) return;
      clearTimeout(prazo);
      prazo = setTimeout(aoEstourar, limiteMs);
    },
    /** O cálculo terminou, falhou ou foi trocado por outro. */
    parar() {
      if (prazo !== null) clearTimeout(prazo);
      prazo = null;
    },
  };
}
