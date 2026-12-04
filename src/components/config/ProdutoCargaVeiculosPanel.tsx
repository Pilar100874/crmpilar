import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, CheckCircle2, Loader2, Package, Truck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SimuladorCargaCanvas3D } from "@/components/cubagem/SimuladorCargaCanvas3D";
import { formatarCubagem, type DadosCubagemProduto } from "@/lib/cubagem/calculosCubagem";
import {
  analisarPedidoNosVeiculos,
  calcularCapacidadeNosVeiculos,
  extrairVolumeEfetivoProduto,
  veiculoTemCubagemEPeso,
  type VeiculoParaCapacidade,
} from "@/lib/cubagem/capacidadeVeiculosProduto";
import { simularCarga, volumeDoProduto } from "@/lib/cubagem/planejamentoCarga";
import { useSimulador3DStore } from "@/lib/cubagem/simuladorStore";
import { cn } from "@/lib/utils";

interface Props {
  produtoId: string;
  nomeProduto: string;
  codigoProduto?: string | null;
  dados: DadosCubagemProduto;
  estabelecimentoId?: string | null;
  unidade?: string;
  onFechar: () => void;
}

const fmt = (n: number) => n.toLocaleString("pt-BR");
const fmtDec = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const LIMITE_VOLUMES_3D = 1500;

export function ProdutoCargaVeiculosPanel({
  produtoId,
  nomeProduto,
  codigoProduto,
  dados,
  estabelecimentoId,
  unidade,
  onFechar,
}: Props) {
  const [veiculos, setVeiculos] = useState<VeiculoParaCapacidade[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [qtdPedidoTexto, setQtdPedidoTexto] = useState("");
  const [veiculoSelId, setVeiculoSelId] = useState("");
  const [modo3D, setModo3D] = useState<"maxima" | "pedido">("maxima");

  const configurarAnimacao = useSimulador3DStore(s => s.configurarAnimacao);
  const setModoRaioX = useSimulador3DStore(s => s.setModoRaioX);
  const setModoVisualizacao = useSimulador3DStore(s => s.setModoVisualizacao);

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

  // Seleciona automaticamente o veículo ideal quando digita o pedido, ou o primeiro veículo apto
  useEffect(() => {
    if (analise?.veiculoIdeal) {
      setVeiculoSelId(analise.veiculoIdeal.veiculo.id);
      setModo3D("pedido");
      return;
    }
    setModo3D("maxima");
    if (!veiculoSelId && capacidades.length > 0) {
      const primeiroApto = capacidades.find(c => c.maxVolumes > 0) ?? capacidades[0];
      if (primeiroApto) setVeiculoSelId(primeiroApto.veiculo.id);
    }
  }, [analise?.veiculoIdeal?.veiculo.id, capacidades]);

  const capSelecionada = capacidades.find(c => c.veiculo.id === veiculoSelId) ?? capacidades[0] ?? null;

  const cena3D = useMemo(() => {
    if (!efetivo || !capSelecionada || capSelecionada.maxVolumes <= 0) {
      return { linhas: [], posicoes: [], truncado: false, volumesExibidos: 0 };
    }
    const volumesAlvo = modo3D === "pedido" && analise
      ? Math.min(analise.volumesNecessarios, capSelecionada.maxVolumes)
      : capSelecionada.maxVolumes;
    const volumesSim = Math.min(Math.max(1, volumesAlvo), LIMITE_VOLUMES_3D);
    const linhaBase = {
      ...volumeDoProduto({ ...dados, id: produtoId, nome: nomeProduto, sku: codigoProduto ?? "" }),
      quantidade: volumesSim,
    };
    try {
      const res = simularCarga(capSelecionada.veiculo, [linhaBase]);
      return {
        linhas: [linhaBase],
        posicoes: res.posicoes,
        truncado: volumesAlvo > LIMITE_VOLUMES_3D,
        volumesExibidos: res.posicoes.length,
      };
    } catch {
      return { linhas: [linhaBase], posicoes: [], truncado: false, volumesExibidos: 0 };
    }
  }, [efetivo, capSelecionada, modo3D, analise, dados, produtoId, nomeProduto, codigoProduto]);

  useEffect(() => {
    setModoVisualizacao("raiox");
    setModoRaioX("semitransparente");
  }, [setModoVisualizacao, setModoRaioX]);

  useEffect(() => {
    configurarAnimacao(cena3D.posicoes.length, false);
  }, [cena3D.posicoes.length, capSelecionada?.veiculo.id, modo3D, configurarAnimacao]);

  const rotuloVol = (n: number) => {
    if (!efetivo?.agrupado) return "";
    const nome = efetivo.tipoAgrupamento === "palete" ? (n === 1 ? "palete" : "paletes") : (n === 1 ? "caixa" : "caixas");
    return ` (${fmt(n)} ${nome})`;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
        <div className="flex items-center gap-3 min-w-0">
          <Button type="button" variant="outline" size="sm" onClick={onFechar}>
            <ArrowLeft className="h-4 w-4 mr-1.5" />Voltar
          </Button>
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-base sm:text-lg font-semibold truncate">
              <Truck className="h-5 w-5 text-primary shrink-0" />
              <span className="truncate">{nomeProduto}</span>
            </h2>
            <p className="text-xs text-muted-foreground">
              {codigoProduto ? `SKU ${codigoProduto} · ` : ""}Carga máxima por veículo, visualização 3D e veículo ideal para pedido
            </p>
          </div>
        </div>
      </div>

      {!efetivo ? (
        <Card>
          <CardContent className="py-10 text-center space-y-2">
            <Package className="h-10 w-10 mx-auto text-muted-foreground/50" />
            <p className="text-sm font-medium">Produto sem cubagem ou peso cadastrado</p>
            <p className="text-xs text-muted-foreground">
              Edite este produto e informe as dimensões e o peso na aba Cubagem e separação para calcular e visualizar a carga nos veículos.
            </p>
          </CardContent>
        </Card>
      ) : carregando ? (
        <div className="flex items-center gap-2 py-12 justify-center text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />Carregando veículos com cubagem e peso...
        </div>
      ) : erro ? (
        <p className="text-sm text-destructive">{erro}</p>
      ) : capacidades.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Nenhum veículo ativo com medidas internas e capacidade de peso cadastradas foi encontrado.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {/* Simulador de quantidade do pedido + Veículo ideal */}
          <Card>
            <CardContent className="pt-4 space-y-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="flex flex-col sm:flex-row sm:items-end gap-2 w-full sm:w-auto">
                  <div className="w-full sm:w-64 space-y-1.5">
                    <Label htmlFor="produto-simular-qtd-pedido" className="text-xs sm:text-sm">
                      Quantidade do pedido ({un})
                    </Label>
                    <Input
                      id="produto-simular-qtd-pedido"
                      type="number"
                      inputMode="numeric"
                      min="1"
                      step="1"
                      placeholder="Digite para ver o veículo ideal"
                      value={qtdPedidoTexto}
                      onChange={e => setQtdPedidoTexto(e.target.value)}
                    />
                  </div>
                  {qtdPedidoTexto && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => setQtdPedidoTexto("")}>
                      Limpar
                    </Button>
                  )}
                </div>
                {analise && capSelecionada && capSelecionada.maxVolumes > 0 && (
                  <div className="flex gap-1.5">
                    <Button type="button" size="sm" variant={modo3D === "pedido" ? "default" : "outline"} onClick={() => setModo3D("pedido")}>
                      Ver pedido no 3D
                    </Button>
                    <Button type="button" size="sm" variant={modo3D === "maxima" ? "default" : "outline"} onClick={() => setModo3D("maxima")}>
                      Ver carga máxima
                    </Button>
                  </div>
                )}
              </div>

              {analise && analise.veiculoIdeal && (
                <div className="rounded-lg border border-primary/50 bg-accent/40 p-3.5 space-y-1">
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
            </CardContent>
          </Card>

          {/* Visualização 3D real da carga no veículo selecionado */}
          {capSelecionada && (
            <Card className="overflow-hidden">
              <CardHeader className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-sm sm:text-base">
                      {capSelecionada.veiculo.name} ({capSelecionada.veiculo.plate})
                    </CardTitle>
                    <CardDescription>
                      {modo3D === "pedido" && analise
                        ? `Visualizando ${fmt(cena3D.volumesExibidos)} volume(s) do pedido no veículo`
                        : `Visualizando carga máxima: ${fmt(capSelecionada.maxUnidades)} ${un}${rotuloVol(capSelecionada.maxVolumes)} em ${capSelecionada.maxCamadas} camada(s)`}
                      {cena3D.truncado ? ` (mostrando primeiros ${fmt(LIMITE_VOLUMES_3D)} volumes no 3D)` : ""}
                    </CardDescription>
                  </div>
                  <Badge variant="outline" className="text-xs">
                    {formatarCubagem(capSelecionada.volumeVeiculoM3)} · Cap. {fmt(Math.round(capSelecionada.capacidadePesoKg))} kg
                  </Badge>
                </div>
              </CardHeader>
              <div className="h-[380px] sm:h-[440px] w-full border-t bg-sim-bg">
                <SimuladorCargaCanvas3D
                  veiculo={capSelecionada.veiculo}
                  linhas={cena3D.linhas}
                  posicoes={cena3D.posicoes}
                  className="h-full"
                />
              </div>
            </Card>
          )}

          {/* Todos os veículos com cubagem e peso cadastrados */}
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-foreground">
              Todos os veículos com cubagem e peso ({capacidades.length}) — clique para visualizar no 3D
            </h3>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {capacidades.map(cap => {
                const ehIdeal = analise?.veiculoIdeal?.veiculo.id === cap.veiculo.id;
                const selecionado = capSelecionada?.veiculo.id === cap.veiculo.id;
                const cabePedido = analise ? cap.maxVolumes >= analise.volumesNecessarios : false;
                const faltaUn = analise && cabePedido ? Math.max(0, cap.maxUnidades - analise.quantidadePedido) : null;
                const faltaVol = analise && cabePedido ? Math.max(0, cap.maxVolumes - analise.volumesNecessarios) : null;
                return (
                  <button
                    key={cap.veiculo.id}
                    type="button"
                    onClick={() => setVeiculoSelId(cap.veiculo.id)}
                    className={cn(
                      "rounded-lg border p-3 space-y-2 min-w-0 text-left transition-colors",
                      selecionado ? "border-primary ring-1 ring-primary bg-accent/35" : "bg-card hover:bg-muted/40",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate" title={cap.veiculo.name}>{cap.veiculo.name}</p>
                        <p className="text-xs text-muted-foreground font-mono">{cap.veiculo.plate}</p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {ehIdeal && <Badge className="text-[10px]">Ideal</Badge>}
                        {selecionado && <Badge variant="outline" className="text-[10px]">No 3D</Badge>}
                      </div>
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
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}