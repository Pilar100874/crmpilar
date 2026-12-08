import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DeleteConfirmDialog } from '@/components/ui/delete-confirm-dialog';
import { Plus, Trash2, Wrench } from 'lucide-react';
import { toast } from '@/lib/toast-config';

interface Peca { id: string; nome: string; codigo: string | null; unidade: string | null; estoque_saldo: number | null; estoque_minimo: number | null }
interface Vinculo { id: string; produto_id: string; quantidade: number }

const numero = (v: string) => Number(String(v).replace(',', '.'));
const fmt = (n: number | null | undefined) => Number(n ?? 0).toLocaleString('pt-BR', { maximumFractionDigits: 4 });

/** Peças de manutenção que a máquina precisa ter em estoque; a soma de todas as máquinas vira o mínimo do produto. */
export function MaquinaPecasCRUD({ estabelecimentoId, maquinaId }: { estabelecimentoId: string; maquinaId: string }) {
  const [pecas, setPecas] = useState<Peca[]>([]);
  const [vinculos, setVinculos] = useState<Vinculo[]>([]);
  const [edicao, setEdicao] = useState<Record<string, string>>({});
  const [busca, setBusca] = useState('');
  const [nova, setNova] = useState({ produto_id: '', quantidade: '' });
  const [excluir, setExcluir] = useState<Vinculo | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const carregar = async () => {
    const todas: Peca[] = [];
    for (let de = 0; ; de += 1000) {
      const r = await supabase.from('produtos').select('id,nome,codigo,unidade,estoque_saldo,estoque_minimo')
        .eq('estabelecimento_id', estabelecimentoId).eq('peca_manutencao', true).order('nome').order('id').range(de, de + 999);
      if (r.error) { toast.error('Não foi possível carregar as peças de manutenção'); return; }
      todas.push(...(r.data as Peca[]));
      if ((r.data || []).length < 1000) break;
    }
    const v = await supabase.from('producao_maquina_pecas').select('id,produto_id,quantidade').eq('maquina_id', maquinaId).order('created_at');
    if (v.error) { toast.error('Não foi possível carregar as peças desta máquina'); return; }
    setPecas(todas);
    setVinculos((v.data || []).map(x => ({ ...x, quantidade: Number(x.quantidade) })));
    setEdicao({});
  };
  useEffect(() => { void carregar(); }, [estabelecimentoId, maquinaId]);

  const porId = useMemo(() => new Map(pecas.map(p => [p.id, p])), [pecas]);
  const disponiveis = useMemo(() => {
    const usadas = new Set(vinculos.map(v => v.produto_id));
    const t = busca.trim().toLowerCase();
    return pecas.filter(p => !usadas.has(p.id) && (!t || `${p.nome} ${p.codigo || ''}`.toLowerCase().includes(t))).slice(0, 100);
  }, [pecas, vinculos, busca]);

  const adicionar = async () => {
    const q = numero(nova.quantidade);
    if (!nova.produto_id) { toast.error('Escolha a peça'); return; }
    if (!Number.isFinite(q) || q <= 0) { toast.error('Informe uma quantidade maior que zero'); return; }
    setOcupado(true);
    const r = await supabase.from('producao_maquina_pecas').insert({ estabelecimento_id: estabelecimentoId, maquina_id: maquinaId, produto_id: nova.produto_id, quantidade: q });
    setOcupado(false);
    if (r.error) { toast.error(r.error.code === '23505' ? 'Esta peça já está relacionada à máquina' : r.error.message || 'Não foi possível adicionar a peça'); return; }
    setNova({ produto_id: '', quantidade: '' }); setBusca('');
    toast.success('Peça adicionada. O estoque mínimo do produto foi atualizado');
    void carregar();
  };
  const salvarQuantidade = async (v: Vinculo) => {
    const texto = edicao[v.id];
    if (texto === undefined) return;
    const q = numero(texto);
    if (!Number.isFinite(q) || q <= 0) { toast.error('Informe uma quantidade maior que zero'); setEdicao(e => { const n = { ...e }; delete n[v.id]; return n; }); return; }
    if (q === v.quantidade) return;
    const r = await supabase.from('producao_maquina_pecas').update({ quantidade: q }).eq('id', v.id);
    if (r.error) { toast.error('Não foi possível alterar a quantidade'); return; }
    toast.success('Quantidade alterada. O estoque mínimo do produto foi atualizado');
    void carregar();
  };
  const remover = async () => {
    if (!excluir) return;
    setOcupado(true);
    const r = await supabase.from('producao_maquina_pecas').delete().eq('id', excluir.id);
    setOcupado(false);
    if (r.error) { toast.error('Não foi possível remover a peça'); return; }
    setExcluir(null); void carregar();
  };

  return <div className="space-y-4 min-w-0">
    <p className="text-sm text-muted-foreground">Informe quanto de cada peça esta máquina precisa ter em estoque. O estoque mínimo da peça é a soma de todas as máquinas.</p>
    {!pecas.length ? <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">Nenhum produto está marcado como Peça para manutenção. Marque essa opção no cadastro do produto para relacioná-lo aqui.</p> : <div className="grid gap-2 rounded-md border p-3 sm:grid-cols-12 sm:items-end">
      <div className="space-y-1 sm:col-span-4"><Label htmlFor="peca-busca" className="text-xs">Buscar peça</Label><Input id="peca-busca" placeholder="Nome ou código" value={busca} onChange={e => setBusca(e.target.value)} /></div>
      <div className="space-y-1 min-w-0 sm:col-span-4"><Label className="text-xs">Peça *</Label>
        <Select value={nova.produto_id} onValueChange={v => setNova({ ...nova, produto_id: v })}>
          <SelectTrigger aria-label="Peça"><SelectValue placeholder={disponiveis.length ? 'Selecione' : 'Nenhuma peça encontrada'} /></SelectTrigger>
          <SelectContent>{disponiveis.map(p => <SelectItem key={p.id} value={p.id}>{p.nome}{p.codigo ? ` · ${p.codigo}` : ''}</SelectItem>)}</SelectContent>
        </Select></div>
      <div className="space-y-1 sm:col-span-2"><Label htmlFor="peca-quantidade" className="text-xs">Quantidade *</Label><Input id="peca-quantidade" type="number" inputMode="decimal" min="0" step="any" value={nova.quantidade} onChange={e => setNova({ ...nova, quantidade: e.target.value })} /></div>
      <Button type="button" className="sm:col-span-2" disabled={ocupado} onClick={adicionar}><Plus className="mr-1 h-4 w-4" />Adicionar</Button>
    </div>}
    {!vinculos.length && pecas.length > 0 && <p className="text-sm text-muted-foreground">Nenhuma peça relacionada a esta máquina.</p>}
    <div className="space-y-2">
      {vinculos.map(v => { const p = porId.get(v.produto_id); const saldo = Number(p?.estoque_saldo ?? 0); const minimo = Number(p?.estoque_minimo ?? 0); return <div key={v.id} className="flex flex-wrap items-center gap-3 rounded-md border bg-card p-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary"><Wrench className="h-4 w-4" /></div>
        <div className="min-w-0 flex-1 basis-40 break-words"><p className="text-sm font-medium">{p?.nome || 'Produto não disponível'}</p>
          <p className="text-xs text-muted-foreground">{[p?.codigo && `Código ${p.codigo}`, `Mínimo somado de todas as máquinas: ${fmt(minimo)}`, `Saldo: ${fmt(saldo)}`].filter(Boolean).join(' · ')}</p>
          {minimo > 0 && saldo < minimo && <p className="text-[11px] font-medium text-destructive">Saldo abaixo do mínimo</p>}</div>
        <div className="flex items-center gap-2"><Input aria-label={`Quantidade de ${p?.nome || 'peça'}`} type="number" inputMode="decimal" min="0" step="any" className="w-24" value={edicao[v.id] ?? String(v.quantidade)} onChange={e => setEdicao({ ...edicao, [v.id]: e.target.value })} onBlur={() => void salvarQuantidade(v)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLInputElement).blur(); } }} /><span className="text-xs text-muted-foreground">{p?.unidade || 'un'}</span>
          <Button type="button" variant="ghost" size="icon" aria-label={`Remover ${p?.nome || 'peça'}`} onClick={() => setExcluir(v)}><Trash2 className="h-4 w-4" /></Button></div>
      </div>; })}
    </div>
    <DeleteConfirmDialog open={!!excluir} onOpenChange={o => { if (!o) setExcluir(null); }} onConfirm={remover} itemName={excluir ? porId.get(excluir.produto_id)?.nome : undefined} description="Remover esta peça da máquina reduz o estoque mínimo do produto. Deseja continuar?" isLoading={ocupado} />
  </div>;
}
