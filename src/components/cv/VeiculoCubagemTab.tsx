import { useMemo } from "react";
import { AlertTriangle, Box, Gauge, Scale, Truck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { VisualizadorCubagem3D } from "@/components/cubagem/VisualizadorCubagem3D";
import { capacidadeEfetivaPesoKg, formatarCubagem, numeroPositivo, volumeVeiculoM3, type DadosCubagemVeiculo } from "@/lib/cubagem/calculosCubagem";
import { inferirConfigVeiculo3D } from "@/lib/cubagem/bibliotecaVeiculos3D";

interface VeiculoCubagemTabProps {
  dados: DadosCubagemVeiculo;
  onChange: (alterado: Partial<DadosCubagemVeiculo>) => void;
  nome?: string;
  vehicleType?: string;
  numeroEixos?: number | string | null;
  tipoCarroceria?: string | null;
}

function Campo({ id, label, valor, onChange }: { id: string; label: string; valor: string | number | null | undefined; onChange: (valor: string) => void }) {
  return <div className="space-y-1.5"><Label htmlFor={id} className="whitespace-nowrap text-xs sm:text-sm">{label}</Label><Input id={id} type="number" inputMode="decimal" min="0" step="0.01" value={valor ?? ""} onChange={evento => onChange(evento.target.value)} placeholder="0,00" /></div>;
}

export function VeiculoCubagemTab({ dados, onChange, nome, vehicleType, numeroEixos, tipoCarroceria }: VeiculoCubagemTabProps) {
  const volume = volumeVeiculoM3(dados);
  const capacidade = capacidadeEfetivaPesoKg(dados);
  const tara = numeroPositivo(dados.tara_kg);
  const pbt = numeroPositivo(dados.peso_bruto_maximo_kg);
  const pbtMenorOuIgualTara = tara !== null && pbt !== null && pbt <= tara;
  const configVeiculo = useMemo(
    () =>
      inferirConfigVeiculo3D({
        comprimentoCm: numeroPositivo(dados.comprimento_interno_cm) ?? 600,
        nome,
        tipoVeiculo: vehicleType,
        numeroEixos: numeroEixos !== "" && numeroEixos !== null && numeroEixos !== undefined ? Number(numeroEixos) : null,
        tipoCarroceria: tipoCarroceria || null,
      }),
    [dados.comprimento_interno_cm, nome, vehicleType, numeroEixos, tipoCarroceria],
  );
  return (
    <div className="space-y-4">
      <div><h3 className="flex items-center gap-2 text-base font-semibold"><Truck className="h-5 w-5 text-primary" />Compartimento de carga</h3><p className="mt-1 text-sm text-muted-foreground">Use as medidas internas úteis, descontando caixas de roda e outras áreas indisponíveis.</p></div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <Card>
          <CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-sm"><Box className="h-4 w-4 text-primary" />Medidas internas</CardTitle><CardDescription>Dimensões do espaço disponível para a carga.</CardDescription></CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-3 xl:grid-cols-1 2xl:grid-cols-3">
            <Campo id="veiculo-comprimento-interno" label="Comprimento (cm) *" valor={dados.comprimento_interno_cm} onChange={valor => onChange({ comprimento_interno_cm: valor })} />
            <Campo id="veiculo-largura-interna" label="Largura (cm) *" valor={dados.largura_interna_cm} onChange={valor => onChange({ largura_interna_cm: valor })} />
            <Campo id="veiculo-altura-interna" label="Altura (cm) *" valor={dados.altura_interna_cm} onChange={valor => onChange({ altura_interna_cm: valor })} />
          </CardContent>
        </Card>
        <VisualizadorCubagem3D modo="veiculo" comprimento={dados.comprimento_interno_cm} largura={dados.largura_interna_cm} altura={dados.altura_interna_cm} configVeiculo={configVeiculo} titulo="Volume útil do baú" />
      </div>
      <Card>
        <CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-sm"><Scale className="h-4 w-4 text-primary" />Pesos e capacidade</CardTitle><CardDescription>A capacidade efetiva considera também PBT menos tara, quando ambos forem informados.</CardDescription></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <Campo id="veiculo-capacidade-peso" label="Carga útil máxima (kg)" valor={dados.capacidade_peso_kg} onChange={valor => onChange({ capacidade_peso_kg: valor })} />
          <Campo id="veiculo-tara" label="Tara / veículo vazio (kg)" valor={dados.tara_kg} onChange={valor => onChange({ tara_kg: valor })} />
          <Campo id="veiculo-pbt" label="Peso bruto total máximo (kg)" valor={dados.peso_bruto_maximo_kg} onChange={valor => onChange({ peso_bruto_maximo_kg: valor })} />
        </CardContent>
        {pbtMenorOuIgualTara && (
          <CardContent className="pt-0">
            <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                O Peso Bruto Total (PBT) é a soma do veículo vazio (tara) + carga útil. Como está menor ou igual à tara, a capacidade efetiva de carga ficou em 0 kg.
              </span>
            </div>
          </CardContent>
        )}
      </Card>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border bg-muted/30 p-4"><p className="flex items-center gap-2 text-xs text-muted-foreground"><Box className="h-4 w-4" />Cubagem interna útil</p><p className="mt-1 text-xl font-semibold">{formatarCubagem(volume)}</p></div>
        <div className="rounded-lg border bg-muted/30 p-4"><p className="flex items-center gap-2 text-xs text-muted-foreground"><Gauge className="h-4 w-4" />Capacidade efetiva de carga</p><p className="mt-1 text-xl font-semibold">{capacidade === null ? "—" : `${capacidade.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} kg`}</p></div>
      </div>
    </div>
  );
}
