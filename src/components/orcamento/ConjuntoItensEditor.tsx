import { cubagemProdutoCompleta } from "@/lib/cubagem/calculosCubagem";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { Plus, Trash2, Check, ChevronsUpDown, PackageOpen } from "lucide-react";
import { Produto } from "@/types/orcamento";

interface ConjuntoItem {
  id: string;
  produto_id: string;
  quantidade_padrao: number;
  preco_padrao?: number;
  ordem: number;
  produto?: Produto;
}

interface ConjuntoItensEditorProps {
  conjuntoId: string;
  onClose: () => void;
}

export function ConjuntoItensEditor({ conjuntoId, onClose }: ConjuntoItensEditorProps) {
  const [items, setItems] = useState<ConjuntoItem[]>([]);
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [loading, setLoading] = useState(true);
  const [conjuntoNome, setConjuntoNome] = useState("");
  const [seletorAberto, setSeletorAberto] = useState(false);
  const [removendo, setRemovendo] = useState<ConjuntoItem | null>(null);
  
  const [newItem, setNewItem] = useState({
    produto_id: "",
    quantidade_padrao: 1,
    preco_padrao: 0
  });

  useEffect(() => {
    loadData();
  }, [conjuntoId]);

  const loadData = async () => {
    try {
      setLoading(true);

      // Carregar nome do conjunto
      const { data: conjuntoData } = await supabase
        .from("orcamento_conjuntos_usuario")
        .select("nome")
        .eq("id", conjuntoId)
        .single();

      if (conjuntoData) {
        setConjuntoNome(conjuntoData.nome);
      }

      // Carregar itens do conjunto
      const { data: itemsData, error: itemsError } = await supabase
        .from("orcamento_conjuntos_itens")
        .select(`
          *,
          produto:produtos(*, estoque:estoque_saldo)
        `)
        .eq("conjunto_id", conjuntoId)
        .order("ordem", { ascending: true });

      if (itemsError) throw itemsError;
      setItems(itemsData || []);

      // Carregar produtos disponíveis
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Usuário não autenticado");

      const { data: userData } = await supabase
        .from("usuarios")
        .select("estabelecimento_id")
        .eq("auth_user_id", user.id)
        .single();

      const { data: produtosData, error: produtosError } = await supabase
        .from("produtos")
        .select("*, estoque:estoque_saldo")
        .eq("estabelecimento_id", userData?.estabelecimento_id)
        .eq("ativo", true)
        .eq("comercializavel", true)
        .order("nome");

      if (produtosError) throw produtosError;
      // Só entram no orçamento produtos com cubagem e peso cadastrados
      setProdutos((produtosData || []).filter(cubagemProdutoCompleta));
    } catch (error: any) {
      console.error("Erro ao carregar dados:", error);
      toast.error("Erro ao carregar dados");
    } finally {
      setLoading(false);
    }
  };

  const handleAddItem = async () => {
    if (!newItem.produto_id) {
      toast.error("Selecione um produto");
      return;
    }

    // Verificar se o produto já existe no conjunto
    const produtoJaExiste = items.some(item => item.produto_id === newItem.produto_id);
    if (produtoJaExiste) {
      toast.error("Este produto já está no conjunto");
      return;
    }

    try {
      const maxOrdem = items.length > 0 ? Math.max(...items.map(i => i.ordem)) : 0;

      const { error } = await supabase
        .from("orcamento_conjuntos_itens")
        .insert({
          conjunto_id: conjuntoId,
          produto_id: newItem.produto_id,
          quantidade_padrao: newItem.quantidade_padrao,
          preco_padrao: newItem.preco_padrao || null,
          ordem: maxOrdem + 1
        });

      if (error) throw error;
      
      toast.success("Item adicionado com sucesso!");
      setNewItem({ produto_id: "", quantidade_padrao: 1, preco_padrao: 0 });
      loadData();
    } catch (error: any) {
      console.error("Erro ao adicionar item:", error);
      toast.error("Erro ao adicionar item");
    }
  };

  const handleRemoveItem = async (id: string) => {
    try {
      const { error } = await supabase
        .from("orcamento_conjuntos_itens")
        .delete()
        .eq("id", id);

      if (error) throw error;
      
      toast.success("Item removido com sucesso!");
      setRemovendo(null);
      loadData();
    } catch (error: any) {
      console.error("Erro ao remover item:", error);
      toast.error("Erro ao remover item");
    }
  };

  const handleUpdateItem = async (id: string, field: string, value: number) => {
    try {
      const { error } = await supabase
        .from("orcamento_conjuntos_itens")
        .update({ [field]: value } as any)
        .eq("id", id);

      if (error) throw error;
      
      // Atualizar localmente
      setItems(items.map(item => 
        item.id === id ? { ...item, [field]: value } : item
      ));
    } catch (error: any) {
      console.error("Erro ao atualizar item:", error);
      toast.error("Erro ao atualizar item");
    }
  };

  const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const jaNoConjunto = new Set(items.map((i) => i.produto_id));
  const produtoEscolhido = produtos.find((p) => p.id === newItem.produto_id);
  const total = items.reduce((soma, i) => soma + (i.quantidade_padrao || 0) * (i.preco_padrao || 0), 0);

  // Conteúdo da tela "Gerenciar itens", mostrado dentro da janela de conjuntos (sem abrir outra janela por cima).
  return (
    <>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4" aria-label={`Itens do conjunto ${conjuntoNome}`}>
        <section className="rounded-lg border border-border bg-card">
          <h4 className="border-b border-border bg-muted/40 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Adicionar item
          </h4>
          <div className="flex flex-wrap items-end gap-3 p-3">
            <div className="min-w-[200px] flex-1 space-y-1.5">
              <Label htmlFor="conjunto-produto">Produto *</Label>
              <Popover open={seletorAberto} onOpenChange={setSeletorAberto}>
                <PopoverTrigger asChild>
                  <button
                    id="conjunto-produto"
                    type="button"
                    role="combobox"
                    aria-expanded={seletorAberto}
                    className="flex h-10 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-background px-3 text-left text-sm"
                  >
                    <span className={cn("min-w-0 flex-1 truncate", !produtoEscolhido && "text-muted-foreground")}>
                      {produtoEscolhido?.nome ?? "Selecione o produto"}
                    </span>
                    <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-60" />
                  </button>
                </PopoverTrigger>
                <PopoverContent align="start" collisionPadding={8} className="w-[var(--radix-popover-trigger-width)] p-0">
                  <Command>
                    <CommandInput placeholder="Buscar produto..." />
                    <CommandList className="max-h-[min(16rem,var(--radix-popover-content-available-height))]">
                      <CommandEmpty>Nenhum produto encontrado.</CommandEmpty>
                      <CommandGroup>
                        {produtos.map((produto) => {
                          const usado = jaNoConjunto.has(produto.id);
                          return (
                            <CommandItem
                              key={produto.id}
                              value={`${produto.nome} ${produto.id}`}
                              disabled={usado}
                              onSelect={() => {
                                setNewItem({ ...newItem, produto_id: produto.id });
                                setSeletorAberto(false);
                              }}
                            >
                              <Check className={cn("mr-2 h-4 w-4 shrink-0", produto.id === newItem.produto_id ? "opacity-100" : "opacity-0")} />
                              <span className="min-w-0 flex-1 break-words">{produto.nome}</span>
                              {usado && <span className="ml-2 shrink-0 text-xs text-muted-foreground">já está</span>}
                            </CommandItem>
                          );
                        })}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>
            <div className="w-28 space-y-1.5">
              <Label htmlFor="conjunto-quantidade">Quantidade</Label>
              <Input
                id="conjunto-quantidade"
                type="number"
                min="0"
                step="0.01"
                value={newItem.quantidade_padrao}
                onChange={(e) => setNewItem({ ...newItem, quantidade_padrao: parseFloat(e.target.value) || 0 })}
              />
            </div>
            <div className="w-32 space-y-1.5">
              <Label htmlFor="conjunto-preco">Preço (opcional)</Label>
              <Input
                id="conjunto-preco"
                type="number"
                min="0"
                step="0.01"
                value={newItem.preco_padrao}
                onChange={(e) => setNewItem({ ...newItem, preco_padrao: parseFloat(e.target.value) || 0 })}
                placeholder="0,00"
              />
            </div>
            <Button onClick={handleAddItem} className="ml-auto">
              <Plus className="mr-1.5 h-4 w-4" />
              Adicionar Item
            </Button>
          </div>
        </section>

        <section className="rounded-lg border border-border bg-card">
          <h4 className="flex items-center justify-between border-b border-border bg-muted/40 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <span>Itens do conjunto</span>
            <span className="rounded-full bg-background px-2 py-0.5 text-[11px] normal-case tracking-normal text-foreground">
              {items.length} {items.length === 1 ? "item" : "itens"}
            </span>
          </h4>
          {loading ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">Carregando itens...</p>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-3 py-8 text-center">
              <PackageOpen className="h-8 w-8 text-muted-foreground" />
              <p className="text-sm font-medium text-foreground">Nenhum item adicionado ainda.</p>
              <p className="text-xs text-muted-foreground">Escolha um produto acima para começar o conjunto.</p>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {items.map((item, indice) => (
                <li key={item.id} className="flex flex-wrap items-end gap-3 px-3 py-2">
                  <div className="flex min-w-[180px] flex-1 items-center gap-2 self-center">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-medium text-muted-foreground">
                      {indice + 1}
                    </span>
                    <span className="min-w-0 break-words text-sm font-medium text-foreground">{item.produto?.nome}</span>
                  </div>
                  <label className="w-24 space-y-0.5">
                    <span className="block text-[10px] uppercase tracking-wide text-muted-foreground">Qtd. padrão</span>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.quantidade_padrao}
                      onChange={(e) => handleUpdateItem(item.id, "quantidade_padrao", parseFloat(e.target.value) || 0)}
                      className="h-8"
                    />
                  </label>
                  <label className="w-28 space-y-0.5">
                    <span className="block text-[10px] uppercase tracking-wide text-muted-foreground">Preço padrão</span>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.preco_padrao || 0}
                      onChange={(e) => handleUpdateItem(item.id, "preco_padrao", parseFloat(e.target.value) || 0)}
                      className="h-8"
                      placeholder="0,00"
                    />
                  </label>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-destructive hover:text-destructive"
                    onClick={() => setRemovendo(item)}
                    title="Remover item"
                    aria-label={`Remover ${item.produto?.nome ?? "item"}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/40 px-4 py-3">
        <p className="text-xs text-muted-foreground">
          Total com os preços padrão: <span className="font-semibold text-foreground">{moeda(total)}</span>
        </p>
        <Button onClick={onClose}>Concluir</Button>
      </div>

      <DeleteConfirmDialog
        open={!!removendo}
        onOpenChange={(aberto) => { if (!aberto) setRemovendo(null); }}
        onConfirm={() => { if (removendo) handleRemoveItem(removendo.id); }}
        title="Remover item do conjunto"
        itemName={removendo?.produto?.nome}
      />
    </>
  );
}
