import { AVISO_CALCULO_CARGA_DEMORADO, vigiarCalculoCarga } from "@/lib/cubagem/vigiaCalculoCarga";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowLeft, CheckCircle2, Loader2, Package, Truck } from "lucide-react";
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
  veiculoTemMedidasInternas,
  type VeiculoParaCapacidade,
} from "@/lib/cubagem/capacidadeVeiculosProduto";
import { volumeDoProduto, type PosicaoCarga, type VolumeCarga } from "@/lib/cubagem/planejamentoCarga";
import { useSimulador3DStore } from "@/lib/cubagem/simuladorStore";
import { inferirConfigVeiculo3D, type ConfigVeiculo3D } from "@/lib/cubagem/bibliotecaVeiculos3D";
import { cn } from "@/lib/utils";

interface VeiculoCapacidadeComModelo extends VeiculoParaCapacidade {
  modelo_3d_config?: Partial<ConfigVeiculo3D> | null;
  numero_eixos?: number | null;
  tipo_carroceria?: string | null;
}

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
  const [veiculos, setVeiculos] = useState<VeiculoCapacidadeComModelo[]>([]);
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
          .select("id,name,plate,vehicle_type,comprimento_interno_cm,largura_interna_cm,altura_interna_cm,capacidade_peso_kg,tara_kg,peso_bruto_maximo_kg,modelo_3d_config,numero_eixos,tipo_carroceria")
          .eq("active", true)
          .order("name");
        if (estabelecimentoId) query = query.eq("estabelecimento_id", estabelecimentoId);
        const { data, error } = await query;
        if (error) throw error;
        if (ativo) setVeiculos(((data ?? []) as VeiculoCapacidadeComModelo[]).filter(veiculoTemMedidasInternas));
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

    // Só uma mudança do veículo ideal altera a escolha automática; atualizações
    // equivalentes do pai não podem desfazer a escolha manual do usuário.
  useEffect(() => {
    if (analise?.veiculoIdeal) {
      setVeiculoSelId(analise.veiculoIdeal.veiculo.id);
      setModo3D("pedido");
      return;
    }
    setModo3D("maxima");
  }, [analise?.veiculoIdeal?.veiculo.id]);

  useEffect(() => {
    setVeiculoSelId(atual => capacidades.some(c => c.veiculo.id === atual)
      ? atual
      : (capacidades.find(c => c.maxVolumes > 0) ?? capacidades[0])?.veiculo.id ?? "");
  }, [capacidades]);

  const capSelecionada = capacidades.find(c => c.veiculo.id === veiculoSelId) ?? null;

  const configVeiculoSelecionado = useMemo(() => {
    if (!capSelecionada) return null;
    const v = veiculos.find((item) => item.id === capSelecionada.veiculo.id);
    return inferirConfigVeiculo3D({
      comprimentoCm: Number(capSelecionada.veiculo.comprimento_interno_cm) || 600,
      nome: capSelecionada.veiculo.name,
      tipoVeiculo: capSelecionada.veiculo.vehicle_type,
      numeroEixos: v?.numero_eixos ?? null,
      tipoCarroceria: v?.tipo_carroceria ?? null,
      configSalva: v?.modelo_3d_config ?? null,
    });
  }, [capSelecionada, veiculos]);

  const pedidoCena = useMemo(() => {
    if (!efetivo || !capSelecionada || capSelecionada.maxVolumes <= 0) {
      return null;
    }
    const volumesAlvo = modo3D === "pedido" && analise
      ? Math.min(analise.volumesNecessarios, capSelecionada.maxVolumes)
      : capSelecionada.maxVolumes;
    const volumesSim = Math.min(Math.max(1, volumesAlvo), LIMITE_VOLUMES_3D);
    const linhaBase = {
      ...volumeDoProduto({ ...dados, id: produtoId, nome: nomeProduto, sku: codigoProduto ?? "" }),
      quantidade: volumesSim,
    };
    // Identidade estável evita trocar todos os volumes ao recalcular a quantidade.
    linhaBase.id = `produto-${produtoId}`;
    return { linhas: [linhaBase], veiculo: capSelecionada.veiculo, truncado: volumesAlvo > LIMITE_VOLUMES_3D };
  }, [efetivo, capSelecionada, modo3D, analise, dados, produtoId, nomeProduto, codigoProduto]);

  const [cena3D, setCena3D] = useState<{ linhas: VolumeCarga[]; posicoes: PosicaoCarga[]; truncado: boolean; volumesExibidos: number; veiculoId: string } | null>(null);
  const [calculandoCena, setCalculandoCena] = useState(false);
  const [erroCena, setErroCena] = useState<string | null>(null);
  useEffect(() => {
    if (!pedidoCena) { setCena3D(null); setCalculandoCena(false); return; }
    setCalculandoCena(true);
    setErroCena(null);
    const worker = new Worker(new URL("../../lib/cubagem/planejamentoCarga.worker.ts", import.meta.url), { type: "module" });
    const vigia = vigiarCalculoCarga(() => {
      worker.terminate();
      setErroCena(AVISO_CALCULO_CARGA_DEMORADO);
      setCalculandoCena(false);
    });
    worker.onmessage = ({ data }) => {
      vigia.parar();
      if (data.erro) { setErroCena("Não foi possível organizar a carga. Tente selecionar o veículo novamente."); setCalculandoCena(false); return; }
      if (!data.posicoes) return;
      const posicoes = data.posicoes as PosicaoCarga[];
      setCena3D({ linhas: pedidoCena.linhas, posicoes, truncado: pedidoCena.truncado || Boolean(data.truncado), volumesExibidos: posicoes.length, veiculoId: pedidoCena.veiculo.id });
      setCalculandoCena(false);
    };
    worker.onerror = () => { vigia.parar(); setErroCena("Não foi possível calcular a organização da carga."); setCalculandoCena(false); };
    worker.postMessage({ tipo: "carga_produto", veiculo: pedidoCena.veiculo, linha: pedidoCena.linhas[0] });
    return () => { vigia.parar(); worker.onmessage = null; worker.onerror = null; worker.terminate(); };
  }, [pedidoCena]);

  useLayoutEffect(() => {
    setModoVisualizacao("raiox");
    setModoRaioX("semitransparente");
  }, [setModoVisualizacao, setModoRaioX]);

  useLayoutEffect(() => {
    if (cena3D) configurarAnimacao(cena3D.posicoes.length, false);
  }, [cena3D, configurarAnimacao]);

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
            Nenhum veículo ativo com medidas internas cadastradas foi encontrado.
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
                      onChange={e => { setQtdPedidoTexto(e.target.value); setModo3D(Number(e.target.value) > 0 ? "pedido" : "maxima"); }}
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

          {/* Resumo em cards veículo por veículo */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-foreground">
                Resumo por veículo ({capacidades.length})
              </h3>
              <p className="text-xs text-muted-foreground">
                Clique em um veículo para visualizar a carga no simulador 3D
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {capacidades.map(cap => {
                const ehIdeal = analise?.veiculoIdeal?.veiculo.id === cap.veiculo.id;
                const selecionado = capSelecionada?.veiculo.id === cap.veiculo.id;
                const cabePedido = analise ? cap.maxVolumes >= analise.volumesNecessarios : false;
                const faltaUn = analise && cabePedido ? Math.max(0, cap.maxUnidades - analise.quantidadePedido) : null;
                const faltaVol = analise && cabePedido ? Math.max(0, cap.maxVolumes - analise.volumesNecessarios) : null;
                const viagensVeiculo = analise && cap.maxVolumes > 0
                  ? Math.ceil(analise.volumesNecessarios / cap.maxVolumes)
                  : null;
                const medidasTxt = `${fmt(Number(cap.veiculo.comprimento_interno_cm))} × ${fmt(Number(cap.veiculo.largura_interna_cm))} × ${fmt(Number(cap.veiculo.altura_interna_cm))} cm`;
                return (
                  <button
                    key={cap.veiculo.id}
                    type="button"
                    onClick={() => setVeiculoSelId(cap.veiculo.id)}
                    className={cn(
                      "rounded-lg border p-3.5 space-y-2.5 min-w-0 text-left transition-colors flex flex-col justify-between",
                      selecionado ? "border-primary ring-1 ring-primary bg-accent/30" : "bg-card hover:bg-muted/40",
                    )}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2 min-w-0">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate" title={cap.veiculo.name}>{cap.veiculo.name}</p>
                          <p className="text-xs text-muted-foreground font-mono">{cap.veiculo.plate}</p>
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
                          {ehIdeal && <Badge className="text-[10px]">Ideal</Badge>}
                          {cap.avisoPeso && <Badge variant="destructive" className="text-[10px]">Ajustar peso</Badge>}
                          {selecionado && <Badge variant="outline" className="text-[10px]">No 3D</Badge>}
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                        <div className="rounded bg-muted/40 px-2 py-1 min-w-0">
                          <span className="block text-[10px] text-muted-foreground">Medidas</span>
                          <span className="font-medium break-words block" title={medidasTxt}>{medidasTxt}</span>
                        </div>
                        <div className="rounded bg-muted/40 px-2 py-1 min-w-0">
                          <span className="block text-[10px] text-muted-foreground">Cubagem</span>
                          <span className="font-medium truncate block">{formatarCubagem(cap.volumeVeiculoM3)}</span>
                        </div>
                        <div className="rounded bg-muted/40 px-2 py-1 min-w-0">
                          <span className="block text-[10px] text-muted-foreground">Cap. peso</span>
                          <span className={cn("font-medium truncate block", cap.avisoPeso && "text-destructive")}>
                            {fmt(Math.round(cap.capacidadePesoKg))} kg
                          </span>
                        </div>
                      </div>

                      <div className="rounded-md bg-muted/40 p-2.5 space-y-1">
                        <p className="text-[11px] text-muted-foreground">Carga máxima</p>
                        {cap.avisoPeso ? (
                          <div className="space-y-1">
                            <p className="text-xs font-medium text-destructive flex items-start gap-1.5">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                              <span>{cap.avisoPeso}</span>
                            </p>
                            {cap.maxUnidadesPorEspaco > 0 && (
                              <p className="text-[11px] text-muted-foreground">
                                Pelo espaço interno caberiam até {fmt(cap.maxUnidadesPorEspaco)} {un}.
                              </p>
                            )}
                          </div>
                        ) : cap.maxUnidades === 0 ? (
                          <p className="text-sm font-semibold text-destructive">Não comporta o item pelas dimensões</p>
                        ) : (
                          <>
                            <p className="text-base font-bold text-primary tabular-nums">
                              {fmt(cap.maxUnidades)} {un}
                              <span className="text-xs font-medium text-foreground">{rotuloVol(cap.maxVolumes)}</span>
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {cap.maxCamadas} camada(s) · {fmtDec(cap.pesoCargaMaximaKg)} kg · limite por {cap.limitante === "peso" ? "peso" : "espaço"}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              Ocupação: {fmtDec(cap.ocupacaoVolumePct)}% espaço · {fmtDec(cap.ocupacaoPesoPct)}% peso
                            </p>
                          </>
                        )}
                      </div>
                    </div>

                    {analise && cap.maxUnidades > 0 && (
                      <p className={cn("text-xs pt-1 border-t", cabePedido ? "text-foreground font-medium" : "text-muted-foreground")}>
                        {cabePedido
                          ? faltaUn === 0
                            ? "Carga completa para este pedido"
                            : `Cabe em 1 viagem · faltam ${fmt(faltaUn!)} ${un}${rotuloVol(faltaVol!)} para completar`
                          : `Precisa de ${viagensVeiculo} viagens (máx. ${fmt(cap.maxUnidades)} ${un}/viagem)`}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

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
                      {capSelecionada.avisoPeso
                        ? capSelecionada.avisoPeso
                        : modo3D === "pedido" && analise
                          ? `Visualizando ${fmt(cena3D?.volumesExibidos ?? 0)} volume(s) do pedido no veículo`
                          : `Visualizando carga máxima: ${fmt(capSelecionada.maxUnidades)} ${un}${rotuloVol(capSelecionada.maxVolumes)} em ${capSelecionada.maxCamadas} camada(s)`}
                      {cena3D?.truncado ? ` (o 3D mostra os primeiros ${fmt(cena3D.volumesExibidos)} volumes)` : ""}
                    </CardDescription>
                  </div>
                  <Badge variant="outline" className="text-xs">
                    {formatarCubagem(capSelecionada.volumeVeiculoM3)} · Cap. {fmt(Math.round(capSelecionada.capacidadePesoKg))} kg
                  </Badge>
                </div>
              </CardHeader>
              <div className="relative h-[420px] sm:h-[460px] w-full border-t bg-sim-bg" aria-busy={calculandoCena}>
                {cena3D && <SimuladorCargaCanvas3D
                  veiculo={capSelecionada.veiculo}
                  configVeiculo={configVeiculoSelecionado}
                  ignorarEstadoAvancadoStore
                  linhas={cena3D.linhas}
                  posicoes={cena3D.posicoes}
                  className="h-full"
                />}
                {(calculandoCena || erroCena) && <div className="absolute inset-0 flex items-center justify-center gap-2 bg-background/80 text-sm text-foreground">
                  {calculandoCena ? <><Loader2 className="h-4 w-4 animate-spin" />Organizando a carga...</> : erroCena}
                </div>}
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}