import { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fichasDe, type DadosProducao } from "@/lib/producao/dadosProducao";
import type { LinhaAgenda } from "@/lib/producao/linhasAgenda";
import { mensagemErro, numero, sb } from "./comum";

/** Turns a customer item that has no production order yet into one, linked to its order. */
export function CriarOrdemPedido({ dados, linha, hoje, usuarioId, estabelecimentoId, recarregar }: { dados: DadosProducao; linha: LinhaAgenda; hoje: string; usuarioId: string | null; estabelecimentoId: string; recarregar: () => void }) {
  const [quantidade, setQuantidade] = useState(String(linha.quantidade).replace(".", ",")), [gravando, setGravando] = useState(false);
  const criar = async () => {
    if (!(numero(quantidade) > 0)) return toast.error("Informe a quantidade a produzir");
    setGravando(true);
    const { error } = await sb.from("producao_ordens").insert({
      estabelecimento_id: estabelecimentoId, produto_id: linha.produtoId, quantidade: numero(quantidade), data_prevista: linha.prazo || hoje, data_necessaria: null,
      orcamento_id: linha.pedidoId, motivo: "pedido_cliente", motivo_detalhe: linha.necessidade ?? null, usuario_id: usuarioId, unidade_id: fichasDe(dados)[linha.produtoId]?.unidade_id ?? null,
    });
    setGravando(false);
    if (error) return toast.error(mensagemErro(error, "Não foi possível criar a ordem de produção do pedido"));
    toast.success("Ordem de produção criada e colocada na fila"); recarregar();
  };
  return <div className="flex flex-wrap items-center gap-1.5" data-testid="criar-ordem-pedido">
    <label className="flex items-center gap-1 text-[11px] text-muted-foreground">Qtd.<Input aria-label="Quantidade a produzir" className="h-7 w-20 text-xs" inputMode="decimal" value={quantidade} onChange={e => setQuantidade(e.target.value)} /></label>
    <Button size="sm" className="h-7 px-2.5 text-xs" disabled={gravando} onClick={criar}><Plus className="mr-1 h-3.5 w-3.5" />Criar ordem</Button>
  </div>;
}
