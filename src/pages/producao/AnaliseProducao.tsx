import { reais } from "@/lib/producao/custoHorasExtras";
import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartColumn, CircleAlert, CircleCheck, Factory, Target, Timer, Trash, TriangleAlert, UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Chip, duracao, sb, Titulo, Vazio } from "@/components/producao/comum";
import { CabecalhoPcp, Carregando, ComoUsar, ErroCarga, EstadoVazio, Indicador } from "@/components/producao/visual";
import { useDadosProducao } from "@/hooks/useProducao";
import { cn } from "@/lib/utils";
import { dataBr, qtd } from "@/lib/estoque/contexto";
import { agruparAnalise, fatoresAnalise, filtrarAnalise, lerAnalise, porMotivo, SEM_SETOR, situacaoDe, atingimento, perdaPct, totalAnalise, type Dimensao, type Grupo, type MaquinaAnalise } from "@/lib/producao/analiseProducao";
import { hojeIso } from "@/lib/producao/dadosProducao";
import { somarDias } from "@/lib/producao/planejamento";

const DIMENSOES: { id: Dimensao; rotulo: string }[] = [{ id: "setor", rotulo: "Setor" }, { id: "maquina", rotulo: "Máquina" }, { id: "unidade", rotulo: "Unidade" }, { id: "produto", rotulo: "Produto" }, { id: "semana", rotulo: "Semana" }, { id: "dia", rotulo: "Dia" }];
const TODOS = "todos", iso = (v: string | null) => (/^\d{4}-\d{2}-\d{2}$/.test(v ?? "") ? v! : null);
const TOM = { bom: "bom", aviso: "aviso", ruim: "ruim", sem_meta: "neutro" } as const;
const umaCasa = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const grafico = { meta: { label: "Meta", color: "hsl(var(--muted-foreground))" }, boa: { label: "Produzido", color: "hsl(var(--primary))" } };

/** Period analysis for the production manager: planned goals against what was made, by sector, machine and other cuts. */
export default function AnaliseProducao() {
  const { estabelecimentoId } = useDadosProducao();
  const [params, setParams] = useSearchParams(), hoje = hojeIso();
  const ate = iso(params.get("ate")) ?? hoje, de = iso(params.get("de")) ?? somarDias(ate, -29);
  const por = (DIMENSOES.find(d => d.id === params.get("por"))?.id ?? "setor") as Dimensao;
  const filtro = { unidadeId: params.get("unidade") ?? "", setor: params.get("setor") ?? "", maquinaId: params.get("maquina") ?? "" };
  const mudar = (v: Record<string, string>) => setParams(p => { const n = new URLSearchParams(p); Object.entries(v).forEach(([k, x]) => (x && x !== TODOS ? n.set(k, x) : n.delete(k))); return n; }, { replace: true });
  const dias = Math.round((Date.parse(ate) - Date.parse(de)) / 86400000) + 1, valido = dias >= 1 && dias <= 367;

  const { data: bruto, isLoading, isError } = useQuery({ queryKey: ["producao", "analise", estabelecimentoId, de, ate], enabled: !!estabelecimentoId && valido, queryFn: async () => {
    const { data, error } = await sb.rpc("producao_analise_periodo", { p_inicio: de, p_fim: ate });
    if (error) throw error; return lerAnalise(data);
  } });
  const { data: cadastro } = useQuery({ queryKey: ["producao", "analise-cadastro", estabelecimentoId], enabled: !!estabelecimentoId, queryFn: async () => {
    const [m, u, p] = await Promise.all([
      sb.from("producao_maquinas").select("id, nome, unidade_id, setor:producao_setores(nome, encarregado:usuarios!producao_setores_encarregado_id_fkey(nome))").eq("estabelecimento_id", estabelecimentoId).order("nome"),
      sb.from("unidades").select("id, nome").eq("estabelecimento_id", estabelecimentoId).order("nome"),
      sb.from("usuarios").select("id, nome").eq("estabelecimento_id", estabelecimentoId),
    ]);
    if (m.error) throw m.error;
    // The same sector name may exist in two units, each with its own supervisor, so those get the unit in the label.
    const unidadesDoNome = new Map<string, Set<string>>(), encarregados = new Map<string, string>();
    for (const x of m.data as any[]) if (x.setor) (unidadesDoNome.get(x.setor.nome) ?? unidadesDoNome.set(x.setor.nome, new Set()).get(x.setor.nome)!).add(x.unidade_id);
    const rotulo = (x: any) => { if (!x.setor) return null; const r = unidadesDoNome.get(x.setor.nome)!.size > 1 ? `${x.setor.nome} · ${(u.data ?? []).find((y: any) => y.id === x.unidade_id)?.nome ?? "Unidade"}` : x.setor.nome; if (x.setor.encarregado?.nome) encarregados.set(r, x.setor.encarregado.nome); return r; };
    return { encarregados, maquinas: (m.data as any[]).map(x => ({ id: x.id, nome: x.nome, setor: rotulo(x), unidadeId: x.unidade_id })) as MaquinaAnalise[], unidades: (u.data ?? []) as { id: string; nome: string }[], pessoas: (p.data ?? []) as { id: string; nome: string }[] };
  } });
  const idsProdutos = useMemo(() => [...new Set((bruto?.producao ?? []).map(l => l.produtoId).filter(Boolean))].sort() as string[], [bruto]);
  const { data: produtos = [] } = useQuery({ queryKey: ["producao", "analise-produtos", idsProdutos], enabled: por === "produto" && !!idsProdutos.length, queryFn: async () => {
    const lista: { id: string; nome: string }[] = [];
    for (let i = 0; i < idsProdutos.length; i += 200) { const { data, error } = await sb.from("produtos").select("id, nome").in("id", idsProdutos.slice(i, i + 200)); if (error) throw error; lista.push(...data); }
    return lista;
  } });

  const maquinas = cadastro?.maquinas ?? [];
  const setores = useMemo(() => [...new Set(maquinas.map(m => m.setor ?? SEM_SETOR))].sort((a, b) => a.localeCompare(b, "pt-BR")), [maquinas]);
  const dados = useMemo(() => (bruto ? filtrarAnalise(bruto, maquinas, filtro) : null), [bruto, maquinas, filtro.unidadeId, filtro.setor, filtro.maquinaId]);
  const nome = (d: Dimensao, k: string) => d === "maquina" ? maquinas.find(m => m.id === k)?.nome ?? "Máquina" : d === "unidade" ? cadastro?.unidades.find(u => u.id === k)?.nome ?? "Sem unidade" : d === "produto" ? (k ? produtos.find(p => p.id === k)?.nome ?? "Produto" : "Sem ordem de produção") : d === "semana" ? `Semana de ${dataBr(k)}` : d === "dia" ? dataBr(k) : k;
  const total = useMemo(() => (dados ? totalAnalise(dados) : null), [dados]);
  const grupos = useMemo(() => (dados ? agruparAnalise(dados, maquinas, por) : []), [dados, maquinas, por]);
  const fatores = useMemo(() => (dados ? fatoresAnalise(dados, maquinas, nome) : []), [dados, maquinas, cadastro]);
  const evolucao = useMemo(() => (dados ? agruparAnalise(dados, maquinas, dias > 31 ? "semana" : "dia").map(g => ({ rotulo: dataBr(g.chave).slice(0, 5), meta: g.meta, boa: g.boa })) : []), [dados, maquinas, dias]);
  const perdas = useMemo(() => porMotivo((dados?.perdas ?? []).map(p => ({ motivo: p.motivo, valor: p.quantidade }))), [dados]);
  const paradas = useMemo(() => porMotivo((dados?.paradas ?? []).map(p => ({ motivo: p.motivo, valor: p.minutos }))), [dados]);
  const faltas = useMemo(() => porMotivo((dados?.faltas ?? []).map(f => ({ motivo: f.motivo, valor: f.pessoas }))), [dados]);
  const extras = (dados?.horasExtras ?? []).reduce((t, h) => t + h.minutos, 0), custoExtras = (dados?.horasExtras ?? []).reduce((t, h) => t + h.custo, 0), extrasSemCusto = (dados?.horasExtras ?? []).reduce((t, h) => t + h.semCusto, 0);
  const pessoas = useMemo(() => (dados?.operadores ?? []).map(o => ({ ...o, atingido: atingimento(o.boaComMeta, o.meta), perdaPct: perdaPct(o.boa, o.perda) })).sort((a, b) => (a.atingido ?? Infinity) - (b.atingido ?? Infinity)), [dados]);
  const periodo = (n: number) => mudar({ de: somarDias(hoje, -(n - 1)), ate: hoje });

  return <div className="min-w-0 space-y-3 p-3 sm:p-6" data-testid="analise-producao">
    <CabecalhoPcp tela="analise" icone={ChartColumn} titulo="Análise da Produção" descricao="Metas planejadas e realizadas no período, por setor, máquina, unidade e produto, com os fatores que mais pesam." />
    <ComoUsar id="analise" passos={[
      { titulo: "Escolha o período", texto: "Use os atalhos (7, 30, 90 dias ou este mês) ou as datas; filtre por unidade, setor e máquina." },
      { titulo: "Leia o resumo", texto: "Meta, produzido, perda, tempo parado e faltas do período escolhido." },
      { titulo: "Veja os fatores", texto: "O quadro aponta o que está funcionando bem e o que está pesando no resultado." },
      { titulo: "Compare", texto: "Troque entre setor, máquina, unidade, produto, semana e dia para achar onde está a diferença." },
    ]} />

    <Card><CardContent className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-5">
      <div className="space-y-1"><Label htmlFor="analise-de">De</Label><Input id="analise-de" type="date" value={de} max={ate} onChange={e => e.target.value && mudar({ de: e.target.value })} /></div>
      <div className="space-y-1"><Label htmlFor="analise-ate">Até</Label><Input id="analise-ate" type="date" value={ate} min={de} onChange={e => e.target.value && mudar({ ate: e.target.value })} /></div>
      <div className="space-y-1"><Label htmlFor="analise-unidade">Unidade</Label><Select value={filtro.unidadeId || TODOS} onValueChange={v => mudar({ unidade: v })}><SelectTrigger id="analise-unidade"><SelectValue /></SelectTrigger><SelectContent><SelectItem value={TODOS}>Todas as unidades</SelectItem>{cadastro?.unidades.map(u => <SelectItem key={u.id} value={u.id}>{u.nome}</SelectItem>)}</SelectContent></Select></div>
      <div className="space-y-1"><Label htmlFor="analise-setor">Setor</Label><Select value={filtro.setor || TODOS} onValueChange={v => mudar({ setor: v })}><SelectTrigger id="analise-setor"><SelectValue /></SelectTrigger><SelectContent><SelectItem value={TODOS}>Todos os setores</SelectItem>{setores.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></div>
      <div className="space-y-1"><Label htmlFor="analise-maquina">Máquina</Label><Select value={filtro.maquinaId || TODOS} onValueChange={v => mudar({ maquina: v })}><SelectTrigger id="analise-maquina"><SelectValue /></SelectTrigger><SelectContent><SelectItem value={TODOS}>Todas as máquinas</SelectItem>{maquinas.map(m => <SelectItem key={m.id} value={m.id}>{m.nome}</SelectItem>)}</SelectContent></Select></div>
      <div className="flex flex-wrap gap-1 sm:col-span-2 lg:col-span-5">{[7, 30, 90].map(n => <Button key={n} size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => periodo(n)}>Últimos {n} dias</Button>)}<Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => mudar({ de: hoje.slice(0, 8) + "01", ate: hoje })}>Este mês</Button></div>
    </CardContent></Card>

    {!valido && <Vazio>Escolha um período de até um ano, com a data final depois da inicial.</Vazio>}
    {valido && isLoading && <Carregando />}
    {valido && isError && <ErroCarga>Não foi possível carregar a análise deste período.</ErroCarga>}
    {dados && total && !dados.producao.length && <EstadoVazio icone={ChartColumn} titulo="Nenhum apontamento neste período" acao={<Button size="sm" asChild><Link to="/producao/encarregado?aba=rotina&ver=historico">Fazer o apontamento</Link></Button>}>A análise é montada com os apontamentos diários. Amplie o período, limpe os filtros ou comece a apontar a produção.</EstadoVazio>}

    {dados && total && !!dados.producao.length && <>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-5 [&>*:last-child]:col-span-2 lg:[&>*:last-child]:col-span-1" data-testid="analise-resumo">
        <Indicador icone={Target} rotulo="Meta planejada" valor={qtd(total.meta)} tom="primario" />
        <Indicador icone={Factory} rotulo="Produzido" valor={qtd(total.boa)} detalhe={total.atingido != null ? `${Math.round(total.atingido)}% da meta` : "sem meta cadastrada"} tom={TOM[total.situacao] === "neutro" ? "neutro" : TOM[total.situacao]} />
        <Indicador icone={Trash} rotulo="Perda" valor={qtd(total.perda)} detalhe={`${umaCasa(total.perdaPct)}%`} tom={total.perda ? "ruim" : "bom"} />
        <Indicador icone={Timer} rotulo="Tempo parado" valor={duracao(total.paradaMin)} tom={total.paradaMin ? "aviso" : "bom"} />
        <Indicador icone={UserX} rotulo="Faltas e horas extras" valor={`${faltas.reduce((t, f) => t + f.valor, 0)} faltas`} detalhe={extras ? `${duracao(extras)} extras${custoExtras ? ` · ${reais(custoExtras)}` : ""}${extrasSemCusto ? ` · ${extrasSemCusto} sem custo` : ""}` : "sem hora extra"} />
      </div>

      {!!fatores.length && <Card data-testid="analise-fatores"><CardContent className="space-y-2 p-3">
        <Titulo>O que está funcionando e o que não está</Titulo>
        <div className="grid gap-2 md:grid-cols-2">{fatores.map(f => { const Icone = f.tom === "bom" ? CircleCheck : f.tom === "aviso" ? TriangleAlert : CircleAlert; return <div key={f.titulo} data-testid="analise-fator" className={cn("flex min-w-0 gap-2 rounded-md border p-2", { bom: "border-success/30 bg-success/5", aviso: "border-warning/30 bg-warning/5", ruim: "border-destructive/30 bg-destructive/5" }[f.tom])}>
          <Icone className={cn("mt-0.5 h-4 w-4 shrink-0", { bom: "text-success", aviso: "text-warning", ruim: "text-destructive" }[f.tom])} />
          <div className="min-w-0"><p className="break-words text-sm font-medium">{f.titulo}</p><p className="break-words text-xs text-muted-foreground">{f.detalhe}</p></div>
        </div>; })}</div>
        <p className="text-xs text-muted-foreground">São comparações do que foi apontado no período; servem de indicação, não de prova da causa.</p>
      </CardContent></Card>}

      <Card><CardContent className="space-y-2 p-3">
        <Titulo>Meta x produzido {dias > 31 ? "por semana" : "por dia"}</Titulo>
        <ChartContainer config={grafico} className="aspect-auto h-56 w-full min-w-0" data-testid="analise-grafico">
          <BarChart data={evolucao} margin={{ left: 0, right: 8 }}><CartesianGrid vertical={false} /><XAxis dataKey="rotulo" tickLine={false} axisLine={false} minTickGap={12} /><YAxis width={44} tickLine={false} axisLine={false} tickFormatter={v => Number(v).toLocaleString("pt-BR", { notation: "compact" })} /><ChartTooltip content={<ChartTooltipContent />} /><Bar dataKey="meta" fill="var(--color-meta)" radius={3} /><Bar dataKey="boa" fill="var(--color-boa)" radius={3} /></BarChart>
        </ChartContainer>
      </CardContent></Card>

      <Card><CardContent className="space-y-3 p-3">
        <Titulo lado={<div className="flex flex-wrap gap-1" role="tablist" aria-label="Analisar por">{DIMENSOES.map(d => <Button key={d.id} role="tab" aria-selected={por === d.id} size="sm" variant={por === d.id ? "default" : "outline"} className="h-7 px-2 text-xs" onClick={() => mudar({ por: d.id })}>{d.rotulo}</Button>)}</div>}>Planejado x realizado por {DIMENSOES.find(d => d.id === por)!.rotulo.toLowerCase()}</Titulo>
        <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">{grupos.map(g => <LinhaGrupo key={g.chave} g={g} nome={nome(por, g.chave)} comParada={por !== "produto"} encarregado={por === "setor" ? cadastro?.encarregados.get(g.chave) ?? (g.chave === SEM_SETOR ? undefined : "sem encarregado") : por === "maquina" ? cadastro?.encarregados.get(maquinas.find(m => m.id === g.chave)?.setor ?? "") : undefined} />)}</div>
        {por === "setor" && grupos.length === 1 && grupos[0].chave === SEM_SETOR && <p className="text-xs text-muted-foreground">As máquinas ainda não têm setor. Cadastre os setores e informe o de cada máquina em <Link className="underline" to="/vendas-config?tab=maquinas">Máquinas</Link> para comparar os setores.</p>}
      </CardContent></Card>

      <div className="grid gap-3 lg:grid-cols-3">
        <Motivos titulo="Motivos de perda" itens={perdas} valor={qtd} vazio="Nenhuma perda apontada." />
        <Motivos titulo="Motivos de parada" itens={paradas} valor={duracao} vazio="Nenhuma parada registrada." />
        <Motivos titulo="Motivos de falta" itens={faltas} valor={v => `${v} ${v === 1 ? "falta" : "faltas"}`} vazio="Nenhuma falta registrada." nota={filtro.unidadeId || filtro.setor || filtro.maquinaId ? "Faltas são por pessoa e não seguem o filtro de máquina." : undefined} />
      </div>

      {!!pessoas.length && <Card data-testid="analise-pessoas"><CardContent className="space-y-2 p-3">
        <Titulo>Pessoas nos apontamentos</Titulo>
        <p className="text-xs text-muted-foreground">Soma dos apontamentos em que cada pessoa esteve. Quando várias trabalham juntas, a mesma produção conta para todas.</p>
        <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">{pessoas.map(p => <div key={p.operadorId} className="flex min-w-0 flex-wrap items-center gap-2 rounded-md border p-2"><p className="min-w-0 flex-1 truncate text-sm font-medium">{cadastro?.pessoas.find(x => x.id === p.operadorId)?.nome ?? "Funcionário"}</p><Chip tom={TOM[situacaoDe(p.atingido)]}>{p.atingido == null ? "sem meta" : `${Math.round(p.atingido)}% da meta`}</Chip><Chip tom={p.perda ? "aviso" : "bom"}>perda {umaCasa(p.perdaPct)}%</Chip></div>)}</div>
      </CardContent></Card>}
    </>}
  </div>;
}

function LinhaGrupo({ g, nome, comParada, encarregado }: { g: Grupo; nome: string; comParada: boolean; encarregado?: string }) {
  return <div data-testid="analise-grupo" className="min-w-0 space-y-1.5 rounded-xl border bg-card p-3 shadow-sm transition-shadow hover:shadow-md">
    <div className="flex flex-wrap items-center gap-2"><p className="min-w-0 flex-1 truncate text-sm font-semibold">{nome}</p><Chip tom={TOM[g.situacao]}>{g.atingido == null ? "sem meta" : `${Math.round(g.atingido)}% da meta`}</Chip></div>
    {encarregado && <p className="truncate text-xs text-muted-foreground">Encarregado: {encarregado}</p>}
    <Progress value={Math.min(100, g.atingido ?? 0)} className="h-2" />
    <p className="text-sm">Produzido <strong>{qtd(g.boa)}</strong>{g.meta > 0 && <> · meta {qtd(g.meta)}</>}</p>
    <p className="text-xs text-muted-foreground">Perda {qtd(g.perda)} ({umaCasa(g.perdaPct)}%){g.minutos > 0 && <> · trabalhado {duracao(g.minutos)}</>}{comParada && g.paradaMin > 0 && <> · parado {duracao(g.paradaMin)}</>}</p>
  </div>;
}

function Motivos({ titulo, itens, valor, vazio, nota }: { titulo: string; itens: { motivo: string; valor: number; parte: number }[]; valor: (v: number) => string; vazio: string; nota?: string }) {
  return <Card><CardContent className="space-y-2 p-3">
    <Titulo>{titulo}</Titulo>
    {!itens.length && <p className="text-sm text-muted-foreground">{vazio}</p>}
    {itens.slice(0, 6).map(i => <div key={i.motivo} className="min-w-0 space-y-1"><div className="flex items-baseline gap-2 text-sm"><span className="min-w-0 flex-1 break-words">{i.motivo}</span><span className="shrink-0 text-muted-foreground">{valor(i.valor)} · {Math.round(i.parte)}%</span></div><Progress value={i.parte} className="h-1.5" /></div>)}
    {nota && <p className="text-xs text-muted-foreground">{nota}</p>}
  </CardContent></Card>;
}
