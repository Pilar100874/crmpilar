import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Building2, MapPin } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CHAVE_UNIDADES_DISPONIVEIS, podeTrocarUnidade, selecionarUnidade, useUnidadesDisponiveis } from "@/lib/unidade/unidadeSelecionada";

interface Estabelecimento {
  id: string;
  nome: string;
  cnpj: string;
}

interface EstabelecimentoSelectorProps {
  open: boolean;
  onSelectEstabelecimento: (estabelecimentoId: string) => void;
  onClose?: () => void;
}

export function EstabelecimentoSelector({ open, onSelectEstabelecimento, onClose }: EstabelecimentoSelectorProps) {
  const [estabelecimentos, setEstabelecimentos] = useState<Estabelecimento[]>([]);
  const [selectedEstabelecimento, setSelectedEstabelecimento] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const { unidades, unidadeId: unidadeAtual } = useUnidadesDisponiveis();
  const [unidadeEscolhida, setUnidadeEscolhida] = useState("");
  const [salvando, setSalvando] = useState(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (open) {
      queryClient.invalidateQueries({ queryKey: CHAVE_UNIDADES_DISPONIVEIS });
      setUnidadeEscolhida(unidadeAtual ?? "");
    }
  }, [open, unidadeAtual, queryClient]);

  useEffect(() => {
    if (open) {
      // Aguardar sessão estar pronta antes de buscar estabelecimentos
      const initFetch = async () => {
        // Aguardar um momento para a sessão ser estabelecida
        await new Promise(resolve => setTimeout(resolve, 500));
        
        // Verificar se a sessão está ativa
        const { data: { session } } = await supabase.auth.getSession();
        console.log("Session check:", session?.user?.email);
        
        if (session) {
          await fetchEstabelecimentos();
        } else {
          console.error("Nenhuma sessão ativa encontrada");
        }
      };
      
      initFetch();
      
      // Verificar se já tem um estabelecimento selecionado anteriormente
      const savedEstabelecimentoId = localStorage.getItem("selectedEstabelecimentoId");
      if (savedEstabelecimentoId) {
        setSelectedEstabelecimento(savedEstabelecimentoId);
      }
    }
  }, [open]);

  const fetchEstabelecimentos = async () => {
    setIsLoading(true);
    const { data, error } = await supabase
      .from("estabelecimentos")
      .select("id, nome, cnpj")
      .order("nome");

    console.log("Estabelecimentos query result:", { data, error });

    if (!error && data) {
      setEstabelecimentos(data);
    } else if (error) {
      console.error("Erro ao buscar estabelecimentos:", error);
    }
    setIsLoading(false);
  };

  const handleConfirm = async () => {
    if (!selectedEstabelecimento) return;
    if (unidadeEscolhida && unidadeEscolhida !== unidadeAtual) {
      setSalvando(true);
      const erro = await selecionarUnidade(unidadeEscolhida);
      setSalvando(false);
      if (erro) {
        toast.error("Não foi possível trocar de unidade", { description: erro });
        return;
      }
    }
    localStorage.setItem("selectedEstabelecimentoId", selectedEstabelecimento);
    onSelectEstabelecimento(selectedEstabelecimento);
  };

  const formatCNPJ = (cnpj: string) => {
    const numbers = cnpj.replace(/\D/g, "");
    if (numbers.length <= 14) {
      return numbers
        .replace(/^(\d{2})(\d)/, "$1.$2")
        .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
        .replace(/\.(\d{3})(\d)/, ".$1/$2")
        .replace(/(\d{4})(\d)/, "$1-$2");
    }
    return cnpj;
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose?.()}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Building2 className="w-5 h-5" />
            Selecionar estabelecimento e unidade
          </DialogTitle>
          <DialogDescription>
            Escolha o estabelecimento e a unidade que você quer ver. Estoque, depósitos, faturamento e as demais telas abrem nessa unidade.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="estabelecimento">Estabelecimento</Label>
            {isLoading ? (
              <div className="flex items-center justify-center p-4">
                <span className="text-muted-foreground">Carregando estabelecimentos...</span>
              </div>
            ) : estabelecimentos.length === 0 ? (
              <div className="flex items-center justify-center p-4">
                <span className="text-destructive">Nenhum estabelecimento encontrado</span>
              </div>
            ) : (
              <Select value={selectedEstabelecimento} onValueChange={setSelectedEstabelecimento}>
                <SelectTrigger id="estabelecimento">
                  <SelectValue placeholder="Selecione um estabelecimento" />
                </SelectTrigger>
                <SelectContent>
                  {estabelecimentos.map((est) => (
                    <SelectItem key={est.id} value={est.id}>
                      <div className="flex flex-col items-start">
                        <span className="font-medium">{est.nome}</span>
                        <span className="text-xs text-muted-foreground">
                          CNPJ: {formatCNPJ(est.cnpj)}
                        </span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          {unidades.length > 0 && (
            <div className="space-y-2">
              <Label htmlFor="unidade-selecionada">Unidade</Label>
              {podeTrocarUnidade(unidades) ? (
                <Select value={unidadeEscolhida || undefined} onValueChange={setUnidadeEscolhida}>
                  <SelectTrigger id="unidade-selecionada">
                    <SelectValue placeholder="Selecione a unidade" />
                  </SelectTrigger>
                  <SelectContent>
                    {unidades.map((u) => (
                      <SelectItem key={u.id} value={u.id}>{u.nome}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <>
                  <div id="unidade-selecionada" className="flex items-center gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm">
                    <MapPin className="h-4 w-4 text-primary" />
                    <span className="truncate">{unidades[0].nome}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">Para ver outra unidade, peça ao administrador para liberá-la no seu cadastro.</p>
                </>
              )}
            </div>
          )}

          <Button
            onClick={handleConfirm}
            disabled={!selectedEstabelecimento || isLoading || salvando || estabelecimentos.length === 0}
            className="w-full"
          >
            {isLoading ? "Carregando..." : salvando ? "Salvando..." : "Confirmar seleção"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
