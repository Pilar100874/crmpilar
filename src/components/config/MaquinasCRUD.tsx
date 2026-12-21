import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { DeleteConfirmDialog } from '@/components/ui/delete-confirm-dialog';
import { Plus, Pencil, Trash2, ArrowLeft, Cog, Wrench } from 'lucide-react';
import { toast } from '@/lib/toast-config';
import type { Tables } from '@/integrations/supabase/types';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { MaquinaUsuariosCRUD } from './MaquinaUsuariosCRUD';
import { MaquinaPecasCRUD } from './MaquinaPecasCRUD';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { grausConhecimento } from '@/lib/producao/regrasProduto';
import { conhecimentoMaquinaValido } from '@/lib/producao/conhecimentoMaquina';

type Maquina = Tables<'producao_maquinas'>;
const vazio = { nome: '', fabricante: '', modelo: '', setor: '', observacoes: '', ativo: true, em_manutencao: false, unidade_id: '' };

export function MaquinasCRUD({ estabelecimentoId }: { estabelecimentoId: string }) {
  const [items, setItems] = useState<Maquina[]>([]);
  const [busca, setBusca] = useState('');
  const [aberto, setAberto] = useState(false);
  const [editando, setEditando] = useState<string | null>(null);
  const [form, setForm] = useState(vazio);
  const [excluir, setExcluir] = useState<Maquina | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [unidades, setUnidades] = useState<{ id: string; nome: string }[]>([]);
  const [usuarios, setUsuarios] = useState<{ id: string; nome: string }[]>([]);
  const [aba, setAba] = useState('dados');
  const [primeiroUsuario, setPrimeiroUsuario] = useState({ usuario_id: '', grau_conhecimento: '', observacoes: '' });
  useEffect(() => {
    supabase.from('usuarios').select('id,nome').eq('estabelecimento_id', estabelecimentoId).eq('operador_maquina', true).order('nome').then(u => {
      if (u.error) toast.error('Não foi possível carregar os operadores de máquina'); else setUsuarios(u.data || []);
    });
    supabase.from('unidades').select('id,nome').eq('estabelecimento_id', estabelecimentoId).order('nome').then(u => {
      if (u.error) toast.error('Não foi possível carregar as unidades da empresa'); else setUnidades(u.data || []);
    });
  }, [estabelecimentoId]);
  const nomeUnidade = (id: string | null) => unidades.find(u => u.id === id)?.nome;
  const carregar = async () => {
    const r = await supabase.from('producao_maquinas').select('*').eq('estabelecimento_id', estabelecimentoId).order('nome');
    if (r.error) toast.error('Não foi possível carregar as máquinas'); else setItems(r.data || []);
  };
  useEffect(() => { void carregar(); }, [estabelecimentoId]);
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nome.trim()) { toast.error('Informe o nome da máquina'); setAba('dados'); return; }
    if (!form.unidade_id) { toast.error('Informe a unidade da empresa da máquina'); return; }
    if (!editando && !conhecimentoMaquinaValido(primeiroUsuario.usuario_id, primeiroUsuario.grau_conhecimento)) {
      toast.error('Cadastre um usuário e seu grau de conhecimento'); setAba('usuarios'); return;
    }
    setOcupado(true);
    // O código é interno: o banco gera um sequencial ao cadastrar e ele não é digitado nem exibido.
    const dados = { ...form, nome: form.nome.trim(), setor: form.setor.trim() || null, unidade_id: form.unidade_id, estabelecimento_id: estabelecimentoId };
    if (editando) {
      const vinculos = await supabase.from('producao_maquina_usuarios').select('id').eq('maquina_id', editando).limit(1);
      if (vinculos.error || !vinculos.data?.length) {
        setOcupado(false); setAba('usuarios'); toast.error(vinculos.error ? 'Não foi possível verificar os usuários da máquina' : 'Cadastre um usuário e seu grau de conhecimento'); return;
      }
    }
    const r = editando ? await supabase.from('producao_maquinas').update(dados).eq('id', editando).select('id').single() : await supabase.rpc('producao_cadastrar_maquina_com_usuario', { p_dados: dados, p_usuario: primeiroUsuario.usuario_id, p_conhecimento: primeiroUsuario.grau_conhecimento, p_observacoes: primeiroUsuario.observacoes });
    setOcupado(false);
    if (r.error) { toast.error(r.error.code === '23514' ? r.error.message : 'Não foi possível salvar a máquina'); return; }
    toast.success('Máquina salva');
    if (!editando && typeof r.data === 'string') { setEditando(r.data); setAba('usuarios'); } else setAberto(false);
    void carregar();
  };
  const remover = async () => {
    if (!excluir) return;
    setOcupado(true);
    const r = await supabase.from('producao_maquinas').delete().eq('id', excluir.id);
    setOcupado(false);
    if (r.error) { toast.error('Não foi possível excluir a máquina'); return; }
    setExcluir(null); void carregar();
  };
  const abrirEdicao = (m: Maquina) => { setAba('dados'); setEditando(m.id); setForm({ nome: m.nome, fabricante: m.fabricante || '', modelo: m.modelo || '', setor: m.setor || '', observacoes: m.observacoes || '', ativo: m.ativo, em_manutencao: m.em_manutencao, unidade_id: m.unidade_id || '' }); setAberto(true); };
  if (aberto) return <section className="space-y-4 min-w-0">
    <div className="flex flex-wrap items-center gap-2"><Button variant="ghost" size="sm" onClick={() => setAberto(false)}><ArrowLeft className="mr-1 h-4 w-4" />Voltar</Button><h2 className="text-lg font-semibold break-words min-w-0">{editando ? `Editar máquina: ${form.nome}` : 'Nova máquina'}</h2></div>
    <div className="rounded-lg border bg-card p-4">
      <Tabs value={aba} onValueChange={setAba}><TabsList className="grid h-auto w-full grid-cols-1 sm:grid-cols-3"><TabsTrigger value="dados">Dados da máquina</TabsTrigger><TabsTrigger value="pecas" disabled={!editando}>Peças de manutenção</TabsTrigger><TabsTrigger value="usuarios">Usuários e conhecimento *</TabsTrigger></TabsList>
      <TabsContent value="dados"><form onSubmit={salvar} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">{(['nome', 'fabricante', 'modelo', 'setor'] as const).map(k => <div key={k} className="space-y-1"><Label htmlFor={`maquina-${k}`}>{({ nome: 'Nome', fabricante: 'Fabricante', modelo: 'Modelo', setor: 'Setor' })[k]}{k === 'nome' && ' *'}</Label><Input id={`maquina-${k}`} required={k === 'nome'} list={k === 'setor' ? 'maquina-setores' : undefined} placeholder={k === 'setor' ? 'Ex.: Corte, Impressão, Acabamento' : undefined} value={form[k]} onChange={e => setForm({ ...form, [k]: e.target.value })} /></div>)}
        <datalist id="maquina-setores">{[...new Set(items.map(m => m.setor).filter(Boolean))].map(x => <option key={x!} value={x!} />)}</datalist>
        <div className="space-y-1"><Label htmlFor="maquina-unidade">Unidade da empresa *</Label><Select value={form.unidade_id || undefined} onValueChange={v => setForm({ ...form, unidade_id: v })}><SelectTrigger id="maquina-unidade" aria-required="true"><SelectValue placeholder={unidades.length ? 'Selecione a unidade' : 'Cadastre uma unidade da empresa'} /></SelectTrigger><SelectContent>{unidades.map(u => <SelectItem key={u.id} value={u.id}>{u.nome}</SelectItem>)}</SelectContent></Select></div></div>
      <div className="flex flex-wrap gap-4"><Label className="flex items-center gap-2"><Checkbox checked={form.ativo} onCheckedChange={v => setForm({ ...form, ativo: v === true })} />Máquina ativa</Label>
      <Label htmlFor="maquina-manutencao" className="flex items-center gap-2"><Checkbox id="maquina-manutencao" checked={form.em_manutencao} onCheckedChange={v => setForm({ ...form, em_manutencao: v === true })} />Em manutenção</Label></div>
      <div className="space-y-1"><Label htmlFor="maquina-obs">Observações</Label><Textarea id="maquina-obs" value={form.observacoes} onChange={e => setForm({ ...form, observacoes: e.target.value })} /></div>
      <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setAberto(false)}>Cancelar</Button><Button disabled={ocupado}>Salvar</Button></div>
    </form></TabsContent>
    <TabsContent value="pecas">{editando && <MaquinaPecasCRUD estabelecimentoId={estabelecimentoId} maquinaId={editando} />}</TabsContent>
    <TabsContent value="usuarios">{editando ? <MaquinaUsuariosCRUD estabelecimentoId={estabelecimentoId} maquinaId={editando} /> : <form onSubmit={salvar} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2"><Label>Usuário *</Label><Select value={primeiroUsuario.usuario_id} onValueChange={usuario_id => setPrimeiroUsuario({ ...primeiroUsuario, usuario_id })}><SelectTrigger aria-label="Usuário" aria-required="true"><SelectValue placeholder="Selecione o usuário" /></SelectTrigger><SelectContent>{usuarios.map(u => <SelectItem key={u.id} value={u.id}>{u.nome}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-2"><Label>Grau de conhecimento *</Label><Select value={primeiroUsuario.grau_conhecimento} onValueChange={grau_conhecimento => setPrimeiroUsuario({ ...primeiroUsuario, grau_conhecimento })}><SelectTrigger aria-label="Grau de conhecimento" aria-required="true"><SelectValue placeholder="Selecione o conhecimento" /></SelectTrigger><SelectContent>{grausConhecimento.map(g => <SelectItem key={g.valor} value={g.valor}>{g.nome}</SelectItem>)}</SelectContent></Select></div>
      </div>
      {!usuarios.length && <p className="text-sm text-muted-foreground">Nenhum operador cadastrado. Marque “Operador de máquina” no cadastro do usuário.</p>}
      <div className="space-y-2"><Label htmlFor="maquina-conhecimento-obs">Observações do conhecimento</Label><Textarea id="maquina-conhecimento-obs" value={primeiroUsuario.observacoes} onChange={e => setPrimeiroUsuario({ ...primeiroUsuario, observacoes: e.target.value })} /></div>
      <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setAba('dados')}>Dados da máquina</Button><Button disabled={ocupado}>Salvar máquina</Button></div>
    </form>}</TabsContent>
    </Tabs></div>
    <DeleteConfirmDialog open={!!excluir} onOpenChange={v => { if (!v) setExcluir(null); }} onConfirm={remover} itemName={excluir?.nome} isLoading={ocupado} />
  </section>;
  return <section className="space-y-4 min-w-0">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">Máquinas</h2><Button onClick={() => { setAba('dados'); setPrimeiroUsuario({ usuario_id: '', grau_conhecimento: '', observacoes: '' }); setEditando(null); setForm(vazio); setAberto(true); }}><Plus className="mr-2 h-4 w-4" />Nova máquina</Button></div>
    <Input aria-label="Buscar máquinas" placeholder="Buscar por nome, fabricante ou modelo" value={busca} onChange={e => setBusca(e.target.value)} />
    {!items.length && <p className="text-muted-foreground text-sm">Nenhuma máquina cadastrada.</p>}
    <div className="grid gap-3 sm:grid-cols-2">
    {items.filter(m => `${m.nome} ${m.fabricante || ''} ${m.modelo || ''}`.toLowerCase().includes(busca.toLowerCase())).map(m => <div key={m.id} role="button" tabIndex={0} onClick={() => abrirEdicao(m)} onKeyDown={e => { if (e.key === 'Enter') abrirEdicao(m); }} className="cursor-pointer rounded-lg border bg-card p-4 transition-shadow hover:shadow-md min-w-0">
      <div className="flex items-start gap-3"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary"><Cog className="h-5 w-5" /></div>
        <div className="min-w-0 flex-1 break-words"><p className="font-semibold">{m.nome}</p></div></div>
      <div className="mt-3 flex flex-wrap gap-1"><Badge variant={m.ativo ? 'default' : 'secondary'}>{m.ativo ? 'Ativa' : 'Inativa'}</Badge>{m.em_manutencao && <Badge variant="destructive"><Wrench className="mr-1 h-3 w-3" />Em manutenção</Badge>}<Badge variant="outline" className="max-w-full truncate">{nomeUnidade(m.unidade_id) || 'Sem unidade'}</Badge></div>
      <p className="mt-2 text-sm text-muted-foreground break-words">{[m.setor, m.fabricante, m.modelo].filter(Boolean).join(' · ') || 'Sem fabricante/modelo'}</p>
      <div className="mt-3 flex justify-end gap-1 border-t pt-2" onClick={e => e.stopPropagation()}><Button variant="ghost" size="sm" aria-label={`Editar ${m.nome}`} onClick={() => abrirEdicao(m)}><Pencil className="mr-1 h-4 w-4" />Editar</Button><Button variant="ghost" size="sm" aria-label={`Excluir ${m.nome}`} onClick={() => setExcluir(m)}><Trash2 className="mr-1 h-4 w-4" />Excluir</Button></div>
    </div>)}
    </div>
    <DeleteConfirmDialog open={!!excluir} onOpenChange={v => { if (!v) setExcluir(null); }} onConfirm={remover} itemName={excluir?.nome} description="Excluir esta máquina também remove seus vínculos com produtos e usuários. Deseja continuar?" isLoading={ocupado} />
  </section>;
}