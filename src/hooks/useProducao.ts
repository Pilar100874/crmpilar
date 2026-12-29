import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useContextoInterno } from "@/lib/estoque/contexto";
import { hojeIso, type DadosProducao } from "@/lib/producao/dadosProducao";
import { carregarDadosProducao, carregarPedidosAbertos, lerComprometidos } from "../../supabase/functions/_shared/producao/carregar.ts";

const sb = supabase as any;

async function carregar(estabelecimentoId: string): Promise<DadosProducao> {
  const [dados, comprometidos, abertos] = await Promise.all([carregarDadosProducao(sb, estabelecimentoId, hojeIso()), sb.rpc("producao_pedidos_comprometidos"), carregarPedidosAbertos(sb, estabelecimentoId)]);
  if (comprometidos.error) throw comprometidos.error;
  return { ...dados, ...abertos, comprometidos: lerComprometidos(comprometidos.data) };
}

let pilotoEmAndamento: Promise<{ ajustadas: number; criadas?: number; erro?: string }> | null = null;
/** Asks the server autopilot to replan now; calls made while one is running share its answer, so a change is never applied twice. */
export function rodarPilotoAutomatico(): Promise<{ ajustadas: number; criadas?: number; erro?: string }> {
  pilotoEmAndamento ??= supabase.functions.invoke("producao-piloto", { body: {} })
    .then(({ data, error }) => (error ? { ajustadas: 0, erro: "Não foi possível acionar o planejamento automático" } : { ajustadas: (Number(data?.ajustadas) || 0) + (Number(data?.criadas) || 0), criadas: Number(data?.criadas) || 0, erro: data?.resultados?.find((r: any) => r.erro)?.erro }))
    .finally(() => { pilotoEmAndamento = null; });
  return pilotoEmAndamento;
}

/**
 * Production was noted or an order was concluded: the server always recalculates the plan (sequence, machines and
 * forecasts), even with the autopilot off, and tells what changed. Waits for a run already in progress.
 */
export async function recalcularAposProducao(): Promise<{ resumo?: string; erro?: string }> {
  await pilotoEmAndamento?.catch(() => null);
  const { data, error } = await supabase.functions.invoke("producao-piloto", { body: { origem: "producao" } });
  if (error) return { erro: "A produção foi registrada, mas não foi possível recalcular o planejamento" };
  const r = data?.resultados?.[0];
  return r?.erro ? { erro: `A produção foi registrada, mas o planejamento não foi ajustado: ${r.erro}` } : { resumo: r?.resumo };
}

/** Everything the production screens plan with, in one read shared by all of them. */
export function useDadosProducao(opcoes?: { enabled?: boolean }) {
  const { estabelecimentoId, usuarioId } = useContextoInterno();
  const consulta = useQuery({ queryKey: ["producao", "dados", estabelecimentoId], enabled: !!estabelecimentoId && opcoes?.enabled !== false, queryFn: () => carregar(estabelecimentoId!), refetchInterval: 60000 });
  const cliente = useQueryClient();
  const atualizar = () => cliente.invalidateQueries({ queryKey: ["producao"] });
  // With the autopilot on, anything saved on a production screen (absence, stopped machine, note) makes the server replan right away.
  const recarregar = () => { const pronto = atualizar(); if (consulta.data?.config.piloto_automatico) void rodarPilotoAutomatico().then(r => r.ajustadas && atualizar()); return pronto; };
  /** Use after a production note or an order conclusion: reloads, recalculates on the server and reports the changes. */
  const recarregarAposProducao = async () => {
    await atualizar();
    const r = await recalcularAposProducao();
    if (r.erro) toast.error(r.erro); else toast.success(r.resumo ? `Produção recalculada: ${r.resumo}` : "Produção recalculada: a sequência e as previsões continuam as mesmas");
    return atualizar();
  };
  return { ...consulta, estabelecimentoId, usuarioId, recarregar, recarregarAposProducao };
}
