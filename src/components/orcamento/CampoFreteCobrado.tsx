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
  compacto?: boolean;
}

const formatar = (valor: number) => (valor > 0 ? valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "");

/** Frete CIF que o vendedor decide cobrar do cliente, além do frete já embutido no preço. */
export function CampoFreteCobrado({ id, valor, aoMudar, aoConfirmar, compacto = false }: Props) {
  const [texto, setTexto] = useState(formatar(valor));
  useEffect(() => {
    if (lerValorFrete(texto) !== valor) setTexto(formatar(valor));
  }, [valor]);

  return (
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
  );
}
