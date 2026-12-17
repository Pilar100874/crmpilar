import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface UnidadeDisponivel {
  id: string;
  nome: string;
  atual: boolean;
}

export const CHAVE_UNIDADES_DISPONIVEIS = ["minhas-unidades-disponiveis"] as const;

/** Unit a screen filter starts on: the selected one when the screen offers it, else no filter. */
export function filialInicial<T extends string>(
  selecionada: string | null | undefined,
  opcoes: readonly { id: string }[],
  semFiltro: T,
): string | T {
  return selecionada && opcoes.some((o) => o.id === selecionada) ? selecionada : semFiltro;
}

/** Whether the user has more than the unit already in use to pick from. */
export function podeTrocarUnidade(unidades: readonly UnidadeDisponivel[]): boolean {
  return unidades.some((u) => !u.atual);
}

/** Units the signed-in user may pick: all of the company for administrators, the released ones otherwise. */
export function useUnidadesDisponiveis() {
  const consulta = useQuery({
    queryKey: CHAVE_UNIDADES_DISPONIVEIS,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<UnidadeDisponivel[]> => {
      const { data, error } = await (supabase as any).rpc("minhas_unidades_disponiveis");
      if (error) throw error;
      return ((data ?? []) as any[]).map((u) => ({ id: u.id, nome: u.nome, atual: u.atual === true }));
    },
  });
  const unidades = consulta.data ?? [];
  const atual = unidades.find((u) => u.atual) ?? null;
  return { unidades, unidadeId: atual?.id ?? null, unidadeNome: atual?.nome ?? null, carregando: consulta.isLoading };
}

/** Saves the unit the user wants to see. Returns the error message, or null when saved. */
export async function selecionarUnidade(unidadeId: string): Promise<string | null> {
  const { error } = await (supabase as any).rpc("selecionar_minha_unidade", { p_unidade: unidadeId });
  return error ? error.message : null;
}

/**
 * Starts a screen's unit filter on the unit chosen in the main menu, once.
 * The user can still change the filter on the screen afterwards.
 */
export function useFilialPadrao(opcoes: readonly { id: string }[], aplicar: (unidadeId: string) => void) {
  const { unidadeId } = useUnidadesDisponiveis();
  const feito = useRef(false);
  const aplicarRef = useRef(aplicar);
  aplicarRef.current = aplicar;
  useEffect(() => {
    if (feito.current || !unidadeId || opcoes.length === 0) return;
    feito.current = true;
    if (opcoes.some((o) => o.id === unidadeId)) aplicarRef.current(unidadeId);
  }, [unidadeId, opcoes]);
}
