import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Boxes,
  Box,
  Truck,
  Plus,
  Minus,
  Save,
  Play,
  Loader2,
  Search,
  Trash2,
  Package,
  Download,
  Layers,
  History,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  Lock,
  RotateCw,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { SimuladorCargaCanvas3D } from "@/components/cubagem/SimuladorCargaCanvas3D";
import { PainelRaioXECamera } from "@/components/cubagem/PainelRaioXECamera";
import { BarraAnimacaoCarga } from "@/components/cubagem/BarraAnimacaoCarga";
import { SeletorSentidoVisual, rotuloSentidoObrigatorio } from "@/components/cubagem/SeletorSentidoVisual";
import {
  capacidadeEfetivaPesoKg,
  formatarCubagem,
  volumeVeiculoM3,
  type DadosCubagemProduto,
  type DadosCubagemVeiculo,
} from "@/lib/cubagem/calculosCubagem";
import {
  calcularEquilibrioCarga,
  consolidarVolumes,
  simularCarga,
  validarMontagem,
  volumeDoProduto,
  type VolumeCarga,
  type ResultadoCarga,
} from "@/lib/cubagem/planejamentoCarga";
import {
  MODOS_VISUALIZACAO_3D,
  TIPOS_MERCADORIA_3D,
  useSimulador3DStore,
  type TipoMercadoria3D,
} from "@/lib/cubagem/simuladorStore";
import { useContextoInterno, baixarCsv, qtd } from "@/lib/estoque/contexto";
import { useEtapasPendentes, useConfirmarSaidaEtapas } from "@/contexts/UnsavedChangesContext";
import { cn } from "@/lib/utils";

type Veiculo = DadosCubagemVeiculo & { id: string; name: string; plate: string; unidade_id: string | null };
type Produto = DadosCubagemProduto & { id: string; nome: string; sku: string | null; sku_secundario: string | null };
type Plano = { id: string; nome: string; vehicle_id: string; itens: Json; resultado: Json; updated_at: string };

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

const vazioConsolidacao = {
  nome: "",
  tipo: "caixa" as "caixa" | "palete",
  comprimento: 0,
  largura: 0,
  altura: 0,
  peso: 0,
};

const normalizar = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export default function CVPlanejamentoCargas() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { estabelecimentoId, usuarioId } = useContextoInterno();

  const [veiculos, setVeiculos] = useState<Veiculo[]>([]);
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [planos, setPlanos] = useState<Plano[]>([]);
  const [vehicleId, setVehicleId] = useState(params.get("veiculo") ?? "");
  const [veiculoCompId, setVeiculoCompId] = useState("");
  const [nome, setNome] = useState("");
  const [planId, setPlanId] = useState("");
  const [linhas, setLinhas] = useState<VolumeCarga[]>([]);
  const [resultado, setResultado] = useState<ResultadoCarga | null>(null);
  const [selecionado, setSelecionado] = useState("");
  const [selecoes, setSelecoes] = useState<string[]>([]);
  const [busca, setBusca] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [simulando, setSimulando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [excluir, setExcluir] = useState<VolumeCarga | null>(null);
  const [agrupando, setAgrupando] = useState(false);
  const [grupo, setGrupo] = useState(vazioConsolidacao);
  const [salvo, setSalvo] = useState("");
  const [painelEsqAberto, setPainelEsqAberto] = useState(true);
  const [painelDirAberto, setPainelDirAberto] = useState(false);
  const [abaDireita, setAbaDireita] = useState<"visual" | "volume">("visual");
  const [sentidoAbertoId, setSentidoAbertoId] = useState<string | null>(null);

  const modoVisualizacao = useSimulador3DStore((s) => s.modoVisualizacao);
  const projecao = useSimulador3DStore((s) => s.projecao);
  const setModoVisualizacao = useSimulador3DStore((s) => s.setModoVisualizacao);
  const setProjecao = useSimulador3DStore((s) => s.setProjecao);
  const resetarCamera = useSimulador3DStore((s) => s.resetarCamera);
  const configurarAnimacao = useSimulador3DStore((s) => s.configurarAnimacao);

  const confirmarSaida = useConfirmarSaidaEtapas();
  const serializado = JSON.stringify({ nome, vehicleId, linhas, resultado });
  const pendente = (linhas.length > 0 || nome.trim().length > 0) && serializado !== salvo;
  useEtapasPendentes("planejamento-carga", pendente, "Planejamento de cargas");

  const worker = useRef<Worker | null>(null);
  const veiculo = veiculos.find((v) => v.id === vehicleId);
  const veiculoComp = veiculos.find((v) => v.id === veiculoCompId && v.id !== vehicleId);
  const atual = linhas.find((l) => l.id === selecionado);

  const produtosFiltrados = useMemo(() => {
    const b = normalizar(busca.trim());
    return produtos
      .filter((p) => !b || normalizar(`${p.nome} ${p.sku ?? ""} ${p.sku_secundario ?? ""}`).includes(b))
      .slice(0, 30);
  }, [produtos, busca]);

  const resultadoComparacao = useMemo(() => {
    if (modoVisualizacao !== "comparacao" || !veiculoComp || !linhas.length) return null;
    if (validarMontagem(veiculoComp, linhas) !== null) return null;
    try {
      return simularCarga(veiculoComp, linhas);
    } catch {
      return null;
    }
  }, [modoVisualizacao, veiculoComp, linhas]);

  const carregarPlanos = async () => {
    if (!estabelecimentoId) return;
    const { data, error } = await supabase
      .from("cv_cargo_plans")
      .select("id,nome,vehicle_id,itens,resultado,updated_at")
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
            .select("id,name,plate,unidade_id,comprimento_interno_cm,largura_interna_cm,altura_interna_cm,capacidade_peso_kg,tara_kg,peso_bruto_maximo_kg")
            .eq("estabelecimento_id", estabelecimentoId)
            .eq("active", true)
            .order("name"),
          (async () => {
            const todos: Produto[] = [];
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
        setVeiculos(v.data ?? []);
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

  const invalidar = () => {
    worker.current?.terminate();
    worker.current = null;
    setSimulando(false);
    setResultado(null);
    configurarAnimacao(0, false);
  };

  const alterar = (id: string, d: Partial<VolumeCarga>) => {
    invalidar();
    setLinhas((ls) => ls.map((l) => (l.id === id ? { ...l, ...d } : l)));
  };

  const adicionar = (l: VolumeCarga) => {
    invalidar();
    setLinhas((ls) => [...ls, l]);
    setSelecionado(l.id);
    setAbaDireita("volume");
    setPainelDirAberto(true);
  };

  const simular = () => {
    if (!veiculo) return toast.error("Selecione o veículo.");
    const erro = validarMontagem(veiculo, linhas);
    if (erro) {
      const faltante = linhas.find((l) => ![l.comprimento, l.largura, l.altura, l.peso].every((n) => Number.isFinite(n) && n > 0));
      if (faltante) {
        setSelecionado(faltante.id);
        setAbaDireita("volume");
        setPainelDirAberto(true);
      }
      return toast.error(erro);
    }
    invalidar();
    setSimulando(true);
    const w = new Worker(new URL("../../lib/cubagem/planejamentoCarga.worker.ts", import.meta.url), { type: "module" });
    worker.current = w;
    w.onmessage = (e) => {
      if (worker.current !== w) return;
      setSimulando(false);
      if (e.data.erro) {
        toast.error(e.data.erro);
      } else {
        const res = e.data.resultado as ResultadoCarga;
        setResultado(res);
        configurarAnimacao(res.posicoes.length, true);
      }
      w.terminate();
      worker.current = null;
    };
    w.onerror = () => {
      if (worker.current !== w) return;
      setSimulando(false);
      toast.error("Não foi possível calcular a carga.");
      w.terminate();
      worker.current = null;
    };
    w.postMessage({ veiculo, linhas });
  };

  const salvar = async () => {
    if (!veiculo || !estabelecimentoId || !usuarioId) return toast.error("Selecione o veículo.");
    if (!nome.trim()) {
      document.getElementById("carga-nome")?.focus();
      return;
    }
    if (!linhas.length) return toast.error("Adicione os volumes da carga.");
    setSalvando(true);
    try {
      const base = {
        nome: nome.trim(),
        vehicle_id: veiculo.id,
        unidade_id: veiculo.unidade_id,
        itens: JSON.parse(JSON.stringify(linhas)) as Json,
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
    } catch {
      toast.error("Não foi possível salvar o planejamento.");
    } finally {
      setSalvando(false);
    }
  };

  const abrirPlano = (id: string) => {
    const p = planos.find((item) => item.id === id);
    if (!p) return;
    invalidar();
    setPlanId(p.id);
    setNome(p.nome);
    setVehicleId(p.vehicle_id);
    const itens = p.itens as unknown as VolumeCarga[];
    const res = p.resultado as unknown as ResultadoCarga | null;
    setLinhas(itens);
    setResultado(res);
    configurarAnimacao(res?.posicoes.length ?? 0, false);
    setSelecionado("");
    setSelecoes([]);
    setAgrupando(false);
    setSalvo(JSON.stringify({ nome: p.nome, vehicleId: p.vehicle_id, linhas: p.itens, resultado: p.resultado }));
  };

  const novo = () => {
    invalidar();
    setPlanId("");
    setNome("");
    setLinhas([]);
    setSelecionado("");
    setSelecoes([]);
    setAgrupando(false);
    setSalvo("");
  };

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
      ["Sequência", "Volume", "Veículo", "X (cm)", "Y (cm)", "Z (cm)", "Comprimento (cm)", "Largura (cm)", "Altura (cm)", "Peso (kg)", "Destino", "Cliente", "Situação"],
      ...resultado.posicoes.map((p, idx) => [
        p.sequencia ?? idx + 1,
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
      ...resultado.pendentes.map((p) => ["", `${p.nome} (${p.quantidade})`, veiculo?.plate ?? "", "", "", "", "", "", "", "", "", "", p.motivo]),
    ]);
  };

  const totalVolumes = linhas.reduce((n, l) => n + (Number(l.quantidade) || 0), 0);
  const pendentes = resultado?.pendentes.reduce((n, p) => n + p.quantidade, 0) ?? 0;
  const dadosCena = resultado?.veiculo ?? veiculo;

  return (
    <div className="p-3 sm:p-6">
    <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-sim-border bg-sim-bg text-sim-text shadow-sm">
      {/* BARRA SUPERIOR: Veículo, Planejamento, Modos de visualização e Ações */}
      <header className="space-y-2.5 border-b border-sim-border bg-sim-panel px-3 py-3">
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
                  : "Selecione um veículo para iniciar a simulação"}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button type="button" size="sm" variant="outline" className="h-8 border-sim-border bg-sim-bg text-xs text-sim-text hover:bg-sim-border" onClick={iniciarNovo}>
              <Plus className="mr-1 h-3.5 w-3.5" />
              Novo
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 border-sim-border bg-sim-bg text-xs text-sim-text hover:bg-sim-border"
              onClick={() => navigate(`/controle-veiculos/veiculos${vehicleId ? `?veiculo=${vehicleId}&aba=cubagem` : ""}`)}
            >
              <Truck className="mr-1 h-3.5 w-3.5" />
              Cubagem e peso
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={!resultado} className="h-8 border-sim-border bg-sim-bg text-xs text-sim-text hover:bg-sim-border" onClick={exportar}>
              <Download className="mr-1 h-3.5 w-3.5" />
              Exportar
            </Button>
            <Button type="button" size="sm" disabled={salvando || simulando || !linhas.length} className="h-8 text-xs" onClick={salvar}>
              {salvando ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1 h-3.5 w-3.5" />}
              Salvar
            </Button>
            <Button type="button" size="sm" disabled={simulando || !veiculo || !linhas.length} className="h-8 text-xs" onClick={simular}>
              {simulando ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Play className="mr-1 h-3.5 w-3.5" />}
              Simular carga
            </Button>
          </div>
        </div>

        {/* Linha de seleção de carga, veículo e planos */}
        <div className="grid gap-2 md:grid-cols-3">
          <Input
            id="carga-nome"
            aria-label="Nome do planejamento"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Nome do planejamento *"
            className="h-8 border-sim-border bg-sim-bg text-xs text-sim-text placeholder:text-sim-muted"
          />
          <Select
            value={vehicleId}
            onValueChange={(id) => {
              invalidar();
              setVehicleId(id);
            }}
          >
            <SelectTrigger className="h-8 border-sim-border bg-sim-bg text-xs text-sim-text" aria-label="Veículo da carga">
              <SelectValue placeholder="Selecione o veículo *" />
            </SelectTrigger>
            <SelectContent>
              {veiculos.map((v) => (
                <SelectItem key={v.id} value={v.id}>
                  {v.plate} · {v.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={planId} onValueChange={trocarPlano}>
            <SelectTrigger className="h-8 border-sim-border bg-sim-bg text-xs text-sim-text" aria-label="Planejamentos salvos">
              <History className="mr-1.5 h-3.5 w-3.5 text-sim-muted" />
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
        </div>

        {/* Modos de visualização + Projeção + Alternadores de painéis */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-sim-border/70 pt-2">
          <div className="flex flex-wrap items-center gap-1">
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-7 w-7 border-sim-border bg-sim-bg text-sim-muted hover:text-sim-text"
              title={painelEsqAberto ? "Recolher painel de mercadorias" : "Abrir painel de mercadorias"}
              onClick={() => setPainelEsqAberto((v) => !v)}
            >
              {painelEsqAberto ? <PanelLeftClose className="h-3.5 w-3.5" /> : <PanelLeftOpen className="h-3.5 w-3.5" />}
            </Button>
            {MODOS_VISUALIZACAO_3D.map((m) => (
              <button
                key={m.valor}
                type="button"
                onClick={() => setModoVisualizacao(m.valor)}
                className={cn(
                  "rounded-md px-2 py-1 text-[11px] font-medium transition-colors",
                  modoVisualizacao === m.valor
                    ? "bg-primary text-primary-foreground"
                    : "border border-sim-border bg-sim-bg text-sim-muted hover:bg-sim-border hover:text-sim-text",
                )}
              >
                {m.rotulo}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 border-sim-border bg-sim-bg px-2 text-[11px] text-sim-muted hover:text-sim-text"
              onClick={() => setProjecao(projecao === "perspectiva" ? "ortografica" : "perspectiva")}
            >
              {projecao === "perspectiva" ? "Perspectiva" : "Ortográfica"}
            </Button>
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-7 w-7 border-sim-border bg-sim-bg text-sim-muted hover:text-sim-text"
              title="Restaurar câmera"
              onClick={resetarCamera}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-7 w-7 border-sim-border bg-sim-bg text-sim-muted hover:text-sim-text"
              title={painelDirAberto ? "Recolher propriedades e raio-X" : "Abrir propriedades e raio-X"}
              onClick={() => setPainelDirAberto((v) => !v)}
            >
              {painelDirAberto ? <PanelRightClose className="h-3.5 w-3.5" /> : <PanelRightOpen className="h-3.5 w-3.5" />}
            </Button>
          </div>
        </div>
      </header>

      {carregando ? (
        <div className="flex items-center justify-center gap-2 py-20 text-sm text-sim-muted">
          <Loader2 className="h-4 w-4 animate-spin" />
          Carregando produtos, veículos e planejamentos…
        </div>
      ) : (
        <div className="grid min-w-0 grid-cols-1 lg:grid-cols-[auto_minmax(0,1fr)_auto]">
          {/* PAINEL ESQUERDO RECOLHÍVEL: Mercadorias e volumes */}
          {painelEsqAberto && (
            <aside className="flex w-full flex-col gap-3 border-b border-sim-border bg-sim-panel p-3 lg:w-80 lg:border-b-0 lg:border-r">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-sim-text">
                  <Package className="h-3.5 w-3.5 text-primary" />
                  Mercadorias
                </h2>
                <Badge variant="secondary" className="border-sim-border bg-sim-bg text-[11px] text-sim-text">
                  {totalVolumes} vol.
                </Badge>
              </div>
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-sim-muted" />
                <Input
                  aria-label="Buscar produtos para carga"
                  placeholder="Buscar nome ou SKU"
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  className="h-8 border-sim-border bg-sim-bg pl-8 text-xs text-sim-text placeholder:text-sim-muted"
                />
              </div>
              <div className="max-h-40 divide-y divide-sim-border/60 overflow-y-auto rounded-md border border-sim-border bg-sim-bg/70">
                {produtosFiltrados.map((p) => (
                  <div key={p.id} className="flex min-w-0 items-center gap-2 p-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-sim-text" title={p.nome}>
                        {p.nome}
                      </p>
                      <p className="truncate text-[10px] text-sim-muted">{p.sku || p.sku_secundario || "Sem SKU"}</p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 shrink-0 text-sim-text hover:bg-sim-border"
                      title={`Adicionar ${p.nome}`}
                      onClick={() => adicionar(volumeDoProduto(p))}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
                {!produtosFiltrados.length && <p className="p-3 text-xs text-sim-muted">Nenhum produto encontrado.</p>}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 w-full border-sim-border bg-sim-bg text-xs text-sim-text hover:bg-sim-border"
                onClick={() => adicionar(novoVolume())}
              >
                <Plus className="mr-1 h-3.5 w-3.5" />
                Volume avulso / embalagem
              </Button>

              <div className="flex items-center justify-between gap-2 border-t border-sim-border pt-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-sim-text">Volumes na carga</h3>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!selecoes.length}
                  className="h-7 border-sim-border bg-sim-bg px-2 text-[11px] text-sim-text hover:bg-sim-border"
                  onClick={() => {
                    setGrupo({
                      ...vazioConsolidacao,
                      peso: linhas.filter((l) => selecoes.includes(l.id)).reduce((n, l) => n + l.peso * l.quantidade, 0),
                    });
                    setAgrupando(true);
                    setAbaDireita("volume");
                    setPainelDirAberto(true);
                  }}
                >
                  <Layers className="mr-1 h-3 w-3" />
                  Consolidar
                </Button>
              </div>

              <div className="space-y-2">
                {linhas.map((l) => {
                  const sentidoTravado = Boolean(l.sentidoObrigatorio && l.sentidoObrigatorio !== "livre");
                  const sentidoExpandido = sentidoAbertoId === l.id;
                  return (
                    <div
                      key={l.id}
                      className={cn(
                        "space-y-2.5 rounded-lg border p-2.5 transition-colors",
                        l.id === selecionado
                          ? "border-primary/60 bg-primary/5"
                          : "border-sim-border bg-sim-bg/70",
                      )}
                    >
                      <div className="flex min-w-0 items-start gap-2">
                        <Checkbox
                          aria-label={`Selecionar ${l.nome}`}
                          checked={selecoes.includes(l.id)}
                          onCheckedChange={(v) => setSelecoes((s) => (v ? [...s, l.id] : s.filter((id) => id !== l.id)))}
                          className="mt-0.5"
                        />
                        <button
                          type="button"
                          className="min-w-0 flex-1 text-left"
                          onClick={() => {
                            setSelecionado(l.id);
                            setAgrupando(false);
                            setAbaDireita("volume");
                            setPainelDirAberto(true);
                          }}
                        >
                          <span className="block break-words text-xs font-semibold leading-snug text-sim-text">{l.nome}</span>
                          <span className="mt-0.5 block text-[11px] text-sim-muted">
                            {qtd(l.comprimento)}×{qtd(l.largura)}×{qtd(l.altura)} cm · {qtd(l.peso * l.quantidade)} kg
                            {l.destino ? ` · ${l.destino}` : ""}
                          </span>
                        </button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 shrink-0 text-destructive hover:bg-sim-border"
                          title={`Remover ${l.nome}`}
                          onClick={() => setExcluir(l)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>

                      {/* Quantidade diretamente no produto */}
                      <div className="flex items-center justify-between gap-2 rounded-md border border-sim-border/70 bg-sim-panel/70 px-2 py-1.5">
                        <Label htmlFor={`qtd-prod-${l.id}`} className="text-[11px] font-medium text-sim-muted">
                          Quantidade ({l.tipo === "individual" ? "un" : l.tipo})
                        </Label>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            aria-label={`Diminuir quantidade de ${l.nome}`}
                            className="h-7 w-7 border-sim-border bg-sim-bg"
                            disabled={l.quantidade <= 1}
                            onClick={() => alterar(l.id, { quantidade: Math.max(1, l.quantidade - 1) })}
                          >
                            <Minus className="h-3 w-3" />
                          </Button>
                          <Input
                            id={`qtd-prod-${l.id}`}
                            aria-label={`Quantidade de ${l.nome}`}
                            type="number"
                            min="1"
                            step="1"
                            value={l.quantidade}
                            onChange={(e) => alterar(l.id, { quantidade: Number(e.target.value) })}
                            className="h-7 w-14 border-sim-border bg-sim-bg px-1.5 text-center text-xs font-medium text-sim-text"
                          />
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            aria-label={`Aumentar quantidade de ${l.nome}`}
                            className="h-7 w-7 border-sim-border bg-sim-bg"
                            onClick={() => alterar(l.id, { quantidade: l.quantidade + 1 })}
                          >
                            <Plus className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>

                      {/* Ordem de entrega / pedido diretamente no produto */}
                      <div className="flex items-center justify-between gap-2 rounded-md border border-sim-border/70 bg-sim-panel/70 px-2 py-1.5">
                        <div className="min-w-0">
                          <Label htmlFor={`entrega-prod-${l.id}`} className="block text-[11px] font-medium text-sim-muted">
                            Ordem de entrega
                          </Label>
                          <span className="block text-[10px] text-sim-muted">
                            {(l.ordemEntrega ?? 1) === 1 ? "1ª a sair (porta)" : `${l.ordemEntrega}ª parada na rota`}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            aria-label={`Diminuir ordem de entrega de ${l.nome}`}
                            className="h-7 w-7 border-sim-border bg-sim-bg"
                            disabled={(l.ordemEntrega ?? 1) <= 1}
                            onClick={() => alterar(l.id, { ordemEntrega: Math.max(1, (l.ordemEntrega ?? 1) - 1) })}
                          >
                            <Minus className="h-3 w-3" />
                          </Button>
                          <Input
                            id={`entrega-prod-${l.id}`}
                            aria-label={`Ordem de entrega de ${l.nome}`}
                            type="number"
                            min="1"
                            step="1"
                            value={l.ordemEntrega ?? 1}
                            onChange={(e) => alterar(l.id, { ordemEntrega: Math.max(1, Math.round(Number(e.target.value) || 1)) })}
                            className="h-7 w-14 border-sim-border bg-sim-bg px-1.5 text-center text-xs font-medium text-sim-text"
                          />
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            aria-label={`Aumentar ordem de entrega de ${l.nome}`}
                            className="h-7 w-7 border-sim-border bg-sim-bg"
                            onClick={() => alterar(l.id, { ordemEntrega: (l.ordemEntrega ?? 1) + 1 })}
                          >
                            <Plus className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>

                      {/* Opção de manter o produto agrupado ou livre na distribuição */}
                      <div className="flex items-center justify-between gap-2 rounded-md border border-sim-border/70 bg-sim-panel/70 px-2 py-1.5">
                        <div className="min-w-0">
                          <Label htmlFor={`agrupar-prod-${l.id}`} className="block text-[11px] font-medium text-sim-muted">
                            Manter agrupado
                          </Label>
                          <span className="block text-[10px] text-sim-muted">
                            {l.manterAgrupado ? "Unidades juntas no baú" : "Pode intercalar na carga"}
                          </span>
                        </div>
                        <Switch
                          id={`agrupar-prod-${l.id}`}
                          aria-label={`Manter ${l.nome} agrupado`}
                          checked={Boolean(l.manterAgrupado)}
                          onCheckedChange={(manterAgrupado) => alterar(l.id, { manterAgrupado })}
                        />
                      </div>

                      {/* Orientação diretamente no produto */}
                      <div className="space-y-1.5">
                        <div className="grid grid-cols-2 gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant={!l.permiteQualquerAngulo ? "default" : "outline"}
                            className="h-8 px-2 text-xs"
                            onClick={() =>
                              alterar(l.id, {
                                permiteQualquerAngulo: false,
                                ...(l.sentidoObrigatorio === "deitado_longitudinal" || l.sentidoObrigatorio === "deitado_transversal"
                                  ? { sentidoObrigatorio: "livre" }
                                  : {}),
                              })
                            }
                          >
                            Lado para cima
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant={l.permiteQualquerAngulo ? "default" : "outline"}
                            className="h-8 px-2 text-xs"
                            onClick={() => alterar(l.id, { permiteQualquerAngulo: true })}
                          >
                            Qualquer ângulo
                          </Button>
                        </div>

                        <button
                          type="button"
                          aria-expanded={sentidoExpandido}
                          onClick={() => setSentidoAbertoId((curr) => (curr === l.id ? null : l.id))}
                          className={cn(
                            "flex w-full items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs transition-colors",
                            sentidoTravado
                              ? "border-primary/50 bg-primary/15 text-primary"
                              : "border-sim-border bg-sim-panel/70 text-sim-muted hover:text-sim-text",
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-1.5 font-medium">
                            {sentidoTravado ? <Lock className="h-3.5 w-3.5 shrink-0" /> : <RotateCw className="h-3.5 w-3.5 shrink-0" />}
                            <span>Sentido: {rotuloSentidoObrigatorio(l.sentidoObrigatorio, l.formato)}</span>
                          </span>
                          {sentidoExpandido ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
                        </button>
                      </div>

                      {sentidoExpandido && (
                        <SeletorSentidoVisual
                          volume={l}
                          onChange={(sentidoObrigatorio) => alterar(l.id, { sentidoObrigatorio })}
                        />
                      )}
                    </div>
                  );
                })}
                {!linhas.length && (
                  <div className="rounded-lg border border-dashed border-sim-border bg-sim-bg/50 py-8 text-center text-sim-muted">
                    <Box className="mx-auto mb-1.5 h-6 w-6 opacity-60" />
                    <p className="text-xs">Nenhum volume adicionado.</p>
                  </div>
                )}
              </div>
            </aside>
          )}

          {/* ÁREA CENTRAL AMPLA: Visualização 3D Industrial */}
          <main className="relative min-w-0 flex-1">
            <SimuladorCargaCanvas3D
              veiculo={dadosCena}
              veiculoComparacao={veiculoComp}
              linhas={linhas}
              posicoes={resultado?.posicoes ?? []}
              posicoesComparacao={resultadoComparacao?.posicoes ?? []}
              selecionado={selecionado}
              onSelecionar={(id) => {
                setSelecionado(id);
                setAgrupando(false);
                setAbaDireita("volume");
                setPainelDirAberto(true);
              }}
              className="h-[460px] lg:h-[580px]"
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

          {/* PAINEL DIREITO RECOLHÍVEL: Raio-X / Configurações e Propriedades do Volume */}
          {painelDirAberto && (
            <aside className="flex w-full flex-col gap-3 border-t border-sim-border bg-sim-panel p-3 lg:w-72 lg:border-l lg:border-t-0">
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
                    <div className="space-y-1.5 rounded-lg border border-primary/40 bg-sim-bg/70 p-3">
                      <Label className="text-xs text-sim-text">Segundo veículo (Comparação lado a lado)</Label>
                      <Select value={veiculoCompId} onValueChange={setVeiculoCompId}>
                        <SelectTrigger className="h-8 border-sim-border bg-sim-panel text-xs text-sim-text" aria-label="Veículo para comparação">
                          <SelectValue placeholder="Escolha o 2º veículo" />
                        </SelectTrigger>
                        <SelectContent>
                          {veiculos
                            .filter((v) => v.id !== vehicleId)
                            .map((v) => (
                              <SelectItem key={v.id} value={v.id}>
                                {v.plate} · {v.name}
                              </SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                      {resultadoComparacao && (
                        <p className="text-[11px] text-sim-muted">
                          2º veículo: {resultadoComparacao.posicoes.length}/{totalVolumes} alocados · {qtd(resultadoComparacao.ocupacao)}% ocupação
                        </p>
                      )}
                    </div>
                  )}
                  <PainelRaioXECamera />
                </div>
              ) : agrupando ? (
                <div className="space-y-2.5 overflow-y-auto">
                  <h3 className="text-xs font-semibold text-sim-text">Consolidar {selecoes.length} item(ns)</h3>
                  <div>
                    <Label htmlFor="grupo-nome" className="text-[11px] text-sim-muted">Identificação *</Label>
                    <Input id="grupo-nome" value={grupo.nome} onChange={(e) => setGrupo((g) => ({ ...g, nome: e.target.value }))} className="mt-1 h-8 border-sim-border bg-sim-bg text-xs text-sim-text" />
                  </div>
                  <div>
                    <Label className="text-[11px] text-sim-muted">Tipo</Label>
                    <Select value={grupo.tipo} onValueChange={(tipo) => setGrupo((g) => ({ ...g, tipo: tipo as "caixa" | "palete" }))}>
                      <SelectTrigger className="mt-1 h-8 border-sim-border bg-sim-bg text-xs text-sim-text"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="caixa">Caixa</SelectItem>
                        <SelectItem value="palete">Palete</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(["comprimento", "largura", "altura", "peso"] as const).map((c) => (
                      <div key={c}>
                        <Label htmlFor={`grupo-${c}`} className="text-[11px] text-sim-muted">
                          {c === "peso" ? "Peso bruto (kg)" : `${c[0]!.toUpperCase()}${c.slice(1)} (cm)`} *
                        </Label>
                        <Input
                          id={`grupo-${c}`}
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={grupo[c] || ""}
                          onChange={(e) => setGrupo((g) => ({ ...g, [c]: Number(e.target.value) }))}
                          className="mt-1 h-8 border-sim-border bg-sim-bg text-xs text-sim-text"
                        />
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2 pt-1">
                    <Button type="button" size="sm" className="flex-1 text-xs" onClick={consolidar}>Confirmar</Button>
                    <Button type="button" size="sm" variant="outline" className="border-sim-border bg-sim-bg text-xs text-sim-text" onClick={() => setAgrupando(false)}>Cancelar</Button>
                  </div>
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
      )}

      {/* BARRA INFERIOR: Indicadores e controles de animação */}
      <BarraAnimacaoCarga
        alocados={resultado?.posicoes.length ?? 0}
        totalVolumes={totalVolumes}
        pesoKg={resultado?.peso ?? null}
        capacidadeKg={veiculo ? capacidadeEfetivaPesoKg(veiculo) : null}
        ocupacao={resultado?.ocupacao ?? null}
        pendentes={pendentes}
        simulado={Boolean(resultado)}
        equilibrio={resultado ? (resultado.equilibrio ?? calcularEquilibrioCarga(resultado.veiculo, resultado.posicoes)) : null}
      />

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
