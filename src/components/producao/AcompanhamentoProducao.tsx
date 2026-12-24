import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, Clock, ListOrdered, PackageX, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { dataBr, qtd } from "@/lib/estoque/contexto";
import { agendaDosDias } from "@/lib/producao/acompanhamento";
import { diasDoQuadro } from "@/lib/producao/chaoDeFabrica";
import { montarEntrada, restante, type DadosProducao } from "@/lib/producao/dadosProducao";
import { minutosDoTurno, planejar } from "@/lib/producao/planejamento";
import { cn } from "@/lib/utils";
import { Chip, duracao, nomesDe, SeloMotivo, Titulo } from "./comum";
import { EstadoVazio } from "./visual";

const SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const BLOQUEIO = { sem_ficha: "Produto sem ficha de produção", sem_materia: "Sem matéria-prima e sem compra que cubra", sem_maquina: "Nenhuma máquina disponível" } as const;

/** Follow-up board: what the system planned for today and the next working days, machine by machine, with what threatens each order. */
export function AcompanhamentoProducao({ dados, hoje, irAba }: { dados: DadosProducao; hoje: string; irAba: (aba: string) => void }) {
  const nomes = useMemo(() => nomesDe(dados), [dados]);
  const entrada = useMemo(() => montarEntrada(dados, hoje), [dados, hoje]), plano = useMemo(() => planejar(entrada), [entrada]);
  const agenda = useMemo(() => agendaDosDias(plano, dados.requisicoes, diasDoQuadro(hoje, dados.config.dias_semana, 5)), [plano, dados, hoje]);
  const [escolhido, setEscolhido] = useState(hoje), dia = agenda.find(d => d.dia === escolhido) ?? agenda[0];
  const turno = minutosDoTurno(entrada.calendario), ordem = (id: string) => dados.ordens.find(o => o.id === id)!;
  const paradas = plano.ordens.filter(o => o.bloqueio);
  const nomeDia = (d: string) => (d === hoje ? "Hoje" : SEMANA[new Date(d + "T00:00:00Z").getUTCDay()]);

  if (!plano.ordens.length) return <EstadoVazio icone={CalendarDays} titulo="Nada planejado para os próximos dias">Quando houver ordens de produção abertas, o sistema monta o plano sozinho e ele aparece aqui, dia a dia.</EstadoVazio>;
  return <div className="space-y-4" data-testid="acompanhamento-producao">
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" role="tablist" aria-label="Dia">
      {agenda.map(d => <button key={d.dia} type="button" role="tab" aria-selected={d.dia === dia.dia} data-testid="dia-acompanhado" onClick={() => setEscolhido(d.dia)}
        className={cn("min-w-0 rounded-xl border p-3 text-left transition-all", d.dia === dia.dia ? "border-primary bg-primary/10 shadow-sm ring-1 ring-primary/30" : "bg-card hover:border-primary/40 hover:bg-muted/30")}>
        <div className="flex items-baseline justify-between gap-1">
          <p className="truncate text-sm font-semibold capitalize">{nomeDia(d.dia)}</p>
          <span className="shrink-0 text-[11px] text-muted-foreground">{dataBr(d.dia).slice(0, 5)}</span>
        </div>
        <p className="mt-1.5 text-xl font-bold leading-tight tabular-nums">{d.ordens}<span className="ml-1 text-xs font-normal text-muted-foreground">{d.ordens === 1 ? "ordem" : "ordens"}</span></p>
        <div className="mt-1.5 flex flex-wrap gap-1">{!!d.semMateria && <Chip tom="ruim">{d.semMateria} sem material</Chip>}{!!d.atrasadas && <Chip tom="aviso">{d.atrasadas} atraso</Chip>}{!!d.ordens && !d.semMateria && !d.atrasadas && <Chip tom="bom">No prazo</Chip>}</div>
      </button>)}
    </div>

    <section className="space-y-3" aria-label="Previsto para o dia">
      <Titulo lado={<Button size="sm" variant="outline" className="h-7 px-2.5 text-xs" asChild><Link to="/producao/encarregado?aba=ordens&ordensVer=fila"><ListOrdered className="mr-1 h-3.5 w-3.5" />Ajustar fila</Link></Button>}>Previsto para {dia.dia === hoje ? "hoje" : nomeDia(dia.dia)}, {dataBr(dia.dia)}</Titulo>
      {!dia.maquinas.length ? <EstadoVazio titulo="Nenhuma máquina tem produção prevista neste dia" />
        : <div className="grid gap-3 lg:grid-cols-2">{dia.maquinas.map(m => { const uso = plano.uso[m.maquinaId]?.[dia.dia] ?? 0, setor = nomes.setor(m.maquinaId), pct = turno > 0 ? Math.min(100, (uso / turno) * 100) : 100;
          return <div key={m.maquinaId} data-testid="maquina-acompanhada" className="min-w-0 space-y-2.5 rounded-xl border bg-card p-3.5 shadow-sm">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="min-w-0 flex-1 basis-40 break-words text-sm font-semibold sm:text-base">{nomes.maquina(m.maquinaId)}{setor && <span className="block text-xs font-normal text-muted-foreground">{setor.nome}{setor.encarregado_nome ? ` · ${setor.encarregado_nome}` : ""}</span>}</p>
                <Chip><Clock className="mr-1 h-3 w-3" />{duracao(uso)}{turno > 0 ? ` / ${duracao(turno)}` : ""}</Chip>
              </div>
              {turno > 0 && <Progress value={pct} className="h-1.5" aria-label="Ocupação da máquina no dia" />}
            </div>
            <div className="space-y-2">{m.itens.map(i => { const o = ordem(i.ordemId), semSaldo = i.materiais.filter(x => x.situacao === "sem_saldo"), pedir = i.materiais.filter(x => x.situacao === "nao_solicitada").length, conferir = i.materiais.filter(x => x.situacao === "solicitada" || x.situacao === "entregue").length;
              return <div key={`${i.ordemId}-${i.etapa}`} data-testid="item-acompanhado" className={cn("space-y-1 rounded-lg border border-l-4 bg-background px-3 py-2", semSaldo.length ? "border-l-destructive" : i.atrasoDias > 0 ? "border-l-warning" : "border-l-success")}>
                <p className="break-words text-sm font-medium">OP nº {i.numero} · {nomes.produto(i.produtoId)}</p>
                <SeloMotivo ordem={o} dados={dados} />
                <p className="text-xs text-muted-foreground">{i.etapa} · falta produzir {qtd(restante(o))} de {qtd(o.quantidade)} · {i.inicio === i.fim ? `começa e termina em ${dataBr(i.fim)}` : `de ${dataBr(i.inicio)} a ${dataBr(i.fim)}`}</p>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {semSaldo.map(x => <Chip key={x.produtoId} tom="ruim">Falta {nomes.produto(x.produtoId)}{x.ate ? ` até ${dataBr(x.ate)}` : ""}</Chip>)}
                  {i.atrasoDias > 0 && <Chip tom="aviso">Termina {i.atrasoDias} dia(s) depois do prazo</Chip>}
                  {!!pedir && <Chip tom="aviso">{pedir} matéria(s)-prima(s) a solicitar</Chip>}
                  {!!conferir && <Chip>{conferir} a conferir no local</Chip>}
                  {!semSaldo.length && !i.atrasoDias && !pedir && !conferir && <Chip tom="bom">Pronta para rodar</Chip>}
                </div>
              </div>; })}</div>
          </div>; })}</div>}
    </section>

    {!!paradas.length && <section className="space-y-1.5 rounded-xl border border-destructive/40 bg-destructive/5 p-3" data-testid="ordens-sem-previsao">
      <Titulo lado={<Button size="sm" variant="outline" className="h-7" onClick={() => irAba("previsoes")}><PackageX className="mr-1 h-3.5 w-3.5" />Ver o que falta</Button>}><TriangleAlert className="mr-1 inline h-4 w-4 text-destructive" />{paradas.length} ordem(ns) sem previsão de produzir</Titulo>
      {paradas.map(o => <p key={o.id} className="break-words text-sm">OP nº {o.numero} · {nomes.produto(o.produtoId)} · prazo {dataBr(o.dataNecessaria)} — <span className="text-destructive">{BLOQUEIO[o.bloqueio!]}</span></p>)}
    </section>}
  </div>;
}
