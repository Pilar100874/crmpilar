import { CheckCircle2, Factory, ShoppingCart, TriangleAlert, type LucideIcon } from 'lucide-react';
import type { ItemAnalisado, SituacaoItem } from '@/lib/orcamento/atendimentoPedido';
import { dataBr } from '@/lib/estoque/previsaoProducao';
import { cn } from '@/lib/utils';

/** Subtle whole-item colours: the status is visible before the operator reads the details. */
export const CLASSE_SITUACAO: Record<SituacaoItem, string> = {
  em_estoque: 'border-success/50 bg-success/5',
  em_producao: 'border-primary/50 bg-primary/5',
  comprado: 'border-warning/50 bg-warning/5',
  sem_cobertura: 'border-destructive/50 bg-destructive/5',
};

const INFORMACAO: Record<SituacaoItem, { rotulo: string; icone: LucideIcon; selo: string }> = {
  em_estoque: { rotulo: 'Totalmente disponível para separar', icone: CheckCircle2, selo: 'bg-success/15 text-success' },
  em_producao: { rotulo: 'Em produção', icone: Factory, selo: 'bg-primary/15 text-primary' },
  comprado: { rotulo: 'Comprado · aguardando recebimento', icone: ShoppingCart, selo: 'bg-warning/15 text-warning' },
  sem_cobertura: { rotulo: 'Sem estoque', icone: TriangleAlert, selo: 'bg-destructive/15 text-destructive' },
};

/** Status and expected date of one pending picking item. */
export function SituacaoSeparacao({ item, produzido = false }: { item?: ItemAnalisado; produzido?: boolean }) {
  if (!item) return null;
  const info = INFORMACAO[item.situacao], Icone = info.icone;
  return <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1" data-testid="situacao-item" data-situacao={item.situacao}>
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold', info.selo)}><Icone className="h-3.5 w-3.5 shrink-0" />{info.rotulo}</span>
    {item.previsao && <span className="text-xs text-muted-foreground">{item.situacao === 'comprado' ? 'Recebimento' : 'Término'} previsto: <strong className="text-foreground">{dataBr(item.previsao)}</strong></span>}
    {item.situacao === 'sem_cobertura' && <span className="text-xs text-muted-foreground">{produzido ? 'Nenhuma ordem de produção aberta cobre toda a falta.' : 'Nenhuma compra aberta cobre toda a falta.'}</span>}
  </div>;
}
