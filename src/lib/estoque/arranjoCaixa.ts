/** Simulated arrangement of product units inside a package: where each unit sits, what stays out and which package fits best. Pure and deterministic; it is a packing aid, never a rule that blocks a volume. */
export const MAX_UNIDADES_SIMULADAS = 120;
/** Share of a unit's base that must rest on the floor or on units below it. */
const APOIO_MINIMO = 0.6;
const EPS = 1e-6;

export interface MedidasProduto { comprimento: number; largura: number; altura: number; pesoKg: number; /** May lie on any face; otherwise it only turns on the floor. */ podeTombar: boolean; aceitaEmCima: boolean; /** null = no limit. */ pesoMaxEmCima: number | null }
export interface ItemArranjo { produtoId: string; quantidade: number; medidas: MedidasProduto | null }
export interface CaixaInterna { comprimento_cm: number; largura_cm: number; altura_cm: number }
/** Position of the corner nearest the origin and the size along each axis, in cm (x = length, y = width, z = up). */
export interface UnidadeColocada { produtoId: string; x: number; y: number; z: number; cx: number; cy: number; cz: number }
export interface ArranjoCaixa { colocadas: UnidadeColocada[]; /** Units per product that did not fit. */ fora: Record<string, number>; /** Products without measures or sold by weight/length: not simulated. */ semMedida: string[]; /** Share of the package volume taken by the placed units, 0..1. */ ocupacao: number; /** Units per product beyond MAX_UNIDADES_SIMULADAS: not simulated, so neither placed nor counted as left out. */ naoSimuladas: Record<string, number>; limite: boolean }

const positivo = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };
/** Measures of one unit from the product register (cm, kg); a cylinder takes its bounding box standing up. */
export function medidasDoProduto(p: { formato_geometrico?: string | null; comprimento?: unknown; largura?: unknown; altura?: unknown; diametro?: unknown; peso_unitario?: unknown; permite_girar_qualquer_angulo?: boolean | null; permite_empilhamento_acima?: boolean | null; peso_maximo_empilhamento_kg?: unknown }): MedidasProduto | null {
  const cilindro = p.formato_geometrico === "cilindrico", altura = positivo(p.altura);
  const comprimento = cilindro ? positivo(p.diametro) : positivo(p.comprimento), largura = cilindro ? positivo(p.diametro) : positivo(p.largura);
  if (!comprimento || !largura || !altura) return null;
  const limite = p.peso_maximo_empilhamento_kg == null ? null : Number(p.peso_maximo_empilhamento_kg);
  return { comprimento, largura, altura, pesoKg: positivo(p.peso_unitario), podeTombar: !!p.permite_girar_qualquer_angulo, aceitaEmCima: !!p.permite_empilhamento_acima, pesoMaxEmCima: limite != null && Number.isFinite(limite) && limite >= 0 ? limite : null };
}

function orientacoes(m: MedidasProduto): [number, number, number][] {
  const { comprimento: c, largura: l, altura: a } = m;
  const todas: [number, number, number][] = m.podeTombar ? [[c, l, a], [l, c, a], [c, a, l], [a, c, l], [l, a, c], [a, l, c]] : [[c, l, a], [l, c, a]];
  return todas.filter((o, i) => todas.findIndex(x => x[0] === o[0] && x[1] === o[1] && x[2] === o[2]) === i);
}
const sobreposicao = (a0: number, a1: number, b0: number, b1: number) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

/** Places the units bottom-up, back to front, biggest first; units that take nothing on top go last so they end on top. */
export function arranjarNaCaixa(caixa: CaixaInterna, itens: ItemArranjo[]): ArranjoCaixa {
  const C = caixa.comprimento_cm, L = caixa.largura_cm, A = caixa.altura_cm;
  const semMedida: string[] = [], fora: Record<string, number> = {}, naoSimuladas: Record<string, number> = {};
  const unidades: { produtoId: string; m: MedidasProduto }[] = [];
  let limite = false;
  for (const i of itens) {
    if (!(i.quantidade > 0)) continue;
    if (!i.medidas || Math.abs(i.quantidade - Math.round(i.quantidade)) > EPS) { if (!semMedida.includes(i.produtoId)) semMedida.push(i.produtoId); continue; }
    for (let n = 0; n < Math.round(i.quantidade); n++) {
      if (unidades.length >= MAX_UNIDADES_SIMULADAS) { limite = true; naoSimuladas[i.produtoId] = (naoSimuladas[i.produtoId] ?? 0) + 1; continue; }
      unidades.push({ produtoId: i.produtoId, m: i.medidas });
    }
  }
  const volume = (m: MedidasProduto) => m.comprimento * m.largura * m.altura;
  unidades.sort((a, b) => Number(!a.m.aceitaEmCima) - Number(!b.m.aceitaEmCima) || volume(b.m) - volume(a.m) || b.m.pesoKg - a.m.pesoKg || a.produtoId.localeCompare(b.produtoId));

  const postas: (UnidadeColocada & { m: MedidasProduto; emCima: number; apoios: number[] })[] = [];
  /** Every unit that carries the given ones, down to the floor. */
  const abaixo = (diretos: number[]) => { const todos = new Set<number>(), fila = [...diretos]; while (fila.length) { const n = fila.pop()!; if (!todos.has(n)) { todos.add(n); fila.push(...postas[n].apoios); } } return todos; };
  let pontos: [number, number, number][] = [[0, 0, 0]];
  for (const u of unidades) {
    let melhor: { p: [number, number, number]; o: [number, number, number]; apoios: number[] } | null = null;
    for (const p of pontos) for (const o of orientacoes(u.m)) {
      const [x, y, z] = p, [cx, cy, cz] = o;
      if (x + cx > C + EPS || y + cy > L + EPS || z + cz > A + EPS) continue;
      if (postas.some(q => sobreposicao(x, x + cx, q.x, q.x + q.cx) > EPS && sobreposicao(y, y + cy, q.y, q.y + q.cy) > EPS && sobreposicao(z, z + cz, q.z, q.z + q.cz) > EPS)) continue;
      const apoios: number[] = [];
      if (z > EPS) {
        let area = 0, pode = true;
        postas.forEach((q, n) => {
          if (Math.abs(q.z + q.cz - z) > EPS) return;
          const a = sobreposicao(x, x + cx, q.x, q.x + q.cx) * sobreposicao(y, y + cy, q.y, q.y + q.cy);
          if (a <= EPS) return;
          if (!q.m.aceitaEmCima) pode = false;
          area += a; apoios.push(n);
        });
        if (!pode || area < cx * cy * APOIO_MINIMO - EPS) continue;
        // The weight goes down the whole pile, not only to the unit right below.
        if ([...abaixo(apoios)].some(n => postas[n].m.pesoMaxEmCima != null && postas[n].emCima + u.m.pesoKg > postas[n].m.pesoMaxEmCima! + EPS)) continue;
      }
      if (!melhor || z < melhor.p[2] - EPS || (Math.abs(z - melhor.p[2]) <= EPS && (y < melhor.p[1] - EPS || (Math.abs(y - melhor.p[1]) <= EPS && x < melhor.p[0] - EPS)))) melhor = { p, o, apoios };
    }
    if (!melhor) { fora[u.produtoId] = (fora[u.produtoId] ?? 0) + 1; continue; }
    const [x, y, z] = melhor.p, [cx, cy, cz] = melhor.o;
    abaixo(melhor.apoios).forEach(n => { postas[n].emCima += u.m.pesoKg; });
    postas.push({ produtoId: u.produtoId, x, y, z, cx, cy, cz, m: u.m, emCima: 0, apoios: melhor.apoios });
    pontos = pontos.filter(q => q !== melhor!.p);
    for (const novo of [[x + cx, y, z], [x, y + cy, z], [x, y, z + cz]] as [number, number, number][])
      if (novo[0] < C - EPS && novo[1] < L - EPS && novo[2] < A - EPS && !pontos.some(q => q[0] === novo[0] && q[1] === novo[1] && q[2] === novo[2])) pontos.push(novo);
  }
  const usado = postas.reduce((s, q) => s + q.cx * q.cy * q.cz, 0), total = C * L * A;
  return { colocadas: postas.map(({ m: _m, emCima: _e, apoios: _a, ...u }) => u), fora, semMedida, naoSimuladas, ocupacao: total > 0 ? Math.min(1, usado / total) : 0, limite };
}
export const cabeTudo = (a: ArranjoCaixa) => Object.keys(a.fora).length === 0 && a.semMedida.length === 0 && !a.limite;

/** Smallest package in which everything fits; when none takes it all, the one that leaves the fewest units out. null without packages or without anything to simulate. */
export function sugerirEmbalagem<E extends CaixaInterna>(embalagens: E[], itens: ItemArranjo[]): { embalagem: E; arranjo: ArranjoCaixa; /** Every simulated unit fits. */ cabeTudo: boolean; /** Products the simulation could not consider. */ foraDaSimulacao: string[] } | null {
  const simulaveis = itens.filter(i => i.quantidade > 0 && i.medidas && Math.abs(i.quantidade - Math.round(i.quantidade)) <= EPS);
  if (!embalagens.length || !simulaveis.length) return null;
  const foraDaSimulacao = itens.filter(i => i.quantidade > 0 && !simulaveis.includes(i)).map(i => i.produtoId);
  const litros = (e: CaixaInterna) => e.comprimento_cm * e.largura_cm * e.altura_cm;
  let melhor: { embalagem: E; arranjo: ArranjoCaixa; faltam: number } | null = null;
  for (const embalagem of [...embalagens].sort((a, b) => litros(a) - litros(b))) {
    const arranjo = arranjarNaCaixa(embalagem, simulaveis), faltam = Object.values(arranjo.fora).reduce((s, n) => s + n, 0);
    if (!faltam) return { embalagem, arranjo, cabeTudo: true, foraDaSimulacao };
    if (!melhor || faltam < melhor.faltam) melhor = { embalagem, arranjo, faltam };
  }
  return melhor && { embalagem: melhor.embalagem, arranjo: melhor.arranjo, cabeTudo: false, foraDaSimulacao };
}
