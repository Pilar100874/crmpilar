import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Plus, ArrowLeft, ListChecks, Pencil, Trash2, Search, Layers, PackagePlus } from "lucide-react";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { ConjuntoItensEditor } from "./ConjuntoItensEditor";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface ConjuntoItem {
  id: string;
  produto_id: string;
  quantidade_padrao: number;
  preco_padrao?: number;
  produto?: {
    id: string;
    nome: string;
  };
}

interface ConjuntoPreenchido extends ConjuntoItem {
  quantidade: number;
  preco: number;
}

interface Conjunto {
  id: string;
  nome: string;
  descricao: string | null;
  created_at: string | null;
  itens?: { count: number }[];
}

interface ConjuntoSelectorDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (conjuntoId: string) => void | Promise<void>;
}

export function ConjuntoSelectorDialog({ open, onClose, onConfirm }: ConjuntoSelectorDialogProps) {
  const [conjuntos, setConjuntos] = useState<Conjunto[]>([]);
  const [loading, setLoading] = useState(false);
  const [showNewForm, setShowNewForm] = useState(false);
  const [formData, setFormData] = useState({ nome: "", descricao: "" });
  const [showItemsEditor, setShowItemsEditor] = useState<string | null>(null);
  const [editingConjunto, setEditingConjunto] = useState<Conjunto | null>(null);
  const [excluindo, setExcluindo] = useState<Conjunto | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<"nome" | "created_at">("nome");

  useEffect(() => {
    if (open) {
      loadConjuntos();
    }
  }, [open, sortBy]);

  const loadConjuntos = async () => {
    setCarregando(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast.error("Você precisa estar autenticado");
        return;
      }

      const { data: userData, error: userError } = await supabase
        .from("usuarios")
        .select("id")
        .eq("auth_user_id", user.id)
        .maybeSingle();

      if (userError) throw userError;
      
      if (!userData) {
        toast.error("Usuário não encontrado. Entre em contato com o administrador.");
        return;
      }

      const { data, error } = await supabase
        .from("orcamento_conjuntos_usuario")
        .select("id, nome, descricao, created_at, itens:orcamento_conjuntos_itens(count)")
        .eq("usuario_id", userData.id)
        .order(sortBy === "nome" ? "nome" : "created_at", { ascending: sortBy === "nome" });

      if (error) throw error;
      setConjuntos((data || []) as Conjunto[]);
    } catch (error: any) {
      console.error("Erro ao carregar conjuntos:", error);
      toast.error("Erro ao carregar conjuntos");
    } finally {
      setCarregando(false);
    }
  };

  const handleClose = () => {
    setShowNewForm(false);
    setFormData({ nome: "", descricao: "" });
    setEditingConjunto(null);
    setShowItemsEditor(null);
    setSearchQuery("");
    onClose();
  };

  const handleSelectConjunto = async (conjuntoId: string) => {
    await onConfirm(conjuntoId);
    handleClose();
  };

  const handleCreateConjunto = async () => {
    if (!formData.nome.trim()) {
      toast.error("Nome é obrigatório");
      return;
    }

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast.error("Você precisa estar autenticado");
        return;
      }

      const { data: userData, error: userError } = await supabase
        .from("usuarios")
        .select("id, estabelecimento_id")
        .eq("auth_user_id", user.id)
        .maybeSingle();

      if (userError) throw userError;
      
      if (!userData) {
        toast.error("Usuário não encontrado. Entre em contato com o administrador.");
        return;
      }

      const { error } = await supabase
        .from("orcamento_conjuntos_usuario")
        .insert({
          usuario_id: userData.id,
          estabelecimento_id: userData.estabelecimento_id,
          nome: formData.nome,
          descricao: formData.descricao
        });

      if (error) throw error;
      
      toast.success("Conjunto criado com sucesso!");
      setShowNewForm(false);
      setFormData({ nome: "", descricao: "" });
      setEditingConjunto(null);
      loadConjuntos();
    } catch (error: any) {
      console.error("Erro ao criar conjunto:", error);
      toast.error("Erro ao criar conjunto");
    }
  };

  const handleUpdateConjunto = async () => {
    if (!formData.nome.trim() || !editingConjunto) {
      toast.error("Nome é obrigatório");
      return;
    }

    try {
      const { error } = await supabase
        .from("orcamento_conjuntos_usuario")
        .update({
          nome: formData.nome,
          descricao: formData.descricao
        })
        .eq("id", editingConjunto.id);

      if (error) throw error;
      
      toast.success("Conjunto atualizado com sucesso!");
      setShowNewForm(false);
      setFormData({ nome: "", descricao: "" });
      setEditingConjunto(null);
      loadConjuntos();
    } catch (error: any) {
      console.error("Erro ao atualizar conjunto:", error);
      toast.error("Erro ao atualizar conjunto");
    }
  };

  const handleDeleteConjunto = async (conjuntoId: string) => {
    try {
      const { error } = await supabase
        .from("orcamento_conjuntos_usuario")
        .delete()
        .eq("id", conjuntoId);

      if (error) throw error;
      
      toast.success("Conjunto excluído com sucesso!");
      setExcluindo(null);
      loadConjuntos();
    } catch (error: any) {
      console.error("Erro ao excluir conjunto:", error);
      toast.error("Erro ao excluir conjunto");
    }
  };

  const handleEditClick = (conjunto: Conjunto) => {
    setEditingConjunto(conjunto);
    setFormData({ nome: conjunto.nome, descricao: conjunto.descricao ?? "" });
    setShowNewForm(true);
  };

  const voltarParaLista = () => {
    setShowNewForm(false);
    setFormData({ nome: "", descricao: "" });
    setEditingConjunto(null);
  };

  const termo = searchQuery.trim().toLowerCase();
  const filtrados = conjuntos.filter((c) =>
    !termo || c.nome.toLowerCase().includes(termo) || (c.descricao ?? "").toLowerCase().includes(termo)
  );
  const emGerenciar = conjuntos.find((c) => c.id === showItemsEditor);
  const titulo = showItemsEditor
    ? "Gerenciar itens"
    : showNewForm
      ? editingConjunto ? "Editar conjunto" : "Novo conjunto"
      : "Selecionar conjunto de itens";
  const subtitulo = showItemsEditor
    ? emGerenciar?.nome ?? ""
    : showNewForm
      ? "Dê um nome para encontrar o conjunto depois."
      : "Escolha um conjunto para lançar todos os itens dele no orçamento.";

  return (
    <Dialog open={open} onOpenChange={(aberto) => { if (!aberto) handleClose(); }}>
      <DialogContent className="flex max-h-[85vh] w-[95vw] max-w-2xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="flex-row items-center gap-3 space-y-0 border-b border-border bg-muted/40 px-4 py-3 pr-12 text-left">
          {(showNewForm || showItemsEditor) ? (
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0"
              title="Voltar para os conjuntos"
              aria-label="Voltar para os conjuntos"
              onClick={() => {
                if (showItemsEditor) {
                  setShowItemsEditor(null);
                  loadConjuntos();
                } else voltarParaLista();
              }}
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
          ) : (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Layers className="h-4 w-4" />
            </span>
          )}
          <div className="min-w-0">
            <DialogTitle className="truncate text-base">{titulo}</DialogTitle>
            <DialogDescription className="truncate text-xs">{subtitulo}</DialogDescription>
          </div>
        </DialogHeader>

        {showItemsEditor ? (
          <ConjuntoItensEditor
            conjuntoId={showItemsEditor}
            onClose={() => {
              setShowItemsEditor(null);
              loadConjuntos();
            }}
          />
        ) : showNewForm ? (
          <>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
              <div className="space-y-1.5">
                <Label htmlFor="nome">Nome *</Label>
                <Input
                  id="nome"
                  autoFocus
                  value={formData.nome}
                  onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                  placeholder="Ex: Conjunto Produtos Alimentícios"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="descricao">Descrição</Label>
                <Textarea
                  id="descricao"
                  value={formData.descricao}
                  onChange={(e) => setFormData({ ...formData, descricao: e.target.value })}
                  placeholder="Descrição opcional"
                  rows={3}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-border bg-muted/40 px-4 py-3">
              <Button variant="outline" onClick={voltarParaLista}>
                Cancelar
              </Button>
              <Button onClick={editingConjunto ? handleUpdateConjunto : handleCreateConjunto}>
                {editingConjunto ? "Atualizar" : "Criar"} Conjunto
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
              <div className="relative min-w-[160px] flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Pesquisar conjuntos..."
                  aria-label="Pesquisar conjuntos"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-9 pl-9"
                />
              </div>
              <Select value={sortBy} onValueChange={(value: "nome" | "created_at") => setSortBy(value)}>
                <SelectTrigger className="h-9 w-[150px]" aria-label="Ordenar conjuntos">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="nome">Nome (A-Z)</SelectItem>
                  <SelectItem value="created_at">Mais recentes</SelectItem>
                </SelectContent>
              </Select>
              <Button size="sm" onClick={() => setShowNewForm(true)} className="h-9 whitespace-nowrap">
                <Plus className="mr-1.5 h-4 w-4" />
                Novo
              </Button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {filtrados.length === 0 ? (
                <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border px-4 py-10 text-center">
                  <PackagePlus className="h-8 w-8 text-muted-foreground" />
                  <p className="text-sm font-medium text-foreground">
                    {carregando ? "Carregando conjuntos..." : termo ? "Nenhum conjunto encontrado" : "Nenhum conjunto criado ainda"}
                  </p>
                  {!carregando && (
                    <p className="text-xs text-muted-foreground">
                      {termo ? "Tente outro nome ou limpe a pesquisa." : "Crie um conjunto para lançar vários itens de uma só vez."}
                    </p>
                  )}
                  {!carregando && !termo && (
                    <Button size="sm" className="mt-1" onClick={() => setShowNewForm(true)}>
                      <Plus className="mr-1.5 h-4 w-4" />
                      Criar conjunto
                    </Button>
                  )}
                </div>
              ) : (
                <ul className="space-y-2">
                  {filtrados.map((conjunto) => {
                    const qtd = conjunto.itens?.[0]?.count ?? 0;
                    return (
                      <li
                        key={conjunto.id}
                        className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-2 transition-colors hover:border-primary/50"
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectConjunto(conjunto.id)}
                          title="Lançar os itens deste conjunto no orçamento"
                          className="flex min-w-[180px] flex-1 items-center gap-3 rounded-md p-1.5 text-left hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                            <Layers className="h-4 w-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-foreground">{conjunto.nome}</span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {qtd === 0 ? "Sem itens — clique em Gerenciar itens" : `${qtd} ${qtd === 1 ? "item" : "itens"}`}
                              {conjunto.descricao ? ` · ${conjunto.descricao}` : ""}
                            </span>
                          </span>
                        </button>
                        <div className="ml-auto flex shrink-0 items-center gap-1">
                          <Button
                            variant={qtd === 0 ? "default" : "outline"}
                            size="sm"
                            className="h-8"
                            onClick={() => setShowItemsEditor(conjunto.id)}
                            title="Gerenciar itens"
                          >
                            <ListChecks className="mr-1.5 h-4 w-4" />
                            Gerenciar itens
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => handleEditClick(conjunto)}
                            title="Editar conjunto"
                            aria-label={`Editar conjunto ${conjunto.nome}`}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive hover:text-destructive"
                            onClick={() => setExcluindo(conjunto)}
                            title="Excluir conjunto"
                            aria-label={`Excluir conjunto ${conjunto.nome}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="border-t border-border bg-muted/40 px-4 py-2 text-xs text-muted-foreground">
              {filtrados.length} {filtrados.length === 1 ? "conjunto" : "conjuntos"}
              {termo ? ` de ${conjuntos.length}` : ""}
            </div>
          </>
        )}
      </DialogContent>

      <DeleteConfirmDialog
        open={!!excluindo}
        onOpenChange={(aberto) => { if (!aberto) setExcluindo(null); }}
        onConfirm={() => { if (excluindo) handleDeleteConjunto(excluindo.id); }}
        title="Excluir conjunto"
        description={excluindo ? `Tem certeza que deseja excluir "${excluindo.nome}"? Todos os itens do conjunto também serão removidos.` : undefined}
      />
    </Dialog>
  );
}
