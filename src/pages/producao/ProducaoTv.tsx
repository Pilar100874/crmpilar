import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { Link } from "react-router-dom";
import { CalendarCheck2, CheckCircle2, CircleAlert, Loader2, LockKeyhole, Maximize2, Minimize2, PackageX, Tv } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Chip, nomesDe, sb } from "@/components/producao/comum";
import { Carregando, ErroCarga, EstadoVazio, FluxoPcp } from "@/components/producao/visual";
import { pendenciasDoDia } from "@/lib/producao/liberacaoRotina";
import { usePlanejamentoAutomatico } from "@/hooks/usePlanejamentoAutomatico";
import { useDadosProducao } from "@/hooks/useProducao";
import { dataBr, qtd } from "@/lib/estoque/contexto";
import { diasDoQuadro, MOTIVOS_PARADA, quadroProducao, resumoPorMaquina, type SituacaoMateria } from "@/lib/producao/chaoDeFabrica";
import { hojeIso, montarEntrada } from "@/lib/producao/dadosProducao";
import { planejar } from "@/lib/producao/planejamento";
import { fechamentoDoDia, lerItensAprovados } from "@/lib/producao/rotinaDoDia";
import { alertasTv } from "@/lib/producao/alertasTv";
import { lerFicha } from "@/lib/producao/fichaProducao";
import { maquinasPorSetor, rotuloSetor } from "@/lib/producao/setoresProducao";
import { cn } from "@/lib/utils";

const MATERIA: Record<SituacaoMateria, { rotulo: string; tom: "bom" | "aviso" | "ruim" | "neutro" }> = {
  conferida: { rotulo: "conferida no local", tom: "bom" }, entregue: { rotulo: "no local, falta conferir", tom: "aviso" }, solicitada: { rotulo: "solicitada, ainda não chegou", tom: "aviso" },
  nao_solicitada: { rotulo: "não solicitada", tom: "neutro" }, sem_saldo: { rotulo: "sem saldo", tom: "ruim" },
};
const SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const nomeDoDia = (dia: string, hoje: string, i: number) => (dia === hoje ? "Hoje" : i === 1 ? `Amanhã · ${SEMANA[new Date(dia + "T00:00:00Z").getUTCDay()]}` : SEMANA[new Date(dia + "T00:00:00Z").getUTCDay()]);

/** Shop-floor board: read-only, refreshed by itself, one block per machine with today and the next working days. */
export default function ProducaoTv() {
  const { data: dados, isLoading, isError, estabelecimentoId, recarregar } = useDadosProducao();
  const [params, setParams] = useSearchParams(), unidade = params.get("unidade") ?? "todas", setor = params.get("setor") ?? "todas", maquina = params.get("maquina") ?? "todas";
  const definir = (chave: string, valor: string) => setParams(p => { const n = new URLSearchParams(p); if (valor === "todas") n.delete(chave); else n.set(chave, valor); if (chave === "unidade") n.delete("setor"); if (chave !== "maquina") n.delete("maquina"); return n; }, { replace: true });
  const [agora, setAgora] = useState(() => new Date()), [cheia, setCheia] = useState(false), quadroRef = useRef<HTMLDivElement>(null);
  useEffect(() => { const t = setInterval(() => setAgora(new Date()), 30000); const f = () => setCheia(document.fullscreenElement === quadroRef.current); document.addEventListener("fullscreenchange", f); return () => { clearInterval(t); document.removeEventListener("fullscreenchange", f); }; }, []);
  const hoje = hojeIso();
  usePlanejamentoAutomatico(dados, hoje, estabelecimentoId, recarregar);
  const { data: apontamentos = [] } = useQuery({ queryKey: ["producao", "apontamentos", estabelecimentoId, hoje, "tv"], enabled: !!estabelecimentoId, refetchInterval: 60000, queryFn: async () => {
    const { data, error } = await sb.from("producao_apontamentos").select("ordem_id, maquina_id, quantidade_boa, quantidade_perda, motivo_perda, meta_quantidade, operadores").eq("estabelecimento_id", estabelecimentoId).eq("data", hoje).limit(1000);
    if (error) throw error; return data as any[];
  } });
  const nomes = useMemo(() => (dados ? nomesDe(dados) : null), [dados]);
  const plano = useMemo(() => (dados ? planejar(montarEntrada(dados, hoje)) : null), [dados, hoje]);
  const dias = useMemo(() => diasDoQuadro(hoje, dados?.config.dias_semana ?? [1, 2, 3, 4, 5], 4), [hoje, dados]);
  const quadro = useMemo(() => (plano && dados ? quadroProducao(plano.ordens, dados.requisicoes, dias) : {}), [plano, dados, dias]);
  const metas = useMemo(() => new Map(resumoPorMaquina(apontamentos.map(a => ({ maquinaId: a.maquina_id, boa: Number(a.quantidade_boa), perda: Number(a.quantidade_perda), meta: a.meta_quantidade == null ? null : Number(a.meta_quantidade), operadores: a.operadores ?? [], motivoPerda: a.motivo_perda }))).map(r => [r.maquinaId, r])), [apontamentos]);

  // Today's sequence only goes on the board after the supervisor approved it in the day routine.
  const aprovacao = useMemo(() => (dados?.diasAprovados ?? []).find(a => a.data === hoje), [dados, hoje]);
  const aprovados = useMemo(() => lerItensAprovados(aprovacao?.itens), [aprovacao]);
  const pendencias = useMemo(() => (dados && !aprovacao ? pendenciasDoDia(dados, hoje, hoje) : null), [dados, aprovacao, hoje]);
  const fechamento = useMemo(() => fechamentoDoDia(aprovados, apontamentos), [aprovados, apontamentos]);

  if (isLoading || !estabelecimentoId) return <Carregando />;
  if (isError || !dados || !nomes || !plano) return <div className="p-3 sm:p-6"><ErroCarga>Não foi possível carregar o quadro da produção.</ErroCarga></div>;

  const unidades = dados.unidades.filter(u => dados.maquinas.some(m => m.unidade_id === u.id));
  const setores = (dados.setores ?? []).filter(s => (unidade === "todas" || s.unidade_id === unidade) && dados.maquinas.some(m => m.setor_id === s.id));
  const daUnidade = maquinasPorSetor(dados.maquinas.filter(m => (unidade === "todas" || m.unidade_id === unidade) && (setor === "todas" || m.setor_id === setor)), dados.setores ?? []).flatMap(g => g.maquinas), maquinas = daUnidade.filter(m => maquina === "todas" || m.id === maquina);
  const ordem = (id: string) => dados.ordens.find(o => o.id === id);
  const avisos = alertasTv(dados, plano.ordens, hoje).filter(a => {
    if (unidade === "todas" && setor === "todas" && maquina === "todas") return true;
    const p = plano.ordens.find(o => o.id === a.ordem.id)!;
    const candidatas = p.etapas.length ? p.etapas.map(e => e.maquinaId) : a.ordem.maquina_id ? [a.ordem.maquina_id] : lerFicha(dados.produzidos.find(x => x.id === a.ordem.produto_id)?.ficha_producao).etapas.flatMap(e => e.opcoes.map(o => o.maquina_id));
    return maquinas.some(m => candidatas.includes(m.id));
  });
  const agendados = avisos.filter(a => a.entrega), impedidos = avisos.filter(a => a.impedimentos.length || a.atrasoDias > 0);
  const problemasMaquinas = maquinas.filter(m => m.em_manutencao || dados.paradas.some(p => p.maquina_id === m.id) || (dados.habilitados.some(h => h.maquina_id === m.id) && dados.habilitados.filter(h => h.maquina_id === m.id).every(h => dados.faltas.some(f => f.funcionario_id === h.usuario_id && f.data === hoje))));
  const alternar = () => (document.fullscreenElement ? document.exitFullscreen() : quadroRef.current?.requestFullscreen())?.catch(() => undefined);

  return <div ref={quadroRef} className="min-h-full min-w-0 space-y-3 overflow-y-auto bg-background p-3 sm:p-5" data-testid="producao-tv">
    <header className="overflow-hidden rounded-xl border bg-gradient-to-br from-primary/10 via-card to-card shadow-sm">
     <div className="flex flex-wrap items-center gap-2 p-3 sm:gap-3 sm:p-4">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary sm:h-12 sm:w-12"><Tv className="h-5 w-5 sm:h-6 sm:w-6" /></span>
      <div className="min-w-0 flex-1 basis-56"><h1 className="text-xl font-semibold sm:text-3xl">Produção — {setor !== "todas" && nomes ? `setor ${setores.find(s => s.id === setor)?.nome ?? ""}` : "quadro do setor"}</h1><p className="text-sm text-muted-foreground sm:text-base">{agora.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })} · {agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} · atualiza sozinho a cada minuto</p></div>
      {!cheia && unidades.length > 1 && <Select value={unidade} onValueChange={v => definir("unidade", v)}><SelectTrigger className="h-9 w-full sm:w-48" aria-label="Unidade"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todas">Todas as unidades</SelectItem>{unidades.map(u => <SelectItem key={u.id} value={u.id}>{u.nome}</SelectItem>)}</SelectContent></Select>}
      {!cheia && !!setores.length && <Select value={setor} onValueChange={v => definir("setor", v)}><SelectTrigger className="h-9 w-full sm:w-48" aria-label="Setor"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todas">Todos os setores</SelectItem>{setores.map(s => <SelectItem key={s.id} value={s.id}>{s.nome}{unidade === "todas" && unidades.length > 1 ? ` · ${nomes.unidade(s.unidade_id)}` : ""}</SelectItem>)}</SelectContent></Select>}
      {!cheia && <Select value={maquina} onValueChange={v => definir("maquina", v)}><SelectTrigger className="h-9 w-full sm:w-52" aria-label="Máquina"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todas">Todas as máquinas</SelectItem>{daUnidade.map(m => <SelectItem key={m.id} value={m.id}>{m.nome}</SelectItem>)}</SelectContent></Select>}
      <Button variant="outline" className="h-9 w-full sm:w-auto" onClick={alternar}>{cheia ? <Minimize2 className="mr-1 h-4 w-4" /> : <Maximize2 className="mr-1 h-4 w-4" />}{cheia ? "Sair da tela cheia" : "Tela cheia"}</Button>
     </div>
     <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t bg-muted/30 px-3 py-1.5 text-xs text-muted-foreground" data-testid="tv-legenda">
       <span className="font-medium text-foreground">Como ler:</span>
       <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-success" />pronto / dentro do previsto</span>
       <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-warning" />pede atenção</span>
       <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-destructive" />impede ou atrasa</span>
       <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-primary" />hoje / entrega programada</span>
       <span>· Leia o QR code da máquina com o celular para lançar a rotina do setor.</span>
     </div>
     {!cheia && <FluxoPcp atual="tv" />}
    </header>

    <div className={cn("flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 text-sm sm:text-base", aprovacao ? "border-success/40 bg-success/5" : "border-warning/50 bg-warning/10")} data-testid="tv-aprovacao">
      {aprovacao ? <><CheckCircle2 className="h-5 w-5 shrink-0 text-success" /><p className="min-w-0 flex-1 basis-56"><strong>{aprovacao.automatico ? "Sequência de hoje liberada automaticamente" : "Sequência de hoje aprovada"}</strong>{!aprovacao.automatico && aprovacao.aprovador ? ` por ${aprovacao.aprovador}` : ""} às {new Date(aprovacao.aprovado_em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}. Ao terminar cada serviço, aponte a produção e a perda.</p></>
        : <><CircleAlert className="h-5 w-5 shrink-0 text-warning" /><p className="min-w-0 flex-1 basis-56">{pendencias && !pendencias.liberavel ? <><strong>Produção de hoje ainda não liberada.</strong> O encarregado precisa {[pendencias.equipe.length ? `completar a equipe de ${pendencias.equipe.length} serviço(s)` : "", pendencias.tempoLivre.length ? `definir o que ${pendencias.tempoLivre.length} funcionário(s) com tempo livre vão fazer` : ""].filter(Boolean).join(" e ")} na Rotina do Dia; o que aparece abaixo é só o planejamento atual.</> : <><strong>O sistema está preparando a sequência de hoje.</strong> Ela é liberada sozinha assim que houver serviço planejado; o que aparece abaixo já é o planejamento atual.</>}</p>{!cheia && <Button size="sm" variant="outline" asChild><Link to="/producao/encarregado?aba=rotina">Abrir a rotina do dia</Link></Button>}</>}
    </div>

    <section className="space-y-3 rounded-xl border bg-card p-3 shadow-sm sm:p-4" aria-label="Atenção do encarregado" data-testid="tv-alertas">
      <div className="flex flex-wrap items-center gap-2"><CircleAlert className="h-5 w-5 text-primary" /><h2 className="text-lg font-semibold sm:text-xl">Atenção do encarregado</h2><span className="text-sm text-muted-foreground">Agendamentos e pendências da seleção · inclusive ordens sem previsão</span></div>
      <div className="grid grid-cols-3 gap-2 [&_p]:text-xs sm:[&_p]:text-sm">
        <div className="rounded-md border border-primary/30 bg-primary/5 p-3"><CalendarCheck2 className="mb-1 h-5 w-5 text-primary" /><strong className="text-2xl">{agendados.length}</strong><p className="text-sm">Entregas programadas · posição travada</p></div>
        <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3"><PackageX className="mb-1 h-5 w-5 text-destructive" /><strong className="text-2xl">{impedidos.length}</strong><p className="text-sm">Ordens com pendência ou risco de prazo</p></div>
        <div className="rounded-md border border-warning/30 bg-warning/5 p-3"><CircleAlert className="mb-1 h-5 w-5 text-warning" /><strong className="text-2xl">{problemasMaquinas.length}</strong><p className="text-sm">Máquinas paradas ou sem operador hoje</p></div>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="min-w-0 space-y-2" data-testid="tv-agendamentos"><h3 className="flex items-center gap-2 font-semibold text-primary"><CalendarCheck2 className="h-4 w-4" />Entregas já programadas</h3>
          {!agendados.length && <p className="text-sm text-muted-foreground">Nenhuma entrega programada nesta seleção.</p>}
          {agendados.map(a => <div key={a.ordem.id} className="space-y-1 rounded-md border border-primary/30 bg-primary/5 p-2 text-sm"><p className="font-semibold">OP nº {a.ordem.numero} · {nomes.produto(a.ordem.produto_id)}</p><p>{nomes.motivo(a.ordem)}</p><p className="font-semibold">Entrega: {dataBr(a.entrega)} · posição travada</p><p>Produção prevista: {a.previsao ? dataBr(a.previsao) : "sem previsão"}</p>{(a.atrasoDias > 0 || !a.previsao) && <p className="font-medium text-destructive">{a.previsao ? "Risco de não cumprir a entrega: previsão após o prazo." : "Entrega marcada, mas produção ainda sem previsão."}</p>}</div>)}
        </div>
        <div className="min-w-0 space-y-2" data-testid="tv-impedimentos"><h3 className="flex items-center gap-2 font-semibold text-destructive"><PackageX className="h-4 w-4" />Resolver antes de produzir / risco de prazo</h3>
          {!impedidos.length && !problemasMaquinas.length && <p className="text-sm text-muted-foreground">Nenhuma pendência identificada nos dados carregados. O início continua sujeito à conferência.</p>}
          {problemasMaquinas.map(m => { const parada = dados.paradas.find(p => p.maquina_id === m.id); return <div key={m.id} className="rounded-md border border-destructive/30 bg-destructive/5 p-2 text-sm"><p className="font-semibold">{m.nome} · {parada || m.em_manutencao ? "máquina parada" : "sem operador hoje"}</p>{parada && <p>{MOTIVOS_PARADA.find(x => x.id === parada.motivo)?.rotulo ?? parada.motivo}{parada.descricao ? ` · ${parada.descricao}` : ""} · {parada.previsao_retorno ? `retorno previsto ${dataBr(parada.previsao_retorno.slice(0, 10))}` : "sem previsão de retorno"}</p>}<p>Conferir disponibilidade e remanejamento antes de iniciar.</p></div>; })}
          {impedidos.map(a => <div key={a.ordem.id} className="space-y-1 rounded-md border border-destructive/30 bg-destructive/5 p-2 text-sm"><p className="font-semibold">OP nº {a.ordem.numero} · {nomes.produto(a.ordem.produto_id)}</p><p className="text-muted-foreground">{nomes.motivo(a.ordem)}</p><ul className="list-disc space-y-1 pl-4">{a.impedimentos.map(t => <li key={t}>{t}</li>)}{a.atrasoDias > 0 && <li>Previsão {a.previsao && dataBr(a.previsao)}: {a.atrasoDias} dia(s) após o prazo. Rever o plano.</li>}</ul></div>)}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">Quadro de consulta: os avisos não liberam produção nem alteram a fila. Metas, perdas e conferências aparecem abaixo por máquina.</p>
    </section>
    {!maquinas.length && <EstadoVazio titulo="Nenhuma máquina ativa nesta seleção">Troque a unidade, o setor ou a máquina no topo do quadro, ou cadastre as máquinas e seus setores.</EstadoVazio>}

    {maquinas.map(m => {
      const parada = dados.paradas.find(p => p.maquina_id === m.id), meta = metas.get(m.id);
      const habilitados = dados.habilitados.filter(h => h.maquina_id === m.id).map(h => h.usuario_id), ausentes = habilitados.filter(id => dados.faltas.some(f => f.funcionario_id === id && f.data === hoje)), presentes = habilitados.filter(id => !ausentes.includes(id));
      return <section key={m.id} className={cn("space-y-2 rounded-xl border bg-card p-3 shadow-sm", (parada || m.em_manutencao) && "border-destructive/60")} data-testid="tv-maquina">
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-0 flex-1"><h2 className="truncate text-lg font-semibold sm:text-2xl">{m.nome}</h2><p className="truncate text-sm text-muted-foreground sm:text-base" data-testid="tv-setor">{rotuloSetor(nomes.setor(m.id))}</p></div>
          {parada || m.em_manutencao ? <Chip tom="ruim">Parada{parada ? ` · ${MOTIVOS_PARADA.find(x => x.id === parada.motivo)?.rotulo}${parada.previsao_retorno ? ` · volta ${new Date(parada.previsao_retorno).toLocaleDateString("pt-BR")}` : " · sem previsão"}` : " · em manutenção"}</Chip> : habilitados.length && !presentes.length ? <Chip tom="ruim">Sem operador hoje</Chip> : <Chip tom="bom">Disponível</Chip>}
          {!!presentes.length && <span className="text-sm text-muted-foreground">Operadores: {presentes.map(nomes.pessoa).join(", ")}</span>}
          {!!ausentes.length && <Chip tom="aviso">Faltou: {ausentes.map(nomes.pessoa).join(", ")}</Chip>}
          <Link to={`/producao/setor?maquina=${m.id}`} className="flex items-center gap-2 rounded-md border p-1 pr-2 text-xs hover:bg-muted" aria-label={`Abrir a rotina do setor de ${m.nome}`} data-testid="tv-qr">
            <QRCodeSVG value={`${window.location.origin}/producao/setor?maquina=${m.id}`} size={72} marginSize={2} className="shrink-0 rounded-sm sm:h-24 sm:w-24" />
            <span className="max-w-28 leading-tight"><strong className="block text-sm">Rotina do setor</strong>Leia com o celular para conferir matéria-prima e apontar produção e paradas</span>
          </Link>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-muted/50 p-2" data-testid="tv-meta">
          <span className="text-sm font-medium sm:text-base">Meta de hoje</span>
          {meta ? <>
            <Progress value={Math.min(100, meta.atingido ?? 0)} className="h-3 min-w-24 flex-1 basis-40" />
            <span className="text-sm sm:text-lg">Produzido <strong>{qtd(meta.boa)}</strong>{meta.meta > 0 && <> de {qtd(meta.meta)} ({Math.round(meta.atingido ?? 0)}%)</>}</span>
            <span className={cn("text-sm sm:text-lg", meta.perda > 0 && "text-destructive")}>Perda {qtd(meta.perda)} ({meta.percentualPerda.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%)</span>
            {meta.atingido != null && meta.atingido >= 100 && <CheckCircle2 className="h-5 w-5 text-success" />}
          </> : <span className="text-sm text-muted-foreground sm:text-base">ainda sem apontamento hoje</span>}
        </div>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {dias.map((dia, i) => { const itens = quadro[m.id]?.[dia] ?? []; return <div key={dia} className={cn("min-w-0 space-y-2 rounded-md border p-2", dia === hoje && "border-primary/60 bg-primary/5")} data-testid="tv-dia">
            <p className="text-sm font-semibold sm:text-base">{nomeDoDia(dia, hoje, i)} <span className="font-normal text-muted-foreground">{dataBr(dia)}</span></p>
            {!itens.length && <p className="text-sm text-muted-foreground">Nada planejado.</p>}
            {itens.map(it => { const o = ordem(it.ordemId), aprovado = dia === hoje ? aprovados.find(a => a.ordemId === it.ordemId && a.maquinaId === m.id) : undefined, apontado = dia === hoje ? fechamento.find(l => l.ordemId === it.ordemId && l.maquinaId === m.id) : undefined; return <div key={it.ordemId + it.etapa} className="space-y-1 rounded-md bg-background p-2 shadow-sm" data-testid="tv-ordem">
              <p className="text-sm font-semibold sm:text-lg">OP nº {it.numero} · {nomes.produto(it.produtoId)}</p>
              {o && <p className="text-xs text-muted-foreground sm:text-sm">{nomes.motivo(o)} · falta produzir {qtd(Math.max(0, Number(o.quantidade) - Number(o.quantidade_produzida)))} · {it.etapa} · {it.inicio === it.fim ? "começa e termina neste dia" : `de ${dataBr(it.inicio)} a ${dataBr(it.fim)}`}</p>}
              {aprovado && <p className="text-xs sm:text-sm" data-testid="tv-equipe">{aprovado.inicio}–{aprovado.fim} · produzir {qtd(aprovado.quantidade)}{!!aprovado.equipe.length && <> · Equipe: <strong>{aprovado.equipe.map(nomes.pessoa).join(", ")}</strong></>}{!!aprovado.apoios.length && <> · Apoio: {aprovado.apoios.map(a => nomes.pessoa(a.id)).join(", ")}</>}</p>}
              <div className="flex flex-wrap gap-1">
                {apontado && <Chip tom={apontado.situacao === "apontado" ? "bom" : "aviso"}>{apontado.situacao === "aguardando" ? "Aguardando apontamento" : `Apontado ${qtd(apontado.boa)} de ${qtd(apontado.planejado)}${apontado.perda > 0 ? ` · perda ${qtd(apontado.perda)}` : ""}`}</Chip>}
                {o && avisos.find(a => a.ordem.id === o.id)?.entrega && <Chip><LockKeyhole className="mr-1 h-3 w-3" />Entrega {dataBr(avisos.find(a => a.ordem.id === o.id)!.entrega)} · posição travada</Chip>}
                {o && !!avisos.find(a => a.ordem.id === o.id)?.impedimentos.length && <Chip tom="ruim"><CircleAlert className="mr-1 h-3 w-3" />Pendências antes de iniciar</Chip>}
                {o && nomes.exigencia(o) && <Chip tom="aviso">Cliente exige: {nomes.exigencia(o)}</Chip>}
                {it.atrasoDias > 0 && <Chip tom="ruim">Termina {it.atrasoDias} dia(s) depois do prazo</Chip>}
                {it.materiais.map(mp => <Chip key={mp.produtoId} tom={MATERIA[mp.situacao].tom}>{mp.situacao === "sem_saldo" && <PackageX className="mr-1 h-3 w-3" />}{nomes.produto(mp.produtoId)} ({qtd(mp.quantidade)} {mp.unidade}): {MATERIA[mp.situacao].rotulo}{mp.situacao === "sem_saldo" && mp.ate ? ` até ${dataBr(mp.ate)}` : ""}</Chip>)}
                {!it.materiais.length && <Chip>Sem matéria-prima na ficha</Chip>}
              </div>
            </div>; })}
            {dia === hoje && m.limpeza_minutos > 0 && <p className="text-xs text-muted-foreground">Limpeza do setor: {m.limpeza_minutos} min {m.limpeza_quando === "fim_dia" ? "ao fim do dia" : m.limpeza_quando === "troca_produto" ? "ao trocar de produto" : "ao fim de cada ordem"}.</p>}
          </div>; })}
        </div>
      </section>;
    })}
  </div>;
}
