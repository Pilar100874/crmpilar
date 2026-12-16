import type { ConfigSetor, ComPlanta } from "./localizacoes";

/** Floor paint colours the user can pick; the scene and the plan map them to their own tokens. */
export const CORES_MARCACAO = [{ id: "amarela", nome: "Amarela" }, { id: "branca", nome: "Branca" }] as const;
export type CorMarcacao = typeof CORES_MARCACAO[number]["id"];
export interface TextoChao { id: number; x: number; z: number; angulo: number; texto: string; altura_cm: number; cor: CorMarcacao }
export interface LinhaChao { id: number; x: number; z: number; angulo: number; comprimento_cm: number; espessura_cm: number; cor: CorMarcacao; tracejada: boolean }

export const LIMITE_TEXTOS_CHAO = 80, LIMITE_LINHAS_CHAO = 200, MAX_LETRAS_TEXTO_CHAO = 40;
export const LIMITES_TEXTO_CHAO = { min: 10, max: 300 }, LIMITES_COMPRIMENTO_LINHA = { min: 25, max: 20000 }, LIMITES_ESPESSURA_LINHA = { min: 2, max: 100 };
export const chaveTextoChao = (id: number) => `texto:${id}`;
export const chaveLinhaChao = (id: number) => `linha:${id}`;

const cor = (v: unknown): CorMarcacao => v === "branca" ? "branca" : "amarela";
const faixa = (v: unknown, l: { min: number; max: number }, padrao: number) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(l.max, Math.max(l.min, Math.round(n))) : padrao; };
const grade = (v: number) => Math.round(v * 4) / 4;
const entradas = (c: ComPlanta | undefined, prefixo: string) => Object.entries(c?.planta_modulos ?? {}).flatMap(([k, v]) => {
  const id = new RegExp(`^${prefixo}:(\\d+)$`).exec(k)?.[1];
  return id && v && [v.x, v.z, v.angulo].every(Number.isFinite) ? [{ id: Number(id), v }] : [];
}).sort((a, b) => a.id - b.id);

/** Texts painted on the floor: free plan objects that never change addresses. */
export function textosChao(c: ComPlanta | undefined): TextoChao[] {
  return entradas(c, "texto").map(({ id, v }) => ({ id, x: v.x, z: v.z, angulo: v.angulo, texto: typeof v.texto === "string" ? v.texto.slice(0, MAX_LETRAS_TEXTO_CHAO) : "", altura_cm: faixa(v.altura_cm, LIMITES_TEXTO_CHAO, 40), cor: cor(v.cor) }));
}
/** Lines painted on the floor, kept as centre, direction and length. With angle 0 the line runs horizontally in the plan. */
export function linhasChao(c: ComPlanta | undefined): LinhaChao[] {
  return entradas(c, "linha").map(({ id, v }) => ({ id, x: v.x, z: v.z, angulo: v.angulo, comprimento_cm: faixa(v.comprimento_cm, LIMITES_COMPRIMENTO_LINHA, 300), espessura_cm: faixa(v.espessura_cm, LIMITES_ESPESSURA_LINHA, 10), cor: cor(v.cor), tracejada: v.tracejada === true }));
}
/** Width a floor text takes in metres, estimated from its letters so the plan can select and align it. */
export const larguraTextoChao = (t: Pick<TextoChao, "texto" | "altura_cm">) => Math.max(0.5, (t.texto.trim().length || 5) * (t.altura_cm / 100) * 0.62);

export function adicionarTextoChao(c: ConfigSetor, x: number, z: number, dados: Partial<Omit<TextoChao, "id" | "x" | "z">> = {}) {
  const atuais = textosChao(c);
  if (atuais.length >= LIMITE_TEXTOS_CHAO || ![x, z].every(Number.isFinite)) return null;
  const id = Math.max(0, ...atuais.map(t => t.id)) + 1;
  const novo = { x: grade(x), z: grade(z), angulo: Number.isFinite(dados.angulo) ? dados.angulo! : 0, texto: (dados.texto ?? "TEXTO").slice(0, MAX_LETRAS_TEXTO_CHAO), altura_cm: faixa(dados.altura_cm, LIMITES_TEXTO_CHAO, 40), cor: cor(dados.cor) };
  return { id, config: { ...c, planta_modulos: { ...c.planta_modulos, [chaveTextoChao(id)]: novo } } as ConfigSetor };
}
export function adicionarLinhaChao(c: ConfigSetor, x: number, z: number, dados: Partial<Omit<LinhaChao, "id" | "x" | "z">> = {}) {
  const atuais = linhasChao(c);
  if (atuais.length >= LIMITE_LINHAS_CHAO || ![x, z].every(Number.isFinite)) return null;
  const id = Math.max(0, ...atuais.map(t => t.id)) + 1;
  // A drawn line keeps its exact centre: rounding it would shift the ends away from where the user released.
  const novo = { x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, angulo: Number.isFinite(dados.angulo) ? dados.angulo! : 0, comprimento_cm: faixa(dados.comprimento_cm, LIMITES_COMPRIMENTO_LINHA, 300), espessura_cm: faixa(dados.espessura_cm, LIMITES_ESPESSURA_LINHA, 10), cor: cor(dados.cor), tracejada: dados.tracejada === true };
  return { id, config: { ...c, planta_modulos: { ...c.planta_modulos, [chaveLinhaChao(id)]: novo } } as ConfigSetor };
}
/** Centre, direction and length of the line drawn between two plan points; null when the stroke is too short to be a line. */
export function linhaEntrePontos(a: { x: number; z: number }, b: { x: number; z: number }) {
  const dx = b.x - a.x, dz = b.z - a.z, comprimento = Math.hypot(dx, dz);
  if (!Number.isFinite(comprimento) || comprimento * 100 < LIMITES_COMPRIMENTO_LINHA.min) return null;
  // The plan grows downwards while angles turn counter-clockwise, like every other plan object.
  return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, angulo: Math.atan2(-dz, dx), comprimento_cm: Math.round(comprimento * 100) };
}
/** The two ends of a line in plan coordinates. */
export function pontasLinha(l: Pick<LinhaChao, "x" | "z" | "angulo" | "comprimento_cm">) {
  const m = l.comprimento_cm / 200, dx = Math.cos(l.angulo) * m, dz = -Math.sin(l.angulo) * m;
  return [{ x: l.x - dx, z: l.z - dz }, { x: l.x + dx, z: l.z + dz }] as const;
}
export function alterarTextoChao(c: ConfigSetor, id: number, patch: Partial<Pick<TextoChao, "texto" | "altura_cm" | "cor" | "angulo">>): ConfigSetor {
  const chave = chaveTextoChao(id), atual = c.planta_modulos?.[chave];
  if (!atual) return c;
  const novo = { ...atual, ...(patch.texto !== undefined ? { texto: patch.texto.slice(0, MAX_LETRAS_TEXTO_CHAO) } : {}), ...(patch.altura_cm !== undefined ? { altura_cm: faixa(patch.altura_cm, LIMITES_TEXTO_CHAO, 40) } : {}), ...(patch.cor ? { cor: cor(patch.cor) } : {}), ...(Number.isFinite(patch.angulo) ? { angulo: patch.angulo! } : {}) };
  return { ...c, planta_modulos: { ...c.planta_modulos, [chave]: novo } };
}
export function alterarLinhaChao(c: ConfigSetor, id: number, patch: Partial<Pick<LinhaChao, "comprimento_cm" | "espessura_cm" | "cor" | "tracejada" | "angulo">>): ConfigSetor {
  const chave = chaveLinhaChao(id), atual = c.planta_modulos?.[chave];
  if (!atual) return c;
  const novo = { ...atual, ...(patch.comprimento_cm !== undefined ? { comprimento_cm: faixa(patch.comprimento_cm, LIMITES_COMPRIMENTO_LINHA, 300) } : {}), ...(patch.espessura_cm !== undefined ? { espessura_cm: faixa(patch.espessura_cm, LIMITES_ESPESSURA_LINHA, 10) } : {}), ...(patch.cor ? { cor: cor(patch.cor) } : {}), ...(patch.tracejada !== undefined ? { tracejada: patch.tracejada } : {}), ...(Number.isFinite(patch.angulo) ? { angulo: patch.angulo! } : {}) };
  return { ...c, planta_modulos: { ...c.planta_modulos, [chave]: novo } };
}
/** Painted stretches of a dashed line, as offsets along it in metres (start, length). */
export function trechosLinha(l: Pick<LinhaChao, "comprimento_cm" | "tracejada">, traco = 0.6, vao = 0.4) {
  const total = l.comprimento_cm / 100;
  if (!l.tracejada) return [{ inicio: -total / 2, tamanho: total }];
  const trechos: { inicio: number; tamanho: number }[] = [];
  for (let p = 0; p < total - 0.001; p += traco + vao) trechos.push({ inicio: p - total / 2, tamanho: Math.min(traco, total - p) });
  return trechos;
}
