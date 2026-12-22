import { useMemo, useState } from "react";
import { Bot, CalendarDays, Clock, ListOrdered, PackageX, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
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
  return <div className="space-y-3" data-testid="acompanhamento-producao">
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 p-2.5 text-sm">
      <Bot className="h-4 w-4 shrink-0 text-primary" />
      <p className="min-w-0 flex-1 basis-56">{dados.config.piloto_automatico ? "Este plano foi montado pelo sistema e se ajusta sozinho a cada falta, parada ou ordem nova." : "O planejamento automático está desligado: o plano só muda quando alguém aprovar. Ligue o piloto automático no topo para o sistema cuidar disso."} Você só precisa agir no que estiver marcado como problema.</p>
      <Button size="sm" variant="outline" onClick={() => irAba("fila")}><ListOrdered className="mr-1 h-4 w-4" />Mudar algo na fila</Button>
    </div>

    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" role="tablist" aria-label="Dia">
      {agenda.map(d => <button key={d.dia} type="button" role="tab" aria-selected={d.dia === dia.dia} data-testid="dia-acompanhado" onClick={() => setEscolhido(d.dia)}
        className={cn("min-w-0 rounded-xl border p-2.5 text-left shadow-sm transition-colors", d.dia === dia.dia ? "border-primary bg-primary/10 ring-1 ring-primary/40" : "bg-card hover:border-primary/40")}>
        <p className="truncate text-sm font-semibold capitalize">{nomeDia(d.dia)}</p>
        <p className="text-xs text-muted-foreground">{dataBr(d.dia)}</p>
        <p className="mt-1 text-lg font-semibold leading-tight">{d.ordens}<span className="ml-1 text-xs font-normal text-muted-foreground">ordem(ns)</span></p>
        <div className="mt-1 flex flex-wrap gap-1">{!!d.semMateria && <Chip tom="ruim">{d.semMateria} sem material</Chip>}{!!d.atrasadas && <Chip tom="aviso">{d.atrasadas} fora do prazo</Chip>}{!!d.ordens && !d.semMateria && !d.atrasadas && <Chip tom="bom">Tudo certo</Chip>}</div>
      </button>)}
    </div>

    <section className="space-y-2" aria-label="Previsto para o dia">
      <Titulo>Previsto para {dia.dia === hoje ? "hoje" : nomeDia(dia.dia)}, {dataBr(dia.dia)}</Titulo>
      {!dia.maquinas.length ? <EstadoVazio titulo="Nenhuma máquina tem produção prevista neste dia" />
        : <div className="grid gap-3 lg:grid-cols-2">{dia.maquinas.map(m => { const uso = plano.uso[m.maquinaId]?.[dia.dia] ?? 0, setor = nomes.setor(m.maquinaId);
          return <div key={m.maquinaId} data-testid="maquina-acompanhada" className="min-w-0 space-y-2 rounded-xl border bg-card p-3 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <p className="min-w-0 flex-1 basis-40 break-words text-sm font-semibold sm:text-base">{nomes.maquina(m.maquinaId)}{setor && <span className="block text-xs font-normal text-muted-foreground">{setor.nome}{setor.encarregado_nome ? ` · ${setor.encarregado_nome}` : ""}</span>}</p>
              <Chip><Clock className="mr-1 h-3 w-3" />{duracao(uso)}{turno > 0 ? ` de ${duracao(turno)}` : ""}</Chip>
            </div>
            {m.itens.map(i => { const o = ordem(i.ordemId), semSaldo = i.materiais.filter(x => x.situacao === "sem_saldo"), pedir = i.materiais.filter(x => x.situacao === "nao_solicitada").length, conferir = i.materiais.filter(x => x.situacao === "solicitada" || x.situacao === "entregue").length;
              return <div key={`${i.ordemId}-${i.etapa}`} data-testid="item-acompanhado" className={cn("space-y-1 rounded-lg border-l-4 bg-muted/30 px-2.5 py-2", semSaldo.length ? "border-destructive" : i.atrasoDias > 0 ? "border-warning" : "border-success")}>
                <p className="break-words text-sm font-medium">OP nº {i.numero} · {nomes.produto(i.produtoId)}</p>
                <SeloMotivo ordem={o} dados={dados} />
                <p className="text-xs text-muted-foreground">{i.etapa} · falta produzir {qtd(restante(o))} de {qtd(o.quantidade)} · {i.inicio === i.fim ? `começa e termina em ${dataBr(i.fim)}` : `de ${dataBr(i.inicio)} a ${dataBr(i.fim)}`}</p>
                <div className="flex flex-wrap gap-1">
                  {semSaldo.map(x => <Chip key={x.produtoId} tom="ruim">Falta {nomes.produto(x.produtoId)}{x.ate ? ` até ${dataBr(x.ate)}` : ""}</Chip>)}
                  {i.atrasoDias > 0 && <Chip tom="aviso">Termina {i.atrasoDias} dia(s) depois do prazo</Chip>}
                  {!!pedir && <Chip tom="aviso">{pedir} matéria(s)-prima(s) a solicitar</Chip>}
                  {!!conferir && <Chip>{conferir} a conferir no local</Chip>}
                  {!semSaldo.length && !i.atrasoDias && !pedir && !conferir && <Chip tom="bom">Pronta para rodar</Chip>}
                </div>
              </div>; })}
          </div>; })}</div>}
    </section>

    {!!paradas.length && <section className="space-y-1.5 rounded-xl border border-destructive/40 bg-destructive/5 p-3" data-testid="ordens-sem-previsao">
      <Titulo lado={<Button size="sm" variant="outline" className="h-7" onClick={() => irAba("previsoes")}><PackageX className="mr-1 h-3.5 w-3.5" />Ver o que falta</Button>}><TriangleAlert className="mr-1 inline h-4 w-4 text-destructive" />{paradas.length} ordem(ns) sem previsão de produzir</Titulo>
      {paradas.map(o => <p key={o.id} className="break-words text-sm">OP nº {o.numero} · {nomes.produto(o.produtoId)} · prazo {dataBr(o.dataNecessaria)} — <span className="text-destructive">{BLOQUEIO[o.bloqueio!]}</span></p>)}
    </section>}
  </div>;
}
