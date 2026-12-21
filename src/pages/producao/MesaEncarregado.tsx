import { useEffect, useMemo, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Bot, ClipboardList, Layers, Loader2, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Chip, mensagemErro, sb, Titulo } from "@/components/producao/comum";
import { ConfigProducao } from "@/components/producao/ConfigProducao";
import { FilaProducao } from "@/components/producao/FilaProducao";
import { HorasExtrasProducao } from "@/components/producao/HorasExtrasProducao";
import { MateriaPrimaProducao } from "@/components/producao/MateriaPrimaProducao";
import { OcorrenciasProducao } from "@/components/producao/OcorrenciasProducao";
import { PrevisoesProducao } from "@/components/producao/PrevisoesProducao";
import { ReposicaoProducao } from "@/components/producao/ReposicaoProducao";
import { useDadosProducao } from "@/hooks/useProducao";
import { ajusteAutomatico, hojeIso, montarEntrada } from "@/lib/producao/dadosProducao";
import { ordemAtrasada, planejar } from "@/lib/producao/planejamento";
import { resumoDosSetores } from "@/lib/producao/setoresProducao";

const ABAS = [["fila", "Fila e simulação"], ["ocorrencias", "Faltas e máquinas paradas"], ["previsoes", "Previsões de quebra"], ["horas", "Horas extras"], ["reposicao", "Reposição de estoque"], ["materia", "Matéria-prima"], ["config", "Configuração"]] as const;

/** Supervisor desk: simulate before approving, or let the system manage the plan on its own. */
export default function MesaEncarregado() {
  const { data, isLoading, isError, estabelecimentoId, usuarioId, recarregar } = useDadosProducao();
  const [params, setParams] = useSearchParams(), aba = ABAS.some(a => a[0] === params.get("aba")) ? params.get("aba")! : "fila";
  const hoje = hojeIso();
  const plano = useMemo(() => (data ? planejar(montarEntrada(data, hoje)) : null), [data, hoje]);
  const ajuste = useMemo(() => (data ? ajusteAutomatico(data, hoje) : null), [data, hoje]);
  const { data: decisoes = [] } = useQuery({ queryKey: ["producao", "decisoes", estabelecimentoId], enabled: !!estabelecimentoId, queryFn: async () => {
    const { data: d, error } = await sb.from("producao_decisoes").select("id, resumo, automatico, created_at").eq("estabelecimento_id", estabelecimentoId).order("created_at", { ascending: false }).limit(6);
    if (error) throw error; return d as { id: string; resumo: string; automatico: boolean; created_at: string }[];
  } });

  const aplicarAjuste = async (automatico: boolean) => {
    if (!ajuste) return;
    const { error } = await sb.rpc("producao_aplicar_plano", { p_itens: ajuste.itens, p_tipo: ajuste.remanejadas ? "remanejamento" : ajuste.agrupadas ? "agrupamento" : "prioridade", p_resumo: `${automatico ? "Piloto automático: " : ""}${ajuste.resumo}`, p_automatico: automatico });
    if (error) return toast.error(mensagemErro(error, "Não foi possível aplicar o ajuste do plano"));
    toast.success(`${automatico ? "Piloto automático: " : ""}${ajuste.resumo}`); recarregar();
  };
  // Self-management: whenever the saved plan no longer matches reality (absence, stopped machine), it is rewritten.
  const aplicado = useRef("");
  useEffect(() => {
    if (!data?.config.piloto_automatico || !ajuste?.mudou) return;
    const assinatura = JSON.stringify(ajuste.itens);
    if (aplicado.current === assinatura) return;
    aplicado.current = assinatura; void aplicarAjuste(true);
  }, [data, ajuste]); // eslint-disable-line react-hooks/exhaustive-deps

  const alternarPiloto = async (ligado: boolean) => {
    const { error } = await sb.from("producao_config").upsert({ estabelecimento_id: estabelecimentoId, piloto_automatico: ligado, updated_at: new Date().toISOString() });
    if (error) return toast.error("Não foi possível alterar o piloto automático");
    toast.success(ligado ? "Piloto automático ligado" : "Piloto automático desligado"); recarregar();
  };

  if (isLoading || !estabelecimentoId) return <div className="flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  if (isError || !data || !plano) return <div className="space-y-2 p-6 text-center text-sm"><p>Não foi possível carregar os dados da produção.</p><Button size="sm" variant="outline" onClick={recarregar}>Tentar novamente</Button></div>;
  const atrasadas = plano.ordens.filter(ordemAtrasada).length, faltasHoje = data.faltas.filter(f => f.data === hoje).length;

  return <div className="min-w-0 space-y-3 p-3 sm:p-6" data-testid="mesa-encarregado">
    <header className="flex flex-wrap items-center gap-2">
      <ClipboardList className="h-6 w-6 text-primary" />
      <div className="min-w-0 flex-1"><h1 className="text-xl font-semibold sm:text-2xl">Mesa do Encarregado</h1><p className="text-sm text-muted-foreground">Simule antes de aprovar, informe faltas e máquinas paradas e acompanhe as previsões da produção.</p></div>
      <label className="flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm"><Bot className="h-4 w-4" />Piloto automático<Switch checked={data.config.piloto_automatico} onCheckedChange={alternarPiloto} aria-label="Piloto automático" /></label>
    </header>
    <div className="flex flex-wrap gap-2">
      <Chip>{plano.ordens.length} ordem(ns) na fila</Chip>
      <Chip tom={atrasadas ? "ruim" : "bom"}>{atrasadas ? `${atrasadas} fora do prazo` : "Todas no prazo"}</Chip>
      {!!data.paradas.length && <Chip tom="ruim">{data.paradas.length} máquina(s) parada(s)</Chip>}
      {!!faltasHoje && <Chip tom="aviso">{faltasHoje} falta(s) hoje</Chip>}
      <Button size="sm" variant="outline" className="h-6 px-2 text-xs" asChild><Link to="/producao/apontamento">Apontamento do dia</Link></Button>
      <Button size="sm" variant="outline" className="h-6 px-2 text-xs" asChild><Link to="/producao/metas">Metas x produzido</Link></Button>
      <Button size="sm" variant="outline" className="h-6 px-2 text-xs" asChild><Link to="/producao/tv">Modo TV</Link></Button>
      <Button size="sm" variant="outline" className="h-6 px-2 text-xs" asChild><Link to="/producao/setor">Rotina do setor</Link></Button>
    </div>
    {data.config.piloto_automatico
      ? <p className="rounded-md border border-primary/40 bg-primary/5 p-2 text-sm">Piloto automático ligado: ao registrar uma falta ou máquina parada, o sistema remaneja as ordens, agrupa o que economiza setup sem atrasar ninguém e atualiza as previsões sozinho, enquanto esta tela estiver aberta.</p>
      : ajuste?.remanejadas ? <div className="flex flex-wrap items-center gap-2 rounded-md border border-warning/50 bg-warning/5 p-2 text-sm"><p className="min-w-0 flex-1">{ajuste.remanejadas} ordem(ns) estão em máquina que não pode produzir. Ajuste sugerido: {ajuste.resumo}.</p><Button size="sm" onClick={() => aplicarAjuste(false)}>Aplicar ajuste sugerido</Button></div> : null}

    <section className="space-y-2" aria-label="Setores e encarregados" data-testid="mesa-setores">
      <Titulo lado={<Button size="sm" variant="outline" className="h-6 px-2 text-xs" asChild><Link to="/vendas-config?tab=maquinas">Setores e máquinas</Link></Button>}>Setores e encarregados</Titulo>
      {!(data.setores ?? []).length ? <p className="rounded-md border border-warning/40 bg-warning/5 p-2 text-sm">Nenhum setor cadastrado. Cadastre os setores com seus encarregados e informe o setor de cada máquina.</p>
        : <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{resumoDosSetores(data.maquinas, data.setores ?? [], usuarioId, { paradas: data.paradas, requisicoes: data.requisicoes, ordens: plano.ordens }).map(g => <div key={g.setor?.id ?? "sem"} data-testid="mesa-setor" className={`flex h-full min-w-0 flex-col gap-1.5 rounded-md border p-2 ${g.meu ? "border-primary/50 bg-primary/5" : !g.setor ? "border-warning/40 bg-warning/5" : "bg-card"}`}>
          <div className="flex min-w-0 items-center gap-2"><Layers className="h-4 w-4 shrink-0 text-primary" /><p className="min-w-0 flex-1 truncate text-sm font-semibold">{g.setor?.nome ?? "Máquinas sem setor"}</p>{g.meu && <Chip tom="bom">Meu setor</Chip>}</div>
          {g.setor && <p className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground"><UserRound className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{g.setor.encarregado_nome ?? "Sem encarregado"}</span></p>}
          <p className="break-words text-xs text-muted-foreground">{g.maquinas.map(m => m.nome).join(", ")}</p>
          <div className="flex flex-wrap gap-1"><Chip>{g.ordens} ordem(ns)</Chip>{!!g.paradas && <Chip tom="ruim">{g.paradas} parada(s)</Chip>}{!!g.aConferir && <Chip tom="aviso">{g.aConferir} a conferir</Chip>}</div>
          <div className="mt-auto flex flex-wrap gap-1 pt-1">{g.setor && <Button size="sm" variant="outline" className="h-6 px-2 text-xs" asChild><Link to={`/producao/tv?setor=${g.setor.id}`}>Quadro do setor</Link></Button>}<Button size="sm" variant="outline" className="h-6 px-2 text-xs" asChild><Link to={`/producao/setor?maquina=${g.maquinas[0].id}`}>Rotina</Link></Button></div>
        </div>)}</div>}
    </section>

    <Tabs value={aba} onValueChange={v => setParams(p => { const n = new URLSearchParams(p); n.set("aba", v); return n; }, { replace: true })}>
      <TabsList className="h-auto w-full flex-wrap justify-start gap-1">{ABAS.map(([id, rotulo]) => <TabsTrigger key={id} value={id} className="text-xs sm:text-sm">{rotulo}</TabsTrigger>)}</TabsList>
      <TabsContent value="fila" className="space-y-3">
        <FilaProducao dados={data} hoje={hoje} recarregar={recarregar} />
        {!!decisoes.length && <Card><CardContent className="space-y-1 p-3"><Titulo>Últimas decisões do planejamento</Titulo>
          {decisoes.map(d => <p key={d.id} className="text-xs text-muted-foreground">{new Date(d.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} · {d.automatico ? "automático" : "aprovado"} · {d.resumo}</p>)}</CardContent></Card>}
      </TabsContent>
      <TabsContent value="ocorrencias"><OcorrenciasProducao dados={data} hoje={hoje} recarregar={recarregar} /></TabsContent>
      <TabsContent value="previsoes"><PrevisoesProducao dados={data} hoje={hoje} /></TabsContent>
      <TabsContent value="horas"><HorasExtrasProducao dados={data} hoje={hoje} recarregar={recarregar} /></TabsContent>
      <TabsContent value="reposicao"><ReposicaoProducao dados={data} hoje={hoje} usuarioId={usuarioId} estabelecimentoId={estabelecimentoId} recarregar={recarregar} /></TabsContent>
      <TabsContent value="materia"><MateriaPrimaProducao dados={data} hoje={hoje} recarregar={recarregar} /></TabsContent>
      <TabsContent value="config"><ConfigProducao dados={data} estabelecimentoId={estabelecimentoId} recarregar={recarregar} /></TabsContent>
    </Tabs>
  </div>;
}
