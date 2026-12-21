import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, CircleAlert, Loader2, Maximize2, Minimize2, PackageX, Tv } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Chip, nomesDe, sb } from "@/components/producao/comum";
import { useDadosProducao } from "@/hooks/useProducao";
import { dataBr, qtd } from "@/lib/estoque/contexto";
import { diasDoQuadro, MOTIVOS_PARADA, quadroProducao, resumoPorMaquina, type SituacaoMateria } from "@/lib/producao/chaoDeFabrica";
import { hojeIso, montarEntrada } from "@/lib/producao/dadosProducao";
import { planejar } from "@/lib/producao/planejamento";
import { cn } from "@/lib/utils";

const MATERIA: Record<SituacaoMateria, { rotulo: string; tom: "bom" | "aviso" | "ruim" | "neutro" }> = {
  conferida: { rotulo: "conferida no local", tom: "bom" }, entregue: { rotulo: "no local, falta conferir", tom: "aviso" }, solicitada: { rotulo: "solicitada, ainda não chegou", tom: "aviso" },
  nao_solicitada: { rotulo: "não solicitada", tom: "neutro" }, sem_saldo: { rotulo: "sem saldo", tom: "ruim" },
};
const SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const nomeDoDia = (dia: string, hoje: string, i: number) => (dia === hoje ? "Hoje" : i === 1 ? `Amanhã · ${SEMANA[new Date(dia + "T00:00:00Z").getUTCDay()]}` : SEMANA[new Date(dia + "T00:00:00Z").getUTCDay()]);

/** Shop-floor board: read-only, refreshed by itself, one block per machine with today and the next working days. */
export default function ProducaoTv() {
  const { data: dados, isLoading, isError, estabelecimentoId } = useDadosProducao();
  const [params, setParams] = useSearchParams(), unidade = params.get("unidade") ?? "todas", maquina = params.get("maquina") ?? "todas";
  const definir = (chave: string, valor: string) => setParams(p => { const n = new URLSearchParams(p); if (valor === "todas") n.delete(chave); else n.set(chave, valor); if (chave === "unidade") n.delete("maquina"); return n; }, { replace: true });
  const [agora, setAgora] = useState(() => new Date()), [cheia, setCheia] = useState(false), quadroRef = useRef<HTMLDivElement>(null);
  useEffect(() => { const t = setInterval(() => setAgora(new Date()), 30000); const f = () => setCheia(document.fullscreenElement === quadroRef.current); document.addEventListener("fullscreenchange", f); return () => { clearInterval(t); document.removeEventListener("fullscreenchange", f); }; }, []);
  const hoje = hojeIso();
  const { data: apontamentos = [] } = useQuery({ queryKey: ["producao", "apontamentos", estabelecimentoId, hoje, "tv"], enabled: !!estabelecimentoId, refetchInterval: 60000, queryFn: async () => {
    const { data, error } = await sb.from("producao_apontamentos").select("maquina_id, quantidade_boa, quantidade_perda, motivo_perda, meta_quantidade, operadores").eq("estabelecimento_id", estabelecimentoId).eq("data", hoje).limit(1000);
    if (error) throw error; return data as any[];
  } });
  const nomes = useMemo(() => (dados ? nomesDe(dados) : null), [dados]);
  const plano = useMemo(() => (dados ? planejar(montarEntrada(dados, hoje)) : null), [dados, hoje]);
  const dias = useMemo(() => diasDoQuadro(hoje, dados?.config.dias_semana ?? [1, 2, 3, 4, 5], 4), [hoje, dados]);
  const quadro = useMemo(() => (plano && dados ? quadroProducao(plano.ordens, dados.requisicoes, dias) : {}), [plano, dados, dias]);
  const metas = useMemo(() => new Map(resumoPorMaquina(apontamentos.map(a => ({ maquinaId: a.maquina_id, boa: Number(a.quantidade_boa), perda: Number(a.quantidade_perda), meta: a.meta_quantidade == null ? null : Number(a.meta_quantidade), operadores: a.operadores ?? [], motivoPerda: a.motivo_perda }))).map(r => [r.maquinaId, r])), [apontamentos]);

  if (isLoading || !estabelecimentoId) return <div className="flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  if (isError || !dados || !nomes || !plano) return <p className="p-6 text-center text-sm">Não foi possível carregar o quadro da produção.</p>;

  const unidades = dados.unidades.filter(u => dados.maquinas.some(m => m.unidade_id === u.id));
  const daUnidade = dados.maquinas.filter(m => unidade === "todas" || m.unidade_id === unidade), maquinas = daUnidade.filter(m => maquina === "todas" || m.id === maquina);
  const ordem = (id: string) => dados.ordens.find(o => o.id === id);
  const semPrevisao = plano.ordens.filter(o => o.bloqueio);
  const alternar = () => (document.fullscreenElement ? document.exitFullscreen() : quadroRef.current?.requestFullscreen())?.catch(() => undefined);

  return <div ref={quadroRef} className="min-h-full min-w-0 space-y-3 overflow-y-auto bg-background p-3 sm:p-5" data-testid="producao-tv">
    <header className="flex flex-wrap items-center gap-2">
      <Tv className="h-7 w-7 text-primary" />
      <div className="min-w-0 flex-1"><h1 className="text-xl font-semibold sm:text-3xl">Produção — quadro do setor</h1><p className="text-sm text-muted-foreground sm:text-base">{agora.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })} · {agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} · atualiza sozinho a cada minuto</p></div>
      {!cheia && unidades.length > 1 && <Select value={unidade} onValueChange={v => definir("unidade", v)}><SelectTrigger className="h-9 w-full sm:w-48" aria-label="Unidade"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todas">Todas as unidades</SelectItem>{unidades.map(u => <SelectItem key={u.id} value={u.id}>{u.nome}</SelectItem>)}</SelectContent></Select>}
      {!cheia && <Select value={maquina} onValueChange={v => definir("maquina", v)}><SelectTrigger className="h-9 w-full sm:w-52" aria-label="Máquina"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todas">Todas as máquinas</SelectItem>{daUnidade.map(m => <SelectItem key={m.id} value={m.id}>{m.nome}</SelectItem>)}</SelectContent></Select>}
      <Button variant="outline" className="h-9" onClick={alternar}>{cheia ? <Minimize2 className="mr-1 h-4 w-4" /> : <Maximize2 className="mr-1 h-4 w-4" />}{cheia ? "Sair da tela cheia" : "Tela cheia"}</Button>
    </header>

    {!!semPrevisao.length && <p className="rounded-md border border-destructive/50 bg-destructive/5 p-2 text-sm sm:text-base" data-testid="tv-sem-previsao"><CircleAlert className="mr-1 inline h-4 w-4 text-destructive" />Sem previsão de produção: {semPrevisao.map(o => `OP nº ${o.numero} (${o.bloqueio === "sem_materia" ? "falta matéria-prima" : o.bloqueio === "sem_maquina" ? "sem máquina disponível" : "sem ficha de produção"})`).join(", ")}.</p>}
    {!maquinas.length && <p className="py-10 text-center text-muted-foreground">Nenhuma máquina ativa nesta seleção.</p>}

    {maquinas.map(m => {
      const parada = dados.paradas.find(p => p.maquina_id === m.id), meta = metas.get(m.id);
      const habilitados = dados.habilitados.filter(h => h.maquina_id === m.id).map(h => h.usuario_id), ausentes = habilitados.filter(id => dados.faltas.some(f => f.funcionario_id === id && f.data === hoje)), presentes = habilitados.filter(id => !ausentes.includes(id));
      return <section key={m.id} className={cn("space-y-2 rounded-lg border bg-card p-3", (parada || m.em_manutencao) && "border-destructive/60")} data-testid="tv-maquina">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="min-w-0 flex-1 truncate text-lg font-semibold sm:text-2xl">{m.nome}</h2>
          {parada || m.em_manutencao ? <Chip tom="ruim">Parada{parada ? ` · ${MOTIVOS_PARADA.find(x => x.id === parada.motivo)?.rotulo}${parada.previsao_retorno ? ` · volta ${new Date(parada.previsao_retorno).toLocaleDateString("pt-BR")}` : " · sem previsão"}` : " · em manutenção"}</Chip> : habilitados.length && !presentes.length ? <Chip tom="ruim">Sem operador hoje</Chip> : <Chip tom="bom">Disponível</Chip>}
          {!!presentes.length && <span className="text-sm text-muted-foreground">Operadores: {presentes.map(nomes.pessoa).join(", ")}</span>}
          {!!ausentes.length && <Chip tom="aviso">Faltou: {ausentes.map(nomes.pessoa).join(", ")}</Chip>}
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
            {itens.map(it => { const o = ordem(it.ordemId); return <div key={it.ordemId + it.etapa} className="space-y-1 rounded-md bg-background p-2 shadow-sm" data-testid="tv-ordem">
              <p className="text-sm font-semibold sm:text-lg">OP nº {it.numero} · {nomes.produto(it.produtoId)}</p>
              {o && <p className="text-xs text-muted-foreground sm:text-sm">{nomes.motivo(o)} · falta produzir {qtd(Math.max(0, Number(o.quantidade) - Number(o.quantidade_produzida)))} · {it.etapa} · {it.inicio === it.fim ? "começa e termina neste dia" : `de ${dataBr(it.inicio)} a ${dataBr(it.fim)}`}</p>}
              <div className="flex flex-wrap gap-1">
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
