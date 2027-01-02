import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ClipboardPen, Cylinder, Sparkles, Target, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { dataBr, qtd } from "@/lib/estoque/contexto";
import type { ItemAgenda } from "@/lib/producao/agendaProducao";
import { consumoTeorico, metaDoApontamento, MOTIVOS_PERDA, pendenciaApontamento, pendentesParaIniciar } from "@/lib/producao/chaoDeFabrica";
import { fichasDe, type DadosProducao, type OrdemProducao } from "@/lib/producao/dadosProducao";
import { pendenciaExecucao } from "@/lib/producao/execucaoApontamento";
import { cn } from "@/lib/utils";
import { BobinasProducao, type Bobina } from "./BobinasProducao";
import { Chip, mensagemErro, nomesDe, numero, sb, SeloMotivo } from "./comum";
import { ConcluirOrdemDialog } from "./ConcluirOrdemDialog";
import { EstadoVazio } from "./visual";

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;
const virgula = (n: number) => String(n).replace(".", ",");

/** One short form, opened inside the order's own row: made, lost, hours, machine, people and reel use. */
function FormApontamento({ ordem, dados, dia, bobinas, equipeDoPlano, aoCancelar, aoSalvar }: {
  ordem: OrdemProducao; dados: DadosProducao; dia: string; bobinas: Bobina[];
  equipeDoPlano: (maquinaId: string) => string[]; aoCancelar: () => void; aoSalvar: (concluir: boolean) => Promise<void> | void;
}) {
  const nomes = useMemo(() => nomesDe(dados), [dados]), ficha = useMemo(() => fichasDe(dados)[ordem.produto_id], [dados, ordem.produto_id]);
  const maquinas = dados.maquinas.filter(m => !ficha || ficha.etapas.some(e => e.opcoes.some(o => o.maquina_id === m.id)));
  const maquinaInicial = ordem.maquina_id ?? ficha?.etapas[0]?.opcoes.find(x => dados.maquinas.some(m => m.id === x.maquina_id))?.maquina_id ?? "";
  const [f, setF] = useState(() => ({ maquina: maquinaInicial, boa: "", perda: "", motivo: "", horas: "", pessoas: equipeDoPlano(maquinaInicial), obs: "", limpeza: "", materiais: {} as Record<string, { produto?: string; consumo?: string; perda?: string }>, bobinas: {} as Record<string, { consumo?: string; perda?: string }> }));
  const [salvando, setSalvando] = useState(false), [todos, setTodos] = useState(false);
  const unidades = useMemo(() => Object.fromEntries(dados.materias.map(m => [m.id, m.unidade])), [dados]);
  const minutos = Math.round((numero(f.horas || "0")) * 60);
  const boa = numero(f.boa || "0") || 0, perda = numero(f.perda || "0") || 0;
  const pendentes = ordem.status === "aberta" ? pendentesParaIniciar(dados.requisicoes.filter(q => q.ordem_id === ordem.id)) : [];
  const meta = metaDoApontamento(ficha, f.maquina, minutos);
  const naMaquina = bobinas.filter(b => !b.retirada_em && b.maquina_id === f.maquina && ficha?.materiais.some(g => (f.materiais[g.id]?.produto ?? g.opcoes[0].produto_id) === b.produto_id));
  const consumoPadrao = (b: Bobina) => (naMaquina.find(x => x.produto_id === b.produto_id)?.id === b.id ? consumoTeorico(ficha, b.produto_id, boa + perda, unidades) ?? 0 : 0);
  // The planned team and whoever is qualified on the machine come first; everybody else stays one tap away.
  const habilitados = new Set(dados.habilitados.filter(h => h.maquina_id === f.maquina).map(h => h.usuario_id)), planejados = new Set(equipeDoPlano(f.maquina));
  const pessoas = [...new Map([...dados.operadores, ...(dados.ajudantes ?? [])].map(p => [p.id, p])).values()].sort((a, b) => a.nome.localeCompare(b.nome));
  const principais = pessoas.filter(p => planejados.has(p.id) || habilitados.has(p.id) || f.pessoas.includes(p.id));
  const listadas = todos || !principais.length ? pessoas : principais;
  const id = (campo: string) => `ap-${campo}-${ordem.id}`;
  const materiais = (ficha?.materiais ?? []).map(g => {
    const produtoId = f.materiais[g.id]?.produto ?? g.opcoes[0].produto_id;
    const previsto = consumoTeorico(ficha, produtoId, boa + perda, unidades) ?? 0;
    const emBobina = naMaquina.filter(b => b.produto_id === produtoId);
    return { grupo: g, produtoId, previsto, emBobina, unidade: unidades[produtoId] || "un",
      consumido: emBobina.length ? emBobina.reduce((n, b) => n + numero(f.bobinas[b.id]?.consumo ?? virgula(consumoPadrao(b))), 0) : numero(f.materiais[g.id]?.consumo ?? virgula(Number(previsto.toFixed(3)))),
      perda: emBobina.length ? emBobina.reduce((n, b) => n + numero(f.bobinas[b.id]?.perda || "0"), 0) : numero(f.materiais[g.id]?.perda || "0") };
  });
  const consumos = materiais.map(m => ({ produto_id: m.produtoId, previsto: m.previsto, consumido: m.consumido, perda: m.perda, unidade: m.unidade }));


  const salvar = async (concluir: boolean) => {
    const erro = pendenciaApontamento({ temOrdem: true, maquinaId: f.maquina, boa, perda, motivoPerda: f.motivo, materiasPendentes: pendentes.length });
    if (erro) return toast.error(erro);
    const erroExecucao = pendenciaExecucao(minutos, f.pessoas, f.limpeza, consumos);
    if (erroExecucao) return toast.error(erroExecucao);
    setSalvando(true);
    const usos = naMaquina.map(b => ({ bobina_id: b.id, consumo: numero(f.bobinas[b.id]?.consumo ?? virgula(consumoPadrao(b))), perda: numero(f.bobinas[b.id]?.perda || "0") })).filter(u => u.consumo + u.perda > 0);
    const { error } = await sb.rpc("producao_registrar_apontamento", {
      p_ordem: ordem.id, p_maquina: f.maquina, p_data: dia, p_boa: boa, p_perda: perda, p_motivo: perda > 0 ? f.motivo : null,
      p_minutos: minutos, p_meta: meta, p_pessoas: f.pessoas, p_obs: f.obs.trim() || null, p_execucao: { consumos, limpeza: f.limpeza }, p_usos: usos,
    });
    if (error) { setSalvando(false); return toast.error(mensagemErro(error, "Não foi possível salvar o apontamento")); }
    toast.success("Apontamento salvo: produção, consumo, equipe e limpeza registrados");
    await aoSalvar(concluir);
    setSalvando(false);
  };

  return <div className="space-y-3" data-testid="form-apontamento">
    {!!pendentes.length && <p className="rounded-md border border-destructive/50 bg-destructive/5 p-2 text-sm" data-testid="bloqueio-materia">Esta ordem ainda não pode começar: falta conferir {pendentes.length} matéria(s)-prima(s) no local ({pendentes.map(p => nomes.produto(p.produto_id)).join(", ")}). <Link className="underline" to="/producao/encarregado?aba=rotina&ver=materias">Conferir agora</Link></p>}
    <div className="rounded-lg border bg-background p-3 space-y-3">
    <p className="text-sm font-semibold"><span className="mr-2 rounded bg-primary/10 px-1.5 py-0.5 text-primary">1</span>Quanto foi produzido?</p>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div className="min-w-0 space-y-1"><Label htmlFor={id("boa")}>Volume produzido (bom)</Label><Input id={id("boa")} autoFocus inputMode="decimal" className="h-10 text-base" placeholder="0" value={f.boa} onChange={e => setF({ ...f, boa: e.target.value })} /></div>
      <div className="min-w-0 space-y-1"><Label htmlFor={id("perda")}>Perda</Label><Input id={id("perda")} inputMode="decimal" className="h-10 text-base" placeholder="0" value={f.perda} onChange={e => setF({ ...f, perda: e.target.value })} /></div>
      <div className="min-w-0 space-y-1"><Label htmlFor={id("horas")}>Horas trabalhadas</Label><Input id={id("horas")} inputMode="decimal" className="h-10 text-base" placeholder="Ex.: 2,5" value={f.horas} onChange={e => setF({ ...f, horas: e.target.value })} /></div>
      <div className="min-w-0 space-y-1"><Label htmlFor={id("maquina")}>Máquina</Label>
        <Select value={f.maquina} onValueChange={v => setF({ ...f, maquina: v, bobinas: {}, pessoas: equipeDoPlano(v) })}><SelectTrigger id={id("maquina")} className="h-10"><SelectValue placeholder="Selecione" /></SelectTrigger>
          <SelectContent>{maquinas.map(m => <SelectItem key={m.id} value={m.id}>{m.nome}</SelectItem>)}</SelectContent></Select></div>
    </div>
    {perda > 0 && <div className="min-w-0 space-y-1 sm:max-w-sm"><Label htmlFor={id("motivo")}>Motivo da perda</Label>
      <Select value={f.motivo} onValueChange={v => setF({ ...f, motivo: v })}><SelectTrigger id={id("motivo")} className="h-10"><SelectValue placeholder="Selecione" /></SelectTrigger>
        <SelectContent>{MOTIVOS_PERDA.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent></Select></div>}
    {meta != null && <div className="space-y-1 rounded-lg bg-muted/50 p-2" data-testid="meta-apontamento"><p className="text-xs">Meta para {(minutos / 60).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} h: <strong>{qtd(meta)}</strong>{boa > 0 && meta > 0 && ` · atingido ${Math.round((boa / meta) * 100)}%`}</p><Progress value={Math.min(100, meta > 0 ? (boa / meta) * 100 : 0)} className="h-1.5" /></div>}

    </div>
    <div className="rounded-lg border bg-background p-3 space-y-3" data-testid="consumo-materiais">
      <p className="text-sm font-semibold"><span className="mr-2 rounded bg-primary/10 px-1.5 py-0.5 text-primary">2</span>O que foi consumido?</p>
      <p className="text-xs text-muted-foreground">O previsto acompanha o volume produzido e a perda. Confira o usado; a baixa de estoque continua na conclusão ou pesagem da bobina.</p>
      {!materiais.length && <p className="text-xs text-muted-foreground">Nenhum insumo definido na ficha deste produto.</p>}
      {materiais.map(m => <div key={m.grupo.id} className="grid grid-cols-2 items-end gap-2 rounded-lg bg-muted/30 p-2.5 sm:grid-cols-[minmax(0,1fr)_5rem_7rem_7rem]">
        <div className="col-span-2 min-w-0 space-y-1 sm:col-span-1"><p className="text-[11px] text-muted-foreground">{m.grupo.nome}</p>{m.grupo.opcoes.length > 1 ? <Select value={m.produtoId} onValueChange={produto => setF({ ...f, materiais: { ...f.materiais, [m.grupo.id]: { produto } } })}><SelectTrigger aria-label={`Insumo de ${m.grupo.nome}`}><SelectValue /></SelectTrigger><SelectContent>{m.grupo.opcoes.map(o => <SelectItem key={o.id} value={o.produto_id}>{nomes.produto(o.produto_id)}</SelectItem>)}</SelectContent></Select> : <p className="text-sm font-medium break-words">{nomes.produto(m.produtoId)}</p>}</div>
        <div className="col-span-2 flex items-baseline gap-1.5 sm:col-span-1 sm:block"><p className="text-[11px] text-muted-foreground">Previsto ({m.unidade})</p><p className="font-semibold text-sm tabular-nums sm:h-9 sm:flex sm:items-center">{qtd(m.previsto)}</p></div>
        {m.emBobina.length ? <p className="sm:col-span-2 text-xs text-muted-foreground">Usado e apara: confira nas bobinas abaixo.</p> : <>
          <label className="text-xs space-y-1">Usado ({m.unidade})<Input aria-label={`Consumo de ${nomes.produto(m.produtoId)}`} className="h-9" inputMode="decimal" value={f.materiais[m.grupo.id]?.consumo ?? virgula(Number(m.previsto.toFixed(3)))} onChange={e => setF({ ...f, materiais: { ...f.materiais, [m.grupo.id]: { ...f.materiais[m.grupo.id], consumo: e.target.value } } })} /></label>
          <label className="text-xs space-y-1">Perda ({m.unidade})<Input aria-label={`Perda de ${nomes.produto(m.produtoId)}`} className="h-9" inputMode="decimal" placeholder="0" value={f.materiais[m.grupo.id]?.perda ?? ""} onChange={e => setF({ ...f, materiais: { ...f.materiais, [m.grupo.id]: { ...f.materiais[m.grupo.id], perda: e.target.value } } })} /></label>
        </>}
      </div>)}
    </div>
    <div className="rounded-lg border bg-background p-3 space-y-3">
    {!!pessoas.length && <div className="space-y-1.5" role="group" aria-label="Quem trabalhou">
      <p className="text-sm font-semibold"><span className="mr-2 rounded bg-primary/10 px-1.5 py-0.5 text-primary">3</span>Confirme quem trabalhou</p><p className="text-xs text-muted-foreground">Confira quem participou. Você pode alterar a equipe sugerida.</p>
      <div className="flex flex-wrap gap-1.5">
        {listadas.map(p => <label key={p.id} className={cn("flex cursor-pointer items-center gap-1.5 rounded-full border bg-background px-2.5 py-1.5 text-xs", f.pessoas.includes(p.id) && "border-primary bg-primary/5")}><Checkbox checked={f.pessoas.includes(p.id)} onCheckedChange={v => setF({ ...f, pessoas: v === true ? [...f.pessoas, p.id] : f.pessoas.filter(x => x !== p.id) })} />{p.nome}</label>)}
        {!todos && !!principais.length && pessoas.length > principais.length && <Button type="button" size="sm" variant="ghost" className="h-8 rounded-full text-xs" onClick={() => setTodos(true)}>Mostrar todos ({pessoas.length})</Button>}
      </div>
    </div>}

    <div className="space-y-1"><Label htmlFor={id("limpeza")}>A limpeza foi feita?</Label><Select value={f.limpeza} onValueChange={limpeza => setF({ ...f, limpeza })}><SelectTrigger id={id("limpeza")} className="h-10 sm:max-w-xs"><SelectValue placeholder="Confirme a situação" /></SelectTrigger><SelectContent><SelectItem value="feita">Sim, limpeza feita</SelectItem><SelectItem value="nao_feita">Não, ainda não foi feita</SelectItem><SelectItem value="nao_aplica">Não se aplica a este lançamento</SelectItem></SelectContent></Select></div>
    </div>
    {!!naMaquina.length && <div className="space-y-2 rounded-lg border bg-background p-2.5" data-testid="apontar-bobinas"><p className="text-sm font-medium">Bobinas na máquina</p>
      {naMaquina.map(b => <div key={b.id} className="flex flex-wrap items-end gap-2">
        <p className="min-w-0 flex-1 basis-40 break-words text-sm">{nomes.produto(b.produto_id)}{b.identificacao && ` · ${b.identificacao}`}</p>
        <label className="space-y-1 text-xs text-muted-foreground">Usado ({b.unidade})<Input className="h-9 w-24" inputMode="decimal" value={f.bobinas[b.id]?.consumo ?? virgula(Number(consumoPadrao(b).toFixed(3)))} onChange={e => setF({ ...f, bobinas: { ...f.bobinas, [b.id]: { ...f.bobinas[b.id], consumo: e.target.value } } })} /></label>
        <label className="space-y-1 text-xs text-muted-foreground">Apara ({b.unidade})<Input className="h-9 w-24" inputMode="decimal" value={f.bobinas[b.id]?.perda ?? ""} onChange={e => setF({ ...f, bobinas: { ...f.bobinas, [b.id]: { ...f.bobinas[b.id], perda: e.target.value } } })} /></label>
      </div>)}
    </div>}

    <div className="min-w-0 space-y-1"><Label htmlFor={id("obs")}>Observações (opcional)</Label><Input id={id("obs")} value={f.obs} onChange={e => setF({ ...f, obs: e.target.value })} placeholder="Algo que o próximo turno precise saber" /></div>
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Button type="button" size="sm" variant="ghost" onClick={aoCancelar} disabled={salvando}>Cancelar</Button>
      <Button type="button" size="sm" variant="outline" onClick={() => salvar(true)} disabled={salvando || !!pendentes.length || !(Number(ordem.quantidade_produzida) + boa > 0)}><CheckCircle2 className="mr-1 h-3.5 w-3.5" />Salvar e concluir ordem</Button>
      <Button type="button" size="sm" onClick={() => salvar(false)} disabled={salvando || !!pendentes.length}>{salvando ? "Salvando..." : "Salvar apontamento"}</Button>
    </div>
  </div>;
}

/**
 * Production notes inside the Rotina do Dia: every open order is one row, and its note, conclusion, reels and
 * cleaning are all done in place, so the supervisor never leaves the screen to register what was produced.
 */
export function ApontamentoOrdens({ dados, hoje, estabelecimentoId, recarregar, recarregarAposProducao, itensDoPlano, maquinasDoSetor }: {
  dados: DadosProducao; hoje: string; estabelecimentoId: string; recarregar: () => unknown; recarregarAposProducao: () => Promise<unknown>;
  /** The day's planned pieces, used to suggest the team and to put the day's orders first. */
  itensDoPlano?: (dia: string) => ItemAgenda[]; maquinasDoSetor?: Set<string>;
}) {
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const somenteDia = params.get("notas") === "dia";
  const todasAbertas = params.get("ops") === "todas";
  const dia = DATA_ISO.test(params.get("data") ?? "") && params.get("data")! <= hoje ? params.get("data")! : hoje, aberta = params.get("op");
  const mudar = (chave: string, valor: string | null) => setParams(p => { const n = new URLSearchParams(p); if (valor) n.set(chave, valor); else n.delete(chave); return n; }, { replace: true });
  const [excluir, setExcluir] = useState<any | null>(null), [concluirId, setConcluirId] = useState<string | null>(null), [bobinasAbertas, setBobinasAbertas] = useState(params.get("bobinas") === "1");
  const nomes = useMemo(() => nomesDe(dados), [dados]), fichas = useMemo(() => fichasDe(dados), [dados]);

  const { data: paginas, isError: erroNotas, isPending: carregandoNotas, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ["producao", "apontamentos-lista", estabelecimentoId, somenteDia ? dia : "todos", [...(maquinasDoSetor ?? [])].sort().join(",")], enabled: !!estabelecimentoId, initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      let consulta = sb.from("producao_apontamentos").select("*, ordem:producao_ordens(numero, status, produto:produtos(nome))").eq("estabelecimento_id", estabelecimentoId);
      if (somenteDia) consulta = consulta.eq("data", dia);
      if (maquinasDoSetor) consulta = consulta.in("maquina_id", [...maquinasDoSetor]);
      const { data, error } = await consulta.order("created_at", { ascending: false }).order("id").range(pageParam, pageParam + 29);
      if (error) throw error; return data as any[];
    }, getNextPageParam: (ultima, todas) => ultima.length ? todas.reduce((n, p) => n + p.length, 0) : undefined,
  });
  const apontamentos = paginas?.pages.flat() ?? [];
  const atualizarNotas = async () => { await queryClient.invalidateQueries({ queryKey: ["producao"] }); await recarregarAposProducao(); };
  const { data: bobinas = [], isPending: carregandoBobinas, isError: erroBobinas } = useQuery({ queryKey: ["producao", "bobinas", estabelecimentoId], enabled: !!estabelecimentoId, queryFn: async () => {
    const { data, error } = await sb.from("producao_bobinas").select("*, producao_bobina_usos(consumo, perda, data)").eq("estabelecimento_id", estabelecimentoId).or(`retirada_em.is.null,retirada_em.gte.${hoje.slice(0, 8)}01`).order("colocada_em").limit(500);
    if (error) throw error; return data as Bobina[];
  } });
  const { data: limpezas = [] } = useQuery({ queryKey: ["producao", "limpezas", estabelecimentoId, hoje], enabled: !!estabelecimentoId, queryFn: async () => {
    const { data, error } = await sb.from("producao_limpezas").select("maquina_id, concluida_em").eq("estabelecimento_id", estabelecimentoId).eq("data", hoje).order("concluida_em", { ascending: false });
    if (error) throw error; return data as { maquina_id: string; concluida_em: string }[];
  } });

  const plano = useMemo(() => itensDoPlano?.(dia) ?? [], [itensDoPlano, dia]);
  const noPlano = useMemo(() => new Set(plano.map(i => i.ordemId)), [plano]);
  const equipeDoPlano = (ordemId: string) => (maquinaId: string) => [...new Set(plano.filter(i => i.ordemId === ordemId && i.maquinaId === maquinaId).flatMap(i => [...i.equipe, ...(i.apoios ?? []).map(a => a.id)]))];
  const ordens = useMemo(() => dados.ordens
    .filter(o => o.status === "aberta" || o.status === "em_producao")
    .filter(o => !maquinasDoSetor || (fichas[o.produto_id]?.etapas.some(e => e.opcoes.some(x => maquinasDoSetor.has(x.maquina_id))) ?? (!!o.maquina_id && maquinasDoSetor.has(o.maquina_id))))
    .filter(o => todasAbertas || noPlano.has(o.id) || o.status === "em_producao")
    .sort((a, b) => Number(b.status === "em_producao") - Number(a.status === "em_producao") || Number(noPlano.has(b.id)) - Number(noPlano.has(a.id)) || a.numero - b.numero), [dados.ordens, fichas, maquinasDoSetor, noPlano, todasAbertas]);

  const bobinasEmUso = bobinas.filter(b => !b.retirada_em).length, maquinasComLimpeza = dados.maquinas.filter(m => m.limpeza_minutos > 0 && (!maquinasDoSetor || maquinasDoSetor.has(m.id)));

  useEffect(() => { if (aberta) document.getElementById(`apontar-${aberta}`)?.scrollIntoView?.({ block: "nearest" }); }, [aberta]);

  const limpar = async (maquinaId: string, min: number) => {
    const { error } = await sb.from("producao_limpezas").insert({ maquina_id: maquinaId, minutos_previstos: min });
    if (error) return toast.error("Não foi possível registrar a limpeza"); toast.success("Limpeza do setor registrada"); recarregar();
  };


  return <section className="min-w-0 space-y-3" data-testid="apontamento-ordens">
    <div className="flex flex-wrap items-center gap-2">
      <div className="min-w-0 flex-1 basis-56"><h2 className="flex items-center gap-1.5 text-sm font-semibold sm:text-base"><ClipboardPen className="h-4 w-4 shrink-0 text-primary" />Apontamento da produção</h2><p className="text-xs text-muted-foreground">{todasAbertas ? "Todas as OPs abertas e em produção." : "OPs do plano do dia e as que já estão em produção."} Abra uma OP para lançar.</p></div>
      <Button size="sm" variant="outline" className="h-9" aria-pressed={todasAbertas} onClick={() => mudar("ops", todasAbertas ? null : "todas")}>{todasAbertas ? "Mostrar só as do dia" : "Mostrar todas as abertas"}</Button>
      <Input type="date" className="h-9 w-40" aria-label="Dia do apontamento" max={hoje} value={dia} onChange={e => e.target.value && mudar("data", e.target.value === hoje ? null : e.target.value)} />
      <Button size="sm" variant="outline" className="h-9 gap-1.5" asChild><Link to={`/producao/metas?data=${dia}`}><Target className="h-3.5 w-3.5" />Metas do dia</Link></Button>
    </div>
    {erroNotas && <p className="rounded-md border border-destructive/40 bg-destructive/5 p-2 text-sm">Não foi possível carregar os apontamentos. Tente novamente.</p>}

    {!ordens.length ? <EstadoVazio icone={ClipboardPen} titulo={todasAbertas ? (maquinasDoSetor ? "Nenhuma ordem aberta neste setor" : "Nenhuma ordem de produção aberta") : "Nenhuma OP no plano deste dia ou em produção"} acao={<Button size="sm" variant="outline" asChild><Link to="/producao/encarregado?aba=producao&novo=1">Nova Ordem</Link></Button>}>{todasAbertas ? "Só é possível apontar a produção de uma ordem aberta." : "Para lançar uma OP fora do plano, use Mostrar todas as abertas."}</EstadoVazio>
      : <div className="grid min-w-0 gap-2">{ordens.map(o => { const feito = Number(o.quantidade) > 0 ? Math.min(100, (Number(o.quantidade_produzida) / Number(o.quantidade)) * 100) : 0, emEdicao = aberta === o.id;
        return <article key={o.id} id={`apontar-${o.id}`} className={cn("min-w-0 overflow-hidden rounded-xl border bg-card", emEdicao && "border-primary/50 shadow-sm")} data-testid="apontar-ordem">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3">
            <div className="min-w-0 flex-1 basis-60 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5"><span className="text-[11px] font-semibold text-muted-foreground">OP nº {o.numero}</span><Chip tom={o.status === "em_producao" ? "bom" : "neutro"}>{o.status === "em_producao" ? "Em produção" : "Aberta"}</Chip>{noPlano.has(o.id) && <Chip tom="aviso">No plano do dia</Chip>}</div>
              <p className="break-words text-sm font-semibold leading-snug">{nomes.produto(o.produto_id)}</p>
              <SeloMotivo ordem={o} dados={dados} />
            </div>
            <div className="min-w-0 flex-1 basis-44 space-y-1 sm:max-w-60">
              <p className="flex flex-wrap items-baseline justify-between gap-1 text-xs text-muted-foreground"><span>Produzido <strong className="tabular-nums text-foreground">{qtd(o.quantidade_produzida)} / {qtd(o.quantidade)}</strong></span><span className="font-semibold tabular-nums text-foreground">{Math.round(feito)}%</span></p>
              <Progress value={feito} className="h-1.5" aria-label="Quanto já foi produzido" />
              {Number(o.quantidade_perda) > 0 && <p className="text-[11px] text-destructive">Perda {qtd(o.quantidade_perda)}</p>}
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              {Number(o.quantidade_produzida) > 0 && <Button size="sm" variant="outline" className="h-8 gap-1 text-xs" onClick={() => setConcluirId(o.id)}><CheckCircle2 className="h-3.5 w-3.5" />Concluir ordem</Button>}
              <Button size="sm" variant={emEdicao ? "ghost" : "default"} className="h-8 gap-1 text-xs" aria-expanded={emEdicao} onClick={() => mudar("op", emEdicao ? null : o.id)}>{emEdicao ? <><X className="h-3.5 w-3.5" />Fechar</> : <><ClipboardPen className="h-3.5 w-3.5" />Apontar</>}</Button>
            </div>
          </div>
          {emEdicao && <div className="border-t bg-muted/20 p-3">{carregandoBobinas ? <p className="text-sm">Carregando os materiais da máquina...</p> : erroBobinas ? <p className="text-sm text-destructive">Não foi possível consultar as bobinas. Reabra o lançamento para tentar novamente.</p> : <FormApontamento key={`${o.id}:${dia}`} ordem={o} dados={dados} dia={dia} bobinas={bobinas} equipeDoPlano={equipeDoPlano(o.id)} aoCancelar={() => mudar("op", null)}
            aoSalvar={async concluir => { mudar("op", null); await atualizarNotas(); if (concluir) setConcluirId(o.id); }} />}</div>}
        </article>; })}</div>}

    <section className="space-y-2" data-testid="lista-apontamentos">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold">Lançamentos registrados</h3><Select value={somenteDia ? "dia" : "todos"} onValueChange={v => mudar("notas", v === "dia" ? "dia" : null)}><SelectTrigger className="h-8 w-44" aria-label="Filtrar apontamentos"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todos">Todas as datas</SelectItem><SelectItem value="dia">Dia selecionado</SelectItem></SelectContent></Select></div>
      {carregandoNotas ? <p className="text-xs text-muted-foreground">Carregando lançamentos...</p> : !apontamentos.length && !erroNotas ? <p className="text-xs text-muted-foreground">Nenhum apontamento registrado{somenteDia ? " neste dia" : ""}.</p> : null}
      {apontamentos.map(a => <details key={a.id} className="rounded-lg border bg-card" data-testid="registro-apontamento"><summary className="cursor-pointer p-3 text-sm"><span className="font-semibold">OP nº {a.ordem?.numero ?? "—"} · {a.ordem?.produto?.nome ?? "Produto"}</span><span className="block mt-1 text-xs text-muted-foreground">{dataBr(a.data)} · {nomes.maquina(a.maquina_id)} · produzido {qtd(a.quantidade_boa)} · perda {qtd(a.quantidade_perda)} · {((a.minutos_trabalhados ?? 0) / 60).toLocaleString("pt-BR")} h</span></summary>
        <div className="border-t p-3 space-y-2 text-xs"><p><strong>Quem trabalhou:</strong> {(a.operadores ?? []).map((id: string) => nomes.pessoa(id)).join(", ") || "Não informado"}</p><p><strong>Limpeza:</strong> {a.execucao?.limpeza === "feita" ? "Feita" : a.execucao?.limpeza === "nao_feita" ? "Não foi feita" : a.execucao?.limpeza === "nao_aplica" ? "Não se aplica" : "Não informada neste registro"}</p>
        {(a.execucao?.consumos ?? []).map((c: any, i: number) => <p key={`${c.produto_id}:${i}`}><strong>{nomes.produto(c.produto_id)}</strong> · previsto {qtd(c.previsto)} · usado {qtd(c.consumido)} · perda {qtd(c.perda)} {c.unidade}</p>)}
        {a.motivo_perda && <p><strong>Motivo da perda:</strong> {a.motivo_perda}</p>}{a.observacoes && <p><strong>Observações:</strong> {a.observacoes}</p>}
        {dados.ordens.some(o => o.id === a.ordem_id) && <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setExcluir(a)}>Excluir apontamento</Button>}
        {dados.ordens.some(o => o.id === a.ordem_id) && <Button variant="outline" size="sm" onClick={() => setParams(p => { const n = new URLSearchParams(p); n.set("op", a.ordem_id); if (!noPlano.has(a.ordem_id) && dados.ordens.find(o => o.id === a.ordem_id)?.status !== "em_producao") n.set("ops", "todas"); return n; }, { replace: true })}>Novo lançamento nesta OP</Button>}
        </div></details>)}
      {hasNextPage && <Button variant="outline" size="sm" disabled={isFetchingNextPage} onClick={() => fetchNextPage()}>{isFetchingNextPage ? "Carregando..." : "Carregar mais lançamentos"}</Button>}
    </section>

    <details open={bobinasAbertas} onToggle={e => setBobinasAbertas(e.currentTarget.open)} className="rounded-xl border bg-card" data-testid="apontamento-bobinas">
      <summary className="flex cursor-pointer items-center gap-2 p-3 text-sm font-semibold"><Cylinder className="h-4 w-4 shrink-0 text-primary" />Bobinas em máquina{!!bobinasEmUso && <span className="rounded-full bg-primary/15 px-1.5 text-[11px] font-semibold text-primary">{bobinasEmUso}</span>}</summary>
      <div className="border-t p-3">{bobinasAbertas && <BobinasProducao dados={dados} bobinas={bobinas} hoje={hoje} recarregar={() => void recarregar()} />}</div>
    </details>
    {!!maquinasComLimpeza.length && <details className="rounded-xl border bg-card" data-testid="apontamento-limpeza">
      <summary className="flex cursor-pointer items-center gap-2 p-3 text-sm font-semibold"><Sparkles className="h-4 w-4 shrink-0 text-primary" />Limpeza do setor</summary>
      <div className="space-y-2 border-t p-3">{maquinasComLimpeza.map(m => { const ultima = limpezas.find(l => l.maquina_id === m.id); return <div key={m.id} className="flex flex-wrap items-center gap-2 rounded-md border p-2" data-testid="limpeza-maquina">
        <p className="min-w-0 flex-1 basis-48 text-sm"><strong>{m.nome}</strong> · {m.limpeza_minutos} min {m.limpeza_quando === "fim_dia" ? "ao fim do dia" : m.limpeza_quando === "troca_produto" ? "ao trocar de produto" : "ao fim de cada ordem"}<span className="block text-xs text-muted-foreground">{ultima ? `Última limpeza hoje às ${new Date(ultima.concluida_em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : "Nenhuma limpeza registrada hoje"}</span></p>
        <Button size="sm" variant="outline" onClick={() => limpar(m.id, m.limpeza_minutos)}>Limpeza concluída</Button></div>; })}</div>
    </details>}

    <ConcluirOrdemDialog ordem={dados.ordens.find(o => o.id === concluirId) ?? null} dados={dados} aoFechar={() => setConcluirId(null)} recarregar={() => void atualizarNotas()} />
    <DeleteConfirmDialog open={!!excluir} onOpenChange={a => !a && setExcluir(null)} itemName="apontamento de produção"
      onConfirm={async () => { const { error } = await sb.from("producao_apontamentos").delete().eq("id", excluir.id); setExcluir(null); if (error) return toast.error(mensagemErro(error, "Não foi possível excluir")); void atualizarNotas(); }} />
  </section>;
}
