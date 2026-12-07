import { posicaoNoChao, type ConfigSetor, type LocalizacaoEstoque } from "./localizacoes";

export const ALTURA_NIVEL_CM = 125;

export interface AjusteLongarina {
  id?: string;
  setor_id: string;
  rua: number;
  modulo: number;
  nivel: number;
  altura_cm: number;
  removida: boolean;
}

type ReferenciaLongarina = Pick<LocalizacaoEstoque, "setor_id" | "rua" | "modulo" | "nivel">;

export function alturaPadraoLongarinaCm(nivel: number) {
  return Math.max(0, (nivel - 1) * ALTURA_NIVEL_CM);
}

export function alturaMaximaLongarinaCm(config: Pick<ConfigSetor, "niveis">) {
  return config.niveis * ALTURA_NIVEL_CM;
}

export function normalizarAlturaLongarinaCm(valor: number, maximo: number) {
  if (!Number.isFinite(valor)) return 0;
  return Math.min(Math.max(Math.round(valor), 0), Math.max(0, Math.round(maximo)));
}

export function mesmaLongarina(a: ReferenciaLongarina, b: ReferenciaLongarina) {
  return a.setor_id === b.setor_id && a.rua === b.rua && a.modulo === b.modulo && a.nivel === b.nivel;
}

export function obterAjusteLongarina(ajustes: AjusteLongarina[], local: ReferenciaLongarina): AjusteLongarina {
  return ajustes.find((ajuste) => mesmaLongarina(ajuste, local)) ?? {
    setor_id: local.setor_id,
    rua: local.rua,
    modulo: local.modulo,
    nivel: local.nivel,
    altura_cm: alturaPadraoLongarinaCm(local.nivel),
    removida: false,
  };
}

export function alturaBasePosicao(config: ConfigSetor, local: LocalizacaoEstoque, ajustes: AjusteLongarina[]) {
  return posicaoNoChao(config, local) ? 0 : obterAjusteLongarina(ajustes, local).altura_cm / 100;
}

export function comAjusteLongarina(ajustes: AjusteLongarina[], novo: AjusteLongarina) {
  return [...ajustes.filter((ajuste) => !mesmaLongarina(ajuste, novo)), novo];
}
