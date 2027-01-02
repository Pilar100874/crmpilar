import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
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
import { calendarioDe, fichasDe, type DadosProducao, type OrdemProducao } from "@/lib/producao/dadosProducao";
import { minutosDoTurno } from "@/lib/producao/planejamento";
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
  const [f, setF] = useState(() => ({ maquina: maquinaInicial, boa: "", perda: "", motivo: "", horas: "", pessoas: equipeDoPlano(maquinaInicial), obs: "", bobinas: {} as Record<string, { consumo?: string; perda?: string }> }));
  const [salvando, setSalvando] = useState(false), [todos, setTodos] = useState(false);
  const unidades = useMemo(() => Object.fromEntries(dados.materias.map(m => [m.id, m.unidade])), [dados]);
  const turnoHoras = minutosDoTurno(calendarioDe(dados.config)) / 60, minutos = Math.round((numero(f.horas || virgula(turnoHoras)) || 0) * 60);
  const boa = numero(f.boa || "0") || 0, perda = numero(f.perda || "0") || 0;
  const pendentes = ordem.status === "aberta" ? pendentesParaIniciar(dados.requisicoes.filter(q => q.ordem_id === ordem.id)) : [];
  const meta = metaDoApontamento(ficha, f.maquina, minutos);
  const naMaquina = bobinas.filter(b => !b.retirada_em && b.maquina_id === f.maquina && ficha?.materiais.some(g => g.opcoes.some(o => o.produto_id === b.produto_id)));
  const consumoPadrao = (b: Bobina) => (naMaquina.find(x => x.produto_id === b.produto_id)?.id === b.id ? consumoTeorico(ficha, b.produto_id, boa + perda, unidades) ?? 0 : 0);
  // The planned team and whoever is qualified on the machine come first; everybody else stays one tap away.
  const habilitados = new Set(dados.habilitados.filter(h => h.maquina_id === f.maquina).map(h => h.usuario_id)), planejados = new Set(equipeDoPlano(f.maquina));
  const pessoas = [...new Map([...dados.operadores, ...(dados.ajudantes ?? [])].map(p => [p.id, p])).values()].sort((a, b) => a.nome.localeCompare(b.nome));
  const principais = pessoas.filter(p => planejados.has(p.id) || habilitados.has(p.id) || f.pessoas.includes(p.id));
  const listadas = todos || !principais.length ? pessoas : principais;
  const id = (campo: string) => `ap-${campo}-${ordem.id}`;

  const salvar = async (concluir: boolean) => {
    const erro = pendenciaApontamento({ temOrdem: true, maquinaId: f.maquina, boa, perda, motivoPerda: f.motivo, materiasPendentes: pendentes.length });
    if (erro) return toast.error(erro);
    setSalvando(true);
    const { error } = await sb.from("producao_apontamentos").insert({ ordem_id: ordem.id, maquina_id: f.maquina, data: dia, quantidade_boa: boa, quantidade_perda: perda, motivo_perda: perda > 0 ? f.motivo : null, minutos_trabalhados: minutos > 0 ? minutos : null, meta_quantidade: meta, operadores: f.pessoas, observacoes: f.obs.trim() || null });
    let erroUso = null;
    if (!error) {
      const usos = naMaquina.map(b => ({ bobina_id: b.id, ordem_id: ordem.id, data: dia, consumo: numero(f.bobinas[b.id]?.consumo ?? virgula(consumoPadrao(b))) || 0, perda: numero(f.bobinas[b.id]?.perda || "0") || 0 })).filter(u => u.consumo + u.perda > 0);
      if (usos.length) erroUso = (await sb.from("producao_bobina_usos").insert(usos)).error;
    }
    if (error) { setSalvando(false); return toast.error(mensagemErro(error, "Não foi possível salvar o apontamento")); }
    if (erroUso) toast.error("O apontamento foi salvo, mas o uso da bobina não. Lance o uso em Bobinas em máquina."); else toast.success("Apontamento salvo");
    await aoSalvar(concluir);
    setSalvando(false);
  };

  return <div className="space-y-3" data-testid="form-apontamento">
    {!!pendentes.length && <p className="rounded-md border border-destructive/50 bg-destructive/5 p-2 text-sm" data-testid="bloqueio-materia">Esta ordem ainda não pode começar: falta conferir {pendentes.length} matéria(s)-prima(s) no local ({pendentes.map(p => nomes.produto(p.produto_id)).join(", ")}). <Link className="underline" to="/producao/encarregado?aba=rotina&ver=materias">Conferir agora</Link></p>}
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div className="min-w-0 space-y-1"><Label htmlFor={id("boa")}>Produzido (bom)</Label><Input id={id("boa")} autoFocus inputMode="decimal" className="h-10 text-base" placeholder="0" value={f.boa} onChange={e => setF({ ...f, boa: e.target.value })} /></div>
      <div className="min-w-0 space-y-1"><Label htmlFor={id("perda")}>Perda</Label><Input id={id("perda")} inputMode="decimal" className="h-10 text-base" placeholder="0" value={f.perda} onChange={e => setF({ ...f, perda: e.target.value })} /></div>
      <div className="min-w-0 space-y-1"><Label htmlFor={id("horas")}>Horas trabalhadas</Label><Input id={id("horas")} inputMode="decimal" className="h-10 text-base" placeholder={virgula(turnoHoras)} value={f.horas} onChange={e => setF({ ...f, horas: e.target.value })} /></div>
      <div className="min-w-0 space-y-1"><Label htmlFor={id("maquina")}>Máquina</Label>
        <Select value={f.maquina} onValueChange={v => setF({ ...f, maquina: v, bobinas: {}, pessoas: f.pessoas.length ? f.pessoas : equipeDoPlano(v) })}><SelectTrigger id={id("maquina")} className="h-10"><SelectValue placeholder="Selecione" /></SelectTrigger>
          <SelectContent>{maquinas.map(m => <SelectItem key={m.id} value={m.id}>{m.nome}</SelectItem>)}</SelectContent></Select></div>
    </div>
    {perda > 0 && <div className="min-w-0 space-y-1 sm:max-w-sm"><Label htmlFor={id("motivo")}>Motivo da perda</Label>
      <Select value={f.motivo} onValueChange={v => setF({ ...f, motivo: v })}><SelectTrigger id={id("motivo")} className="h-10"><SelectValue placeholder="Selecione" /></SelectTrigger>
        <SelectContent>{MOTIVOS_PERDA.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent></Select></div>}
    {meta != null && <div className="space-y-1 rounded-lg bg-muted/50 p-2" data-testid="meta-apontamento"><p className="text-xs">Meta para {(minutos / 60).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} h: <strong>{qtd(meta)}</strong>{boa > 0 && meta > 0 && ` · atingido ${Math.round((boa / meta) * 100)}%`}</p><Progress value={Math.min(100, meta > 0 ? (boa / meta) * 100 : 0)} className="h-1.5" /></div>}

    {!!pessoas.length && <div className="space-y-1.5" role="group" aria-label="Quem trabalhou">
      <p className="text-sm font-medium">Quem trabalhou?</p>
      <div className="flex flex-wrap gap-1.5">
        {listadas.map(p => <label key={p.id} className={cn("flex cursor-pointer items-center gap-1.5 rounded-full border bg-background px-2.5 py-1.5 text-xs", f.pessoas.includes(p.id) && "border-primary bg-primary/5")}><Checkbox checked={f.pessoas.includes(p.id)} onCheckedChange={v => setF({ ...f, pessoas: v === true ? [...f.pessoas, p.id] : f.pessoas.filter(x => x !== p.id) })} />{p.nome}</label>)}
        {!todos && !!principais.length && pessoas.length > principais.length && <Button type="button" size="sm" variant="ghost" className="h-8 rounded-full text-xs" onClick={() => setTodos(true)}>Mostrar todos ({pessoas.length})</Button>}
      </div>
    </div>}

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
  const dia = DATA_ISO.test(params.get("data") ?? "") && params.get("data")! <= hoje ? params.get("data")! : hoje, aberta = params.get("op");
  const mudar = (chave: string, valor: string | null) => setParams(p => { const n = new URLSearchParams(p); if (valor) n.set(chave, valor); else n.delete(chave); return n; }, { replace: true });
  const [excluir, setExcluir] = useState<any | null>(null), [concluirId, setConcluirId] = useState<string | null>(null), [bobinasAbertas, setBobinasAbertas] = useState(params.get("bobinas") === "1");
  const nomes = useMemo(() => nomesDe(dados), [dados]), fichas = useMemo(() => fichasDe(dados), [dados]);

  const { data: apontamentos = [], isError: erroNotas } = useQuery({ queryKey: ["producao", "apontamentos-dia", estabelecimentoId, dia], enabled: !!estabelecimentoId, queryFn: async () => {
    const { data, error } = await sb.from("producao_apontamentos").select("*").eq("estabelecimento_id", estabelecimentoId).eq("data", dia).order("created_at", { ascending: false }).limit(500);
    if (error) throw error; return data as any[];
  } });
  const { data: bobinas = [] } = useQuery({ queryKey: ["producao", "bobinas", estabelecimentoId], enabled: !!estabelecimentoId, queryFn: async () => {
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
    .filter(o => !maquinasDoSetor || (fichas[o.produto_id]?.etapas.some(e => e.opcoes.some(x => maquinasDoSetor.has(x.maquina_id))) ?? (!!o.maquina_id && maquinasDoSetor.has(o.maquina_id))))
    .sort((a, b) => Number(b.status === "em_producao") - Number(a.status === "em_producao") || Number(noPlano.has(b.id)) - Number(noPlano.has(a.id)) || a.numero - b.numero), [dados.ordens, fichas, maquinasDoSetor, noPlano]);
  const deOutras = apontamentos.filter(a => !dados.ordens.some(o => o.id === a.ordem_id));
  const bobinasEmUso = bobinas.filter(b => !b.retirada_em).length, maquinasComLimpeza = dados.maquinas.filter(m => m.limpeza_minutos > 0 && (!maquinasDoSetor || maquinasDoSetor.has(m.id)));

  useEffect(() => { if (aberta) document.getElementById(`apontar-${aberta}`)?.scrollIntoView?.({ block: "nearest" }); }, [aberta]);

  const limpar = async (maquinaId: string, min: number) => {
    const { error } = await sb.from("producao_limpezas").insert({ maquina_id: maquinaId, minutos_previstos: min });
    if (error) return toast.error("Não foi possível registrar a limpeza"); toast.success("Limpeza do setor registrada"); recarregar();
  };
  const resumoNota = (a: any) => <>{nomes.maquina(a.maquina_id)} · produzido <strong>{qtd(a.quantidade_boa)}</strong>{a.meta_quantidade != null && ` de ${qtd(a.meta_quantidade)} da meta`}{Number(a.quantidade_perda) > 0 && <span className="text-destructive"> · perda {qtd(a.quantidade_perda)}{a.motivo_perda && ` (${a.motivo_perda})`}</span>}{(a.operadores ?? []).length > 0 && ` · ${a.operadores.map((p: string) => nomes.pessoa(p)).join(", ")}`}</>;

  return <section className="min-w-0 space-y-3" data-testid="apontamento-ordens">
    <div className="flex flex-wrap items-center gap-2">
      <div className="min-w-0 flex-1 basis-56"><h2 className="flex items-center gap-1.5 text-sm font-semibold sm:text-base"><ClipboardPen className="h-4 w-4 shrink-0 text-primary" />Apontar produção</h2><p className="text-xs text-muted-foreground">Toque em Apontar na ordem, informe o produzido e salve.</p></div>
      <Input type="date" className="h-9 w-40" aria-label="Dia do apontamento" max={hoje} value={dia} onChange={e => e.target.value && mudar("data", e.target.value === hoje ? null : e.target.value)} />
      <Button size="sm" variant="outline" className="h-9 gap-1.5" asChild><Link to={`/producao/metas?data=${dia}`}><Target className="h-3.5 w-3.5" />Metas do dia</Link></Button>
    </div>
    {erroNotas && <p className="rounded-md border border-destructive/40 bg-destructive/5 p-2 text-sm">Não foi possível carregar os apontamentos deste dia.</p>}

    {!ordens.length ? <EstadoVazio icone={ClipboardPen} titulo={maquinasDoSetor ? "Nenhuma ordem aberta neste setor" : "Nenhuma ordem de produção aberta"} acao={<Button size="sm" variant="outline" asChild><Link to="/producao/encarregado?aba=producao&novo=1">Nova Ordem</Link></Button>}>Só é possível apontar a produção de uma ordem aberta.</EstadoVazio>
      : <div className="grid min-w-0 gap-2">{ordens.map(o => { const notas = apontamentos.filter(a => a.ordem_id === o.id), feito = Number(o.quantidade) > 0 ? Math.min(100, (Number(o.quantidade_produzida) / Number(o.quantidade)) * 100) : 0, emEdicao = aberta === o.id;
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
          {!!notas.length && <ul className="space-y-1 border-t bg-muted/20 px-3 py-2">{notas.map(a => <li key={a.id} className="flex items-start gap-2 text-xs" data-testid="apontamento">
            <p className="min-w-0 flex-1 break-words text-muted-foreground"><span className="font-medium text-foreground">{dia === hoje ? "Hoje" : dataBr(dia)}</span> · {resumoNota(a)}</p>
            <Button size="icon" variant="ghost" className="h-6 w-6 shrink-0 text-muted-foreground hover:text-destructive" aria-label="Excluir apontamento" onClick={() => setExcluir(a)}><Trash2 className="h-3.5 w-3.5" /></Button>
          </li>)}</ul>}
          {emEdicao && <div className="border-t bg-muted/20 p-3"><FormApontamento key={`${o.id}:${dia}`} ordem={o} dados={dados} dia={dia} bobinas={bobinas} equipeDoPlano={equipeDoPlano(o.id)} aoCancelar={() => mudar("op", null)}
            aoSalvar={async concluir => { mudar("op", null); await recarregarAposProducao(); if (concluir) setConcluirId(o.id); }} /></div>}
        </article>; })}</div>}

    {!!deOutras.length && <div className="space-y-1 rounded-xl border bg-card p-3" data-testid="apontamentos-concluidas"><p className="text-sm font-semibold">Apontamentos de ordens já concluídas · {dataBr(dia)}</p>
      {deOutras.map(a => <p key={a.id} className="break-words text-xs text-muted-foreground">{resumoNota(a)}</p>)}</div>}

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

    <ConcluirOrdemDialog ordem={dados.ordens.find(o => o.id === concluirId) ?? null} dados={dados} aoFechar={() => setConcluirId(null)} recarregar={() => void recarregarAposProducao()} />
    <DeleteConfirmDialog open={!!excluir} onOpenChange={a => !a && setExcluir(null)} itemName="apontamento de produção"
      onConfirm={async () => { const { error } = await sb.from("producao_apontamentos").delete().eq("id", excluir.id); setExcluir(null); if (error) return toast.error(mensagemErro(error, "Não foi possível excluir")); void recarregarAposProducao(); }} />
  </section>;
}
