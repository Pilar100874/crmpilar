import { useMemo, useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface ProdutoOpcao { id: string; nome: string; codigo?: string | null }

/** Escolha de produto com busca por nome ou código. */
export function SeletorProduto({ id, produtos, valor, aoEscolher, vazio = "Selecione o produto" }: {
  id?: string; produtos: ProdutoOpcao[]; valor: string; aoEscolher: (id: string) => void; vazio?: string;
}) {
  const [aberto, setAberto] = useState(false);
  const atual = useMemo(() => produtos.find((p) => p.id === valor), [produtos, valor]);
  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <Button id={id} type="button" variant="outline" role="combobox" aria-expanded={aberto} className="h-9 w-full min-w-0 justify-between font-normal">
          <span className={cn("truncate", !atual && "text-muted-foreground")}>{atual ? atual.nome : vazio}</span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(22rem,calc(100vw-2rem))] p-0" align="start">
        <Command>
          <CommandInput placeholder="Buscar produto..." />
          <CommandList>
            <CommandEmpty>Nenhum produto encontrado.</CommandEmpty>
            <CommandGroup>
              {produtos.map((p) => (
                <CommandItem key={p.id} value={`${p.nome} ${p.codigo ?? ""} ${p.id}`} onSelect={() => { aoEscolher(p.id); setAberto(false); }}>
                  <Check className={cn("mr-2 h-4 w-4", valor === p.id ? "opacity-100" : "opacity-0")} />
                  <span className="min-w-0 flex-1 truncate">{p.nome}</span>
                  {p.codigo && <span className="ml-2 text-xs text-muted-foreground">{p.codigo}</span>}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
