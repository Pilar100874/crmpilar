import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { lerQuemSeparou } from "@/lib/estoque/quemSeparou";
import { avisoRetirarDaSeparacao, type SeparacaoNaOrigem } from "@/lib/estoque/vagasSeparacao";

/** Orders whose picking is undone when their slot is emptied (same stages as the database rule). */
const ETAPAS = ["pedido", "a_faturar"];
const emLotes = <T,>(lista: T[], tamanho = 100) => Array.from({ length: Math.ceil(lista.length / tamanho) }, (_, i) => lista.slice(i * tamanho, (i + 1) * tamanho));

/** Warning for a move whose origins hold picked orders. Only informs: the move stays allowed. */
export function useAvisoSeparacao(origens: string[], codigoDe: (id: string) => string, ativo = true) {
  const ids = [...new Set(origens.filter(Boolean))].sort();
  const { data } = useQuery({
    queryKey: ["aviso-separacao", ids],
    enabled: ativo && ids.length > 0,
    staleTime: 0,
    queryFn: async () => {
      const lidas: any[] = [];
      for (const lote of emLotes(ids)) {
        // An order holds one slot in each sector it was picked from.
        const { data, error } = await (supabase as any).from("estoque_separacao_vagas")
          .select("id,vaga_id,separacao:estoque_separacoes(id,orcamento_id,status,criado_por,orcamentos(etapa,customers(nome),empresas!orcamentos_empresa_id_fkey(nome_fantasia,nome)))").in("vaga_id", lote);
        if (error) throw error;
        lidas.push(...((data ?? []) as any[]).filter(v => v.separacao).map(v => ({ ...v.separacao, vaga_id: v.vaga_id })));
      }
      const abertas = lidas.filter(s => ETAPAS.includes(s.orcamentos?.etapa ?? ""));
      const quem = await lerQuemSeparou(abertas);
      return abertas.map(s => ({ vagaId: s.vaga_id as string, pedidoId: s.orcamento_id as string, status: s.status as string, separadoPor: quem.get(s.id) ?? [],
        cliente: s.orcamentos?.empresas?.nome_fantasia || s.orcamentos?.empresas?.nome || s.orcamentos?.customers?.nome || "cliente não informado" }));
    },
  });
  if (!ativo || !ids.length) return null;
  const naOrigem: SeparacaoNaOrigem[] = (data ?? []).filter(s => ids.includes(s.vagaId)).map(s => ({ ...s, vaga: codigoDe(s.vagaId) }));
  return avisoRetirarDaSeparacao(naOrigem);
}
