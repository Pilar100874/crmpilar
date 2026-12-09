import { useQuery } from "@tanstack/react-query";
import { buscarCombustiveis, type Combustivel } from "@/lib/cubagem/combustiveis";

export const chaveCombustiveis = (estabelecimentoId: string | null | undefined) => ["combustiveis", estabelecimentoId ?? null] as const;

const VAZIO: Combustivel[] = [];

/** Cadastro de combustíveis da empresa (Custos de Veículos → Preço do combustível). */
export function useCombustiveis(estabelecimentoId: string | null | undefined) {
  const consulta = useQuery({
    queryKey: chaveCombustiveis(estabelecimentoId),
    queryFn: () => buscarCombustiveis(estabelecimentoId!),
    enabled: !!estabelecimentoId,
  });
  return { ...consulta, combustiveis: consulta.data ?? VAZIO };
}
