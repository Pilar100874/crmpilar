import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Plus, Trash2, Truck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { SeletorProduto, type ProdutoOpcao } from "@/components/pedidos/SeletorProduto";
import { dataBr, nomeEmpresa, qtd, useContextoInterno } from "@/lib/estoque/contexto";

const sb = supabase as any;
const STATUS: [string, string][] = [["aberto", "Aberto"], ["recebido", "Recebido"], ["cancelado", "Cancelado"]];
type ItemNovo = { produto_id: string; quantidade: string; data_prevista: string };
const itemVazio = (): ItemNovo => ({ produto_id: "", quantidade: "", data_prevista: "" });
const numero = (texto: string) => Number(String(texto).replace(/\./g, "").replace(",", "."));

/** Pedidos de compra: o que foi comprado de cada fornecedor e a data prevista de recebimento de cada item. */
export default function PedidosCompra() {
  const { estabelecimentoId, usuarioId } = useContextoInterno();
  const [params, setParams] = useSearchParams();
  const [lista, setLista] = useState<any[]>([]);
  const [produtos, setProdutos] = useState<ProdutoOpcao[]>([]);
  const [fornecedores, setFornecedores] = useState<any[]>([]);
  const [novo, setNovo] = useState<{ fornecedor_id: string; observacoes: string; itens: ItemNovo[] } | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [excluir, setExcluir] = useState<any | null>(null);

  const carregar = async () => {
    if (!estabelecimentoId) return;
    const { data, error } = await sb.from("compras_pedidos")
      .select("*, empresas:fornecedor_id(nome_fantasia, nome), compras_pedido_itens(*, produtos(nome, codigo))")
      .eq("estabelecimento_id", estabelecimentoId).order("created_at", { ascending: false }).limit(300);
    if (error) return toast.error("Não foi possível carregar os pedidos de compra");
    setLista(data ?? []);
  };
  useEffect(() => {
    if (!estabelecimentoId) return;
    carregar();
    sb.from("produtos").select("id, nome, codigo").eq("estabelecimento_id", estabelecimentoId).eq("ativo", true).order("nome").limit(5000)
      .then(({ data }: any) => setProdutos(data ?? []));
    sb.from("empresas").select("id, nome, nome_fantasia").eq("estabelecimento_id", estabelecimentoId).eq("eh_fornecedor", true).order("nome").limit(2000)
      .then(({ data }: any) => setFornecedores(data ?? []));
  }, [estabelecimentoId]);

  // Atalho vindo do Monitor de Pedidos: já abre o pedido novo com o produto e a quantidade que faltam
  useEffect(() => {
    if (params.get("novo") !== "1") return;
    setNovo({ fornecedor_id: "", observacoes: "", itens: [{ produto_id: params.get("produto") ?? "", quantidade: params.get("quantidade") ?? "", data_prevista: "" }] });
    const limpo = new URLSearchParams(params); ["novo", "produto", "quantidade"].forEach((k) => limpo.delete(k));
    setParams(limpo, { replace: true });
  }, [params]);

  const salvar = async () => {
    if (!novo || !estabelecimentoId) return;
    const itens = novo.itens.filter((i) => i.produto_id || i.quantidade || i.data_prevista);
    if (!itens.length) return toast.error("Adicione ao menos um item");
    for (const [n, i] of itens.entries()) {
      if (!i.produto_id) return toast.error(`Item ${n + 1}: escolha o produto`);
      if (!(numero(i.quantidade) > 0)) return toast.error(`Item ${n + 1}: informe a quantidade`);
      if (!i.data_prevista) return toast.error(`Item ${n + 1}: informe a data prevista de recebimento`);
    }
    setSalvando(true);
    const { data: pedido, error } = await sb.from("compras_pedidos")
      .insert({ estabelecimento_id: estabelecimentoId, fornecedor_id: novo.fornecedor_id || null, observacoes: novo.observacoes.trim() || null, usuario_id: usuarioId })
      .select("id").single();
    if (error) { setSalvando(false); return toast.error("Não foi possível salvar o pedido de compra"); }
    const { error: erroItens } = await sb.from("compras_pedido_itens").insert(itens.map((i) => ({
      pedido_id: pedido.id, estabelecimento_id: estabelecimentoId, produto_id: i.produto_id, quantidade: numero(i.quantidade), data_prevista: i.data_prevista,
    })));
    if (erroItens) { await sb.from("compras_pedidos").delete().eq("id", pedido.id); setSalvando(false); return toast.error("Não foi possível salvar os itens do pedido de compra"); }
    setSalvando(false); setNovo(null); toast.success("Pedido de compra salvo"); carregar();
  };

  const atualizarPedido = async (id: string, campos: any) => { const { error } = await sb.from("compras_pedidos").update(campos).eq("id", id); if (error) toast.error("Não foi possível atualizar o pedido de compra"); carregar(); };
  const atualizarItem = async (id: string, campos: any) => { const { error } = await sb.from("compras_pedido_itens").update(campos).eq("id", id); if (error) toast.error("Não foi possível atualizar o item"); carregar(); };
  const mudarItemNovo = (n: number, campos: Partial<ItemNovo>) => setNovo((atual) => atual && { ...atual, itens: atual.itens.map((i, k) => (k === n ? { ...i, ...campos } : i)) });

  return (
    <div className="space-y-3" data-testid="pedidos-compra">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 text-sm text-muted-foreground">Cada item tem a data prevista de recebimento, usada no Monitor de Pedidos para saber quando o material chega.</p>
        {!novo && <Button size="sm" onClick={() => setNovo({ fornecedor_id: "", observacoes: "", itens: [itemVazio()] })}><Plus className="mr-1 h-4 w-4" />Novo pedido de compra</Button>}
      </div>

      {novo && (
        <Card><CardContent className="space-y-3 p-3">
          <h2 className="font-medium">Novo pedido de compra</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1">
              <Label htmlFor="pc-fornecedor">Fornecedor</Label>
              <Select value={novo.fornecedor_id || "nenhum"} onValueChange={(v) => setNovo({ ...novo, fornecedor_id: v === "nenhum" ? "" : v })}>
                <SelectTrigger id="pc-fornecedor"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="nenhum">Não informado</SelectItem>{fornecedores.map((f) => <SelectItem key={f.id} value={f.id}>{nomeEmpresa(f)}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="min-w-0 space-y-1"><Label htmlFor="pc-obs">Observações</Label><Input id="pc-obs" value={novo.observacoes} onChange={(e) => setNovo({ ...novo, observacoes: e.target.value })} /></div>
          </div>
          <div className="space-y-2">
            {novo.itens.map((item, n) => (
              <div key={n} className="grid gap-2 rounded-md border p-2 sm:grid-cols-[minmax(0,1fr)_7rem_10rem_auto] sm:items-end">
                <div className="min-w-0 space-y-1"><Label htmlFor={`pc-produto-${n}`}>Produto *</Label><SeletorProduto id={`pc-produto-${n}`} produtos={produtos} valor={item.produto_id} aoEscolher={(v) => mudarItemNovo(n, { produto_id: v })} /></div>
                <div className="space-y-1"><Label htmlFor={`pc-qtd-${n}`}>Quantidade *</Label><Input id={`pc-qtd-${n}`} inputMode="decimal" value={item.quantidade} onChange={(e) => mudarItemNovo(n, { quantidade: e.target.value })} /></div>
                <div className="space-y-1"><Label htmlFor={`pc-data-${n}`}>Recebimento previsto *</Label><Input id={`pc-data-${n}`} type="date" value={item.data_prevista} onChange={(e) => mudarItemNovo(n, { data_prevista: e.target.value })} /></div>
                <Button type="button" size="icon" variant="ghost" aria-label={`Remover item ${n + 1}`} disabled={novo.itens.length === 1} onClick={() => setNovo({ ...novo, itens: novo.itens.filter((_, k) => k !== n) })}><Trash2 className="h-4 w-4" /></Button>
              </div>
            ))}
            <Button type="button" size="sm" variant="outline" onClick={() => setNovo({ ...novo, itens: [...novo.itens, itemVazio()] })}><Plus className="mr-1 h-4 w-4" />Adicionar item</Button>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => setNovo(null)}>Cancelar</Button>
            <Button onClick={salvar} disabled={salvando}>{salvando ? "Salvando..." : "Salvar pedido de compra"}</Button>
          </div>
        </CardContent></Card>
      )}

      {!lista.length && !novo && <p className="py-8 text-center text-sm text-muted-foreground">Nenhum pedido de compra lançado ainda.</p>}
      {lista.map((p) => (
        <Card key={p.id}><CardContent className="space-y-2 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <Truck className="h-4 w-4 text-muted-foreground" />
            <span className="min-w-0 flex-1 font-medium">Compra nº {p.numero} · {nomeEmpresa(p.empresas)} <span className="text-xs font-normal text-muted-foreground">{dataBr(p.created_at)}</span></span>
            <Select value={p.status} onValueChange={(v) => atualizarPedido(p.id, { status: v })}>
              <SelectTrigger className="h-8 w-32" aria-label="Situação do pedido de compra"><SelectValue /></SelectTrigger>
              <SelectContent>{STATUS.map(([v, t]) => <SelectItem key={v} value={v}>{t}</SelectItem>)}</SelectContent>
            </Select>
            <Button size="icon" variant="ghost" aria-label="Excluir pedido de compra" onClick={() => setExcluir(p)}><Trash2 className="h-4 w-4" /></Button>
          </div>
          {p.observacoes && <p className="text-xs text-muted-foreground">{p.observacoes}</p>}
          <div className="space-y-1">
            {(p.compras_pedido_itens ?? []).map((i: any) => (
              <div key={i.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="min-w-0 flex-1">{i.produtos?.nome} — {qtd(i.quantidade)}{Number(i.quantidade_recebida) > 0 && <Badge variant="outline" className="ml-2">recebido {qtd(i.quantidade_recebida)}</Badge>}</span>
                <label className="flex items-center gap-1 text-xs text-muted-foreground">Previsto
                  <Input type="date" className="h-8 w-36" defaultValue={i.data_prevista} disabled={p.status !== "aberto"}
                    onBlur={(e) => e.target.value && e.target.value !== i.data_prevista && atualizarItem(i.id, { data_prevista: e.target.value })} />
                </label>
              </div>
            ))}
          </div>
        </CardContent></Card>
      ))}

      <DeleteConfirmDialog open={!!excluir} onOpenChange={(o) => !o && setExcluir(null)} itemName={excluir ? `Compra nº ${excluir.numero}` : undefined}
        onConfirm={async () => { const { error } = await sb.from("compras_pedidos").delete().eq("id", excluir.id); if (error) toast.error("Não foi possível excluir"); setExcluir(null); carregar(); }} />
    </div>
  );
}
