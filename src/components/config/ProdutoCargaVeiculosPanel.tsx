import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Loader2, Truck, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatarCubagem, type DadosCubagemProduto } from "@/lib/cubagem/calculosCubagem";
import {
  analisarPedidoNosVeiculos,
  calcularCapacidadeNosVeiculos,
  extrairVolumeEfetivoProduto,
  veiculoTemCubagemEPeso,
  type VeiculoParaCapacidade,
} from "@/lib/cubagem/capacidadeVeiculosProduto";
import { cn } from "@/lib/utils";

interface Props {
  dados: DadosCubagemProduto;
  estabelecimentoId?: string | null;
  unidade?: string;
  onFechar: () => void;
}

const fmt = (n: number) => n.toLocaleString("pt-BR");
const fmtDec = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

export function ProdutoCargaVeiculosPanel({ dados, estabelecimentoId, unidade, onFechar }: Props) {
  const [veiculos, setVeiculos] = useState<VeiculoParaCapacidade[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [qtdPedidoTexto, setQtdPedidoTexto] = useState("");

  useEffect(() => {
    let ativo = true;
    (async () => {
      setCarregando(true);
      setErro(null);
      try {
        let query = supabase
          .from("cv_vehicles")
          .select("id,name,plate,vehicle_type,comprimento_interno_cm,largura_interna_cm,altura_interna_cm,capacidade_peso_kg,tara_kg,peso_bruto_maximo_kg")
          .eq("active", true)
          .order("name");
        if (estabelecimentoId) query = query.eq("estabelecimento_id", estabelecimentoId);
        const { data, error } = await query;
        if (error) throw error;
        if (ativo) setVeiculos(((data ?? []) as VeiculoParaCapacidade[]).filter(veiculoTemCubagemEPeso));
      } catch {
        if (ativo) setErro("Não foi possível carregar os veículos cadastrados.");
      } finally {
        if (ativo) setCarregando(false);
      }
    })();
    return () => { ativo = false; };
  }, [estabelecimentoId]);

  const un = (unidade || "un").trim();
  const efetivo = useMemo(() => extrairVolumeEfetivoProduto(dados), [dados]);
  const capacidades = useMemo(
    () => calcularCapacidadeNosVeiculos(dados, veiculos),
    [dados, veiculos],
  );
  const qtdPedido = Number(qtdPedidoTexto);
  const analise = useMemo(
    () => (efetivo ? analisarPedidoNosVeiculos(qtdPedido, efetivo.itensPorVolume, capacidades) : null),
    [efetivo, qtdPedido, capacidades],
  );

  const rotuloVol = (n: number) => {
    if (!efetivo?.agrupado) return "";
    const nome = efetivo.tipoAgrupamento === "palete" ? (n === 1 ? "palete" : "paletes") : (n === 1 ? "caixa" : "caixas");
    return ` (${fmt(n)} ${nome})`;
  };

  return (
    <Card className="border-primary/40">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-sm sm:text-base">
              <Truck className="h-4 w-4 text-primary shrink-0" />
              Carga máxima por veículo e veículo ideal
            </CardTitle>
            <CardDescription>
              Considera dimensões, separação em caixa/palete, empilhamento e limite de peso de todos os veículos com cubagem e peso cadastrados.
            </CardDescription>
          </div>
          <Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={onFechar} title="Fechar">
            <X className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {!efetivo ? (
          <p className="rounded-md border bg-muted/40 p-3 text-xs sm:text-sm text-muted-foreground">
            Informe as dimensões e o peso do item (ou da caixa/palete na separação) para calcular a carga máxima em cada veículo.
          </p>
        ) : carregando ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />Carregando veículos com cubagem e peso...
          </div>
        ) : erro ? (
          <p className="text-sm text-destructive">{erro}</p>
        ) : capacidades.length === 0 ? (
          <p className="rounded-md border bg-muted/40 p-3 text-xs sm:text-sm text-muted-foreground">
            Nenhum veículo ativo com medidas internas e capacidade de peso cadastradas foi encontrado.
          </p>
        ) : (
          <>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="w-full sm:max-w-xs space-y-1.5">
                <Label htmlFor="produto-simular-qtd-pedido" className="text-xs sm:text-sm">
                  Quantidade do pedido ({un})
                </Label>
                <Input
                  id="produto-simular-qtd-pedido"
                  type="number"
                  inputMode="numeric"
                  min="1"
                  step="1"
                  placeholder="Digite para encontrar o veículo ideal"
                  value={qtdPedidoTexto}
                  onChange={e => setQtdPedidoTexto(e.target.value)}
                />
              </div>
              {qtdPedidoTexto && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setQtdPedidoTexto("")}>
                  Limpar quantidade
                </Button>
              )}
            </div>

            {analise && analise.veiculoIdeal && (
              <div className="rounded-lg border border-primary/50 bg-accent/40 p-3.5 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
                  <span className="text-sm font-semibold text-foreground">
                    {analise.cabeEmUmaViagem
                      ? `Veículo ideal: ${analise.veiculoIdeal.veiculo.name}`
                      : `Maior veículo (${analise.veiculoIdeal.veiculo.name}): ${analise.viagensNecessarias} viagens`}
                  </span>
                  <Badge variant="outline" className="font-mono text-xs">{analise.veiculoIdeal.veiculo.plate}</Badge>
                  <Badge className="text-xs">{fmtDec(analise.aproveitamentoPct)}% da carga</Badge>
                </div>
                <p className="text-xs sm:text-sm text-foreground">
                  {analise.faltamUnidades === 0
                    ? "Carga completa! Não há espaço sobrando nesse veículo."
                    : analise.cabeEmUmaViagem
                      ? `Faltam ${fmt(analise.faltamUnidades)} ${un}${rotuloVol(analise.faltamVolumes)} para a carga ficar completa.`
                      : `Faltam ${fmt(analise.faltamUnidades)} ${un}${rotuloVol(analise.faltamVolumes)} para completar a última viagem.`}
                </p>
              </div>
            )}

            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {capacidades.map(cap => {
                const ehIdeal = analise?.veiculoIdeal?.veiculo.id === cap.veiculo.id;
                const cabePedido = analise ? cap.maxVolumes >= analise.volumesNecessarios : false;
                const faltaUn = analise && cabePedido ? Math.max(0, cap.maxUnidades - analise.quantidadePedido) : null;
                const faltaVol = analise && cabePedido ? Math.max(0, cap.maxVolumes - analise.volumesNecessarios) : null;
                return (
                  <div
                    key={cap.veiculo.id}
                    className={cn(
                      "rounded-lg border p-3 space-y-2 min-w-0",
                      ehIdeal ? "border-primary bg-accent/30" : "bg-card",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate" title={cap.veiculo.name}>{cap.veiculo.name}</p>
                        <p className="text-xs text-muted-foreground font-mono">{cap.veiculo.plate}</p>
                      </div>
                      {ehIdeal && <Badge className="shrink-0 text-[10px]">Ideal</Badge>}
                    </div>

                    <div className="text-xs text-muted-foreground flex flex-wrap gap-x-3 gap-y-0.5">
                      <span>{formatarCubagem(cap.volumeVeiculoM3)}</span>
                      <span>Cap.: {fmt(Math.round(cap.capacidadePesoKg))} kg</span>
                    </div>

                    <div className="rounded-md bg-muted/40 p-2 space-y-0.5">
                      <p className="text-[11px] text-muted-foreground">Carga máxima</p>
                      {cap.maxUnidades === 0 ? (
                        <p className="text-sm font-semibold text-destructive">Não comporta o item</p>
                      ) : (
                        <>
                          <p className="text-base font-bold text-primary tabular-nums">
                            {fmt(cap.maxUnidades)} {un}
                            <span className="text-xs font-medium text-foreground">{rotuloVol(cap.maxVolumes)}</span>
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {cap.maxCamadas} camada(s) · {fmtDec(cap.pesoCargaMaximaKg)} kg · limite por {cap.limitante === "peso" ? "peso" : "espaço"}
                          </p>
                        </>
                      )}
                    </div>

                    {analise && cap.maxUnidades > 0 && (
                      <p className={cn("text-xs", cabePedido ? "text-foreground" : "text-muted-foreground")}>
                        {cabePedido
                          ? faltaUn === 0
                            ? "Carga completa para este pedido"
                            : `Faltam ${fmt(faltaUn!)} ${un}${rotuloVol(faltaVol!)} para completar`
                          : `Comporta até ${fmt(cap.maxUnidades)} ${un} por viagem`}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}