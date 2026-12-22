import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, ClipboardList, Cog, Flag, Layers, Package, RotateCcw, Save, Trash2, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { FichaProducao } from '@/lib/producao/fichaProducao';
import { cenarioInicial, duracao, simularLote } from '@/lib/producao/simulacaoLote';
import type { MaquinaOpcao } from './ProdutoProducaoTabs';
import { grausConhecimento } from '@/lib/producao/regrasProduto';

export type OperadorSimulacao = { id: string; nome: string; grau: string };

type Materia = { id: string; nome: string; unidade?: string | null; preco_tabela?: number | null };
type CenarioGuardado = { id: string; nome: string; tempo: string; dias: string; custo: string; pessoas: number; pode: boolean; detalhe: string };

const PASSOS = [
  { nome: 'Lote', icone: Package, titulo: 'Quanto você quer produzir?', texto: 'Informe a quantidade do lote e a jornada de trabalho. A simulação usa somente os parâmetros desta ficha: não consulta o estoque, não cria ordem e não altera a ficha.' },
  { nome: 'Matérias-primas', icone: Layers, titulo: 'Com qual matéria-prima?', texto: 'Escolha, em cada material, a matéria-prima principal ou um substituto para ver como o consumo, as cargas e o custo mudam.' },
  { nome: 'Máquinas', icone: Cog, titulo: 'Em quais máquinas?', texto: 'Escolha a máquina de cada etapa, diga se haverá troca de produto (setup inicial) e quantas reposições de matéria-prima acontecem no lote.' },
  { nome: 'Equipe', icone: Users, titulo: 'Quem vai trabalhar?', texto: 'Veja quantos funcionários cada máquina exige e os serviços de apoio. Se quiser, informe quantas pessoas estarão disponíveis para testar o cenário.' },
  { nome: 'Check list', icone: ClipboardList, titulo: 'O que precisa ser conferido?', texto: 'Estas são as verificações que o operador fará durante a produção. Marque para ensaiar a conferência; nada é gravado.' },
  { nome: 'Resultado', icone: Flag, titulo: 'Resultado da simulação', texto: 'Resumo do cenário escolhido. Guarde-o e mude uma matéria-prima, uma máquina ou a equipe para comparar.' },
] as const;

const numero = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 4 });
const moeda = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const campo = 'h-10 px-3 text-sm';

/** Step-by-step what-if of one batch; it never reads stock and never changes the recipe. */
export function SimulacaoLoteWizard({ ficha, quantidade, onQuantidade, escolhas, onEscolhas, materias, maquinas, operadores, usuariosPorMaquina = {}, carregandoOperadores = false, erroOperadores = false, erro, onEditar }: {
  ficha: FichaProducao; quantidade: number; onQuantidade: (n: number) => void; escolhas: Record<string, string>; onEscolhas: (e: Record<string, string>) => void;
  materias: Materia[]; maquinas: MaquinaOpcao[]; operadores: Record<string, number>; erro: string | null; onEditar?: (passoDaFicha: number) => void;
  usuariosPorMaquina?: Record<string, OperadorSimulacao[]>; carregandoOperadores?: boolean; erroOperadores?: boolean;
}) {
  const [passo, setPasso] = useState(0);
  const [parametros, setParametros] = useState(cenarioInicial);
  const [conferidos, setConferidos] = useState<string[]>([]);
  const [guardados, setGuardados] = useState<CenarioGuardado[]>([]);
  const indisponiveis = useMemo(() => maquinas.filter(m => !m.ativo || m.em_manutencao).map(m => m.id), [maquinas]);
  const r = useMemo(() => erro ? null : simularLote(ficha, { ...parametros, quantidade, escolhas }, { materias, operadoresPorMaquina: operadores, indisponiveis }), [erro, ficha, parametros, quantidade, escolhas, materias, operadores, indisponiveis]);
  const nomeMateria = (id: string) => materias.find(m => m.id === id)?.nome || 'Matéria-prima não disponível';
  const nomeMaquina = (id: string) => maquinas.find(m => m.id === id)?.nome || 'Máquina não disponível';
  const un = ficha.unidade_produto;
  const checklist = ficha.checklist ?? [];
  const atual = PASSOS[passo];
  const reiniciar = () => { setParametros(cenarioInicial()); onEscolhas({}); setConferidos([]); setPasso(0); };
  const guardar = () => {
    if (!r) return;
    const partes = [...r.materiais.map(m => nomeMateria(m.produto_id)), ...r.etapas.map(e => nomeMaquina(e.maquina_id))];
    setGuardados(g => [...g, { id: crypto.randomUUID(), nome: `Cenário ${g.length + 1}`, tempo: duracao(r.minutos), dias: r.dias == null ? '—' : numero(Math.round(r.dias * 10) / 10), custo: r.custoUnitario == null ? '—' : moeda(r.custoUnitario), pessoas: r.equipe.pessoas, pode: r.podeProduzir, detalhe: `${numero(quantidade)} ${un} · ${partes.join(' · ')}` }]);
  };
  const Vazio = ({ texto, ir, rotulo }: { texto: string; ir: number; rotulo: string }) => <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground space-y-2"><p>{texto}</p>{onEditar && <Button type="button" variant="outline" size="sm" onClick={() => onEditar(ir)}>{rotulo}</Button>}</div>;
  const Dado = ({ titulo, valor, destaque }: { titulo: string; valor: string; destaque?: boolean }) => <div className={`rounded-lg border p-2.5 min-w-0 ${destaque ? 'border-primary/40 bg-primary/5' : 'bg-card'}`}><p className="text-[11px] text-muted-foreground">{titulo}</p><p className="text-sm font-semibold break-words">{valor}</p></div>;

  return <section aria-label="Simulação do lote" className="rounded-xl border bg-card p-3 sm:p-4 space-y-4 min-w-0">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0"><h4 className="font-semibold">Simulação do lote</h4><p className="text-xs text-muted-foreground">Passo a passo com os parâmetros da ficha. Não usa o estoque e não grava nada.</p></div>
      <Button type="button" variant="ghost" size="sm" onClick={reiniciar}><RotateCcw className="mr-1 h-3.5 w-3.5" />Nova simulação</Button>
    </div>
    <nav aria-label="Etapas da simulação" className="grid grid-cols-3 lg:grid-cols-6 gap-1.5">
      {PASSOS.map((p, i) => <Button key={p.nome} type="button" variant="ghost" aria-current={passo === i ? 'step' : undefined} aria-label={`Simulação ${i + 1}: ${p.nome}`} onClick={() => setPasso(i)}
        className={`h-auto min-w-0 flex-col gap-1 whitespace-normal px-1 py-2 text-center ${passo === i ? 'bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground' : i < passo ? 'bg-primary/10 text-primary' : 'bg-muted/40 text-muted-foreground'}`}>
        <p.icone className="h-4 w-4 shrink-0" /><span className="min-w-0 break-words text-[11px] leading-tight">{i + 1}. {p.nome}</span>
      </Button>)}
    </nav>
    <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 space-y-1">
      <p className="text-xs font-medium text-primary">Cenário de simulação · {atual.nome} ({passo + 1} de {PASSOS.length})</p>
      <h5 className="font-semibold">{atual.titulo}</h5>
      <p className="text-sm text-muted-foreground">{atual.texto}</p>
    </div>
    {erro && <p className="flex items-start gap-2 rounded-lg border border-destructive/50 p-3 text-sm text-destructive"><AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" /><span>Para simular, complete a ficha: {erro}.</span></p>}

    {passo === 0 && <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div className="space-y-1 min-w-0"><Label htmlFor="sim-quantidade">Quantidade a produzir ({un})</Label><Input id="sim-quantidade" className={campo} type="number" min="0.000001" step="any" value={quantidade || ''} onChange={e => onQuantidade(Number(e.target.value))} /><p className="text-xs text-muted-foreground">A ficha foi montada para {numero(ficha.quantidade_base)} {un}; os consumos são recalculados para esta quantidade.</p></div>
      <div className="space-y-1 min-w-0"><Label htmlFor="sim-horas">Horas de trabalho por dia</Label><Input id="sim-horas" className={campo} type="number" min="1" max="24" step="any" value={parametros.horasDia || ''} onChange={e => setParametros(p => ({ ...p, horasDia: Number(e.target.value) }))} /><p className="text-xs text-muted-foreground">Serve para transformar o tempo do lote em dias de trabalho.</p></div>
    </div>}

    {passo === 1 && <div className="space-y-2">
      {!ficha.materiais.length && <Vazio texto="A ficha ainda não tem matérias-primas." ir={1} rotulo="Ir para Materiais" />}
      {ficha.materiais.map((g, i) => { const m = r?.materiais.find(x => x.grupo_id === g.id); return <div key={g.id} className="rounded-lg border p-3 space-y-2 min-w-0">
        <div className="flex flex-wrap items-center gap-2"><Badge>{i + 1}</Badge><p className="min-w-0 flex-1 font-medium break-words">{g.nome}</p>{m?.substituto && <Badge variant="secondary">Usando substituto</Badge>}{g.opcional && <Badge variant="outline">Pode rodar sem</Badge>}</div>
        <div className="space-y-1 min-w-0 sm:max-w-md"><Label className="text-xs text-muted-foreground">Matéria-prima usada</Label>
          {g.opcoes.length > 1 ? <Select value={escolhas[g.id] || g.opcoes[0]?.id} onValueChange={v => onEscolhas({ ...escolhas, [g.id]: v })}><SelectTrigger aria-label={`Matéria-prima simulada para ${g.nome}`} className={campo}><SelectValue /></SelectTrigger><SelectContent>{g.opcoes.map((o, j) => <SelectItem key={o.id} value={o.id}>{nomeMateria(o.produto_id)}{j === 0 ? ' (principal)' : ` (substituto ${j})`}</SelectItem>)}</SelectContent></Select>
            : <p className="text-sm">{nomeMateria(g.opcoes[0]?.produto_id)} <span className="text-xs text-muted-foreground">· sem substituto cadastrado</span></p>}</div>
        {m && <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <Dado titulo="Consumo" valor={`${numero(m.quantidade)} ${m.unidade}`} />
          <Dado titulo={m.perda_max_percentual ? `Com perda máx. de ${numero(m.perda_max_percentual)}%` : 'Perda máxima'} valor={m.perda_max_percentual ? `${numero(m.quantidade_com_perda)} ${m.unidade}` : 'Não informada'} />
          <Dado titulo="Cargas no lote" valor={m.cargas != null ? `${m.cargas}${m.segue_grupo_id ? ' (segue outro material)' : ''}` : 'Sem rendimento'} />
          <Dado titulo="Custo no lote" valor={m.custo != null ? moeda(m.custo) : 'Sem preço de tabela'} />
        </div>}
      </div>; })}
    </div>}

    {passo === 2 && <div className="space-y-2">
      {!ficha.etapas.length && <Vazio texto="A ficha ainda não tem etapas de máquina." ir={2} rotulo="Ir para Máquinas" />}
      {ficha.etapas.map((e, i) => { const x = r?.etapas.find(y => y.etapa_id === e.id); return <div key={e.id} className={`rounded-lg border p-3 space-y-2 min-w-0 ${x?.erro || x?.parada ? 'border-destructive/60' : ''}`}>
        <div className="flex flex-wrap items-center gap-2"><Badge>{i + 1}</Badge><p className="min-w-0 flex-1 font-medium break-words">{e.nome}</p>{x?.alternativa && <Badge variant="secondary">Máquina alternativa</Badge>}{x?.gargalo && <Badge variant="destructive">Gargalo</Badge>}{x?.parada && <Badge variant="destructive">Parada</Badge>}</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1 min-w-0"><Label className="text-xs text-muted-foreground">Máquina usada</Label>
            {e.opcoes.length > 1 ? <Select value={escolhas[e.id] || e.opcoes[0]?.id} onValueChange={v => onEscolhas({ ...escolhas, [e.id]: v })}><SelectTrigger aria-label={`Máquina simulada para ${e.nome}`} className={campo}><SelectValue /></SelectTrigger><SelectContent>{e.opcoes.map((o, j) => <SelectItem key={o.id} value={o.id}>{nomeMaquina(o.maquina_id)}{j === 0 ? ' (principal)' : ` (alternativa ${j})`}</SelectItem>)}</SelectContent></Select>
              : <p className="text-sm">{nomeMaquina(e.opcoes[0]?.maquina_id)} <span className="text-xs text-muted-foreground">· sem alternativa cadastrada</span></p>}</div>
          <div className="space-y-1 min-w-0"><Label htmlFor={`sim-reposicoes-${e.id}`} className="text-xs text-muted-foreground">Reposições de matéria-prima no lote</Label>
            <Input id={`sim-reposicoes-${e.id}`} className={campo} type="number" min="0" step="1" value={parametros.reposicoes[e.id] ?? x?.reposicoesSugeridas ?? 0} onChange={ev => setParametros(p => ({ ...p, reposicoes: { ...p.reposicoes, [e.id]: Math.max(0, Math.round(Number(ev.target.value) || 0)) } }))} />
            <p className="text-xs text-muted-foreground">{x?.setupReposicao ? `Cada reposição para a máquina por ${numero(x.setupReposicao)} min.` : 'Esta máquina não tem tempo de reposição informado.'}{x && x.reposicoesSugeridas > 0 && ` Sugerido pelas cargas: ${x.reposicoesSugeridas}.`}</p></div>
        </div>
        <label className="flex items-start gap-3 text-sm min-w-0 cursor-pointer"><Checkbox className="mt-0.5 shrink-0" aria-label={`Troca de produto na etapa ${e.nome}`} checked={!parametros.semTrocaProduto.includes(e.id)} onCheckedChange={v => setParametros(p => ({ ...p, semTrocaProduto: v === true ? p.semTrocaProduto.filter(id => id !== e.id) : [...p.semTrocaProduto, e.id] }))} />
          <span className="min-w-0"><strong>Troca de produto:</strong> a máquina estava fazendo outro produto e precisa do setup inicial{x ? ` de ${numero(x.setupCadastrado)} min` : ''}. <span className="text-muted-foreground">Desmarque se ela já estiver preparada para este produto.</span></span></label>
        {x && <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <Dado titulo="Capacidade" valor={`${numero(x.capacidade)} ${un}/min`} />
          <Dado titulo="Setup inicial" valor={x.trocaProduto ? duracao(x.setup) : 'Sem troca'} />
          <Dado titulo="Paradas p/ reposição" valor={x.minutosReposicao ? `${x.reposicoes} × ${numero(x.setupReposicao)} min` : 'Nenhuma'} />
          <Dado destaque titulo="Tempo na etapa" valor={duracao(x.minutos)} />
        </div>}
        {x?.material_id && <p className="text-xs text-muted-foreground">Com {nomeMateria(x.material_id)}: {x.simultaneos} por vez.{x.maxSetupsDia ? ` Ideal de até ${x.maxSetupsDia} setup(s) por dia.` : ''}</p>}
        {x?.erro && <p className="text-sm text-destructive">{x.erro}. Volte ao passo 2 e troque a matéria-prima, ou escolha outra máquina.</p>}
      </div>; })}
    </div>}

    {passo === 3 && <div className="space-y-3">
      {!ficha.etapas.length && !(ficha.funcionarios_extras ?? []).length && <Vazio texto="A ficha ainda não tem máquinas nem serviços de apoio." ir={2} rotulo="Ir para Máquinas" />}
      {r && <div className="space-y-2">
        {r.etapas.map((e, i) => <div key={e.etapa_id} className="flex flex-wrap items-center gap-2 rounded-lg border p-3 min-w-0">
          <Cog className="h-4 w-4 shrink-0 text-muted-foreground" /><p className="min-w-0 flex-1 basis-40 text-sm break-words"><strong>{i + 1}. {e.nome}</strong> · {nomeMaquina(e.maquina_id)}</p>
          <Badge variant="outline">{e.operadoresNecessarios ? `${e.operadoresNecessarios} para operar` : 'Qtde. para operar não informada'}</Badge>
          <Badge variant={e.operadoresTreinados >= Math.max(1, e.operadoresNecessarios) ? 'secondary' : 'destructive'}>{e.operadoresTreinados} com conhecimento</Badge>
          <div className="w-full min-w-0 space-y-2 border-t pt-3">
            <p className="text-xs font-medium">Usuários habilitados para operar esta máquina</p>
            {carregandoOperadores ? <p className="text-xs text-muted-foreground">Carregando operadores habilitados...</p> : erroOperadores ? <p className="text-xs text-destructive">Não foi possível consultar os operadores habilitados. Reabra a ficha para tentar novamente.</p> : (usuariosPorMaquina[e.maquina_id] || []).length ? <ul className="grid gap-2 sm:grid-cols-2">{usuariosPorMaquina[e.maquina_id].map(u => <li key={u.id} className="flex min-w-0 flex-wrap items-center gap-2 rounded-lg bg-muted/40 p-2"><Users className="h-3.5 w-3.5 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1 basis-32 break-words text-sm">{u.nome}</span><Badge variant="outline">{grausConhecimento.find(g => g.valor === u.grau)?.nome || 'Conhecimento cadastrado'}</Badge></li>)}</ul> : <p className="text-xs text-muted-foreground">Nenhum usuário ativo com perfil de operador vinculado a esta máquina. Cadastre o vínculo em Máquinas → Usuários.</p>}
            <p className="text-[11px] text-muted-foreground">Conhecimento cadastrado não confirma presença no turno. A lista acompanha a máquina escolhida na simulação.</p>
          </div>
        </div>)}
        {(ficha.funcionarios_extras ?? []).map(a => <div key={a.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed p-3 min-w-0"><Users className="h-4 w-4 shrink-0 text-muted-foreground" /><p className="min-w-0 flex-1 basis-40 text-sm break-words">Apoio: {a.servico || 'serviço não informado'}</p><Badge variant="outline">{a.quantidade} pessoa(s)</Badge></div>)}
      </div>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1 min-w-0"><Label htmlFor="sim-pessoas">Pessoas disponíveis no turno (opcional)</Label><Input id="sim-pessoas" className={campo} type="number" min="0" step="1" placeholder="Deixe vazio para não conferir" value={parametros.pessoasDisponiveis ?? ''} onChange={e => setParametros(p => ({ ...p, pessoasDisponiveis: e.target.value === '' ? null : Math.max(0, Math.round(Number(e.target.value) || 0)) }))} /><p className="text-xs text-muted-foreground">Use para testar o lote com a equipe reduzida, por exemplo em dia de falta.</p></div>
        {r && <div className="grid grid-cols-3 gap-2 self-start"><Dado titulo="Nas máquinas" valor={String(r.equipe.operadores)} /><Dado titulo="Apoio" valor={String(r.equipe.extras)} /><Dado destaque titulo="Total" valor={String(r.equipe.pessoas)} /></div>}
      </div>
      {r && r.equipe.faltam > 0 && <p className="flex items-start gap-2 text-sm text-destructive"><AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />Faltam {r.equipe.faltam} pessoa(s) para este cenário.</p>}
    </div>}

    {passo === 4 && <div className="space-y-2">
      {!checklist.length && <Vazio texto="A ficha não tem itens de check list. Eles são opcionais." ir={4} rotulo="Ir para Rotina" />}
      {checklist.map((c, i) => <label key={c.id} className="flex items-start gap-2 rounded-lg border p-3 text-sm min-w-0 cursor-pointer"><Checkbox className="mt-0.5 shrink-0" aria-label={`Conferir item ${i + 1} do check list`} checked={conferidos.includes(c.id)} onCheckedChange={v => setConferidos(l => v === true ? [...l, c.id] : l.filter(id => id !== c.id))} /><span className="min-w-0 break-words">{c.texto || 'Item sem texto'}</span></label>)}
      {!!checklist.length && <p className="text-xs text-muted-foreground">{conferidos.filter(id => checklist.some(c => c.id === id)).length} de {checklist.length} verificações ensaiadas.</p>}
    </div>}

    {passo === 5 && <div className="space-y-3">
      {r && <>
        <div className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${r.podeProduzir ? 'border-primary/40 bg-primary/5' : 'border-destructive/60 text-destructive'}`}>{r.podeProduzir ? <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-primary" /> : <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />}<span>{r.podeProduzir ? `Com estes parâmetros, ${numero(quantidade)} ${un} podem ser produzidos.` : 'Com estes parâmetros o lote não pode ser produzido. Veja o que impede abaixo.'}</span></div>
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2">
          <Dado destaque titulo="Tempo do lote" valor={duracao(r.minutos)} />
          <Dado titulo={`Dias de trabalho (${numero(r.horasDia)} h/dia)`} valor={r.dias == null ? '—' : numero(Math.round(r.dias * 10) / 10)} />
          <Dado titulo="Ritmo da linha (gargalo)" valor={r.capacidadeLinha ? `${numero(r.capacidadeLinha)} ${un}/min` : '—'} />
          <Dado titulo={`Custo de matéria-prima / ${un}`} valor={r.custoUnitario != null ? moeda(r.custoUnitario) : 'Sem preço de tabela'} />
          <Dado titulo="Custo de matéria-prima do lote" valor={r.custoTotal != null ? moeda(r.custoTotal) : 'Sem preço de tabela'} />
          <Dado titulo="Pessoas necessárias" valor={`${r.equipe.pessoas}${r.equipe.disponiveis != null ? ` (disponíveis: ${r.equipe.disponiveis})` : ''}`} />
        </div>
        {r.alertas.map(a => <p key={a.texto} className={`flex items-start gap-2 text-sm ${a.tipo === 'impede' ? 'text-destructive' : 'text-foreground'}`}><AlertTriangle className={`h-4 w-4 shrink-0 mt-0.5 ${a.tipo === 'impede' ? '' : 'text-muted-foreground'}`} /><span><strong>{a.tipo === 'impede' ? 'Impede: ' : 'Atenção: '}</strong>{a.texto}</span></p>)}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm">
          <div className="rounded-lg border p-3 space-y-1 min-w-0"><p className="font-medium">Matérias-primas</p>{!r.materiais.length && <p className="text-xs text-muted-foreground">Nenhuma na ficha.</p>}{r.materiais.map(m => <p key={m.grupo_id} className="text-xs break-words">{nomeMateria(m.produto_id)}{m.substituto ? ' (substituto)' : ''}: <strong>{numero(m.quantidade_com_perda)} {m.unidade}</strong>{m.cargas != null && ` · ${m.cargas} carga(s)`}</p>)}</div>
          <div className="rounded-lg border p-3 space-y-1 min-w-0"><p className="font-medium">Máquinas</p>{!r.etapas.length && <p className="text-xs text-muted-foreground">Nenhuma na ficha.</p>}{r.etapas.map((e, i) => <p key={e.etapa_id} className="text-xs break-words">{i + 1}. {nomeMaquina(e.maquina_id)}{e.alternativa ? ' (alternativa)' : ''}: <strong>{duracao(e.minutos)}</strong>{e.minutos != null && ` (setup ${duracao(e.setup)} + reposição ${duracao(e.minutosReposicao)} + produção ${duracao(e.minutosProducao)})`}</p>)}</div>
          <div className="rounded-lg border p-3 space-y-1 min-w-0"><p className="font-medium">Equipe</p><p className="text-xs">{r.equipe.operadores} nas máquinas + {r.equipe.extras} de apoio = <strong>{r.equipe.pessoas} pessoa(s)</strong></p></div>
          <div className="rounded-lg border p-3 space-y-1 min-w-0"><p className="font-medium">Check list</p><p className="text-xs">{checklist.length ? `${checklist.length} verificação(ões) durante a produção.` : 'Sem verificações cadastradas.'}</p></div>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={guardar}><Save className="mr-1 h-3.5 w-3.5" />Guardar cenário para comparar</Button>
      </>}
      {!!guardados.length && <div className="space-y-2">
        <p className="text-sm font-medium">Cenários guardados</p>
        <p className="text-xs text-muted-foreground">Volte aos passos, troque a matéria-prima, a máquina ou a equipe e guarde de novo para comparar. Eles somem ao sair desta tela.</p>
        {guardados.map(g => <div key={g.id} className="rounded-lg border p-3 space-y-2 min-w-0">
          <div className="flex items-center gap-2"><p className="min-w-0 flex-1 text-sm font-medium">{g.nome}</p><Badge variant={g.pode ? 'secondary' : 'destructive'}>{g.pode ? 'Pode produzir' : 'Com impedimento'}</Badge><Button type="button" variant="ghost" size="icon" className="h-7 w-7" aria-label={`Descartar ${g.nome}`} onClick={() => setGuardados(l => l.filter(x => x.id !== g.id))}><Trash2 className="h-3.5 w-3.5" /></Button></div>
          <p className="text-xs text-muted-foreground break-words">{g.detalhe}</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2"><Dado titulo="Tempo" valor={g.tempo} /><Dado titulo="Dias" valor={g.dias} /><Dado titulo={`Custo / ${un}`} valor={g.custo} /><Dado titulo="Pessoas" valor={String(g.pessoas)} /></div>
        </div>)}
      </div>}
    </div>}

    <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
      <Button type="button" variant="outline" size="sm" disabled={passo === 0} onClick={() => setPasso(passo - 1)}><ArrowLeft className="mr-1 h-3.5 w-3.5" />Voltar na simulação</Button>
      {passo < PASSOS.length - 1 ? <Button type="button" size="sm" onClick={() => setPasso(passo + 1)}>Continuar: {PASSOS[passo + 1].nome}<ArrowRight className="ml-1 h-3.5 w-3.5" /></Button>
        : <Button type="button" size="sm" variant="secondary" onClick={() => setPasso(1)}>Simular outra troca<ArrowRight className="ml-1 h-3.5 w-3.5" /></Button>}
    </div>
  </section>;
}
