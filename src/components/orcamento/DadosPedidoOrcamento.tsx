import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { AlertTriangle, Check, ChevronDown } from "lucide-react";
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
  };
}

/**
 * Lista que abre logo abaixo do campo, com a mesma largura dele.
 * Não trava a rolagem da página, então a tela não se desloca ao abrir, e a lista nunca sai do quadro.
 */
function ListaSuspensa({ id, valor, opcoes, vazio, desabilitado, aoEscolher }: {
  id: string; valor: string; opcoes: { id: string; rotulo: string }[]; vazio: string; desabilitado?: boolean; aoEscolher: (id: string) => void;
}) {
  const [aberta, setAberta] = useState(false);
  const atual = opcoes.find((o) => o.id === valor);
  return (
    <Popover open={aberta} onOpenChange={setAberta}>
      <PopoverTrigger asChild>
        <button id={id} type="button" role="combobox" aria-expanded={aberta} aria-haspopup="listbox" disabled={desabilitado || opcoes.length === 0}
          className="flex h-7 w-full min-w-0 items-center justify-between gap-1 rounded-md border border-input bg-background px-2 text-left text-xs disabled:cursor-not-allowed disabled:opacity-60">
          <span className={cn("min-w-0 flex-1 truncate", !atual && "text-muted-foreground")}>{atual?.rotulo ?? vazio}</span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={2} collisionPadding={8} role="listbox"
        className="w-[var(--radix-popover-trigger-width)] max-h-[min(14rem,var(--radix-popover-content-available-height))] overflow-y-auto rounded-md p-1">
        {opcoes.map((o) => (
          <button key={o.id} type="button" role="option" aria-selected={o.id === valor}
            onClick={() => { setAberta(false); if (o.id !== valor) aoEscolher(o.id); }}
            className="flex w-full items-start gap-1.5 rounded px-2 py-1.5 text-left text-xs hover:bg-muted focus:bg-muted focus:outline-none">
            <Check className={cn("mt-0.5 h-3 w-3 shrink-0", o.id === valor ? "opacity-100" : "opacity-0")} />
            <span className="min-w-0 break-words">{o.rotulo}</span>
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}

const TIPOS: { id: TipoDocumento; rotulo: string }[] = [{ id: "orcamento", rotulo: "Orçamento" }, { id: "pedido", rotulo: "Pedido" }];

/** Tipo do documento (orçamento ou pedido), ordem de compra do cliente e data de entrega pedida. */
export function DadosPedidoOrcamento({ id, tipo, aoMudarTipo, etapaSalva, ordemCompra, aoSalvarOrdemCompra, dataEntrega, aoSalvarDataEntrega, pendencias, bloqueado, condicao }: Props) {
  const [oc, setOc] = useState(ordemCompra);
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
          <div className="flex flex-wrap items-center gap-x-2">
            <label htmlFor={`${id}-todas-condicoes`} className="flex h-7 cursor-pointer items-center gap-1.5 text-[11px] text-muted-foreground">
              <Checkbox id={`${id}-todas-condicoes`} checked={condicao.mostrarTodas} disabled={bloqueado}
                onCheckedChange={(v) => condicao.aoMudarMostrarTodas(v === true)} />
              Mostrar todas
            </label>
          </div>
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
