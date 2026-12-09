import { useMemo } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SimuladorCargaCanvas3D } from "@/components/cubagem/SimuladorCargaCanvas3D";
import { formatarCubagem, volumeVeiculoM3 } from "@/lib/cubagem/calculosCubagem";
import { OPCOES_NUMERO_EIXOS, TIPOS_CARROCERIA_VEICULO, inferirConfigVeiculo3D } from "@/lib/cubagem/bibliotecaVeiculos3D";
import { TIPOS_VEICULO_FROTA } from "@/lib/cubagem/eixosFrete";
import { cn } from "@/lib/utils";
import { numeroTerceiro, validarVeiculoTerceiro, type DadosVeiculoTerceiro } from "@/lib/cubagem/veiculoTerceiro";

interface Props {
  dados: DadosVeiculoTerceiro;
  onChange: (dados: DadosVeiculoTerceiro) => void;
}

const classeCampo = "h-10 w-full border-sim-border bg-sim-bg text-sm text-sim-text placeholder:text-sim-muted";
const classeRotulo = "block text-xs font-medium text-sim-text";
const classeGrupo = "text-[11px] font-semibold uppercase tracking-wide text-sim-muted";

/** Dados obrigatórios do caminhão de terceiros, com o mesmo caminhão desenhado em 3D ao lado. */
export function EtapaVeiculoTerceiro({ dados, onChange }: Props) {
  const falha = validarVeiculoTerceiro(dados);
  const mudar = (campo: keyof DadosVeiculoTerceiro) => (valor: string) => onChange({ ...dados, [campo]: valor });
  const medidas = useMemo(
    () => ({
      comprimento_interno_cm: numeroTerceiro(dados.comprimentoCm),
      largura_interna_cm: numeroTerceiro(dados.larguraCm),
      altura_interna_cm: numeroTerceiro(dados.alturaCm),
    }),
    [dados.comprimentoCm, dados.larguraCm, dados.alturaCm],
  );
  const medidasCompletas = volumeVeiculoM3(medidas) !== null;
  const config3D = useMemo(
    () =>
      inferirConfigVeiculo3D({
        comprimentoCm: medidas.comprimento_interno_cm,
        nome: dados.transportadora,
        tipoVeiculo: dados.tipoVeiculo || null,
        numeroEixos: dados.numeroEixos ? Number(dados.numeroEixos) : null,
        tipoCarroceria: dados.tipoCarroceria || null,
      }),
    [medidas.comprimento_interno_cm, dados.transportadora, dados.tipoVeiculo, dados.numeroEixos, dados.tipoCarroceria],
  );
  // O campo que ainda falta fica destacado, igual ao aviso no fim do quadro
  const falta = (campo: keyof DadosVeiculoTerceiro) => falha?.campo === campo;
  const destaque = (campo: keyof DadosVeiculoTerceiro) => (falta(campo) ? "border-warning" : "");

  const numero = (campo: keyof DadosVeiculoTerceiro, rotulo: string, unidade: string, exemplo: string) => (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={`terceiro-${campo}`} className={classeRotulo}>{rotulo} *</Label>
      <div className="relative">
        <Input
          id={`terceiro-${campo}`}
          inputMode="decimal"
          value={dados[campo]}
          onChange={(e) => mudar(campo)(e.target.value.replace(/[^\d.,]/g, ""))}
          placeholder={exemplo}
          aria-required
          aria-invalid={falta(campo) || undefined}
          className={cn(classeCampo, "pr-10", destaque(campo))}
        />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-sim-muted" aria-hidden>
          {unidade}
        </span>
      </div>
    </div>
  );

  const lista = (campo: keyof DadosVeiculoTerceiro, rotulo: string, opcoes: { valor: string; rotulo: string }[]) => (
    <div className="min-w-0 space-y-1.5">
      <Label className={classeRotulo}>{rotulo} *</Label>
      <Select value={dados[campo] || undefined} onValueChange={mudar(campo)}>
        <SelectTrigger id={`terceiro-${campo}`} className={cn(classeCampo, destaque(campo))} aria-label={rotulo} aria-required aria-invalid={falta(campo) || undefined}>
          <SelectValue placeholder="Selecione" />
        </SelectTrigger>
        <SelectContent>
          {opcoes.map((o) => <SelectItem key={o.valor} value={o.valor}>{o.rotulo}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );

  return (
    <div className="grid min-w-0 gap-4 p-3 sm:p-5 lg:grid-cols-[minmax(0,32rem)_minmax(0,1fr)]">
      <section className="min-w-0 space-y-5 rounded-xl border border-sim-border bg-sim-panel p-4 sm:p-5">
        <div>
          <h2 className="text-sm font-semibold text-sim-text">Dados do caminhão de terceiros</h2>
          <p className="text-xs text-sim-muted">Os campos com * são obrigatórios para simular a carga.</p>
        </div>

        <div className="space-y-3">
          <p className={classeGrupo}>Identificação</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_9rem]">
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="terceiro-transportadora" className={classeRotulo}>Transportadora ou identificação *</Label>
              <Input
                id="terceiro-transportadora"
                value={dados.transportadora}
                onChange={(e) => mudar("transportadora")(e.target.value)}
                placeholder="Ex.: Transportes Silva"
                maxLength={80}
                aria-required
                aria-invalid={falta("transportadora") || undefined}
                className={cn(classeCampo, destaque("transportadora"))}
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="terceiro-placa" className={classeRotulo}>Placa</Label>
              <Input
                id="terceiro-placa"
                value={dados.placa}
                onChange={(e) => mudar("placa")(e.target.value.toUpperCase())}
                placeholder="Opcional"
                maxLength={10}
                className={classeCampo}
              />
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <p className={classeGrupo}>Caminhão</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {lista("tipoVeiculo", "Tipo de veículo", TIPOS_VEICULO_FROTA.map((t) => ({ valor: t.valor, rotulo: t.rotulo })))}
            {lista("numeroEixos", "Número de eixos", OPCOES_NUMERO_EIXOS.map((n) => ({ valor: String(n), rotulo: `${n} eixos` })))}
            {lista("tipoCarroceria", "Tipo de carroceria", TIPOS_CARROCERIA_VEICULO)}
          </div>
        </div>

        <div className="space-y-3">
          <p className={classeGrupo}>Medidas internas da carroceria</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {numero("comprimentoCm", "Comprimento", "cm", "Ex.: 850")}
            {numero("larguraCm", "Largura", "cm", "Ex.: 245")}
            {numero("alturaCm", "Altura", "cm", "Ex.: 260")}
          </div>
        </div>

        <div className="space-y-3">
          <p className={classeGrupo}>Capacidade</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {numero("capacidadeKg", "Capacidade de carga", "kg", "Ex.: 14000")}
            <div className="min-w-0 space-y-1.5">
              <span className={classeRotulo}>Cubagem calculada</span>
              <span className="flex h-10 items-center rounded-md border border-dashed border-sim-border px-3 text-sm font-medium text-sim-text">
                {formatarCubagem(volumeVeiculoM3(medidas))}
              </span>
            </div>
          </div>
        </div>

        <div
          role="status"
          className={
            falha
              ? "flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-xs text-sim-text"
              : "flex items-start gap-2 rounded-lg border border-primary/40 bg-primary/10 p-3 text-xs text-sim-text"
          }
        >
          {falha ? <AlertTriangle className="h-4 w-4 shrink-0 text-warning" /> : <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />}
          <span>{falha ? falha.mensagem : "Caminhão completo. Você já pode simular a carga em 3D."}</span>
        </div>
      </section>

      <section className="min-w-0 overflow-hidden rounded-xl border border-sim-border bg-sim-bg" aria-label="Caminhão de terceiros em 3D">
        {medidasCompletas ? (
          <div className="h-[360px] w-full sm:h-[460px] lg:h-full lg:min-h-[520px]" data-testid="terceiro-3d">
            <SimuladorCargaCanvas3D
              veiculo={medidas}
              configVeiculo={config3D}
              ignorarEstadoAvancadoStore
              linhas={[]}
              posicoes={[]}
              className="h-full"
            />
          </div>
        ) : (
          <div className="flex h-[240px] items-center justify-center p-6 text-center text-xs text-sim-muted lg:h-full lg:min-h-[520px]">
            Informe o comprimento, a largura e a altura internos para ver o caminhão em 3D.
          </div>
        )}
      </section>
    </div>
  );
}
