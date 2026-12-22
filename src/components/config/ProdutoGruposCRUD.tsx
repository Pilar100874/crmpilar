import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/lib/toast-config";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Trash2, Pencil, Plus } from "lucide-react";

interface ProdutoGrupo {
  id: string;
  nome: string;
  percentual_comissao?: number;
  percentual_frete?: number;
  descritivo_catalogo?: string;
  estabelecimento_id: string;
}

interface ProdutoGruposCRUDProps {
  estabelecimentoId: string;
}

export function ProdutoGruposCRUD({ estabelecimentoId }: ProdutoGruposCRUDProps) {
  const [grupos, setGrupos] = useState<ProdutoGrupo[]>([]);
  const [loading, setLoading] = useState(true);
  const [showDialog, setShowDialog] = useState(false);
  const [editingGrupo, setEditingGrupo] = useState<ProdutoGrupo | null>(null);
  const [formData, setFormData] = useState({
    nome: "",
    percentual_comissao: "",
    percentual_frete: "",
    descritivo_catalogo: "",
  });

  useEffect(() => {
    if (estabelecimentoId) {
      loadGrupos();
    }
  }, [estabelecimentoId]);

  const loadGrupos = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('produto_grupos')
        .select('*')
        .eq('estabelecimento_id', estabelecimentoId)
        .order('nome');

      if (error) throw error;
      setGrupos(data || []);
    } catch (error: any) {
      console.error('Erro ao carregar grupos:', error);
      toast.error("Erro ao carregar grupos");
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!formData.nome.trim()) {
      toast.error("Nome do grupo é obrigatório");
      return;
    }

    const percentualFrete = formData.percentual_frete ? parseFloat(formData.percentual_frete) : 0;
    if (!Number.isFinite(percentualFrete) || percentualFrete < 0 || percentualFrete > 100) {
      toast.error("O percentual de frete deve ficar entre 0 e 100");
      return;
    }

    try {
      const grupoData = {
        estabelecimento_id: estabelecimentoId,
        nome: formData.nome,
        percentual_comissao: formData.percentual_comissao ? parseFloat(formData.percentual_comissao) : 0,
        percentual_frete: percentualFrete,
        descritivo_catalogo: formData.descritivo_catalogo || null,
      };

      if (editingGrupo) {
        const { error } = await supabase
          .from('produto_grupos')
          .update(grupoData)
          .eq('id', editingGrupo.id);

        if (error) {
          console.error('Erro ao atualizar:', error);
          toast.error(`Erro: ${error.message}`);
          return;
        }
        toast.success("Grupo atualizado!");
      } else {
        const { error } = await supabase
          .from('produto_grupos')
          .insert(grupoData);

        if (error) {
          console.error('Erro ao inserir:', error);
          toast.error(`Erro: ${error.message}`);
          return;
        }
        toast.success("Grupo criado!");
      }

      setShowDialog(false);
      setEditingGrupo(null);
      setFormData({ nome: "", percentual_comissao: "", percentual_frete: "", descritivo_catalogo: "" });
      loadGrupos();
    } catch (error: any) {
      console.error('Erro ao salvar grupo:', error);
      toast.error("Erro ao salvar grupo");
    }
  };

  const handleEdit = (grupo: ProdutoGrupo) => {
    setEditingGrupo(grupo);
    setFormData({
      nome: grupo.nome,
      percentual_comissao: grupo.percentual_comissao?.toString() || "0",
      percentual_frete: grupo.percentual_frete?.toString() || "0",
      descritivo_catalogo: grupo.descritivo_catalogo || "",
    });
    setShowDialog(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Tem certeza que deseja excluir este grupo?")) return;

    try {
      const { error } = await supabase
        .from('produto_grupos')
        .delete()
        .eq('id', id);

      if (error) throw error;
      toast.success("Grupo excluído!");
      loadGrupos();
    } catch (error: any) {
      console.error('Erro ao excluir grupo:', error);
      toast.error("Erro ao excluir grupo");
    }
  };

  if (loading) {
    return <div>Carregando grupos...</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button className="w-full sm:w-auto" onClick={() => {
          setEditingGrupo(null);
          setFormData({ nome: "", percentual_comissao: "", percentual_frete: "", descritivo_catalogo: "" });
          setShowDialog(true);
        }}>
          <Plus className="w-4 h-4 mr-2" />
          Novo Grupo
        </Button>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Nome</TableHead>
            <TableHead className="hidden sm:table-cell">Comissão</TableHead>
            <TableHead className="hidden sm:table-cell">Frete no preço</TableHead>
            <TableHead className="hidden md:table-cell">Descritivo Catálogo</TableHead>
            <TableHead className="text-right">Ações</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {grupos.map((grupo) => (
            <TableRow key={grupo.id}>
              <TableCell className="font-medium">
                <span className="break-words">{grupo.nome}</span>
                <span className="mt-0.5 block text-xs font-normal text-muted-foreground sm:hidden">
                  Comissão {grupo.percentual_comissao}% · Frete no preço {Number(grupo.percentual_frete) || 0}%
                </span>
              </TableCell>
              <TableCell className="hidden sm:table-cell">{grupo.percentual_comissao}%</TableCell>
              <TableCell className="hidden sm:table-cell">{Number(grupo.percentual_frete) || 0}%</TableCell>
              <TableCell className="hidden md:table-cell max-w-[200px] truncate text-muted-foreground">
                {grupo.descritivo_catalogo || '-'}
              </TableCell>
              <TableCell className="whitespace-nowrap text-right">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label="Editar"
                  title="Editar"
                  onClick={() => handleEdit(grupo)}
                >
                  <Pencil className="w-4 h-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label="Excluir"
                  title="Excluir"
                  onClick={() => handleDelete(grupo.id)}
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </TableCell>
            </TableRow>
          ))}
          {grupos.length === 0 && (
            <TableRow>
              <TableCell colSpan={5} className="text-center text-muted-foreground">
                Nenhum grupo cadastrado
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="sm:max-w-[450px]">
          <DialogHeader>
            <DialogTitle>
              {editingGrupo ? "Editar Grupo" : "Novo Grupo"}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div>
              <Label>Nome *</Label>
              <Input
                value={formData.nome}
                onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                placeholder="Nome do grupo"
              />
            </div>

            <div>
              <Label>Percentual de Comissão (%)</Label>
              <Input
                type="number"
                step="0.01"
                value={formData.percentual_comissao}
                onChange={(e) => setFormData({ ...formData, percentual_comissao: e.target.value })}
                placeholder="0.00"
              />
            </div>

            <div>
              <Label>Frete no preço do item (%)</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={formData.percentual_frete}
                onChange={(e) => setFormData({ ...formData, percentual_frete: e.target.value })}
                placeholder="0.00"
              />
              <p className="mt-1 text-xs text-muted-foreground">Quanto do preço de cada item deste grupo corresponde a frete.</p>
            </div>

            <div>
              <Label>Descritivo Catálogo</Label>
              <Textarea
                value={formData.descritivo_catalogo}
                onChange={(e) => setFormData({ ...formData, descritivo_catalogo: e.target.value })}
                placeholder="Descrição do grupo para o catálogo de produtos..."
                rows={3}
              />
              <p className="text-xs text-muted-foreground mt-1">
                Este texto será exibido na página do grupo no catálogo PDF
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDialog(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSave}>
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
