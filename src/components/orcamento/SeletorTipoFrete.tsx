import { Building2, Truck } from "lucide-react";

export type TipoFrete = "cif" | "fob";

const OPCOES = [
  { valor: "cif", titulo: "CIF", descricao: "Frete por conta do vendedor", Icone: Truck },
  { valor: "fob", titulo: "FOB", descricao: "Frete por conta do cliente", Icone: Building2 },
] as const;

/** Escolha obrigatória do tipo de frete do orçamento (sem opção de deixar vazio). */
export function SeletorTipoFrete({ valor, aoEscolher, compacto = false }: {
  valor: TipoFrete | null;
  aoEscolher: (tipo: TipoFrete) => void;
  compacto?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label="Tipo de frete" aria-required="true" className="grid grid-cols-2 gap-2">
      {OPCOES.map(({ valor: opcao, titulo, descricao, Icone }) => {
        const ativo = valor === opcao;
        return (
          <button
            key={opcao}
            type="button"
            role="radio"
            aria-checked={ativo}
            onClick={() => aoEscolher(opcao)}
            className={`flex min-w-0 items-center gap-2 rounded-lg border text-left transition-colors ${compacto ? "px-2.5 py-1.5" : "px-3 py-2.5"} ${
              ativo
                ? "border-primary bg-primary text-primary-foreground shadow-sm"
                : valor === null
                  ? "border-destructive/50 bg-background text-foreground hover:bg-muted"
                  : "border-border bg-background text-muted-foreground hover:bg-muted"
            }`}
          >
            <Icone className="h-4 w-4 shrink-0" />
            <span className="min-w-0">
              <span className="block text-sm font-bold leading-tight">{titulo}</span>
              {!compacto && <span className="block text-[10px] leading-tight opacity-80 break-words">{descricao}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
