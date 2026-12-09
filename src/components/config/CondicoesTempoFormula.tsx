import { useState } from "react";
import { Clock, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { type CondicaoTempoFrete } from "@/lib/orcamento/formulaFrete";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";

interface Props {
  condicoes: CondicaoTempoFrete[];
  aoMudar: (condicoes: CondicaoTempoFrete[]) => void;
}

/** Acima de X horas, soma o valor total de pernoite definido na fórmula. */
export function CondicoesTempoFormula({ condicoes, aoMudar }: Props) {
  const [excluirIndice, setExcluirIndice] = useState<number | null>(null);
  const trocar = (indice: number, dados: Partial<CondicaoTempoFrete>) =>
    aoMudar(condicoes.map((c, i) => (i === indice ? { ...c, ...dados } : c)));

  return (
    <section className="space-y-3 rounded-lg border border-border bg-card p-3" data-testid="condicoes-tempo-formula">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Clock className="h-4 w-4 text-primary" />
            Condições por tempo de viagem
          </h4>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Pernoite
          </p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={() => aoMudar([...condicoes, { horas: 12, itens: ["custoPernoite"], valorPernoite: 0 }])}>
          <Plus className="mr-1 h-4 w-4" />
          Adicionar condição
        </Button>
      </div>

      {condicoes.length === 0 && (
        <p className="text-xs text-muted-foreground">Nenhuma condição: o custo é só o resultado da fórmula, em qualquer tempo de viagem.</p>
      )}

      {condicoes.map((c, indice) => (
        <div key={indice} className="space-y-2 rounded-md border border-border bg-muted/40 p-3" data-testid="condicao-tempo">
          <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-[8rem_minmax(0,1fr)_2.5rem]">
            <div className="space-y-1">
              <Label htmlFor={`condicao-horas-${indice}`} className="text-xs">Se a viagem passar de (horas)</Label>
              <Input
                id={`condicao-horas-${indice}`}
                type="number"
                min="0.5"
                step="0.5"
                value={c.horas || ""}
                onChange={e => trocar(indice, { horas: Math.max(0, Number(e.target.value) || 0) })}
                className="h-10 w-full"
              />
            </div>
            <div className="min-w-0 space-y-1">
              <Label htmlFor={`condicao-pernoite-${indice}`} className="text-xs">Valor total da pernoite (R$/viagem)</Label>
              <Input
                id={`condicao-pernoite-${indice}`}
                type="number"
                min="0"
                step="0.01"
                value={c.valorPernoite ?? 0}
                onChange={e => trocar(indice, { itens: ["custoPernoite"], valorPernoite: Number(e.target.value) })}
                className="h-10 w-full"
              />
            </div>
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="ml-auto h-10 w-10 text-destructive hover:bg-destructive/10"
              aria-label={`Remover a condição ${indice + 1}`}
              onClick={() => setExcluirIndice(indice)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      ))}
      <DeleteConfirmDialog
        open={excluirIndice !== null}
        onOpenChange={aberto => { if (!aberto) setExcluirIndice(null); }}
        itemName="condição de pernoite"
        onConfirm={() => {
          if (excluirIndice === null) return;
          aoMudar(condicoes.filter((_, i) => i !== excluirIndice));
          setExcluirIndice(null);
        }}
      />
    </section>
  );
}
