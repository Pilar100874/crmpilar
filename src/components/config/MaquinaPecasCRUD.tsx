import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Badge } from '@/components/ui/badge';
import { DeleteConfirmDialog } from '@/components/ui/delete-confirm-dialog';
import { Check, ChevronsUpDown, Pencil, Plus, Trash2, Wrench, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from '@/lib/toast-config';

interface Peca { id: string; nome: string; codigo: string | null; unidade: string | null; estoque_saldo: number | null; estoque_minimo: number | null }
interface Vinculo { id: string; produto_id: string; quantidade: number }

const numero = (v: string) => Number(String(v).replace(',', '.'));
const fmt = (n: number | null | undefined) => Number(n ?? 0).toLocaleString('pt-BR', { maximumFractionDigits: 4 });

/** Seletor de peça com pesquisa embutida: mostra nome, código e saldo de cada peça. */
function SeletorPeca({ pecas, valor, onChange, rotulo }: { pecas: Peca[]; valor: string; onChange: (id: string) => void; rotulo: string }) {
  const [aberto, setAberto] = useState(false);
  const [termo, setTermo] = useState('');
  const atual = pecas.find(p => p.id === valor);
  const lista = useMemo(() => {
    const t = termo.trim().toLowerCase();
    return pecas.filter(p => !t || `${p.nome} ${p.codigo || ''}`.toLowerCase().includes(t));
  }, [pecas, termo]);
  return <Popover open={aberto} onOpenChange={o => { setAberto(o); if (!o) setTermo(''); }}>
    <PopoverTrigger asChild>
      <Button type="button" variant="outline" role="combobox" aria-expanded={aberto} aria-label={rotulo} className="h-auto min-h-10 w-full min-w-0 justify-between gap-2 px-3 py-2 font-normal">
        {atual ? <span className="flex min-w-0 items-center gap-2 text-left">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary"><Wrench className="h-3.5 w-3.5" /></span>
          <span className="min-w-0"><span className="block truncate text-sm font-medium">{atual.nome}</span>
            <span className="block truncate text-xs text-muted-foreground">{[atual.codigo && `Código ${atual.codigo}`, `Saldo ${fmt(atual.estoque_saldo)} ${atual.unidade || 'un'}`].filter(Boolean).join(' · ')}</span></span>
        </span> : <span className="text-muted-foreground">Selecione a peça</span>}
        <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
      </Button>
    </PopoverTrigger>
    <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] min-w-[260px] max-w-[calc(100vw-2rem)] p-0">
      <Command shouldFilter={false}>
        <CommandInput placeholder="Digite o nome ou o código" value={termo} onValueChange={setTermo} />
        <CommandList>
          <CommandEmpty>Nenhuma peça encontrada</CommandEmpty>
          {lista.slice(0, 100).map(p => <CommandItem key={p.id} value={p.id} onSelect={() => { onChange(p.id); setAberto(false); setTermo(''); }} className="gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground"><Wrench className="h-4 w-4" /></span>
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{p.nome}</span>
              <span className="block truncate text-xs text-muted-foreground">{p.codigo ? `Código ${p.codigo}` : 'Sem código'}</span></span>
            <Badge variant="secondary" className="shrink-0 font-normal">{fmt(p.estoque_saldo)} {p.unidade || 'un'}</Badge>
            <Check className={cn('h-4 w-4 shrink-0 text-primary', p.id === valor ? 'opacity-100' : 'opacity-0')} />
          </CommandItem>)}
          {lista.length > 100 && <p className="px-3 py-2 text-xs text-muted-foreground">Mostrando 100 de {lista.length}. Digite para refinar.</p>}
        </CommandList>
      </Command>
    </PopoverContent>
  </Popover>;
}

/** Ideal de cada peça de manutenção por máquina; é só referência — o estoque mínimo é definido no cadastro do produto. */
export function MaquinaPecasCRUD({ estabelecimentoId, maquinaId }: { estabelecimentoId: string; maquinaId: string }) {
  const [pecas, setPecas] = useState<Peca[]>([]);
  const [vinculos, setVinculos] = useState<Vinculo[]>([]);
  const [editando, setEditando] = useState<{ id: string; produto_id: string; quantidade: string } | null>(null);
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
    setEditando(null);
  };
  useEffect(() => { void carregar(); }, [estabelecimentoId, maquinaId]);

  const porId = useMemo(() => new Map(pecas.map(p => [p.id, p])), [pecas]);
  /** Peças ainda não relacionadas à máquina; `manter` conserva a peça da linha em edição na lista. */
  const disponiveis = (manter?: string) => { const usadas = new Set(vinculos.map(v => v.produto_id)); return pecas.filter(p => p.id === manter || !usadas.has(p.id)); };

  const adicionar = async () => {
    const q = numero(nova.quantidade);
    if (!nova.produto_id) { toast.error('Escolha a peça'); return; }
    if (!Number.isFinite(q) || q <= 0) { toast.error('Informe uma quantidade maior que zero'); return; }
    setOcupado(true);
    const r = await supabase.from('producao_maquina_pecas').insert({ estabelecimento_id: estabelecimentoId, maquina_id: maquinaId, produto_id: nova.produto_id, quantidade: q });
    setOcupado(false);
    if (r.error) { toast.error(r.error.code === '23505' ? 'Esta peça já está relacionada à máquina' : r.error.message || 'Não foi possível adicionar a peça'); return; }
    setNova({ produto_id: '', quantidade: '' });
    toast.success('Peça adicionada');
    void carregar();
  };
  const salvarEdicao = async (v: Vinculo) => {
    if (!editando) return;
    const q = numero(editando.quantidade);
    if (!editando.produto_id) { toast.error('Escolha a peça'); return; }
    if (!Number.isFinite(q) || q <= 0) { toast.error('Informe uma quantidade maior que zero'); return; }
    if (q === v.quantidade && editando.produto_id === v.produto_id) { setEditando(null); return; }
    setOcupado(true);
    const r = await supabase.from('producao_maquina_pecas').update({ produto_id: editando.produto_id, quantidade: q }).eq('id', v.id);
    setOcupado(false);
    if (r.error) { toast.error(r.error.code === '23505' ? 'Esta peça já está relacionada à máquina' : r.error.message || 'Não foi possível alterar a peça'); return; }
    toast.success('Peça alterada');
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
    <p className="text-sm text-muted-foreground">Informe a quantidade ideal de cada peça para esta máquina. É apenas uma referência: o estoque mínimo é definido no cadastro do produto, onde o botão Somar máquinas traz a soma para análise.</p>
    {!pecas.length ? <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">Nenhum produto está marcado como Peça para manutenção. Marque essa opção no cadastro do produto para relacioná-lo aqui.</p> : <div className="grid gap-3 rounded-lg border bg-muted/30 p-3 sm:grid-cols-12 sm:items-end">
      <div className="space-y-1 min-w-0 sm:col-span-7"><Label className="text-xs">Peça *</Label>
        <SeletorPeca rotulo="Peça" pecas={disponiveis()} valor={nova.produto_id} onChange={id => setNova({ ...nova, produto_id: id })} /></div>
      <div className="space-y-1 sm:col-span-2"><Label htmlFor="peca-quantidade" className="text-xs">Ideal *</Label><Input id="peca-quantidade" type="number" inputMode="decimal" min="0" step="any" value={nova.quantidade} onChange={e => setNova({ ...nova, quantidade: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void adicionar(); } }} /></div>
      <Button type="button" className="sm:col-span-3" disabled={ocupado} onClick={adicionar}><Plus className="mr-1 h-4 w-4" />Adicionar</Button>
    </div>}
    {!vinculos.length && pecas.length > 0 && <p className="text-sm text-muted-foreground">Nenhuma peça relacionada a esta máquina.</p>}
    <div className="space-y-2">
      {vinculos.map(v => { const p = porId.get(v.produto_id); const saldo = Number(p?.estoque_saldo ?? 0); const minimo = Number(p?.estoque_minimo ?? 0);
        if (editando?.id === v.id) return <div key={v.id} className="grid gap-3 rounded-md border border-primary/40 bg-card p-3 sm:grid-cols-12 sm:items-end">
          <div className="space-y-1 min-w-0 sm:col-span-6"><Label className="text-xs">Peça *</Label>
            <SeletorPeca rotulo="Peça em edição" pecas={disponiveis(v.produto_id)} valor={editando.produto_id} onChange={id => setEditando({ ...editando, produto_id: id })} /></div>
          <div className="space-y-1 sm:col-span-2"><Label htmlFor={`peca-qtd-${v.id}`} className="text-xs">Quantidade *</Label><Input id={`peca-qtd-${v.id}`} type="number" inputMode="decimal" min="0" step="any" autoFocus value={editando.quantidade} onChange={e => setEditando({ ...editando, quantidade: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void salvarEdicao(v); } if (e.key === 'Escape') { e.stopPropagation(); setEditando(null); } }} /></div>
          <div className="flex gap-2 sm:col-span-4"><Button type="button" className="flex-1" disabled={ocupado} onClick={() => void salvarEdicao(v)}><Check className="mr-1 h-4 w-4" />Salvar</Button>
            <Button type="button" variant="outline" className="flex-1" disabled={ocupado} onClick={() => setEditando(null)}><X className="mr-1 h-4 w-4" />Cancelar</Button></div>
        </div>;
        return <div key={v.id} className="flex flex-wrap items-center gap-3 rounded-md border bg-card p-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary"><Wrench className="h-4 w-4" /></div>
        <div className="min-w-0 flex-1 basis-40 break-words"><p className="text-sm font-medium">{p?.nome || 'Produto não disponível'}</p>
          <p className="text-xs text-muted-foreground">{[p?.codigo && `Código ${p.codigo}`, `Estoque mínimo definido: ${fmt(minimo)}`, `Saldo: ${fmt(saldo)}`].filter(Boolean).join(' · ')}</p>
          {minimo > 0 && saldo < minimo && <p className="text-[11px] font-medium text-destructive">Saldo abaixo do mínimo</p>}</div>
        <div className="flex items-center gap-1"><Badge variant="secondary" className="mr-1 text-sm font-semibold">Ideal {fmt(v.quantidade)} {p?.unidade || 'un'}</Badge>
          <Button type="button" variant="ghost" size="icon" aria-label={`Editar ${p?.nome || 'peça'}`} onClick={() => setEditando({ id: v.id, produto_id: v.produto_id, quantidade: String(v.quantidade) })}><Pencil className="h-4 w-4" /></Button>
          <Button type="button" variant="ghost" size="icon" aria-label={`Remover ${p?.nome || 'peça'}`} onClick={() => setExcluir(v)}><Trash2 className="h-4 w-4" /></Button></div>
      </div>; })}
    </div>
    <DeleteConfirmDialog open={!!excluir} onOpenChange={o => { if (!o) setExcluir(null); }} onConfirm={remover} itemName={excluir ? porId.get(excluir.produto_id)?.nome : undefined} description="Esta peça deixará de constar no ideal desta máquina. O estoque mínimo do produto não é alterado. Deseja continuar?" isLoading={ocupado} />
  </div>;
}
