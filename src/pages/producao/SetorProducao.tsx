import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, CircleAlert, ClipboardPen, Factory, ListChecks, PackageCheck, QrCode, Sparkles, Timer, Trash2, Wrench } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { type Bobina } from "@/components/producao/BobinasProducao";
import { Chip, duracao, mensagemErro, nomesDe, sb, SeloMotivo, Titulo, Vazio } from "@/components/producao/comum";
import { ConcluirOrdemDialog } from "@/components/producao/ConcluirOrdemDialog";
import { MateriaPrimaProducao } from "@/components/producao/MateriaPrimaProducao";
import { NovoApontamento } from "@/components/producao/NovoApontamento";
import { OcorrenciasProducao } from "@/components/producao/OcorrenciasProducao";
import { CabecalhoPcp, Carregando, ComoUsar, ErroCarga, EstadoVazio, Indicador } from "@/components/producao/visual";
import { useDadosProducao } from "@/hooks/useProducao";
import { dataBr, qtd } from "@/lib/estoque/contexto";
import { diasDoQuadro, minutosParada, MOTIVOS_PARADA, ordensDaMaquina, quadroProducao, resumoPorMaquina, type SituacaoMateria } from "@/lib/producao/chaoDeFabrica";
import { fichasDe, hojeIso, montarEntrada, type OrdemProducao } from "@/lib/producao/dadosProducao";
import { planejar } from "@/lib/producao/planejamento";
import { maquinasPorSetor, rotuloSetor } from "@/lib/producao/setoresProducao";
import { cn } from "@/lib/utils";

const ABAS = ["hoje", "materia", "maquina", "apontar"] as const;
const MATERIA: Record<SituacaoMateria, { rotulo: string; tom: "bom" | "aviso" | "ruim" | "neutro" }> = {
  conferida: { rotulo: "conferida no local", tom: "bom" }, entregue: { rotulo: "no local, falta conferir", tom: "aviso" }, solicitada: { rotulo: "solicitada, ainda não chegou", tom: "aviso" },
  nao_solicitada: { rotulo: "não solicitada", tom: "neutro" }, sem_saldo: { rotulo: "sem saldo", tom: "ruim" },
};
const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/** Sector routine opened by the QR code of the TV board: one machine, with its plan, raw materials, stops and production notes. */
export default function SetorProducao() {
  const { data: dados, isLoading, isError, estabelecimentoId, usuarioId, recarregar, recarregarAposProducao } = useDadosProducao();
  const [params, setParams] = useSearchParams(), maquinaId = params.get("maquina") ?? "", aba = (ABAS as readonly string[]).includes(params.get("aba") ?? "") ? params.get("aba")! : "hoje";
  const definir = (chave: string, valor: string) => setParams(p => { const n = new URLSearchParams(p); n.set(chave, valor); return n; }, { replace: true });
  const hoje = hojeIso(), [agora, setAgora] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 30000); return () => clearInterval(t); }, []);
  const [excluir, setExcluir] = useState<any | null>(null), [concluir, setConcluir] = useState<OrdemProducao | null>(null);
  const inicioDia = new Date(hoje + "T00:00:00").getTime(), ativa = !!estabelecimentoId && !!maquinaId;

  const { data: apontamentos = [] } = useQuery({ queryKey: ["producao", "apontamentos-setor", estabelecimentoId, maquinaId, hoje], enabled: ativa, queryFn: async () => {
    const { data, error } = await sb.from("producao_apontamentos").select("*").eq("estabelecimento_id", estabelecimentoId).eq("maquina_id", maquinaId).eq("data", hoje).order("created_at", { ascending: false }).limit(200);
    if (error) throw error; return data as any[];
  } });
  const { data: bobinas = [] } = useQuery({ queryKey: ["producao", "bobinas", estabelecimentoId], enabled: ativa, queryFn: async () => {
    const { data, error } = await sb.from("producao_bobinas").select("*, producao_bobina_usos(consumo, perda, data)").eq("estabelecimento_id", estabelecimentoId).or(`retirada_em.is.null,retirada_em.gte.${hoje.slice(0, 8)}01`).order("colocada_em").limit(500);
    if (error) throw error; return data as Bobina[];
  } });
  const { data: paradasHoje = [] } = useQuery({ queryKey: ["producao", "paradas-setor", estabelecimentoId, maquinaId, hoje], enabled: ativa, queryFn: async () => {
    const { data, error } = await sb.from("producao_paradas").select("id, motivo, descricao, inicio, fim").eq("estabelecimento_id", estabelecimentoId).eq("maquina_id", maquinaId).or(`fim.is.null,fim.gte.${new Date(inicioDia).toISOString()}`).order("inicio", { ascending: false }).limit(100);
    if (error) throw error; return data as { id: string; motivo: string; descricao: string | null; inicio: string; fim: string | null }[];
  } });
  const { data: limpezas = [] } = useQuery({ queryKey: ["producao", "limpezas-setor", estabelecimentoId, maquinaId, hoje], enabled: ativa, queryFn: async () => {
    const { data, error } = await sb.from("producao_limpezas").select("concluida_em").eq("estabelecimento_id", estabelecimentoId).eq("maquina_id", maquinaId).eq("data", hoje).order("concluida_em", { ascending: false }).limit(1);
    if (error) throw error; return data as { concluida_em: string }[];
  } });

  const nomes = useMemo(() => (dados ? nomesDe(dados) : null), [dados]);
  const plano = useMemo(() => (dados ? planejar(montarEntrada(dados, hoje)) : null), [dados, hoje]);
  const dias = useMemo(() => diasDoQuadro(hoje, dados?.config.dias_semana ?? [1, 2, 3, 4, 5], 4, dados?.diasCalendario), [hoje, dados]);
  const quadro = useMemo(() => (plano && dados ? quadroProducao(plano.ordens, dados.requisicoes, dias)[maquinaId] ?? {} : {}), [plano, dados, dias, maquinaId]);

  if (isLoading || !estabelecimentoId) return <Carregando />;
  if (isError || !dados || !nomes || !plano) return <div className="p-3 sm:p-6"><ErroCarga aoTentar={recarregar} /></div>;

  const maquina = dados.maquinas.find(m => m.id === maquinaId);
  if (!maquina) return <div className="min-w-0 space-y-3 p-3 sm:p-6" data-testid="setor-escolher">
    <CabecalhoPcp tela="setor" icone={QrCode} titulo="Rotina do Setor" descricao={maquinaId ? "A máquina deste QR code não está ativa neste estabelecimento. Escolha outra abaixo." : "Escolha a máquina para ver o que fazer hoje, conferir a matéria-prima e apontar a produção. No quadro da TV, basta ler o QR code da máquina."} />
    <ComoUsar id="setor" passos={[
      { titulo: "Escolha a máquina", texto: "Toque na máquina do seu setor ou leia o QR code dela no Modo TV." },
      { titulo: "Siga o próximo passo", texto: "A tela diz o que fazer agora: conferir matéria-prima, liberar a máquina ou apontar." },
      { titulo: "Registre os imprevistos", texto: "Máquina parada, falta de funcionário e limpeza ficam em Máquina e equipe." },
      { titulo: "Aponte a produção", texto: "No fim do turno, informe o produzido, a perda e quem trabalhou." },
    ]} />
    {!dados.maquinas.length ? <EstadoVazio icone={Factory} titulo="Nenhuma máquina ativa cadastrada" acao={<Button size="sm" asChild><Link to="/vendas-config?tab=maquinas">Cadastrar máquinas e setores</Link></Button>}>A rotina é feita por máquina. Cadastre as máquinas e o setor de cada uma.</EstadoVazio> : maquinasPorSetor(dados.maquinas, dados.setores ?? [], usuarioId).map(g => <section key={g.setor?.id ?? "sem"} className="space-y-2" data-testid="setor-grupo"><div className="flex flex-wrap items-center gap-2"><h2 className="text-sm font-semibold">{g.setor?.nome ?? "Máquinas sem setor"}</h2>{g.meu && <Chip tom="bom">Meu setor</Chip>}{g.setor && <span className="text-xs text-muted-foreground">{g.setor.encarregado_nome ? `Encarregado: ${g.setor.encarregado_nome}` : "sem encarregado"}{nomes.unidade(g.setor.unidade_id) && ` · ${nomes.unidade(g.setor.unidade_id)}`}</span>}</div><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{g.maquinas.map(m => <Button key={m.id} variant="outline" data-testid="setor-opcao-maquina" className="h-auto justify-start gap-3 whitespace-normal rounded-xl py-3 text-left shadow-sm hover:border-primary/50" onClick={() => definir("maquina", m.id)}><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary"><Factory className="h-4 w-4" /></span><span className="min-w-0 flex-1">{m.nome}{nomes.unidade(m.unidade_id) && <span className="block text-xs text-muted-foreground">{nomes.unidade(m.unidade_id)}</span>}</span>{dados.paradas.some(p => p.maquina_id === m.id) && <Chip tom="ruim">Parada</Chip>}</Button>)}</div></section>)}
  </div>;

  const doSetor = maquina.setor_id ? dados.maquinas.filter(m => m.setor_id === maquina.setor_id) : [];
  const parada = dados.paradas.find(p => p.maquina_id === maquina.id), parado = paradasHoje.reduce((t, p) => t + minutosParada(p, inicioDia, agora), 0);
  const meta = resumoPorMaquina(apontamentos.map(a => ({ maquinaId: a.maquina_id, boa: Number(a.quantidade_boa), perda: Number(a.quantidade_perda), meta: a.meta_quantidade == null ? null : Number(a.meta_quantidade), operadores: a.operadores ?? [], motivoPerda: a.motivo_perda })))[0];
  const abertas = ordensDaMaquina(dados.ordens, fichasDe(dados), maquina.id);
  const pendencias = dados.requisicoes.filter(q => q.maquina_id === maquina.id && q.status !== "conferida").length;
  const planejadoHoje = (quadro[hoje] ?? []).length;
  /** The one thing the sector should do now, in the order the shop floor needs it. */
  const proximo = parada || maquina.em_manutencao ? { aba: "maquina", tom: "ruim" as const, icone: Wrench, titulo: "A máquina está parada", texto: "Quando voltar a funcionar, toque aqui e informe em Máquina e equipe." }
    : pendencias ? { aba: "materia", tom: "aviso" as const, icone: PackageCheck, titulo: `Confira ${pendencias} matéria(s)-prima(s) no local`, texto: "A ordem só pode começar depois da conferência." }
    : !meta && (planejadoHoje || abertas.length) ? { aba: "apontar", tom: "primario" as const, icone: ClipboardPen, titulo: "Aponte a produção de hoje", texto: "Ainda não há apontamento desta máquina hoje. Informe o produzido, a perda e quem trabalhou." }
    : meta ? { aba: "apontar", tom: "bom" as const, icone: CheckCircle2, titulo: "Produção de hoje apontada", texto: "Se a ordem terminou, conclua para o produto entrar no estoque. Você também pode lançar outro apontamento." }
    : { aba: "hoje", tom: "bom" as const, icone: ListChecks, titulo: "Nada pendente agora", texto: "Não há ordem planejada para esta máquina hoje. Veja o que está planejado para os próximos dias." };
  const limpar = async () => { const { error } = await sb.from("producao_limpezas").insert({ maquina_id: maquina.id, minutos_previstos: maquina.limpeza_minutos }); if (error) return toast.error("Não foi possível registrar a limpeza"); toast.success("Limpeza do setor registrada"); recarregar(); };

  return <div className="min-w-0 space-y-3 p-3 sm:p-6" data-testid="setor-producao">
    <CabecalhoPcp tela="setor" icone={Factory} titulo={maquina.nome} descricao={<span data-testid="setor-da-maquina">{rotuloSetor(nomes.setor(maquina.id))}{nomes.unidade(maquina.unidade_id) && ` · ${nomes.unidade(maquina.unidade_id)}`} · {dataBr(hoje)}</span>}
      acoes={<Button size="sm" variant="outline" className="w-full sm:w-auto" onClick={() => setParams(p => { const n = new URLSearchParams(p); n.delete("maquina"); n.delete("aba"); return n; }, { replace: true })}>Trocar máquina</Button>}>
      {doSetor.length > 1 && <div className="flex flex-wrap items-center gap-1 border-t px-3 py-2" data-testid="setor-maquinas"><span className="text-xs text-muted-foreground">Máquinas do setor:</span>{doSetor.map(m => <Button key={m.id} size="sm" variant={m.id === maquina.id ? "default" : "outline"} className="h-7 px-2 text-xs" onClick={() => definir("maquina", m.id)}>{m.nome}{dados.paradas.some(p => p.maquina_id === m.id) && " · parada"}</Button>)}</div>}
    </CabecalhoPcp>

    <button type="button" onClick={() => definir("aba", proximo.aba)} data-testid="setor-proximo-passo" className={cn("flex w-full min-w-0 items-center gap-3 rounded-xl border p-3 text-left shadow-sm transition hover:shadow-md", { ruim: "border-destructive/50 bg-destructive/5", aviso: "border-warning/50 bg-warning/5", primario: "border-primary/50 bg-primary/5", bom: "border-success/40 bg-success/5" }[proximo.tom])}>
      <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full", { ruim: "bg-destructive/15 text-destructive", aviso: "bg-warning/15 text-warning", primario: "bg-primary/15 text-primary", bom: "bg-success/15 text-success" }[proximo.tom])}><proximo.icone className="h-5 w-5" /></span>
      <span className="min-w-0 flex-1"><span className="block text-xs font-medium uppercase tracking-wide text-muted-foreground">Próximo passo</span><span className="block break-words text-sm font-semibold sm:text-base">{proximo.titulo}</span><span className="block break-words text-xs text-muted-foreground sm:text-sm">{proximo.texto}</span></span>
      <ArrowRight className="h-5 w-5 shrink-0 text-muted-foreground" />
    </button>

    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4" data-testid="setor-resumo">
      <Indicador icone={Wrench} rotulo="Máquina" valor={parada || maquina.em_manutencao ? "Parada" : "Disponível"} detalhe={parada ? `desde ${hora(parada.inicio)} · ${MOTIVOS_PARADA.find(x => x.id === parada.motivo)?.rotulo ?? parada.motivo}` : maquina.em_manutencao ? "em manutenção" : undefined} tom={parada || maquina.em_manutencao ? "ruim" : "bom"} aoClicar={() => definir("aba", "maquina")} />
      <Indicador icone={Timer} rotulo="Parada hoje" valor={parado > 0 ? duracao(parado) : "nenhuma"} tom={parado > 0 ? "aviso" : "neutro"} aoClicar={() => definir("aba", "maquina")} />
      <Indicador icone={PackageCheck} rotulo="Matéria-prima" valor={pendencias ? `${pendencias} a conferir` : "sem pendência"} tom={pendencias ? "aviso" : "bom"} aoClicar={() => definir("aba", "materia")} />
      <Indicador icone={ClipboardPen} rotulo="Produzido hoje" valor={meta ? qtd(meta.boa) : "sem apontamento"} detalhe={meta ? `perda ${qtd(meta.perda)}` : undefined} tom={meta ? "primario" : "neutro"} aoClicar={() => definir("aba", "apontar")} />
    </div>

    <Tabs value={aba} onValueChange={v => definir("aba", v)}>
      <TabsList className="grid h-auto w-full grid-cols-2 gap-1 p-1 sm:grid-cols-4"><TabsTrigger value="hoje" className="gap-1.5 py-2"><ListChecks className="h-4 w-4 shrink-0" />O que fazer</TabsTrigger><TabsTrigger value="materia" className="gap-1.5 py-2"><PackageCheck className="h-4 w-4 shrink-0" />Matéria-prima{!!pendencias && <span className="rounded-full bg-warning/20 px-1.5 text-[11px] font-semibold text-warning">{pendencias}</span>}</TabsTrigger><TabsTrigger value="maquina" className="gap-1.5 py-2"><Wrench className="h-4 w-4 shrink-0" />Máquina e equipe</TabsTrigger><TabsTrigger value="apontar" className="gap-1.5 py-2"><ClipboardPen className="h-4 w-4 shrink-0" />Apontar produção</TabsTrigger></TabsList>

      <TabsContent value="hoje" className="space-y-3">
        <Card><CardContent className="space-y-2 p-3" data-testid="setor-meta"><Titulo>Meta de hoje</Titulo>
          {meta ? <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><Progress value={Math.min(100, meta.atingido ?? 0)} className="h-2 min-w-24 flex-1 basis-40" /><span className="text-sm">Produzido <strong>{qtd(meta.boa)}</strong>{meta.meta > 0 && <> de {qtd(meta.meta)} ({Math.round(meta.atingido ?? 0)}%)</>}</span><span className={cn("text-sm", meta.perda > 0 && "text-destructive")}>Perda {qtd(meta.perda)} ({meta.percentualPerda.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%)</span></div> : <p className="text-sm text-muted-foreground">Ainda sem apontamento hoje.</p>}
        </CardContent></Card>
        {dias.map((dia, i) => { const itens = quadro[dia] ?? []; return <Card key={dia} className={cn(dia === hoje && "border-primary/60")} data-testid="setor-dia"><CardContent className="space-y-2 p-3">
          <Titulo>{i === 0 ? "Hoje" : i === 1 ? "Próximo dia de trabalho" : "Planejado"} · {dataBr(dia)}</Titulo>
          {!itens.length && <p className="text-sm text-muted-foreground">Nada planejado para esta máquina.</p>}
          {itens.map(it => { const o = dados.ordens.find(x => x.id === it.ordemId); return <div key={it.ordemId + it.etapa} className="space-y-1 rounded-md border p-2" data-testid="setor-ordem">
            <p className="text-sm font-medium">OP nº {it.numero} · {nomes.produto(it.produtoId)}</p>
            {o && <SeloMotivo ordem={o} dados={dados} />}
            {o && <p className="text-xs text-muted-foreground">Falta produzir {qtd(Math.max(0, Number(o.quantidade) - Number(o.quantidade_produzida)))} · {it.etapa} · {it.inicio === it.fim ? "começa e termina neste dia" : `de ${dataBr(it.inicio)} a ${dataBr(it.fim)}`}</p>}
            <div className="flex flex-wrap gap-1">
              {it.atrasoDias > 0 && <Chip tom="ruim"><CircleAlert className="mr-1 h-3 w-3" />Termina {it.atrasoDias} dia(s) depois do prazo</Chip>}
              {it.materiais.map(mp => <Chip key={mp.produtoId} tom={MATERIA[mp.situacao].tom}>{nomes.produto(mp.produtoId)} ({qtd(mp.quantidade)} {mp.unidade}): {MATERIA[mp.situacao].rotulo}{mp.situacao === "sem_saldo" && mp.ate ? ` até ${dataBr(mp.ate)}` : ""}</Chip>)}
            </div>
          </div>; })}
        </CardContent></Card>; })}
      </TabsContent>

      <TabsContent value="materia"><MateriaPrimaProducao dados={dados} hoje={hoje} recarregar={recarregar} maquinaId={maquina.id} /></TabsContent>

      <TabsContent value="maquina" className="space-y-3">
        <OcorrenciasProducao dados={dados} hoje={hoje} recarregar={recarregar} maquinaId={maquina.id} />
        <div className="grid gap-3 lg:grid-cols-2">
          <Card><CardContent className="space-y-2 p-3" data-testid="setor-paradas"><Titulo lado={<Chip tom={parado > 0 ? "aviso" : "neutro"}>Total {duracao(parado)}</Chip>}><Timer className="mr-1 inline h-4 w-4" />Tempo de parada hoje</Titulo>
            {!paradasHoje.length ? <Vazio>Nenhuma parada hoje.</Vazio> : paradasHoje.map(p => <p key={p.id} className="rounded-md border p-2 text-sm"><strong>{MOTIVOS_PARADA.find(m => m.id === p.motivo)?.rotulo ?? p.motivo}</strong>{p.descricao && ` · ${p.descricao}`}<span className="block text-xs text-muted-foreground">{new Date(p.inicio).getTime() < inicioDia ? `desde ${new Date(p.inicio).toLocaleDateString("pt-BR")}` : `das ${hora(p.inicio)}`} {p.fim ? `até ${hora(p.fim)}` : "· ainda parada"} · {duracao(minutosParada(p, inicioDia, agora))} hoje</span></p>)}
          </CardContent></Card>
          {maquina.limpeza_minutos > 0 && <Card><CardContent className="space-y-2 p-3" data-testid="setor-limpeza"><Titulo><Sparkles className="mr-1 inline h-4 w-4" />Limpeza do setor</Titulo>
            <p className="text-sm">{maquina.limpeza_minutos} min {maquina.limpeza_quando === "fim_dia" ? "ao fim do dia" : maquina.limpeza_quando === "troca_produto" ? "ao trocar de produto" : "ao fim de cada ordem"}<span className="block text-xs text-muted-foreground">{limpezas[0] ? `Última limpeza hoje às ${hora(limpezas[0].concluida_em)}` : "Nenhuma limpeza registrada hoje"}</span></p>
            <div className="flex justify-end"><Button size="sm" variant="outline" onClick={limpar}>Limpeza concluída</Button></div>
          </CardContent></Card>}
        </div>
      </TabsContent>

      <TabsContent value="apontar" className="space-y-3">
        <div className="grid gap-3 lg:grid-cols-2">
          <NovoApontamento dados={dados} dia={hoje} bobinas={bobinas} recarregar={recarregarAposProducao} maquinaId={maquina.id} linkConferencia={`/producao/setor?maquina=${maquina.id}&aba=materia`} />
          <div className="space-y-3">
            <Card><CardContent className="space-y-2 p-3"><Titulo>Apontamentos de hoje nesta máquina</Titulo>
              {!apontamentos.length ? <Vazio>Nenhum apontamento hoje.</Vazio> : apontamentos.map(a => { const o = dados.ordens.find(x => x.id === a.ordem_id); return <div key={a.id} className="flex flex-wrap items-start gap-2 rounded-md border p-2" data-testid="apontamento">
                <p className="min-w-0 flex-1 text-sm">{o ? `OP nº ${o.numero} · ${nomes.produto(o.produto_id)}` : "Ordem já concluída"}<span className="block text-xs text-muted-foreground">Produzido {qtd(a.quantidade_boa)}{a.meta_quantidade != null && ` de ${qtd(a.meta_quantidade)} da meta`} · perda {qtd(a.quantidade_perda)}{a.motivo_perda && ` (${a.motivo_perda})`}{(a.operadores ?? []).length > 0 && ` · ${a.operadores.map((p: string) => nomes.pessoa(p)).join(", ")}`}{a.observacoes && ` · ${a.observacoes}`}</span></p>
                {o && <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Excluir apontamento" onClick={() => setExcluir(a)}><Trash2 className="h-4 w-4" /></Button>}
              </div>; })}
            </CardContent></Card>
            <Card><CardContent className="space-y-2 p-3"><Titulo>Ordens desta máquina</Titulo>
              {!abertas.length ? <Vazio>Nenhuma ordem aberta para esta máquina.</Vazio> : abertas.map(o => <div key={o.id} className="space-y-1 rounded-md border p-2" data-testid="ordem-aberta">
                <div className="flex flex-wrap items-center gap-2"><p className="min-w-0 flex-1 text-sm font-medium">OP nº {o.numero} · {nomes.produto(o.produto_id)}</p><Chip tom={o.status === "em_producao" ? "bom" : "neutro"}>{o.status === "em_producao" ? "Em produção" : "Aberta"}</Chip></div>
                <div className="flex flex-wrap items-center gap-2"><p className="min-w-0 flex-1 text-xs text-muted-foreground">Produzido {qtd(o.quantidade_produzida)} de {qtd(o.quantidade)} · perda {qtd(o.quantidade_perda)}</p>
                  {Number(o.quantidade_produzida) > 0 && <Button size="sm" variant="outline" onClick={() => setConcluir(o)}><CheckCircle2 className="mr-1 h-3.5 w-3.5" />Concluir ordem</Button>}</div>
              </div>)}
              <p className="text-xs text-muted-foreground">Bobinas em máquina e apontamento de outros dias ficam em <Link className="underline" to="/producao/encarregado?aba=rotina&ver=historico&bobinas=1">Rotina do Dia → Apontamento</Link>.</p>
            </CardContent></Card>
          </div>
        </div>
      </TabsContent>
    </Tabs>
    <ConcluirOrdemDialog ordem={concluir} dados={dados} aoFechar={() => setConcluir(null)} recarregar={recarregarAposProducao} />
    <DeleteConfirmDialog open={!!excluir} onOpenChange={a => !a && setExcluir(null)} itemName="apontamento de produção"
      onConfirm={async () => { const { error } = await sb.from("producao_apontamentos").delete().eq("id", excluir.id); setExcluir(null); if (error) return toast.error(mensagemErro(error, "Não foi possível excluir")); void recarregarAposProducao(); }} />
  </div>;
}
