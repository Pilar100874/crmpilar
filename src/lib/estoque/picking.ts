/**
 * Picking plan for one or several orders: which address to take each product from, the shortest walk through
 * those addresses and the picking slot each order is put in. Pure: reading and writing stay with the caller.
 */
import { criarNavegador, type Navegador, type Obstaculo } from "./rotaPicking";

export interface Ponto { x: number; z: number }
export interface ItemPedidoPicking { produtoId: string; nome: string; codigo: string | null; unidade: string | null; quantidade: number; /** Asked by the customer, when picking changed the quantity. */ original?: number | null; /** The product may only be picked after its code was read. */ exigeLeitura?: boolean; /** Codes that identify the product when read. */ codigos?: string[]; foto?: string | null; /** Made in-house: a shortage shows when production should end. */ produzido?: boolean }
export interface PedidoPicking { id: string; rotulo: string; itens: ItemPedidoPicking[] }
/** What was already collected for an order, so a resumed picking only asks for the rest. */
export interface ColetaFeita { pedidoId: string; produtoId: string; quantidade: number }
/** A product stored in an address, with the address position on its sector plan. */
export interface EstoqueEndereco extends Ponto { localizacaoId: string; setorId: string; setor: string; codigo: string; produtoId: string; quantidade: number }
export interface VagaSeparacao extends Ponto { id: string; setorId: string; setor: string; codigo: string; /** Empty and not reserved by an order in picking. */ livre: boolean }
export interface LinhaColeta { pedidoId: string; produtoId: string; quantidade: number }
export interface ParadaPicking extends Ponto { localizacaoId: string; setorId: string; setor: string; codigo: string; linhas: LinhaColeta[] }
export interface FaltaPicking { pedidoId: string; produtoId: string; quantidade: number }

const EPS = 1e-6;
const arredondar = (n: number) => Math.round(n * 1e6) / 1e6;
/** Walking distance between two points of a plan: along aisles, never through racks. */
export const distancia = (a: Ponto, b: Ponto) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
const comparar = (a: number, b: number) => a === b ? 0 : a < b ? -1 : 1;
const ordemCodigo = (a: { setor: string; codigo: string }, b: { setor: string; codigo: string }) => a.setor.localeCompare(b.setor, "pt-BR") || a.codigo.localeCompare(b.codigo, "pt-BR", { numeric: true });

/** Letter shown beside every item so the picker knows which order it belongs to (A, B ... Z, AA). */
export function letraPedido(indice: number) {
  let texto = "", n = indice;
  do { texto = String.fromCharCode(65 + (n % 26)) + texto; n = Math.floor(n / 26) - 1; } while (n >= 0);
  return texto;
}

/** What each order still needs of each product: asked minus already collected, never negative. */
export function necessidades(pedidos: PedidoPicking[], coletas: ColetaFeita[]): FaltaPicking[] {
  const lista: FaltaPicking[] = [];
  for (const pedido of pedidos) {
    const porProduto = new Map<string, number>();
    for (const item of pedido.itens) if (item.quantidade > 0) porProduto.set(item.produtoId, (porProduto.get(item.produtoId) ?? 0) + item.quantidade);
    for (const [produtoId, pedida] of porProduto) {
      const coletada = coletas.filter(c => c.pedidoId === pedido.id && c.produtoId === produtoId).reduce((s, c) => s + c.quantidade, 0);
      const resta = arredondar(pedida - coletada);
      if (resta > EPS) lista.push({ pedidoId: pedido.id, produtoId, quantidade: resta });
    }
  }
  return lista;
}

/**
 * Chooses the addresses to pick from. One address that covers a product alone is preferred (the closest to the stops
 * already chosen); otherwise the fullest ones, so the walk has as few stops as possible. Orders share a stop.
 */
export function alocarColetas(pedidos: PedidoPicking[], coletas: ColetaFeita[], estoque: EstoqueEndereco[]): { paradas: ParadaPicking[]; faltas: FaltaPicking[] } {
  const pendentes = necessidades(pedidos, coletas);
  const paradas = new Map<string, ParadaPicking>();
  const faltas: FaltaPicking[] = [];
  const produtos = [...new Set(pendentes.map(p => p.produtoId))];
  const candidatos = (produtoId: string) => estoque.filter(e => e.produtoId === produtoId && e.quantidade > EPS);
  // Products with fewer addresses choose first: their stops are fixed, the others gather around them.
  produtos.sort((a, b) => candidatos(a).length - candidatos(b).length || a.localeCompare(b));
  const proximidade = (e: EstoqueEndereco) => {
    let menor = Infinity;
    for (const p of paradas.values()) if (p.setorId === e.setorId) menor = Math.min(menor, distancia(p, e));
    return menor;
  };
  for (const produtoId of produtos) {
    const linhas = pendentes.filter(p => p.produtoId === produtoId).map(p => ({ ...p }));
    let demanda = arredondar(linhas.reduce((s, l) => s + l.quantidade, 0));
    const livres = candidatos(produtoId).map(e => ({ ...e }));
    while (demanda > EPS && livres.length) {
      const cobrem = livres.filter(e => e.quantidade + EPS >= demanda);
      const escolhido = (cobrem.length ? cobrem : livres).sort((a, b) =>
        (cobrem.length ? 0 : b.quantidade - a.quantidade) || comparar(proximidade(a), proximidade(b)) || ordemCodigo(a, b))[0];
      livres.splice(livres.indexOf(escolhido), 1);
      let disponivel = Math.min(escolhido.quantidade, demanda);
      demanda = arredondar(demanda - disponivel);
      const parada = paradas.get(escolhido.localizacaoId) ?? { localizacaoId: escolhido.localizacaoId, setorId: escolhido.setorId, setor: escolhido.setor, codigo: escolhido.codigo, x: escolhido.x, z: escolhido.z, linhas: [] };
      paradas.set(escolhido.localizacaoId, parada);
      for (const linha of linhas) {
        if (disponivel <= EPS) break;
        const usar = Math.min(linha.quantidade, disponivel);
        if (usar <= EPS) continue;
        parada.linhas.push({ pedidoId: linha.pedidoId, produtoId, quantidade: arredondar(usar) });
        linha.quantidade = arredondar(linha.quantidade - usar); disponivel = arredondar(disponivel - usar);
      }
    }
    for (const linha of linhas) if (linha.quantidade > EPS) faltas.push({ pedidoId: linha.pedidoId, produtoId, quantidade: linha.quantidade });
  }
  return { paradas: [...paradas.values()], faltas };
}

/** Shortest walk found from `inicio` through every point, ending at `fim` when given: nearest neighbour improved by 2-opt. `medir` is the walking distance between two points. */
export function ordenarPontos<T extends Ponto>(pontos: T[], inicio?: Ponto, fim?: Ponto, medir: (a: Ponto, b: Ponto) => number = distancia): { ordem: T[]; distancia: number } {
  const distancia = medir;
  const comprimento = (caminho: Ponto[]) => caminho.slice(1).reduce((s, p, i) => s + medir(caminho[i], p), 0);
  if (!pontos.length) return { ordem: [], distancia: 0 };
  const restantes = [...pontos], ordem: T[] = [];
  let atual: Ponto = inicio ?? restantes[0];
  while (restantes.length) {
    let melhor = 0;
    for (let i = 1; i < restantes.length; i++) if (distancia(atual, restantes[i]) < distancia(atual, restantes[melhor]) - EPS) melhor = i;
    atual = restantes[melhor]; ordem.push(...restantes.splice(melhor, 1));
  }
  const total = (lista: T[]) => comprimento([...(inicio ? [inicio] : []), ...lista, ...(fim ? [fim] : [])]);
  let melhorou = true, voltas = 0;
  while (melhorou && voltas++ < 50) {
    melhorou = false;
    for (let i = 0; i < ordem.length - 1; i++) for (let j = i + 1; j < ordem.length; j++) {
      const tentativa = [...ordem.slice(0, i), ...ordem.slice(i, j + 1).reverse(), ...ordem.slice(j + 1)];
      if (total(tentativa) < total(ordem) - EPS) { ordem.splice(0, ordem.length, ...tentativa); melhorou = true; }
    }
  }
  return { ordem, distancia: total(ordem) };
}

/** Where a picker enters a sector: in front of its plan (the end the map faces), centred. */
export function pontoEntrada(pontos: Ponto[]): Ponto | undefined {
  if (!pontos.length) return undefined;
  return { x: pontos.reduce((s, p) => s + p.x, 0) / pontos.length, z: Math.max(...pontos.map(p => p.z)) + 3 };
}

/** Free picking slots for an order, the closest to where its material is collected first (same sector before the others). */
export function vagasPorProximidade(vagas: VagaSeparacao[], coletas: (Ponto & { setorId: string })[], setorAberto?: string): VagaSeparacao[] {
  const proximidade = (v: VagaSeparacao) => {
    const noSetor = coletas.filter(c => c.setorId === v.setorId);
    if (!noSetor.length) return Infinity;
    return distancia(v, { x: noSetor.reduce((t, c) => t + c.x, 0) / noSetor.length, z: noSetor.reduce((t, c) => t + c.z, 0) / noSetor.length });
  };
  return vagas.filter(v => v.livre).sort((a, b) => comparar(proximidade(a), proximidade(b)) || Number(b.setorId === setorAberto) - Number(a.setorId === setorAberto) || ordemCodigo(a, b));
}

/** An order has one picking slot in each sector it is picked from: the material never crosses sectors. */
export interface ParVaga { pedidoId: string; setorId: string }
export const chaveVaga = (pedidoId: string, setorId: string) => `${pedidoId}|${setorId}`;
/** Every order × sector the stops pick from, in walking order. */
export function paresDeVaga(paradas: Pick<ParadaPicking, "setorId" | "linhas">[]): ParVaga[] {
  const vistos = new Set<string>(), pares: ParVaga[] = [];
  for (const p of paradas) for (const l of p.linhas) {
    const k = chaveVaga(l.pedidoId, p.setorId);
    if (!vistos.has(k)) { vistos.add(k); pares.push({ pedidoId: l.pedidoId, setorId: p.setorId }); }
  }
  return pares;
}

/**
 * The picking slot of each order in each sector (keys from chaveVaga): the one already reserved for it there, then the one
 * the user chose (while it is free), otherwise the free slot of that sector closest to where the order's material is collected.
 * Null when the sector has none left.
 */
export function sugerirVagas(pares: ParVaga[], reservas: Record<string, string | null | undefined>, vagas: VagaSeparacao[], setorAberto?: string,
  opcoes: { escolhidas?: Record<string, string | null | undefined>; coletas?: Record<string, (Ponto & { setorId: string })[]> } = {}): Record<string, string | null> {
  const resultado: Record<string, string | null> = {};
  const usadas = new Set<string>();
  const chave = (p: ParVaga) => chaveVaga(p.pedidoId, p.setorId);
  const doSetor = (p: ParVaga) => vagas.filter(v => v.setorId === p.setorId);
  for (const p of pares) { const r = reservas[chave(p)]; if (r && doSetor(p).some(v => v.id === r)) { resultado[chave(p)] = r; usadas.add(r); } }
  // Chosen slots are taken before any suggestion, so a suggestion never steals a slot the user picked for another order.
  for (const p of pares) {
    const k = chave(p), escolhida = opcoes.escolhidas?.[k];
    if (resultado[k] || !escolhida || usadas.has(escolhida) || !doSetor(p).some(v => v.id === escolhida && v.livre)) continue;
    resultado[k] = escolhida; usadas.add(escolhida);
  }
  for (const p of pares) {
    const k = chave(p);
    if (resultado[k]) continue;
    const proxima = vagasPorProximidade(doSetor(p), opcoes.coletas?.[k] ?? [], setorAberto).find(v => !usadas.has(v.id));
    resultado[k] = proxima?.id ?? null; if (proxima) usadas.add(proxima.id);
  }
  return resultado;
}

export interface EntradaPicking {
  pedidos: PedidoPicking[]; coletas: ColetaFeita[]; estoque: EstoqueEndereco[]; vagas: VagaSeparacao[];
  /** Order × sector (chaveVaga) → slot already reserved for it there. */
  reservas: Record<string, string | null | undefined>;
  /** Order × sector (chaveVaga) → slot the user chose instead of the suggested one. */
  escolhidas?: Record<string, string | null | undefined>;
  setorAberto?: string;
  /** Sector → where the picker enters it. */
  entradas: Record<string, Ponto | undefined>;
  /** Sector → racks and floor slots the walk must go around; without them the walk is a straight line between stops. */
  obstaculos?: Record<string, Obstaculo[] | undefined>;
}
export interface PlanoPicking {
  /** Stops in walking order; sectors one after the other, the open one first. */
  paradas: ParadaPicking[]; faltas: FaltaPicking[];
  /** Order × sector (chaveVaga) → picking slot of the order in that sector. */
  vagas: Record<string, string | null>;
  /** Metres walked inside the sectors, including taking the material to the picking slots. */
  distancia: number;
  /** The same orders picked one at a time, for comparison. */
  distanciaSeparada: number;
  /** Sector → points of the walk, to draw it on that sector's map. */
  caminhos: Record<string, Ponto[]>;
}

const mesmoPonto = (a: Ponto, b: Ponto) => Math.abs(a.x - b.x) < 1e-3 && Math.abs(a.z - b.z) < 1e-3;
/** One navigator per sector with obstacles, shared by every route of the same plan. */
function navegadores(entrada: EntradaPicking) {
  const mapa = new Map<string, Navegador>();
  for (const [setorId, obstaculos] of Object.entries(entrada.obstaculos ?? {})) {
    if (!obstaculos?.length) continue;
    const inicio = entrada.entradas[setorId];
    mapa.set(setorId, criarNavegador(obstaculos, [...(inicio ? [inicio] : []), ...entrada.estoque.filter(e => e.setorId === setorId), ...entrada.vagas.filter(v => v.setorId === setorId)]));
  }
  return mapa;
}

/**
 * Walks each sector from its entrance through the stops and then to every picking slot in use. With the sector's
 * obstacles the picker stands in front of each address and every leg goes around racks and floor slots.
 */
function percorrer(paradas: ParadaPicking[], vagasUsadas: VagaSeparacao[], entrada: EntradaPicking, navs: Map<string, Navegador>) {
  const setores = [...new Set(paradas.map(p => p.setorId))].sort((a, b) => Number(b === entrada.setorAberto) - Number(a === entrada.setorAberto)
    || (paradas.find(p => p.setorId === a)!.setor).localeCompare(paradas.find(p => p.setorId === b)!.setor, "pt-BR") || a.localeCompare(b));
  const ordem: ParadaPicking[] = [], caminhos: Record<string, Ponto[]> = {};
  let total = 0;
  for (const setorId of setores) {
    const nav = navs.get(setorId);
    const em = (p: Ponto): Ponto => nav ? nav.acesso(p) : { x: p.x, z: p.z };
    const medir = nav ? nav.distancia : distancia;
    const inicio = entrada.entradas[setorId] && em(entrada.entradas[setorId]!);
    const nos = paradas.filter(p => p.setorId === setorId).map(parada => ({ ...em(parada), parada }));
    const destinos = vagasUsadas.filter(v => v.setorId === setorId).map(em);
    const centro = destinos.length ? { x: destinos.reduce((s, v) => s + v.x, 0) / destinos.length, z: destinos.reduce((s, v) => s + v.z, 0) / destinos.length } : undefined;
    const fim = centro && [...destinos].sort((a, b) => distancia(a, centro) - distancia(b, centro))[0];
    const rota = ordenarPontos(nos, inicio, fim, medir);
    const ultimo = rota.ordem[rota.ordem.length - 1] ?? inicio;
    const sequencia: Ponto[] = [...(inicio ? [inicio] : []), ...rota.ordem, ...ordenarPontos(destinos, ultimo, undefined, medir).ordem];
    const pontos: Ponto[] = [];
    sequencia.forEach((p, i) => {
      const trecho = i && nav ? nav.caminho(sequencia[i - 1], p) : [{ x: p.x, z: p.z }];
      if (i) total += medir(sequencia[i - 1], p);
      for (const t of trecho) if (!pontos.length || !mesmoPonto(pontos[pontos.length - 1], t)) pontos.push({ x: t.x, z: t.z });
    });
    ordem.push(...rota.ordem.map(n => n.parada));
    caminhos[setorId] = pontos;
  }
  return { ordem, total, caminhos };
}

/** Where each order's material is collected in each sector (keys from chaveVaga), to find the picking slot closest to it. */
export function coletasPorPedido(paradas: ParadaPicking[]) {
  const mapa: Record<string, (Ponto & { setorId: string })[]> = {};
  for (const p of paradas) for (const id of new Set(p.linhas.map(l => l.pedidoId))) (mapa[chaveVaga(id, p.setorId)] ??= []).push({ x: p.x, z: p.z, setorId: p.setorId });
  return mapa;
}

/** The whole plan: addresses, walking order, slot of each order and how much shorter it is than picking order by order. */
export function planejarPicking(entrada: EntradaPicking): PlanoPicking {
  const { paradas, faltas } = alocarColetas(entrada.pedidos, entrada.coletas, entrada.estoque);
  const vagas = sugerirVagas(paresDeVaga(paradas), entrada.reservas, entrada.vagas, entrada.setorAberto, { escolhidas: entrada.escolhidas, coletas: coletasPorPedido(paradas) });
  const usadas = (lista: ParadaPicking[]) => [...new Set(paresDeVaga(lista).map(p => vagas[chaveVaga(p.pedidoId, p.setorId)]))].map(id => entrada.vagas.find(v => v.id === id)).filter((v): v is VagaSeparacao => !!v);
  const navs = navegadores(entrada);
  const junto = percorrer(paradas, usadas(paradas), entrada, navs);
  let separada = 0;
  if (entrada.pedidos.length > 1) for (const pedido of entrada.pedidos) {
    const so = alocarColetas([pedido], entrada.coletas, entrada.estoque).paradas;
    separada += percorrer(so, usadas(so), entrada, navs).total;
  }
  return { paradas: junto.ordem, faltas, vagas, distancia: junto.total, distanciaSeparada: entrada.pedidos.length > 1 ? separada : junto.total, caminhos: junto.caminhos };
}
