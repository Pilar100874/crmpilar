import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2, Warehouse } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { toast } from "sonner";

interface Deposito { id: string; nome: string; ativo: boolean }

const mensagem = (erro: { code?: string; message: string }) =>
  erro.code === "23505" ? "Já existe um depósito com este nome nesta unidade." : erro.message;

/** Names of the warehouses (depósitos) of one company unit. */
export function UnidadeDepositos({ unidadeId, estabelecimentoId }: { unidadeId: string | null; estabelecimentoId: string | null }) {
  const [depositos, setDepositos] = useState<Deposito[]>([]);
  const [nome, setNome] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [excluir, setExcluir] = useState<Deposito | null>(null);
  const sb = supabase as any;

  const carregar = useCallback(async () => {
    if (!unidadeId) { setDepositos([]); return; }
    const { data, error } = await sb.from("estoque_depositos").select("id, nome, ativo").eq("unidade_id", unidadeId).order("nome");
    if (error) { toast.error(error.message); return; }
    setDepositos(data ?? []);
  }, [unidadeId]);
  useEffect(() => { carregar(); }, [carregar]);

  if (!unidadeId) return <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Salve a unidade primeiro para cadastrar os depósitos dela.</p>;

  const adicionar = async () => {
    const limpo = nome.trim();
    if (!limpo) { toast.error("Informe o nome do depósito."); return; }
    if (!estabelecimentoId) { toast.error("Não foi possível identificar a empresa desta unidade."); return; }
    setSalvando(true);
    const { error } = await sb.from("estoque_depositos").insert({ estabelecimento_id: estabelecimentoId, unidade_id: unidadeId, nome: limpo });
    setSalvando(false);
    if (error) { toast.error(mensagem(error)); return; }
    setNome(""); toast.success("Depósito criado."); carregar();
  };

  const renomear = async (d: Deposito, novo: string) => {
    const limpo = novo.trim();
    if (!limpo || limpo === d.nome) { carregar(); return; }
    const { error } = await sb.from("estoque_depositos").update({ nome: limpo, updated_at: new Date().toISOString() }).eq("id", d.id);
    if (error) toast.error(mensagem(error)); else toast.success("Nome do depósito alterado.");
    carregar();
  };

  const alternar = async (d: Deposito, ativo: boolean) => {
    const { error } = await sb.from("estoque_depositos").update({ ativo, updated_at: new Date().toISOString() }).eq("id", d.id);
    if (error) toast.error(error.message);
    carregar();
  };

  const confirmarExclusao = async () => {
    if (!excluir) return;
    setSalvando(true);
    const { error } = await sb.from("estoque_depositos").delete().eq("id", excluir.id);
    setSalvando(false);
    if (error) { toast.error(error.message); return; }
    setExcluir(null); toast.success("Depósito excluído."); carregar();
  };

  return (
    <div className="space-y-3" data-testid="depositos-unidade">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1 space-y-1">
          <Label htmlFor="deposito-nome">Nome do depósito</Label>
          <Input id="deposito-nome" value={nome} maxLength={80} placeholder="Ex.: Depósito central" onChange={(e) => setNome(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); adicionar(); } }} />
        </div>
        <Button type="button" onClick={adicionar} disabled={salvando} className="w-full sm:w-auto"><Plus className="mr-2 h-4 w-4" />Adicionar depósito</Button>
      </div>
      {depositos.length === 0 ? (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Nenhum depósito cadastrado nesta unidade.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {depositos.map((d) => (
            <li key={d.id} className="flex min-w-0 items-center gap-2 px-3 py-2" data-testid="deposito-linha">
              <Warehouse className="h-4 w-4 shrink-0 text-primary" />
              <Input key={d.nome} defaultValue={d.nome} maxLength={80} aria-label={`Nome do depósito ${d.nome}`} className="h-8 min-w-0 flex-1"
                onBlur={(e) => renomear(d, e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); (e.target as HTMLInputElement).blur(); } }} />
              <label className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                <Switch checked={d.ativo} onCheckedChange={(v) => alternar(d, v)} aria-label={`Depósito ${d.nome} ativo`} />
                <span className="max-sm:sr-only">{d.ativo ? "Ativo" : "Inativo"}</span>
              </label>
              <Button type="button" size="icon" variant="ghost" className="h-8 w-8 shrink-0" aria-label={`Excluir depósito ${d.nome}`} onClick={() => setExcluir(d)}><Trash2 className="h-4 w-4" /></Button>
            </li>
          ))}
        </ul>
      )}
      <DeleteConfirmDialog open={!!excluir} onOpenChange={(o) => !o && setExcluir(null)} onConfirm={confirmarExclusao} itemName={excluir?.nome} isLoading={salvando} />
    </div>
  );
}
