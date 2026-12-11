import { useEffect, useState } from "react";
import { AlertTriangle, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { MAX_CONDICOES_COMPARADAS, descreverAjuste, simularCondicao, type CondicaoRegra } from "@/lib/orcamento/condicoesPagamento";
import { ListaSuspensa } from "./ListaSuspensa";

const moeda = (valor: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(valor);

export interface DadosComparacaoCondicoes {
  /** Todas as condições ativas da empresa, de qualquer tipo de pagamento. */
  condicoes: CondicaoRegra[];
  tipos: { id: string; nome: string }[];
  valorPedido: number;
  /** Ajuste da condição atual, já embutido no valor do pedido. */
  ajusteAtual: number;
  primeiraCompra: boolean;
  escolhidaId: string;
  aoUsar: (id: string) => void;
}

interface Props extends DadosComparacaoCondicoes { aberto: boolean; aoFechar: () => void; bloqueado?: boolean }

/** Simula até três condições de pagamento lado a lado sobre o pedido atual, sem alterar nada até o vendedor escolher uma. */
export function CompararCondicoesDialog({ aberto, aoFechar, condicoes, tipos, valorPedido, ajusteAtual, primeiraCompra, escolhidaId, aoUsar, bloqueado }: Props) {
  const [escolhas, setEscolhas] = useState<string[]>([]);
  useEffect(() => {
    if (aberto) setEscolhas([escolhidaId, ...Array(MAX_CONDICOES_COMPARADAS).fill("")].slice(0, MAX_CONDICOES_COMPARADAS));
  }, [aberto]);

  const nomeTipo = (id?: string | null) => tipos.find((t) => t.id === id)?.nome ?? "";
  const simulacoes = escolhas.map((id) => {
    const c = condicoes.find((x) => x.id === id);
    return c ? { c, s: simularCondicao(c, valorPedido, ajusteAtual, primeiraCompra) } : null;
  });
  const menor = Math.min(...simulacoes.filter(Boolean).map((x) => x!.s.total));
  const comparando = simulacoes.filter(Boolean).length > 1;

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && aoFechar()}>
      <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] max-w-3xl gap-3 overflow-y-auto overflow-x-hidden p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base"><Scale className="h-4 w-4 text-primary" />Comparar condições de pagamento</DialogTitle>
          <DialogDescription className="text-xs">
            Escolha até {MAX_CONDICOES_COMPARADAS} condições para simular sobre este pedido. Nada muda no pedido até você clicar em “Usar esta condição”.
          </DialogDescription>
        </DialogHeader>
        {valorPedido <= 0 && <p className="text-xs text-muted-foreground">Adicione itens ao carrinho para ver os valores.</p>}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {escolhas.map((id, i) => {
            const sim = simulacoes[i];
            const opcoes = condicoes
              .filter((c) => c.ativo !== false && (c.id === id || !escolhas.includes(c.id)))
              .map((c) => ({ id: c.id, rotulo: [c.nome, nomeTipo(c.tipo_pagamento_id)].filter(Boolean).join(" · ") }));
            return (
              <section key={i} data-testid={`comparar-condicao-${i + 1}`}
                className={cn("flex min-w-0 flex-col gap-2 rounded-lg border p-3", sim && comparando && sim.s.total === menor ? "border-primary/50 bg-primary/5" : "border-border bg-card")}>
                <div className="min-w-0">
                  <Label htmlFor={`comparar-condicao-${i}`} className="text-[10px] text-muted-foreground">Condição {i + 1}</Label>
                  <ListaSuspensa id={`comparar-condicao-${i}`} valor={id} opcoes={opcoes} vazio={opcoes.length ? "Selecione" : "Sem outras condições"}
                    aoEscolher={(v) => setEscolhas((atual) => atual.map((x, k) => (k === i ? v : x)))} />
                </div>
                {sim ? (
                  <>
                    <div>
                      <p className="text-[10px] text-muted-foreground">Total do pedido</p>
                      <p className="break-words text-lg font-bold text-foreground">{moeda(sim.s.total)}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {sim.s.ajuste ? `${descreverAjuste(sim.s.ajuste)} (${sim.s.diferenca > 0 ? "+" : "−"} ${moeda(Math.abs(sim.s.diferenca))})` : "Sem ajuste no preço"}
                      </p>
                      {comparando && sim.s.total === menor && <p className="text-[11px] font-medium text-primary">Menor total</p>}
                    </div>
                    <dl className="space-y-0.5 text-[11px]">
                      <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Tipo</dt><dd className="min-w-0 break-words text-right font-medium">{nomeTipo(sim.c.tipo_pagamento_id) || "Qualquer tipo"}</dd></div>
                      <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Parcelas</dt><dd className="font-medium">{sim.s.parcelas.length}x</dd></div>
                    </dl>
                    <ol className="max-h-40 space-y-0.5 overflow-y-auto rounded-md bg-muted/60 p-2 text-[11px]">
                      {sim.s.parcelas.map((p) => (
                        <li key={p.numero} className="flex justify-between gap-2">
                          <span className="text-muted-foreground">{p.numero}ª · {p.dias ? `${p.dias} dias` : "à vista"}</span>
                          <span className="font-medium tabular-nums text-foreground">{moeda(p.valor)}</span>
                        </li>
                      ))}
                    </ol>
                    {sim.s.foraDaRegra && (
                      <p role="alert" className="flex items-start gap-1 rounded border border-warning/40 bg-warning/10 px-1.5 py-1 text-[10px] text-warning">
                        <AlertTriangle className="mt-px h-3 w-3 shrink-0" />
                        <span>{sim.s.foraDaRegra}. O pedido ficará bloqueado até ser aprovado.</span>
                      </p>
                    )}
                    <Button size="sm" className="mt-auto h-8 w-full text-xs" variant={id === escolhidaId ? "outline" : "default"}
                      disabled={bloqueado || id === escolhidaId} onClick={() => { aoUsar(id); aoFechar(); }}>
                      {id === escolhidaId ? "Condição atual" : "Usar esta condição"}
                    </Button>
                  </>
                ) : (
                  <p className="py-6 text-center text-[11px] text-muted-foreground">Escolha uma condição para simular.</p>
                )}
              </section>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
