import { useEffect, useMemo, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { agendaProducao, cicloDoDia } from "@/lib/producao/agendaProducao";
import { montarEntrada, type DadosProducao } from "@/lib/producao/dadosProducao";
import { ordensAGerar } from "@/lib/producao/geracaoOrdens";
import { planejar } from "@/lib/producao/planejamento";
import { pendenciasDaLiberacao } from "@/lib/producao/liberacaoRotina";
import { assinaturaDoDia, itensDaLiberacao, lerItensAprovados } from "@/lib/producao/rotinaDoDia";
import { rodarPilotoAutomatico } from "./useProducao";

const sb = supabase as any;

/**
 * Keeps the automatic planning going while a production screen is open: asks the server to create the orders the
 * plan still lacks and releases today's sequence by itself, once the supervisor has completed every team and assigned all idle shift time — again whenever an absence, a stopped machine, a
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
    const entrada = montarEntrada(dados, hoje), ciclo = cicloDoDia(agendaProducao(planejar(entrada), entrada), entrada, hoje, dados.requisicoes);
    const atual = (dados.diasAprovados ?? []).find(a => a.data === hoje), assinatura = assinaturaDoDia(dados, hoje, ciclo);
    if (atual ? !atual.automatico || atual.assinatura === assinatura : !ciclo.itens.length) return;
    // Nothing is released (or released again) while a team is short or someone still has unassigned shift time.
    if (!pendenciasDaLiberacao(ciclo, dados.config, hoje, dados.atividadesRotina ?? [], dados.auxiliosAdiados ?? []).liberavel) return;
    if (liberado.current === assinatura) return;
    liberado.current = assinatura;
    void (async () => {
      const notas = atual ? await sb.from("producao_apontamentos").select("ordem_id, maquina_id, quantidade_boa").eq("estabelecimento_id", estabelecimentoId).eq("data", hoje).limit(1000) : { data: [], error: null };
      if (notas.error) return;
      const { error } = await sb.from("producao_dias_aprovados").upsert({ estabelecimento_id: estabelecimentoId, data: hoje, itens: itensDaLiberacao(ciclo, lerItensAprovados(atual?.itens), notas.data ?? []), aprovado_em: new Date().toISOString(), aprovado_por: null, automatico: true, assinatura }, { onConflict: "estabelecimento_id,data" });
      if (!error) recarregar();
    })();
  }, [dados, pendentes, hoje, estabelecimentoId]); // eslint-disable-line react-hooks/exhaustive-deps
}
