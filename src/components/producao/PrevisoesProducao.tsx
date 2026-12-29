import { useMemo } from "react";
import { Link } from "react-router-dom";
import { CalendarX, FileWarning, PackageX, UserX, Wrench, type LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { dataBr } from "@/lib/estoque/contexto";
import { montarEntrada, type DadosProducao } from "@/lib/producao/dadosProducao";
import { planejar, type AlertaPlano } from "@/lib/producao/planejamento";
import { solucoesDaQuebra } from "@/lib/producao/solucoesQuebras";
import { Button } from "@/components/ui/button";
import { nomesDe, Titulo, Vazio } from "./comum";

const GRUPOS: { tipo: AlertaPlano["tipo"]; titulo: string; icone: LucideIcon }[] = [
  { tipo: "materia_prima", titulo: "Quebra por falta de matéria-prima", icone: PackageX }, { tipo: "funcionario", titulo: "Quebra por falta de funcionário", icone: UserX },
  { tipo: "maquina_parada", titulo: "Máquina parada", icone: Wrench }, { tipo: "atraso", titulo: "Ordens que terminam depois do prazo", icone: CalendarX }, { tipo: "sem_ficha", titulo: "Produtos sem ficha de produção", icone: FileWarning },
];

/** Forecast of production breaks, recomputed from the saved data every time it is read. */
export function PrevisoesProducao({ dados, hoje }: { dados: DadosProducao; hoje: string }) {
  const nomes = useMemo(() => nomesDe(dados), [dados]), plano = useMemo(() => planejar(montarEntrada(dados, hoje)), [dados, hoje]);
  const ordem = (id: string) => dados.ordens.find(o => o.id === id)!;
  const texto = (a: AlertaPlano) => {
    const compra = a.tipo === "materia_prima" ? dados.compras.find(c => c.produtoId === a.produtoId && c.data === a.ate) : null;
    if (a.tipo === "materia_prima") return a.ate ? `${nomes.produto(a.produtoId)} só estará disponível em ${dataBr(a.ate)}${compra?.numero ? ` (pedido de compra nº ${compra.numero})` : ""}; a produção começa nessa data.` : `${nomes.produto(a.produtoId)} não tem saldo nem compra aberta que cubra a ordem; a produção não tem como começar.`;
    if (a.tipo === "funcionario") return `${nomes.maquina(a.maquinaId)} fica sem operador habilitado em ${a.datas.slice(0, 5).map(dataBr).join(", ")}${a.datas.length > 5 ? "…" : ""}.`;
    if (a.tipo === "maquina_parada") return ordem(a.ordemId) && plano.ordens.find(o => o.id === a.ordemId)?.bloqueio ? `${nomes.maquina(a.maquinaId)} está parada e não há máquina alternativa disponível.` : `${nomes.maquina(a.maquinaId)} está parada; a ordem foi planejada em outra máquina.`;
    if (a.tipo === "atraso") return `Termina ${a.dias} dia(s) depois do prazo (${dataBr(plano.ordens.find(o => o.id === a.ordemId)?.dataNecessaria)}).`;
    return "Cadastre a ficha de produção do produto para que a ordem possa ser planejada.";
  };
  if (!plano.alertas.length) return <Vazio>Nenhuma quebra de produção prevista com os dados atuais.</Vazio>;
  return <div className="space-y-2" data-testid="previsoes-producao">
    <p className="text-xs text-muted-foreground">Soluções sugeridas, ainda não simuladas. Confira disponibilidade e impacto antes de confirmar; nenhum ajuste é aplicado automaticamente por estes atalhos.</p>
    <div className="grid min-w-0 gap-3 lg:grid-cols-2">
    {GRUPOS.map(g => ({ g, lista: plano.alertas.filter(a => a.tipo === g.tipo) })).filter(x => x.lista.length).map(({ g, lista }) => <Card key={g.tipo} className={g.tipo === "atraso" || g.tipo === "sem_ficha" ? "" : "border-warning/50"}><CardContent className="space-y-2 p-3">
      <Titulo><g.icone className="mr-1 inline h-4 w-4" />{g.titulo} ({lista.length})</Titulo>
      {lista.map((a, i) => {
        const o = ordem(a.ordemId), planejada = plano.ordens.find(p => p.id === a.ordemId);
        const travada = !!dados.pedidos.find(p => p.id === o.orcamento_id)?.data_entrega_cliente;
        const solucoes = solucoesDaQuebra(a, planejada, travada);
        return <div key={i} className="min-w-0 space-y-2 rounded-lg border p-2.5 text-sm" data-testid={`previsao-${g.tipo}`}>
          <p className="break-words"><strong>OP nº {o.numero} · {nomes.produto(o.produto_id)}</strong><span className="block text-xs text-muted-foreground">{nomes.motivo(o)}</span>{texto(a)}</p>
          <div className="space-y-2 rounded-md bg-muted/40 p-2" data-testid="solucoes-quebra"><p className="text-xs font-semibold">O que pode ajudar</p>{solucoes.map(s => <div key={s.titulo} className="space-y-1"><p className="text-xs"><strong>{s.titulo}</strong><span className="block text-muted-foreground">{s.orientacao}</span></p>{s.destino && <Button asChild variant="outline" size="sm" className="h-7 max-w-full whitespace-normal text-xs"><Link to={`/producao/encarregado?aba=${s.destino}`}>{s.acao}</Link></Button>}</div>)}</div>
        </div>;
      })}
    </CardContent></Card>)}
    </div>
  </div>;
}
