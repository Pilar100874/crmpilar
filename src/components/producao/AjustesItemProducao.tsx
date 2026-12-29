import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { CalendarDays, Save } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import type { DadosProducao } from '@/lib/producao/dadosProducao';
import type { LinhaAgenda } from '@/lib/producao/linhasAgenda';
import { mensagemErro, sb } from './comum';

type Ajuste = { id: string; data: string; quantidade?: number };
export function ajusteDoItem(linha: Pick<LinhaAgenda, 'id' | 'reposicao'>, data: string, quantidade?: string): Ajuste {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || Number.isNaN(Date.parse(`${data}T00:00:00`))) throw new Error('Informe a data de entrega');
  if (quantidade !== undefined && !linha.reposicao) throw new Error('Quantidade só pode ser alterada para estoque mínimo');
  const n = quantidade === undefined ? undefined : Number(quantidade.replace(',', '.'));
  if (n !== undefined && (!Number.isFinite(n) || n <= 0)) throw new Error('Informe uma quantidade maior que zero');
  return { id: linha.id, data, ...(n !== undefined ? { quantidade: n } : {}) };
}
function useSalvar(recarregar: () => void) {
  return useMutation({ mutationFn: async (itens: Ajuste[]) => {
    const { error } = await sb.rpc('producao_ajustar_itens', { p_itens: itens });
    if (error) throw error;
  }, onSuccess: () => { toast.success('Ajustes salvos'); recarregar(); }, onError: e => toast.error(mensagemErro(e, 'Não foi possível salvar os ajustes')) });
}

export function AjustesItemProducao({ linha, dados, recarregar }: { linha: LinhaAgenda; dados: DadosProducao; recarregar: () => void }) {
  const ajuste = dados.ajustesItens?.find(a => a.item_id === linha.id), ordem = dados.ordens.find(o => o.id === linha.id);
  const inicial = ajuste?.data_producao ?? linha.plano?.dataNecessaria ?? linha.prazo ?? linha.simulado?.dataNecessaria ?? '';
  const quantidadeInicial = String(ordem?.quantidade ?? linha.quantidade);
  const [dataEditada, setData] = useState<string | null>(null), [quantidadeEditada, setQuantidade] = useState<string | null>(null);
  const data = dataEditada ?? inicial, quantidade = quantidadeEditada ?? quantidadeInicial;
  const salvar = useSalvar(recarregar);
  const mudou = data !== inicial || (linha.reposicao && quantidade !== quantidadeInicial);
  const enviar = () => {
    try { salvar.mutate([ajusteDoItem(linha, data, linha.reposicao ? quantidade : undefined)], { onSuccess: () => { setData(null); setQuantidade(null); } }); }
    catch (e) { toast.error((e as Error).message); }
  };
  return <div className="flex min-w-0 flex-wrap items-center gap-1.5">
    {linha.reposicao && <label className="flex items-center gap-1 text-[11px] text-muted-foreground">Qtd.<Input aria-label="Quantidade de estoque mínimo" className="h-7 w-20 text-xs" inputMode="decimal" value={quantidade} disabled={salvar.isPending} onChange={e => setQuantidade(e.target.value)} /></label>}
    <label className="flex items-center gap-1 text-[11px] text-muted-foreground">Entrega<Input aria-label="Data de entrega" className="h-7 w-32 text-xs" type="date" value={data} disabled={salvar.isPending} onChange={e => setData(e.target.value)} /></label>
    <Button size="sm" variant="outline" className="h-8 gap-1 px-2 text-[11px]" disabled={!mudou || salvar.isPending} onClick={enviar}><Save className="h-3 w-3" />{salvar.isPending ? 'Salvando…' : 'Salvar ajuste'}</Button>
  </div>;
}

export function DataTodosItens({ linhas, recarregar }: { linhas: LinhaAgenda[]; recarregar: () => void }) {
  const [aberto, setAberto] = useState(false), [data, setData] = useState('');
  const salvar = useSalvar(recarregar);
  const enviar = () => {
    try { salvar.mutate(linhas.map(l => ajusteDoItem(l, data)), { onSuccess: () => setAberto(false) }); }
    catch (e) { toast.error((e as Error).message); }
  };
  return <Dialog open={aberto} onOpenChange={v => !salvar.isPending && setAberto(v)}>
    <DialogTrigger asChild><Button variant="outline" disabled={!linhas.length} className="h-8 gap-1 px-2 text-[11px]"><CalendarDays className="h-3.5 w-3.5" />Data de todos</Button></DialogTrigger>
    <DialogContent className="w-[calc(100vw-1rem)] max-w-sm">
      <DialogHeader><DialogTitle>Data de todos os itens</DialogTitle><DialogDescription>Definir a data de entrega dos {linhas.length} itens, inclusive os ocultos pelos filtros. Essa data passa a orientar o prazo do planejamento. As quantidades não mudam e nenhuma ordem será criada.</DialogDescription></DialogHeader>
      <label className="space-y-1 text-sm">Nova data de entrega<Input aria-label="Nova data de entrega" type="date" value={data} disabled={salvar.isPending} onChange={e => setData(e.target.value)} /></label>
      <div className="flex justify-end gap-2"><Button variant="outline" disabled={salvar.isPending} onClick={() => setAberto(false)}>Cancelar</Button><Button disabled={!data || salvar.isPending} onClick={enviar}>{salvar.isPending ? 'Salvando…' : 'Salvar data de todos'}</Button></div>
    </DialogContent>
  </Dialog>;
}