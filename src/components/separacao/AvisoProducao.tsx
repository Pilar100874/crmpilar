import { Factory } from 'lucide-react';
import { previsaoProducao, textoPrevisao, type OrdemProducaoAberta } from '@/lib/estoque/previsaoProducao';

/** For a missing item made in-house: when production should end, so it can be picked later. */
export function AvisoProducao({ falta, ordens, className = 'text-sm' }: { falta: { pedidoId: string; produtoId: string; quantidade: number }; ordens: OrdemProducaoAberta[]; className?: string }) {
  return <p className={`mt-1 flex gap-1.5 break-words text-foreground ${className}`} data-testid="previsao-producao"><Factory className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><span className="min-w-0">{textoPrevisao(previsaoProducao(falta, ordens))}</span></p>;
}
