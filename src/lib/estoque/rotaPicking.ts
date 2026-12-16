/**
 * Walking routes on a sector plan that go around racks and floor slots instead of through them. Pure geometry:
 * the plan becomes a grid of walkable cells and every leg is the shortest walk over it, straightened where the way is clear.
 */
import { POSICAO_CHAO_INICIAL, geometriaChaoTemporario, geometriaModulo, medidasModulo, medidasVagaChao, modulosAtivos, setorNoChao, vagaRemovida, vagasChaoPlanta, type ConfigSetor } from "./localizacoes";

export interface PontoPlanta { x: number; z: number }
/** A rectangle nobody walks over: centre, half sizes along its own axes and rotation (same convention as the 3D scene). */
export interface Obstaculo extends PontoPlanta { meiaLargura: number; meiaProfundidade: number; angulo: number; /** Racks are reached only by their long faces (the aisle sides), never by the end frames. */ soLaterais?: boolean }
export interface Navegador {
  /** Where a person stands to reach a point that lies inside a rack or a floor slot. */
  acesso(p: PontoPlanta): PontoPlanta;
  /** Metres walked between two walkable points, going around the obstacles. */
  distancia(a: PontoPlanta, b: PontoPlanta): number;
  /** The walk between two walkable points, corner by corner. */
  caminho(a: PontoPlanta, b: PontoPlanta): PontoPlanta[];
}

/** Room kept between the walk and any rack or slot edge, and how far in front of a face the picker stands. */
export const FOLGA_ROTA = 0.3, RECUO_ACESSO = 0.6;
const CELULA_MINIMA = 0.25, LIMITE_CELULAS = 80000, MARGEM = 3;

const local = (o: Obstaculo, p: PontoPlanta) => { const dx = p.x - o.x, dz = p.z - o.z, c = Math.cos(o.angulo), s = Math.sin(o.angulo); return { lx: dx * c - dz * s, lz: dx * s + dz * c }; };
const mundo = (o: Obstaculo, lx: number, lz: number): PontoPlanta => { const c = Math.cos(o.angulo), s = Math.sin(o.angulo); return { x: o.x + lx * c + lz * s, z: o.z - lx * s + lz * c }; };
/** Whether a point lies on the obstacle, optionally grown by `folga` on every side. */
export function dentroDoObstaculo(o: Obstaculo, p: PontoPlanta, folga = 0) {
  const { lx, lz } = local(o, p);
  return Math.abs(lx) <= o.meiaLargura + folga && Math.abs(lz) <= o.meiaProfundidade + folga;
}

/** Racks and floor slots of a sector as obstacles. `vagasSalvas` are saved floor slot positions not drawn in the plan yet. */
export function obstaculosDoSetor(c: ConfigSetor, vagasSalvas: readonly number[] = []): Obstaculo[] {
  const m = medidasModulo(c), chao = setorNoChao(c);
  const lista: Obstaculo[] = modulosAtivos(c).map(({ rua, modulo }) => {
    const g = geometriaModulo(c, rua, modulo);
    return { x: g.x, z: g.z, angulo: g.angulo, meiaLargura: (chao ? m.largura : m.profundidade) / 2, meiaProfundidade: (chao ? m.profundidade : m.largura) / 2, soLaterais: !chao };
  });
  const posicoes = new Set([...vagasChaoPlanta(c), ...vagasSalvas.filter(p => p >= POSICAO_CHAO_INICIAL && !vagaRemovida(c, p))]);
  for (const posicao of posicoes) {
    const g = geometriaChaoTemporario(c, { posicao }), v = medidasVagaChao(c, posicao);
    lista.push({ x: g.x, z: g.z, angulo: g.angulo, meiaLargura: v.largura / 2, meiaProfundidade: v.profundidade / 2 });
  }
  return lista;
}

/** Builds the walkable grid of a plan. `pontos` (entrance, addresses, slots) only make sure the grid covers them. */
export function criarNavegador(obstaculos: Obstaculo[], pontos: PontoPlanta[] = []): Navegador {
  const cantos = obstaculos.flatMap(o => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => mundo(o, a * o.meiaLargura, b * o.meiaProfundidade)));
  const todos = [...cantos, ...pontos];
  if (!todos.length) todos.push({ x: 0, z: 0 });
  const minX = Math.min(...todos.map(p => p.x)) - MARGEM, maxX = Math.max(...todos.map(p => p.x)) + MARGEM;
  const minZ = Math.min(...todos.map(p => p.z)) - MARGEM, maxZ = Math.max(...todos.map(p => p.z)) + MARGEM;
  const celula = Math.max(CELULA_MINIMA, Math.sqrt(((maxX - minX) * (maxZ - minZ)) / LIMITE_CELULAS));
  const colunas = Math.max(1, Math.ceil((maxX - minX) / celula)), linhas = Math.max(1, Math.ceil((maxZ - minZ) / celula));
  const bloqueada = new Uint8Array(colunas * linhas);
  const centro = (i: number): PontoPlanta => ({ x: minX + ((i % colunas) + 0.5) * celula, z: minZ + (Math.floor(i / colunas) + 0.5) * celula });
  const limitar = (v: number, max: number) => Math.min(max - 1, Math.max(0, v));
  const indice = (p: PontoPlanta) => limitar(Math.floor((p.z - minZ) / celula), linhas) * colunas + limitar(Math.floor((p.x - minX) / celula), colunas);
  for (const o of obstaculos) {
    const raio = Math.hypot(o.meiaLargura, o.meiaProfundidade) + FOLGA_ROTA;
    const c0 = limitar(Math.floor((o.x - raio - minX) / celula), colunas), c1 = limitar(Math.floor((o.x + raio - minX) / celula), colunas);
    const l0 = limitar(Math.floor((o.z - raio - minZ) / celula), linhas), l1 = limitar(Math.floor((o.z + raio - minZ) / celula), linhas);
    for (let l = l0; l <= l1; l++) for (let c = c0; c <= c1; c++) { const i = l * colunas + c; if (!bloqueada[i] && dentroDoObstaculo(o, centro(i), FOLGA_ROTA)) bloqueada[i] = 1; }
  }
  const livre = (p: PontoPlanta) => p.x >= minX && p.x <= maxX && p.z >= minZ && p.z <= maxZ && !bloqueada[indice(p)];
  /** Closest walkable cell centre, for points that fall on an obstacle with no clear face. */
  const livreMaisProximo = (p: PontoPlanta): PontoPlanta => {
    if (livre(p)) return p;
    let melhor = -1, menor = Infinity;
    for (let i = 0; i < bloqueada.length; i++) if (!bloqueada[i]) { const c = centro(i), d = (c.x - p.x) ** 2 + (c.z - p.z) ** 2; if (d < menor) { menor = d; melhor = i; } }
    return melhor < 0 ? p : centro(melhor);
  };

  const VIZINHOS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]] as const;
  const campos = new Map<number, Float64Array>();
  /** Walking distance from one cell to every other (Dijkstra with a binary heap); diagonals never cut a corner. */
  const campo = (origem: number) => {
    const pronto = campos.get(origem); if (pronto) return pronto;
    const dist = new Float64Array(bloqueada.length).fill(Infinity);
    const fila: number[] = [origem], custo: number[] = [0];
    dist[origem] = 0;
    const subir = (i: number) => { while (i > 0) { const pai = (i - 1) >> 1; if (custo[pai] <= custo[i]) break; [custo[pai], custo[i]] = [custo[i], custo[pai]]; [fila[pai], fila[i]] = [fila[i], fila[pai]]; i = pai; } };
    const descer = (i: number) => { for (;;) { const a = 2 * i + 1, b = a + 1; let m = i; if (a < fila.length && custo[a] < custo[m]) m = a; if (b < fila.length && custo[b] < custo[m]) m = b; if (m === i) break; [custo[m], custo[i]] = [custo[i], custo[m]]; [fila[m], fila[i]] = [fila[i], fila[m]]; i = m; } };
    while (fila.length) {
      const atual = fila[0], d = custo[0], ultimo = fila.pop()!, ultimoCusto = custo.pop()!;
      if (fila.length) { fila[0] = ultimo; custo[0] = ultimoCusto; descer(0); }
      if (d > dist[atual]) continue;
      const c = atual % colunas, l = Math.floor(atual / colunas);
      for (const [dc, dl, peso] of VIZINHOS) {
        const nc = c + dc, nl = l + dl;
        if (nc < 0 || nl < 0 || nc >= colunas || nl >= linhas) continue;
        const n = nl * colunas + nc;
        if (bloqueada[n] || (dc && dl && (bloqueada[l * colunas + nc] || bloqueada[nl * colunas + c]))) continue;
        const novo = d + peso * celula;
        if (novo < dist[n]) { dist[n] = novo; fila.push(n); custo.push(novo); subir(fila.length - 1); }
      }
    }
    campos.set(origem, dist);
    return dist;
  };
  /** Whether the straight line between two points stays on walkable cells. */
  const visivel = (a: PontoPlanta, b: PontoPlanta) => {
    const passos = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (celula / 3)));
    for (let i = 0; i <= passos; i++) if (!livre({ x: a.x + ((b.x - a.x) * i) / passos, z: a.z + ((b.z - a.z) * i) / passos })) return false;
    return true;
  };
  const reto = (a: PontoPlanta, b: PontoPlanta) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);

  function caminho(a: PontoPlanta, b: PontoPlanta): PontoPlanta[] {
    const ia = indice(a), ib = indice(b), dist = campo(ia);
    // No way around (closed area): keep the direct line rather than drawing nothing.
    if (!Number.isFinite(dist[ib])) return [a, b];
    const volta: PontoPlanta[] = [b];
    let atual = ib;
    while (atual !== ia) {
      const c = atual % colunas, l = Math.floor(atual / colunas);
      let proximo = -1, menor = dist[atual];
      for (const [dc, dl] of VIZINHOS) {
        const nc = c + dc, nl = l + dl;
        if (nc < 0 || nl < 0 || nc >= colunas || nl >= linhas) continue;
        const n = nl * colunas + nc;
        if (bloqueada[n] || (dc && dl && (bloqueada[l * colunas + nc] || bloqueada[nl * colunas + c]))) continue;
        if (dist[n] < menor) { menor = dist[n]; proximo = n; }
      }
      if (proximo < 0) break;
      atual = proximo; volta.push(atual === ia ? a : centro(atual));
    }
    const ida = volta.reverse();
    // Straightens the stair-shaped grid walk: keeps only the corners where the next point is no longer in sight.
    const limpo: PontoPlanta[] = [ida[0]];
    let ancora = 0;
    while (ancora < ida.length - 1) {
      let alvo = ida.length - 1;
      while (alvo > ancora + 1 && !visivel(ida[ancora], ida[alvo])) alvo--;
      limpo.push(ida[alvo]); ancora = alvo;
    }
    return limpo;
  }
  const comprimento = (pontos: PontoPlanta[]) => pontos.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - pontos[i].x, p.z - pontos[i].z), 0);
  const medidas = new Map<string, number>();

  return {
    acesso(p) {
      const o = obstaculos.find(x => dentroDoObstaculo(x, p));
      if (!o) return livreMaisProximo(p);
      const { lx, lz } = local(o, p), fora = FOLGA_ROTA + RECUO_ACESSO;
      const candidatos = [mundo(o, o.meiaLargura + fora, lz), mundo(o, -o.meiaLargura - fora, lz),
        ...(o.soLaterais ? [] : [mundo(o, lx, o.meiaProfundidade + fora), mundo(o, lx, -o.meiaProfundidade - fora)])].filter(livre);
      if (!candidatos.length) return livreMaisProximo(p);
      return candidatos.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    },
    distancia(a, b) {
      const ia = indice(a), ib = indice(b);
      if (ia === ib) return Math.hypot(a.x - b.x, a.z - b.z);
      const chave = ia < ib ? `${ia}:${ib}` : `${ib}:${ia}`;
      let valor = medidas.get(chave);
      if (valor === undefined) {
        valor = Number.isFinite(campo(ia)[ib]) ? comprimento(ia < ib ? caminho(a, b) : caminho(b, a)) : reto(a, b);
        medidas.set(chave, valor);
      }
      return valor;
    },
    caminho,
  };
}
