import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Calculator, Loader2, TrendingUp } from 'lucide-react';
import { toast } from '@/lib/toast-config';
import { somarIdealPecas, type IdealMaquina } from '@/lib/producao/idealPecas';
import { contaComoVenda, sugerirEstoqueMinimo, type SugestaoEstoque } from '@/lib/estoque/estoqueMinimo';

interface Props {
  produtoId?: string;
  minimo: string;
  prazo: string;
  /** Peça para manutenção: oferece somar o ideal das máquinas como sugestão; o mínimo continua digitado. */
  pecaManutencao?: boolean;
  onChange: (campo: 'estoque_minimo' | 'prazo_reposicao_dias', valor: string) => void;
}

export function EstoqueMinimoCampos({ produtoId, minimo, prazo, pecaManutencao = false, onChange }: Props) {
  const [ideal, setIdeal] = useState<{ itens: IdealMaquina[]; total: number } | null>(null);
  const [somando, setSomando] = useState(false);

  useEffect(() => { setIdeal(null); }, [produtoId, pecaManutencao]);

  const somarMaquinas = async () => {
    if (!produtoId) return;
    setSomando(true);
    const r = await (supabase as any).from('producao_maquina_pecas').select('quantidade, producao_maquinas(nome, unidade_id)').eq('produto_id', produtoId);
    setSomando(false);
    if (r.error) { toast.error('Não foi possível somar as quantidades das máquinas'); return; }
    const itens: IdealMaquina[] = (r.data || []).map((x: any) => ({ maquina: x.producao_maquinas?.nome || 'Máquina', unidadeId: x.producao_maquinas?.unidade_id ?? null, quantidade: Number(x.quantidade) }));
    const total = somarIdealPecas(itens).total;
    setIdeal({ itens, total });
    if (!itens.length) { toast.info('Esta peça ainda não está relacionada a nenhuma máquina'); return; }
    onChange('estoque_minimo', String(total));
  };
  const [vendas, setVendas] = useState<{ data: string; quantidade: number }[] | null>(null);
  const [prazoFornecedor, setPrazoFornecedor] = useState<number | null>(null);

  useEffect(() => {
    if (!produtoId) { setPrazoFornecedor(null); return; }
    supabase.from('produto_fornecedores')
      .select('prazo_reposicao_dias')
      .eq('produto_id', produtoId)
      .order('principal', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => setPrazoFornecedor(Number(data?.prazo_reposicao_dias) > 0 ? Number(data.prazo_reposicao_dias) : null));
  }, [produtoId]);

  useEffect(() => {
    if (!produtoId) { setVendas([]); return; }
    const desde = new Date(Date.now() - 366 * 86400000).toISOString();
    supabase.from('orcamento_itens')
      .select('quantidade, created_at, orcamentos(status, created_at)')
      .eq('produto_id', produtoId).gte('created_at', desde)
      .then(({ data }) => {
        setVendas((data || [])
          .filter((i: any) => contaComoVenda(i.orcamentos?.status))
          .map((i: any) => ({ data: i.orcamentos?.created_at || i.created_at, quantidade: Number(i.quantidade) || 0 })));
      });
  }, [produtoId]);

  const s: SugestaoEstoque | null = vendas ? sugerirEstoqueMinimo(vendas, prazoFornecedor ?? (Number(prazo) || 15)) : null;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
      <div className="space-y-1.5 sm:space-y-2">
        <Label className="text-xs sm:text-sm font-medium">Estoque mínimo</Label>
        <div className="flex gap-2">
          <Input type="number" min="0" step="any" value={minimo} onChange={e => onChange('estoque_minimo', e.target.value)} className="h-9 sm:h-10 text-sm min-w-0" />
          {pecaManutencao && <Button type="button" variant="outline" size="sm" className="h-9 sm:h-10 shrink-0" disabled={!produtoId || somando} onClick={() => void somarMaquinas()}>
            {somando ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Calculator className="mr-1.5 h-4 w-4" />}Somar máquinas
          </Button>}
        </div>
        {pecaManutencao && !ideal && <p className="text-[11px] text-muted-foreground">{produtoId ? 'Peça para manutenção: use Somar máquinas para trazer o ideal informado em cada máquina e ajuste o valor como preferir.' : 'Salve o produto para somar o ideal informado nas máquinas.'}</p>}
        {pecaManutencao && ideal && <div className="rounded-md border bg-muted/30 p-2 text-[11px] text-muted-foreground">
          {ideal.itens.length ? <>
            <p className="font-medium text-foreground">Ideal das máquinas: {ideal.total.toLocaleString('pt-BR', { maximumFractionDigits: 4 })}</p>
            <ul className="mt-1 space-y-0.5">{ideal.itens.map((i, n) => <li key={n} className="flex justify-between gap-2"><span className="min-w-0 truncate">{i.maquina}</span><span className="shrink-0">{i.quantidade.toLocaleString('pt-BR', { maximumFractionDigits: 4 })}</span></li>)}</ul>
            <p className="mt-1">O campo foi preenchido com a soma. Analise, ajuste se quiser e salve o produto para valer.</p>
          </> : <p>Nenhuma máquina usa esta peça ainda.</p>}
        </div>}
      </div>
      <div className="space-y-1.5 sm:space-y-2">
        <Label className="text-xs sm:text-sm font-medium">Estoque mínimo sugerido</Label>
        <div className="flex gap-2">
          <Input readOnly value={s ? String(s.sugerido) : '...'} className="h-9 sm:h-10 text-sm bg-muted" />
          <Button type="button" variant="outline" size="sm" className="h-9 sm:h-10" disabled={!s || s.sugerido <= 0}
            onClick={() => s && onChange('estoque_minimo', String(s.sugerido))} title="Usar sugestão">
            <TrendingUp className="h-4 w-4" />
          </Button>
        </div>
        <p className="text-[11px] text-muted-foreground">
          {!produtoId ? 'Salve o produto para calcular com base nas vendas.'
            : s && s.mediaDiaria > 0
              ? `Média de ${s.mediaDiaria.toFixed(2)}/dia (90 dias), sazonalidade ×${s.fatorSazonal.toFixed(2)}, +20% de segurança.`
              : 'Sem vendas nos últimos 12 meses.'}
        </p>
      </div>
    </div>
  );
}
