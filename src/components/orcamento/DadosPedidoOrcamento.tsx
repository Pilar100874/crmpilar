import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { ExigenciasRecebimento } from '@/components/empresas/ExigenciasRecebimento';
import { faltaOrdemCompra, type RecebimentoPalete } from '@/lib/orcamento/exigenciasRecebimento';
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { AlertTriangle, CalendarDays, CreditCard, FileText, Info, Scale, ShieldAlert, ShoppingBag } from "lucide-react";
import { ListaSuspensa } from "./ListaSuspensa";
import { Button } from "@/components/ui/button";
import { CompararCondicoesDialog, type DadosComparacaoCondicoes } from "./CompararCondicoesDialog";
import { cn } from "@/lib/utils";
import { descreverAjuste, type OpcaoCondicao } from "@/lib/orcamento/condicoesPagamento";
import { rotuloEstagio, tipoDoDocumento, type TipoDocumento } from "@/lib/orcamento/estagiosPedido";
import { SinalizadoresPendencias } from "./SinalizadoresPendencias";
import type { PendenciaAprovacao } from "@/lib/orcamento/pendenciasAprovacao";
import { dataBr } from "@/lib/estoque/contexto";
import type { PrevisaoEntregaOrcamento } from "@/lib/producao/previsaoEntregaPedido";

interface Props {
  id: string;
  tipo: TipoDocumento;
  aoMudarTipo: (tipo: TipoDocumento) => void;
  /** Etapa já gravada; `null` em documento novo. */
  etapaSalva?: string | null;
  ordemCompra: string;
  aoSalvarOrdemCompra: (valor: string) => void;
  dataEntrega: string;
  aoSalvarDataEntrega: (valor: string) => void;
  /** Simulação somente leitura do PCP para alertar risco de atraso e sugerir data de entrega. */
  previsaoEntrega?: PrevisaoEntregaOrcamento | null;
  /** Motivos que mandarão o pedido para aprovação (prévia) ou que já estão gravados. */
  pendencias: PendenciaAprovacao[];
  bloqueado?: boolean;
  /** Aba Pagamento do computador: cada assunto em um quadro próprio. Sem isso, fica compacto (barra do celular). */
  amplo?: boolean;
  recebimentoPalete?: RecebimentoPalete;
  aoMudarRecebimentoPalete?: (valor: RecebimentoPalete) => void;
  exigeOrdemCompra?: boolean;
  /** Condição de pagamento: opções já filtradas pela regra de valor e de primeira compra. */
  condicao?: {
    /** Tipo de pagamento: precisa ser escolhido antes da condição. */
    tipos: { id: string; nome: string }[];
    tipo: string;
    aoMudarTipo: (id: string) => void;
    opcoes: OpcaoCondicao[];
    valor: string;
    aoMudar: (id: string) => void;
    mostrarTodas: boolean;
    aoMudarMostrarTodas: (mostrar: boolean) => void;
    primeiraCompra: boolean;
    /** Simulação lado a lado de até três condições. */
    comparacao?: DadosComparacaoCondicoes;
  };
}

const TIPOS = [
  { id: "orcamento", rotulo: "Orçamento", descricao: "Proposta para o cliente", Icone: FileText },
  { id: "pedido", rotulo: "Pedido", descricao: "Venda confirmada", Icone: ShoppingBag },
] as const;

/** No modo amplo, um quadro com título (mesmo padrão da aba Frete); no compacto, só o conteúdo. */
function Secao({ amplo, titulo, icone, children }: { amplo?: boolean; titulo: string; icone: React.ReactNode; children: React.ReactNode }) {
  if (!amplo) return <>{children}</>;
  return (
    <section className="rounded-lg border border-border bg-card p-3">
      <h4 className="mb-2.5 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{icone}{titulo}</h4>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

/** Tipo do documento (orçamento ou pedido), pagamento, ordem de compra do cliente e data de entrega pedida. */
export function DadosPedidoOrcamento({ id, tipo, aoMudarTipo, etapaSalva, ordemCompra, aoSalvarOrdemCompra, dataEntrega, aoSalvarDataEntrega, previsaoEntrega, pendencias, bloqueado, amplo, condicao, recebimentoPalete, aoMudarRecebimentoPalete, exigeOrdemCompra }: Props) {
  const [oc, setOc] = useState(ordemCompra);
  const [comparando, setComparando] = useState(false);
  useEffect(() => { setOc(ordemCompra); }, [ordemCompra]);
  const escolhida = condicao?.opcoes.find((o) => o.id === condicao.valor);
  const jaEhPedido = !!etapaSalva && tipoDoDocumento(etapaSalva) === "pedido";
  const rotulo = amplo ? "text-[11px] text-muted-foreground" : "text-[10px] text-muted-foreground";
  const campo = amplo ? "h-8 text-xs" : "h-7 text-xs";
  const icone = "h-3.5 w-3.5 text-primary";

  return (
    <div className={amplo ? "space-y-3" : "space-y-1.5 rounded border border-border/60 bg-muted/30 p-2"} data-testid="dados-pedido-orcamento">
      <Secao amplo={amplo} titulo="Tipo do documento" icone={<FileText className={icone} />}>
        <div className={cn("flex flex-wrap items-center gap-1.5", amplo && "flex-col items-stretch gap-2")}>
          <div role="radiogroup" aria-label="Tipo do documento" className={amplo ? "grid grid-cols-2 gap-2" : "flex rounded-md border border-border bg-background p-0.5"}>
            {TIPOS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-label={t.rotulo}
                aria-checked={tipo === t.id}
                disabled={bloqueado}
                onClick={() => tipo !== t.id && aoMudarTipo(t.id)}
                className={amplo
                  ? cn("flex min-w-0 items-center gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors disabled:opacity-60",
                      tipo === t.id ? "border-primary bg-primary text-primary-foreground shadow-sm" : "border-border bg-background text-muted-foreground hover:bg-muted")
                  : cn("rounded px-2.5 py-0.5 text-[11px] font-medium transition-colors disabled:opacity-60",
                      tipo === t.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
              >
                {amplo ? (
                  <>
                    <t.Icone className="h-4 w-4 shrink-0" />
                    <span className="min-w-0">
                      <span className="block text-sm font-bold leading-tight">{t.rotulo}</span>
                      <span className="block break-words text-[10px] leading-tight opacity-80">{t.descricao}</span>
                    </span>
                  </>
                ) : t.rotulo}
              </button>
            ))}
          </div>
          {jaEhPedido && (
            <div className={cn("flex items-center gap-1.5", amplo && "justify-between text-[11px] text-muted-foreground")}>
              {amplo && <span>Situação do pedido</span>}
              <Badge variant="outline" className="text-[10px]" data-testid="estagio-pedido">{rotuloEstagio(etapaSalva)}</Badge>
            </div>
          )}
        </div>
      </Secao>

      {condicao && (
        <Secao amplo={amplo} titulo="Pagamento" icone={<CreditCard className={icone} />}>
          <div className={amplo ? "space-y-2" : "space-y-1"} data-testid="condicao-pagamento-orcamento">
            <div className="min-w-0">
              <Label htmlFor={`${id}-tipo-pagamento`} className={rotulo}>Tipo de pagamento</Label>
              <ListaSuspensa id={`${id}-tipo-pagamento`} valor={condicao.tipo} aoEscolher={condicao.aoMudarTipo} desabilitado={bloqueado}
                vazio={condicao.tipos.length ? "Selecione o tipo" : "Nenhum tipo cadastrado"}
                opcoes={condicao.tipos.map((t) => ({ id: t.id, rotulo: t.nome }))} />
            </div>
            <div className="min-w-0">
              <Label htmlFor={`${id}-condicao`} className={rotulo}>Condição de pagamento</Label>
              <ListaSuspensa id={`${id}-condicao`} valor={condicao.valor} aoEscolher={condicao.aoMudar} desabilitado={bloqueado || !condicao.tipo}
                vazio={!condicao.tipo ? "Escolha o tipo primeiro" : condicao.opcoes.length ? "Selecione a condição" : "Nenhuma condição disponível"}
                opcoes={condicao.opcoes.map((o) => ({ id: o.id, rotulo: [o.nome, descreverAjuste(o.ajuste), o.foraDaRegra ? "exige aprovação" : ""].filter(Boolean).join(" · ") }))} />
            </div>
            {!!escolhida?.ajuste && (
              <p className={cn("text-[10px] text-muted-foreground", amplo && "flex items-start gap-1.5 rounded-md bg-muted/60 px-2 py-1.5 text-[11px]")} data-testid="ajuste-condicao">
                {amplo && <Info className="mt-px h-3.5 w-3.5 shrink-0 text-primary" />}
                <span>Preços dos itens com {descreverAjuste(escolhida.ajuste)} por esta condição.</span>
              </p>
            )}
            {condicao.primeiraCompra && !condicao.mostrarTodas && (
              <p className={cn("text-[10px] text-muted-foreground", amplo && "flex items-start gap-1.5 rounded-md bg-muted/60 px-2 py-1.5 text-[11px]")}>
                {amplo && <Info className="mt-px h-3.5 w-3.5 shrink-0 text-primary" />}
                <span>Primeira compra do cliente: pagamento à vista.</span>
              </p>
            )}
            {(escolhida?.foraDaRegra || condicao.mostrarTodas) && (
              <p role="alert" className={cn("flex items-start gap-1 rounded border border-warning/40 bg-warning/10 px-1.5 py-1 text-[10px] text-warning", amplo && "gap-1.5 rounded-md px-2 py-1.5 text-[11px]")}>
                <AlertTriangle className={cn("mt-px shrink-0", amplo ? "h-3.5 w-3.5" : "h-3 w-3")} />
                <span>
                  {escolhida?.foraDaRegra
                    ? `${escolhida.foraDaRegra}. O pedido ficará bloqueado até ser aprovado.`
                    : "Se usar uma condição fora da regra, o pedido ficará bloqueado até ser aprovado."}
                </span>
              </p>
            )}
            <div className={cn("flex flex-wrap items-center gap-x-2 gap-y-1", amplo && "border-t border-border pt-2")}>
              <label htmlFor={`${id}-todas-condicoes`} className="flex h-7 cursor-pointer items-center gap-1.5 text-[11px] text-muted-foreground">
                <Checkbox id={`${id}-todas-condicoes`} checked={condicao.mostrarTodas} disabled={bloqueado}
                  onCheckedChange={(v) => condicao.aoMudarMostrarTodas(v === true)} />
                Mostrar todas
              </label>
              {condicao.comparacao && (
                <Button type="button" variant="outline" size="sm" className="ml-auto h-7 px-2 text-[11px]" onClick={() => setComparando(true)}>
                  <Scale className="mr-1 h-3.5 w-3.5" />Comparar condições
                </Button>
              )}
            </div>
            {condicao.comparacao && (
              <CompararCondicoesDialog {...condicao.comparacao} aberto={comparando} aoFechar={() => setComparando(false)} bloqueado={bloqueado} />
            )}
          </div>
        </Secao>
      )}

      <Secao amplo={amplo} titulo="Dados do cliente" icone={<CalendarDays className={icone} />}>
        <div className={amplo ? "space-y-2" : "grid grid-cols-2 gap-1.5"}>
          <div className="min-w-0">
            <Label htmlFor={`${id}-oc`} className={rotulo}>Ordem de compra do cliente</Label>
            <Input id={`${id}-oc`} className={campo} maxLength={60} placeholder="Nº da OC" value={oc} disabled={bloqueado}
              aria-required={exigeOrdemCompra} aria-invalid={faltaOrdemCompra(!!exigeOrdemCompra, oc)}
              onChange={(e) => setOc(e.target.value)} onBlur={() => oc.trim() !== ordemCompra && aoSalvarOrdemCompra(oc.trim())} />
            {exigeOrdemCompra && <p className="mt-1 text-[11px] text-muted-foreground">Obrigatória para aprovar ou liberar este pedido.</p>}
          </div>
          <div className="min-w-0">
            <Label htmlFor={`${id}-entrega`} className={rotulo}>Entrega pedida pelo cliente</Label>
            <Input id={`${id}-entrega`} type="date" className={campo} value={dataEntrega} disabled={bloqueado}
              onChange={(e) => aoSalvarDataEntrega(e.target.value)} />
          </div>
        </div>
        {previsaoEntrega?.precisaProduzir && (
          previsaoEntrega.risco ? (
            <div role="alert" data-testid="alerta-entrega-pcp" className={cn("flex flex-col gap-1.5 rounded border border-warning/40 bg-warning/10 px-2 py-1.5 text-[11px] text-warning", !amplo && "text-[10px]")}>
              <div className="flex items-start gap-1.5">
                <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0 break-words">
                  {previsaoEntrega.bloqueado
                    ? `Grande chance de atrasar a entrega pelo PCP: ${previsaoEntrega.motivos.join(", ")}.`
                    : `Grande chance de atrasar a entrega (${previsaoEntrega.atrasoDias} dia${previsaoEntrega.atrasoDias === 1 ? "" : "s"} antes do previsto pelo PCP). Produção até ${dataBr(previsaoEntrega.terminoProducao!)}; sugira ao cliente a partir de ${dataBr(previsaoEntrega.dataSugerida!)}${previsaoEntrega.margemDias ? ` (+${previsaoEntrega.margemDias} dia${previsaoEntrega.margemDias === 1 ? "" : "s"})` : ""}.`}
                </span>
              </div>
              {previsaoEntrega.dataSugerida && !bloqueado && (
                <Button type="button" variant="outline" size="sm" className="h-7 self-start px-2 text-[11px]" onClick={() => aoSalvarDataEntrega(previsaoEntrega.dataSugerida!)}>
                  Usar {dataBr(previsaoEntrega.dataSugerida)}
                </Button>
              )}
            </div>
          ) : !dataEntrega && previsaoEntrega.dataSugerida ? (
            <div data-testid="sugestao-entrega-pcp" className={cn("flex flex-wrap items-center justify-between gap-1.5 rounded bg-muted/60 px-2 py-1.5 text-[11px] text-muted-foreground", !amplo && "text-[10px]")}>
              <span className="min-w-0 break-words">
                Sugestão do PCP: <b className="text-foreground">{dataBr(previsaoEntrega.dataSugerida)}</b> (produção até {dataBr(previsaoEntrega.terminoProducao!)}{previsaoEntrega.margemDias ? ` + ${previsaoEntrega.margemDias} d` : ""}).
              </span>
              {!bloqueado && (
                <Button type="button" variant="outline" size="sm" className="h-6 px-2 text-[11px]" onClick={() => aoSalvarDataEntrega(previsaoEntrega.dataSugerida!)}>
                  Usar data
                </Button>
              )}
            </div>
          ) : dataEntrega && previsaoEntrega.terminoProducao ? (
            <p data-testid="entrega-pcp-ok" className={cn("text-[11px] text-muted-foreground", !amplo && "text-[10px]")}>
              Prazo compatível com o PCP (produção prevista até {dataBr(previsaoEntrega.terminoProducao)}).
            </p>
          ) : null
        )}
      </Secao>

      {aoMudarRecebimentoPalete && <ExigenciasRecebimento palete={recebimentoPalete} aoMudarPalete={aoMudarRecebimentoPalete} bloqueado={bloqueado} />}

      {tipo === "pedido" && pendencias.length > 0 && (
        <Secao amplo={amplo} titulo="Aprovação" icone={<ShieldAlert className="h-3.5 w-3.5 text-warning" />}>
          <div className="space-y-1" role="status">
            <p className={rotulo}>
              {etapaSalva === "aguardando_aprovacao" ? "Aguardando aprovação por:" : jaEhPedido ? "Aprovado com exceções:" : "Este pedido irá para aprovação por:"}
            </p>
            <SinalizadoresPendencias pendencias={pendencias} />
          </div>
        </Secao>
      )}
    </div>
  );
}
