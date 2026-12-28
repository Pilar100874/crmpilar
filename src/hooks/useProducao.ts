import { useQuery, useQueryClient } from "@tanstack/react-query";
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

/** Everything the production screens plan with, in one read shared by all of them. */
export function useDadosProducao() {
  const { estabelecimentoId, usuarioId } = useContextoInterno();
  const consulta = useQuery({ queryKey: ["producao", "dados", estabelecimentoId], enabled: !!estabelecimentoId, queryFn: () => carregar(estabelecimentoId!), refetchInterval: 60000 });
  const cliente = useQueryClient();
  const atualizar = () => cliente.invalidateQueries({ queryKey: ["producao"] });
  // With the autopilot on, anything saved on a production screen (absence, stopped machine, note) makes the server replan right away.
  const recarregar = () => { const pronto = atualizar(); if (consulta.data?.config.piloto_automatico) void rodarPilotoAutomatico().then(r => r.ajustadas && atualizar()); return pronto; };
  return { ...consulta, estabelecimentoId, usuarioId, recarregar };
}
