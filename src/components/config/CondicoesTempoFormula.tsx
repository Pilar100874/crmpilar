import { Clock, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ITENS_CONDICAO_TEMPO, type CondicaoTempoFrete } from "@/lib/orcamento/formulaFrete";

interface Props {
  condicoes: CondicaoTempoFrete[];
  aoMudar: (condicoes: CondicaoTempoFrete[]) => void;
}

/** Condições da fórmula por tempo de viagem: acima de X horas, os itens escolhidos são somados ao custo. */
export function CondicoesTempoFormula({ condicoes, aoMudar }: Props) {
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
            Itens que só entram no custo quando a viagem passa de certas horas. Deixe esses itens fora da fórmula acima, para não somar duas vezes.
          </p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={() => aoMudar([...condicoes, { horas: 12, itens: [] }])}>
          <Plus className="mr-1 h-4 w-4" />
          Adicionar condição
        </Button>
      </div>

      {condicoes.length === 0 && (
        <p className="text-xs text-muted-foreground">Nenhuma condição: o custo é só o resultado da fórmula, em qualquer tempo de viagem.</p>
      )}

      {condicoes.map((c, indice) => (
        <div key={indice} className="space-y-2 rounded-md border border-border bg-muted/40 p-3" data-testid="condicao-tempo">
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <Label htmlFor={`condicao-horas-${indice}`} className="text-xs">Se a viagem passar de (horas)</Label>
              <Input
                id={`condicao-horas-${indice}`}
                type="number"
                min="0.5"
                step="0.5"
                value={c.horas || ""}
                onChange={e => trocar(indice, { horas: Math.max(0, Number(e.target.value) || 0) })}
                className="h-10 w-32"
              />
            </div>
            <span className="pb-2.5 text-xs text-muted-foreground">somar ao custo:</span>
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="ml-auto h-10 w-10 text-destructive hover:bg-destructive/10"
              aria-label={`Remover a condição ${indice + 1}`}
              onClick={() => aoMudar(condicoes.filter((_, i) => i !== indice))}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {ITENS_CONDICAO_TEMPO.map(item => {
              const marcado = c.itens.includes(item.id);
              return (
                <Button
                  key={item.id}
                  type="button"
                  size="sm"
                  variant={marcado ? "default" : "outline"}
                  aria-pressed={marcado}
                  className="h-8 text-xs"
                  onClick={() => trocar(indice, { itens: marcado ? c.itens.filter(i => i !== item.id) : [...c.itens, item.id] })}
                >
                  {item.nome}
                </Button>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}
