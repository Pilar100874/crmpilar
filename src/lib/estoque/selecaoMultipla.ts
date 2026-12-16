import { adicionarPlacaRua, chavePlacaRua, placasRua, chaveVagaChao, modulosAtivos, congelarPlanta, moverModuloPlanta, moverVagaPlanta, POSICAO_CHAO_FIXA_INICIAL, proximaVagaChao, geometriaChaoTemporario, geometriaModulo, medidasModulo, medidasVagaChao, type ConfigSetor } from "./localizacoes";
import { adicionarLinhaChao, adicionarTextoChao, chaveLinhaChao, chaveTextoChao, larguraTextoChao, linhasChao, textosChao, type CorMarcacao } from "./marcacoesChao";

/** An object drawn in the storage plan: a rack/floor area (rua + módulo), a floor slot or a street sign the user placed. */
export type ObjetoPlanta = { tipo: "modulo"; rua: number; modulo: number } | { tipo: "vaga"; posicao: number } | { tipo: "placa"; id: number } | { tipo: "texto"; id: number } | { tipo: "linha"; id: number };
/** Signs and floor paint: free objects that hold no address, so nothing ever blocks moving or deleting them. */
export type ObjetoLivre = Extract<ObjetoPlanta, { id: number }>;
export const objetoLivre = (o: ObjetoPlanta): o is ObjetoLivre => o.tipo === "placa" || o.tipo === "texto" || o.tipo === "linha";
/** Size of a street sign in the plan, in metres (board width × thickness drawn). */
export const MEDIDA_PLACA_RUA = { largura: 1.8, profundidade: 0.5 };
const geometriaLivre = (c: ConfigSetor, o: ObjetoLivre) => { const p = c.planta_modulos?.[chaveObjeto(o)]; return { x: p?.x ?? 0, z: p?.z ?? 0, angulo: p?.angulo ?? 0 }; };
/** Width × depth of a free object in the plan, in metres. */
function medidasLivre(c: ConfigSetor, o: ObjetoLivre): [number, number] {
  if (o.tipo === "placa") return [MEDIDA_PLACA_RUA.largura, MEDIDA_PLACA_RUA.profundidade];
  if (o.tipo === "texto") { const t = textosChao(c).find(x => x.id === o.id); return t ? [larguraTextoChao(t), t.altura_cm / 100] : [1, 0.4]; }
  const l = linhasChao(c).find(x => x.id === o.id); return l ? [l.comprimento_cm / 100, l.espessura_cm / 100] : [3, 0.1];
}
export type Alinhamento = "esquerda" | "centro-h" | "direita" | "topo" | "centro-v" | "base";

/** Same key the occupancy guard uses, so a blocked object is recognised everywhere. */
export function chaveObjeto(o: ObjetoPlanta): string { return o.tipo === "texto" ? chaveTextoChao(o.id) : o.tipo === "linha" ? chaveLinhaChao(o.id) : chaveObjetoBase(o); }
const chaveObjetoBase = (o: Exclude<ObjetoPlanta, { tipo: "texto" | "linha" }>) => o.tipo === "placa" ? chavePlacaRua(o.id) : o.tipo === "vaga" ? chaveVagaChao(o.posicao) : `${o.rua}:${o.modulo}`;
export const mesmoObjeto = (a: ObjetoPlanta, b: ObjetoPlanta) => chaveObjeto(a) === chaveObjeto(b);
export const geometriaObjeto = (c: ConfigSetor, o: ObjetoPlanta) => objetoLivre(o) ? geometriaLivre(c, o) : o.tipo === "vaga" ? geometriaChaoTemporario(c, { posicao: o.posicao }) : geometriaModulo(c, o.rua, o.modulo);

/** Axis-aligned box of an object in the plan, taking its rotation into account. */
export function caixaObjeto(c: ConfigSetor, o: ObjetoPlanta) {
  const g = geometriaObjeto(c, o);
  const [w, h] = objetoLivre(o) ? medidasLivre(c, o) : o.tipo === "vaga" ? (m => [m.largura, m.profundidade])(medidasVagaChao(c, o.posicao)) : (m => [m.profundidade, m.largura])(medidasModulo(c));
  const cos = Math.abs(Math.cos(g.angulo)), sen = Math.abs(Math.sin(g.angulo));
  const mx = (w * cos + h * sen) / 2, mz = (w * sen + h * cos) / 2;
  return { x: g.x, z: g.z, angulo: g.angulo, minX: g.x - mx, maxX: g.x + mx, minZ: g.z - mz, maxZ: g.z + mz };
}

const cm = (v: number) => Math.round(v * 100) / 100;
function posicionar(c: ConfigSetor, o: ObjetoPlanta, x: number, z: number, angulo: number): ConfigSetor {
  if (![x, z, angulo].every(Number.isFinite)) return c;
  const chave = chaveObjeto(o);
  const extra = o.tipo === "vaga" ? (m => ({ largura_cm: Math.round(m.largura * 100), profundidade_cm: Math.round(m.profundidade * 100) }))(medidasVagaChao(c, o.posicao)) : {};
  return { ...c, planta_modulos: { ...c.planta_modulos, [chave]: { ...c.planta_modulos?.[chave], ...extra, x: cm(x), z: cm(z), angulo } } };
}
const livres = (lista: ObjetoPlanta[], ocupados: ReadonlySet<string>) => lista.filter(o => !ocupados.has(chaveObjeto(o)));

/** Adds the object to the selection, or takes it out when it is already there. */
export function alternarSelecao(lista: ObjetoPlanta[], o: ObjetoPlanta) {
  return lista.some(x => mesmoObjeto(x, o)) ? lista.filter(x => !mesmoObjeto(x, o)) : [...lista, o];
}
/** Objects whose centre lies inside the dragged rectangle. */
export function objetosNoRetangulo(c: ConfigSetor, objetos: ObjetoPlanta[], a: { x: number; z: number }, b: { x: number; z: number }) {
  const minX = Math.min(a.x, b.x), maxX = Math.max(a.x, b.x), minZ = Math.min(a.z, b.z), maxZ = Math.max(a.z, b.z);
  return objetos.filter(o => { const g = geometriaObjeto(c, o); return g.x >= minX && g.x <= maxX && g.z >= minZ && g.z <= maxZ; });
}
/** Moves the whole group by the same offset; objects holding products stay where they are. */
export function deslocarGrupo(c: ConfigSetor, lista: ObjetoPlanta[], dx: number, dz: number, ocupados: ReadonlySet<string> = new Set()) {
  if (!dx && !dz) return c;
  return livres(lista, ocupados).reduce((acc, o) => { const g = geometriaObjeto(c, o); return posicionar(acc, o, g.x + dx, g.z + dz, g.angulo); }, c);
}
/** Lines the group up by an edge or by the centre of the area it occupies. */
export function alinharGrupo(c: ConfigSetor, lista: ObjetoPlanta[], modo: Alinhamento, ocupados: ReadonlySet<string> = new Set()) {
  if (lista.length < 2) return c;
  const caixas = lista.map(o => caixaObjeto(c, o));
  const minX = Math.min(...caixas.map(b => b.minX)), maxX = Math.max(...caixas.map(b => b.maxX)), minZ = Math.min(...caixas.map(b => b.minZ)), maxZ = Math.max(...caixas.map(b => b.maxZ));
  return livres(lista, ocupados).reduce((acc, o) => {
    const b = caixaObjeto(c, o);
    const x = modo === "esquerda" ? minX + (b.x - b.minX) : modo === "direita" ? maxX - (b.maxX - b.x) : modo === "centro-h" ? (minX + maxX) / 2 : b.x;
    const z = modo === "topo" ? minZ + (b.z - b.minZ) : modo === "base" ? maxZ - (b.maxZ - b.z) : modo === "centro-v" ? (minZ + maxZ) / 2 : b.z;
    return posicionar(acc, o, x, z, b.angulo);
  }, c);
}
/** Leaves equal gaps between the objects, keeping the two at the ends in place. */
export function distribuirGrupo(c: ConfigSetor, lista: ObjetoPlanta[], eixo: "horizontal" | "vertical", ocupados: ReadonlySet<string> = new Set()) {
  if (lista.length < 3) return c;
  const h = eixo === "horizontal";
  const itens = lista.map(o => ({ o, b: caixaObjeto(c, o) })).sort((a, b) => h ? a.b.x - b.b.x : a.b.z - b.b.z);
  const tam = (b: ReturnType<typeof caixaObjeto>) => h ? b.maxX - b.minX : b.maxZ - b.minZ;
  const inicio = h ? itens[0].b.minX : itens[0].b.minZ, fim = h ? itens[itens.length - 1].b.maxX : itens[itens.length - 1].b.maxZ;
  const vao = (fim - inicio - itens.reduce((s, i) => s + tam(i.b), 0)) / (itens.length - 1);
  let cursor = inicio, acc = c;
  for (const { o, b } of itens) {
    const centro = cursor + tam(b) / 2; cursor += tam(b) + vao;
    if (ocupados.has(chaveObjeto(o))) continue;
    acc = posicionar(acc, o, h ? centro : b.x, h ? b.z : centro, b.angulo);
  }
  return acc;
}
/** Turns every free object of the group by the same angle, each around its own centre. */
export function girarGrupo(c: ConfigSetor, lista: ObjetoPlanta[], delta: number, ocupados: ReadonlySet<string> = new Set()) {
  return livres(lista, ocupados).reduce((acc, o) => { const g = geometriaObjeto(c, o); return posicionar(acc, o, g.x, g.z, g.angulo + delta); }, c);
}
/**
 * Takes the given objects out of the plan (the caller leaves out the occupied ones). Unsaved slots just leave the drawing;
 * saved slots and racks are marked as removed so saving deletes their empty addresses. The sector keeps at least one rack.
 */
export function excluirGrupo(c: ConfigSetor, lista: ObjetoPlanta[], vagasSalvas: readonly number[]) {
  const planta = { ...c.planta_modulos };
  let removidos = 0, restantes = modulosAtivos(c).length;
  for (const o of lista) {
    const g = geometriaObjeto(c, o), chave = chaveObjeto(o);
    if (objetoLivre(o)) delete planta[chave];
    else if (o.tipo === "vaga") {
      if (vagasSalvas.includes(o.posicao)) planta[chave] = { ...planta[chave], x: g.x, z: g.z, angulo: g.angulo, removido: true };
      else delete planta[chave];
    } else {
      if (planta[chave]?.removido || restantes <= 1) continue;
      planta[chave] = { x: g.x, z: g.z, angulo: g.angulo, removido: true }; restantes--;
    }
    removidos++;
  }
  if (!removidos) return { config: c, removidos: 0, mantidos: lista.length };
  return { config: { ...c, planta_modulos: planta }, removidos, mantidos: lista.length - removidos };
}

/** Snapshot of a copied object: what it is, where it was and its size, so pasting works even after the original moves. */
export type ObjetoCopiado = { tipo: "placa"; x: number; z: number; angulo: number; numero: number } | { tipo: "texto"; x: number; z: number; angulo: number; texto: string; altura_cm: number; cor: CorMarcacao } | { tipo: "linha"; x: number; z: number; angulo: number; comprimento_cm: number; espessura_cm: number; cor: CorMarcacao; tracejada: boolean } | { tipo: "modulo"; x: number; z: number; angulo: number } | { tipo: "vaga"; temporaria: boolean; x: number; z: number; angulo: number; largura_cm: number; profundidade_cm: number };
export function copiarGrupo(c: ConfigSetor, lista: ObjetoPlanta[]): ObjetoCopiado[] {
  return lista.map(o => {
    const g = geometriaObjeto(c, o);
    if (o.tipo === "placa") return { tipo: "placa", x: g.x, z: g.z, angulo: g.angulo, numero: placasRua(c).find(p => p.id === o.id)?.numero ?? 1 };
    if (o.tipo === "texto") { const t = textosChao(c).find(x => x.id === o.id); return { tipo: "texto", x: g.x, z: g.z, angulo: g.angulo, texto: t?.texto ?? "", altura_cm: t?.altura_cm ?? 40, cor: t?.cor ?? "amarela" }; }
    if (o.tipo === "linha") { const l = linhasChao(c).find(x => x.id === o.id); return { tipo: "linha", x: g.x, z: g.z, angulo: g.angulo, comprimento_cm: l?.comprimento_cm ?? 300, espessura_cm: l?.espessura_cm ?? 10, cor: l?.cor ?? "amarela", tracejada: !!l?.tracejada }; }
    if (o.tipo === "modulo") return { tipo: "modulo", x: g.x, z: g.z, angulo: g.angulo };
    const m = medidasVagaChao(c, o.posicao);
    return { tipo: "vaga", temporaria: o.posicao < POSICAO_CHAO_FIXA_INICIAL, x: g.x, z: g.z, angulo: g.angulo, largura_cm: Math.round(m.largura * 100), profundidade_cm: Math.round(m.profundidade * 100) };
  });
}
/**
 * Pastes the copies shifted by (dx, dz). Floor slots take the next free number of their kind.
 * Racks belong to the sector grid, so a pasted rack adds a new module column (one module per rua);
 * the copies fill the new column and any module left over stays at its default place.
 */
export function colarGrupo(c: ConfigSetor, copiados: ObjetoCopiado[], opcoes: { vagasSalvas: readonly number[]; congelar: boolean; dx: number; dz: number; limiteModulos?: number; limiteEnderecos?: number }) {
  const { vagasSalvas, congelar, dx, dz, limiteModulos = 30, limiteEnderecos = 2000 } = opcoes;
  const novos: ObjetoPlanta[] = [];
  let acc = c, semEspaco = 0, modulosExtras = 0;
  const racks = copiados.filter(o => o.tipo === "modulo");
  if (racks.length) {
    let colunas = Math.ceil(racks.length / c.ruas);
    while (colunas > 0 && (c.modulos + colunas > limiteModulos || c.ruas * (c.modulos + colunas) * c.niveis * c.posicoes > limiteEnderecos)) colunas--;
    const cabem = Math.min(racks.length, colunas * c.ruas);
    semEspaco += racks.length - cabem;
    if (colunas) {
      // Existing modules keep their place when the grid grows.
      acc = { ...(congelar ? congelarPlanta(c, vagasSalvas) : c), modulos: c.modulos + colunas };
      racks.slice(0, cabem).forEach((o, i) => {
        const rua = c.ruas - (i % c.ruas), modulo = c.modulos + 1 + Math.floor(i / c.ruas);
        acc = moverModuloPlanta(acc, rua, modulo, o.x + dx, o.z + dz, o.angulo);
        novos.push({ tipo: "modulo", rua, modulo });
      });
      modulosExtras = colunas * c.ruas - cabem;
    }
  }
  for (const o of copiados) {
    if (o.tipo === "placa") { const r = adicionarPlacaRua(acc, o.x + dx, o.z + dz, o.angulo, o.numero); if (r) { acc = r.config; novos.push({ tipo: "placa", id: r.id }); } else semEspaco++; continue; }
    if (o.tipo === "texto" || o.tipo === "linha") {
      const r = o.tipo === "texto" ? adicionarTextoChao(acc, o.x + dx, o.z + dz, o) : adicionarLinhaChao(acc, o.x + dx, o.z + dz, o);
      if (r) { acc = r.config; novos.push({ tipo: o.tipo, id: r.id }); } else semEspaco++;
      continue;
    }
    if (o.tipo !== "vaga") continue;
    const posicao = proximaVagaChao(acc, [...vagasSalvas], o.temporaria);
    if (!posicao) { semEspaco++; continue; }
    acc = moverVagaPlanta(acc, posicao, o.x + dx, o.z + dz, o.angulo, { largura_cm: o.largura_cm, profundidade_cm: o.profundidade_cm });
    novos.push({ tipo: "vaga", posicao });
  }
  return { config: acc, novos, semEspaco, modulosExtras };
}
