import { useState } from "react";
import { FileDown } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { DadosProducao } from "@/lib/producao/dadosProducao";
import { fechamentoDoDia, lerItensAprovados } from "@/lib/producao/rotinaDoDia";
import { nomesDe, sb } from "./comum";

/** Downloads the supervisor's goals follow-up of a day: what was released against what was noted so far. */
export function DocumentoMetas({ dados, dia, estabelecimentoId, className }: { dados: DadosProducao; dia: string; estabelecimentoId: string; className?: string }) {
  const [gerando, setGerando] = useState(false);
  const gerar = async () => {
    setGerando(true);
    try {
      const inicio = `${dia}T00:00:00`, fim = `${dia}T23:59:59`;
      const [liberado, notas, faltas, paradas, pessoas] = await Promise.all([
        sb.from("producao_dias_aprovados").select("itens, aprovado_em, automatico, aprovador:usuarios!producao_dias_aprovados_aprovado_por_fkey(nome)").eq("estabelecimento_id", estabelecimentoId).eq("data", dia).maybeSingle(),
        sb.from("producao_apontamentos").select("ordem_id, maquina_id, quantidade_boa, quantidade_perda").eq("estabelecimento_id", estabelecimentoId).eq("data", dia).limit(1000),
        sb.from("producao_faltas").select("funcionario_id").eq("estabelecimento_id", estabelecimentoId).eq("data", dia).limit(1000),
        sb.from("producao_paradas").select("maquina_id, inicio, fim").eq("estabelecimento_id", estabelecimentoId).lte("inicio", new Date(fim).toISOString()).or(`fim.is.null,fim.gte.${new Date(inicio).toISOString()}`).limit(1000),
        sb.from("usuarios").select("id, nome").eq("estabelecimento_id", estabelecimentoId).limit(1000),
      ]);
      const erro = liberado.error || notas.error || faltas.error || paradas.error || pessoas.error;
      if (erro) throw erro;
      if (!liberado.data) return void toast.error("A sequência deste dia não foi liberada, então não há metas para acompanhar");
      const nomes = nomesDe(dados), nomePessoa = new Map<string, string>((pessoas.data ?? []).map((p: any) => [p.id, p.nome]));
      const { gerarPdfAcompanhamentoMetas } = await import("@/lib/producao/pdfAcompanhamentoMetas");
      gerarPdfAcompanhamentoMetas({
        dia, fechamento: fechamentoDoDia(lerItensAprovados(liberado.data.itens), notas.data ?? []),
        liberacao: `Sequência liberada ${liberado.data.automatico ? "automaticamente" : `por ${liberado.data.aprovador?.nome ?? "encarregado"}`} às ${new Date(liberado.data.aprovado_em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`,
        ausentes: [...new Set<string>((faltas.data ?? []).map((f: any) => nomePessoa.get(f.funcionario_id) ?? "Funcionário"))].sort(),
        paradas: [...new Set<string>((paradas.data ?? []).map((p: any) => nomes.maquina(p.maquina_id)))].sort(),
        nomeProduto: nomes.produto, nomeMaquina: nomes.maquina,
      });
    } catch { toast.error("Não foi possível gerar o documento de metas"); } finally { setGerando(false); }
  };
  return <Button size="sm" variant="outline" className={className} disabled={gerando} onClick={gerar} data-testid="documento-metas"><FileDown className="mr-1 h-4 w-4" />{gerando ? "Gerando..." : "Documento de metas (PDF)"}</Button>;
}
