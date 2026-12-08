import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { lerValorFrete } from "@/lib/orcamento/freteNoPreco";

interface Props {
  id: string;
  valor: number;
  aoMudar: (valor: number) => void;
  /** Chamado ao sair do campo, para gravar o valor. */
  aoConfirmar?: (valor: number) => void;
  /** Diferença que falta para o frete no preço cobrir o custo; null enquanto o custo não foi calculado. */
  sugerido?: number | null;
  aoUsarSugerido?: () => void;
  compacto?: boolean;
}

const formatar = (valor: number) => (valor > 0 ? valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "");

/** Frete CIF que o vendedor decide cobrar do cliente, além do frete já embutido no preço. */
export function CampoFreteCobrado({ id, valor, aoMudar, aoConfirmar, sugerido = null, aoUsarSugerido, compacto = false }: Props) {
  const [texto, setTexto] = useState(formatar(valor));
  useEffect(() => {
    if (lerValorFrete(texto) !== valor) setTexto(formatar(valor));
  }, [valor]);

  const moeda = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  return (
    <div className="space-y-1">
    <div className={compacto ? "flex items-center gap-2" : "space-y-1"}>
      <Label htmlFor={id} className={`text-muted-foreground ${compacto ? "shrink-0 text-xs font-medium" : "text-[11px]"}`}>
        Frete cobrado do cliente (R$)
      </Label>
      <Input
        id={id}
        inputMode="decimal"
        placeholder="0,00"
        className={`h-8 text-xs ${compacto ? "min-w-0 flex-1" : ""}`}
        value={texto}
        onChange={e => {
          setTexto(e.target.value);
          aoMudar(lerValorFrete(e.target.value));
        }}
        onBlur={() => {
          const lido = lerValorFrete(texto);
          setTexto(formatar(lido));
          aoConfirmar?.(lido);
        }}
      />
    </div>
      {sugerido !== null && (
        <p className="flex flex-wrap items-center gap-x-2 text-[10px] text-muted-foreground">
          <span>Sugerido: {moeda(sugerido)} (custo do frete − frete no preço)</span>
          {aoUsarSugerido && sugerido !== valor && (
            <button type="button" className="font-semibold text-primary underline-offset-2 hover:underline" onClick={aoUsarSugerido}>
              Usar sugerido
            </button>
          )}
        </p>
      )}
    </div>
  );
}
