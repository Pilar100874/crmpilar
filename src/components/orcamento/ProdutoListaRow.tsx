import { Eye, Minus, Plus, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Produto } from "@/types/orcamento";
import {
  classificacaoProduto,
  codigoProduto,
  etiquetaEstoqueProduto,
  iniciaisDoNome,
} from "@/lib/orcamento/aparenciaProduto";

interface ProdutoListaRowProps {
  produto: Produto;
  quantity: number;
  inCart: boolean;
  cartQty?: number;
  precoUnitario: number;
  onAdicionar: () => void;
  onAlterarQuantidade: (quantidade: number) => void;
  onAbrirDetalhes: () => void;
  /** Versão reduzida usada no orçamento em telas pequenas. */
  compacta?: boolean;
}

const moeda = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

export function ProdutoListaRow({
  produto,
  quantity,
  inCart,
  cartQty,
  precoUnitario,
  onAdicionar,
  onAlterarQuantidade,
  onAbrirDetalhes,
  compacta = false,
}: ProdutoListaRowProps) {
  const etiqueta = etiquetaEstoqueProduto(produto);
  const classificacao = classificacaoProduto(produto);
  const codigo = codigoProduto(produto);

  return (
    <article
      className={cn(
        "group flex items-center rounded-2xl border bg-card transition-all duration-200 hover:shadow-md",
        compacta ? "gap-3 p-2.5" : "gap-4 p-3",
        inCart
          ? "border-primary/40 bg-primary/[0.02]"
          : "border-border/40 hover:border-border"
      )}
    >
      <div
        role="button"
        tabIndex={0}
        aria-label={`Adicionar ${produto.nome} ao orçamento`}
        onClick={onAdicionar}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onAdicionar();
          }
        }}
        className={cn(
          "relative flex shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-border/30 bg-muted/25",
          compacta ? "h-14 w-14" : "h-[72px] w-[72px]"
        )}
      >
        {produto.foto_url ? (
          <img
            src={produto.foto_url}
            alt={produto.nome}
            loading="lazy"
            className="h-full w-full object-contain p-1 transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <span className="text-lg font-bold tracking-tight text-muted-foreground/40">
            {iniciaisDoNome(produto.nome)}
          </span>
        )}

        {inCart && cartQty !== undefined && (
          <span
            className={cn(
              "absolute flex items-center justify-center rounded-full bg-primary font-bold text-primary-foreground shadow-sm",
              compacta
                ? "-right-1 -top-1 h-4 w-4 border border-background text-[9px]"
                : "-right-1 -top-1 h-5 min-w-[20px] border-2 border-background px-1 text-[10px]"
            )}
          >
            {cartQty}
          </span>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <h3
            className={cn(
              "truncate font-semibold text-foreground",
              compacta ? "text-[13px]" : "text-sm"
            )}
          >
            {produto.nome}
          </h3>
          {classificacao && (
            <span className="hidden max-w-[40%] truncate rounded-full border border-border/50 bg-muted/40 px-2 py-0.5 text-[10px] font-medium text-muted-foreground sm:inline">
              {classificacao}
            </span>
          )}
        </div>

        {(codigo || etiqueta) && (
          <div className="mt-0.5 flex min-w-0 items-center gap-2">
            {codigo && (
              <p
                className={cn(
                  "truncate tabular-nums text-muted-foreground/70",
                  compacta ? "text-[10px]" : "text-[11px]"
                )}
              >
                {codigo}
              </p>
            )}
            {etiqueta && (
              <span
                className={cn(
                  "shrink-0 truncate rounded-full border px-2 py-0.5 font-medium",
                  compacta ? "text-[9px]" : "text-[10px]",
                  etiqueta.cores
                )}
              >
                {etiqueta.rotulo}
              </span>
            )}
          </div>
        )}

        <span
          className={cn(
            "mt-1 block font-bold text-primary",
            compacta ? "text-sm" : "text-[15px]"
          )}
        >
          {moeda.format(precoUnitario)}
        </span>
      </div>

      <div className={cn("flex shrink-0 items-center", compacta ? "gap-1.5" : "gap-2")}>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          aria-label="Ver detalhes do produto"
          title="Ver detalhes do produto"
          className={cn(
            "rounded-xl text-muted-foreground hover:bg-muted/60 hover:text-foreground",
            compacta ? "h-8 w-8" : "h-9 w-9"
          )}
          onClick={(e) => {
            e.stopPropagation();
            onAbrirDetalhes();
          }}
        >
          <Eye className={compacta ? "h-3.5 w-3.5" : "h-4 w-4"} />
        </Button>

        <div
          className={cn(
            "flex items-center overflow-hidden rounded-full border border-border/40 bg-muted/40",
            compacta ? "h-7" : "h-9"
          )}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            aria-label="Diminuir quantidade"
            className={cn(
              "flex h-full items-center justify-center text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground",
              compacta ? "w-7" : "w-8"
            )}
            onClick={() => onAlterarQuantidade(Math.max(1, quantity - 1))}
          >
            <Minus className={compacta ? "h-2.5 w-2.5" : "h-3.5 w-3.5"} />
          </button>
          <span
            className={cn(
              "select-none text-center font-bold tabular-nums text-foreground",
              compacta ? "w-5 text-[11px]" : "w-7 text-sm"
            )}
          >
            {quantity}
          </span>
          <button
            type="button"
            aria-label="Aumentar quantidade"
            className={cn(
              "flex h-full items-center justify-center text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground",
              compacta ? "w-7" : "w-8"
            )}
            onClick={() => onAlterarQuantidade(quantity + 1)}
          >
            <Plus className={compacta ? "h-2.5 w-2.5" : "h-3.5 w-3.5"} />
          </button>
        </div>

        <Button
          type="button"
          size="icon"
          aria-label="Adicionar ao orçamento"
          className={cn(
            "rounded-xl bg-primary shadow-sm shadow-primary/20 hover:bg-primary/90",
            compacta ? "h-8 w-8" : "h-9 w-9"
          )}
          onClick={(e) => {
            e.stopPropagation();
            onAdicionar();
          }}
        >
          <ShoppingCart className={compacta ? "h-3.5 w-3.5" : "h-4 w-4"} />
        </Button>
      </div>
    </article>
  );
}
