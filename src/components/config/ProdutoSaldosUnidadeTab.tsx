import { etapaEhVenda } from "@/lib/orcamento/estagiosPedido";
import { useEffect, useMemo, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, Boxes, Building2, Calculator, Factory, Loader2, ShoppingCart } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { qtd } from "@/lib/estoque/contexto";
import { ETAPAS_ABERTAS } from "@/lib/orcamento/pedidosAbertos";
import {
  calcularAnaliseEstoquePorFilial,
  isStatusProducao,
  type AnaliseEstoqueConsolidada,
  type PedidoItemAnaliseInput,
  type SaldoFilialInput,
  type UnidadeAnaliseInput,
} from "@/lib/estoque/analiseEstoqueFilial";

const sb = supabase as any;

export function ProdutoSaldosUnidadeTab({
  produtoId,
  estabelecimentoId,
  unidadeMedida,
  saldoGeral,
}: {
  produtoId?: string;
  estabelecimentoId: string;
  unidadeMedida?: string | null;
  saldoGeral?: number | null;
}) {
  const [unidades, setUnidades] = useState<UnidadeAnaliseInput[]>([]);
  const [saldos, setSaldos] = useState<SaldoFilialInput[]>([]);
  const [pedidos, setPedidos] = useState<PedidoItemAnaliseInput[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!produtoId || !estabelecimentoId) return;
    let ativo = true;
    setLoading(true);
    Promise.all([
      sb.from("unidades").select("id, nome, cidade, uf, cnpj").eq("estabelecimento_id", estabelecimentoId).order("nome"),
      sb.from("estoque_saldos_unidade").select("unidade_id, saldo, estoque_minimo, updated_at").eq("estabelecimento_id", estabelecimentoId).eq("produto_id", produtoId),
      sb.from("orcamento_itens").select("quantidade, orcamentos!inner(id, unidade_id, etapa, status, estabelecimento_id)").eq("produto_id", produtoId).eq("orcamentos.estabelecimento_id", estabelecimentoId).in("orcamentos.etapa", [...ETAPAS_ABERTAS, "finalizado"]),
      sb.from("notas_fiscais").select("orcamento_id").eq("estabelecimento_id", estabelecimentoId).eq("tipo", "saida").in("status", ["pronta", "emitida"]),
      sb.from("pedido_tracking").select("orcamento_id, status_atual").eq("estabelecimento_id", estabelecimentoId),
      sb.from("pedidos_ecommerce_itens").select("quantidade, pedidos_ecommerce!inner(id, status, estabelecimento_id)").eq("produto_id", produtoId).eq("pedidos_ecommerce.estabelecimento_id", estabelecimentoId).not("pedidos_ecommerce.status", "in", "(cancelado,entregue)"),
    ]).then(([uRes, sRes, oRes, nfRes, trRes, ecomRes]: any[]) => {
      if (!ativo) return;
      setUnidades(uRes.data ?? []);
      setSaldos(
        (sRes.data ?? []).map((s: any) => ({
          unidade_id: s.unidade_id,
          saldo: Number(s.saldo ?? 0),
          estoque_minimo: Number(s.estoque_minimo ?? 0),
          updated_at: s.updated_at ?? null,
        }))
      );
      const faturados = new Set((nfRes.data ?? []).map((x: any) => x.orcamento_id).filter(Boolean));
      const trackingPorOrc = new Map<string, string>();
      for (const t of trRes.data ?? []) {
        if (t.orcamento_id) trackingPorOrc.set(t.orcamento_id, t.status_atual ?? "");
      }
      const listaPedidos: PedidoItemAnaliseInput[] = [];
      for (const it of oRes.data ?? []) {
        const orc = it.orcamentos;
        if (!orc || faturados.has(orc.id)) continue;
        const trackStatus = trackingPorOrc.get(orc.id);
        const emProducao = isStatusProducao(trackStatus);
        const comprometido = etapaEhVenda(orc.etapa) || emProducao;
        listaPedidos.push({
          unidade_id: orc.unidade_id ?? null,
          status: emProducao ? "em_producao" : (orc.etapa || orc.status || "orcamento"),
          quantidade: Number(it.quantidade ?? 0),
          comprometido,
          em_producao: emProducao,
        });
      }
      for (const it of ecomRes.data ?? []) {
        const ped = it.pedidos_ecommerce;
        if (!ped) continue;
        listaPedidos.push({
          unidade_id: null,
          status: ped.status || "pendente",
          quantidade: Number(it.quantidade ?? 0),
          comprometido: true,
          em_producao: isStatusProducao(ped.status),
        });
      }
      setPedidos(listaPedidos);
      setLoading(false);
    });
    return () => { ativo = false; };
  }, [produtoId, estabelecimentoId]);

  const analise: AnaliseEstoqueConsolidada = useMemo(
    () => calcularAnaliseEstoquePorFilial(unidades, saldos, pedidos),
    [unidades, saldos, pedidos]
  );

  if (!produtoId) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-sm text-muted-foreground">
          Salve o produto primeiro para visualizar o saldo e a análise de estoque por filial.
        </CardContent>
      </Card>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Carregando análise de estoque por filial...
      </div>
    );
  }

  const { totais, filiais, semFilial } = analise;
  const geral = Number(saldoGeral ?? 0);
  const un = unidadeMedida || "UN";

  return (
    <div className="space-y-4 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 p-3">
        <div className="flex items-center gap-2 min-w-0">
          <Calculator className="h-4 w-4 shrink-0 text-primary" />
          <div className="min-w-0">
            <p className="text-sm font-medium">Análise de estoque por filial</p>
            <p className="text-xs text-muted-foreground">
              Disponível = Saldo atual + Produção em andamento − Pedidos comprometidos
            </p>
          </div>
        </div>
        {Math.abs(geral - totais.saldoAtual) > 0.0001 && (
          <Badge variant="outline">Saldo geral cadastrado: {qtd(geral)} {un}</Badge>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2.5 min-[640px]:grid-cols-3 2xl:grid-cols-6">
        <div className="rounded-lg border border-border bg-muted/20 p-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground"><span>Saldo atual</span><Boxes className="h-3.5 w-3.5" /></div>
          <p className="mt-1 text-lg font-semibold text-foreground tabular-nums">{qtd(totais.saldoAtual)} <span className="text-xs font-normal text-muted-foreground">{un}</span></p>
        </div>
        <div className="rounded-lg border border-border bg-muted/20 p-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground"><span>Produção</span><Factory className="h-3.5 w-3.5 text-primary" /></div>
          <p className="mt-1 text-lg font-semibold text-foreground tabular-nums">+{qtd(totais.producaoEmAndamento)} <span className="text-xs font-normal text-muted-foreground">{un}</span></p>
        </div>
        <div className="rounded-lg border border-border bg-muted/20 p-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground"><span>Pedidos aprov.</span><ShoppingCart className="h-3.5 w-3.5" /></div>
          <p className="mt-1 text-lg font-semibold text-foreground tabular-nums">−{qtd(totais.pedidosComprometidos)} <span className="text-xs font-normal text-muted-foreground">{un}</span></p>
        </div>
        <div className="rounded-lg border border-border bg-muted/20 p-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground"><span>Em aberto</span><ShoppingCart className="h-3.5 w-3.5 opacity-60" /></div>
          <p className="mt-1 text-lg font-semibold text-muted-foreground tabular-nums">{qtd(totais.pedidosEmAberto)} <span className="text-xs font-normal">{un}</span></p>
        </div>
        <div className="rounded-lg border border-border bg-muted/20 p-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground"><span>Mínimo total</span><AlertTriangle className="h-3.5 w-3.5" /></div>
          <p className="mt-1 text-lg font-semibold text-foreground tabular-nums">{qtd(totais.estoqueMinimo)} <span className="text-xs font-normal text-muted-foreground">{un}</span></p>
        </div>
        <div className="rounded-lg border border-border bg-muted/20 p-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground"><span>Disponível</span><Calculator className="h-3.5 w-3.5 text-primary" /></div>
          <p className={`mt-1 text-lg font-semibold tabular-nums ${totais.saldoDisponivel < 0 || totais.necessidadeMinimo > 0 ? "text-destructive" : "text-foreground"}`}>
            {qtd(totais.saldoDisponivel)} <span className="text-xs font-normal text-muted-foreground">{un}</span>
          </p>
        </div>
      </div>

      {totais.porStatus.length > 0 && (
        <div className="rounded-lg border border-border bg-card p-3 space-y-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Pedidos por status</p>
          <div className="flex flex-wrap gap-2">
            {totais.porStatus.map((st) => (
              <Badge key={`${st.status}-${st.comprometido}`} variant={st.comprometido ? "default" : "outline"} className="gap-1.5 font-normal">
                <span>{st.label}:</span>
                <span className="font-semibold tabular-nums">{qtd(st.quantidade)} {un}</span>
              </Badge>
            ))}
          </div>
          {semFilial.porStatus.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Inclui {qtd(semFilial.pedidosComprometidos + semFilial.pedidosEmAberto)} {un} em pedidos sem filial vinculada (considerados no total consolidado).
            </p>
          )}
        </div>
      )}

      {!filiais.length ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            Nenhuma unidade (filial) cadastrada nesta empresa.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {filiais.map((f) => (
            <Card key={f.unidadeId}>
              <CardContent className="space-y-3 p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 font-semibold text-sm text-foreground">
                      <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="truncate">{f.nome}</span>
                    </div>
                    <p className="text-xs text-muted-foreground truncate">
                      {[f.cidade && f.uf ? `${f.cidade}/${f.uf}` : f.uf, f.updatedAt ? `Atualizado em ${new Date(f.updatedAt).toLocaleString("pt-BR")}` : "Sem movimentação"].filter(Boolean).join(" • ")}
                    </p>
                  </div>
                  <Badge variant={f.situacao === "critico" ? "destructive" : f.situacao === "abaixo_minimo" ? "secondary" : "outline"} className="shrink-0">
                    {f.situacao === "critico" ? "Saldo negativo" : f.situacao === "abaixo_minimo" ? `Repor ${qtd(f.necessidadeMinimo)} ${un}` : "OK"}
                  </Badge>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-md border border-border/60 bg-muted/20 p-2.5 text-xs">
                  <div>
                    <span className="text-muted-foreground">Saldo atual</span>
                    <p className="font-semibold text-foreground tabular-nums">{qtd(f.saldoAtual)} {un}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Produção</span>
                    <p className="font-semibold text-foreground tabular-nums">+{qtd(f.producaoEmAndamento)} {un}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Ped. aprov.</span>
                    <p className="font-semibold text-foreground tabular-nums">−{qtd(f.pedidosComprometidos)} {un}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Em aberto</span>
                    <p className="font-medium text-muted-foreground tabular-nums">{qtd(f.pedidosEmAberto)} {un}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Mínimo filial</span>
                    <p className="font-semibold text-foreground tabular-nums">{qtd(f.estoqueMinimo)} {un}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Disponível</span>
                    <p className={`font-bold tabular-nums ${f.situacao !== "ok" ? "text-destructive" : "text-foreground"}`}>{qtd(f.saldoDisponivel)} {un}</p>
                  </div>
                </div>

                {f.porStatus.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {f.porStatus.map((st) => (
                      <Badge key={`${f.unidadeId}-${st.status}-${st.comprometido}`} variant="outline" className="text-[11px] font-normal">
                        {st.label}: {qtd(st.quantidade)} {un}
                      </Badge>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}