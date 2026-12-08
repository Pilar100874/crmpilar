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

/** A level standing on the floor has no beam: the goods rest on the ground and nothing is drawn or labelled as a beam there. */
export const temLongarina = (a: Pick<AjusteLongarina, "altura_cm" | "removida">) => !a.removida && a.altura_cm > 0;
/** Thickness of the support under the pallet: the beam deck, or nothing on the floor. */
export const topoApoio3D = (alturaApoio: number) => alturaApoio > 0 ? TOPO_APOIO_3D : 0;
/** Extra beams are structural only: they do not create or renumber stock addresses. */
export function longarinasDoModulo(config: Pick<ConfigSetor, "niveis">, local: ReferenciaLongarina, ajustes: AjusteLongarina[]) {
  const padrao = Array.from({ length: config.niveis }, (_, i) => obterAjusteLongarina(ajustes, { ...local, nivel: i + 1 }));
  const extras = ajustes.filter(a => a.setor_id === local.setor_id && a.rua === local.rua && a.modulo === local.modulo && a.nivel > config.niveis);
  return [...padrao, ...extras].sort((a, b) => a.nivel - b.nivel);
}

export function adicionarLongarina(config: Pick<ConfigSetor, "niveis">, local: ReferenciaLongarina, ajustes: AjusteLongarina[], altura: number): AjusteLongarina | null {
  if (!Number.isFinite(altura)) return null;
  const altura_cm = normalizarAlturaLongarinaCm(Math.round(altura / 5) * 5, alturaMaximaLongarinaCm(config));
  const todas = longarinasDoModulo(config, local, ajustes);
  if (todas.some(a => !a.removida && Math.abs(a.altura_cm - altura_cm) < 5)) return null;
  const reutilizar = todas.find(a => a.removida);
  return { ...(reutilizar ?? { setor_id: local.setor_id, rua: local.rua, modulo: local.modulo, nivel: Math.max(config.niveis, ...todas.map(a => a.nivel)) + 1 }), altura_cm, removida: false };
}

/** Visible sequence follows height from bottom to top, independently of immutable structural keys. */
export function numeroLongarina(longarinas: AjusteLongarina[], nivel: number) {
  const indice = longarinas.filter(temLongarina).sort((a, b) => a.altura_cm - b.altura_cm || a.nivel - b.nivel).findIndex(a => a.nivel === nivel);
  return indice < 0 ? null : indice + 1;
}

export function alturaBasePosicao(config: ConfigSetor, local: LocalizacaoEstoque, ajustes: AjusteLongarina[]) {
  if (posicaoNoChao(config, local)) return 0;
  const atual = obterAjusteLongarina(ajustes, local);
  if (!atual.removida) return atual.altura_cm / 100;
  // A removed deck cannot support merchandise; use the surviving support below.
  const alturas = longarinasDoModulo(config, local, ajustes)
    .filter(a => !a.removida && a.altura_cm <= atual.altura_cm).map(a => a.altura_cm / 100);
  return Math.max(0, ...alturas);
}

export const ALTURA_PALETE_3D = 0.12;
export const TOPO_APOIO_3D = 0.1;
export function apoioProduto3D(config: ConfigSetor, local: LocalizacaoEstoque, ajustes: AjusteLongarina[]) {
  if (posicaoNoChao(config, local)) return { base: 0.035, alturaDisponivel: Math.max(0, (config.altura_util_cm ?? 300) / 100 - 0.035) };
  const apoio = alturaBasePosicao(config, local, ajustes);
  const base = apoio + topoApoio3D(apoio) + ALTURA_PALETE_3D;
  const acima = longarinasDoModulo(config, local, ajustes)
    .filter(a => !a.removida && a.altura_cm / 100 > apoio).map(a => a.altura_cm / 100);
  const teto = Math.min(config.niveis * 1.25, ...acima);
  return { base, alturaDisponivel: Math.max(0, teto - base - 0.03) };
}

export function comAjusteLongarina(ajustes: AjusteLongarina[], novo: AjusteLongarina) {
  return [...ajustes.filter((ajuste) => !mesmaLongarina(ajuste, novo)), novo];
}
