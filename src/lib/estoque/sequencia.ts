import { medidasModulo, CHAVE_SEQUENCIA, POSICAO_CHAO_FIXA_INICIAL, enderecoExibido, geometriaModulo, modulosAtivos, numeroPadraoVaga, numeroRua, numeroVaga, type ConfigSetor } from "./localizacoes";

/**
 * Numbering the user defines in the storage editor. A line is the set of racks the user says it is; the positions
 * along it are numbered automatically, in physical order, when the line is formed. Only what people read changes:
 * the stored address (and its QR code, geometry and product links) stays the same.
 */
export type RackPlanta = { rua: number; modulo: number };
export interface LinhaExibida { linha: number; rua: number; racks: (RackPlanta & { coluna: number })[] }
export const LIMITE_LINHAS = 99;
const chave = (r: RackPlanta) => `${r.rua}:${r.modulo}`;
const sequencia = (c: ConfigSetor) => c.planta_modulos?.[CHAVE_SEQUENCIA];
export const temSequencia = (c: ConfigSetor) => Boolean(sequencia(c));
function gravar(c: ConfigSetor, partes: { modulos?: Record<string, number>; ruaLinha?: Record<string, number>; vagas?: Record<string, number> }): ConfigSetor {
  const atual = sequencia(c);
  const nova = { linhas: atual?.linhas, modulos: atual?.modulos, ruaLinha: atual?.ruaLinha, vagas: atual?.vagas, niveis: atual?.niveis, ...partes };
  const montar = (extra: Record<string, unknown>) => {
    const usados = Object.entries({ ...nova, ...extra }).filter(([, v]) => v && Object.keys(v as object).length);
    const planta = { ...c.planta_modulos };
    delete planta[CHAVE_SEQUENCIA];
    if (usados.length) planta[CHAVE_SEQUENCIA] = { x: 0, z: 0, angulo: 0, ...Object.fromEntries(usados) };
    return { ...c, planta_modulos: planta } as ConfigSetor;
  };
  // The side each line opens to depends on the lines and streets just saved, so it is worked out on every sequence change.
  return montar({ viradas: viradasDasLinhas(montar({})) });
}
/** Centre of a line and, seen from a rack of it, how far another point lies towards the rack's depth side. */
const centro = (c: ConfigSetor, racks: RackPlanta[]) => { const g = racks.map(r => geometriaModulo(c, r.rua, r.modulo)); return { x: g.reduce((t, p) => t + p.x, 0) / g.length, z: g.reduce((t, p) => t + p.z, 0) / g.length }; };
const lateral = (g: { x: number; z: number; angulo: number }, p: { x: number; z: number }) => (p.x - g.x) * Math.cos(g.angulo) - (p.z - g.z) * Math.sin(g.angulo);
/**
 * Racks whose positions count against their own axis so that, standing in the aisle and facing the line, position 1 is on the left.
 * The aisle of a line is towards the nearest line of its street with room to walk between them; a line standing back to back with another opens to the other side.
 */
function viradasDasLinhas(c: ConfigSetor): Record<string, number> {
  const definidos = sequencia(c)?.modulos ?? {}, linhas = linhasExibidas(c), vao = medidasModulo(c).profundidade + 0.6;
  const centros = new Map(linhas.map(l => [l.linha, centro(c, l.racks)]));
  const viradas: Record<string, number> = {};
  for (const l of linhas) {
    const g0 = geometriaModulo(c, l.racks[0].rua, l.racks[0].modulo), meu = centros.get(l.linha)!;
    const outras = linhas.filter(o => o !== l).map(o => ({ o, d: lateral({ ...g0, ...meu }, centros.get(o.linha)!), longe: Math.hypot(centros.get(o.linha)!.x - meu.x, centros.get(o.linha)!.z - meu.z) })).sort((a, b) => a.longe - b.longe);
    const costas = outras.find(x => Math.abs(x.d) < vao && Math.abs(x.d) > 0.05);
    const parceira = outras.find(x => x.o.rua === l.rua && Math.abs(x.d) >= vao && !(costas && Math.sign(costas.d) === Math.sign(x.d)));
    // +1: the aisle is on the rack's depth side; -1: on the other; 0: nothing tells.
    const lado = parceira ? Math.sign(parceira.d) : costas ? -Math.sign(costas.d) : outras[0] ? -Math.sign(outras[0].d) : 0;
    if (!lado) continue;
    for (const r of l.racks) {
      if (definidos[chave(r)] === undefined) continue;
      // Each rack is judged by its own turn, so a rack placed the other way round still reads left to right.
      const g = geometriaModulo(c, r.rua, r.modulo), alinhado = Math.cos(g.angulo - g0.angulo) >= 0 ? 1 : -1;
      if (lado * alinhado > 0) viradas[chave(r)] = 1;
    }
  }
  return viradas;
}
const inteiro = (n: number, max: number) => Number.isInteger(n) && n >= 1 && n <= max;

/** Lines as shown to people, with their racks in position order and the street painted for each. */
export function linhasExibidas(c: ConfigSetor): LinhaExibida[] {
  const mapa = new Map<number, LinhaExibida["racks"]>();
  for (const m of modulosAtivos(c)) { const e = enderecoExibido(c, m.rua, m.modulo); mapa.set(e.linha, [...(mapa.get(e.linha) ?? []), { ...m, coluna: e.modulo }]); }
  return [...mapa].sort((a, b) => a[0] - b[0]).map(([linha, racks]) => ({ linha, rua: numeroRua(c, linha), racks: racks.sort((a, b) => a.coluna - b.coluna) }));
}
/** Racks in walking order along their line, by the axis they spread most on: from the front of the sector (the end the map faces, bottom of the plan) to the back, or left to right. */
export function ordemFisica<T extends RackPlanta>(c: ConfigSetor, racks: T[]): T[] {
  const pontos = racks.map(r => ({ r, g: geometriaModulo(c, r.rua, r.modulo) }));
  const amplitude = (v: number[]) => Math.max(...v) - Math.min(...v);
  const vertical = amplitude(pontos.map(p => p.g.z)) >= amplitude(pontos.map(p => p.g.x));
  return pontos.sort((a, b) => vertical ? b.g.z - a.g.z || a.g.x - b.g.x : a.g.x - b.g.x || a.g.z - b.g.z).map(p => p.r);
}
/** Numbers the racks 1..n in the given order. */
function numerar(c: ConfigSetor, linha: number, racks: RackPlanta[], base: { modulos?: Record<string, number> } = { modulos: sequencia(c)?.modulos }) {
  const modulos = { ...base.modulos };
  racks.forEach((r, i) => { modulos[chave(r)] = linha * 1000 + i + 1; });
  return { modulos };
}
/**
 * Makes the given racks part of line `linha` and numbers that line's positions 1..n in physical order.
 * Racks already in that line stay in it; the lines the racks left are renumbered too, so codes never repeat.
 */
export function formarLinha(c: ConfigSetor, racks: RackPlanta[], linha: number): ConfigSetor {
  const ativos = new Set(modulosAtivos(c).map(chave)), escolhidos = racks.filter(r => ativos.has(chave(r)));
  if (!inteiro(linha, LIMITE_LINHAS) || !escolhidos.length) return c;
  const marcados = new Set(escolhidos.map(chave));
  let partes: { modulos?: Record<string, number> } = { modulos: sequencia(c)?.modulos };
  for (const atual of linhasExibidas(c)) {
    const ficam = atual.racks.filter(r => !marcados.has(chave(r)));
    if (atual.linha === linha) partes = numerar(c, linha, ordemFisica(c, [...ficam, ...escolhidos]), partes);
    else if (ficam.length !== atual.racks.length) partes = numerar(c, atual.linha, ordemFisica(c, ficam), partes);
  }
  if (!linhasExibidas(c).some(l => l.linha === linha)) partes = numerar(c, linha, ordemFisica(c, escolhidos), partes);
  return gravar(c, partes);
}
/** Numbers the positions of a line again in physical order, e.g. after moving its racks. */
export function renumerarLinha(c: ConfigSetor, linha: number, inverter = false): ConfigSetor {
  const atual = linhasExibidas(c).find(l => l.linha === linha);
  if (!atual) return c;
  const ordem = ordemFisica(c, atual.racks);
  return gravar(c, numerar(c, linha, inverter ? ordem.reverse() : ordem));
}
/** Position 1 goes to the other end of the line. */
export function inverterLinha(c: ConfigSetor, linha: number): ConfigSetor {
  const atual = linhasExibidas(c).find(l => l.linha === linha);
  if (!atual) return c;
  return gravar(c, numerar(c, linha, [...atual.racks].reverse()));
}
/** Gives a line another number; a line already using it takes the old one, and each line keeps its street. */
export function trocarNumeroLinha(c: ConfigSetor, linha: number, novo: number): ConfigSetor {
  const linhas = linhasExibidas(c), origem = linhas.find(l => l.linha === linha), destino = linhas.find(l => l.linha === novo);
  if (!origem || linha === novo || !inteiro(novo, LIMITE_LINHAS)) return c;
  const mover = (l: LinhaExibida, numero: number) => Object.fromEntries(l.racks.map(r => [chave(r), numero * 1000 + r.coluna]));
  const ruaLinha: Record<string, number> = { ...sequencia(c)?.ruaLinha, [novo]: origem.rua };
  if (destino) ruaLinha[linha] = destino.rua; else delete ruaLinha[linha];
  return gravar(c, { modulos: { ...sequencia(c)?.modulos, ...mover(origem, novo), ...(destino ? mover(destino, linha) : {}) }, ruaLinha });
}
/** Says which street (aisle) a line belongs to; lines with the same street number share its painted name. */
export function definirRuaDaLinha(c: ConfigSetor, linha: number, rua: number): ConfigSetor {
  if (!inteiro(rua, LIMITE_LINHAS) || !inteiro(linha, LIMITE_LINHAS) || numeroRua(c, linha) === rua) return c;
  return gravar(c, { ruaLinha: { ...sequencia(c)?.ruaLinha, [linha]: rua } });
}
/**
 * Racks added later (a grown sector, a pasted rack) show their creation numbers, which a formed line may already use:
 * each creation line in that situation becomes a new line after the last one, so two racks never share a code.
 */
export function semCodigosRepetidos(c: ConfigSetor): ConfigSetor {
  const definidos = sequencia(c)?.modulos;
  if (!definidos || !Object.keys(definidos).length) return c;
  const ativos = modulosAtivos(c), usados = new Map<string, number>();
  for (const m of ativos) { const e = enderecoExibido(c, m.rua, m.modulo), k = `${e.linha}:${e.modulo}`; usados.set(k, (usados.get(k) ?? 0) + 1); }
  const repetidas = [...new Set(ativos.filter(m => { const e = enderecoExibido(c, m.rua, m.modulo); return definidos[chave(m)] === undefined && (usados.get(`${e.linha}:${e.modulo}`) ?? 0) > 1; }).map(m => m.rua))];
  if (!repetidas.length) return c;
  let proxima = Math.max(...ativos.map(m => enderecoExibido(c, m.rua, m.modulo).linha));
  const modulos = { ...definidos };
  for (const rua of repetidas) { proxima++; for (const m of ativos) if (m.rua === rua && definidos[chave(m)] === undefined) modulos[chave(m)] = proxima * 1000 + m.modulo; }
  return gravar(c, { modulos });
}

/** Fixed and temporary slots are numbered apart (F01..., T01...). */
export const vagasDoTipo = (vagas: readonly number[], posicao: number) => vagas.filter(p => (p >= POSICAO_CHAO_FIXA_INICIAL) === (posicao >= POSICAO_CHAO_FIXA_INICIAL));
/** Gives `numero` to a floor slot; the slot of the same kind that showed it takes the old one. */
export function definirNumeroVaga(c: ConfigSetor, posicao: number, numero: number, universo: readonly number[]): ConfigSetor {
  if (!inteiro(numero, 999) || !universo.includes(posicao)) return c;
  const atual = numeroVaga(c, posicao);
  if (atual === numero) return c;
  const outro = universo.find(k => k !== posicao && numeroVaga(c, k) === numero);
  const vagas: Record<string, number> = { ...sequencia(c)?.vagas, [posicao]: numero };
  if (outro !== undefined) vagas[outro] = atual;
  for (const k of Object.keys(vagas)) if (vagas[k] === numeroPadraoVaga(Number(k))) delete vagas[k];
  return gravar(c, { vagas });
}
/** Back to the numbering in creation order. */
export function restaurarSequencia(c: ConfigSetor): ConfigSetor {
  if (!temSequencia(c)) return c;
  const planta = { ...c.planta_modulos }; delete planta[CHAVE_SEQUENCIA];
  return { ...c, planta_modulos: planta };
}

/**
 * Numbers streets, lines and modules by the warehouse addressing rule, from the racks as they stand on the plan:
 * a street is an aisle between two lines side by side with room to walk; streets count from the left as seen from the entrance (the front of the sector),
 * each street takes the odd line on its left and the even one on its right (street 1: lines 1-2, street 2: lines 3-4...), modules count from the entrance,
 * and lines without an aisle partner (back to back with another, or alone) keep their own number and street after the paired ones.
 * The racks stay grouped in the lines they already form.
 */
export function numerarAutomatico(c: ConfigSetor): ConfigSetor {
  const linhas = linhasExibidas(c);
  if (!linhas.length || linhas.length > LIMITE_LINHAS) return c;
  const vao = medidasModulo(c).profundidade + 0.6, largura = medidasModulo(c).largura;
  const dados = linhas.map(l => {
    const g = l.racks.map(r => geometriaModulo(c, r.rua, r.modulo)), xs = g.map(p => p.x), zs = g.map(p => p.z);
    const ax = Math.max(...xs) - Math.min(...xs), az = Math.max(...zs) - Math.min(...zs);
    const vertical = g.length > 1 ? az >= ax : Math.abs(Math.cos(g[0].angulo)) >= Math.abs(Math.sin(g[0].angulo));
    return { l, vertical, cx: xs.reduce((a, b) => a + b, 0) / g.length, cz: zs.reduce((a, b) => a + b, 0) / g.length, min: (vertical ? Math.min(...zs) : Math.min(...xs)) - largura / 2, max: (vertical ? Math.max(...zs) : Math.max(...xs)) + largura / 2 };
  });
  // Seen from the entrance: lines running front to back are read left to right by x, lines running sideways by z.
  const vertical = dados.filter(d => d.vertical).length * 2 >= dados.length;
  const lado = (d: typeof dados[number]) => vertical ? d.cx : d.cz;
  const ordem = dados.filter(d => d.vertical === vertical).sort((a, b) => lado(a) - lado(b) || (vertical ? b.cz - a.cz : a.cx - b.cx));
  const pares: [typeof dados[number], typeof dados[number]][] = [], sozinhas: typeof dados = [];
  for (let i = 0; i < ordem.length; i++) {
    const a = ordem[i], b = ordem[i + 1];
    if (b && lado(b) - lado(a) >= vao && Math.min(a.max, b.max) - Math.max(a.min, b.min) > 0) { pares.push([a, b]); i++; } else sozinhas.push(a);
  }
  sozinhas.push(...dados.filter(d => d.vertical !== vertical));
  const modulos: Record<string, number> = {}, ruaLinha: Record<string, number> = {};
  const gravarLinha = (d: typeof dados[number], linha: number, rua: number) => { ordemFisica(c, d.l.racks).forEach((r, i) => { modulos[chave(r)] = linha * 1000 + i + 1; }); ruaLinha[linha] = rua; };
  pares.forEach(([esquerda, direita], i) => { gravarLinha(esquerda, 2 * i + 1, i + 1); gravarLinha(direita, 2 * i + 2, i + 1); });
  sozinhas.forEach((d, i) => gravarLinha(d, 2 * pares.length + i + 1, pares.length + i + 1));
  // Every rack now has its saved number: the creation-line renumbering no longer applies.
  const planta = { ...c.planta_modulos }, vagas = sequencia(c)?.vagas;
  delete planta[CHAVE_SEQUENCIA];
  if (vagas && Object.keys(vagas).length) planta[CHAVE_SEQUENCIA] = { x: 0, z: 0, angulo: 0, vagas };
  return gravar({ ...c, planta_modulos: planta }, { modulos, ruaLinha });
}
