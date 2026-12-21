import { supabase } from '@/integrations/supabase/client';

/** Always checks the saved picking and pallet contents, never a cached screen status. */
export async function motivoPreparacaoCarga(pedidoId: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('estoque_motivo_bloqueio_carga', { p_orcamento: pedidoId });
  if (error) throw new Error('Não foi possível conferir a separação e a paletização. Tente novamente.');
  return data || null;
}

export async function validarPedidosParaCarga(linhas: { pedidoId?: string }[]) {
  for (const id of new Set(linhas.map(l => l.pedidoId).filter(Boolean))) {
    const motivo = await motivoPreparacaoCarga(id);
    if (motivo) throw new Error(`Pedido #${id.slice(0, 8)}: ${motivo}`);
  }
}