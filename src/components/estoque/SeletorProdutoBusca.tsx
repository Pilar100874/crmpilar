import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Check, ChevronsUpDown, Package } from "lucide-react";
import { cn } from "@/lib/utils";

interface ProdutoResumo {
  id: string;
  nome: string;
  codigo?: string | null;
  sku_secundario?: string | null;
  unidade?: string | null;
}

interface SeletorProdutoBuscaProps {
  produtos: ProdutoResumo[];
  value: string;
  onChange: (id: string) => void;
  incluirTodos?: boolean;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

const LIMITE_EXIBICAO = 40;

export function SeletorProdutoBusca({
  produtos,
  value,
  onChange,
  incluirTodos = false,
  placeholder = "Selecionar produto...",
  disabled = false,
  className,
}: SeletorProdutoBuscaProps) {
  const [aberto, setAberto] = useState(false);
  const [termo, setTermo] = useState("");

  const selecionado = useMemo(() => produtos.find((p) => p.id === value) ?? null, [produtos, value]);

  const visiveis = useMemo(() => {
    const q = termo.trim().toLowerCase();
    const filtrados = q
      ? produtos.filter((p) => `${p.nome} ${p.codigo ?? ""} ${p.sku_secundario ?? ""}`.toLowerCase().includes(q))
      : produtos;
    return { itens: filtrados.slice(0, LIMITE_EXIBICAO), total: filtrados.length };
  }, [produtos, termo]);

  const rotuloAtual =
    incluirTodos && value === "todos"
      ? "Todos os produtos"
      : selecionado
        ? `${selecionado.codigo ? `${selecionado.codigo} — ` : ""}${selecionado.nome}`
        : placeholder;

  return (
    <Popover open={aberto} onOpenChange={(o) => { setAberto(o); if (!o) setTermo(""); }}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          disabled={disabled}
          className={cn("justify-between font-normal", !selecionado && !(incluirTodos && value === "todos") && "text-muted-foreground", className)}
        >
          <span className="flex min-w-0 items-center gap-2 truncate">
            <Package className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="truncate">{rotuloAtual}</span>
          </span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-[260px] max-w-[90vw] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput placeholder="Buscar por nome ou SKU..." value={termo} onValueChange={setTermo} />
          <CommandList>
            <CommandEmpty>Nenhum produto encontrado.</CommandEmpty>
            <CommandGroup>
              {incluirTodos && (
                <CommandItem value="todos" onSelect={() => { onChange("todos"); setAberto(false); }}>
                  <Check className={cn("mr-2 h-4 w-4", value === "todos" ? "opacity-100" : "opacity-0")} />
                  <span>Todos os produtos</span>
                </CommandItem>
              )}
              {visiveis.itens.map((p) => (
                <CommandItem key={p.id} value={p.id} onSelect={() => { onChange(p.id); setAberto(false); }}>
                  <Check className={cn("mr-2 h-4 w-4 shrink-0", value === p.id ? "opacity-100" : "opacity-0")} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{p.nome}</p>
                    {(p.codigo || p.sku_secundario) && (
                      <p className="truncate text-[11px] text-muted-foreground">
                        {p.codigo ? `SKU ${p.codigo}` : ""}
                        {p.codigo && p.sku_secundario ? " • " : ""}
                        {p.sku_secundario ? `Sec. ${p.sku_secundario}` : ""}
                      </p>
                    )}
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
            {visiveis.total > LIMITE_EXIBICAO && (
              <p className="border-t border-border px-3 py-1.5 text-[11px] text-muted-foreground">
                Mostrando {LIMITE_EXIBICAO} de {visiveis.total.toLocaleString("pt-BR")}. Digite para refinar.
              </p>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}