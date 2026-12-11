import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { AlertTriangle, Scale } from "lucide-react";
import { ListaSuspensa } from "./ListaSuspensa";
import { Button } from "@/components/ui/button";
import { CompararCondicoesDialog, type DadosComparacaoCondicoes } from "./CompararCondicoesDialog";
import { cn } from "@/lib/utils";
import { descreverAjuste, type OpcaoCondicao } from "@/lib/orcamento/condicoesPagamento";
import { rotuloEstagio, tipoDoDocumento, type TipoDocumento } from "@/lib/orcamento/estagiosPedido";
import { SinalizadoresPendencias } from "./SinalizadoresPendencias";
import type { PendenciaAprovacao } from "@/lib/orcamento/pendenciasAprovacao";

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
  /** Motivos que mandarão o pedido para aprovação (prévia) ou que já estão gravados. */
  pendencias: PendenciaAprovacao[];
  bloqueado?: boolean;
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

const TIPOS: { id: TipoDocumento; rotulo: string }[] = [{ id: "orcamento", rotulo: "Orçamento" }, { id: "pedido", rotulo: "Pedido" }];

/** Tipo do documento (orçamento ou pedido), ordem de compra do cliente e data de entrega pedida. */
export function DadosPedidoOrcamento({ id, tipo, aoMudarTipo, etapaSalva, ordemCompra, aoSalvarOrdemCompra, dataEntrega, aoSalvarDataEntrega, pendencias, bloqueado, condicao }: Props) {
  const [oc, setOc] = useState(ordemCompra);
  const [comparando, setComparando] = useState(false);
  useEffect(() => { setOc(ordemCompra); }, [ordemCompra]);
  const escolhida = condicao?.opcoes.find((o) => o.id === condicao.valor);
  const jaEhPedido = !!etapaSalva && tipoDoDocumento(etapaSalva) === "pedido";

  return (
    <div className="space-y-1.5 rounded border border-border/60 bg-muted/30 p-2" data-testid="dados-pedido-orcamento">
      <div className="flex flex-wrap items-center gap-1.5">
        <div role="radiogroup" aria-label="Tipo do documento" className="flex rounded-md border border-border bg-background p-0.5">
          {TIPOS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={tipo === t.id}
              disabled={bloqueado}
              onClick={() => tipo !== t.id && aoMudarTipo(t.id)}
              className={cn("rounded px-2.5 py-0.5 text-[11px] font-medium transition-colors disabled:opacity-60",
                tipo === t.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
            >
              {t.rotulo}
            </button>
          ))}
        </div>
        {jaEhPedido && <Badge variant="outline" className="text-[10px]" data-testid="estagio-pedido">{rotuloEstagio(etapaSalva)}</Badge>}
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <div className="min-w-0">
          <Label htmlFor={`${id}-oc`} className="text-[10px] text-muted-foreground">Ordem de compra do cliente</Label>
          <Input id={`${id}-oc`} className="h-7 text-xs" maxLength={60} placeholder="Nº da OC" value={oc} disabled={bloqueado}
            onChange={(e) => setOc(e.target.value)} onBlur={() => oc.trim() !== ordemCompra && aoSalvarOrdemCompra(oc.trim())} />
        </div>
        <div className="min-w-0">
          <Label htmlFor={`${id}-entrega`} className="text-[10px] text-muted-foreground">Entrega pedida pelo cliente</Label>
          <Input id={`${id}-entrega`} type="date" className="h-7 text-xs" value={dataEntrega} disabled={bloqueado}
            onChange={(e) => aoSalvarDataEntrega(e.target.value)} />
        </div>
      </div>
      {condicao && (
        <div className="space-y-1" data-testid="condicao-pagamento-orcamento">
          <div className="grid grid-cols-1 gap-1.5">
            <div className="min-w-0">
              <Label htmlFor={`${id}-tipo-pagamento`} className="text-[10px] text-muted-foreground">Tipo de pagamento</Label>
              <ListaSuspensa id={`${id}-tipo-pagamento`} valor={condicao.tipo} aoEscolher={condicao.aoMudarTipo} desabilitado={bloqueado}
                vazio={condicao.tipos.length ? "Selecione o tipo" : "Nenhum tipo cadastrado"}
                opcoes={condicao.tipos.map((t) => ({ id: t.id, rotulo: t.nome }))} />
            </div>
            <div className="min-w-0">
              <Label htmlFor={`${id}-condicao`} className="text-[10px] text-muted-foreground">Condição de pagamento</Label>
              <ListaSuspensa id={`${id}-condicao`} valor={condicao.valor} aoEscolher={condicao.aoMudar} desabilitado={bloqueado || !condicao.tipo}
                vazio={!condicao.tipo ? "Escolha o tipo primeiro" : condicao.opcoes.length ? "Selecione a condição" : "Nenhuma condição disponível"}
                opcoes={condicao.opcoes.map((o) => ({ id: o.id, rotulo: [o.nome, descreverAjuste(o.ajuste), o.foraDaRegra ? "exige aprovação" : ""].filter(Boolean).join(" · ") }))} />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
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
          {!!escolhida?.ajuste && (
            <p className="text-[10px] text-muted-foreground" data-testid="ajuste-condicao">Preços dos itens com {descreverAjuste(escolhida.ajuste)} por esta condição.</p>
          )}
          {condicao.primeiraCompra && !condicao.mostrarTodas && (
            <p className="text-[10px] text-muted-foreground">Primeira compra do cliente: pagamento à vista.</p>
          )}
          {(escolhida?.foraDaRegra || condicao.mostrarTodas) && (
            <p role="alert" className="flex items-start gap-1 rounded border border-warning/40 bg-warning/10 px-1.5 py-1 text-[10px] text-warning">
              <AlertTriangle className="mt-px h-3 w-3 shrink-0" />
              <span>
                {escolhida?.foraDaRegra
                  ? `${escolhida.foraDaRegra}. O pedido ficará bloqueado até ser aprovado.`
                  : "Se usar uma condição fora da regra, o pedido ficará bloqueado até ser aprovado."}
              </span>
            </p>
          )}
        </div>
      )}
      {tipo === "pedido" && pendencias.length > 0 && (
        <div className="space-y-1" role="status">
          <p className="text-[10px] text-muted-foreground">
            {etapaSalva === "aguardando_aprovacao" ? "Aguardando aprovação por:" : jaEhPedido ? "Aprovado com exceções:" : "Este pedido irá para aprovação por:"}
          </p>
          <SinalizadoresPendencias pendencias={pendencias} />
        </div>
      )}
    </div>
  );
}
