import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";

interface PaginacaoEstoqueProps {
  paginaAtual: number;
  totalPaginas: number;
  inicioExibido: number;
  fimExibido: number;
  total: number;
  porPagina: number;
  onMudarPagina: (pagina: number) => void;
  onMudarPorPagina?: (qtd: number) => void;
  rotuloItem?: string;
}

export function PaginacaoEstoque({
  paginaAtual,
  totalPaginas,
  inicioExibido,
  fimExibido,
  total,
  porPagina,
  onMudarPagina,
  onMudarPorPagina,
  rotuloItem = "itens",
}: PaginacaoEstoqueProps) {
  if (total === 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3 text-xs text-muted-foreground">
      <span className="tabular-nums">
        Mostrando <b className="text-foreground">{inicioExibido.toLocaleString("pt-BR")}–{fimExibido.toLocaleString("pt-BR")}</b> de{" "}
        <b className="text-foreground">{total.toLocaleString("pt-BR")}</b> {rotuloItem}
      </span>

      <div className="flex flex-wrap items-center gap-2">
        {onMudarPorPagina && (
          <div className="flex items-center gap-1.5">
            <span className="hidden sm:inline">Por página</span>
            <Select value={String(porPagina)} onValueChange={(v) => onMudarPorPagina(Number(v))}>
              <SelectTrigger className="h-8 w-[74px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="25">25</SelectItem>
                <SelectItem value="50">50</SelectItem>
                <SelectItem value="100">100</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="flex items-center gap-1">
          <Button size="icon" variant="outline" className="h-8 w-8" disabled={paginaAtual <= 1} onClick={() => onMudarPagina(1)} title="Primeira página">
            <ChevronsLeft className="h-3.5 w-3.5" />
          </Button>
          <Button size="icon" variant="outline" className="h-8 w-8" disabled={paginaAtual <= 1} onClick={() => onMudarPagina(paginaAtual - 1)} title="Página anterior">
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <span className="px-2 tabular-nums text-foreground">
            {paginaAtual} / {totalPaginas}
          </span>
          <Button size="icon" variant="outline" className="h-8 w-8" disabled={paginaAtual >= totalPaginas} onClick={() => onMudarPagina(paginaAtual + 1)} title="Próxima página">
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
          <Button size="icon" variant="outline" className="h-8 w-8" disabled={paginaAtual >= totalPaginas} onClick={() => onMudarPagina(totalPaginas)} title="Última página">
            <ChevronsRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}