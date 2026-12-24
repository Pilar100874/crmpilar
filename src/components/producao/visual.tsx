import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, CalendarClock, ChartColumn, Check, ChevronDown, CircleCheck, ClipboardList, ClipboardPen, Factory, HelpCircle, Inbox, Loader2, QrCode, Target, Tv, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { fichasDe, type DadosProducao } from "@/lib/producao/dadosProducao";
import { cn } from "@/lib/utils";

export type Tom = "neutro" | "primario" | "bom" | "aviso" | "ruim";
const FUNDO_TOM: Record<Tom, string> = { neutro: "bg-muted text-muted-foreground", primario: "bg-primary/15 text-primary", bom: "bg-success/15 text-success", aviso: "bg-warning/15 text-warning", ruim: "bg-destructive/15 text-destructive" };

/** The production screens in the order the work flows, shown under every header so nobody gets lost. */
export const TELAS_PCP = [
  { id: "ordens", rotulo: "Ordens", para: "/producao/ordens", icone: Factory, dica: "Criar o que será produzido" },
  { id: "mesa", rotulo: "Mesa do Encarregado", para: "/producao/encarregado", icone: ClipboardList, dica: "Acompanhar o plano, antecipar faltas e simular horas extras" },
  { id: "agenda", rotulo: "Agenda", para: "/producao/agenda", icone: CalendarClock, dica: "O ciclo de cada dia: máquinas, pessoas e matéria-prima" },
  { id: "setor", rotulo: "Rotina do Setor", para: "/producao/setor", icone: QrCode, dica: "O dia de cada máquina" },
  { id: "apontamento", rotulo: "Apontamento", para: "/producao/apontamento", icone: ClipboardPen, dica: "Registrar o que foi produzido" },
  { id: "metas", rotulo: "Metas", para: "/producao/metas", icone: Target, dica: "Meta do dia x produzido" },
  { id: "analise", rotulo: "Análise", para: "/producao/analise", icone: ChartColumn, dica: "Resultado por período" },
  { id: "tv", rotulo: "Modo TV", para: "/producao/tv", icone: Tv, dica: "Quadro para a fábrica" },
] as const;
export type TelaPcp = (typeof TELAS_PCP)[number]["id"];

export function FluxoPcp({ atual }: { atual: TelaPcp }) {
  return <nav aria-label="Telas do PCP" className="flex flex-wrap items-center gap-1 border-t bg-muted/30 px-2 py-1.5 sm:px-3" data-testid="fluxo-pcp">
    {TELAS_PCP.map((t, i) => <Link key={t.id} to={t.para} title={`${t.rotulo}: ${t.dica}`} aria-label={t.rotulo} aria-current={t.id === atual ? "page" : undefined}
      className={cn("inline-flex min-w-0 items-center gap-1 rounded-full px-2 py-1 text-xs transition-colors", t.id === atual ? "bg-primary font-medium text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
      <t.icone className="h-3.5 w-3.5 shrink-0" /><span className={cn("truncate", t.id !== atual && "hidden lg:inline")}>{i + 1}. {t.rotulo}</span>
    </Link>)}
  </nav>;
}

/** Page header shared by every production screen: icon, title, what the screen is for, actions and the flow strip. */
export function CabecalhoPcp({ tela, icone: Icone, titulo, descricao, acoes, children, testId }: { tela?: TelaPcp; icone: LucideIcon; titulo: ReactNode; descricao: ReactNode; acoes?: ReactNode; children?: ReactNode; testId?: string }) {
  return <header className="overflow-hidden rounded-xl border bg-gradient-to-br from-primary/10 via-card to-card shadow-sm" data-testid={testId}>
    <div className="flex flex-wrap items-center gap-3 p-3 sm:p-4">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary sm:h-12 sm:w-12"><Icone className="h-5 w-5 sm:h-6 sm:w-6" /></span>
      <div className="min-w-0 flex-1 basis-48"><h1 className="break-words text-xl font-semibold leading-tight sm:text-2xl">{titulo}</h1><p className="text-sm text-muted-foreground">{descricao}</p></div>
      {acoes && <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">{acoes}</div>}
    </div>
    {children}
    {tela && <FluxoPcp atual={tela} />}
  </header>;
}

/** Metric tile: coloured icon, big value and a short detail; becomes a link or button when it leads somewhere. */
export function Indicador({ icone: Icone, rotulo, valor, detalhe, tom = "neutro", para, aoClicar, testId }: { icone: LucideIcon; rotulo: string; valor: ReactNode; detalhe?: ReactNode; tom?: Tom; para?: string; aoClicar?: () => void; testId?: string }) {
  const conteudo = <><span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", FUNDO_TOM[tom])}><Icone className="h-4 w-4" /></span>
    <span className="min-w-0 flex-1"><span className="block truncate text-xs text-muted-foreground">{rotulo}</span><span className="block break-words text-lg font-semibold leading-tight sm:text-xl">{valor}</span>{detalhe && <span className="block break-words text-xs text-muted-foreground">{detalhe}</span>}</span></>;
  const classe = cn("flex min-w-0 items-center gap-3 rounded-xl border bg-card p-3 text-left shadow-sm transition", (para || aoClicar) && "hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md");
  if (para) return <Link to={para} className={classe} data-testid={testId}>{conteudo}</Link>;
  if (aoClicar) return <button type="button" onClick={aoClicar} className={classe} data-testid={testId}>{conteudo}</button>;
  return <div className={classe} data-testid={testId}>{conteudo}</div>;
}

/** "How to use this screen": numbered steps, opened the first time on large screens and remembered once closed. */
export function ComoUsar({ id, titulo = "Como usar esta tela", passos }: { id: string; titulo?: string; passos: { titulo: string; texto: string }[] }) {
  const chave = `pcp-ajuda-${id}`;
  const [aberto, setAberto] = useState(() => { try { const salvo = localStorage.getItem(chave); return salvo ? salvo === "aberto" : window.innerWidth >= 768; } catch { return true; } });
  const alternar = () => { const novo = !aberto; setAberto(novo); try { localStorage.setItem(chave, novo ? "aberto" : "fechado"); } catch { /* preference only */ } };
  return <section className="rounded-xl border border-primary/20 bg-primary/5" data-testid="como-usar">
    <button type="button" aria-expanded={aberto} onClick={alternar} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium">
      <HelpCircle className="h-4 w-4 shrink-0 text-primary" /><span className="min-w-0 flex-1">{titulo}</span><span className="text-xs font-normal text-muted-foreground">{aberto ? "Ocultar" : "Mostrar"}</span><ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", aberto && "rotate-180")} />
    </button>
    {aberto && <ol className="grid gap-2 px-3 pb-3 sm:grid-cols-2 xl:grid-cols-4">{passos.map((p, i) => <li key={p.titulo} className="flex min-w-0 gap-2 rounded-lg bg-background/70 p-2">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{i + 1}</span>
      <div className="min-w-0"><p className="text-sm font-medium">{p.titulo}</p><p className="text-xs text-muted-foreground">{p.texto}</p></div>
    </li>)}</ol>}
  </section>;
}

/** Step indicator of a guided form; finished steps can be reopened. */
export function Passos({ etapas, atual, aoIr }: { etapas: string[]; atual: number; aoIr?: (i: number) => void }) {
  return <ol className="flex items-center gap-1" aria-label="Etapas" data-testid="passos">
    {etapas.map((e, i) => <li key={e} className={cn("flex min-w-0 items-center gap-1", i < etapas.length - 1 && "flex-1")}>
      <button type="button" disabled={!aoIr || i >= atual} onClick={() => aoIr?.(i)} aria-current={i === atual ? "step" : undefined} aria-label={`Etapa ${i + 1} de ${etapas.length}: ${e}`} className="flex min-w-0 items-center gap-1.5 rounded-full disabled:cursor-default">
        <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold", i < atual ? "bg-success/15 text-success" : i === atual ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>{i < atual ? <Check className="h-3.5 w-3.5" /> : i + 1}</span>
        <span className={cn("truncate text-xs", i === atual ? "font-medium" : "hidden text-muted-foreground md:inline")}>{e}</span>
      </button>
      {i < etapas.length - 1 && <span className={cn("h-px min-w-2 flex-1", i < atual ? "bg-success/50" : "bg-border")} />}
    </li>)}
  </ol>;
}

/** Back / continue bar of a guided form; the last step shows the action that really saves. */
export function RodapePassos({ atual, total, aoVoltar, aoAvancar, final, aoCancelar }: { atual: number; total: number; aoVoltar: () => void; aoAvancar: () => void; final: ReactNode; aoCancelar?: () => void }) {
  return <div className="flex flex-wrap items-center gap-2 border-t pt-3">
    {aoCancelar && <Button type="button" size="sm" variant="ghost" onClick={aoCancelar}>Cancelar</Button>}
    <span className="min-w-0 flex-1 text-xs text-muted-foreground">Etapa {atual + 1} de {total}</span>
    {atual > 0 && <Button type="button" size="sm" variant="outline" onClick={aoVoltar}><ArrowLeft className="mr-1 h-4 w-4" />Voltar</Button>}
    {atual < total - 1 ? <Button type="button" size="sm" onClick={aoAvancar}>Continuar<ArrowRight className="ml-1 h-4 w-4" /></Button> : final}
  </div>;
}

/** A choice shown as a card instead of a dropdown, so the options explain themselves. */
export function OpcaoCartao({ icone: Icone, titulo, texto, marcado, aoEscolher, lado, testId }: { icone?: LucideIcon; titulo: ReactNode; texto?: ReactNode; marcado: boolean; aoEscolher: () => void; lado?: ReactNode; testId?: string }) {
  return <button type="button" aria-pressed={marcado} onClick={aoEscolher} data-testid={testId} className={cn("flex w-full min-w-0 items-start gap-2 rounded-lg border p-2.5 text-left transition-colors", marcado ? "border-primary bg-primary/5 ring-1 ring-primary/40" : "bg-card hover:border-primary/40 hover:bg-muted/40")}>
    {Icone && <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-md", marcado ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}><Icone className="h-4 w-4" /></span>}
    <span className="min-w-0 flex-1"><span className="block break-words text-sm font-medium">{titulo}</span>{texto && <span className="block break-words text-xs text-muted-foreground">{texto}</span>}</span>
    {lado}{marcado && <CircleCheck className="h-4 w-4 shrink-0 text-primary" />}
  </button>;
}

/** Empty state that says what is missing and what to do next. */
export function EstadoVazio({ icone: Icone = Inbox, titulo, children, acao }: { icone?: LucideIcon; titulo: string; children?: ReactNode; acao?: ReactNode }) {
  return <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed bg-muted/20 px-4 py-8 text-center" data-testid="estado-vazio">
    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-muted text-muted-foreground"><Icone className="h-5 w-5" /></span>
    <p className="text-sm font-medium">{titulo}</p>{children && <p className="max-w-md text-sm text-muted-foreground">{children}</p>}{acao}
  </div>;
}

export const Carregando = () => <div className="flex flex-col items-center gap-2 p-10 text-sm text-muted-foreground"><Loader2 className="h-6 w-6 animate-spin" />Carregando a produção...</div>;
export const ErroCarga = ({ aoTentar, children = "Não foi possível carregar os dados da produção." }: { aoTentar?: () => void; children?: ReactNode }) =>
  <EstadoVazio titulo="Algo não carregou" acao={aoTentar && <Button size="sm" variant="outline" onClick={aoTentar}>Tentar novamente</Button>}>{children}</EstadoVazio>;

/** Field hint under a label. */
export const Dica = ({ children }: { children: ReactNode }) => <p className="text-xs text-muted-foreground">{children}</p>;

/** What the registrations still lack before production can be planned, in the order to do it. */
export function passosIniciais(d: DadosProducao) {
  return [
    { titulo: "Cadastre os setores e seus encarregados", texto: "Ex.: Rebobinagem, Interfolha. Cada setor tem um responsável.", feito: !!(d.setores ?? []).length, para: "/vendas-config?tab=maquinas", acao: "Cadastrar setores" },
    { titulo: "Informe o setor de cada máquina", texto: "Toda máquina pertence a um setor; é assim que o quadro e a análise se organizam.", feito: !!d.maquinas.length && d.maquinas.every(m => !!m.setor_id), para: "/vendas-config?tab=maquinas", acao: "Abrir máquinas" },
    { titulo: "Diga quem opera cada máquina", texto: "Com isso o sistema sabe quem pode cobrir uma falta.", feito: !!d.habilitados.length, para: "/vendas-config?tab=conhecimento-maquinas", acao: "Definir operadores" },
    { titulo: "Monte a ficha de produção dos produtos", texto: "Máquinas, capacidade e matérias-primas de cada produto produzido. Sem ficha não há previsão nem meta.", feito: !!Object.keys(fichasDe(d)).length, para: "/vendas-config?tab=produtos", acao: "Abrir produtos" },
    { titulo: "Crie a primeira ordem de produção", texto: "A ordem entra na fila e o sistema calcula a previsão.", feito: !!d.ordens.length, para: "/producao/ordens?novo=1", acao: "Nova ordem" },
  ];
}

/** Guided setup, shown while a registration the planning depends on is still missing. */
export function PrimeirosPassos({ dados }: { dados: DadosProducao }) {
  const passos = passosIniciais(dados), feitos = passos.filter(p => p.feito).length, proximo = passos.findIndex(p => !p.feito);
  if (passos.slice(0, 4).every(p => p.feito)) return null;
  return <section className="space-y-3 rounded-xl border border-warning/40 bg-warning/5 p-3 sm:p-4" aria-label="Primeiros passos do PCP" data-testid="primeiros-passos">
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><h2 className="min-w-0 flex-1 basis-56 text-sm font-semibold">Primeiros passos para a produção funcionar</h2><span className="text-xs text-muted-foreground">{feitos} de {passos.length} concluídos</span><Progress value={(feitos / passos.length) * 100} className="h-2 w-full sm:w-40" /></div>
    <ol className="grid gap-2 lg:grid-cols-5">{passos.map((p, i) => <li key={p.titulo} data-testid="primeiro-passo" className={cn("flex min-w-0 flex-col gap-1.5 rounded-lg border bg-card p-2.5", i === proximo && "border-primary ring-1 ring-primary/40")}>
      <div className="flex min-w-0 items-start gap-2"><span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold", p.feito ? "bg-success/15 text-success" : i === proximo ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>{p.feito ? <Check className="h-3.5 w-3.5" /> : i + 1}</span><p className={cn("min-w-0 flex-1 text-sm font-medium", p.feito && "text-muted-foreground")}>{p.titulo}</p></div>
      <p className="text-xs text-muted-foreground">{p.texto}</p>
      {p.feito ? <span className="mt-auto text-xs font-medium text-success">Concluído</span> : <Button size="sm" variant={i === proximo ? "default" : "outline"} className="mt-auto h-7 self-start px-2 text-xs" asChild><Link to={p.para}>{p.acao}</Link></Button>}
    </li>)}</ol>
  </section>;
}
