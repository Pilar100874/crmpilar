import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Factory, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { SeletorProduto, type ProdutoOpcao } from "@/components/pedidos/SeletorProduto";
import { dataBr, qtd, useContextoInterno } from "@/lib/estoque/contexto";

const sb = supabase as any;
const STATUS: [string, string][] = [["aberta", "Aberta"], ["em_producao", "Em produção"], ["concluida", "Concluída"], ["cancelada", "Cancelada"]];
const numero = (texto: string) => Number(String(texto).replace(/\./g, "").replace(",", "."));
const curto = (id?: string | null) => (id ? id.slice(0, 8).toUpperCase() : "");

/** Ordens de produção: o que está sendo produzido na empresa e a data prevista para ficar pronto. */
export default function OrdensProducao() {
  const { estabelecimentoId, usuarioId } = useContextoInterno();
  const [params, setParams] = useSearchParams();
  const [lista, setLista] = useState<any[]>([]);
  const [produtos, setProdutos] = useState<ProdutoOpcao[]>([]);
  const [novo, setNovo] = useState<{ produto_id: string; quantidade: string; data_prevista: string; orcamento_id: string; observacoes: string } | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [excluir, setExcluir] = useState<any | null>(null);

  const carregar = async () => {
    if (!estabelecimentoId) return;
    const { data, error } = await sb.from("producao_ordens").select("*, produtos(nome, codigo)")
      .eq("estabelecimento_id", estabelecimentoId).order("data_prevista", { ascending: true }).limit(500);
    if (error) return toast.error("Não foi possível carregar as ordens de produção");
    setLista(data ?? []);
  };
  useEffect(() => {
    if (!estabelecimentoId) return;
    carregar();
    sb.from("produtos").select("id, nome, codigo").eq("estabelecimento_id", estabelecimentoId).eq("ativo", true).eq("produzido", true).order("nome").limit(5000)
      .then(({ data }: any) => setProdutos(data ?? []));
  }, [estabelecimentoId]);

  // Atalho vindo do Monitor de Pedidos: abre a ordem nova já ligada ao pedido
  useEffect(() => {
    if (params.get("novo") !== "1") return;
    setNovo({ produto_id: params.get("produto") ?? "", quantidade: params.get("quantidade") ?? "", data_prevista: "", orcamento_id: params.get("pedido") ?? "", observacoes: "" });
    const limpo = new URLSearchParams(params); ["novo", "produto", "quantidade", "pedido"].forEach((k) => limpo.delete(k));
    setParams(limpo, { replace: true });
  }, [params]);

  const salvar = async () => {
    if (!novo || !estabelecimentoId) return;
    if (!novo.produto_id) return toast.error("Escolha o produto");
    if (!(numero(novo.quantidade) > 0)) return toast.error("Informe a quantidade");
    if (!novo.data_prevista) return toast.error("Informe a data prevista para ficar pronto");
    setSalvando(true);
    const { error } = await sb.from("producao_ordens").insert({
      estabelecimento_id: estabelecimentoId, produto_id: novo.produto_id, quantidade: numero(novo.quantidade), data_prevista: novo.data_prevista,
      orcamento_id: novo.orcamento_id || null, observacoes: novo.observacoes.trim() || null, usuario_id: usuarioId,
    });
    setSalvando(false);
    if (error) return toast.error("Não foi possível salvar a ordem de produção");
    setNovo(null); toast.success("Ordem de produção salva"); carregar();
  };
  const atualizar = async (id: string, campos: any) => { const { error } = await sb.from("producao_ordens").update(campos).eq("id", id); if (error) toast.error("Não foi possível atualizar a ordem"); carregar(); };

  return (
    <div className="min-w-0 space-y-4 p-3 sm:p-6" data-testid="ordens-producao">
      <header className="flex flex-wrap items-center gap-2">
        <Factory className="h-6 w-6 text-primary" />
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold sm:text-2xl">Ordens de Produção</h1>
          <p className="text-sm text-muted-foreground">Produtos feitos na empresa e a previsão de ficarem prontos. Aparecem no Monitor de Pedidos.</p>
        </div>
        {!novo && <Button onClick={() => setNovo({ produto_id: "", quantidade: "", data_prevista: "", orcamento_id: "", observacoes: "" })}><Plus className="mr-1 h-4 w-4" />Nova ordem</Button>}
      </header>

      {novo && (
        <Card><CardContent className="space-y-3 p-3">
          <h2 className="font-medium">Nova ordem de produção{novo.orcamento_id && <span className="text-sm font-normal text-muted-foreground"> · para o pedido {curto(novo.orcamento_id)}</span>}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_8rem_11rem]">
            <div className="min-w-0 space-y-1"><Label htmlFor="op-produto">Produto produzido *</Label><SeletorProduto id="op-produto" produtos={produtos} valor={novo.produto_id} aoEscolher={(v) => setNovo({ ...novo, produto_id: v })} /></div>
            <div className="space-y-1"><Label htmlFor="op-qtd">Quantidade *</Label><Input id="op-qtd" inputMode="decimal" value={novo.quantidade} onChange={(e) => setNovo({ ...novo, quantidade: e.target.value })} /></div>
            <div className="space-y-1"><Label htmlFor="op-data">Previsão de ficar pronto *</Label><Input id="op-data" type="date" value={novo.data_prevista} onChange={(e) => setNovo({ ...novo, data_prevista: e.target.value })} /></div>
          </div>
          <div className="space-y-1"><Label htmlFor="op-obs">Observações</Label><Input id="op-obs" value={novo.observacoes} onChange={(e) => setNovo({ ...novo, observacoes: e.target.value })} /></div>
          {!produtos.length && <p className="text-xs text-muted-foreground">Nenhum produto está marcado como produzido na empresa. Marque no cadastro do produto.</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => setNovo(null)}>Cancelar</Button>
            <Button onClick={salvar} disabled={salvando}>{salvando ? "Salvando..." : "Salvar ordem"}</Button>
          </div>
        </CardContent></Card>
      )}

      {!lista.length && !novo && <p className="py-8 text-center text-sm text-muted-foreground">Nenhuma ordem de produção lançada ainda.</p>}
      <div className="grid gap-2 lg:grid-cols-2">
        {lista.map((o) => (
          <Card key={o.id}><CardContent className="space-y-2 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1 font-medium">OP nº {o.numero} · {o.produtos?.nome}</span>
              <Button size="icon" variant="ghost" aria-label="Excluir ordem de produção" onClick={() => setExcluir(o)}><Trash2 className="h-4 w-4" /></Button>
            </div>
            <p className="text-sm text-muted-foreground">
              Quantidade {qtd(o.quantidade)} · criada em {dataBr(o.created_at)}
              {o.orcamento_id && <> · <Link className="underline" to={`/monitor-pedidos?aba=pedido&pedido=${o.orcamento_id}`}>pedido {curto(o.orcamento_id)}</Link></>}
            </p>
            {o.observacoes && <p className="text-xs text-muted-foreground">{o.observacoes}</p>}
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1 text-xs text-muted-foreground">Previsão
                <Input type="date" className="h-8 w-36" defaultValue={o.data_prevista} disabled={["concluida", "cancelada"].includes(o.status)}
                  onBlur={(e) => e.target.value && e.target.value !== o.data_prevista && atualizar(o.id, { data_prevista: e.target.value })} />
              </label>
              <Select value={o.status} onValueChange={(v) => atualizar(o.id, { status: v })}>
                <SelectTrigger className="h-8 w-36" aria-label="Situação da ordem de produção"><SelectValue /></SelectTrigger>
                <SelectContent>{STATUS.map(([v, t]) => <SelectItem key={v} value={v}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </CardContent></Card>
        ))}
      </div>

      <DeleteConfirmDialog open={!!excluir} onOpenChange={(a) => !a && setExcluir(null)} itemName={excluir ? `OP nº ${excluir.numero}` : undefined}
        onConfirm={async () => { const { error } = await sb.from("producao_ordens").delete().eq("id", excluir.id); if (error) toast.error("Não foi possível excluir"); setExcluir(null); carregar(); }} />
    </div>
  );
}
