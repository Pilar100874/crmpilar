import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { motivoPreparacaoCarga } from '@/lib/estoque/preparacaoCarga';

/** Physical picking may be complete while mandatory pallet assembly is still pending. */
export function SituacaoPreparacaoCarga({ pedidoId, revisao, onPaletizar }: { pedidoId: string; revisao?: unknown; onPaletizar?: () => void }) {
  const { data, error, isFetching } = useQuery({
    queryKey: ['preparacao-carga', pedidoId, revisao],
    queryFn: () => motivoPreparacaoCarga(pedidoId),
    staleTime: 0,
  });
  return <div className="mt-2 rounded-lg border border-border bg-muted/40 p-2 text-xs" data-testid="situacao-preparacao-carga">
    <p className={isFetching || error || data ? 'text-muted-foreground' : 'font-medium text-success'}>
      {isFetching ? 'Conferindo liberação para a carga…' : error ? error.message : data || 'Preparação concluída · pronto para planejamento de carga.'}
    </p>
    {!isFetching && !error && data?.startsWith('Paletização obrigatória') && onPaletizar &&
      <Button type="button" variant="outline" size="sm" className="mt-2 h-8 text-xs" onClick={onPaletizar}>Concluir paletização</Button>}
  </div>;
}