import { useMemo } from "react";
import { PackageCheck, PackageX, ShoppingCart, Truck } from "lucide-react";
import { dataBr, qtd } from "@/lib/estoque/contexto";
import { faltasDeMaterial, type SituacaoFalta } from "@/lib/producao/acompanhamento";
import { montarEntrada, type DadosProducao } from "@/lib/producao/dadosProducao";
import { diasEntre, planejar } from "@/lib/producao/planejamento";
import { cn } from "@/lib/utils";
import { Chip, nomesDe, Titulo } from "./comum";
import { Indicador } from "./visual";

const SITUACAO: Record<SituacaoFalta, { rotulo: string; tom: "ruim" | "aviso" | "bom"; borda: string }> = {
  sem_compra: { rotulo: "Precisa comprar", tom: "ruim", borda: "border-destructive/50" },
  compra_atrasa: { rotulo: "Compra chega tarde", tom: "aviso", borda: "border-warning/60" },
  compra_cobre: { rotulo: "Compra a caminho cobre", tom: "bom", borda: "" },
};
const Numero = ({ rotulo, valor, forte }: { rotulo: string; valor: string; forte?: boolean }) => <p className={cn("min-w-0 rounded-md px-2 py-1.5", forte ? "bg-destructive/10" : "bg-muted/50")}><span className="block truncate text-[11px] text-muted-foreground">{rotulo}</span><strong className={cn("block break-words text-sm", forte && "text-destructive")}>{valor}</strong></p>;

/** Raw material that will run out along the queue, shown before it stops production: what to buy and by when. */
export function FaltaMaterialProducao({ dados, hoje }: { dados: DadosProducao; hoje: string }) {
  const nomes = useMemo(() => nomesDe(dados), [dados]);
  const faltas = useMemo(() => faltasDeMaterial(planejar(montarEntrada(dados, hoje)), dados.compras, hoje), [dados, hoje]);
  const conta = (s: SituacaoFalta) => faltas.filter(f => f.situacao === s).length;
  const prazo = (d: string) => { const n = diasEntre(hoje, d); return n <= 0 ? "hoje" : n === 1 ? "amanhã" : `em ${n} dias`; };

  return <section className="space-y-3" data-testid="falta-material" aria-label="Falta de material prevista">
    <Titulo>Matéria-prima que não cobre a fila</Titulo>
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
      <Indicador icone={ShoppingCart} rotulo="Precisa comprar" valor={conta("sem_compra")} detalhe="sem saldo nem compra que cubra" tom={conta("sem_compra") ? "ruim" : "bom"} />
      <Indicador icone={Truck} rotulo="Compra chega tarde" valor={conta("compra_atrasa")} detalhe="chega depois do prazo de uma ordem" tom={conta("compra_atrasa") ? "aviso" : "bom"} />
      <Indicador icone={PackageCheck} rotulo="Compra a caminho cobre" valor={conta("compra_cobre")} detalhe="a ordem espera, mas cumpre o prazo" />
    </div>
    {!faltas.length ? <p className="flex items-center gap-2 rounded-lg border border-success/40 bg-success/5 p-2.5 text-sm" data-testid="sem-falta-material"><PackageCheck className="h-4 w-4 shrink-0 text-success" />O saldo de matéria-prima cobre todas as ordens da fila.</p>
      : <div className="grid gap-3 lg:grid-cols-2">{faltas.map(f => { const s = SITUACAO[f.situacao];
        return <div key={f.produtoId} data-testid="material-em-falta" className={cn("min-w-0 space-y-2 rounded-xl border bg-card p-3 shadow-sm", s.borda)}>
          <div className="flex flex-wrap items-start gap-2"><PackageX className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" /><p className="min-w-0 flex-1 basis-40 break-words text-sm font-semibold sm:text-base">{nomes.produto(f.produtoId)}</p><Chip tom={s.tom}>{s.rotulo}</Chip></div>
          <p className="text-sm">O saldo cobre a produção até <strong>{dataBr(f.acabaEm)}</strong> ({prazo(f.acabaEm)}). {f.situacao === "sem_compra" ? <>Para não parar, compre <strong>{qtd(f.falta)} {f.unidade}</strong> com entrega até essa data.</> : f.situacao === "compra_atrasa" ? <>A compra só chega em {dataBr(f.chegaEm)}: antecipe a entrega para essa data.</> : <>A compra chega em {dataBr(f.chegaEm)}, a tempo dos prazos.</>}</p>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            <Numero rotulo="Saldo hoje" valor={`${qtd(f.saldo)} ${f.unidade}`} /><Numero rotulo="A fila precisa de" valor={`${qtd(f.necessario)} ${f.unidade}`} />
            <Numero rotulo="Compra a caminho" valor={`${qtd(f.aCaminho)} ${f.unidade}`} /><Numero rotulo="Falta comprar" valor={`${qtd(f.falta)} ${f.unidade}`} forte={f.falta > 0} />
          </div>
          <div className="space-y-0.5"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Ordens que ficam sem material</p>
            {f.ordens.map(o => <p key={o.id} className="break-words text-xs">OP nº {o.numero} · faltam {qtd(o.falta)} {f.unidade} · {o.espera ? `espera a compra de ${dataBr(o.espera)}` : "sem previsão de produzir"}{o.atrasoDias > 0 && <span className="text-destructive"> · termina {o.atrasoDias} dia(s) depois do prazo</span>}</p>)}
          </div>
        </div>; })}</div>}
  </section>;
}
