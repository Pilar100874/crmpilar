import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { lerNomesUsuarios } from "@/lib/estoque/quemSeparou";
import { travadosPorOutros, type TravaItem } from "@/lib/estoque/travasSeparacao";

const INTERVALO_MS = 8000;
export interface ItemParaTravar { orcamento_id: string; produto_id: string }

/**
 * Item locks between operators picking at the same time. The list is read again every few seconds, so each
 * operator sees what the others are picking; `travar` replaces this operator's locks by the items of his stop.
 */
export function useTravasSeparacao(estabelecimentoId: string | null, usuarioId: string | null) {
  const [travas, setTravas] = useState<TravaItem[]>([]);
  const [relogio, setRelogio] = useState(() => Date.now());

  const ler = useCallback(async () => {
    if (!estabelecimentoId) return;
    const { data, error } = await supabase.from("estoque_separacao_travas").select("orcamento_id,produto_id,usuario_id,travado_em").eq("estabelecimento_id", estabelecimentoId).limit(1000);
    if (error || !data) return;
    const nomes = await lerNomesUsuarios(data.map(t => t.usuario_id)).catch(() => new Map<string, string>());
    setTravas(data.map(t => ({ ...t, nome: nomes.get(t.usuario_id) })));
    setRelogio(Date.now());
  }, [estabelecimentoId]);
  useEffect(() => { void ler(); const timer = setInterval(() => void ler(), INTERVALO_MS); return () => clearInterval(timer); }, [ler]);

  const travar = useCallback(async (itens: ItemParaTravar[]) => {
    const { data, error } = await supabase.rpc("estoque_travar_itens", { p_itens: itens as any });
    if (error) throw error;
    setTravas(((data as any[]) ?? []).map(t => ({ orcamento_id: t.orcamento_id, produto_id: t.produto_id, usuario_id: t.usuario_id, nome: t.nome })));
    setRelogio(Date.now());
  }, []);
  const liberar = useCallback(() => { void supabase.rpc("estoque_travar_itens", { p_itens: [] as any }).then(() => undefined, () => undefined); }, []);

  const deOutros = useMemo(() => travadosPorOutros(travas, usuarioId, new Date(relogio)), [travas, usuarioId, relogio]);
  // The set only changes identity when its content does, so the plan is not rebuilt at every reading.
  const assinatura = [...deOutros.keys()].sort().join("|");
  const travados = useMemo(() => new Set(assinatura ? assinatura.split("|") : []), [assinatura]);
  return { travados, deOutros, travar, liberar };
}
