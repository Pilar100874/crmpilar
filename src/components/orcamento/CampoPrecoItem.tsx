import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { descontoPercentual, foraDaAlcada, lerPrecoDigitado } from "@/lib/orcamento/alcadaDesconto";

interface Props {
  nomeProduto: string;
  /** Preço de tabela do produto; 0 quando não há tabela cadastrada. */
  precoTabela: number;
  preco: number;
  /** Desconto máximo (%) do usuário logado. */
  descontoMaximo: number;
  aoMudar: (preco: number) => void;
  desabilitado?: boolean;
  className?: string;
}

const numero = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const moeda = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const perc = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });

/** Preço unitário editável do item, com o desconto sobre a tabela e o limite do vendedor. */
export function CampoPrecoItem({ nomeProduto, precoTabela, preco, descontoMaximo, aoMudar, desabilitado, className }: Props) {
  const [texto, setTexto] = useState(numero(preco));
  useEffect(() => { setTexto(numero(preco)); }, [preco]);

  const confirmar = () => {
    const lido = lerPrecoDigitado(texto);
    if (lido === null || lido === preco) { setTexto(numero(preco)); return; }
    aoMudar(lido);
  };
  const desconto = descontoPercentual(precoTabela, preco);
  const fora = foraDaAlcada(precoTabela, preco, descontoMaximo);

  return (
    <div className={cn("min-w-0", className)} data-testid="preco-item" data-fora-alcada={fora ? "sim" : "nao"}>
      <div className="flex items-center gap-1">
        <span className="text-[10px] text-muted-foreground">R$</span>
        <Input
          inputMode="decimal"
          aria-label={`Preço unitário de ${nomeProduto}`}
          aria-invalid={fora || undefined}
          className={cn("h-6 w-24 px-1.5 text-xs", fora && "border-warning text-warning")}
          value={texto}
          disabled={desabilitado}
          onChange={(e) => setTexto(e.target.value)}
          onBlur={confirmar}
          onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
        />
      </div>
      <p className={cn("mt-0.5 text-[10px] leading-tight", fora ? "text-warning font-medium" : "text-muted-foreground")}>
        {precoTabela > 0 ? (
          <>Tabela {moeda(precoTabela)}{desconto > 0 && <> · desconto {perc(desconto)}%</>} · máx. {perc(descontoMaximo)}%{fora && " · precisa de aprovação"}</>
        ) : "Sem preço de tabela"}
      </p>
    </div>
  );
}
