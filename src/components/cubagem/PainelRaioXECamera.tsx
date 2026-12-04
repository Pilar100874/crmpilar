import { useRef } from "react";
import { Eye, Layers, Scissors, Sliders, Truck, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  MODOS_RAIOX_3D,
  useSimulador3DStore,
  type ModoRaioX3D,
  type QualidadeGrafica3D,
} from "@/lib/cubagem/simuladorStore";
import {
  BIBLIOTECA_VEICULOS_3D,
  CAVALOS_MECANICOS,
  obterModeloBiblioteca,
  type CodigoCavalo3D,
  type CodigoModeloVeiculo3D,
  type TipoPiso3D,
} from "@/lib/cubagem/bibliotecaVeiculos3D";
import { toast } from "sonner";

export function PainelRaioXECamera({ onAbrirBiblioteca }: { onAbrirBiblioteca?: () => void }) {
  const modoRaioX = useSimulador3DStore((s) => s.modoRaioX);
  const transparencia = useSimulador3DStore((s) => s.transparencia);
  const planoCorteAtivo = useSimulador3DStore((s) => s.planoCorteAtivo);
  const planoCorte = useSimulador3DStore((s) => s.planoCorte);
  const qualidade = useSimulador3DStore((s) => s.qualidade);
  const modeloGlbUrl = useSimulador3DStore((s) => s.modeloGlbUrl);
  const modeloGlbNome = useSimulador3DStore((s) => s.modeloGlbNome);
  const configVeiculo = useSimulador3DStore((s) => s.configVeiculo);
  const setConfigVeiculo = useSimulador3DStore((s) => s.setConfigVeiculo);

  const setModoRaioX = useSimulador3DStore((s) => s.setModoRaioX);
  const setTransparencia = useSimulador3DStore((s) => s.setTransparencia);
  const setPlanoCorteAtivo = useSimulador3DStore((s) => s.setPlanoCorteAtivo);
  const setPlanoCorte = useSimulador3DStore((s) => s.setPlanoCorte);
  const setQualidade = useSimulador3DStore((s) => s.setQualidade);
  const setModeloGlb = useSimulador3DStore((s) => s.setModeloGlb);

  const inputGlbRef = useRef<HTMLInputElement>(null);

  const aoSelecionarGlb = (e: React.ChangeEvent<HTMLInputElement>) => {
    const arquivo = e.target.files?.[0];
    if (!arquivo) return;
    if (!/\.(glb|gltf)$/i.test(arquivo.name)) {
      toast.error("Envie um modelo 3D no formato .glb ou .gltf.");
      return;
    }
    if (modeloGlbUrl?.startsWith("blob:")) URL.revokeObjectURL(modeloGlbUrl);
    const url = URL.createObjectURL(arquivo);
    setModeloGlb(url, arquivo.name);
    toast.success(`Modelo 3D "${arquivo.name}" carregado na cena.`);
    e.target.value = "";
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2.5 rounded-lg border border-sim-border bg-sim-bg/60 p-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-sim-text">
          <Eye className="h-3.5 w-3.5 text-primary" />
          Modo Raio-X da carroceria
        </div>
        <Select value={modoRaioX} onValueChange={(v) => setModoRaioX(v as ModoRaioX3D)}>
          <SelectTrigger className="h-8 border-sim-border bg-sim-panel text-xs text-sim-text" aria-label="Modo raio-X">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MODOS_RAIOX_3D.map((m) => (
              <SelectItem key={m.valor} value={m.valor}>
                {m.rotulo}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-xs">
            <Label className="text-sim-muted">Transparência</Label>
            <span className="font-mono text-sim-text">{transparencia}%</span>
          </div>
          <Slider
            value={[transparencia]}
            min={0}
            max={100}
            step={1}
            onValueChange={([v]) => setTransparencia(v ?? 0)}
            aria-label="Transparência da carroceria"
          />
          <p className="text-[11px] text-sim-muted">As mercadorias permanecem 100% opacas.</p>
        </div>
      </div>

      <div className="space-y-2.5 rounded-lg border border-sim-border bg-sim-bg/60 p-3">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-xs font-semibold text-sim-text">
            <Scissors className="h-3.5 w-3.5 text-primary" />
            Plano de corte 3D
          </span>
          <Switch checked={planoCorteAtivo} onCheckedChange={setPlanoCorteAtivo} aria-label="Ativar plano de corte 3D" />
        </div>
        {planoCorteAtivo && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <Label className="text-sim-muted">Posição do corte</Label>
              <span className="font-mono text-sim-text">{planoCorte}%</span>
            </div>
            <Slider
              value={[planoCorte]}
              min={5}
              max={100}
              step={1}
              onValueChange={([v]) => setPlanoCorte(v ?? 100)}
              aria-label="Posição do plano de corte"
            />
          </div>
        )}
      </div>

      <div className="space-y-2.5 rounded-lg border border-sim-border bg-sim-bg/60 p-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-sim-text">
          <Sliders className="h-3.5 w-3.5 text-primary" />
          Qualidade gráfica
        </div>
        <div className="grid grid-cols-4 gap-1">
          {(["baixo", "medio", "alto", "ultra"] as QualidadeGrafica3D[]).map((q) => (
            <Button
              key={q}
              type="button"
              size="sm"
              variant={qualidade === q ? "default" : "outline"}
              className={qualidade === q ? "h-7 px-1.5 text-[11px]" : "h-7 border-sim-border bg-sim-panel px-1.5 text-[11px] text-sim-muted hover:text-sim-text"}
              onClick={() => setQualidade(q)}
            >
              {q === "baixo" ? "Baixo" : q === "medio" ? "Médio" : q === "alto" ? "Alto" : "Ultra"}
            </Button>
          ))}
        </div>
      </div>

      <div className="space-y-2.5 rounded-lg border border-sim-border bg-sim-bg/60 p-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-sim-text">
          <Truck className="h-3.5 w-3.5 text-primary" />
          Modelo modular do veículo (GLB)
        </div>
        <Select
          value={configVeiculo?.modeloCodigo ?? "toco_bau_4x2"}
          onValueChange={(v) => {
            const m = obterModeloBiblioteca(v as CodigoModeloVeiculo3D);
            setConfigVeiculo({
              modeloCodigo: m.codigo,
              tipoCarroceria: m.tipoCarroceria,
              eixosTraseiros: m.eixosTraseiros,
              ehCarreta: m.ehCarreta,
              cavaloCodigo: configVeiculo?.cavaloCodigo ?? "sleeper_4x2",
              tipoPiso: m.tipoPisoPadrao,
            });
            if (modeloGlbUrl) setModeloGlb(null, null);
          }}
        >
          <SelectTrigger className="h-8 border-sim-border bg-sim-panel text-xs text-sim-text" aria-label="Modelo 3D do veículo">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {BIBLIOTECA_VEICULOS_3D.map((m) => (
              <SelectItem key={m.codigo} value={m.codigo}>
                {m.nome} ({m.eixosTotais} eixos)
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {configVeiculo?.ehCarreta && (
          <div className="space-y-1">
            <Label className="text-[11px] text-sim-muted">Cavalo mecânico (independente)</Label>
            <Select
              value={configVeiculo.cavaloCodigo}
              onValueChange={(v) => setConfigVeiculo({ ...configVeiculo, cavaloCodigo: v as CodigoCavalo3D })}
            >
              <SelectTrigger className="h-7 border-sim-border bg-sim-panel text-[11px] text-sim-text">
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

        <div className="grid grid-cols-2 gap-1">
          {(["madeira", "metal"] as TipoPiso3D[]).map((p) => (
            <Button
              key={p}
              type="button"
              size="sm"
              variant={(configVeiculo?.tipoPiso ?? "madeira") === p ? "default" : "outline"}
              className="h-7 text-[11px]"
              onClick={() =>
                configVeiculo && setConfigVeiculo({ ...configVeiculo, tipoPiso: p })
              }
            >
              {p === "madeira" ? "Piso madeira" : "Piso metal"}
            </Button>
          ))}
        </div>

        {onAbrirBiblioteca && (
          <Button type="button" size="sm" variant="outline" className="h-7 w-full border-sim-border bg-sim-panel text-xs" onClick={onAbrirBiblioteca}>
            <Layers className="mr-1.5 h-3.5 w-3.5" />
            Abrir catálogo visual 3D e admin GLB
          </Button>
        )}
      </div>

      <div className="space-y-2 rounded-lg border border-sim-border bg-sim-bg/60 p-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-sim-text">
          <Layers className="h-3.5 w-3.5 text-primary" />
          Testar arquivo GLB local
        </div>
        <p className="text-[11px] text-sim-muted">
          {modeloGlbNome
            ? `Ativo: ${modeloGlbNome}`
            : "Carregue um arquivo .glb local para teste rápido ou use a área administrativa no catálogo."}
        </p>
        <input ref={inputGlbRef} type="file" accept=".glb,.gltf" className="hidden" onChange={aoSelecionarGlb} />
        <div className="flex gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 flex-1 border-sim-border bg-sim-panel text-xs text-sim-text hover:bg-sim-border"
            onClick={() => inputGlbRef.current?.click()}
          >
            <Upload className="mr-1.5 h-3.5 w-3.5" />
            Importar GLB
          </Button>
          {modeloGlbUrl && (
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-7 w-7 border-sim-border bg-sim-panel text-sim-muted hover:text-sim-text"
              title="Voltar ao veículo procedural"
              onClick={() => {
                if (modeloGlbUrl.startsWith("blob:")) URL.revokeObjectURL(modeloGlbUrl);
                setModeloGlb(null, null);
              }}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}