import { MoveVertical, RotateCcw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import {
  alturaMaximaLongarinaCm,
  alturaPadraoLongarinaCm,
  normalizarAlturaLongarinaCm,
  obterAjusteLongarina,
  type AjusteLongarina,
} from "@/lib/estoque/longarinas";
import { enderecoExibido, nivelExibido, type ConfigSetor, type LocalizacaoEstoque } from "@/lib/estoque/localizacoes";

export function LongarinasModuloPanel({ local, config, ajuste, salvando, onPrevia, onSalvar }: {
  local: LocalizacaoEstoque;
  config: ConfigSetor;
  ajuste: AjusteLongarina;
  salvando: boolean;
  onPrevia: (ajuste: AjusteLongarina) => void;
  onSalvar: (ajuste: AjusteLongarina) => void;
}) {
  const maximo = alturaMaximaLongarinaCm(config);
  const padrao = alturaPadraoLongarinaCm(local.nivel);
  const alterarAltura = (valor: number) => onPrevia({ ...ajuste, altura_cm: normalizarAlturaLongarinaCm(valor, maximo) });
  const restaurar = () => onPrevia(obterAjusteLongarina([], local));

  return <section className="space-y-3 border-t pt-3" aria-label="Longarinas do módulo">
    <div>
      <h4 className="flex items-center gap-2 text-sm font-medium"><MoveVertical className="h-4 w-4 text-primary" />Longarinas do módulo</h4>
      <p className="mt-1 text-xs text-muted-foreground">{(e => `Linha ${e.linha} · Módulo ${e.modulo}`)(enderecoExibido(config, local.rua, local.modulo))} · Nível {nivelExibido(config, local.rua, local.modulo, local.nivel)}. O ajuste vale para todas as posições deste vão.</p>
    </div>
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2"><Label htmlFor="altura-longarina">Altura a partir do piso</Label><span className="text-xs text-muted-foreground">Padrão: {padrao} cm</span></div>
      <div className="flex items-center gap-2">
        <Slider aria-label="Ajustar altura das longarinas" min={0} max={maximo} step={5} value={[ajuste.altura_cm]} disabled={ajuste.removida || salvando} onValueChange={([valor]) => alterarAltura(valor)} />
        <div className="relative w-24 shrink-0"><Input id="altura-longarina" className="pr-9" type="number" min={0} max={maximo} step={5} value={ajuste.altura_cm} disabled={ajuste.removida || salvando} onChange={(evento) => alterarAltura(Number(evento.target.value))} /><span className="pointer-events-none absolute right-2 top-2.5 text-xs text-muted-foreground">cm</span></div>
      </div>
    </div>
    <label className="flex cursor-pointer items-start gap-2 text-xs" htmlFor="remover-longarina">
      <Checkbox id="remover-longarina" checked={ajuste.removida} disabled={salvando} onCheckedChange={(marcado) => onPrevia({ ...ajuste, removida: marcado === true })} />
      <span><span className="block font-medium">Remover longarinas e piso do nível</span><span className="mt-0.5 block text-muted-foreground">Abre o vão para materiais altos, sem excluir endereços ou produtos.</span></span>
    </label>
    <div className="grid grid-cols-2 gap-2">
      <Button type="button" variant="ghost" size="sm" disabled={salvando || (ajuste.altura_cm === padrao && !ajuste.removida)} onClick={restaurar}><RotateCcw className="mr-1.5 h-4 w-4" />Restaurar padrão</Button>
      <Button type="button" size="sm" disabled={salvando} onClick={() => onSalvar(ajuste)}><Save className="mr-1.5 h-4 w-4" />Salvar longarinas</Button>
    </div>
  </section>;
}
