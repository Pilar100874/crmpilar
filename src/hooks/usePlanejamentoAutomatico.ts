import { useEffect, useMemo, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { agendaProducao, cicloDoDia } from "@/lib/producao/agendaProducao";
import { montarEntrada, rotinaAtivaNoDia, type DadosProducao } from "@/lib/producao/dadosProducao";
import { ordensAGerar } from "@/lib/producao/geracaoOrdens";
import { planejar } from "@/lib/producao/planejamento";
import { pendenciasDaLiberacao } from "@/lib/producao/liberacaoRotina";
import { assinaturaDoDia, itensDaLiberacao, lerItensAprovados } from "@/lib/producao/rotinaDoDia";
import { rodarPilotoAutomatico } from "./useProducao";

const sb = supabase as any;

/**
 * Keeps the automatic planning going while a production screen is open: asks the server to create the orders the
 * plan still lacks and keeps today's released sequence up to date after the supervisor's daily opening, while every team is complete and all idle shift time is assigned — again whenever an absence, a stopped machine, a
 * placement, overtime or the orders of the day change. A sequence approved by hand is never overwritten.
 */
export function usePlanejamentoAutomatico(dados: DadosProducao | undefined, hoje: string, estabelecimentoId: string | null | undefined, recarregar: () => unknown) {
  const pendentes = useMemo(() => (dados ? ordensAGerar(dados, hoje).length : 0), [dados, hoje]);
  const pedido = useRef("");
  useEffect(() => {
    if (!dados || !pendentes) return;
    const chave = JSON.stringify(ordensAGerar(dados, hoje));
    if (pedido.current === chave) return;
    pedido.current = chave;
    void rodarPilotoAutomatico().then(r => { if (r.ajustadas) recarregar(); });
  }, [dados, pendentes, hoje]); // eslint-disable-line react-hooks/exhaustive-deps

  const liberado = useRef("");
  useEffect(() => {
    if (!dados || !estabelecimentoId || pendentes) return;
    if (!rotinaAtivaNoDia(dados, hoje).ativa) return;
    // The first release of a day belongs to the supervisor's daily opening; here it is only kept up to date.
    const atual = (dados.diasAprovados ?? []).find(a => a.data === hoje);
    if (!atual || !atual.automatico || !atual.conferido_em) return;
    const entrada = montarEntrada(dados, hoje), ciclo = cicloDoDia(agendaProducao(planejar(entrada), entrada), entrada, hoje, dados.requisicoes);
    const assinatura = assinaturaDoDia(dados, hoje, ciclo);
    if (atual.assinatura === assinatura) return;
    // Nothing is released again while a team is short or someone still has unassigned shift time.
    if (!pendenciasDaLiberacao(ciclo, dados.config, hoje, dados.atividadesRotina ?? [], dados.auxiliosAdiados ?? [], dados.diasCalendario).liberavel) return;
    if (liberado.current === assinatura) return;
    liberado.current = assinatura;
    void gravarLiberacaoDoDia(dados, hoje, estabelecimentoId).then(r => { if (!r.erro) recarregar(); });
  }, [dados, pendentes, hoje, estabelecimentoId]); // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * Writes today's released sequence from the current plan, adding back what was already noted. With `abertura` it also
 * records that the supervisor finished the daily opening, which is what lets the day be released at all.
 */
export async function gravarLiberacaoDoDia(dados: DadosProducao, hoje: string, estabelecimentoId: string, abertura = false): Promise<{ erro: unknown }> {
  const entrada = montarEntrada(dados, hoje), ciclo = cicloDoDia(agendaProducao(planejar(entrada), entrada), entrada, hoje, dados.requisicoes);
  const atual = (dados.diasAprovados ?? []).find(a => a.data === hoje);
  const notas = atual ? await sb.from("producao_apontamentos").select("ordem_id, maquina_id, quantidade_boa").eq("estabelecimento_id", estabelecimentoId).eq("data", hoje).limit(1000) : { data: [], error: null };
  if (notas.error) return { erro: notas.error };
  const linha = { itens: itensDaLiberacao(ciclo, lerItensAprovados(atual?.itens), notas.data ?? []), aprovado_em: new Date().toISOString(), aprovado_por: null, automatico: true, assinatura: assinaturaDoDia(dados, hoje, ciclo) };
  // A refresh must be a plain update: an upsert runs the insert check first, which refuses a row without the opening.
  const { error } = abertura
    ? await sb.from("producao_dias_aprovados").upsert({ estabelecimento_id: estabelecimentoId, data: hoje, ...linha, conferido_em: new Date().toISOString() }, { onConflict: "estabelecimento_id,data" })
    : await sb.from("producao_dias_aprovados").update(linha).eq("estabelecimento_id", estabelecimentoId).eq("data", hoje);
  return { erro: error ?? null };
}
