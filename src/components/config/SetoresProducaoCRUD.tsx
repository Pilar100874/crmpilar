import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { DeleteConfirmDialog } from '@/components/ui/delete-confirm-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Layers, Pencil, Plus, Trash2, UserRound, X } from 'lucide-react';
import { toast } from '@/lib/toast-config';
import type { Tables } from '@/integrations/supabase/types';
import { encarregadoPertenceAUnidade, encarregadosDaUnidade } from '@/lib/producao/setoresProducao';

type Setor = Tables<'producao_setores'>;
const vazio = { nome: '', unidade_id: '', encarregado_id: '', ativo: true };
const NENHUM = 'nenhum';

/** Production sectors of each company unit, each with its supervisor. Machines pick their sector from this list. */
export function SetoresProducaoCRUD({ estabelecimentoId, onMudou }: { estabelecimentoId: string; onMudou?: () => void }) {
  const [itens, setItens] = useState<Setor[]>([]), [maquinas, setMaquinas] = useState<{ setor_id: string | null; nome: string }[]>([]);
  const [unidades, setUnidades] = useState<{ id: string; nome: string }[]>([]), [usuarios, setUsuarios] = useState<{ id: string; nome: string; unidade_id: string | null }[]>([]);
  const [form, setForm] = useState<typeof vazio | null>(null), [editando, setEditando] = useState<string | null>(null);
  const [excluir, setExcluir] = useState<Setor | null>(null), [ocupado, setOcupado] = useState(false);
  const carregar = async () => {
    const [s, m] = await Promise.all([
      supabase.from('producao_setores').select('*').eq('estabelecimento_id', estabelecimentoId).order('nome'),
      supabase.from('producao_maquinas').select('setor_id, nome').eq('estabelecimento_id', estabelecimentoId).order('nome'),
    ]);
    if (s.error || m.error) return toast.error('Não foi possível carregar os setores');
    setItens(s.data || []); setMaquinas(m.data || []);
  };
  useEffect(() => {
    void carregar();
    supabase.from('unidades').select('id,nome').eq('estabelecimento_id', estabelecimentoId).order('nome').then(u => { if (u.error) toast.error('Não foi possível carregar as unidades da empresa'); else setUnidades(u.data || []); });
    supabase.from('usuarios').select('id,nome,unidade_id').eq('estabelecimento_id', estabelecimentoId).eq('ativo', true).order('nome').then(u => { if (u.error) toast.error('Não foi possível carregar os usuários'); else setUsuarios(u.data || []); });
  }, [estabelecimentoId]); // eslint-disable-line react-hooks/exhaustive-deps
  const nome = (l: { id: string; nome: string }[], id: string | null) => l.find(x => x.id === id)?.nome;
  const doSetor = (id: string) => maquinas.filter(m => m.setor_id === id);
  const encarregados = form ? encarregadosDaUnidade(usuarios, form.unidade_id) : [];
  const encarregadoSelecionado = form ? usuarios.find(u => u.id === form.encarregado_id) : undefined;
  const encarregadoDeOutraUnidade = !!form && !!form.encarregado_id && !!encarregadoSelecionado && !encarregadoPertenceAUnidade(encarregadoSelecionado, form.unidade_id);
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    if (!form.nome.trim()) return toast.error('Informe o nome do setor');
    if (!form.unidade_id) return toast.error('Informe a unidade da empresa do setor');
    if (!form.encarregado_id) return toast.error('Informe o encarregado do setor');
    const responsavel = usuarios.find(u => u.id === form.encarregado_id);
    if (responsavel && !encarregadoPertenceAUnidade(responsavel, form.unidade_id)) return toast.error('O encarregado precisa pertencer à mesma unidade do setor');
    setOcupado(true);
    const dados = { nome: form.nome.trim(), unidade_id: form.unidade_id, encarregado_id: form.encarregado_id, ativo: form.ativo, estabelecimento_id: estabelecimentoId };
    const r = editando ? await supabase.from('producao_setores').update(dados).eq('id', editando) : await supabase.from('producao_setores').insert(dados);
    setOcupado(false);
    if (r.error) return toast.error(r.error.code === '23505' ? 'Já existe um setor com este nome nesta unidade' : r.error.code === '23514' ? r.error.message : 'Não foi possível salvar o setor');
    toast.success('Setor salvo'); setForm(null); setEditando(null); void carregar(); onMudou?.();
  };
  const remover = async () => {
    if (!excluir) return;
    setOcupado(true);
    const r = await supabase.from('producao_setores').delete().eq('id', excluir.id);
    setOcupado(false);
    if (r.error) { toast.error(r.error.code === '23503' ? 'Este setor tem máquinas. Passe as máquinas para outro setor antes de excluir.' : 'Não foi possível excluir o setor'); return; }
    setExcluir(null); void carregar(); onMudou?.();
  };

  return <section className="min-w-0 space-y-4" data-testid="setores-producao">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0"><h2 className="text-lg font-semibold">Setores e encarregados</h2><p className="text-sm text-muted-foreground">Cada conjunto de máquinas forma um setor, e o encarregado precisa pertencer à mesma unidade do setor.</p></div>
      {!form && <Button onClick={() => { setEditando(null); setForm({ ...vazio, unidade_id: unidades.length === 1 ? unidades[0].id : '' }); }}><Plus className="mr-2 h-4 w-4" />Novo setor</Button>}
    </div>
    {form && <form onSubmit={salvar} className="space-y-3 rounded-lg border bg-card p-4" data-testid="setor-form">
      <div className="flex items-center gap-2"><h3 className="min-w-0 flex-1 text-sm font-semibold">{editando ? 'Editar setor' : 'Novo setor'}</h3><Button type="button" variant="ghost" size="icon" className="h-7 w-7" aria-label="Fechar" onClick={() => { setForm(null); setEditando(null); }}><X className="h-4 w-4" /></Button></div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1"><Label htmlFor="setor-nome">Nome do setor *</Label><Input id="setor-nome" required placeholder="Ex.: Rebobinagem, Interfolha" value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value })} /></div>
        <div className="space-y-1"><Label htmlFor="setor-unidade">Unidade da empresa *</Label><Select value={form.unidade_id || undefined} onValueChange={v => {
          const responsavel = usuarios.find(u => u.id === form.encarregado_id);
          setForm({ ...form, unidade_id: v, encarregado_id: encarregadoPertenceAUnidade(responsavel, v) ? form.encarregado_id : '' });
        }} disabled={!!editando && !!doSetor(editando).length}><SelectTrigger id="setor-unidade" aria-required="true"><SelectValue placeholder={unidades.length ? 'Selecione a unidade' : 'Cadastre uma unidade da empresa'} /></SelectTrigger><SelectContent>{unidades.map(u => <SelectItem key={u.id} value={u.id}>{u.nome}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-1">
          <Label htmlFor="setor-encarregado">Encarregado *</Label>
          <Select value={form.encarregado_id || NENHUM} onValueChange={v => setForm({ ...form, encarregado_id: v === NENHUM ? '' : v })} disabled={!form.unidade_id}>
            <SelectTrigger id="setor-encarregado" aria-required="true"><SelectValue placeholder={form.unidade_id ? 'Selecione o encarregado' : 'Selecione a unidade primeiro'} /></SelectTrigger>
            <SelectContent>
              <SelectItem value={NENHUM}>Selecione o encarregado</SelectItem>
              {encarregadoDeOutraUnidade && encarregadoSelecionado && <SelectItem value={encarregadoSelecionado.id} disabled>{encarregadoSelecionado.nome} · outra unidade</SelectItem>}
              {encarregados.map(u => <SelectItem key={u.id} value={u.id}>{u.nome}</SelectItem>)}
            </SelectContent>
          </Select>
          {!!form.unidade_id && !encarregados.length && !encarregadoSelecionado && <p className="text-xs text-muted-foreground" data-testid="setor-sem-encarregados-unidade">Nenhum usuário ativo desta unidade. Cadastre um usuário ou ajuste a unidade dele no cadastro de usuários.</p>}
          {encarregadoDeOutraUnidade && <p className="text-xs text-warning" data-testid="setor-encarregado-unidade-divergente">O encarregado atual pertence a outra unidade. Escolha alguém da unidade do setor.</p>}
        </div>
      </div>
      {!!editando && !!doSetor(editando).length && <p className="text-xs text-muted-foreground">A unidade não pode mudar enquanto o setor tiver máquinas.</p>}
      <Label className="flex items-center gap-2"><Checkbox checked={form.ativo} onCheckedChange={v => setForm({ ...form, ativo: v === true })} />Setor ativo</Label>
      <div className="flex justify-end"><Button type="submit" disabled={ocupado}>Salvar setor</Button></div>
    </form>}
    {!itens.length && !form && <p className="text-sm text-muted-foreground">Nenhum setor cadastrado. Crie os setores para depois informar o setor de cada máquina.</p>}
    <div className="grid gap-3 sm:grid-cols-2">{itens.map(s => { const ms = doSetor(s.id); return <div key={s.id} className="flex h-full min-w-0 flex-col rounded-lg border bg-card p-4" data-testid="setor-card">
      <div className="flex items-start gap-3"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary"><Layers className="h-5 w-5" /></div><div className="min-w-0 flex-1 break-words"><p className="font-semibold">{s.nome}</p><p className="flex items-center gap-1 text-sm text-muted-foreground"><UserRound className="h-3.5 w-3.5 shrink-0" />{nome(usuarios, s.encarregado_id) ?? 'Sem encarregado'}</p></div></div>
      <div className="mt-3 flex flex-wrap gap-1"><Badge variant={s.ativo ? 'default' : 'secondary'}>{s.ativo ? 'Ativo' : 'Inativo'}</Badge><Badge variant="outline" className="max-w-full truncate">{nome(unidades, s.unidade_id) ?? 'Unidade'}</Badge><Badge variant="outline">{ms.length} máquina(s)</Badge></div>
      {!!ms.length && <p className="mt-2 break-words text-sm text-muted-foreground">{ms.map(m => m.nome).join(', ')}</p>}
      <div className="mt-auto flex justify-end gap-1 border-t pt-2"><Button variant="ghost" size="sm" aria-label={`Editar ${s.nome}`} onClick={() => { setEditando(s.id); setForm({ nome: s.nome, unidade_id: s.unidade_id, encarregado_id: s.encarregado_id ?? '', ativo: s.ativo }); }}><Pencil className="mr-1 h-4 w-4" />Editar</Button><Button variant="ghost" size="sm" aria-label={`Excluir ${s.nome}`} onClick={() => setExcluir(s)}><Trash2 className="mr-1 h-4 w-4" />Excluir</Button></div>
    </div>; })}</div>
    <DeleteConfirmDialog open={!!excluir} onOpenChange={v => { if (!v) setExcluir(null); }} onConfirm={remover} itemName={excluir?.nome} isLoading={ocupado} />
  </section>;
}
