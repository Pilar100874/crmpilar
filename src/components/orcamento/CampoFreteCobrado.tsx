import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { lerValorFrete } from "@/lib/orcamento/freteNoPreco";

interface Props {
  id: string;
  /** Frete cobrado já salvo no orçamento. */
  valor: number;
  /** Diferença que falta para o frete no preço cobrir o custo; null enquanto o custo não foi calculado. */
  sugerido: number | null;
  /** Sim grava o valor do campo; Não grava zero. Nada é lançado sem o vendedor escolher. */
  aoSalvar: (valor: number) => void;
}

const formatar = (valor: number) => (valor > 0 ? valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "");
const moeda = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Frete CIF que o vendedor decide cobrar do cliente, além do frete já embutido no preço. */
export function CampoFreteCobrado({ id, valor, sugerido, aoSalvar }: Props) {
  // O campo mostra o valor salvo ou, sem valor salvo, a sugestão — que só vale depois do "Sim"
  const proposto = valor > 0 ? valor : sugerido ?? 0;
  const [texto, setTexto] = useState(formatar(proposto));
  useEffect(() => { setTexto(formatar(proposto)); }, [proposto]);
  const digitado = lerValorFrete(texto);

  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-[11px] text-muted-foreground">Cobrar frete do cliente? (R$)</Label>
      <div className="flex items-center gap-1.5">
        <Input
          id={id}
          inputMode="decimal"
          placeholder="0,00"
          className="h-8 min-w-0 flex-1 text-xs"
          value={texto}
          onChange={e => setTexto(e.target.value)}
        />
        <Button type="button" size="sm" className="h-8 shrink-0 px-3 text-xs" disabled={digitado <= 0 || digitado === valor} onClick={() => aoSalvar(digitado)}>
          Sim
        </Button>
        <Button type="button" size="sm" variant="outline" className="h-8 shrink-0 px-3 text-xs" disabled={valor === 0} onClick={() => aoSalvar(0)}>
          Não
        </Button>
      </div>
      <p className="text-[10px] text-muted-foreground break-words">
        {valor > 0 ? `Frete cobrado salvo: ${moeda(valor)}.` : "Nenhum frete cobrado."}
        {sugerido !== null && ` Sugerido: ${moeda(sugerido)} (custo do frete − frete no preço).`}
      </p>
    </div>
  );
}
