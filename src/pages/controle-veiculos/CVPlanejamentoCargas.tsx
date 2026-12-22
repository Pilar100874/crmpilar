import { AVISO_CALCULO_CARGA_DEMORADO, LIMITE_VOLUMES_CALCULO_NA_TELA, vigiarCalculoCarga } from "@/lib/cubagem/vigiaCalculoCarga";
import { useEffect, useMemo, useRef, useState } from "react";
import { validarPedidosParaCarga } from "@/lib/estoque/preparacaoCarga";
import { createPortal } from "react-dom";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Boxes,
  Box,
  Truck,
  Plus,
  Save,
  Play,
  Loader2,
  Download,
  History,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  SlidersHorizontal,
  ArrowLeft,
  ArrowRight,
  ArrowLeftRight,
  Sparkles,
  Layers,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { SimuladorCargaCanvas3D } from "@/components/cubagem/SimuladorCargaCanvas3D";
import { PainelRaioXECamera } from "@/components/cubagem/PainelRaioXECamera";
import { BarraAnimacaoCarga } from "@/components/cubagem/BarraAnimacaoCarga";
import { HudSimulacao3DOverlay } from "@/components/cubagem/HudSimulacao3D";
import { EtapaVolumesWizard, type GrupoConsolidacao, type ProdutoWizard } from "@/components/cubagem/EtapaVolumesWizard";
import { SeletorPedidosCarga } from "@/components/cubagem/SeletorPedidosCarga";
import { lerSeparacaoCarga, moverPedidoNaEntrega, prepararLinhasSeparacao, type SeparacaoCarga } from "@/lib/cubagem/separacaoCarga";
import { EtapaVeiculoWizard, type EstadoProgressoEtapaVeiculo } from "@/components/cubagem/EtapaVeiculoWizard";
import { EtapaOrigemVeiculo } from "@/components/cubagem/EtapaOrigemVeiculo";
import { EtapaVeiculoTerceiro } from "@/components/cubagem/EtapaVeiculoTerceiro";
import {
  ID_VEICULO_TERCEIRO,
  lerVeiculoTerceiro,
  montarVeiculoTerceiro,
  validarVeiculoTerceiro,
  veiculoTerceiroVazio,
  type DadosVeiculoTerceiro,
  type OrigemVeiculoCarga,
} from "@/lib/cubagem/veiculoTerceiro";
import { analisarPesoPorEixo } from "@/lib/cubagem/pesoPorEixo";
import { CatalogoVeiculos3D } from "@/components/cubagem/CatalogoVeiculos3D";
import {
  capacidadeEfetivaPesoKg,
  cubagemVeiculoCompleta,
  formatarCubagem,
  volumeVeiculoM3,
  numeroPositivo,
  type DadosCubagemVeiculo,
} from "@/lib/cubagem/calculosCubagem";
import {
  calcularEquilibrioCarga,
  consolidarVolumes,
  simularCarga,
  validarMontagem,
  type VolumeCarga,
  type ResultadoCarga,
} from "@/lib/cubagem/planejamentoCarga";
import {
  calcularMetricasComparacao,
  filtrarVeiculosCompativeisComparacao,
  simularCargaSimples,
  type MetricasColunaComparacao,
} from "@/lib/cubagem/analiseSimulacao3D";
import { type SugestaoVeiculo } from "@/lib/cubagem/sugerirVeiculoCarga";
import {
  MODOS_VISUALIZACAO_3D,
  TIPOS_MERCADORIA_3D,
  useSimulador3DStore,
  type TipoMercadoria3D,
} from "@/lib/cubagem/simuladorStore";
import { inferirConfigVeiculo3D, obterModeloBiblioteca, type ConfigVeiculo3D } from "@/lib/cubagem/bibliotecaVeiculos3D";
import { useContextoInterno, baixarCsv, qtd } from "@/lib/estoque/contexto";
import { useEtapasPendentes, useConfirmarSaidaEtapas } from "@/contexts/UnsavedChangesContext";
import { cn } from "@/lib/utils";

type Veiculo = DadosCubagemVeiculo & {
  id: string;
  name: string;
  plate: string;
  vehicle_type?: string | null;
  unidade_id: string | null;
  modelo_3d_config?: Json | null;
  numero_eixos?: number | null;
  tipo_carroceria?: string | null;
};
type Plano = { id: string; nome: string; vehicle_id: string | null; veiculo_terceiro: Json | null; itens: Json; resultado: Json; separacao: string; updated_at: string };
type EtapaWizard = "volumes" | "origem" | "veiculo" | "simulacao";

const ETAPAS_WIZARD: { id: EtapaWizard; titulo: string }[] = [
  { id: "volumes", titulo: "Volumes da carga" },
  { id: "origem", titulo: "Frota ou terceiros" },
  { id: "veiculo", titulo: "Veículo" },
  { id: "simulacao", titulo: "Simulação 3D" },
];

const novoVolume = (): VolumeCarga => ({
  id: crypto.randomUUID(),
  nome: "Novo volume",
  sku: "",
  produtoIds: [],
  quantidade: 1,
  comprimento: 60,
  largura: 40,
  altura: 40,
  peso: 15,
  formato: "retangular",
  tipo: "caixa",
  embalagem: "caixa_papelao",
  destino: "",
  cliente: "",
  fragil: false,
  ordemEntrega: 1,
  permiteEmpilharEmCima: false,
  pesoMaximoEmCimaKg: null,
  permiteQualquerAngulo: false,
  sentidoObrigatorio: "livre",
  manterAgrupado: false,
});

const vazioConsolidacao: GrupoConsolidacao = {
  nome: "",
  tipo: "caixa",
  comprimento: 0,
  largura: 0,
  altura: 0,
  peso: 0,
};

const ROTULO_CURTO_ETAPA: Record<EtapaWizard, string> = {
  volumes: "Volumes",
  origem: "Origem",
  veiculo: "Veículo",
  simulacao: "3D",
};

const normalizar = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export default function CVPlanejamentoCargas() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { estabelecimentoId, usuarioId } = useContextoInterno();

  const [veiculos, setVeiculos] = useState<Veiculo[]>([]);
  const [produtos, setProdutos] = useState<ProdutoWizard[]>([]);
  const [planos, setPlanos] = useState<Plano[]>([]);
  const [etapa, setEtapa] = useState<EtapaWizard>("volumes");
  const [vehicleId, setVehicleId] = useState(params.get("veiculo") ?? "");
  const [veiculoCompId, setVeiculoCompId] = useState("");
  // Frota ou terceiros: perguntado antes da escolha do veículo. Vazio = ainda não respondido.
  const [origemVeiculo, setOrigemVeiculo] = useState<OrigemVeiculoCarga | "">(params.get("veiculo") ? "frota" : "");
  const [terceiro, setTerceiro] = useState<DadosVeiculoTerceiro>(veiculoTerceiroVazio);
  const [nome, setNome] = useState("");
  const [planId, setPlanId] = useState("");
  const [linhas, setLinhas] = useState<VolumeCarga[]>([]);
  const [separacao, setSeparacao] = useState<SeparacaoCarga>("pedido");
  // Entrada do motor conforme a separação escolhida (por pedido ou por produto)
  const linhasMotor = useMemo(() => prepararLinhasSeparacao(linhas, separacao), [linhas, separacao]);
  const [resultado, setResultado] = useState<ResultadoCarga | null>(null);
  const [selecionado, setSelecionado] = useState("");
  const [selecoes, setSelecoes] = useState<string[]>([]);
  const [busca, setBusca] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [simulando, setSimulando] = useState(false);
  const [tempoSimulacaoMs, setTempoSimulacaoMs] = useState(0);
  const [salvando, setSalvando] = useState(false);
  const [excluir, setExcluir] = useState<VolumeCarga | null>(null);
  const [agrupando, setAgrupando] = useState(false);
  const [grupo, setGrupo] = useState(vazioConsolidacao);
  const [salvo, setSalvo] = useState("");
  const [painelDirAberto, setPainelDirAberto] = useState(false);
  const [abaDireita, setAbaDireita] = useState<"visual" | "volume">("visual");
  const [maximizado, setMaximizado] = useState(false);
  const [catalogoAberto, setCatalogoAberto] = useState(false);
  const [sugestoesVeiculos, setSugestoesVeiculos] = useState<SugestaoVeiculo<Veiculo>[]>([]);
  const [progressoSugestoes, setProgressoSugestoes] = useState<EstadoProgressoEtapaVeiculo>({
    calculando: false,
    porcentagem: 0,
    processados: 0,
    total: 0,
    veiculoAtual: "",
  });

  const modoVisualizacao = useSimulador3DStore((s) => s.modoVisualizacao);
  const projecao = useSimulador3DStore((s) => s.projecao);
  const configVeiculo = useSimulador3DStore((s) => s.configVeiculo);
  const setModoVisualizacao = useSimulador3DStore((s) => s.setModoVisualizacao);
  const setProjecao = useSimulador3DStore((s) => s.setProjecao);
  const resetarCamera = useSimulador3DStore((s) => s.resetarCamera);
  const configurarAnimacao = useSimulador3DStore((s) => s.configurarAnimacao);
  const setConfigVeiculo = useSimulador3DStore((s) => s.setConfigVeiculo);
  const setModeloGlb = useSimulador3DStore((s) => s.setModeloGlb);
  const restaurarDescargaVirtual = useSimulador3DStore((s) => s.restaurarDescargaVirtual);

  const confirmarSaida = useConfirmarSaidaEtapas();
  const serializado = JSON.stringify({ nome, vehicleId, origemVeiculo, terceiro, linhas, resultado, separacao });
  const pendente = (linhas.length > 0 || nome.trim().length > 0) && serializado !== salvo;
  useEtapasPendentes("planejamento-carga", pendente, "Planejamento de cargas", descartarAoSair);

  const worker = useRef<Worker | null>(null);
  const workerSugestoes = useRef<Worker | null>(null);
  const assinaturaSugestoesRef = useRef<string>("");
  const usaTerceiro = origemVeiculo === "terceiro";
  const veiculoTerceiro = useMemo(() => montarVeiculoTerceiro(terceiro), [terceiro]);
  const falhaTerceiro = useMemo(() => validarVeiculoTerceiro(terceiro), [terceiro]);
  const idVeiculoPrincipal = usaTerceiro ? ID_VEICULO_TERCEIRO : vehicleId;
  const veiculo: Veiculo | undefined = usaTerceiro ? veiculoTerceiro ?? undefined : veiculos.find((v) => v.id === vehicleId);
  // Peso por eixo da carga simulada (estimativa pela posição dos volumes ao longo do compartimento)
  const pesoEixos = useMemo(
    () => (resultado && veiculo
      ? analisarPesoPorEixo({ comprimento_interno_cm: resultado.veiculo.comprimento_interno_cm, numero_eixos: veiculo.numero_eixos, tara_kg: veiculo.tara_kg,
          distancia_entre_eixos_cm: (veiculo as any).distancia_entre_eixos_cm, distancia_apoio_dianteiro_cm: (veiculo as any).distancia_apoio_dianteiro_cm }, resultado.posicoes)
      : null),
    [resultado, veiculo],
  );
  const veiculoComp = veiculos.find((v) => v.id === veiculoCompId && v.id !== idVeiculoPrincipal);
  const atual = linhas.find((l) => l.id === selecionado);

  const produtosFiltrados = useMemo(() => {
    const b = normalizar(busca.trim());
    return produtos
      .filter((p) => !b || normalizar(`${p.nome} ${p.sku ?? ""} ${p.sku_secundario ?? ""}`).includes(b))
      .slice(0, 30);
  }, [produtos, busca]);

  const assinaturaSugestoes = useMemo(
    () => JSON.stringify({ linhas: linhasMotor, veiculos: veiculos.map((v) => [v.id, v.comprimento_interno_cm, v.largura_interna_cm, v.altura_interna_cm, v.peso_bruto_maximo_kg, v.tara_kg, v.capacidade_peso_kg]) }),
    [linhasMotor, veiculos],
  );

  useEffect(() => {
    const precisaSugestoes = (etapa === "veiculo" && !usaTerceiro) || (etapa === "simulacao" && modoVisualizacao === "comparacao");
    if (!precisaSugestoes) {
      workerSugestoes.current?.terminate();
      workerSugestoes.current = null;
      return;
    }
    if (!linhas.length || !veiculos.length) {
      setSugestoesVeiculos([]);
      setProgressoSugestoes({ calculando: false, porcentagem: 0, processados: 0, total: 0, veiculoAtual: "" });
      return;
    }
    if (assinaturaSugestoesRef.current === assinaturaSugestoes && sugestoesVeiculos.length > 0) {
      return;
    }

    workerSugestoes.current?.terminate();
    const w = new Worker(new URL("../../lib/cubagem/planejamentoCarga.worker.ts", import.meta.url), { type: "module" });
    workerSugestoes.current = w;
    const vigia = vigiarCalculoCarga(() => {
      if (workerSugestoes.current !== w) return;
      toast.error(AVISO_CALCULO_CARGA_DEMORADO);
      setProgressoSugestoes((p) => ({ ...p, calculando: false }));
      w.terminate();
      workerSugestoes.current = null;
    });
    setProgressoSugestoes({
      calculando: true,
      porcentagem: 0,
      processados: 0,
      total: veiculos.length,
      veiculoAtual: veiculos[0]?.name ?? "",
    });

    w.onmessage = (e) => {
      if (workerSugestoes.current !== w) return;
      if (e.data?.tipo === "progresso") {
        vigia.renovar();
        setProgressoSugestoes({
          calculando: true,
          porcentagem: e.data.porcentagem ?? 0,
          processados: e.data.processados ?? 0,
          total: e.data.total ?? veiculos.length,
          veiculoAtual: e.data.veiculoAtual ?? "",
        });
        return;
      }
      if (e.data?.tipo === "concluido") {
        vigia.parar();
        assinaturaSugestoesRef.current = assinaturaSugestoes;
        setSugestoesVeiculos(e.data.sugestoes as SugestaoVeiculo<Veiculo>[]);
        setProgressoSugestoes({
          calculando: false,
          porcentagem: 100,
          processados: veiculos.length,
          total: veiculos.length,
          veiculoAtual: "",
        });
        w.terminate();
        workerSugestoes.current = null;
        return;
      }
      if (e.data?.erro) {
        vigia.parar();
        toast.error(e.data.erro);
        setProgressoSugestoes((p) => ({ ...p, calculando: false }));
        w.terminate();
        workerSugestoes.current = null;
      }
    };

    w.onerror = () => {
      if (workerSugestoes.current !== w) return;
      vigia.parar();
      toast.error("Não foi possível analisar os veículos para esta carga.");
      setProgressoSugestoes((p) => ({ ...p, calculando: false }));
      w.terminate();
      workerSugestoes.current = null;
    };

    w.postMessage({ tipo: "sugerir_veiculos", veiculos, linhas: linhasMotor });

    return () => {
      vigia.parar();
      if (workerSugestoes.current === w) {
        w.terminate();
        workerSugestoes.current = null;
      }
    };
  }, [etapa, modoVisualizacao, assinaturaSugestoes, usaTerceiro]);

  const veiculosCompativeisComparacao = useMemo(
    () => filtrarVeiculosCompativeisComparacao(sugestoesVeiculos, idVeiculoPrincipal),
    [sugestoesVeiculos, idVeiculoPrincipal],
  );

  useEffect(() => {
    if (!veiculoCompId || progressoSugestoes.calculando || sugestoesVeiculos.length === 0) return;
    if (!veiculosCompativeisComparacao.some((v) => v.id === veiculoCompId)) {
      setVeiculoCompId("");
    }
  }, [veiculoCompId, veiculosCompativeisComparacao, progressoSugestoes.calculando, sugestoesVeiculos.length]);

  const resultadoComparacao = useMemo(() => {
    if (modoVisualizacao !== "comparacao" || !veiculoComp || !linhas.length) return null;
    const sugestaoPronta = sugestoesVeiculos.find((s) => s.veiculo.id === veiculoComp.id && s.resultado);
    if (sugestaoPronta?.resultado) {
      return { resultado: sugestaoPronta.resultado, tempoMs: tempoSimulacaoMs || 15 };
    }
    if (validarMontagem(veiculoComp, linhasMotor) !== null) return null;
    // Sem resultado pronto da análise dos veículos, só cargas pequenas são calculadas aqui:
    // o motor completo roda na própria tela e travaria a página com muitos volumes.
    if (linhasMotor.reduce((n, l) => n + l.quantidade, 0) > LIMITE_VOLUMES_CALCULO_NA_TELA) return null;
    try {
      const t0 = performance.now();
      const res = simularCarga(veiculoComp, linhasMotor);
      return { resultado: res, tempoMs: Math.max(1, Math.round(performance.now() - t0)) };
    } catch {
      return null;
    }
  }, [modoVisualizacao, veiculoComp, linhas, linhasMotor, sugestoesVeiculos, tempoSimulacaoMs]);

  const comparacaoSimples = useMemo(() => {
    if (modoVisualizacao !== "comparacao" || veiculoComp || !veiculo || !linhas.length) return null;
    if (validarMontagem(veiculo, linhasMotor) !== null) return null;
    try {
      const t0 = performance.now();
      const res = simularCargaSimples(veiculo, linhasMotor);
      return { resultado: res, tempoMs: Math.max(1, Math.round(performance.now() - t0)) };
    } catch {
      return null;
    }
  }, [modoVisualizacao, veiculoComp, veiculo, linhas, linhasMotor]);

  const configVeiculoComparacao = useMemo(() => {
    if (!veiculoComp) return null;
    return inferirConfigVeiculo3D({
      comprimentoCm: Number(veiculoComp.comprimento_interno_cm) || 600,
      nome: veiculoComp.name,
      tipoVeiculo: veiculoComp.vehicle_type,
      numeroEixos: veiculoComp.numero_eixos,
      tipoCarroceria: veiculoComp.tipo_carroceria,
      configSalva: (veiculoComp.modelo_3d_config as Partial<ConfigVeiculo3D> | null) ?? null,
    });
  }, [veiculoComp]);

  const carregarPlanos = async () => {
    if (!estabelecimentoId) return;
    const { data, error } = await supabase
      .from("cv_cargo_plans")
      .select("id,nome,vehicle_id,veiculo_terceiro,itens,resultado,separacao,updated_at")
      .eq("estabelecimento_id", estabelecimentoId)
      .order("updated_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    setPlanos(data ?? []);
  };

  useEffect(() => {
    if (!estabelecimentoId) return;
    let ativo = true;
    (async () => {
      try {
        const [v, p] = await Promise.all([
          supabase
            .from("cv_vehicles")
            .select("id,name,plate,vehicle_type,unidade_id,comprimento_interno_cm,largura_interna_cm,altura_interna_cm,capacidade_peso_kg,tara_kg,peso_bruto_maximo_kg,modelo_3d_config,numero_eixos,tipo_carroceria,distancia_entre_eixos_cm,distancia_apoio_dianteiro_cm")
            .eq("estabelecimento_id", estabelecimentoId)
            .eq("active", true)
            .order("name"),
          (async () => {
            const todos: ProdutoWizard[] = [];
            for (let inicio = 0; ; inicio += 1000) {
              const { data, error } = await supabase
                .from("produtos")
                .select("id,nome,sku:codigo,sku_secundario,formato_geometrico,comprimento,largura,altura,diametro,peso_unitario,tipo_agrupamento,quantidade_por_agrupamento,embalagem_comprimento,embalagem_largura,embalagem_altura,embalagem_peso,permite_empilhamento_acima,peso_maximo_empilhamento_kg,permite_girar_qualquer_angulo")
                .eq("estabelecimento_id", estabelecimentoId)
                .order("id")
                .range(inicio, inicio + 999);
              if (error) throw error;
              todos.push(...(data ?? []));
              if (!data || data.length < 1000) break;
            }
            return todos;
          })(),
        ]);
        if (v.error) throw v.error;
        if (!ativo) return;
        setVeiculos((v.data ?? []).filter(cubagemVeiculoCompleta));
        setProdutos(p);
        await carregarPlanos();
      } catch {
        if (ativo) toast.error("Não foi possível carregar os dados de planejamento.");
      } finally {
        if (ativo) setCarregando(false);
      }
    })();
    return () => {
      ativo = false;
    };
  }, [estabelecimentoId]);

  useEffect(() => () => worker.current?.terminate(), []);

  useEffect(() => {
    if (etapa !== "simulacao" && maximizado) {
      setMaximizado(false);
    }
  }, [etapa, maximizado]);

  useEffect(() => {
    if (!maximizado) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMaximizado(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [maximizado]);

  // Sincroniza a configuração modular 3D (cabine GLB, eixos, carroceria) ao selecionar um veículo
  useEffect(() => {
    if (!veiculo) return;
    const configSalva = (veiculo.modelo_3d_config as Partial<ConfigVeiculo3D> | null) ?? null;
    const inferida = inferirConfigVeiculo3D({
      comprimentoCm: numeroPositivo(veiculo.comprimento_interno_cm),
      nome: veiculo.name,
      tipoVeiculo: veiculo.vehicle_type,
      numeroEixos: veiculo.numero_eixos,
      tipoCarroceria: veiculo.tipo_carroceria,
      configSalva,
    });
    setConfigVeiculo(inferida);
  }, [veiculo?.id, veiculo?.comprimento_interno_cm, veiculo?.name, veiculo?.vehicle_type, veiculo?.numero_eixos, veiculo?.tipo_carroceria, veiculo?.modelo_3d_config, setConfigVeiculo]);

  const invalidarSimulacao = () => {
    worker.current?.terminate();
    worker.current = null;
    setSimulando(false);
    setResultado(null);
    configurarAnimacao(0, false);
  };

  const invalidar = () => {
    invalidarSimulacao();
    assinaturaSugestoesRef.current = "";
    setSugestoesVeiculos([]);
    setVeiculoCompId("");
  };

  const alterar = (id: string, d: Partial<VolumeCarga>) => {
    invalidar();
    setLinhas((ls) => ls.map((l) => (l.id === id ? { ...l, ...d } : l)));
  };

  const adicionarPedido = (novas: VolumeCarga[]) => {
    invalidar();
    setLinhas((ls) => [...ls, ...novas]);
  };

  const removerPedido = (pedidoId: string) => {
    invalidar();
    const ids = new Set(linhas.filter((l) => l.pedidoId === pedidoId).map((l) => l.id));
    setLinhas((ls) => ls.filter((l) => l.pedidoId !== pedidoId));
    setSelecoes((s) => s.filter((id) => !ids.has(id)));
    if (ids.has(selecionado)) setSelecionado("");
  };

  const moverPedido = (pedidoId: string, direcao: -1 | 1) => {
    invalidar();
    setLinhas((ls) => moverPedidoNaEntrega(ls, pedidoId, direcao));
  };

  const trocarSeparacao = (s: SeparacaoCarga) => {
    if (s === separacao) return;
    invalidar();
    setSeparacao(s);
  };

  // Por padrão a simulação abre mostrando a carga separada como foi montada: por pedido ou por produto
  const aplicarVisualPadrao = () => {
    if (separacao === "produto") setModoVisualizacao("produto");
    else if (new Set(linhas.map((l) => l.pedidoId ?? `entrega:${l.ordemEntrega ?? 1}`)).size > 1) setModoVisualizacao("sequencia");
  };

  const adicionar = (l: VolumeCarga) => {
    invalidar();
    setLinhas((ls) => [...ls, l]);
    setSelecionado(l.id);
  };

  const simularNoWorker = async (veicAlvo: Veiculo) => {
    try { await validarPedidosParaCarga(linhas); }
    catch (e) { toast.error((e as Error).message); return; }
    const erro = validarMontagem(veicAlvo, linhasMotor);
    if (erro) {
      const faltante = linhas.find((l) => ![l.comprimento, l.largura, l.altura, l.peso].every((n) => Number.isFinite(n) && n > 0));
      if (faltante) {
        setSelecionado(faltante.id);
        setEtapa("volumes");
      }
      return toast.error(erro);
    }
    invalidarSimulacao();
    setSimulando(true);
    const inicioMs = performance.now();
    const w = new Worker(new URL("../../lib/cubagem/planejamentoCarga.worker.ts", import.meta.url), { type: "module" });
    worker.current = w;
    const vigia = vigiarCalculoCarga(() => {
      if (worker.current !== w) return;
      setSimulando(false);
      toast.error(AVISO_CALCULO_CARGA_DEMORADO);
      w.terminate();
      worker.current = null;
    });
    w.onmessage = (e) => {
      vigia.parar();
      if (worker.current !== w) return;
      setSimulando(false);
      if (e.data.erro) {
        toast.error(e.data.erro);
      } else {
        const res = e.data.resultado as ResultadoCarga;
        setResultado(res);
        setTempoSimulacaoMs(Math.max(1, Math.round(performance.now() - inicioMs)));
        configurarAnimacao(res.posicoes.length, true);
      }
      w.terminate();
      worker.current = null;
    };
    w.onerror = () => {
      vigia.parar();
      if (worker.current !== w) return;
      setSimulando(false);
      toast.error("Não foi possível calcular a carga.");
      w.terminate();
      worker.current = null;
    };
    w.postMessage({ veiculo: veicAlvo, linhas: linhasMotor });
  };

  const promoverVeiculoComparacaoParaPrincipal = () => {
    if (!veiculoComp || !resultadoComparacao?.resultado) return;
    const anteriorId = usaTerceiro ? "" : vehicleId;
    const anteriorCompativel = sugestoesVeiculos.some((s) => s.veiculo.id === anteriorId && s.cabeTudo);
    setOrigemVeiculo("frota");
    setVehicleId(veiculoComp.id);
    setVeiculoCompId(anteriorCompativel && anteriorId !== veiculoComp.id ? anteriorId : "");
    setResultado(resultadoComparacao.resultado);
    setTempoSimulacaoMs(resultadoComparacao.tempoMs);
    restaurarDescargaVirtual();
    configurarAnimacao(resultadoComparacao.resultado.posicoes.length, true);
    toast.success(`Veículo principal alterado para ${veiculoComp.plate} · ${veiculoComp.name}`);
  };

  const escolherOrigem = (origem: OrigemVeiculoCarga) => {
    if (origem !== origemVeiculo) {
      invalidarSimulacao();
      setVeiculoCompId("");
      setOrigemVeiculo(origem);
    }
    setEtapa("veiculo");
  };

  const alterarTerceiro = (dados: DadosVeiculoTerceiro) => {
    invalidarSimulacao();
    setTerceiro(dados);
  };

  /** Aviso do que falta para ter um veículo: dado obrigatório do terceiro ou escolha na frota. */
  const avisoSemVeiculo = () =>
    usaTerceiro
      ? validarVeiculoTerceiro(terceiro)?.mensagem ?? "Informe os dados do caminhão de terceiros."
      : "Escolha um veículo ou aceite a sugestão do sistema.";

  const simular = () => {
    if (!veiculo) return toast.error(avisoSemVeiculo());
    simularNoWorker(veiculo);
  };

  const validarVolumesParaAvancar = () => {
    if (!linhas.length) {
      toast.error("Adicione pelo menos um volume antes de escolher o veículo.");
      return false;
    }
    const faltante = linhas.find(
      (l) => !Number.isFinite(l.quantidade) || l.quantidade < 1 || ![l.comprimento, l.largura, l.altura, l.peso].every((n) => Number.isFinite(n) && n > 0),
    );
    if (faltante) {
      setSelecionado(faltante.id);
      toast.error(`Preencha medidas, peso e quantidade válidos para "${faltante.nome}".`);
      return false;
    }
    return true;
  };

  const irParaEtapa = async (alvo: EtapaWizard) => {
    if (alvo === etapa) return;
    if (alvo === "origem") {
      if (!validarVolumesParaAvancar()) return;
      setEtapa("origem");
      return;
    }
    if (alvo === "veiculo" || alvo === "simulacao") {
      if (!validarVolumesParaAvancar()) return;
      if (!origemVeiculo) {
        setEtapa("origem");
        toast.error("Informe se a carga vai em veículo da frota ou de terceiros.");
        return;
      }
    }
    if (alvo === "veiculo") {
      setEtapa("veiculo");
      return;
    }
    if (alvo === "simulacao") {
      try { await validarPedidosParaCarga(linhas); }
      catch (e) { toast.error((e as Error).message); return; }
      if (!veiculo) {
        setEtapa("veiculo");
        toast.error(avisoSemVeiculo());
        return;
      }
      const sugAtual = sugestoesVeiculos.find((s) => s.veiculo.id === veiculo.id);
      const cacheValido = assinaturaSugestoesRef.current === assinaturaSugestoes && Boolean(sugAtual?.resultado);
      setEtapa("simulacao");
      aplicarVisualPadrao();
      if (cacheValido && sugAtual?.resultado) {
        setResultado(sugAtual.resultado);
        configurarAnimacao(sugAtual.resultado.posicoes.length, true);
      } else if (!resultado) {
        simularNoWorker(veiculo);
      } else {
        configurarAnimacao(resultado.posicoes.length, true);
      }
      return;
    }
    setEtapa("volumes");
  };

  const selecionarSugestaoVeiculo = async (s: SugestaoVeiculo<Veiculo>, avancar = false) => {
    if (avancar) {
      try { await validarPedidosParaCarga(linhas); }
      catch (e) { toast.error((e as Error).message); return; }
    }
    setVehicleId(s.veiculo.id);
    if (s.resultado) {
      setResultado(s.resultado);
      configurarAnimacao(s.resultado.posicoes.length, avancar);
    } else {
      invalidar();
    }
    if (avancar) {
      setEtapa("simulacao");
      aplicarVisualPadrao();
    }
  };

  const usarRecomendadoEAvancar = () => {
    const rec = sugestoesVeiculos.find((s) => s.recomendado);
    if (!rec) return;
    selecionarSugestaoVeiculo(rec, true);
  };

  const salvar = async () => {
    if (!veiculo || !estabelecimentoId || !usuarioId) return toast.error(origemVeiculo ? avisoSemVeiculo() : "Selecione o veículo.");
    if (!nome.trim()) {
      toast.error("Informe um nome para salvar o planejamento.");
      document.getElementById("carga-nome-salvar")?.focus();
      document.getElementById("carga-nome")?.focus();
      return;
    }
    if (!linhas.length) return toast.error("Adicione os volumes da carga.");
    setSalvando(true);
    try {
      await validarPedidosParaCarga(linhas);
      const base = {
        nome: nome.trim(),
        vehicle_id: usaTerceiro ? null : veiculo.id,
        veiculo_terceiro: usaTerceiro ? (JSON.parse(JSON.stringify(terceiro)) as Json) : null,
        unidade_id: veiculo.unidade_id,
        itens: JSON.parse(JSON.stringify(linhas)) as Json,
        separacao,
        resultado: resultado ? (JSON.parse(JSON.stringify(resultado)) as Json) : null,
      };
      const query = planId
        ? supabase.from("cv_cargo_plans").update(base).eq("id", planId).eq("estabelecimento_id", estabelecimentoId)
        : supabase.from("cv_cargo_plans").insert({ ...base, estabelecimento_id: estabelecimentoId, criado_por: usuarioId });
      const { data, error } = await query.select("id").single();
      if (error) throw error;
      setPlanId(data.id);
      setSalvo(serializado);
      await carregarPlanos();
      toast.success("Planejamento salvo.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar o planejamento.");
    } finally {
      setSalvando(false);
    }
  };

  const abrirPlano = async (id: string) => {
    const p = planos.find((item) => item.id === id);
    if (!p) return;
    try { await validarPedidosParaCarga(p.itens as unknown as VolumeCarga[]); }
    catch (e) { toast.error((e as Error).message); return; }
    invalidar();
    setPlanId(p.id);
    setNome(p.nome);
    const terceiroSalvo = p.vehicle_id ? null : lerVeiculoTerceiro(p.veiculo_terceiro);
    const origemSalva: OrigemVeiculoCarga = terceiroSalvo ? "terceiro" : "frota";
    const dadosTerceiro = terceiroSalvo ?? veiculoTerceiroVazio();
    setVehicleId(p.vehicle_id ?? "");
    setOrigemVeiculo(origemSalva);
    setTerceiro(dadosTerceiro);
    const itens = p.itens as unknown as VolumeCarga[];
    const res = p.resultado as unknown as ResultadoCarga | null;
    setLinhas(itens);
    setSeparacao(lerSeparacaoCarga(p.separacao));
    setResultado(res);
    configurarAnimacao(res?.posicoes.length ?? 0, false);
    setSelecionado("");
    setSelecoes([]);
    setAgrupando(false);
    setEtapa(res ? "simulacao" : itens.length > 0 ? "veiculo" : "volumes");
    setSalvo(JSON.stringify({ nome: p.nome, vehicleId: p.vehicle_id ?? "", origemVeiculo: origemSalva, terceiro: dadosTerceiro, linhas: p.itens, resultado: p.resultado, separacao: lerSeparacaoCarga(p.separacao) }));
  };

  const novo = () => {
    invalidar();
    setPlanId("");
    setNome("");
    setLinhas([]);
    setSeparacao("pedido");
    setOrigemVeiculo(params.get("veiculo") ? "frota" : "");
    setTerceiro(veiculoTerceiroVazio());
    setSelecionado("");
    setSelecoes([]);
    setAgrupando(false);
    setEtapa("volumes");
    setSalvo("");
  };

  function descartarAoSair() {
    novo();
    setVehicleId(params.get("veiculo") ?? "");
    setVeiculoCompId("");
    setBusca("");
    setGrupo(vazioConsolidacao);
    setExcluir(null);
    setMaximizado(false);
    setCatalogoAberto(false);
  }

  const iniciarNovo = () => {
    if (!confirmarSaida(novo, ["planejamento-carga"])) novo();
  };
  const trocarPlano = (id: string) => {
    if (!confirmarSaida(() => abrirPlano(id), ["planejamento-carga"])) abrirPlano(id);
  };

  const consolidar = () => {
    if (!grupo.nome.trim() || ![grupo.comprimento, grupo.largura, grupo.altura, grupo.peso].every((n) => Number.isFinite(n) && n > 0)) {
      return toast.error("Informe identificação, medidas e peso bruto da embalagem.");
    }
    const selecionadas = linhas.filter((l) => selecoes.includes(l.id));
    if (!selecionadas.length) return;
    const l = consolidarVolumes(selecionadas, grupo);
    invalidar();
    setLinhas((ls) => [...ls.filter((item) => !selecoes.includes(item.id)), l]);
    setSelecionado(l.id);
    setSelecoes([]);
    setAgrupando(false);
  };

  const exportar = () => {
    if (!resultado) return;
    baixarCsv(`${nome || "planejamento-carga"}.csv`, [
      ["Sequência", "Pedido", "Volume", "Veículo", "X (cm)", "Y (cm)", "Z (cm)", "Comprimento (cm)", "Largura (cm)", "Altura (cm)", "Peso (kg)", "Destino", "Cliente", "Situação"],
      ...resultado.posicoes.map((p, idx) => [
        p.sequencia ?? idx + 1,
        p.pedidoRotulo ?? "",
        p.nome,
        veiculo?.plate ?? "",
        p.x,
        p.y,
        p.z,
        p.comprimento,
        p.largura,
        p.altura,
        p.peso,
        p.destino ?? "",
        p.cliente ?? "",
        "Alocado",
      ]),
      ...resultado.pendentes.map((p) => ["", "", `${p.nome} (${p.quantidade})`, veiculo?.plate ?? "", "", "", "", "", "", "", "", "", "", p.motivo]),
    ]);
  };

  const totalVolumes = linhas.reduce((n, l) => n + (Number(l.quantidade) || 0), 0);
  const pendentes = resultado?.pendentes.reduce((n, p) => n + p.quantidade, 0) ?? 0;
  const dadosCena = resultado?.veiculo ?? veiculo;
  const idxEtapa = ETAPAS_WIZARD.findIndex((e) => e.id === etapa);
  const nomeCompartimento = useMemo(() => {
    if (!configVeiculo) return "no veículo";
    const modelo = obterModeloBiblioteca(configVeiculo.modeloCodigo);
    if (modelo.ehCarreta) return "no semirreboque";
    if (modelo.tipoCarroceria === "aberta") return "na carroceria";
    if (modelo.categoria === "Van") return "no furgão";
    return "no baú";
  }, [configVeiculo]);

  return (
    <div className="p-2 pb-28 sm:p-4 sm:pb-28 lg:p-6">
    <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-sim-border bg-sim-bg text-sim-text shadow-sm">
      {/* BARRA SUPERIOR: Título, Planos salvos e Ações gerais */}
      <header className="space-y-2.5 border-b border-sim-border bg-sim-panel px-3 py-3 sm:space-y-3 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/15 text-primary">
              <Boxes className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold tracking-tight text-sim-text sm:text-base">Planejamento de Cargas 3D</h1>
              <p className="truncate text-[11px] text-sim-muted">
                {veiculo
                  ? `${veiculo.plate} · ${formatarCubagem(volumeVeiculoM3(veiculo))} · Cap. ${qtd(capacidadeEfetivaPesoKg(veiculo))} kg`
                  : "Monte os volumes e escolha ou deixe o sistema sugerir o veículo ideal"}
              </p>
            </div>
          </div>
          <div className="flex min-w-0 items-center gap-1.5 max-sm:w-full sm:flex-wrap">
            <Select value={planId} onValueChange={trocarPlano}>
              <SelectTrigger className="h-8 min-w-0 flex-1 border-sim-border bg-sim-bg text-xs text-sim-text sm:w-56 sm:flex-none" aria-label="Planejamentos salvos">
                <History className="mr-1.5 h-3.5 w-3.5 shrink-0 text-sim-muted" />
                <SelectValue placeholder="Abrir planejamento salvo" />
              </SelectTrigger>
              <SelectContent>
                {planos.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button type="button" size="sm" variant="outline" title="Novo planejamento" aria-label="Novo planejamento" className="h-8 shrink-0 border-sim-border bg-sim-bg text-xs text-sim-text hover:bg-sim-border max-sm:w-8 max-sm:px-0" onClick={iniciarNovo}>
              <Plus className="h-3.5 w-3.5 sm:mr-1" />
              <span className="max-sm:sr-only">Novo</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              title="Biblioteca 3D"
              aria-label="Biblioteca 3D"
              className="h-8 shrink-0 border-sim-border bg-sim-bg text-xs text-sim-text hover:bg-sim-border max-sm:w-8 max-sm:px-0"
              onClick={() => setCatalogoAberto((v) => !v)}
            >
              <Layers className="h-3.5 w-3.5 sm:mr-1" />
              <span className="max-sm:sr-only">Biblioteca 3D</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              title="Cubagem e peso"
              aria-label="Cubagem e peso"
              className="h-8 shrink-0 border-sim-border bg-sim-bg text-xs text-sim-text hover:bg-sim-border max-sm:w-8 max-sm:px-0"
              onClick={() => navigate(`/controle-veiculos/veiculos${vehicleId && !usaTerceiro ? `?veiculo=${vehicleId}&aba=cubagem` : ""}`)}
            >
              <Truck className="h-3.5 w-3.5 sm:mr-1" />
              <span className="max-sm:sr-only">Cubagem e peso</span>
            </Button>
          </div>
        </div>

        {/* Barra de etapas do Wizard em setas */}
        <nav aria-label="Etapas do planejamento de carga" className="space-y-1.5">
          <div className="flex w-full gap-1 overflow-hidden">
            {ETAPAS_WIZARD.map((item, k) => {
              const ativa = item.id === etapa;
              const concluida = k < idxEtapa;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => irParaEtapa(item.id)}
                  style={{
                    clipPath:
                      k === 0
                        ? "polygon(0 0,calc(100% - 12px) 0,100% 50%,calc(100% - 12px) 100%,0 100%)"
                        : "polygon(0 0,calc(100% - 12px) 0,100% 50%,calc(100% - 12px) 100%,0 100%,12px 50%)",
                  }}
                  className={cn(
                    "flex min-w-0 flex-1 basis-0 items-center justify-center gap-1 px-2 py-2 pl-3 text-[11px] font-semibold transition-colors sm:gap-1.5 sm:pl-5 sm:pr-4 sm:text-sm",
                    // No celular a etapa atual ganha espaço para mostrar o nome inteiro.
                    ativa && "max-sm:flex-[1.8]",
                    ativa
                      ? "bg-primary text-primary-foreground"
                      : concluida
                        ? "bg-primary/25 text-sim-text hover:bg-primary/35"
                        : "bg-sim-bg text-sim-muted hover:text-sim-text",
                  )}
                >
                  <span className={cn("inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-background/85 text-[11px] font-bold text-foreground", !ativa && "max-sm:hidden")}>
                    {k + 1}
                  </span>
                  <span className="truncate sm:hidden">{ROTULO_CURTO_ETAPA[item.id]}</span>
                  <span className="hidden truncate sm:inline lg:hidden">{item.id === "simulacao" ? item.titulo : ROTULO_CURTO_ETAPA[item.id]}</span>
                  <span className="hidden truncate lg:inline">{item.titulo}</span>
                  {item.id === "volumes" && totalVolumes > 0 && (
                    <span className={cn("rounded bg-background/85 px-1.5 text-[10px] font-semibold text-foreground", !ativa && "max-sm:hidden")}>{totalVolumes}</span>
                  )}
                  {item.id === "origem" && origemVeiculo && (
                    <span className="hidden rounded bg-background/85 px-1.5 text-[10px] font-semibold text-foreground sm:inline">{usaTerceiro ? "Terceiros" : "Frota"}</span>
                  )}
                  {item.id === "veiculo" && veiculo && (
                    <span className="hidden rounded bg-background/85 px-1.5 text-[10px] font-semibold text-foreground sm:inline">{veiculo.plate}</span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-sim-muted">
            Etapa {idxEtapa + 1} de {ETAPAS_WIZARD.length} ·{" "}
            {etapa === "volumes"
              ? "Selecione os pedidos ou produtos, confira quantidades, ordem de entrega e regras de orientação."
              : etapa === "origem"
                ? "Informe se a carga vai em veículo da frota ou de terceiros."
              : etapa === "veiculo"
                ? usaTerceiro
                  ? "Informe os dados do caminhão de terceiros e confira o desenho em 3D."
                  : "Use o veículo sugerido pelo sistema ou escolha manualmente outro veículo da frota."
                : "Confira o carregamento em 3D, exporte a sequência ou salve o planejamento."}
          </p>
        </nav>
      </header>

      {carregando ? (
        <div className="flex items-center justify-center gap-2 py-20 text-sm text-sim-muted">
          <Loader2 className="h-4 w-4 animate-spin" />
          Carregando produtos, veículos e planejamentos…
        </div>
      ) : catalogoAberto ? (
        <CatalogoVeiculos3D
          configAtual={configVeiculo}
          onAplicarModelo={(cfg, glbUrl, glbNome) => {
            setConfigVeiculo(cfg);
            setModeloGlb(glbUrl ?? null, glbNome ?? null);
            if (veiculo && linhas.length > 0) setEtapa("simulacao");
          }}
          onVoltar={() => setCatalogoAberto(false)}
        />
      ) : etapa === "volumes" ? (
        <EtapaVolumesWizard
          nomePlano={nome}
          onChangeNomePlano={setNome}
          produtosFiltrados={produtosFiltrados}
          busca={busca}
          onChangeBusca={setBusca}
          linhas={linhas}
          selecionado={selecionado}
          onSelecionar={setSelecionado}
          selecoes={selecoes}
          onChangeSelecoes={setSelecoes}
          onAdicionar={adicionar}
          onAdicionarAvulso={() => adicionar(novoVolume())}
          onAlterar={alterar}
          onSolicitarExclusao={setExcluir}
          agrupando={agrupando}
          onChangeAgrupando={setAgrupando}
          grupo={grupo}
          onChangeGrupo={setGrupo}
          onConfirmarConsolidacao={consolidar}
          separacao={separacao}
          onChangeSeparacao={trocarSeparacao}
          painelPedidos={
            <SeletorPedidosCarga
              estabelecimentoId={estabelecimentoId}
              produtos={produtos}
              linhas={linhas}
              onAdicionarPedido={adicionarPedido}
              onRemoverPedido={removerPedido}
              onMoverPedido={moverPedido}
            />
          }
          onIniciarConsolidacao={() => {
            setGrupo({
              ...vazioConsolidacao,
              peso: linhas.filter((l) => selecoes.includes(l.id)).reduce((n, l) => n + l.peso * l.quantidade, 0),
            });
            setAgrupando(true);
          }}
        />
      ) : etapa === "origem" ? (
        <EtapaOrigemVeiculo origem={origemVeiculo} totalFrota={veiculos.length} onEscolher={escolherOrigem} />
      ) : etapa === "veiculo" && usaTerceiro ? (
        <EtapaVeiculoTerceiro dados={terceiro} onChange={alterarTerceiro} />
      ) : etapa === "veiculo" ? (
        <EtapaVeiculoWizard
          sugestoes={sugestoesVeiculos}
          vehicleId={idVeiculoPrincipal}
          progressoCalculo={progressoSugestoes}
          onSelecionarVeiculo={(s) => selecionarSugestaoVeiculo(s, false)}
          onUsarRecomendado={usarRecomendadoEAvancar}
          onAbrirCubagemVeiculo={(id) => navigate(`/controle-veiculos/veiculos?veiculo=${id}&aba=cubagem`)}
        />
      ) : (
        (() => {
          const usandoHeuristicaComparacao = modoVisualizacao === "comparacao" && !veiculoComp && Boolean(comparacaoSimples);
          const veiculoCenaEsquerda = dadosCena;
          const posicoesCenaEsquerda = usandoHeuristicaComparacao
            ? (comparacaoSimples?.resultado.posicoes ?? [])
            : (resultado?.posicoes ?? []);
          const veiculoCenaDireita = usandoHeuristicaComparacao ? dadosCena : veiculoComp;
          const posicoesCenaDireita = usandoHeuristicaComparacao
            ? (resultado?.posicoes ?? [])
            : (resultadoComparacao?.resultado.posicoes ?? []);
          const configCenaDireita = usandoHeuristicaComparacao ? configVeiculo : configVeiculoComparacao;
          const metricasCompA: MetricasColunaComparacao | null =
            modoVisualizacao !== "comparacao"
              ? null
              : usandoHeuristicaComparacao && comparacaoSimples
                ? calcularMetricasComparacao("A SIMPLES", comparacaoSimples.resultado, totalVolumes, comparacaoSimples.tempoMs)
                : resultado
                  ? calcularMetricasComparacao(veiculo?.plate || "VEÍCULO A", resultado, totalVolumes, tempoSimulacaoMs || 15)
                  : null;
          const metricasCompB: MetricasColunaComparacao | null =
            modoVisualizacao !== "comparacao"
              ? null
              : usandoHeuristicaComparacao && resultado
                ? calcularMetricasComparacao("B AVANÇADO", resultado, totalVolumes, tempoSimulacaoMs || 45)
                : resultadoComparacao
                  ? calcularMetricasComparacao(
                      veiculoComp?.plate || "VEÍCULO B",
                      resultadoComparacao.resultado,
                      totalVolumes,
                      resultadoComparacao.tempoMs,
                    )
                  : null;
          const conteudoSimulacao = (
        <div className={cn(maximizado && "fixed inset-0 z-[10000] flex h-dvh w-screen flex-col overflow-hidden bg-sim-bg")}>
          {/* Barra de controles 3D na Etapa 3 (oculta no modo maximizado para usar 100% da tela) */}
          {!maximizado && (
          <div className="space-y-2 border-b border-sim-border bg-sim-panel/70 px-3 py-2.5 sm:px-5">
            {/* Seletor compacto no celular e modos em uma linha fluida no tablet. */}
            <div className="w-full lg:hidden">
              <div className="sm:hidden">
                <Select value={modoVisualizacao} onValueChange={setModoVisualizacao}>
                  <SelectTrigger className="h-9 w-full border-sim-border bg-sim-bg text-xs text-sim-text" aria-label="Modo de visualização 3D">
                    <SelectValue placeholder="Modo de visualização" />
                  </SelectTrigger>
                  <SelectContent>
                    {MODOS_VISUALIZACAO_3D.map((m) => <SelectItem key={m.valor} value={m.valor}>{m.rotulo}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="hidden flex-wrap items-center gap-1 sm:flex">
                {MODOS_VISUALIZACAO_3D.map((m) => (
                  <button
                    key={m.valor}
                    type="button"
                    title={m.descricao}
                    onClick={() => setModoVisualizacao(m.valor)}
                    className={cn(
                      "rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors",
                      modoVisualizacao === m.valor
                        ? "bg-primary text-primary-foreground"
                        : "border border-sim-border bg-sim-bg text-sim-muted hover:bg-sim-border hover:text-sim-text",
                    )}
                  >
                    {m.rotulo}
                  </button>
                ))}
              </div>
            </div>
            <div className="hidden items-center gap-2 text-xs text-sim-muted lg:flex">
              <span className="font-medium text-sim-text">{veiculo?.name ?? "Veículo"}</span>
              {veiculo?.plate && <span>· {veiculo.plate}</span>}
              <span>· Arraste para orbitar 360°</span>
            </div>
            <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
              <Input
                id="carga-nome-salvar"
                aria-label="Nome do planejamento"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Nome para salvar *"
                className="h-9 w-full border-sim-border bg-sim-bg text-xs text-sim-text placeholder:text-sim-muted sm:h-8 sm:w-48"
              />
              <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)_repeat(5,2rem)] gap-1 sm:flex sm:flex-wrap sm:items-center sm:gap-1.5">
                <Button type="button" size="sm" variant="outline" disabled={simulando || !veiculo || !linhas.length} className="h-8 min-w-0 border-sim-border bg-sim-bg px-1.5 text-[11px] text-sim-text lg:hidden" onClick={simular}>
                  {simulando ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Play className="mr-1 h-3 w-3" />}
                  <span className="sm:hidden">Calcular</span><span className="hidden sm:inline">Recalcular</span>
                </Button>
                <Button type="button" size="sm" disabled={salvando || simulando || !linhas.length} className="h-8 min-w-0 px-2 text-[11px]" onClick={salvar}>
                  {salvando ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Save className="mr-1 h-3 w-3" />}
                  Salvar
                </Button>
                <Button type="button" size="sm" variant="outline" className="h-8 w-8 border-sim-border bg-sim-bg p-0 text-[10px] text-sim-muted hover:text-sim-text sm:w-auto sm:px-2 sm:text-[11px]" title="Alternar projeção" onClick={() => setProjecao(projecao === "perspectiva" ? "ortografica" : "perspectiva")}>
                  <span className="sm:hidden">{projecao === "perspectiva" ? "3D" : "2D"}</span><span className="hidden sm:inline">{projecao === "perspectiva" ? "Perspectiva" : "Ortográfica"}</span>
                </Button>
                <Button type="button" size="icon" variant="outline" className="h-8 w-8 border-sim-border bg-sim-bg text-sim-muted hover:text-sim-text sm:h-7 sm:w-7" title="Restaurar câmera" aria-label="Restaurar câmera" onClick={resetarCamera}>
                  <RotateCcw className="h-3.5 w-3.5" />
                </Button>
                <Button type="button" size="sm" variant="outline" disabled={!resultado} className="h-8 w-8 border-sim-border bg-sim-bg p-0 text-sim-text sm:h-7 sm:w-auto sm:px-2 sm:text-[11px]" title="Exportar CSV" aria-label="Exportar CSV" onClick={exportar}>
                  <Download className="h-3.5 w-3.5 sm:mr-1" /><span className="hidden sm:inline">CSV</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 w-8 border-sim-border bg-sim-bg p-0 text-sim-muted hover:text-sim-text sm:h-7 sm:w-auto sm:px-2 sm:text-[11px]"
                  title={maximizado ? "Restaurar tamanho da simulação (Esc)" : "Maximizar área da simulação 3D"}
                  aria-label={maximizado ? "Restaurar tamanho da simulação" : "Maximizar área da simulação 3D"}
                  onClick={() => setMaximizado((v) => !v)}
                >
                  {maximizado ? <Minimize2 className="h-3.5 w-3.5 sm:mr-1" /> : <Maximize2 className="h-3.5 w-3.5 sm:mr-1" />}
                  <span className="hidden sm:inline">{maximizado ? "Restaurar" : "Maximizar"}</span>
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="h-8 w-8 border-sim-border bg-sim-bg text-sim-muted hover:text-sim-text sm:h-7 sm:w-7"
                  title={painelDirAberto ? "Recolher propriedades e raio-X" : "Abrir propriedades e raio-X"}
                  aria-label={painelDirAberto ? "Recolher propriedades e raio-X" : "Abrir propriedades e raio-X"}
                  onClick={() => setPainelDirAberto((v) => !v)}
                >
                  {painelDirAberto ? <PanelRightClose className="h-3.5 w-3.5" /> : <PanelRightOpen className="h-3.5 w-3.5" />}
                </Button>
              </div>
              <p className="text-center text-[10px] text-sim-muted sm:hidden">Arraste para girar · use dois dedos para aproximar</p>
            </div>
          </div>
          )}

          <div className={cn("grid min-w-0 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_auto]", maximizado && "min-h-0 flex-1")}>
          {/* ÁREA CENTRAL AMPLA: Visualização 3D Industrial */}
          <main className={cn("relative min-w-0 flex-1", maximizado && "flex min-h-0 flex-col")}>
            <SimuladorCargaCanvas3D
              veiculo={veiculoCenaEsquerda}
              veiculoComparacao={veiculoCenaDireita}
              configVeiculoComparacao={configCenaDireita}
              linhas={linhas}
              posicoes={posicoesCenaEsquerda}
              posicoesComparacao={posicoesCenaDireita}
              selecionado={selecionado}
              onSelecionar={(id) => {
                setSelecionado(id);
                setAgrupando(false);
                setAbaDireita("volume");
                setPainelDirAberto(true);
              }}
              ocultarControlesPadrao
              hudOverlay={
                <HudSimulacao3DOverlay
                  posicoes={resultado?.posicoes ?? []}
                  alocados={resultado?.posicoes.length ?? 0}
                  totalVolumes={totalVolumes}
                  pesoKg={resultado?.peso ?? null}
                  capacidadeKg={veiculo ? capacidadeEfetivaPesoKg(veiculo) : null}
                  volumeCompartimentoM3={veiculo ? volumeVeiculoM3(veiculo) : null}
                  ocupacao={resultado?.ocupacao ?? null}
                  pendentes={pendentes}
                  simulado={Boolean(resultado)}
                  simulando={simulando}
                  podeRecalcular={Boolean(veiculo && linhas.length)}
                  onRecalcular={simular}
                  nomeCompartimento={nomeCompartimento}
                  equilibrio={resultado ? (resultado.equilibrio ?? calcularEquilibrioCarga(resultado.veiculo, resultado.posicoes)) : null}
                  pesoEixos={pesoEixos}
                  maximizado={maximizado}
                  onAlternarMaximizar={() => setMaximizado((v) => !v)}
                  veiculoDim={
                    resultado?.veiculo
                      ? {
                          comprimento: numeroPositivo(resultado.veiculo.comprimento_interno_cm) ?? 600,
                          largura: numeroPositivo(resultado.veiculo.largura_interna_cm) ?? 230,
                          altura: numeroPositivo(resultado.veiculo.altura_interna_cm) ?? 220,
                        }
                      : veiculo
                      ? {
                          comprimento: numeroPositivo(veiculo.comprimento_interno_cm) ?? 600,
                          largura: numeroPositivo(veiculo.largura_interna_cm) ?? 230,
                          altura: numeroPositivo(veiculo.altura_interna_cm) ?? 220,
                        }
                      : null
                  }
                  configVeiculo={configVeiculo}
                  comparacaoA={metricasCompA}
                  comparacaoB={metricasCompB}
                  comparacaoModoHeuristica={usandoHeuristicaComparacao}
                  veiculoCompId={veiculoCompId}
                  veiculosCompativeis={veiculosCompativeisComparacao}
                  carregandoCompativeis={progressoSugestoes.calculando}
                  progressoCompativeisPct={progressoSugestoes.porcentagem}
                  onSelecionarVeiculoComp={setVeiculoCompId}
                  onPromoverVeiculoComp={promoverVeiculoComparacaoParaPrincipal}
                  onSelecionarVolume={(id) => {
                    setSelecionado(id);
                    setAgrupando(false);
                    setAbaDireita("volume");
                  }}
                />
              }
              className={maximizado ? "h-full min-h-0 flex-1" : "h-[360px] sm:h-[500px] lg:h-[680px]"}
            />
            {resultado && resultado.pendentes.length > 0 && (
              <div className="border-t border-destructive/40 bg-sim-panel px-3 py-2">
                <p className="text-xs font-medium text-destructive">Volumes não alocados ({pendentes}):</p>
                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] text-sim-muted">
                  {resultado.pendentes.map((p, i) => (
                    <span key={i}>
                      {p.quantidade} × {p.nome} — {p.motivo}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </main>

          {/* PAINEL DIREITO RECOLHÍVEL: Raio-X / Configurações e Propriedades do Volume (oculto no modo maximizado para usar 100% da tela) */}
          {painelDirAberto && !maximizado && (
            <aside className={cn("flex w-full flex-col gap-3 border-t border-sim-border bg-sim-panel p-3 lg:w-72 lg:border-l lg:border-t-0", maximizado && "min-h-0 overflow-y-auto")}>
              <div className="grid grid-cols-2 gap-1 rounded-md border border-sim-border bg-sim-bg p-0.5">
                <button
                  type="button"
                  onClick={() => setAbaDireita("visual")}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded py-1.5 text-xs font-medium transition-colors",
                    abaDireita === "visual" ? "bg-primary text-primary-foreground" : "text-sim-muted hover:text-sim-text",
                  )}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Raio-X & 3D
                </button>
                <button
                  type="button"
                  onClick={() => setAbaDireita("volume")}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded py-1.5 text-xs font-medium transition-colors",
                    abaDireita === "volume" ? "bg-primary text-primary-foreground" : "text-sim-muted hover:text-sim-text",
                  )}
                >
                  <Box className="h-3.5 w-3.5" />
                  Propriedades
                </button>
              </div>

              {abaDireita === "visual" ? (
                <div className="space-y-3 overflow-y-auto">
                  {modoVisualizacao === "comparacao" && (
                    <div className="space-y-2 rounded-lg border border-primary/40 bg-sim-bg/70 p-3">
                      <Label className="text-xs text-sim-text">Segundo veículo compatível (100% da carga)</Label>
                      {progressoSugestoes.calculando ? (
                        <div className="flex items-center gap-2 text-[11px] text-sim-muted">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Analisando veículos ({progressoSugestoes.porcentagem}%)...</span>
                        </div>
                      ) : veiculosCompativeisComparacao.length > 0 ? (
                        <Select
                          value={veiculoCompId || "__heuristica__"}
                          onValueChange={(v) => setVeiculoCompId(v === "__heuristica__" ? "" : v)}
                        >
                          <SelectTrigger className="h-8 border-sim-border bg-sim-panel text-xs text-sim-text" aria-label="Veículo para comparação">
                            <SelectValue placeholder="Escolha o 2º veículo" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__heuristica__">Mesmo veículo (Simples × Avançado)</SelectItem>
                            {veiculosCompativeisComparacao.map((v) => (
                              <SelectItem key={v.id} value={v.id}>
                                {v.placa} · {v.nome} ({v.ocupacaoPct}%){v.recomendado ? " · Ideal" : ""}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <p className="text-[11px] text-sim-muted">
                          Nenhum outro veículo cadastrado comporta 100% desta carga.
                        </p>
                      )}
                      {resultadoComparacao && (
                        <>
                          <p className="text-[11px] text-sim-muted">
                            2º veículo: {resultadoComparacao.resultado.posicoes.length}/{totalVolumes} alocados · {qtd(resultadoComparacao.resultado.ocupacao)}% ocupação
                          </p>
                          <Button
                            type="button"
                            size="sm"
                            className="w-full gap-1.5"
                            onClick={promoverVeiculoComparacaoParaPrincipal}
                          >
                            <ArrowLeftRight className="h-3.5 w-3.5" />
                            Usar {veiculoComp?.plate || "este veículo"} como principal
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                  <PainelRaioXECamera onAbrirBiblioteca={() => setCatalogoAberto(true)} />
                </div>
              ) : atual ? (
                <div className="space-y-2.5 overflow-y-auto">
                  <div>
                    <Label htmlFor="volume-nome" className="text-[11px] text-sim-muted">Identificação *</Label>
                    <Input id="volume-nome" value={atual.nome} onChange={(e) => alterar(atual.id, { nome: e.target.value })} className="mt-1 h-8 border-sim-border bg-sim-bg text-xs text-sim-text" />
                  </div>
                  <div>
                    <Label className="text-[11px] text-sim-muted">Representação 3D (PBR)</Label>
                    <Select
                      value={atual.embalagem ?? "caixa_papelao"}
                      onValueChange={(v) => {
                        const formato = v === "tambor" || v === "bobina" ? "cilindrico" : "retangular";
                        const diam = Math.max(atual.largura, atual.comprimento);
                        alterar(atual.id, {
                          embalagem: v as TipoMercadoria3D,
                          formato,
                          ...(formato === "cilindrico" ? { largura: diam, comprimento: diam } : {}),
                          ...(formato === "cilindrico" && atual.sentidoObrigatorio === "transversal" ? { sentidoObrigatorio: "longitudinal" } : {}),
                        });
                      }}
                    >
                      <SelectTrigger className="mt-1 h-8 border-sim-border bg-sim-bg text-xs text-sim-text" aria-label="Tipo visual 3D do volume">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TIPOS_MERCADORIA_3D.map((t) => (
                          <SelectItem key={t.valor} value={t.valor}>
                            {t.rotulo}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-[11px] text-sim-muted">Separação</Label>
                    <Select value={atual.tipo} onValueChange={(tipo) => alterar(atual.id, { tipo: tipo as VolumeCarga["tipo"] })}>
                      <SelectTrigger className="mt-1 h-8 border-sim-border bg-sim-bg text-xs text-sim-text"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="individual">Individual</SelectItem>
                        <SelectItem value="caixa">Caixa</SelectItem>
                        <SelectItem value="palete">Palete</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(["comprimento", "largura", "altura", "peso"] as const).map((c) => (
                      <div key={c}>
                        <Label htmlFor={`volume-${c}`} className="text-[11px] text-sim-muted">
                          {c === "peso" ? "Peso (kg)" : `${c[0]!.toUpperCase()}${c.slice(1)} (cm)`} *
                        </Label>
                        <Input
                          id={`volume-${c}`}
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={atual[c] || ""}
                          onChange={(e) => alterar(atual.id, { [c]: Number(e.target.value) })}
                          className="mt-1 h-8 border-sim-border bg-sim-bg text-xs text-sim-text"
                        />
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label htmlFor="volume-destino" className="text-[11px] text-sim-muted">Destino / rota</Label>
                      <Input id="volume-destino" value={atual.destino} onChange={(e) => alterar(atual.id, { destino: e.target.value })} className="mt-1 h-8 border-sim-border bg-sim-bg text-xs text-sim-text" />
                    </div>
                    <div>
                      <Label htmlFor="volume-cliente" className="text-[11px] text-sim-muted">Cliente</Label>
                      <Input id="volume-cliente" value={atual.cliente ?? ""} onChange={(e) => alterar(atual.id, { cliente: e.target.value })} className="mt-1 h-8 border-sim-border bg-sim-bg text-xs text-sim-text" />
                    </div>
                  </div>
                  <div className="flex items-center justify-between rounded-md border border-sim-border bg-sim-bg/60 px-2.5 py-2">
                    <Label htmlFor="volume-fragil" className="text-xs text-sim-text">Mercadoria frágil</Label>
                    <Switch id="volume-fragil" checked={Boolean(atual.fragil)} onCheckedChange={(fragil) => alterar(atual.id, { fragil })} />
                  </div>
                  <div className="flex items-center justify-between rounded-md border border-sim-border bg-sim-bg/60 px-2.5 py-2">
                    <Label htmlFor="volume-manter-agrupado" className="text-xs text-sim-text">Manter agrupado</Label>
                    <Switch id="volume-manter-agrupado" checked={Boolean(atual.manterAgrupado)} onCheckedChange={(manterAgrupado) => alterar(atual.id, { manterAgrupado })} />
                  </div>
                  <div className="space-y-2 rounded-md border border-sim-border bg-sim-bg/60 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="volume-empilhar" className="text-xs text-sim-text">Permite empilhar em cima</Label>
                      <Switch
                        id="volume-empilhar"
                        checked={Boolean(atual.permiteEmpilharEmCima)}
                        onCheckedChange={(checked) => alterar(atual.id, {
                          permiteEmpilharEmCima: checked,
                          pesoMaximoEmCimaKg: checked ? (atual.pesoMaximoEmCimaKg ?? null) : null,
                        })}
                      />
                    </div>
                    {atual.permiteEmpilharEmCima && (
                      <div className="space-y-2 border-t border-sim-border/60 pt-2">
                        <div className="grid grid-cols-2 gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant={atual.pesoMaximoEmCimaKg == null ? "default" : "outline"}
                            className="h-7 text-[11px]"
                            onClick={() => alterar(atual.id, { pesoMaximoEmCimaKg: null })}
                          >
                            Sem limite
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant={atual.pesoMaximoEmCimaKg != null ? "default" : "outline"}
                            className="h-7 text-[11px]"
                            onClick={() => alterar(atual.id, { pesoMaximoEmCimaKg: atual.pesoMaximoEmCimaKg ?? 50 })}
                          >
                            Limite (kg)
                          </Button>
                        </div>
                        {atual.pesoMaximoEmCimaKg != null && (
                          <div>
                            <Label htmlFor="volume-peso-empilhamento" className="text-[11px] text-sim-muted">Peso máx. suportado em cima (kg) *</Label>
                            <Input
                              id="volume-peso-empilhamento"
                              type="number"
                              min="0.01"
                              step="0.01"
                              value={atual.pesoMaximoEmCimaKg || ""}
                              onChange={(e) => alterar(atual.id, { pesoMaximoEmCimaKg: Number(e.target.value) })}
                              className="mt-1 h-8 border-sim-border bg-sim-bg text-xs text-sim-text"
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <p className="py-6 text-center text-xs text-sim-muted">Clique em um volume na lista ou na cena 3D para editar suas propriedades.</p>
              )}
            </aside>
          )}
        </div>

          {/* BARRA INFERIOR: exibida em telas menores onde o HUD flutuante sobre o 3D é ocultado (oculta no modo maximizado) */}
          {!maximizado && (
          <div className="lg:hidden">
            <BarraAnimacaoCarga
              posicoes={resultado?.posicoes ?? []}
              alocados={resultado?.posicoes.length ?? 0}
              totalVolumes={totalVolumes}
              pesoKg={resultado?.peso ?? null}
              capacidadeKg={veiculo ? capacidadeEfetivaPesoKg(veiculo) : null}
              volumeCompartimentoM3={veiculo ? volumeVeiculoM3(veiculo) : null}
              ocupacao={resultado?.ocupacao ?? null}
              pendentes={pendentes}
              simulado={Boolean(resultado)}
              nomeCompartimento={nomeCompartimento}
              equilibrio={resultado ? (resultado.equilibrio ?? calcularEquilibrioCarga(resultado.veiculo, resultado.posicoes)) : null}
                  pesoEixos={pesoEixos}
            />
          </div>
          )}
        </div>
          );
          return maximizado && typeof document !== "undefined"
            ? createPortal(conteudoSimulacao, document.body)
            : conteudoSimulacao;
        })()
      )}

      {/* RODAPÉ DE NAVEGAÇÃO DO WIZARD */}
      {!carregando && (
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-sim-border bg-sim-panel px-3 py-3 sm:px-5">
          <div>
            {etapa !== "volumes" && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="border-sim-border bg-sim-bg text-sim-text hover:bg-sim-border"
                onClick={() => setEtapa(etapa === "simulacao" ? "veiculo" : etapa === "veiculo" ? "origem" : "volumes")}
              >
                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                {etapa === "simulacao" ? "Voltar para veículo" : etapa === "veiculo" ? "Voltar para frota ou terceiros" : "Voltar para volumes"}
              </Button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:justify-end">
            {etapa === "volumes" && (
              <Button type="button" size="sm" onClick={() => irParaEtapa("origem")}>
                Próxima etapa: Frota ou terceiros
                <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Button>
            )}
            {etapa === "origem" && (
              <Button type="button" size="sm" disabled={!origemVeiculo} onClick={() => irParaEtapa("veiculo")}>
                <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                {usaTerceiro ? "Próxima etapa: Dados do caminhão" : "Próxima etapa: Escolher ou sugerir veículo"}
                <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Button>
            )}
            {etapa === "veiculo" && usaTerceiro && falhaTerceiro && (
              <p className="min-w-0 text-xs text-warning max-sm:w-full max-sm:text-right" data-testid="motivo-simular-bloqueado">
                {falhaTerceiro.mensagem}
              </p>
            )}
            {etapa === "veiculo" && (
              // Sem veículo o botão continua clicável: avisa o que falta e, no caminhão de terceiros, leva ao campo
              <Button
                type="button"
                size="sm"
                aria-disabled={veiculo ? undefined : true}
                className={veiculo ? undefined : "opacity-50"}
                onClick={() => {
                  irParaEtapa("simulacao");
                  if (usaTerceiro && falhaTerceiro) document.getElementById(`terceiro-${falhaTerceiro.campo}`)?.focus();
                }}
              >
                Simular em 3D
                <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Button>
            )}
            {etapa === "simulacao" && (
              <div className="hidden lg:flex lg:flex-wrap lg:items-center lg:gap-2">
                <Button type="button" size="sm" variant="outline" disabled={!resultado} className="border-sim-border bg-sim-bg text-sim-text" onClick={exportar}>
                  <Download className="mr-1.5 h-3.5 w-3.5" />
                  Exportar CSV
                </Button>
                <Button type="button" size="sm" disabled={salvando || simulando || !linhas.length} onClick={salvar}>
                  {salvando ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}
                  Salvar planejamento
                </Button>
              </div>
            )}
          </div>
        </footer>
      )}

      <DeleteConfirmDialog
        open={!!excluir}
        onOpenChange={(v) => {
          if (!v) setExcluir(null);
        }}
        onConfirm={() => {
          if (!excluir) return;
          invalidar();
          setLinhas((ls) => ls.filter((l) => l.id !== excluir.id));
          setSelecoes((s) => s.filter((id) => id !== excluir.id));
          setExcluir(null);
        }}
        title="Remover volume da carga?"
        description={`O volume ${excluir?.nome ?? ""} será removido deste planejamento. O cadastro e o estoque não serão alterados.`}
      />
    </div>
    </div>
  );
}
