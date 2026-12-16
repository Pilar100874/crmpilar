import { useEffect, useState } from "react";
import { Loader2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { dividirPedido, type DivisaoPedido } from "@/lib/estoque/separacaoParcial";

interface Props { pedidoId: string | null; cliente?: string; onFechar: () => void; onFeito: (pedidoId: string, saldoId: string) => void }
const sb = supabase as any;
const numero = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
const com = (v: number, unidade?: string | null) => `${numero(v)}${unidade ? ` ${unidade}` : ""}`;
const curto = (id: string) => id.slice(0, 8).toUpperCase();

/** Confirms invoicing only what is already picked: shows what stays in the order and what goes to the balance order. */
export function FaturarParcialDialog({ pedidoId, cliente, onFechar, onFeito }: Props) {
  const [divisao, setDivisao] = useState<DivisaoPedido | null>(null);
  const [erro, setErro] = useState("");
  const [gravando, setGravando] = useState(false);

  useEffect(() => {
    setDivisao(null); setErro("");
    if (!pedidoId) return;
    let ativo = true;
    (async () => {
      const [itens, sep] = await Promise.all([
        sb.from("orcamento_itens").select("id,quantidade,produtos(id,nome,unidade)").eq("orcamento_id", pedidoId).order("id").limit(1000),
        sb.from("estoque_separacoes").select("id").eq("orcamento_id", pedidoId).maybeSingle(),
      ]);
      const coletas = sep.data?.id ? await sb.from("estoque_separacao_coletas").select("id,produto_id,quantidade").eq("separacao_id", sep.data.id).order("id").limit(5000) : { data: [], error: null };
      if (!ativo) return;
      if (itens.error || sep.error || coletas.error) { setErro("Não foi possível ler o pedido. Tente novamente."); return; }
      setDivisao(dividirPedido(
        (itens.data as any[]).filter(i => i.produtos).map(i => ({ produtoId: i.produtos.id, nome: i.produtos.nome, unidade: i.produtos.unidade, quantidade: Number(i.quantidade) || 0 })),
        (coletas.data as any[]).map(c => ({ produtoId: c.produto_id, quantidade: Number(c.quantidade) || 0 }))));
    })();
    return () => { ativo = false; };
  }, [pedidoId]);

  async function confirmar() {
    if (!pedidoId) return;
    setGravando(true);
    const { data, error } = await sb.rpc("estoque_faturar_separado", { p_orcamento: pedidoId });
    setGravando(false);
    if (error) { setErro(error.message || "Não foi possível liberar o pedido."); return; }
    const saldoId = String((data as { saldo_id?: string } | null)?.saldo_id ?? "");
    toast.success(`Pedido liberado para faturar. O que faltou virou o pedido de saldo nº ${curto(saldoId)}.`);
    onFeito(pedidoId, saldoId);
  }

  return <AlertDialog open={!!pedidoId} onOpenChange={aberto => { if (!aberto && !gravando) onFechar(); }}>
    <AlertDialogContent className="max-h-[90vh] overflow-y-auto" data-testid="faturar-parcial">
      <AlertDialogHeader>
        <AlertDialogTitle>Faturar só o que foi separado?</AlertDialogTitle>
        <AlertDialogDescription>Pedido nº {pedidoId ? curto(pedidoId) : ""}{cliente ? ` · ${cliente}` : ""}. O pedido fica com o que já está na vaga e vai para A faturar. O que faltou vira um pedido de saldo, que pode ser separado depois ou excluído.</AlertDialogDescription>
      </AlertDialogHeader>
      {!divisao && !erro && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Lendo o pedido...</p>}
      {divisao && !divisao.pode && <p role="alert" className="flex gap-2 rounded-lg bg-muted p-3 text-sm"><TriangleAlert className="h-4 w-4 shrink-0 text-warning" />{divisao.motivo}</p>}
      {divisao?.pode && <div className="grid gap-3 sm:grid-cols-2">
        <div className="min-w-0 rounded-lg border border-success/40 bg-success/5 p-3"><p className="text-sm font-semibold text-success">Vai para faturar</p>
          <ul className="mt-1 space-y-0.5">{divisao.fica.map(l => <li key={l.produtoId} className="break-words text-sm">{l.nome}: <strong>{com(l.separada, l.unidade)}</strong></li>)}</ul></div>
        <div className="min-w-0 rounded-lg border border-warning/40 bg-warning/5 p-3"><p className="text-sm font-semibold text-warning">Vira pedido de saldo</p>
          <ul className="mt-1 space-y-0.5">{divisao.saldo.map(l => <li key={l.produtoId} className="break-words text-sm">{l.nome}: <strong>{com(l.saldo, l.unidade)}</strong></li>)}</ul></div>
      </div>}
      {erro && <p role="alert" className="flex gap-2 text-sm font-medium text-destructive"><TriangleAlert className="h-4 w-4 shrink-0" />{erro}</p>}
      <AlertDialogFooter>
        <AlertDialogCancel disabled={gravando}>Continuar separando depois</AlertDialogCancel>
        <Button type="button" disabled={!divisao?.pode || gravando} onClick={() => void confirmar()}>{gravando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Faturar o que foi separado</Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
