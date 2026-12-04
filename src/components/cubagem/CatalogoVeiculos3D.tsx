import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { ACESFilmicToneMapping, SRGBColorSpace } from "three";
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Layers,
  Loader2,
  Plus,
  Trash2,
  Truck,
  Upload,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { GalpaoIndustrial3D } from "./GalpaoIndustrial3D";
import { Veiculo3D, alturaPisoVeiculo } from "./Veiculo3D";
import {
  BIBLIOTECA_VEICULOS_3D,
  CAVALOS_MECANICOS,
  obterModeloBiblioteca,
  type CodigoCavalo3D,
  type CodigoModeloVeiculo3D,
  type ConfigVeiculo3D,
  type ModeloVeiculoBiblioteca3D,
  type TipoCarroceria3D,
  type TipoPiso3D,
} from "@/lib/cubagem/bibliotecaVeiculos3D";
import { useContextoInterno } from "@/lib/estoque/contexto";
import { cn } from "@/lib/utils";

interface ModeloCustomRow {
  id: string;
  nome: string;
  categoria: string;
  tipo_carroceria: string;
  eixos: number;
  tipo_piso: string;
  comprimento_cm: number;
  largura_cm: number;
  altura_cm: number;
  peso_util_kg: number;
  autor: string | null;
  licenca: string | null;
  fonte_url: string | null;
  storage_path: string;
}

interface CatalogoVeiculos3DProps {
  configAtual?: ConfigVeiculo3D | null;
  onAplicarModelo: (config: ConfigVeiculo3D, glbCustomUrl?: string | null, glbCustomNome?: string | null) => void;
  onVoltar: () => void;
}

function PreviaModeloCanvas3D({
  modelo,
  cavaloCodigo,
  tipoPiso,
  glbCustomUrl,
}: {
  modelo: ModeloVeiculoBiblioteca3D;
  cavaloCodigo: CodigoCavalo3D;
  tipoPiso: TipoPiso3D;
  glbCustomUrl?: string | null;
}) {
  const { comprimento, largura, altura } = modelo.dimensoesInternasPadraoCm;
  const maior = Math.max(comprimento, largura, altura);
  const escala = maior > 1500 ? 15 / maior : 0.01;
  const w = largura * escala;
  const h = altura * escala;
  const d = comprimento * escala;
  const pisoY = alturaPisoVeiculo(h);
  const dist = Math.max(d * 1.15, 7.2);

  const config: ConfigVeiculo3D = useMemo(
    () => ({
      modeloCodigo: modelo.codigo,
      tipoCarroceria: modelo.tipoCarroceria,
      eixosTraseiros: modelo.eixosTraseiros,
      ehCarreta: modelo.ehCarreta,
      cavaloCodigo,
      tipoPiso,
    }),
    [modelo, cavaloCodigo, tipoPiso],
  );

  return (
    <div className="relative h-[300px] w-full overflow-hidden rounded-lg border border-sim-border bg-sim-canvasDark sm:h-[340px]">
      <Canvas
        shadows="percentage"
        dpr={[1, 1.5]}
        camera={{ position: [-dist * 0.78, pisoY + h * 1.1, -dist * 0.78], fov: 38, near: 0.1, far: 180 }}
        gl={{
          antialias: true,
          alpha: false,
          toneMapping: ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
          outputColorSpace: SRGBColorSpace,
          localClippingEnabled: true,
        }}
      >
        <GalpaoIndustrial3D qualidade="medio" estudioEscuro />
        <Suspense fallback={null}>
          <Veiculo3D
            largura={w}
            altura={h}
            comprimento={d}
            modoRaioX={modelo.tipoCarroceria === "aberta" ? "fechado" : "semitransparente"}
            transparencia={modelo.tipoCarroceria === "aberta" ? 0 : 42}
            portasAbertas={false}
            configVeiculo={config}
            modeloGlbUrl={glbCustomUrl ?? null}
          />
        </Suspense>
        <OrbitControls target={[0, pisoY + h * 0.35, -d * 0.08]} enablePan={false} maxPolarAngle={Math.PI * 0.48} />
      </Canvas>
      <div className="pointer-events-none absolute bottom-2 left-2 rounded border border-sim-border bg-sim-panel/90 px-2 py-1 text-[11px] text-sim-muted">
        Arraste para girar o veículo 3D em 360° · {comprimento} × {largura} × {altura} cm
      </div>
    </div>
  );
}

export function CatalogoVeiculos3D({ configAtual, onAplicarModelo, onVoltar }: CatalogoVeiculos3DProps) {
  const { usuarioId } = useContextoInterno();
  const [aba, setAba] = useState<"catalogo" | "admin" | "creditos">("catalogo");
  const [codigoSel, setCodigoSel] = useState<CodigoModeloVeiculo3D>(configAtual?.modeloCodigo ?? "toco_bau_4x2");
  const [cavaloSel, setCavaloSel] = useState<CodigoCavalo3D>(configAtual?.cavaloCodigo ?? "sleeper_4x2");
  const [pisoSel, setPisoSel] = useState<TipoPiso3D>(configAtual?.tipoPiso ?? "madeira");
  const [customs, setCustoms] = useState<ModeloCustomRow[]>([]);
  const [carregandoCustoms, setCarregandoCustoms] = useState(false);
  const [previewCustomUrl, setPreviewCustomUrl] = useState<string | null>(null);
  const [excluirAlvo, setExcluirAlvo] = useState<ModeloCustomRow | null>(null);

  // Estado do formulário administrativo de importação GLB
  const [arquivoGlb, setArquivoGlb] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [form, setForm] = useState({
    nome: "",
    categoria: "toco_bau_4x2" as CodigoModeloVeiculo3D,
    tipo_carroceria: "bau" as TipoCarroceria3D,
    eixos: 2,
    tipo_piso: "madeira" as TipoPiso3D,
    comprimento_cm: 600,
    largura_cm: 225,
    altura_cm: 235,
    peso_util_kg: 6000,
    autor: "",
    licenca: "CC0 / Uso comercial",
    fonte_url: "",
  });
  const fileRef = useRef<HTMLInputElement>(null);

  const modeloAtivo = useMemo(() => obterModeloBiblioteca(codigoSel), [codigoSel]);

  const carregarCustoms = async () => {
    setCarregandoCustoms(true);
    try {
      const { data, error } = await supabase
        .from("veiculos_modelos_3d")
        .select("id,nome,categoria,tipo_carroceria,eixos,tipo_piso,comprimento_cm,largura_cm,altura_cm,peso_util_kg,autor,licenca,fonte_url,storage_path")
        .eq("ativo", true)
        .order("created_at", { ascending: false });
      if (error) throw error;
      setCustoms((data ?? []) as ModeloCustomRow[]);
    } catch {
      toast.error("Não foi possível carregar os modelos GLB importados.");
    } finally {
      setCarregandoCustoms(false);
    }
  };

  useEffect(() => {
    carregarCustoms();
  }, []);

  const selecionarModelo = (m: ModeloVeiculoBiblioteca3D) => {
    setCodigoSel(m.codigo);
    setPisoSel(m.tipoPisoPadrao);
    setPreviewCustomUrl(null);
  };

  const aplicarSelecionado = () => {
    onAplicarModelo(
      {
        modeloCodigo: modeloAtivo.codigo,
        tipoCarroceria: modeloAtivo.tipoCarroceria,
        eixosTraseiros: modeloAtivo.eixosTraseiros,
        ehCarreta: modeloAtivo.ehCarreta,
        cavaloCodigo: cavaloSel,
        tipoPiso: pisoSel,
      },
      null,
      null,
    );
    toast.success(`Modelo "${modeloAtivo.nome}" aplicado à simulação 3D.`);
    onVoltar();
  };

  const usarCustomNaSimulacao = async (row: ModeloCustomRow) => {
    const { data, error } = await supabase.storage.from("modelos-veiculos-3d").createSignedUrl(row.storage_path, 3600);
    if (error || !data?.signedUrl) {
      toast.error("Não foi possível gerar o link do arquivo GLB.");
      return;
    }
    const ref = obterModeloBiblioteca(row.categoria);
    onAplicarModelo(
      {
        modeloCodigo: ref.codigo,
        tipoCarroceria: (row.tipo_carroceria as TipoCarroceria3D) || ref.tipoCarroceria,
        eixosTraseiros: Math.max(1, row.eixos - 1),
        ehCarreta: ref.ehCarreta,
        cavaloCodigo: cavaloSel,
        tipoPiso: (row.tipo_piso as TipoPiso3D) || "madeira",
        modeloCustomId: row.id,
        modeloCustomGlbUrl: data.signedUrl,
        modeloCustomNome: row.nome,
      },
      data.signedUrl,
      row.nome,
    );
    toast.success(`GLB "${row.nome}" aplicado na cena 3D.`);
    onVoltar();
  };

  const importarNovoGlb = async () => {
    if (!arquivoGlb) return toast.error("Selecione um arquivo .glb.");
    if (!form.nome.trim()) return toast.error("Informe o nome do modelo.");
    if (!/\.(glb|gltf)$/i.test(arquivoGlb.name)) return toast.error("Apenas arquivos .glb ou .gltf são aceitos.");
    if (form.comprimento_cm <= 0 || form.largura_cm <= 0 || form.altura_cm <= 0 || form.peso_util_kg <= 0) {
      return toast.error("Informe dimensões internas e peso útil válidos.");
    }
    setEnviando(true);
    try {
      const nomeLimpo = arquivoGlb.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const storagePath = `custom/${Date.now()}_${nomeLimpo}`;
      const { error: upErr } = await supabase.storage
        .from("modelos-veiculos-3d")
        .upload(storagePath, arquivoGlb, { contentType: "model/gltf-binary", upsert: false });
      if (upErr) throw upErr;

      const { error: dbErr } = await supabase.from("veiculos_modelos_3d").insert({
        nome: form.nome.trim(),
        categoria: form.categoria,
        tipo_carroceria: form.tipo_carroceria,
        eixos: form.eixos,
        tipo_piso: form.tipo_piso,
        comprimento_cm: form.comprimento_cm,
        largura_cm: form.largura_cm,
        altura_cm: form.altura_cm,
        peso_util_kg: form.peso_util_kg,
        autor: form.autor.trim() || null,
        licenca: form.licenca.trim() || "Uso próprio",
        fonte_url: form.fonte_url.trim() || null,
        storage_path: storagePath,
        criado_por: usuarioId,
      });
      if (dbErr) throw dbErr;

      toast.success(`Modelo GLB "${form.nome.trim()}" salvo na biblioteca.`);
      setArquivoGlb(null);
      setForm((f) => ({ ...f, nome: "", autor: "", fonte_url: "" }));
      await carregarCustoms();
    } catch {
      toast.error("Não foi possível importar o arquivo GLB.");
    } finally {
      setEnviando(false);
    }
  };

  const confirmarExclusaoCustom = async () => {
    if (!excluirAlvo) return;
    try {
      await supabase.storage.from("modelos-veiculos-3d").remove([excluirAlvo.storage_path]);
      const { error } = await supabase.from("veiculos_modelos_3d").delete().eq("id", excluirAlvo.id);
      if (error) throw error;
      toast.success("Modelo GLB removido da biblioteca.");
      setExcluirAlvo(null);
      await carregarCustoms();
    } catch {
      toast.error("Não foi possível excluir o modelo.");
    }
  };

  return (
    <div className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sim-border pb-3">
        <div className="flex items-center gap-2">
          <Button type="button" size="sm" variant="outline" className="h-8 border-sim-border bg-sim-panel text-xs" onClick={onVoltar}>
            <ArrowLeft className="mr-1 h-3.5 w-3.5" />
            Voltar ao planejamento
          </Button>
          <div>
            <h2 className="text-sm font-semibold text-sim-text sm:text-base">Biblioteca Modular de Veículos 3D (GLB)</h2>
            <p className="text-[11px] text-sim-muted">
              9 veículos padronizados com cabines GLB reais, carrocerias paramétricas e importação administrativa de novos GLBs
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1">
          {(
            [
              { id: "catalogo", label: "Catálogo 3D (9)" },
              { id: "admin", label: `Importar GLB (${customs.length})` },
              { id: "creditos", label: "Licenças e Créditos" },
            ] as const
          ).map((t) => (
            <Button
              key={t.id}
              type="button"
              size="sm"
              variant={aba === t.id ? "default" : "outline"}
              className={cn("h-8 text-xs", aba !== t.id && "border-sim-border bg-sim-panel text-sim-muted")}
              onClick={() => setAba(t.id)}
            >
              {t.label}
            </Button>
          ))}
        </div>
      </div>

      {aba === "catalogo" && (
        <div className="space-y-4">
          {/* Visor 3D interativo do modelo selecionado + controles modulares */}
          <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
            <PreviaModeloCanvas3D
              modelo={modeloAtivo}
              cavaloCodigo={cavaloSel}
              tipoPiso={pisoSel}
              glbCustomUrl={previewCustomUrl}
            />
            <div className="flex flex-col justify-between space-y-3 rounded-lg border border-sim-border bg-sim-panel p-4">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-sim-text">{modeloAtivo.nome}</h3>
                  <Badge variant={modeloAtivo.statusImportacao === "glb_importado" ? "default" : "secondary"} className="text-[11px]">
                    {modeloAtivo.statusImportacao === "glb_importado" ? "GLB Importado" : "Adaptado Modular (Cabine GLB)"}
                  </Badge>
                </div>
                <p className="text-xs text-sim-muted">{modeloAtivo.descricao}</p>
                <p className="rounded border border-sim-border bg-sim-bg/70 p-2 text-[11px] text-sim-muted">
                  {modeloAtivo.notaAdaptacao}
                </p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded border border-sim-border bg-sim-bg/60 p-2">
                    <span className="block text-[10px] text-sim-muted">Eixos</span>
                    <span className="font-semibold text-sim-text">{modeloAtivo.eixosTotais} eixos ({modeloAtivo.categoria})</span>
                  </div>
                  <div className="rounded border border-sim-border bg-sim-bg/60 p-2">
                    <span className="block text-[10px] text-sim-muted">Dimensões internas padrão</span>
                    <span className="font-mono text-[11px] font-semibold text-sim-text">
                      {modeloAtivo.dimensoesInternasPadraoCm.comprimento}×{modeloAtivo.dimensoesInternasPadraoCm.largura}×
                      {modeloAtivo.dimensoesInternasPadraoCm.altura} cm
                    </span>
                  </div>
                </div>

                {/* Configuração independente do Cavalo Mecânico nas Carretas */}
                {modeloAtivo.ehCarreta && (
                  <div className="space-y-1">
                    <Label className="text-xs text-sim-muted">Cavalo mecânico (configurável separadamente)</Label>
                    <Select value={cavaloSel} onValueChange={(v) => setCavaloSel(v as CodigoCavalo3D)}>
                      <SelectTrigger className="h-8 border-sim-border bg-sim-bg text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CAVALOS_MECANICOS.map((c) => (
                          <SelectItem key={c.codigo} value={c.codigo}>
                            {c.nome}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {/* Piso configurável (Madeira ou Metal) */}
                <div className="space-y-1">
                  <Label className="text-xs text-sim-muted">Piso da carroceria</Label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(["madeira", "metal"] as TipoPiso3D[]).map((p) => (
                      <Button
                        key={p}
                        type="button"
                        size="sm"
                        variant={pisoSel === p ? "default" : "outline"}
                        className={cn("h-7 text-xs", pisoSel !== p && "border-sim-border bg-sim-bg text-sim-muted")}
                        onClick={() => setPisoSel(p)}
                      >
                        {p === "madeira" ? "Piso de madeira" : "Piso metálico"}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <Button type="button" className="w-full text-xs" onClick={aplicarSelecionado}>
                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                  Usar este modelo na simulação 3D
                </Button>
                <p className="text-[10px] text-sim-muted">
                  Crédito: {modeloAtivo.credito} · Licença {modeloAtivo.licenca}
                </p>
              </div>
            </div>
          </div>

          {/* Grade visual dos 9 modelos */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {BIBLIOTECA_VEICULOS_3D.map((m) => {
              const ativo = m.codigo === codigoSel;
              return (
                <button
                  key={m.codigo}
                  type="button"
                  onClick={() => selecionarModelo(m)}
                  className={cn(
                    "flex flex-col justify-between rounded-lg border p-3 text-left transition-colors",
                    ativo
                      ? "border-primary bg-primary/10"
                      : "border-sim-border bg-sim-panel hover:border-primary/50",
                  )}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Truck className="h-4 w-4 shrink-0 text-primary" />
                        <span className="text-sm font-semibold text-sim-text">{m.nome}</span>
                      </div>
                      <Badge variant={m.statusImportacao === "glb_importado" ? "default" : "outline"} className="shrink-0 text-[10px]">
                        {m.statusImportacao === "glb_importado" ? "GLB" : "Modular"}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-sim-muted">{m.descricao}</p>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-1 border-t border-sim-border pt-2 text-[10px] text-sim-muted">
                    <span>{m.eixosTotais} eixos · {m.tipoCarroceria === "bau" ? "Baú" : m.tipoCarroceria === "sider" ? "Sider" : "Aberta"}</span>
                    <span className="font-mono">
                      {m.dimensoesInternasPadraoCm.comprimento}×{m.dimensoesInternasPadraoCm.largura}×{m.dimensoesInternasPadraoCm.altura} cm
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {aba === "admin" && (
        <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
          <div className="space-y-3 rounded-lg border border-sim-border bg-sim-panel p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-sim-text">
              <Upload className="h-4 w-4 text-primary" />
              Importar novo veículo GLB (Área Administrativa)
            </div>
            <div className="space-y-2">
              <Label className="text-xs">Nome do veículo *</Label>
              <Input
                value={form.nome}
                onChange={(e) => setForm({ ...form, nome: e.target.value })}
                placeholder="Ex.: Volvo FH 540 + Sider 15m"
                className="h-8 border-sim-border bg-sim-bg text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Categoria base</Label>
                <Select value={form.categoria} onValueChange={(v) => setForm({ ...form, categoria: v as CodigoModeloVeiculo3D })}>
                  <SelectTrigger className="h-8 border-sim-border bg-sim-bg text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BIBLIOTECA_VEICULOS_3D.map((m) => (
                      <SelectItem key={m.codigo} value={m.codigo}>
                        {m.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Carroceria</Label>
                <Select value={form.tipo_carroceria} onValueChange={(v) => setForm({ ...form, tipo_carroceria: v as TipoCarroceria3D })}>
                  <SelectTrigger className="h-8 border-sim-border bg-sim-bg text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="bau">Baú fechado</SelectItem>
                    <SelectItem value="aberta">Carroceria aberta</SelectItem>
                    <SelectItem value="sider">Sider (lonada)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-4 gap-2">
              <div className="space-y-1">
                <Label className="text-[11px]">Comp. (cm)</Label>
                <Input type="number" min={100} value={form.comprimento_cm} onChange={(e) => setForm({ ...form, comprimento_cm: Number(e.target.value) })} className="h-8 border-sim-border bg-sim-bg text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Larg. (cm)</Label>
                <Input type="number" min={100} value={form.largura_cm} onChange={(e) => setForm({ ...form, largura_cm: Number(e.target.value) })} className="h-8 border-sim-border bg-sim-bg text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Alt. (cm)</Label>
                <Input type="number" min={100} value={form.altura_cm} onChange={(e) => setForm({ ...form, altura_cm: Number(e.target.value) })} className="h-8 border-sim-border bg-sim-bg text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Eixos</Label>
                <Input type="number" min={2} max={9} value={form.eixos} onChange={(e) => setForm({ ...form, eixos: Number(e.target.value) })} className="h-8 border-sim-border bg-sim-bg text-xs" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Autor / Fonte</Label>
                <Input value={form.autor} onChange={(e) => setForm({ ...form, autor: e.target.value })} placeholder="Ex.: vinish.dev / mint.gg" className="h-8 border-sim-border bg-sim-bg text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Licença</Label>
                <Input value={form.licenca} onChange={(e) => setForm({ ...form, licenca: e.target.value })} placeholder="Ex.: CC0 / CC BY 4.0" className="h-8 border-sim-border bg-sim-bg text-xs" />
              </div>
            </div>
            <input ref={fileRef} type="file" accept=".glb,.gltf" className="hidden" onChange={(e) => setArquivoGlb(e.target.files?.[0] ?? null)} />
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" className="h-8 border-sim-border bg-sim-bg text-xs" onClick={() => fileRef.current?.click()}>
                <Plus className="mr-1 h-3.5 w-3.5" />
                {arquivoGlb ? arquivoGlb.name : "Selecionar arquivo .GLB"}
              </Button>
              <Button type="button" size="sm" className="h-8 flex-1 text-xs" disabled={enviando} onClick={importarNovoGlb}>
                {enviando ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Upload className="mr-1.5 h-3.5 w-3.5" />}
                Salvar GLB na biblioteca
              </Button>
            </div>
          </div>

          <div className="space-y-2.5 rounded-lg border border-sim-border bg-sim-panel p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-sm font-semibold text-sim-text">
                <Layers className="h-4 w-4 text-primary" />
                Modelos GLB importados pela equipe
              </span>
              {carregandoCustoms && <Loader2 className="h-3.5 w-3.5 animate-spin text-sim-muted" />}
            </div>
            {customs.length === 0 ? (
              <p className="rounded border border-dashed border-sim-border p-4 text-center text-xs text-sim-muted">
                Nenhum arquivo GLB customizado enviado ainda. Os 9 modelos gratuitos da biblioteca já estão prontos para uso.
              </p>
            ) : (
              <div className="space-y-2">
                {customs.map((row) => (
                  <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-sim-border bg-sim-bg/70 p-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-sim-text">{row.nome}</p>
                      <p className="text-[11px] text-sim-muted">
                        {row.eixos} eixos · {row.comprimento_cm}×{row.largura_cm}×{row.altura_cm} cm · {row.licenca || "Uso próprio"}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button type="button" size="sm" variant="outline" className="h-7 border-sim-border text-xs" onClick={() => usarCustomNaSimulacao(row)}>
                        Usar no 3D
                      </Button>
                      <Button type="button" size="icon" variant="outline" className="h-7 w-7 border-sim-border text-destructive" onClick={() => setExcluirAlvo(row)} aria-label="Excluir modelo GLB">
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {aba === "creditos" && (
        <div className="space-y-3 rounded-lg border border-sim-border bg-sim-panel p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-sim-text">
            <Wrench className="h-4 w-4 text-primary" />
            Rastreabilidade de Modelos Importados, Adaptações e Licenças
          </div>
          <p className="text-xs text-sim-muted">
            Todos os modelos base gratuitos são hospedados localmente no CDN do sistema sob licença Creative Commons Attribution 4.0 (CC BY 4.0), com permissão para uso comercial e adaptações modulares.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-sim-border text-[11px] text-sim-muted">
                  <th className="py-2 pr-3">Veículo</th>
                  <th className="py-2 pr-3">Situação</th>
                  <th className="py-2 pr-3">Crédito e Licença</th>
                  <th className="py-2">Adaptação modular</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sim-border/60">
                {BIBLIOTECA_VEICULOS_3D.map((m) => (
                  <tr key={m.codigo}>
                    <td className="py-2 pr-3 font-medium text-sim-text">{m.nome}</td>
                    <td className="py-2 pr-3">
                      <Badge variant={m.statusImportacao === "glb_importado" ? "default" : "secondary"} className="text-[10px]">
                        {m.statusImportacao === "glb_importado" ? "GLB Importado" : "Adaptado Modular"}
                      </Badge>
                    </td>
                    <td className="py-2 pr-3 text-sim-muted">
                      <a href={m.fonteUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                        {m.credito} ({m.licenca})
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </td>
                    <td className="py-2 text-sim-muted">{m.notaAdaptacao}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <DeleteConfirmDialog
        open={Boolean(excluirAlvo)}
        onOpenChange={(open) => !open && setExcluirAlvo(null)}
        onConfirm={confirmarExclusaoCustom}
        title="Excluir modelo GLB"
        description={`Tem certeza que deseja remover o modelo "${excluirAlvo?.nome ?? ""}" da biblioteca 3D?`}
      />
    </div>
  );
}