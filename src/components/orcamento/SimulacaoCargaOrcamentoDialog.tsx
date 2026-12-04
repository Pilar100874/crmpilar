import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDownCircle,
  CheckCircle2,
  Loader2,
  PackagePlus,
  Sparkles,
  Truck,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SimuladorCargaCanvas3D } from "@/components/cubagem/SimuladorCargaCanvas3D";
import { HudSimulacao3DOverlay } from "@/components/cubagem/HudSimulacao3D";
import {
  capacidadeEfetivaPesoKg,
  numeroPositivo,
  volumeVeiculoM3,
  type DadosCubagemProduto,
  type DadosCubagemVeiculo,
} from "@/lib/cubagem/calculosCubagem";
import { inferirConfigVeiculo3D, type ConfigVeiculo3D } from "@/lib/cubagem/bibliotecaVeiculos3D";
import {
  calcularEquilibrioCarga,
  volumeDoProduto,
  type VolumeCarga,
} from "@/lib/cubagem/planejamentoCarga";
import type {
  AnaliseCargaOrcamento,
  SugestaoAumentoItem,
} from "@/lib/cubagem/otimizacaoCargaOrcamento";
import { useSimulador3DStore } from "@/lib/cubagem/simuladorStore";

export interface ItemCarrinhoCarga {
  produtoId: string;
  nome: string;
  quantidade: number;
}

interface VeiculoOrcamento extends DadosCubagemVeiculo {
  id: string;
  name: string;
  plate: string;
  vehicle_type: string | null;
  unidade_id?: string | null;
  modelo_3d_config?: unknown;
  numero_eixos?: number | null;
  tipo_carroceria?: string | null;
}

type ProdutoCubagemRow = DadosCubagemProduto & {
  id: string;
  nome: string;
  sku?: string | null;
};

interface SimulacaoCargaOrcamentoDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  estabelecimentoId: string;
  itens: ItemCarrinhoCarga[];
  onAjustarQuantidade: (produtoId: string, deltaUnidades: number) => void;
}

export function SimulacaoCargaOrcamentoDialog({
  open,
  onOpenChange,
  estabelecimentoId,
  itens,
  onAjustarQuantidade,
}: SimulacaoCargaOrcamentoDialogProps) {
  const [veiculos, setVeiculos] = useState<VeiculoOrcamento[]>([]);
  const [produtosMap, setProdutosMap] = useState<Map<string, ProdutoCubagemRow>>(new Map());
  const [carregandoDados, setCarregandoDados] = useState(false);
  const [calculando, setCalculando] = useState(false);
  const [progresso, setProgresso] = useState({ porcentagem: 0, veiculoAtual: "" });
  const [analise, setAnalise] = useState<AnaliseCargaOrcamento<VeiculoOrcamento> | null>(null);
  const [veiculoSelecionadoId, setVeiculoSelecionadoId] = useState("");
  const [sugestoesAumentoAtuais, setSugestoesAumentoAtuais] = useState<SugestaoAumentoItem[]>([]);
  const [calculandoAumento, setCalculandoAumento] = useState(false);

  const workerRef = useRef<Worker | null>(null);
  const workerAumentoRef = useRef<Worker | null>(null);

  const configurarAnimacao = useSimulador3DStore((s) => s.configurarAnimacao);
  const setModoVisualizacao = useSimulador3DStore((s) => s.setModoVisualizacao);
  const restaurarDescargaVirtual = useSimulador3DStore((s) => s.restaurarDescargaVirtual);

  const produtoIdsChave = useMemo(
    () => [...new Set(itens.map((i) => i.produtoId))].sort().join(","),
    [itens],
  );

  useEffect(() => {
    if (!open || !estabelecimentoId) return;
    setModoVisualizacao("realista");
    restaurarDescargaVirtual();
    let ativo = true;
    (async () => {
      setCarregandoDados(true);
      try {
        const ids = produtoIdsChave ? produtoIdsChave.split(",") : [];
        const [vRes, pRes] = await Promise.all([
          supabase
            .from("cv_vehicles")
            .select("id,name,plate,vehicle_type,unidade_id,comprimento_interno_cm,largura_interna_cm,altura_interna_cm,capacidade_peso_kg,tara_kg,peso_bruto_maximo_kg,modelo_3d_config,numero_eixos,tipo_carroceria")
            .eq("estabelecimento_id", estabelecimentoId)
            .eq("active", true)
            .order("name"),
          ids.length > 0
            ? supabase
                .from("produtos")
                .select("id,nome,sku:codigo,formato_geometrico,comprimento,largura,altura,diametro,peso_unitario,tipo_agrupamento,quantidade_por_agrupamento,embalagem_comprimento,embalagem_largura,embalagem_altura,embalagem_peso,permite_empilhamento_acima,peso_maximo_empilhamento_kg,permite_girar_qualquer_angulo")
                .in("id", ids)
            : Promise.resolve({ data: [], error: null }),
        ]);
        if (vRes.error) throw vRes.error;
        if (pRes.error) throw pRes.error;
        if (!ativo) return;
        setVeiculos((vRes.data ?? []) as VeiculoOrcamento[]);
        const mapa = new Map<string, ProdutoCubagemRow>();
        for (const p of (pRes.data ?? []) as ProdutoCubagemRow[]) {
          mapa.set(p.id, p);
        }
        setProdutosMap(mapa);
      } catch {
        if (ativo) toast.error("Não foi possível carregar os dados de cubagem para simular.");
      } finally {
        if (ativo) setCarregandoDados(false);
      }
    })();
    return () => {
      ativo = false;
    };
  }, [open, estabelecimentoId, produtoIdsChave, setModoVisualizacao, restaurarDescargaVirtual]);

  const { linhas, unidadesPorVolumeMap, semMedidas } = useMemo(() => {
    const ls: VolumeCarga[] = [];
    const mapaUn = new Map<string, number>();
    const faltando: string[] = [];

    for (const item of itens) {
      const prod = produtosMap.get(item.produtoId);
      if (!prod) continue;
      const vol = volumeDoProduto(prod);
      const agrupado = prod.tipo_agrupamento === "caixa" || prod.tipo_agrupamento === "palete";
      const unPorVol = agrupado ? (numeroPositivo(prod.quantidade_por_agrupamento) ?? 1) : 1;
      const qtdVolumes = Math.max(1, Math.ceil(item.quantidade / unPorVol));

      if (![vol.comprimento, vol.largura, vol.altura, vol.peso].every((n) => Number.isFinite(n) && n > 0)) {
        faltando.push(item.nome);
        continue;
      }

      ls.push({ ...vol, id: item.produtoId, quantidade: qtdVolumes });
      mapaUn.set(item.produtoId, unPorVol);
    }
    return { linhas: ls, unidadesPorVolumeMap: mapaUn, semMedidas: faltando };
  }, [itens, produtosMap]);

  const assinatura = useMemo(
    () => JSON.stringify({ linhas: linhas.map((l) => [l.id, l.quantidade]), veiculos: veiculos.map((v) => v.id) }),
    [linhas, veiculos],
  );

  useEffect(() => {
    if (!open || carregandoDados) return;
    if (!linhas.length || !veiculos.length) {
      setAnalise(null);
      setSugestoesAumentoAtuais([]);
      return;
    }

    workerRef.current?.terminate();
    const w = new Worker(new URL("../../lib/cubagem/planejamentoCarga.worker.ts", import.meta.url), { type: "module" });
    workerRef.current = w;
    setCalculando(true);
    setProgresso({ porcentagem: 0, veiculoAtual: veiculos[0]?.name ?? "" });

    w.onmessage = (e) => {
      if (workerRef.current !== w) return;
      if (e.data?.tipo === "progresso") {
        setProgresso({
          porcentagem: e.data.porcentagem ?? 0,
          veiculoAtual: e.data.veiculoAtual ?? "",
        });
        return;
      }
      if (e.data?.tipo === "analise_orcamento") {
        const res = e.data.analise as AnaliseCargaOrcamento<VeiculoOrcamento>;
        setAnalise(res);
        const melhorId = res.melhorVeiculo?.veiculo.id ?? "";
        setVeiculoSelecionadoId(melhorId);
        setSugestoesAumentoAtuais(res.sugestoesAumento);
        setCalculando(false);
        if (res.melhorVeiculo?.resultado) {
          configurarAnimacao(res.melhorVeiculo.resultado.posicoes.length, true);
        }
        w.terminate();
        workerRef.current = null;
        return;
      }
      if (e.data?.erro) {
        toast.error(e.data.erro);
        setCalculando(false);
        w.terminate();
        workerRef.current = null;
      }
    };

    w.onerror = () => {
      if (workerRef.current !== w) return;
      toast.error("Não foi possível analisar a carga deste orçamento.");
      setCalculando(false);
      w.terminate();
      workerRef.current = null;
    };

    w.postMessage({ tipo: "analisar_orcamento", veiculos, linhas });

    return () => {
      if (workerRef.current === w) {
        w.terminate();
        workerRef.current = null;
      }
    };
  }, [open, carregandoDados, assinatura, configurarAnimacao]);

  const sugestaoAtiva = useMemo(() => {
    if (!analise) return null;
    return (
      analise.sugestoes.find((s) => s.veiculo.id === veiculoSelecionadoId) ??
      analise.melhorVeiculo
    );
  }, [analise, veiculoSelecionadoId]);

  // Quando o vendedor seleciona outro veículo no combo, recalcula as sugestões de aumento para aquele veículo
  const handleTrocarVeiculo = (novoId: string) => {
    setVeiculoSelecionadoId(novoId);
    const sug = analise?.sugestoes.find((s) => s.veiculo.id === novoId);
    if (sug?.resultado) {
      configurarAnimacao(sug.resultado.posicoes.length, true);
    }
    if (!sug || !sug.cabeTudo) {
      setSugestoesAumentoAtuais([]);
      return;
    }
    if (novoId === analise?.melhorVeiculo?.veiculo.id) {
      setSugestoesAumentoAtuais(analise.sugestoesAumento);
      return;
    }
    workerAumentoRef.current?.terminate();
    const w = new Worker(new URL("../../lib/cubagem/planejamentoCarga.worker.ts", import.meta.url), { type: "module" });
    workerAumentoRef.current = w;
    setCalculandoAumento(true);
    w.onmessage = (e) => {
      if (workerAumentoRef.current !== w) return;
      if (e.data?.tipo === "sugestoes_aumento") {
        setSugestoesAumentoAtuais(e.data.sugestoesAumento as SugestaoAumentoItem[]);
      }
      setCalculandoAumento(false);
      w.terminate();
      workerAumentoRef.current = null;
    };
    w.onerror = () => {
      setCalculandoAumento(false);
      w.terminate();
      workerAumentoRef.current = null;
    };
    w.postMessage({
      tipo: "sugestoes_aumento",
      veiculo: sug.veiculo,
      linhas,
      resultadoBase: sug.resultado,
    });
  };

  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
      workerAumentoRef.current?.terminate();
    };
  }, []);

  const configVeiculoAtivo = useMemo<ConfigVeiculo3D | null>(() => {
    const v = sugestaoAtiva?.veiculo;
    if (!v) return null;
    return inferirConfigVeiculo3D({
      comprimentoCm: numeroPositivo(v.comprimento_interno_cm),
      nome: v.name,
      tipoVeiculo: v.vehicle_type,
      numeroEixos: v.numero_eixos,
      tipoCarroceria: v.tipo_carroceria,
      configSalva: (v.modelo_3d_config as Partial<ConfigVeiculo3D> | null) ?? null,
    });
  }, [sugestaoAtiva]);

  const totalVolumes = linhas.reduce((acc, l) => acc + l.quantidade, 0);
  const resultadoAtivo = sugestaoAtiva?.resultado ?? null;
  const veiculoAtivo = sugestaoAtiva?.veiculo ?? null;

  const aplicarAumento = (sug: SugestaoAumentoItem) => {
    if (sug.volumesExtras <= 0) return;
    const unPorVol = unidadesPorVolumeMap.get(sug.produtoId) ?? 1;
    const deltaUn = sug.volumesExtras * unPorVol;
    onAjustarQuantidade(sug.produtoId, deltaUn);
    toast.success(`Adicionado +${deltaUn} un. de ${sug.nome} ao orçamento.`);
  };

  const aplicarReducao = () => {
    const red = analise?.sugestaoReducao;
    if (!red) return;
    for (const r of red.reducoes) {
      const unPorVol = unidadesPorVolumeMap.get(r.produtoId) ?? 1;
      onAjustarQuantidade(r.produtoId, -(r.reduzirVolumes * unPorVol));
    }
    toast.success(
      `Quantidades ajustadas para caber 100% em ${red.veiculoMenor.plate} · ${red.veiculoMenor.name}.`,
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[92vh] w-[96vw] max-w-6xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b px-4 py-3 pr-12">
          <div className="flex items-center gap-2 min-w-0">
            <Truck className="h-5 w-5 shrink-0 text-primary" />
            <DialogTitle className="truncate text-base">Simulação de Carga 3D do Orçamento</DialogTitle>
          </div>
          {analise && analise.sugestoes.some((s) => s.disponivel) && (
            <div className="flex items-center gap-2">
              <span className="hidden text-xs text-muted-foreground sm:inline">Veículo:</span>
              <Select value={veiculoSelecionadoId} onValueChange={handleTrocarVeiculo}>
                <SelectTrigger className="h-8 w-64 max-w-[70vw] text-xs" aria-label="Selecionar veículo">
                  <SelectValue placeholder="Escolha o veículo" />
                </SelectTrigger>
                <SelectContent>
                  {analise.sugestoes
                    .filter((s) => s.disponivel)
                    .map((s) => (
                      <SelectItem key={s.veiculo.id} value={s.veiculo.id}>
                        {s.veiculo.plate} · {s.veiculo.name} ({Math.round(s.ocupacaoPct)}%)
                        {s.recomendado ? " · Melhor" : s.cabeTudo ? " · Cabe 100%" : ` · Faltam ${s.pendentes}`}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </DialogHeader>

        {itens.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center text-muted-foreground">
            <Truck className="h-10 w-10 opacity-40" />
            <p className="text-sm font-medium text-foreground">Nenhum item no orçamento</p>
            <p className="max-w-sm text-xs">
              Adicione os produtos do pedido primeiro para calcular o melhor veículo e simular a carga em 3D.
            </p>
          </div>
        ) : carregandoDados || calculando ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm font-medium">
              {carregandoDados
                ? "Carregando medidas dos produtos e frota..."
                : `Analisando veículos para esta carga (${progresso.porcentagem}%)...`}
            </p>
            {!carregandoDados && (
              <div className="w-full max-w-xs space-y-1">
                <Progress value={progresso.porcentagem} className="h-2" />
                {progresso.veiculoAtual && (
                  <p className="truncate text-xs text-muted-foreground">{progresso.veiculoAtual}</p>
                )}
              </div>
            )}
          </div>
        ) : linhas.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
            <AlertTriangle className="h-9 w-9 text-amber-500" />
            <p className="text-sm font-medium">Produtos sem medidas de cubagem</p>
            <p className="max-w-md text-xs text-muted-foreground">
              Cadastre comprimento, largura, altura (ou diâmetro) e peso unitário nos produtos do pedido para simular a carga 3D: {semMedidas.join(", ")}.
            </p>
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[360px_minmax(0,1fr)] lg:overflow-hidden">
            {/* Coluna esquerda: Recomendações inteligentes */}
            <aside className="flex flex-col gap-3 border-b bg-muted/20 p-4 lg:overflow-y-auto lg:border-b-0 lg:border-r">
              {semMedidas.length > 0 && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-700 dark:text-amber-300">
                  <strong>Sem cubagem cadastrada (ignorados):</strong> {semMedidas.join(", ")}
                </div>
              )}

              {/* Melhor veículo */}
              {sugestaoAtiva && veiculoAtivo && (
                <div className="rounded-xl border bg-card p-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                        {sugestaoAtiva.recomendado ? "Melhor veículo para esta carga" : "Veículo selecionado"}
                      </p>
                      <p className="truncate text-sm font-semibold">
                        {veiculoAtivo.plate} · {veiculoAtivo.name}
                      </p>
                    </div>
                    <Badge variant={sugestaoAtiva.cabeTudo ? "default" : "destructive"} className="shrink-0 text-[10px]">
                      {sugestaoAtiva.cabeTudo ? (
                        <span className="flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> Cabe 100%</span>
                      ) : (
                        `Faltam ${sugestaoAtiva.pendentes}`
                      )}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/50 p-2 text-center text-xs">
                    <div>
                      <p className="text-[10px] text-muted-foreground">Volumes</p>
                      <p className="font-semibold">{sugestaoAtiva.alocados}/{sugestaoAtiva.totalVolumes}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground">Cubagem</p>
                      <p className="font-semibold">{Math.round(sugestaoAtiva.ocupacaoPct)}%</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground">Peso</p>
                      <p className="font-semibold">
                        {Math.round(sugestaoAtiva.pesoCargaKg)}/{Math.round(sugestaoAtiva.capacidadeKg ?? 0)} kg
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Sugestão de REDUÇÃO para caminhão menor */}
              {analise?.sugestaoReducao && (
                <div className="rounded-xl border border-amber-500/50 bg-amber-500/10 p-3 space-y-2">
                  <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
                    <ArrowDownCircle className="h-4 w-4 shrink-0" />
                    <h4 className="text-xs font-semibold">Economize usando um veículo menor</h4>
                  </div>
                  <p className="text-xs leading-relaxed text-foreground/90">
                    {analise.sugestaoReducao.resumo}
                  </p>
                  <div className="space-y-1 rounded-lg bg-background/70 p-2 text-[11px]">
                    {analise.sugestaoReducao.reducoes.map((r) => {
                      const unPorVol = unidadesPorVolumeMap.get(r.produtoId) ?? 1;
                      return (
                        <div key={r.linhaId} className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium">{r.nome}</span>
                          <span className="shrink-0 font-semibold text-amber-700 dark:text-amber-300">
                            -{r.reduzirVolumes * unPorVol} un.
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <Button size="sm" variant="outline" className="w-full gap-1.5 border-amber-500/50" onClick={aplicarReducao}>
                    <ArrowDownCircle className="h-3.5 w-3.5" />
                    Aplicar redução e usar {analise.sugestaoReducao.veiculoMenor.plate}
                  </Button>
                </div>
              )}

              {/* Sugestão de AUMENTO para aproveitar espaço e peso */}
              <div className="rounded-xl border bg-card p-3 space-y-2.5">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 shrink-0 text-primary" />
                  <div>
                    <h4 className="text-xs font-semibold">Aproveitar espaço e peso do veículo</h4>
                    <p className="text-[11px] text-muted-foreground">
                      Quanto mais de cada item ainda cabe neste veículo.
                    </p>
                  </div>
                </div>

                {calculandoAumento ? (
                  <div className="flex items-center gap-2 py-3 text-xs text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Calculando folga por item...</span>
                  </div>
                ) : !sugestaoAtiva?.cabeTudo ? (
                  <p className="text-xs text-muted-foreground">
                    Este veículo já está no limite para a carga atual.
                  </p>
                ) : sugestoesAumentoAtuais.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Sem folga adicional disponível neste veículo.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {sugestoesAumentoAtuais.map((sug) => {
                      const unPorVol = unidadesPorVolumeMap.get(sug.produtoId) ?? 1;
                      const extrasUn = sug.volumesExtras * unPorVol;
                      return (
                        <div
                          key={sug.linhaId}
                          className="flex items-center justify-between gap-2 rounded-lg border bg-background/60 p-2"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium">{sug.nome}</p>
                            <p className="text-[11px] text-muted-foreground">
                              {extrasUn > 0
                                ? `Cabe +${extrasUn} un. → ${sug.novaOcupacaoPct}% cubagem · ${sug.novoPesoPct}% peso (limite: ${sug.limitante})`
                                : `No limite (${sug.limitante})`}
                            </p>
                          </div>
                          {extrasUn > 0 && (
                            <Button
                              size="sm"
                              variant="secondary"
                              className="h-7 shrink-0 gap-1 px-2 text-xs"
                              onClick={() => aplicarAumento(sug)}
                            >
                              <PackagePlus className="h-3.5 w-3.5" />
                              +{extrasUn}
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </aside>

            {/* Coluna direita: Simulação 3D interativa */}
            <div className="relative min-h-[420px] bg-sim-bg lg:min-h-0">
              <SimuladorCargaCanvas3D
                veiculo={veiculoAtivo}
                configVeiculo={configVeiculoAtivo}
                linhas={linhas}
                posicoes={resultadoAtivo?.posicoes ?? []}
                ocultarControlesPadrao
                hudOverlay={
                  <HudSimulacao3DOverlay
                    posicoes={resultadoAtivo?.posicoes ?? []}
                    alocados={resultadoAtivo?.posicoes.length ?? 0}
                    totalVolumes={totalVolumes}
                    pesoKg={resultadoAtivo?.peso ?? null}
                    capacidadeKg={veiculoAtivo ? capacidadeEfetivaPesoKg(veiculoAtivo) : null}
                    volumeCompartimentoM3={veiculoAtivo ? volumeVeiculoM3(veiculoAtivo) : null}
                    ocupacao={resultadoAtivo?.ocupacao ?? null}
                    pendentes={Math.max(0, totalVolumes - (resultadoAtivo?.posicoes.length ?? 0))}
                    simulado={Boolean(resultadoAtivo)}
                    simulando={calculando}
                    podeRecalcular={false}
                    onRecalcular={() => {}}
                    nomeCompartimento={veiculoAtivo ? `${veiculoAtivo.plate} · ${veiculoAtivo.name}` : "no veículo"}
                    equilibrio={
                      resultadoAtivo
                        ? (resultadoAtivo.equilibrio ?? calcularEquilibrioCarga(resultadoAtivo.veiculo, resultadoAtivo.posicoes))
                        : null
                    }
                    veiculoDim={
                      veiculoAtivo
                        ? {
                            comprimento: numeroPositivo(veiculoAtivo.comprimento_interno_cm) ?? 600,
                            largura: numeroPositivo(veiculoAtivo.largura_interna_cm) ?? 230,
                            altura: numeroPositivo(veiculoAtivo.altura_interna_cm) ?? 220,
                          }
                        : null
                    }
                    configVeiculo={configVeiculoAtivo}
                  />
                }
                className="h-full min-h-[420px]"
              />
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}