import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/**
 * Lista que abre logo abaixo do campo, com a mesma largura dele.
 * Não trava a rolagem da página, então a tela não se desloca ao abrir, e a lista nunca sai do quadro.
 */
export function ListaSuspensa({ id, valor, opcoes, vazio, desabilitado, aoEscolher }: {
  id: string; valor: string; opcoes: { id: string; rotulo: string }[]; vazio: string; desabilitado?: boolean; aoEscolher: (id: string) => void;
}) {
  const [aberta, setAberta] = useState(false);
  const atual = opcoes.find((o) => o.id === valor);
  return (
    <Popover open={aberta} onOpenChange={setAberta}>
      <PopoverTrigger asChild>
        <button id={id} type="button" role="combobox" aria-expanded={aberta} aria-haspopup="listbox" disabled={desabilitado || opcoes.length === 0}
          className="flex h-7 w-full min-w-0 items-center justify-between gap-1 rounded-md border border-input bg-background px-2 text-left text-xs disabled:cursor-not-allowed disabled:opacity-60">
          <span className={cn("min-w-0 flex-1 truncate", !atual && "text-muted-foreground")}>{atual?.rotulo ?? vazio}</span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={2} collisionPadding={8} role="listbox"
        className="w-[var(--radix-popover-trigger-width)] max-h-[min(14rem,var(--radix-popover-content-available-height))] overflow-y-auto rounded-md p-1">
        {opcoes.map((o) => (
          <button key={o.id} type="button" role="option" aria-selected={o.id === valor}
            onClick={() => { setAberta(false); if (o.id !== valor) aoEscolher(o.id); }}
            className="flex w-full items-start gap-1.5 rounded px-2 py-1.5 text-left text-xs hover:bg-muted focus:bg-muted focus:outline-none">
            <Check className={cn("mt-0.5 h-3 w-3 shrink-0", o.id === valor ? "opacity-100" : "opacity-0")} />
            <span className="min-w-0 break-words">{o.rotulo}</span>
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}
