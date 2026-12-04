import { Eye, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Produto } from "@/types/orcamento";
import { statusEstoqueProduto } from "@/lib/orcamento/statusEstoque";

interface ProdutoGridCardProps {
  produto: Produto;
  quantity: number;
  inCart: boolean;
  cartQty?: number;
  precoUnitario: number;
  onAdicionar: () => void;
  onAlterarQuantidade: (quantidade: number) => void;
  onAbrirDetalhes: () => void;
}

const moeda = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

function iniciaisDoNome(nome: string) {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  return partes
    .slice(0, 2)
    .map((parte) => parte[0])
    .join("")
    .toUpperCase();
}

export function ProdutoGridCard({
  produto,
  quantity,
  inCart,
  cartQty,
  precoUnitario,
  onAdicionar,
  onAlterarQuantidade,
  onAbrirDetalhes,
}: ProdutoGridCardProps) {
  const status = statusEstoqueProduto(produto.estoque, produto.estoque_minimo);
  const saldo = produto.estoque;

  const rotuloEstoque =
    status === "sem_estoque"
      ? "Sem estoque"
      : status === "baixo"
        ? `Baixo: ${saldo}`
        : status === "ok"
          ? `Estoque: ${saldo}`
          : null;

  const coresEstoque =
    status === "sem_estoque"
      ? "border-destructive bg-destructive text-destructive-foreground"
      : status === "baixo"
        ? "border-warning/40 bg-background/95 text-warning"
        : "border-success/40 bg-background/95 text-success";

  const classificacao = produto.marca || produto.grupo?.nome || null;
  const codigo = produto.codigo || produto.sku_secundario || produto.ean_13 || null;

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={onAdicionar}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onAdicionar();
        }
      }}
      className={cn(
        "group relative flex h-full cursor-pointer flex-col overflow-hidden rounded-2xl border bg-card",
        "transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-foreground/5",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        inCart
          ? "border-primary/50 ring-1 ring-primary/25"
          : "border-border/60 hover:border-border"
      )}
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-muted/35">
        {produto.foto_url ? (
          <img
            src={produto.foto_url}
            alt={produto.nome}
            loading="lazy"
            className="h-full w-full object-contain p-4 transition-transform duration-500 ease-out group-hover:scale-[1.05]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-muted/20 to-muted/45">
            <span className="text-2xl font-bold tracking-tight text-muted-foreground/40">
              {iniciaisDoNome(produto.nome)}
            </span>
          </div>
        )}

        {classificacao && (
          <span className="absolute left-2 top-2 max-w-[65%] truncate rounded-full border border-border/50 bg-background/85 px-2 py-0.5 text-[10px] font-medium text-muted-foreground backdrop-blur-sm">
            {classificacao}
          </span>
        )}

        {inCart && cartQty !== undefined && (
          <span className="absolute right-2 top-2 flex h-6 min-w-[24px] items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-primary-foreground shadow-sm ring-2 ring-background">
            {cartQty}
          </span>
        )}

        {rotuloEstoque && (
          <span
            className={cn(
              "absolute bottom-2 left-2 max-w-[70%] truncate rounded-full border px-2 py-0.5 text-[10px] font-medium backdrop-blur-sm",
              coresEstoque
            )}
          >
            {rotuloEstoque}
          </span>
        )}

        <Button
          type="button"
          size="icon"
          variant="secondary"
          title="Ver detalhes do produto"
          className="absolute bottom-2 right-2 h-7 w-7 rounded-full opacity-0 shadow-sm transition-opacity duration-200 group-hover:opacity-100 focus-visible:opacity-100"
          onClick={(e) => {
            e.stopPropagation();
            onAbrirDetalhes();
          }}
        >
          <Eye className="h-3.5 w-3.5" />
        </Button>
      </div>

      <div className="flex flex-1 flex-col gap-1.5 p-3">
        {codigo && (
          <p className="truncate text-[11px] font-medium tabular-nums text-muted-foreground">
            {codigo}
          </p>
        )}

        <h3 className="line-clamp-2 min-h-[2.4rem] text-[13px] font-semibold leading-snug text-foreground">
          {produto.nome}
        </h3>

        <div className="mt-auto flex items-center justify-between gap-2 pt-1.5">
          <span className="text-sm font-bold text-primary">
            {moeda.format(precoUnitario)}
          </span>

          {inCart ? (
            <div
              className="flex items-center overflow-hidden rounded-full border border-border/60 bg-muted/40"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                aria-label="Diminuir quantidade"
                className="flex h-7 w-7 items-center justify-center text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                onClick={() => onAlterarQuantidade(Math.max(1, quantity - 1))}
              >
                <Minus className="h-3 w-3" />
              </button>
              <span className="w-6 text-center text-xs font-bold tabular-nums text-foreground">
                {quantity}
              </span>
              <button
                type="button"
                aria-label="Aumentar quantidade"
                className="flex h-7 w-7 items-center justify-center text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                onClick={() => onAlterarQuantidade(quantity + 1)}
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <Button
              type="button"
              size="icon"
              aria-label="Adicionar ao orçamento"
              className="h-7 w-7 rounded-full shadow-sm"
              onClick={(e) => {
                e.stopPropagation();
                onAdicionar();
              }}
            >
              <Plus className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
