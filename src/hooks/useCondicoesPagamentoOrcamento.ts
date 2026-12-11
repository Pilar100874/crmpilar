import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { ETAPA_PRIMEIRA_COMPRA, type CondicaoRegra } from "@/lib/orcamento/condicoesPagamento";

/** Condições de pagamento ativas da empresa do sistema e se o cliente ainda não tem nenhum pedido finalizado (primeira compra). */
export function useCondicoesPagamentoOrcamento(estabelecimentoId: string, empresaId?: string | null, orcamentoId?: string | null) {
  const condicoes = useQuery({
    queryKey: ["orcamento-condicoes-pagamento", estabelecimentoId],
    enabled: !!estabelecimentoId,
    queryFn: async (): Promise<CondicaoRegra[]> => {
      const { data, error } = await supabase.from("condicoes_pagamento")
        .select("id, nome, valor_minimo, valor_maximo, ativo, a_vista, tipo_pagamento_id, ajuste_preco_percentual, parcelas, intervalo_dias")
        .eq("estabelecimento_id", estabelecimentoId).order("a_vista", { ascending: false }).order("nome");
      if (error) throw error;
      return (data ?? []) as CondicaoRegra[];
    },
  });
  const tipos = useQuery({
    queryKey: ["orcamento-tipos-pagamento", estabelecimentoId],
    enabled: !!estabelecimentoId,
    queryFn: async (): Promise<{ id: string; nome: string }[]> => {
      const { data, error } = await supabase.from("tipos_pagamento").select("id, nome")
        .eq("estabelecimento_id", estabelecimentoId).eq("ativo", true).order("nome");
      if (error) throw error;
      return data ?? [];
    },
  });
  const primeira = useQuery({
    queryKey: ["orcamento-primeira-compra", empresaId, orcamentoId ?? null],
    enabled: !!empresaId,
    queryFn: async (): Promise<boolean> => {
      let q = supabase.from("orcamentos").select("id", { count: "exact", head: true })
        .eq("empresa_id", empresaId!).eq("etapa", ETAPA_PRIMEIRA_COMPRA);
      if (orcamentoId) q = q.neq("id", orcamentoId);
      const { count, error } = await q;
      if (error) throw error;
      return (count ?? 0) === 0;
    },
  });
  return {
    condicoes: condicoes.data ?? [],
    tipos: tipos.data ?? [],
    carregando: condicoes.isLoading,
    erro: condicoes.isError,
    /** Só é primeira compra quando a consulta confirmou que não há pedido finalizado. */
    primeiraCompra: !!empresaId && primeira.data === true,
  };
}
