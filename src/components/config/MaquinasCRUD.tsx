import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { DeleteConfirmDialog } from '@/components/ui/delete-confirm-dialog';
import { Plus, Pencil, Trash2, ArrowLeft, Cog, Wrench, Copy, Users } from 'lucide-react';
import { toast } from '@/lib/toast-config';
import type { Tables } from '@/integrations/supabase/types';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { MaquinaUsuariosCRUD } from './MaquinaUsuariosCRUD';
import { MaquinaPecasCRUD } from './MaquinaPecasCRUD';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { grausConhecimento } from '@/lib/producao/regrasProduto';
import { conhecimentoMaquinaValido } from '@/lib/producao/conhecimentoMaquina';
import { rotuloSetor, setorDaMaquina, setoresParaMaquina, type SetorProducao } from '@/lib/producao/setoresProducao';
import { SetoresProducaoCRUD } from './SetoresProducaoCRUD';
import { dadosParaDuplicarMaquina, type FormMaquina } from '@/lib/producao/duplicarMaquina';

type Maquina = Tables<'producao_maquinas'>;
type ConhecimentoMaquina = {
  id: string;
  maquina_id: string;
  grau_conhecimento: string;
  observacoes: string | null;
  usuario: { id: string; nome: string } | null;
};
const vazio: FormMaquina = { nome: '', fabricante: '', modelo: '', setor_id: '', observacoes: '', ativo: true, em_manutencao: false, unidade_id: '' };

export function MaquinasCRUD({ estabelecimentoId }: { estabelecimentoId: string }) {
  const [items, setItems] = useState<Maquina[]>([]);
  const [conhecimentos, setConhecimentos] = useState<Record<string, ConhecimentoMaquina[]>>({});
  const [busca, setBusca] = useState('');
  const [aberto, setAberto] = useState(false);
  const [editando, setEditando] = useState<string | null>(null);
  const [duplicandoDe, setDuplicandoDe] = useState<string | null>(null);
  const [form, setForm] = useState<FormMaquina>(vazio);
  const [excluir, setExcluir] = useState<Maquina | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [unidades, setUnidades] = useState<{ id: string; nome: string }[]>([]);
  const [usuarios, setUsuarios] = useState<{ id: string; nome: string }[]>([]);
  const [aba, setAba] = useState('dados');
  const [setores, setSetores] = useState<SetorProducao[]>([]), [visao, setVisao] = useState('maquinas');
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
  const carregarSetores = async () => {
    const r = await (supabase as any).from('producao_setores').select('id, nome, unidade_id, encarregado_id, ativo, encarregado:usuarios!producao_setores_encarregado_id_fkey(nome)').eq('estabelecimento_id', estabelecimentoId).order('nome');
    if (r.error) toast.error('Não foi possível carregar os setores'); else setSetores((r.data || []).map((x: any) => ({ ...x, encarregado_nome: x.encarregado?.nome ?? null })));
  };
  useEffect(() => { void carregarSetores(); }, [estabelecimentoId]); // eslint-disable-line react-hooks/exhaustive-deps
  const setoresDaUnidade = setoresParaMaquina(setores, form.unidade_id, form.setor_id);
  const carregar = async () => {
    const r = await supabase.from('producao_maquinas').select('*').eq('estabelecimento_id', estabelecimentoId).order('nome');
    if (r.error) { toast.error('Não foi possível carregar as máquinas'); return; }
    const maquinas = r.data || [];
    setItems(maquinas);
    if (!maquinas.length) { setConhecimentos({}); return; }
    const vinculos: ConhecimentoMaquina[] = [];
    for (let inicio = 0; ; ) {
      const v = await supabase.from('producao_maquina_usuarios')
        .select('id,maquina_id,grau_conhecimento,observacoes,usuario:usuarios!inner(id,nome)')
        .in('maquina_id', maquinas.map(m => m.id))
        .order('id')
        .range(inicio, inicio + 499);
      if (v.error) { toast.error('Não foi possível carregar os usuários e conhecimentos das máquinas'); setConhecimentos({}); return; }
      if (!v.data?.length) break;
      vinculos.push(...(v.data as unknown as ConhecimentoMaquina[]));
      // Continue mesmo com páginas curtas: o serviço pode aplicar um limite menor.
      inicio += v.data.length;
    }
    const grupos: Record<string, ConhecimentoMaquina[]> = {};
    for (const v of vinculos) {
      if (!v.usuario) continue;
      (grupos[v.maquina_id] ||= []).push(v);
    }
    Object.values(grupos).forEach(lista => lista.sort((a, b) => (a.usuario?.nome || '').localeCompare(b.usuario?.nome || '', 'pt-BR')));
    setConhecimentos(grupos);
  };
  useEffect(() => { void carregar(); }, [estabelecimentoId]);
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nome.trim()) { toast.error('Informe o nome da máquina'); setAba('dados'); return; }
    if (!form.unidade_id) { toast.error('Informe a unidade da empresa da máquina'); return; }
    if (!form.setor_id) { toast.error('Informe o setor da máquina'); setAba('dados'); return; }
    if (!editando && !conhecimentoMaquinaValido(primeiroUsuario.usuario_id, primeiroUsuario.grau_conhecimento)) {
      toast.error('Cadastre um usuário e seu grau de conhecimento'); setAba('usuarios'); return;
    }
    setOcupado(true);
    // O código é interno: o banco gera um sequencial ao cadastrar e ele não é digitado nem exibido.
    const dados = { ...form, nome: form.nome.trim(), unidade_id: form.unidade_id, estabelecimento_id: estabelecimentoId };
    if (editando) {
      const vinculos = await supabase.from('producao_maquina_usuarios').select('id').eq('maquina_id', editando).limit(1);
      if (vinculos.error || !vinculos.data?.length) {
        setOcupado(false); setAba('usuarios'); toast.error(vinculos.error ? 'Não foi possível verificar os usuários da máquina' : 'Cadastre um usuário e seu grau de conhecimento'); return;
      }
    }
    const r = editando ? await supabase.from('producao_maquinas').update(dados).eq('id', editando).select('id').single() : await supabase.rpc('producao_cadastrar_maquina_com_usuario', { p_dados: dados, p_usuario: primeiroUsuario.usuario_id, p_conhecimento: primeiroUsuario.grau_conhecimento, p_observacoes: primeiroUsuario.observacoes });
    setOcupado(false);
    if (r.error) { toast.error(r.error.code === '23514' ? r.error.message : 'Não foi possível salvar a máquina'); return; }
    toast.success(duplicandoDe ? 'Máquina duplicada' : 'Máquina salva');
    setDuplicandoDe(null);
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
  const abrirEdicao = (m: Maquina) => { setAba('dados'); setDuplicandoDe(null); setEditando(m.id); setForm({ nome: m.nome, fabricante: m.fabricante || '', modelo: m.modelo || '', setor_id: m.setor_id || '', observacoes: m.observacoes || '', ativo: m.ativo, em_manutencao: m.em_manutencao, unidade_id: m.unidade_id || '' }); setAberto(true); };
  const abrirDuplicacao = (m: Maquina) => {
    setAba('dados');
    setEditando(null);
    setDuplicandoDe(m.nome);
    setPrimeiroUsuario({ usuario_id: '', grau_conhecimento: '', observacoes: '' });
    setForm(dadosParaDuplicarMaquina(m, items));
    setAberto(true);
  };
  if (aberto) return <section className="space-y-4 min-w-0">
    <div className="flex flex-wrap items-center gap-2"><Button variant="ghost" size="sm" onClick={() => setAberto(false)}><ArrowLeft className="mr-1 h-4 w-4" />Voltar</Button><h2 className="text-lg font-semibold break-words min-w-0">{editando ? `Editar máquina: ${form.nome}` : duplicandoDe ? `Duplicar máquina: ${duplicandoDe}` : 'Nova máquina'}</h2></div>
    {duplicandoDe && <p className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm" data-testid="aviso-duplicacao-maquina">Os dados de <strong>{duplicandoDe}</strong> foram copiados. Revise, informe o primeiro usuário e salve para criar a nova máquina. A original não será alterada.</p>}
    <div className="rounded-lg border bg-card p-4">
      <Tabs value={aba} onValueChange={setAba}><TabsList className="grid h-auto w-full grid-cols-1 sm:grid-cols-3"><TabsTrigger value="dados">Dados da máquina</TabsTrigger><TabsTrigger value="pecas" disabled={!editando}>Peças de manutenção</TabsTrigger><TabsTrigger value="usuarios">Usuários e conhecimento *</TabsTrigger></TabsList>
      <TabsContent value="dados"><form onSubmit={salvar} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">{(['nome', 'fabricante', 'modelo'] as const).map(k => <div key={k} className="space-y-1"><Label htmlFor={`maquina-${k}`}>{({ nome: 'Nome', fabricante: 'Fabricante', modelo: 'Modelo' })[k]}{k === 'nome' && ' *'}</Label><Input id={`maquina-${k}`} required={k === 'nome'} value={form[k]} onChange={e => setForm({ ...form, [k]: e.target.value })} /></div>)}
        <div className="space-y-1"><Label htmlFor="maquina-unidade">Unidade da empresa *</Label><Select value={form.unidade_id || undefined} onValueChange={v => setForm({ ...form, unidade_id: v, setor_id: setores.some(s => s.id === form.setor_id && s.unidade_id === v) ? form.setor_id : '' })}><SelectTrigger id="maquina-unidade" aria-required="true"><SelectValue placeholder={unidades.length ? 'Selecione a unidade' : 'Cadastre uma unidade da empresa'} /></SelectTrigger><SelectContent>{unidades.map(u => <SelectItem key={u.id} value={u.id}>{u.nome}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-1"><Label htmlFor="maquina-setor">Setor *</Label><Select value={form.setor_id || undefined} onValueChange={v => setForm({ ...form, setor_id: v })} disabled={!form.unidade_id}><SelectTrigger id="maquina-setor" aria-required="true"><SelectValue placeholder={!form.unidade_id ? 'Escolha primeiro a unidade' : setoresDaUnidade.length ? 'Selecione o setor' : 'Cadastre um setor nesta unidade'} /></SelectTrigger><SelectContent>{setoresDaUnidade.map(s => <SelectItem key={s.id} value={s.id}>{s.nome}{s.encarregado_nome ? ` · ${s.encarregado_nome}` : ''}</SelectItem>)}</SelectContent></Select>
          {!!form.unidade_id && !setoresDaUnidade.length && <p className="text-xs text-muted-foreground">Esta unidade ainda não tem setor. Volte e cadastre em “Setores e encarregados”.</p>}</div></div>
      <div className="flex flex-wrap gap-4"><Label className="flex items-center gap-2"><Checkbox checked={form.ativo} onCheckedChange={v => setForm({ ...form, ativo: v === true })} />Máquina ativa</Label>
      <Label htmlFor="maquina-manutencao" className="flex items-center gap-2"><Checkbox id="maquina-manutencao" checked={form.em_manutencao} onCheckedChange={v => setForm({ ...form, em_manutencao: v === true })} />Em manutenção</Label></div>
      <div className="space-y-1"><Label htmlFor="maquina-obs">Observações</Label><Textarea id="maquina-obs" value={form.observacoes} onChange={e => setForm({ ...form, observacoes: e.target.value })} /></div>
      <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setAberto(false)}>Cancelar</Button><Button disabled={ocupado}>Salvar</Button></div>
    </form></TabsContent>
    <TabsContent value="pecas">{editando && <MaquinaPecasCRUD estabelecimentoId={estabelecimentoId} maquinaId={editando} />}</TabsContent>
    <TabsContent value="usuarios">{editando ? <MaquinaUsuariosCRUD estabelecimentoId={estabelecimentoId} maquinaId={editando} onMudou={carregar} /> : <form onSubmit={salvar} className="space-y-4">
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
    <Tabs value={visao} onValueChange={setVisao}><TabsList className="h-auto w-fit max-w-full flex-wrap"><TabsTrigger value="maquinas">Máquinas</TabsTrigger><TabsTrigger value="setores">Setores e encarregados</TabsTrigger></TabsList></Tabs>
    {visao === 'setores' ? <SetoresProducaoCRUD estabelecimentoId={estabelecimentoId} onMudou={carregarSetores} /> : <>
    {items.some(m => !m.setor_id) && <p className="rounded-md border border-warning/40 bg-warning/5 p-2 text-sm" data-testid="maquinas-sem-setor">{items.filter(m => !m.setor_id).length} máquina(s) ainda sem setor. Abra cada uma e informe o setor.</p>}
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">Máquinas</h2><Button onClick={() => { setAba('dados'); setPrimeiroUsuario({ usuario_id: '', grau_conhecimento: '', observacoes: '' }); setEditando(null); setDuplicandoDe(null); setForm(vazio); setAberto(true); }}><Plus className="mr-2 h-4 w-4" />Nova máquina</Button></div>
    <Input aria-label="Buscar máquinas" placeholder="Buscar por nome, fabricante ou modelo" value={busca} onChange={e => setBusca(e.target.value)} />
    {!items.length && <p className="text-muted-foreground text-sm">Nenhuma máquina cadastrada.</p>}
    <div className="grid gap-3 sm:grid-cols-2">
    {items.filter(m => `${m.nome} ${m.fabricante || ''} ${m.modelo || ''}`.toLowerCase().includes(busca.toLowerCase())).map(m => <div key={m.id} role="button" tabIndex={0} onClick={() => abrirEdicao(m)} onKeyDown={e => { if (e.key === 'Enter') abrirEdicao(m); }} className="cursor-pointer rounded-lg border bg-card p-4 transition-shadow hover:shadow-md min-w-0">
      <div className="flex items-start gap-3"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary"><Cog className="h-5 w-5" /></div>
        <div className="min-w-0 flex-1 break-words"><p className="font-semibold">{m.nome}</p></div></div>
      <div className="mt-3 flex flex-wrap gap-1"><Badge variant={m.ativo ? 'default' : 'secondary'}>{m.ativo ? 'Ativa' : 'Inativa'}</Badge>{m.em_manutencao && <Badge variant="destructive"><Wrench className="mr-1 h-3 w-3" />Em manutenção</Badge>}<Badge variant="outline" className="max-w-full truncate">{nomeUnidade(m.unidade_id) || 'Sem unidade'}</Badge><Badge variant={m.setor_id ? 'outline' : 'destructive'} className="max-w-full truncate">{rotuloSetor(setorDaMaquina(setores, m))}</Badge></div>
      <div className="mt-3 space-y-2 border-t pt-3" data-testid={`maquina-conhecimentos-${m.id}`}>
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><Users className="h-3.5 w-3.5" />Usuários e conhecimentos</p>
        {(conhecimentos[m.id] || []).length ? <ul className="space-y-1.5">{(conhecimentos[m.id] || []).map(v => <li key={v.id} className="flex flex-wrap items-center justify-between gap-1.5 text-sm"><span className="min-w-0 break-words">{v.usuario?.nome}</span><Badge variant="outline">{grausConhecimento.find(g => g.valor === v.grau_conhecimento)?.nome || v.grau_conhecimento}</Badge></li>)}</ul> : <p className="text-xs text-muted-foreground">Nenhum usuário vinculado.</p>}
      </div>
      <div className="mt-3 flex flex-wrap justify-end gap-1 border-t pt-2" onClick={e => e.stopPropagation()}><Button variant="ghost" size="sm" aria-label={`Duplicar ${m.nome}`} title="Criar uma nova máquina com estes dados" onClick={() => abrirDuplicacao(m)}><Copy className="mr-1 h-4 w-4" />Duplicar</Button><Button variant="ghost" size="sm" aria-label={`Editar ${m.nome}`} onClick={() => abrirEdicao(m)}><Pencil className="mr-1 h-4 w-4" />Editar</Button><Button variant="ghost" size="sm" aria-label={`Excluir ${m.nome}`} onClick={() => setExcluir(m)}><Trash2 className="mr-1 h-4 w-4" />Excluir</Button></div>
    </div>)}
    </div>
    <DeleteConfirmDialog open={!!excluir} onOpenChange={v => { if (!v) setExcluir(null); }} onConfirm={remover} itemName={excluir?.nome} description="Excluir esta máquina também remove seus vínculos com produtos e usuários. Deseja continuar?" isLoading={ocupado} />
    </>}
  </section>;
}