import { cn } from "@/lib/utils";
import { SINALIZADORES, type PendenciaAprovacao } from "@/lib/orcamento/pendenciasAprovacao";

const moeda = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function explicacao(p: PendenciaAprovacao) {
  const partes = [p.detalhe];
  if (p.tipo === "titulos_vencidos" && p.valor) partes.push(moeda(p.valor));
  if (p.tipo === "limite_excedido" && p.valor != null && p.limite != null) partes.push(`${moeda(p.valor)} para um limite de ${moeda(p.limite)}`);
  return partes.filter(Boolean).join(": ");
}

/** Sinalizadores coloridos do motivo de um pedido estar (ou ir) para aprovação. */
export function SinalizadoresPendencias({ pendencias, className }: { pendencias: PendenciaAprovacao[]; className?: string }) {
  if (!pendencias.length) return null;
  return (
    <div className={cn("flex flex-wrap gap-1", className)} data-testid="sinalizadores-pendencias">
      {pendencias.map((p, i) => {
        const s = SINALIZADORES[p.tipo];
        return (
          <span key={`${p.tipo}-${i}`} title={explicacao(p)} data-pendencia={p.tipo}
            className={cn("inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium leading-none", s.classe)}>
            <span className="opacity-70">{s.area}</span>{s.rotulo}
          </span>
        );
      })}
    </div>
  );
}
