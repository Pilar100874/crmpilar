import { capacidadeEfetivaPesoKg, numeroPositivo, type DadosCubagemProduto, type DadosCubagemVeiculo } from './calculosCubagem';
import type { TipoMercadoria3D } from './simuladorStore';

export type SentidoObrigatorioCarga =
  | 'livre'
  | 'longitudinal'
  | 'transversal'
  | 'deitado_longitudinal'
  | 'deitado_transversal';

export interface VolumeCarga {
  id: string; nome: string; sku: string; produtoIds: string[]; quantidade: number;
  comprimento: number; largura: number; altura: number; peso: number;
  formato: 'retangular' | 'cilindrico'; tipo: 'individual' | 'caixa' | 'palete'; destino: string;
  embalagem?: TipoMercadoria3D;
  cliente?: string;
  fragil?: boolean;
  ordemEntrega?: number;
  /** Se outros volumes podem ser empilhados em cima deste volume. */
  permiteEmpilharEmCima?: boolean;
  /** Peso máximo suportado em cima (kg); null/undefined quando permiteEmpilharEmCima = true significa sem limite. */
  pesoMaximoEmCimaKg?: number | null;
  /** false/undefined = manter lado para cima (só gira na horizontal); true = pode girar/deitar em qualquer ângulo. */
  permiteQualquerAngulo?: boolean;
  /** Trava opcional de sentido dentro do baú ('livre' ou undefined = automático). */
  sentidoObrigatorio?: SentidoObrigatorioCarga;
  /** true = mantém todas as unidades deste item juntas/contíguas no baú; false/undefined = pode intercalar para equilibrar peso/espaço. */
  manterAgrupado?: boolean;
  /** Pedido de origem (quando a linha veio da seleção de pedidos). */
  pedidoId?: string;
  pedidoRotulo?: string;
  /** Linhas com o mesmo grupo são tratadas como um único bloco por "manterAgrupado" (ex.: mesmo produto em pedidos diferentes). */
  grupoId?: string;
  /** true = não cria seção longitudinal por ordem de entrega (carga separada por produto); a ordem continua registrada na posição. */
  semSecaoEntrega?: boolean;
  /** true = o bloco agrupado deste item aceita outros produtos empilhados em cima (o piso da seção continua exclusivo). */
  blocoAbertoEmCima?: boolean;
}
export interface PosicaoCarga {
  id: string; linhaId: string; nome: string; x: number; y: number; z: number;
  comprimento: number; largura: number; altura: number; peso: number; formato: string; tipo: string;
  embalagem?: TipoMercadoria3D;
  /** Para volumes cilíndricos, indica em qual eixo a altura do cilindro foi posicionada ('y' = em pé, 'x'/'z' = deitado). */
  eixoCilindro?: 'y' | 'x' | 'z';
  sentidoObrigatorio?: SentidoObrigatorioCarga;
  destino?: string;
  cliente?: string;
  fragil?: boolean;
  ordemEntrega?: number;
  pedidoId?: string;
  pedidoRotulo?: string;
  grupoId?: string;
  /** Ordem de entrada no veículo (1 = entra primeiro, mais ao fundo). */
  sequencia?: number;
  /** Ordem de saída/descarga (1 = sai primeiro, mais perto da porta). */
  ordemSaida?: number;
}
export interface ResumoPedidoCarga {
  ordemEntrega: number;
  volumes: number;
  pesoKg: number;
  entradaDe: number;
  entradaAte: number;
  saidaDe: number;
  saidaAte: number;
}
export interface SegurancaCarga {
  /** Volumes com apoio na frente e nos dois lados (paredes ou outros volumes). */
  travados: number;
  /** Volumes apoiados na frente e em um lado, mas com vão lateral livre do outro (requerem cinta/calço). */
  apoioParcial: number;
  /** Volumes sem apoio frontal ou sem nenhum apoio lateral. */
  soltos: number;
  status: 'segura' | 'atencao' | 'instavel';
  mensagem: string;
}
export interface EquilibrioCarga {
  esquerdaPct: number;
  direitaPct: number;
  frentePct: number;
  traseiraPct: number;
  desvioLateralPct: number;
  status: 'equilibrada' | 'atencao' | 'desbalanceada';
  seguranca: SegurancaCarga;
  resumoPedidos: ResumoPedidoCarga[];
}
export interface ResultadoCarga {
  posicoes: PosicaoCarga[]; pendentes: { linhaId: string; nome: string; quantidade: number; motivo: string }[];
  peso: number; volume: number; ocupacao: number; capacidade: number; veiculo: DadosCubagemVeiculo;
  equilibrio?: EquilibrioCarga;
}

export function inferirTipoMercadoria(formato: string, tipo: string, embalagem?: TipoMercadoria3D): TipoMercadoria3D {
  if (embalagem) return embalagem;
  if (tipo === 'palete') return 'palete_stretch';
  if (formato === 'cilindrico') return 'tambor';
  if (tipo === 'caixa') return 'caixa_papelao';
  return 'embalagem_industrial';
}

export function volumeDoProduto(p: DadosCubagemProduto & { id: string; nome: string; sku?: string | null }): VolumeCarga {
  const agrupado = p.tipo_agrupamento === 'caixa' || p.tipo_agrupamento === 'palete';
  const qtd = numeroPositivo(p.quantidade_por_agrupamento) ?? 1;
  const cilindro = !agrupado && p.formato_geometrico === 'cilindrico';
  const formato = cilindro ? 'cilindrico' : 'retangular';
  const tipo = agrupado ? (p.tipo_agrupamento as 'caixa' | 'palete') : 'individual';
  const permiteEmpilharEmCima = Boolean(p.permite_empilhamento_acima);
  const pesoMaximoEmCimaKg = permiteEmpilharEmCima ? numeroPositivo(p.peso_maximo_empilhamento_kg) : null;
  const permiteQualquerAngulo = Boolean(p.permite_girar_qualquer_angulo);
  return {
    id: crypto.randomUUID(), produtoIds: [p.id], nome: p.nome, sku: p.sku ?? '', quantidade: 1,
    comprimento: numeroPositivo(agrupado ? p.embalagem_comprimento : cilindro ? p.diametro : p.comprimento) ?? 0,
    largura: numeroPositivo(agrupado ? p.embalagem_largura : cilindro ? p.diametro : p.largura) ?? 0,
    altura: numeroPositivo(agrupado ? p.embalagem_altura : p.altura) ?? 0,
    peso: agrupado ? numeroPositivo(p.embalagem_peso) ?? (numeroPositivo(p.peso_unitario) ?? 0) * qtd : numeroPositivo(p.peso_unitario) ?? 0,
    formato, tipo, destino: '',
    embalagem: inferirTipoMercadoria(formato, tipo),
    cliente: '',
    fragil: false,
    ordemEntrega: 1,
    permiteEmpilharEmCima,
    pesoMaximoEmCimaKg,
    permiteQualquerAngulo,
  };
}
export function validarMontagem(veiculo: DadosCubagemVeiculo, linhas: VolumeCarga[]): string | null {
  if (![veiculo.comprimento_interno_cm, veiculo.largura_interna_cm, veiculo.altura_interna_cm].every(v => numeroPositivo(v) !== null)) return 'Cadastre as três medidas internas do veículo.';
  if (capacidadeEfetivaPesoKg(veiculo) === null) return 'Cadastre a capacidade de carga do veículo.';
  if (!linhas.length) return 'Adicione ao menos um volume à carga.';
  for (const l of linhas) {
    if (!l.nome.trim() || ![l.comprimento, l.largura, l.altura, l.peso].every(v => Number.isFinite(v) && v > 0)) return `Informe medidas e peso de ${l.nome || 'todos os volumes'}.`;
    if (!Number.isInteger(l.quantidade) || l.quantidade < 1) return `Informe uma quantidade inteira de volumes para ${l.nome}.`;
    if (l.permiteEmpilharEmCima && l.pesoMaximoEmCimaKg !== null && l.pesoMaximoEmCimaKg !== undefined) {
      if (!Number.isFinite(l.pesoMaximoEmCimaKg) || l.pesoMaximoEmCimaKg <= 0) {
        return `Informe um peso máximo válido para empilhamento sobre ${l.nome}.`;
      }
    }
  }
  if (linhas.reduce((n, l) => n + l.quantidade, 0) > 5000) return 'Separe este planejamento em cargas de até 5.000 volumes.';
  return null;
}
export function consolidarVolumes(linhas: VolumeCarga[], dados: Pick<VolumeCarga, 'nome' | 'tipo' | 'comprimento' | 'largura' | 'altura' | 'peso'>): VolumeCarga {
  return {
    ...dados,
    id: crypto.randomUUID(),
    sku: '',
    produtoIds: [...new Set(linhas.flatMap(l => l.produtoIds))],
    quantidade: 1,
    formato: 'retangular',
    destino: linhas[0]?.destino ?? '',
    cliente: linhas[0]?.cliente ?? '',
    fragil: linhas.some(l => l.fragil),
    ordemEntrega: linhas[0]?.ordemEntrega ?? 1,
    ...(linhas[0]?.pedidoId && linhas.every(l => l.pedidoId === linhas[0]!.pedidoId)
      ? { pedidoId: linhas[0].pedidoId, pedidoRotulo: linhas[0].pedidoRotulo }
      : {}),
    embalagem: dados.tipo === 'palete' ? 'palete_stretch' : 'caixa_papelao',
    permiteEmpilharEmCima: false,
    pesoMaximoEmCimaKg: null,
    permiteQualquerAngulo: linhas.every(l => Boolean(l.permiteQualquerAngulo)),
  };
}

const EPS = 1e-6;
const APOIO_MINIMO_RATIO = 0.8;

interface Orientacao3D {
  w: number;
  d: number;
  h: number;
  eixoCilindro?: 'y' | 'x' | 'z';
}

/** Calcula as dimensões resultantes no baú (w = lateral X, d = frente-fundo Z, h = altura Y) para um sentido obrigatório específico. */
export function dimensoesNoSentido(
  l: Pick<VolumeCarga, 'comprimento' | 'largura' | 'altura' | 'formato' | 'permiteQualquerAngulo'>,
  sentido: Exclude<SentidoObrigatorioCarga, 'livre'>,
): Orientacao3D | null {
  const { largura: W, comprimento: D, altura: H, formato, permiteQualquerAngulo } = l;
  const cilindro = formato === 'cilindrico';
  const diam = Math.max(W, D);

  if (sentido === 'longitudinal') {
    return cilindro ? { w: diam, d: diam, h: H, eixoCilindro: 'y' } : { w: W, d: D, h: H };
  }
  if (sentido === 'transversal') {
    return cilindro ? { w: diam, d: diam, h: H, eixoCilindro: 'y' } : { w: D, d: W, h: H };
  }
  if (!permiteQualquerAngulo) return null;
  if (sentido === 'deitado_longitudinal') {
    return cilindro ? { w: diam, d: H, h: diam, eixoCilindro: 'z' } : { w: W, d: H, h: D };
  }
  if (sentido === 'deitado_transversal') {
    return cilindro ? { w: H, d: diam, h: diam, eixoCilindro: 'x' } : { w: H, d: W, h: D };
  }
  return null;
}

/** Retorna as orientações (largura, comprimento, altura) permitidas para o volume conforme sua regra de orientação. */
export function orientacoesPermitidas(l: VolumeCarga, preferirRotacionado = false): Orientacao3D[] {
  const { largura: W, comprimento: D, altura: H, formato, permiteQualquerAngulo } = l;
  const lista: Orientacao3D[] = [];
  const vistos = new Set<string>();

  const adicionar = (w: number, d: number, h: number, eixoCilindro?: 'y' | 'x' | 'z') => {
    const chave = `${Math.round(w * 100)}|${Math.round(d * 100)}|${Math.round(h * 100)}|${eixoCilindro ?? ''}`;
    if (vistos.has(chave)) return;
    vistos.add(chave);
    lista.push({ w, d, h, ...(eixoCilindro ? { eixoCilindro } : {}) });
  };

  if (l.sentidoObrigatorio && l.sentidoObrigatorio !== 'livre') {
    const travada = dimensoesNoSentido(l, l.sentidoObrigatorio);
    if (travada) {
      adicionar(travada.w, travada.d, travada.h, travada.eixoCilindro);
    }
    // Uma trava incompatível com o cadastro não autoriza girar o item silenciosamente.
    return lista;
  }

  const cilindro = formato === 'cilindrico';
  if (!permiteQualquerAngulo) {
    if (cilindro) {
      const diam = Math.max(W, D);
      adicionar(diam, diam, H, 'y');
    } else if (preferirRotacionado) {
      adicionar(D, W, H, undefined);
      adicionar(W, D, H, undefined);
    } else {
      adicionar(W, D, H, undefined);
      adicionar(D, W, H, undefined);
    }
    return lista;
  }

  if (cilindro) {
    const diam = Math.max(W, D);
    // Sempre tenta primeiro deitado no sentido das laterais do veículo (eixo Z: rola contra as paredes laterais fixas)
    adicionar(diam, H, diam, 'z');
    adicionar(diam, diam, H, 'y');
    adicionar(H, diam, diam, 'x');
    return lista;
  }

  const combinacoes: [number, number, number][] = preferirRotacionado
    ? [
        [D, W, H], [W, D, H],
        [H, D, W], [D, H, W],
        [H, W, D], [W, H, D],
      ]
    : [
        [W, D, H], [D, W, H],
        [W, H, D], [H, W, D],
        [D, H, W], [H, D, W],
      ];
  for (const [w, d, h] of combinacoes) adicionar(w, d, h);
  return lista;
}

interface CaixaAlocada {
  idx: number;
  pos: PosicaoCarga;
  permiteEmpilharEmCima: boolean;
  pesoMaximoEmCimaKg: number | null;
  pesoAcimaKg: number;
  ordemEntrega: number;
  suportes: { idx: number; fracao: number }[];
}

function areaSobreposicaoXZ(
  ax: number, aw: number, az: number, ad: number,
  bx: number, bw: number, bz: number, bd: number,
): number {
  const ox = Math.min(ax + aw, bx + bw) - Math.max(ax, bx);
  if (ox <= EPS) return 0;
  const oz = Math.min(az + ad, bz + bd) - Math.max(az, bz);
  return oz > EPS ? ox * oz : 0;
}

function colide3D(
  x: number, y: number, z: number, w: number, h: number, d: number,
  alocadas: CaixaAlocada[],
  formatoNovo?: 'retangular' | 'cilindrico',
  eixoNovo?: 'y' | 'x' | 'z',
): boolean {
  for (const c of alocadas) {
    const p = c.pos;
    if (
      x < p.x + p.largura - EPS && x + w > p.x + EPS &&
      y < p.y + p.altura - EPS && y + h > p.y + EPS &&
      z < p.z + p.comprimento - EPS && z + d > p.z + EPS
    ) {
      // Cilindros deitados no mesmo eixo podem aninhar no rebaixo (berço) — checa distância circular real
      if (formatoNovo === 'cilindrico' && p.formato === 'cilindrico' && eixoNovo && eixoNovo === p.eixoCilindro) {
        if (eixoNovo === 'z') {
          const r1 = Math.min(w, h) / 2;
          const r2 = Math.min(p.largura, p.altura) / 2;
          const dist = Math.hypot((x + w / 2) - (p.x + p.largura / 2), (y + h / 2) - (p.y + p.altura / 2));
          if (dist >= r1 + r2 - 0.15) continue;
        } else if (eixoNovo === 'x') {
          const r1 = Math.min(d, h) / 2;
          const r2 = Math.min(p.comprimento, p.altura) / 2;
          const dist = Math.hypot((z + d / 2) - (p.z + p.comprimento / 2), (y + h / 2) - (p.y + p.altura / 2));
          if (dist >= r1 + r2 - 0.15) continue;
        }
      }
      return true;
    }
  }
  return false;
}

interface CandidatoBerco {
  x: number;
  y: number;
  z: number;
  suportes: { idx: number; fracao: number }[];
  acrescimos: Map<number, number>;
}

/**
 * Gera posições de encaixe no rebaixo (berço) para cilindros deitados:
 * - entre dois cilindros paralelos abaixo;
 * - entre um cilindro abaixo e a parede lateral do baú (ou face lateral de outra carga),
 *   permitindo empilhar em camadas retas apoiadas nas laterais em vez de afunilar em pirâmide.
 */
function gerarPontosBercoCilindro(
  o: { w: number; d: number; h: number; eixoCilindro?: 'y' | 'x' | 'z' },
  peso: number,
  ordemEntregaNova: number,
  largura: number,
  comprimento: number,
  altura: number,
  alocadas: CaixaAlocada[],
): CandidatoBerco[] {
  if (o.eixoCilindro !== 'z' && o.eixoCilindro !== 'x') return [];
  const eixo = o.eixoCilindro;
  const bases = alocadas.filter(c =>
    c.pos.formato === 'cilindrico'
    && c.pos.eixoCilindro === eixo
    && c.permiteEmpilharEmCima
    && ordemEntregaNova <= c.ordemEntrega,
  );
  if (bases.length < 1) return [];

  const resultados: CandidatoBerco[] = [];
  const vistos = new Set<string>();
  const rNovo = (eixo === 'z' ? Math.min(o.w, o.h) : Math.min(o.d, o.h)) / 2;


  const tentarRegistrarBerco = (
    xCand: number,
    yCand: number,
    zCand: number,
    suportes: { idx: number; fracao: number }[],
  ) => {
    const xr = Math.round(xCand * 100) / 100;
    const yr = Math.round(yCand * 100) / 100;
    const zr = Math.round(zCand * 100) / 100;
    if (xr < -EPS || xr + o.w > largura + EPS || yr <= EPS || yr + o.h > altura + EPS || zr < -EPS || zr + o.d > comprimento + EPS) return;
    const chave = `${xr}|${yr}|${zr}`;
    if (vistos.has(chave)) return;
    if (colide3D(xr, yr, zr, o.w, o.h, o.d, alocadas, 'cilindrico', eixo)) return;
    const acrescimos = propagarPeso(suportes, peso, alocadas);
    for (const [idxSup, delta] of acrescimos.entries()) {
      const cx = alocadas[idxSup]!;
      if (!cx.permiteEmpilharEmCima || (cx.pesoMaximoEmCimaKg !== null && cx.pesoAcimaKg + delta > cx.pesoMaximoEmCimaKg + 1e-6)) {
        return;
      }
    }
    vistos.add(chave);
    resultados.push({ x: Math.max(0, xr), y: yr, z: Math.max(0, zr), suportes, acrescimos });
  };

  // 1) Berço entre um cilindro de apoio e uma parede do baú ou face vertical de outra carga (evita pirâmide)
  const barreiras = alocadas.filter(c => !(c.pos.formato === 'cilindrico' && c.pos.eixoCilindro === eixo));
  for (const base of bases) {
    if (eixo === 'z') {
      if (base.pos.comprimento < o.d * APOIO_MINIMO_RATIO) continue;
      const rB = Math.min(base.pos.largura, base.pos.altura) / 2;
      const cxB = base.pos.x + base.pos.largura / 2;
      const cyB = base.pos.y + base.pos.altura / 2;
      const Rsum = rB + rNovo;
      const tentarParedeX = (xCand: number, zIni: number, lado: 'esq' | 'dir', yMinBar?: number, yMaxBar?: number) => {
        const cxNovo = xCand + rNovo;
        const dx = lado === 'esq' ? cxB - cxNovo : cxNovo - cxB;
        if (dx <= 0.5 || dx > Rsum * 0.94) return;
        const dy = Math.sqrt(Rsum * Rsum - dx * dx);
        const cyNovo = cyB + dy;
        if (yMinBar !== undefined && yMaxBar !== undefined && (cyNovo < yMinBar - EPS || cyNovo > yMaxBar + EPS)) return;
        tentarRegistrarBerco(xCand, cyNovo - rNovo, zIni, [{ idx: base.idx, fracao: 1 }]);
      };
      // Parede esquerda (x = 0) e parede direita (x = largura - o.w)
      tentarParedeX(0, base.pos.z, 'esq');
      tentarParedeX(largura - o.w, base.pos.z, 'dir');
      // Face lateral de outros volumes (ex.: caixas ao lado dos rolos)
      for (const bar of barreiras) {
        const zIni = Math.max(base.pos.z, bar.pos.z);
        const zFim = Math.min(base.pos.z + base.pos.comprimento, bar.pos.z + bar.pos.comprimento);
        if (zFim - zIni < o.d * APOIO_MINIMO_RATIO) continue;
        tentarParedeX(bar.pos.x + bar.pos.largura, zIni, 'esq', bar.pos.y, bar.pos.y + bar.pos.altura);
        tentarParedeX(bar.pos.x - o.w, zIni, 'dir', bar.pos.y, bar.pos.y + bar.pos.altura);
      }
    } else {
      if (base.pos.largura < o.w * APOIO_MINIMO_RATIO) continue;
      const rB = Math.min(base.pos.comprimento, base.pos.altura) / 2;
      const czB = base.pos.z + base.pos.comprimento / 2;
      const cyB = base.pos.y + base.pos.altura / 2;
      const Rsum = rB + rNovo;
      // No eixo X (transversal), o lado traseiro (porta) é aberto: só permite berço contra a parede/barreira frontal
      // se o cilindro de baixo estiver calçado atrás por outro volume, evitando que escorregue para a porta.
      const baseCalcadaAtras = alocadas.some(c =>
        c.idx !== base.idx
        && Math.abs(c.pos.z - (base.pos.z + base.pos.comprimento)) <= FOLGA_CONTATO_CM
        && sobrepoeIntervalo(base.pos.x, base.pos.x + base.pos.largura, c.pos.x, c.pos.x + c.pos.largura, Math.min(base.pos.largura, c.pos.largura) * 0.25)
        && sobrepoeIntervalo(base.pos.y, base.pos.y + base.pos.altura, c.pos.y, c.pos.y + c.pos.altura, Math.min(base.pos.altura, c.pos.altura) * 0.25),
      );
      if (!baseCalcadaAtras) continue;
      const tentarParedeFrenteZ = (zCand: number, xIni: number, yMinBar?: number, yMaxBar?: number) => {
        const czNovo = zCand + rNovo;
        const dz = czB - czNovo;
        if (dz <= 0.5 || dz > Rsum * 0.94) return;
        const dy = Math.sqrt(Rsum * Rsum - dz * dz);
        const cyNovo = cyB + dy;
        if (yMinBar !== undefined && yMaxBar !== undefined && (cyNovo < yMinBar - EPS || cyNovo > yMaxBar + EPS)) return;
        tentarRegistrarBerco(xIni, cyNovo - rNovo, zCand, [{ idx: base.idx, fracao: 1 }]);
      };
      // Parede frontal da cabine (z = 0) — nunca encosta na porta traseira
      tentarParedeFrenteZ(0, base.pos.x);
      for (const bar of barreiras) {
        const xIni = Math.max(base.pos.x, bar.pos.x);
        const xFim = Math.min(base.pos.x + base.pos.largura, bar.pos.x + bar.pos.largura);
        if (xFim - xIni < o.w * APOIO_MINIMO_RATIO) continue;
        tentarParedeFrenteZ(bar.pos.z + bar.pos.comprimento, xIni, bar.pos.y, bar.pos.y + bar.pos.altura);
      }
    }
  }

  // 2) Berço clássico entre dois cilindros paralelos
  for (let i = 0; i < bases.length; i++) {
    for (let j = i + 1; j < bases.length; j++) {
      let a = bases[i]!;
      let b = bases[j]!;
      if (eixo === 'z') {
        const cxA0 = a.pos.x + a.pos.largura / 2;
        const cxB0 = b.pos.x + b.pos.largura / 2;
        if (cxA0 > cxB0) [a, b] = [b, a];
        const zIni = Math.max(a.pos.z, b.pos.z);
        const zFim = Math.min(a.pos.z + a.pos.comprimento, b.pos.z + b.pos.comprimento);
        if (zFim - zIni < o.d * APOIO_MINIMO_RATIO) continue;

        const rA = Math.min(a.pos.largura, a.pos.altura) / 2;
        const rB = Math.min(b.pos.largura, b.pos.altura) / 2;
        const cxA = a.pos.x + a.pos.largura / 2;
        const cyA = a.pos.y + a.pos.altura / 2;
        const cxB = b.pos.x + b.pos.largura / 2;
        const cyB = b.pos.y + b.pos.altura / 2;
        const R1 = rA + rNovo;
        const R2 = rB + rNovo;
        const dx = cxB - cxA;
        const dy = cyB - cyA;
        const dist = Math.hypot(dx, dy);
        if (dist <= EPS || dist >= R1 + R2 - 0.5 || dist <= Math.abs(R1 - R2) + 0.5) continue;

        const aProj = (R1 * R1 - R2 * R2 + dist * dist) / (2 * dist);
        const hSq = R1 * R1 - aProj * aProj;
        if (hSq <= 0) continue;
        const hPerp = Math.sqrt(hSq);
        const mx = cxA + (aProj * dx) / dist;
        const my = cyA + (aProj * dy) / dist;
        const cxNovo = mx - (hPerp * dy) / dist;
        const cyNovo = my + (hPerp * dx) / dist;
        if (cxNovo <= cxA + 0.5 || cxNovo >= cxB - 0.5) continue;

        const xCand = Math.round((cxNovo - rNovo) * 100) / 100;
        const yCand = Math.round((cyNovo - rNovo) * 100) / 100;
        const zCand = Math.round(zIni * 100) / 100;
        if (xCand < -EPS || xCand + o.w > largura + EPS || yCand <= EPS || yCand + o.h > altura + EPS || zCand < -EPS || zCand + o.d > comprimento + EPS) continue;
        const chave = `${xCand}|${yCand}|${zCand}`;
        if (vistos.has(chave)) continue;
        if (colide3D(xCand, yCand, zCand, o.w, o.h, o.d, alocadas, 'cilindrico', 'z')) continue;

        const dA = cxNovo - cxA;
        const dB = cxB - cxNovo;
        const suportes = [
          { idx: a.idx, fracao: dB / (dA + dB) },
          { idx: b.idx, fracao: dA / (dA + dB) },
        ];
        tentarRegistrarBerco(xCand, yCand, zCand, suportes);
      } else {
        const czA0 = a.pos.z + a.pos.comprimento / 2;
        const czB0 = b.pos.z + b.pos.comprimento / 2;
        if (czA0 > czB0) [a, b] = [b, a];
        const xIni = Math.max(a.pos.x, b.pos.x);
        const xFim = Math.min(a.pos.x + a.pos.largura, b.pos.x + b.pos.largura);
        if (xFim - xIni < o.w * APOIO_MINIMO_RATIO) continue;

        const rA = Math.min(a.pos.comprimento, a.pos.altura) / 2;
        const rB = Math.min(b.pos.comprimento, b.pos.altura) / 2;
        const czA = a.pos.z + a.pos.comprimento / 2;
        const cyA = a.pos.y + a.pos.altura / 2;
        const czB = b.pos.z + b.pos.comprimento / 2;
        const cyB = b.pos.y + b.pos.altura / 2;
        const R1 = rA + rNovo;
        const R2 = rB + rNovo;
        const dz = czB - czA;
        const dy = cyB - cyA;
        const dist = Math.hypot(dz, dy);
        if (dist <= EPS || dist >= R1 + R2 - 0.5 || dist <= Math.abs(R1 - R2) + 0.5) continue;

        const aProj = (R1 * R1 - R2 * R2 + dist * dist) / (2 * dist);
        const hSq = R1 * R1 - aProj * aProj;
        if (hSq <= 0) continue;
        const hPerp = Math.sqrt(hSq);
        const mz = czA + (aProj * dz) / dist;
        const my = cyA + (aProj * dy) / dist;
        const czNovo = mz - (hPerp * dy) / dist;
        const cyNovo = my + (hPerp * dz) / dist;
        if (czNovo <= czA + 0.5 || czNovo >= czB - 0.5) continue;

        const xCand = Math.round(xIni * 100) / 100;
        const yCand = Math.round((cyNovo - rNovo) * 100) / 100;
        const zCand = Math.round((czNovo - rNovo) * 100) / 100;
        if (xCand < -EPS || xCand + o.w > largura + EPS || yCand <= EPS || yCand + o.h > altura + EPS || zCand < -EPS || zCand + o.d > comprimento + EPS) continue;
        const chave = `${xCand}|${yCand}|${zCand}`;
        if (vistos.has(chave)) continue;
        if (colide3D(xCand, yCand, zCand, o.w, o.h, o.d, alocadas, 'cilindrico', 'x')) continue;

        const dA = czNovo - czA;
        const dB = czB - czNovo;
        const suportes = [
          { idx: a.idx, fracao: dB / (dA + dB) },
          { idx: b.idx, fracao: dA / (dA + dB) },
        ];
        tentarRegistrarBerco(xCand, yCand, zCand, suportes);
      }
    }
  }
  return resultados;
}

/**
 * Calcula o acréscimo de peso que seria propagado a cada caixa ancestral até o piso
 * caso um novo volume com `pesoNovo` fosse apoiado em `suportesDiretos`.
 */
function propagarPeso(
  suportesDiretos: { idx: number; fracao: number }[],
  pesoNovo: number,
  alocadas: CaixaAlocada[],
): Map<number, number> {
  const acrescimos = new Map<number, number>();
  const fila: { idx: number; carga: number }[] = suportesDiretos.map(s => ({ idx: s.idx, carga: pesoNovo * s.fracao }));
  while (fila.length > 0) {
    const { idx, carga } = fila.pop()!;
    acrescimos.set(idx, (acrescimos.get(idx) ?? 0) + carga);
    const caixa = alocadas[idx]!;
    for (const sup of caixa.suportes) {
      fila.push({ idx: sup.idx, carga: carga * sup.fracao });
    }
  }
  return acrescimos;
}

function verificarApoioEPeso(
  x: number, y: number, z: number, w: number, d: number, peso: number,
  ordemEntregaNova: number,
  alocadas: CaixaAlocada[],
  formatoNovo?: 'retangular' | 'cilindrico',
  eixoNovo?: 'y' | 'x' | 'z',
): { ok: boolean; suportes: { idx: number; fracao: number }[]; acrescimos?: Map<number, number> } {
  if (y <= EPS) return { ok: true, suportes: [] };
  const areaBase = w * d;
  let areaApoiada = 0;
  const contatos: { idx: number; area: number }[] = [];
  const novoCilindroDeitado = formatoNovo === 'cilindrico' && (eixoNovo === 'x' || eixoNovo === 'z');

  for (const c of alocadas) {
    const p = c.pos;
    if (Math.abs(p.y + p.altura - y) > 0.01) continue;
    const area = areaSobreposicaoXZ(x, w, z, d, p.x, p.largura, p.z, p.comprimento);
    if (area <= EPS) continue;
    if (!c.permiteEmpilharEmCima) return { ok: false, suportes: [] };
    // Nunca empilha um pedido que sai depois em cima de um pedido que precisa sair antes
    if (ordemEntregaNova > c.ordemEntrega) return { ok: false, suportes: [] };
    const suporteCilindroDeitado = p.formato === 'cilindrico' && (p.eixoCilindro === 'x' || p.eixoCilindro === 'z');
    // Cilindro deitado nunca pode empilhar topo-com-topo sobre o topo curvo de outro cilindro deitado (escorrega);
    // empilhamento entre cilindros deitados só é permitido no rebaixo (berço) via gerarPontosBercoCilindro.
    if (novoCilindroDeitado && suporteCilindroDeitado) return { ok: false, suportes: [] };
    areaApoiada += area;
    contatos.push({ idx: c.idx, area });
  }

  if (areaApoiada + EPS < areaBase * APOIO_MINIMO_RATIO || !contatos.length) {
    return { ok: false, suportes: [] };
  }
  // Também não permite apoiar um volume qualquer no topo curvo de um único cilindro deitado
  if (contatos.length === 1) {
    const unico = alocadas[contatos[0]!.idx]!.pos;
    if (unico.formato === 'cilindrico' && (unico.eixoCilindro === 'x' || unico.eixoCilindro === 'z')) {
      return { ok: false, suportes: [] };
    }
  }

  const suportes = contatos.map(ct => ({ idx: ct.idx, fracao: ct.area / areaApoiada }));
  const acrescimos = propagarPeso(suportes, peso, alocadas);
  for (const [idx, delta] of acrescimos.entries()) {
    const caixa = alocadas[idx]!;
    if (!caixa.permiteEmpilharEmCima) return { ok: false, suportes: [] };
    if (caixa.pesoMaximoEmCimaKg !== null && caixa.pesoAcimaKg + delta > caixa.pesoMaximoEmCimaKg + 1e-6) {
      return { ok: false, suportes: [] };
    }
  }
  return { ok: true, suportes, acrescimos };
}

const FOLGA_CONTATO_CM = 1.5;

function sobrepoeIntervalo(a0: number, a1: number, b0: number, b1: number, minSobreposicao = 1): boolean {
  return Math.min(a1, b1) - Math.max(a0, b0) >= minSobreposicao;
}

/** Verifica se um volume em (x, y, z, w, d, h) está apoiado na frente/fundo e nas laterais por paredes ou outros volumes. */
function checarContencaoVolume(
  x: number, y: number, z: number, w: number, d: number, h: number,
  larguraBau: number,
  outros: { x: number; y: number; z: number; largura: number; comprimento: number; altura: number }[],
) {
  let apoiadoFrente = z <= FOLGA_CONTATO_CM;
  let apoiadoEsquerda = x <= FOLGA_CONTATO_CM;
  let apoiadoDireita = x + w >= larguraBau - FOLGA_CONTATO_CM;
  let encostaOutroLateral = false;

  for (const o of outros) {
    const sobrepoeY = sobrepoeIntervalo(y, y + h, o.y, o.y + o.altura, Math.min(h, o.altura) * 0.25);
    if (!sobrepoeY) continue;
    if (!apoiadoFrente && Math.abs(o.z + o.comprimento - z) <= FOLGA_CONTATO_CM && sobrepoeIntervalo(x, x + w, o.x, o.x + o.largura, Math.min(w, o.largura) * 0.25)) {
      apoiadoFrente = true;
    }
    const sobrepoeZ = sobrepoeIntervalo(z, z + d, o.z, o.z + o.comprimento, Math.min(d, o.comprimento) * 0.25);
    if (sobrepoeZ) {
      if (Math.abs(o.x + o.largura - x) <= FOLGA_CONTATO_CM) {
        apoiadoEsquerda = true;
        encostaOutroLateral = true;
      }
      if (Math.abs(x + w - o.x) <= FOLGA_CONTATO_CM) {
        apoiadoDireita = true;
        encostaOutroLateral = true;
      }
    }
  }
  return { apoiadoFrente, apoiadoEsquerda, apoiadoDireita, encostaOutroLateral };
}

/** Verifica se um cilindro deitado está encaixado no berço entre dois cilindros ou entre um cilindro e uma parede/barreira. */
function estaEmBercoCilindro(p: PosicaoCarga, outros: PosicaoCarga[], larguraBau: number): boolean {
  if (p.formato !== 'cilindrico' || p.y <= EPS) return false;
  if (p.eixoCilindro === 'z') {
    const rP = Math.min(p.largura, p.altura) / 2;
    const cxP = p.x + p.largura / 2;
    const cyP = p.y + p.altura / 2;
    let supEsq = p.x <= FOLGA_CONTATO_CM;
    let supDir = p.x + p.largura >= larguraBau - FOLGA_CONTATO_CM;
    let temCilindroAbaixo = false;
    for (const o of outros) {
      if (!sobrepoeIntervalo(p.z, p.z + p.comprimento, o.z, o.z + o.comprimento, Math.min(p.comprimento, o.comprimento) * 0.5)) continue;
      if (o.formato === 'cilindrico' && o.eixoCilindro === 'z') {
        const rO = Math.min(o.largura, o.altura) / 2;
        const cxO = o.x + o.largura / 2;
        const cyO = o.y + o.altura / 2;
        if (cyO >= cyP - 0.5) continue;
        const dist = Math.hypot(cxP - cxO, cyP - cyO);
        if (Math.abs(dist - (rP + rO)) <= FOLGA_CONTATO_CM) {
          if (cxO < cxP - 0.5) { supEsq = true; temCilindroAbaixo = true; }
          if (cxO > cxP + 0.5) { supDir = true; temCilindroAbaixo = true; }
        }
      } else if (cyP >= o.y - FOLGA_CONTATO_CM && cyP <= o.y + o.altura + FOLGA_CONTATO_CM) {
        if (Math.abs(o.x + o.largura - p.x) <= FOLGA_CONTATO_CM) supEsq = true;
        if (Math.abs(p.x + p.largura - o.x) <= FOLGA_CONTATO_CM) supDir = true;
      }
    }
    return temCilindroAbaixo && supEsq && supDir;
  }
  if (p.eixoCilindro === 'x') {
    const rP = Math.min(p.comprimento, p.altura) / 2;
    const czP = p.z + p.comprimento / 2;
    const cyP = p.y + p.altura / 2;
    let supTras = p.z <= FOLGA_CONTATO_CM;
    let supFrente = false;
    let temCilindroAbaixo = false;
    for (const o of outros) {
      if (!sobrepoeIntervalo(p.x, p.x + p.largura, o.x, o.x + o.largura, Math.min(p.largura, o.largura) * 0.5)) continue;
      if (o.formato === 'cilindrico' && o.eixoCilindro === 'x') {
        const rO = Math.min(o.comprimento, o.altura) / 2;
        const czO = o.z + o.comprimento / 2;
        const cyO = o.y + o.altura / 2;
        if (cyO >= cyP - 0.5) continue;
        const dist = Math.hypot(czP - czO, cyP - cyO);
        if (Math.abs(dist - (rP + rO)) <= FOLGA_CONTATO_CM) {
          if (czO < czP - 0.5) { supTras = true; temCilindroAbaixo = true; }
          if (czO > czP + 0.5) { supFrente = true; temCilindroAbaixo = true; }
        }
      } else if (cyP >= o.y - FOLGA_CONTATO_CM && cyP <= o.y + o.altura + FOLGA_CONTATO_CM) {
        if (Math.abs(o.z + o.comprimento - p.z) <= FOLGA_CONTATO_CM) supTras = true;
      }
    }
    return temCilindroAbaixo && supTras && supFrente;
  }
  return false;
}

/** Avalia a segurança física da carga: quantos volumes estão totalmente travados entre si/paredes, parcialmente apoiados ou soltos. */
export function avaliarSegurancaCarga(
  veiculo: Pick<DadosCubagemVeiculo, 'largura_interna_cm'>,
  posicoes: PosicaoCarga[],
): SegurancaCarga {
  const larguraBau = Number(veiculo.largura_interna_cm) || 1;
  let travados = 0;
  let apoioParcial = 0;
  let soltos = 0;

  const contencoes = posicoes.map((p, i) => {
    const outros = posicoes.filter((_, j) => j !== i);
    return checarContencaoVolume(p.x, p.y, p.z, p.largura, p.comprimento, p.altura, larguraBau, outros);
  });
  // Propaga apoio frontal ao longo da mesma fileira transversal (volumes encostados lateralmente no mesmo plano Z),
  // cobrindo trechos onde a seção anterior era mais estreita que a largura do baú sem mascarar pilhas soltas na porta.
  const apoiadoFrenteFileira = contencoes.map(c => c.apoiadoFrente);
  let mudouFileira = true;
  while (mudouFileira) {
    mudouFileira = false;
    for (let i = 0; i < posicoes.length; i++) {
      if (apoiadoFrenteFileira[i]) continue;
      const p = posicoes[i]!;
      if (p.formato === 'cilindrico' && p.eixoCilindro === 'x') continue;
      for (let j = 0; j < posicoes.length; j++) {
        if (!apoiadoFrenteFileira[j]) continue;
        const o = posicoes[j]!;
        if (Math.abs(p.z - o.z) > FOLGA_CONTATO_CM) continue;
        if (!sobrepoeIntervalo(p.y, p.y + p.altura, o.y, o.y + o.altura, Math.min(p.altura, o.altura) * 0.25)) continue;
        if (Math.abs(o.x + o.largura - p.x) <= FOLGA_CONTATO_CM || Math.abs(p.x + p.largura - o.x) <= FOLGA_CONTATO_CM) {
          apoiadoFrenteFileira[i] = true;
          mudouFileira = true;
          break;
        }
      }
    }
  }

  for (let i = 0; i < posicoes.length; i++) {
    const p = posicoes[i]!;
    const outros = posicoes.filter((_, j) => j !== i);
    const c = contencoes[i]!;
    const emBerco = estaEmBercoCilindro(p, outros, larguraBau);
    const frenteOk = c.apoiadoFrente || emBerco || apoiadoFrenteFileira[i]!;
    // Cilindro deitado transversal (eixo X) rola no eixo Z (frente/porta), não no eixo X:
    // encostar as pontas nas laterais não trava a rolagem — exige berço ou contenção também atrás.
    const cilindroTransversal = p.formato === 'cilindrico' && p.eixoCilindro === 'x';
    const apoiadoTras = cilindroTransversal && outros.some(o =>
      Math.abs(o.z - (p.z + p.comprimento)) <= FOLGA_CONTATO_CM
      && sobrepoeIntervalo(p.y, p.y + p.altura, o.y, o.y + o.altura, Math.min(p.altura, o.altura) * 0.25)
      && sobrepoeIntervalo(p.x, p.x + p.largura, o.x, o.x + o.largura, Math.min(p.largura, o.largura) * 0.25),
    );
    if (cilindroTransversal) {
      if (emBerco || (frenteOk && apoiadoTras)) {
        travados++;
      } else if (frenteOk) {
        apoioParcial++;
      } else {
        soltos++;
      }
    } else if (emBerco || (frenteOk && c.apoiadoEsquerda && c.apoiadoDireita)) {
      travados++;
    } else if (frenteOk && (c.apoiadoEsquerda || c.apoiadoDireita)) {
      apoioParcial++;
    } else {
      soltos++;
    }
  }

  if (posicoes.length === 0) {
    return { travados: 0, apoioParcial: 0, soltos: 0, status: 'segura', mensagem: 'Nenhum volume alocado.' };
  }
  if (soltos > 0) {
    return {
      travados,
      apoioParcial,
      soltos,
      status: 'instavel',
      mensagem: `${soltos} volume(s) sem apoio adequado — ajuste ou amarre antes de sair.`,
    };
  }
  if (apoioParcial > 0) {
    return {
      travados,
      apoioParcial,
      soltos,
      status: 'atencao',
      mensagem: `${apoioParcial} volume(s) com vão lateral livre — use cinta ou calço para travar.`,
    };
  }
  return {
    travados,
    apoioParcial,
    soltos,
    status: 'segura',
    mensagem: 'Todos os volumes estão apoiados entre si e nas paredes do baú.',
  };
}

/** Calcula o equilíbrio de peso (esquerda/direita e frente/traseira) e a sequência de entrada/saída por pedido. */
export function calcularEquilibrioCarga(
  veiculo: Pick<DadosCubagemVeiculo, 'comprimento_interno_cm' | 'largura_interna_cm'>,
  posicoes: PosicaoCarga[],
): EquilibrioCarga {
  const largura = Number(veiculo.largura_interna_cm) || 1;
  const comprimento = Number(veiculo.comprimento_interno_cm) || 1;
  const meioX = largura / 2;
  const meioZ = comprimento / 2;

  let pesoTotal = 0;
  let pesoEsq = 0;
  let pesoFrente = 0;
  let somaMomentoX = 0;

  const porPedido = new Map<number, { volumes: number; pesoKg: number; entMin: number; entMax: number; saiMin: number; saiMax: number }>();

  for (const p of posicoes) {
    const peso = Math.max(0, p.peso);
    pesoTotal += peso;
    const cx = p.x + p.largura / 2;
    somaMomentoX += peso * cx;

    const fracaoEsq = p.largura > EPS ? Math.max(0, Math.min(p.x + p.largura, meioX) - p.x) / p.largura : 0.5;
    const fracaoFrente = p.comprimento > EPS ? Math.max(0, Math.min(p.z + p.comprimento, meioZ) - p.z) / p.comprimento : 0.5;
    pesoEsq += peso * fracaoEsq;
    pesoFrente += peso * fracaoFrente;

    const ord = Math.max(1, Math.round(p.ordemEntrega ?? 1));
    const ent = p.sequencia ?? 1;
    const sai = p.ordemSaida ?? 1;
    const atual = porPedido.get(ord);
    if (!atual) {
      porPedido.set(ord, { volumes: 1, pesoKg: peso, entMin: ent, entMax: ent, saiMin: sai, saiMax: sai });
    } else {
      atual.volumes += 1;
      atual.pesoKg += peso;
      atual.entMin = Math.min(atual.entMin, ent);
      atual.entMax = Math.max(atual.entMax, ent);
      atual.saiMin = Math.min(atual.saiMin, sai);
      atual.saiMax = Math.max(atual.saiMax, sai);
    }
  }

  const esquerdaPct = pesoTotal > EPS ? (pesoEsq / pesoTotal) * 100 : 50;
  const direitaPct = pesoTotal > EPS ? 100 - esquerdaPct : 50;
  const frentePct = pesoTotal > EPS ? (pesoFrente / pesoTotal) * 100 : 50;
  const traseiraPct = pesoTotal > EPS ? 100 - frentePct : 50;
  const cgX = pesoTotal > EPS ? somaMomentoX / pesoTotal : meioX;
  const desvioLateralPct = meioX > EPS ? (Math.abs(cgX - meioX) / meioX) * 100 : 0;

  const status: EquilibrioCarga['status'] =
    desvioLateralPct <= 10 && traseiraPct <= 62
      ? 'equilibrada'
      : desvioLateralPct <= 22 && traseiraPct <= 75
        ? 'atencao'
        : 'desbalanceada';

  const resumoPedidos: ResumoPedidoCarga[] = [...porPedido.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([ordemEntrega, r]) => ({
      ordemEntrega,
      volumes: r.volumes,
      pesoKg: r.pesoKg,
      entradaDe: r.entMin,
      entradaAte: r.entMax,
      saidaDe: r.saiMin,
      saidaAte: r.saiMax,
    }));

  const seguranca = avaliarSegurancaCarga(veiculo, posicoes);
  return { esquerdaPct, direitaPct, frentePct, traseiraPct, desvioLateralPct, status, seguranca, resumoPedidos };
}

/** Empilhamento 3D respeitando permissão de empilhamento, limite de peso suportado em cima (com propagação entre camadas) e sustentação física. */
export function simularCarga(veiculo: DadosCubagemVeiculo, linhas: VolumeCarga[]): ResultadoCarga {
  const erro = validarMontagem(veiculo, linhas);
  if (erro) throw new Error(erro);
  const comprimento = Number(veiculo.comprimento_interno_cm), largura = Number(veiculo.largura_interna_cm), altura = Number(veiculo.altura_interna_cm);
  const capacidade = capacidadeEfetivaPesoKg(veiculo) ?? 0;
  const grupoDe = (l: VolumeCarga) => l.grupoId || l.id;
  const grupoDaPos = (p: PosicaoCarga) => p.grupoId || p.linhaId;
  const ordemDe = (l: VolumeCarga) => (l.semSecaoEntrega ? 1 : Math.max(1, Math.round(l.ordemEntrega ?? 1)));
  const linhasAgrupadas = linhas.filter(l => l.manterAgrupado);
  // Só libera empilhar outros produtos sobre blocos agrupados quando todos os blocos aceitam (separação por produto)
  const empilharSobreBlocos = linhasAgrupadas.length > 0 && linhasAgrupadas.every(l => l.blocoAbertoEmCima);
  const quantidadePorGrupo = new Map<string, number>();
  for (const l of linhas) quantidadePorGrupo.set(grupoDe(l), (quantidadePorGrupo.get(grupoDe(l)) ?? 0) + l.quantidade);
  const pendentes: ResultadoCarga['pendentes'] = [], candidatos: { linha: VolumeCarga; id: string }[] = [];
  let pesoCandidato = 0;
  let algumPermiteEmpilhar = false;
  for (const l of linhas) {
    if (l.permiteEmpilharEmCima) algumPermiteEmpilhar = true;
    let excesso = 0;
    const cabeAlgumaOrientacao = orientacoesPermitidas(l).some(
      o => o.w <= largura + EPS && o.d <= comprimento + EPS && o.h <= altura + EPS,
    );
    if (!cabeAlgumaOrientacao) {
      const temTrava = Boolean(l.sentidoObrigatorio && l.sentidoObrigatorio !== 'livre');
      pendentes.push({
        linhaId: l.id,
        nome: l.nome,
        quantidade: l.quantidade,
        motivo: temTrava ? 'Não cabe no sentido obrigatório escolhido' : 'Dimensões maiores que o compartimento',
      });
      continue;
    }
    for (let i = 0; i < l.quantidade; i++) {
      if (pesoCandidato + l.peso > capacidade + 1e-8) { excesso++; continue; }
      pesoCandidato += l.peso; candidatos.push({ linha: l, id: `${l.id}:${i}` });
    }
    if (excesso) pendentes.push({ linhaId: l.id, nome: l.nome, quantidade: excesso, motivo: 'Limite de peso atingido' });
  }

  // Ordena itens por ordem de entrega decrescente (última entrega entra primeiro no fundo; 1ª entrega fica perto da porta),
  // e dentro de cada entrega prioriza bases empilháveis e itens mais pesados embaixo para manter o centro de gravidade baixo.
  // modoBlocos: 'primeiro' aloca itens agrupados antes dos demais, 'ultimo' depois; em ambos cada bloco agrupado fica fechado
  type ModoBlocos = false | 'primeiro' | 'ultimo';
  const ordenarCandidatos = (lista: typeof candidatos, agruparPrimeiro: ModoBlocos) => [...lista].sort((a, b) => {
    const ordA = ordemDe(a.linha);
    const ordB = ordemDe(b.linha);
    if (ordA !== ordB) return ordB - ordA;
    if (agruparPrimeiro) {
      const agA = a.linha.manterAgrupado ? 1 : 0;
      const agB = b.linha.manterAgrupado ? 1 : 0;
      if (agA !== agB) return agruparPrimeiro === 'ultimo' ? agA - agB : agB - agA;
      if (grupoDe(a.linha) !== grupoDe(b.linha) && (a.linha.manterAgrupado || b.linha.manterAgrupado)) {
        // mantém as unidades de cada item agrupado consecutivas na fila
        const capA0 = a.linha.permiteEmpilharEmCima ? 1 : 0, capB0 = b.linha.permiteEmpilharEmCima ? 1 : 0;
        if (capA0 !== capB0) return capB0 - capA0;
        if (Math.abs(a.linha.peso - b.linha.peso) > EPS) return b.linha.peso - a.linha.peso;
        return grupoDe(a.linha).localeCompare(grupoDe(b.linha));
      }
    }
    const empA = a.linha.permiteEmpilharEmCima ? 1 : 0;
    const empB = b.linha.permiteEmpilharEmCima ? 1 : 0;
    if (empA !== empB) return empB - empA;
    const capA = a.linha.permiteEmpilharEmCima ? (a.linha.pesoMaximoEmCimaKg ?? Number.POSITIVE_INFINITY) : -1;
    const capB = b.linha.permiteEmpilharEmCima ? (b.linha.pesoMaximoEmCimaKg ?? Number.POSITIVE_INFINITY) : -1;
    if (capA !== capB) return capB - capA;
    if (Math.abs(a.linha.peso - b.linha.peso) > EPS) return b.linha.peso - a.linha.peso;
    const areaA = a.linha.largura * a.linha.comprimento;
    const areaB = b.linha.largura * b.linha.comprimento;
    if (Math.abs(areaA - areaB) > EPS) return areaB - areaA;
    return a.linha.id.localeCompare(b.linha.id);
  });
  const temAlgumAgrupado = linhas.some(l => l.manterAgrupado);

  const motivoSemEspaco = algumPermiteEmpilhar ? 'Sem espaço livre (piso e empilhamento)' : 'Sem espaço livre no piso';
  const meioX = largura / 2;
  const ordensDistintas = new Set(candidatos.map(c => ordemDe(c.linha))).size;

  const rodarTentativa = (preferirRotacionado: boolean, balancearLateral: boolean, agruparPrimeiro: ModoBlocos = false) => {
    const filaCandidatos = ordenarCandidatos(candidatos, agruparPrimeiro);
    const alocadas: CaixaAlocada[] = [];
    const naoAlocados: VolumeCarga[] = [];
    const pontos: { x: number; y: number; z: number }[] = [{ x: 0, y: 0, z: 0 }];
    const pontosVistos = new Set<string>(['0|0|0']);
    let pesoAcumulado = 0;
    let pesoMetadeFrente = 0;
    let momentoXAcumulado = 0;
    let ordemAnterior: number | null = null;
    let zFronteiraEntrega = 0;
    let zFronteiraBlocoAgrupado = 0;
    let linhaAnteriorId: string | null = null;
    let linhaAnteriorAgrupada = false;

    const adicionarPonto = (x: number, y: number, z: number) => {
      if (x < -EPS || y < -EPS || z < -EPS || x >= largura - EPS || y >= altura - EPS || z >= comprimento - EPS) return;
      const rx = Math.round(x * 100) / 100;
      const ry = Math.round(y * 100) / 100;
      const rz = Math.round(z * 100) / 100;
      const chave = `${rx}|${ry}|${rz}`;
      if (pontosVistos.has(chave)) return;
      pontosVistos.add(chave);
      pontos.push({ x: rx, y: ry, z: rz });
    };

    for (const cand of filaCandidatos) {
      const l = cand.linha;
      if (agruparPrimeiro && linhaAnteriorId !== null && linhaAnteriorId !== grupoDe(l) && (linhaAnteriorAgrupada || l.manterAgrupado) && alocadas.length > 0) {
        // Fecha o bloco do item agrupado: nada que venha depois pode entrar nos vãos dele (parede virtual em Z)
        const zMaxAnterior = alocadas.reduce((m, c) => Math.max(m, c.pos.z + c.pos.comprimento), 0);
        if (zMaxAnterior > zFronteiraBlocoAgrupado) {
          zFronteiraBlocoAgrupado = zMaxAnterior;
          adicionarPonto(0, 0, zFronteiraBlocoAgrupado);
        }
      }
      linhaAnteriorId = grupoDe(l);
      linhaAnteriorAgrupada = Boolean(l.manterAgrupado);
      const ordemEntrega = ordemDe(l);
      const qtdGrupo = quantidadePorGrupo.get(grupoDe(l)) ?? l.quantidade;
      if (ordemAnterior !== null && ordemEntrega < ordemAnterior && alocadas.length > 0) {
        // Avança a fronteira longitudinal para que o próximo pedido (que sai antes) fique mais perto da porta
        zFronteiraEntrega = alocadas.reduce((m, c) => Math.max(m, c.pos.z + c.pos.comprimento), 0);
        adicionarPonto(0, 0, zFronteiraEntrega);
      }
      ordemAnterior = ordemEntrega;

      const orientacoes = orientacoesPermitidas(l, preferirRotacionado);

      // Carregamento sempre da frente (cabine, z=0) para o fundo (porta, z crescente), de baixo para cima
      const pontosOrdenados = [...pontos].sort((a, b) => (
        a.z - b.z || a.y - b.y || a.x - b.x
      ));

      let melhor: {
        x: number; y: number; z: number; w: number; d: number; h: number; eixoCilindro?: 'y' | 'x' | 'z';
        suportes: { idx: number; fracao: number }[];
        acrescimos?: Map<number, number>;
        score: number;
      } | null = null;
      const mesmasLinha = l.manterAgrupado ? alocadas.filter(a => grupoDaPos(a.pos) === grupoDe(l)).map(a => a.pos) : [];
      const alocadasPos = alocadas.map(a => a.pos);

      const avaliarCandidato = (
        xCand: number, yCand: number, zCand: number,
        o: { w: number; d: number; h: number; eixoCilindro?: 'y' | 'x' | 'z' },
        suportes: { idx: number; fracao: number }[],
        acrescimos: Map<number, number> | undefined,
        emBerco: boolean,
      ) => {
        // Item agrupado forma um bloco fechado: outros produtos não entram nos vãos nem ao lado dele.
        // Na separação por produto (blocoAbertoEmCima) só o piso é exclusivo: outro produto pode ir em cima (yCand > 0).
        if (agruparPrimeiro && (!empilharSobreBlocos || yCand <= EPS) && zCand + EPS < zFronteiraBlocoAgrupado) return;
        const contencao = checarContencaoVolume(xCand, yCand, zCand, o.w, o.d, o.h, largura, alocadasPos);
        // Segurança física: a carga avança sempre da frente (cabine) para o fundo (porta).
        // Exige apoio frontal (parede da cabine ou volume imediatamente à frente) tanto no piso quanto empilhado
        // (exceto cilindro encaixado em berço entre dois cilindros), evitando pilhas presas/soltas na porta.
        // Permite também completar a mesma fileira transversal de parede a parede quando a seção anterior
        // era mais estreita que a largura do baú (fronteira de seção ou encostado lateralmente na mesma fileira Z).
        const naFronteiraSecao =
          (agruparPrimeiro && zFronteiraBlocoAgrupado > EPS && Math.abs(zCand - zFronteiraBlocoAgrupado) <= FOLGA_CONTATO_CM)
          || (ordensDistintas > 1 && zFronteiraEntrega > EPS && Math.abs(zCand - zFronteiraEntrega) <= FOLGA_CONTATO_CM);
        const completaFileiraTransversal =
          (contencao.apoiadoEsquerda || contencao.apoiadoDireita)
          && (naFronteiraSecao || alocadasPos.some(v =>
            Math.abs(v.z - zCand) <= FOLGA_CONTATO_CM
            && sobrepoeIntervalo(yCand, yCand + o.h, v.y, v.y + v.altura, Math.min(o.h, v.altura) * 0.25)
            && (Math.abs(v.x + v.largura - xCand) <= FOLGA_CONTATO_CM || Math.abs(xCand + o.w - v.x) <= FOLGA_CONTATO_CM),
          ));
        if (!emBerco && !contencao.apoiadoFrente && !completaFileiraTransversal) {
          return;
        }
        if (yCand <= EPS && !contencao.apoiadoEsquerda && !contencao.apoiadoDireita) {
          return;
        }
        if (!balancearLateral) {
          melhor = {
            x: xCand, y: yCand, z: zCand, w: o.w, d: o.d, h: o.h,
            ...(o.eixoCilindro ? { eixoCilindro: o.eixoCilindro } : {}),
            suportes, acrescimos,
            score: 0,
          };
          return;
        }
        const novoPeso = pesoAcumulado + l.peso;
        const novoCgX = novoPeso > EPS ? (momentoXAcumulado + l.peso * (xCand + o.w / 2)) / novoPeso : meioX;
        const desvioX = meioX > EPS ? Math.abs(novoCgX - meioX) / meioX : 0;
        const penalidadePedido = ordensDistintas > 1 && yCand <= EPS && zCand + EPS < zFronteiraEntrega ? 1000 : 0;
        let bonusAgrupamento = 0;
        if (l.manterAgrupado) {
          if (mesmasLinha.length > 0) {
            const encostaPorSuporte = suportes.some(s => { const sp = alocadas[s.idx]?.pos; return Boolean(sp) && grupoDaPos(sp!) === grupoDe(l); });
            const encostaMesmo = encostaPorSuporte || mesmasLinha.some(m => {
              const contX = (Math.abs(m.x + m.largura - xCand) <= FOLGA_CONTATO_CM || Math.abs(xCand + o.w - m.x) <= FOLGA_CONTATO_CM)
                && sobrepoeIntervalo(zCand, zCand + o.d, m.z, m.z + m.comprimento, 1)
                && sobrepoeIntervalo(yCand, yCand + o.h, m.y, m.y + m.altura, 1);
              const contZ = (Math.abs(m.z + m.comprimento - zCand) <= FOLGA_CONTATO_CM || Math.abs(zCand + o.d - m.z) <= FOLGA_CONTATO_CM)
                && sobrepoeIntervalo(xCand, xCand + o.w, m.x, m.x + m.largura, 1)
                && sobrepoeIntervalo(yCand, yCand + o.h, m.y, m.y + m.altura, 1);
              const contY = (Math.abs(m.y + m.altura - yCand) <= FOLGA_CONTATO_CM || Math.abs(yCand + o.h - m.y) <= FOLGA_CONTATO_CM)
                && sobrepoeIntervalo(xCand, xCand + o.w, m.x, m.x + m.largura, 1)
                && sobrepoeIntervalo(zCand, zCand + o.d, m.z, m.z + m.comprimento, 1);
              return contX || contZ || contY;
            });
            const cxCand = xCand + o.w / 2;
            const czCand = zCand + o.d / 2;
            const centroX = mesmasLinha.reduce((s, m) => s + m.x + m.largura / 2, 0) / mesmasLinha.length;
            const centroZ = mesmasLinha.reduce((s, m) => s + m.z + m.comprimento / 2, 0) / mesmasLinha.length;
            const distCentro = Math.hypot(cxCand - centroX, czCand - centroZ);
            const minDist = Math.min(...mesmasLinha.map(m => Math.hypot(cxCand - (m.x + m.largura / 2), czCand - (m.z + m.comprimento / 2))));
            const escalaDist = Math.max(largura, comprimento, 1);
            bonusAgrupamento = encostaMesmo
              ? -450 + (distCentro / escalaDist) * 40
              : 600 + (minDist / escalaDist) * 200;
          } else if (qtdGrupo > 1) {
            // Evita iniciar um bloco agrupado em um nicho isolado onde não caiba nenhuma unidade vizinha
            const cabeVizinho = (vx: number, vy: number, vz: number) =>
              vx >= -EPS && vx + o.w <= largura + EPS
              && vy >= -EPS && vy + o.h <= altura + EPS
              && vz >= -EPS && vz + o.d <= comprimento + EPS
              && !colide3D(vx, vy, vz, o.w, o.h, o.d, alocadas, l.formato, o.eixoCilindro);
            const temEspacoGrupo =
              cabeVizinho(xCand + o.w, yCand, zCand)
              || cabeVizinho(xCand - o.w, yCand, zCand)
              || cabeVizinho(xCand, yCand, zCand + o.d)
              || (Boolean(l.permiteEmpilharEmCima) && cabeVizinho(xCand, yCand + o.h, zCand));
            if (!temEspacoGrupo) {
              bonusAgrupamento = 350;
            }
            // Evita iniciar um bloco agrupado em cima de outros produtos quando a superfície superior não comporta todas as unidades
            if (yCand > EPS) {
              const suportesMesmaAltura = alocadas.filter(c =>
                c.permiteEmpilharEmCima && Math.abs(c.pos.y + c.pos.altura - yCand) <= FOLGA_CONTATO_CM
              );
              const areaSuperficie = suportesMesmaAltura.reduce((s, c) => s + c.pos.largura * c.pos.comprimento, 0);
              const camadasPossiveis = l.permiteEmpilharEmCima ? Math.max(1, Math.floor((altura - yCand + EPS) / o.h)) : 1;
              const capacidadeEstimada = Math.floor(areaSuperficie / Math.max(o.w * o.d, 1)) * camadasPossiveis;
              if (capacidadeEstimada < qtdGrupo) {
                bonusAgrupamento += 500;
              }
            }
          }
        }
        const cilindroDeitado = l.formato === 'cilindrico' && (o.eixoCilindro === 'x' || o.eixoCilindro === 'z');
        const cilindroLongitudinal = l.formato === 'cilindrico' && o.eixoCilindro === 'z';
        const cilindroTransversal = l.formato === 'cilindrico' && o.eixoCilindro === 'x';
        // Cilindros deitados completam camada por camada na mesma seção Z (piso e depois berço até o teto)
        // sem vazar pelo piso em direção à porta antes de subir na seção atual
        const bonusBerco = cilindroDeitado
          ? (yCand <= EPS
            ? -48
            : emBerco
              ? -42 - (contencao.apoiadoEsquerda || contencao.apoiadoDireita ? 2 : 0)
              : (contencao.apoiadoEsquerda && contencao.apoiadoDireita ? -12 : 0))
          : 0;
        // Sempre prioriza cilindros rolando no sentido das laterais do veículo (eixo Z, travados pelas paredes laterais)
        const bonusCilindroLateral = cilindroLongitudinal ? -30 : 0;
        // Cilindro deitado no eixo X (transversal) tende a rolar longitudinalmente em direção à porta ao acelerar;
        // penaliza forte frente ao eixo Z (travado pelas paredes laterais fixas) e ao cilindro em pé.
        const penalidadeTransversal = cilindroTransversal ? 140 : 0;
        // Proteção contra excesso de peso no eixo dianteiro: só evita empilhar mais na metade da frente
        // quando o peso na metade dianteira já ultrapassaria 55% da capacidade útil do veículo.
        const meioZ = comprimento / 2;
        const fracaoFrenteCand = o.d > EPS ? Math.max(0, Math.min(zCand + o.d, meioZ) - zCand) / o.d : 0;
        const excessoEixoDianteiro = yCand > EPS && fracaoFrenteCand > 0.25 && (pesoMetadeFrente + l.peso * fracaoFrenteCand) > capacidade * 0.55;
        const penalidadeEixoDianteiro = excessoEixoDianteiro ? 120 : 0;
        // Bônus de segurança: prioriza travamento completo (fechar a largura sem vão) e apoio mútuo (um produto encostado no outro)
        // (para cilindro transversal, encostar as pontas nas laterais não impede rolagem longitudinal)
        const encostaParedeLateral = xCand <= FOLGA_CONTATO_CM || xCand + o.w >= largura - FOLGA_CONTATO_CM;
        // Fileiras superiores parciais também devem apoiar na lateral do veículo (ou em volume já apoiado),
        // evitando ilhas soltas no centro do baú.
        const penalidadeSemApoioLateral =
          !emBerco && !contencao.apoiadoEsquerda && !contencao.apoiadoDireita ? 150 : 0;
        const bonusTravamento =
          (!cilindroTransversal && contencao.apoiadoEsquerda && contencao.apoiadoDireita ? -30 : 0)
          + (contencao.encostaOutroLateral ? -15 : 0)
          + (!cilindroTransversal && !contencao.encostaOutroLateral && encostaParedeLateral ? -10 : 0)
          + (yCand > EPS && contencao.apoiadoFrente ? -5 : 0);
        // Compactação em paredes da frente para o fundo: avançar em Z custa mais do que subir em altura (Y)
        // dentro da mesma seção, empilhando caixas e rolos na frente para sobrar espaço livre e reto no fundo.
        const custoAvancoZ = (zCand / Math.min(comprimento, 400)) * 220;
        const pesoAltura = cilindroDeitado ? 40 : (l.permiteEmpilharEmCima ? 20 : 12);
        const score =
          penalidadePedido
          + penalidadeTransversal
          + penalidadeEixoDianteiro
          + penalidadeSemApoioLateral
          + bonusCilindroLateral
          + custoAvancoZ
          + (yCand / altura) * pesoAltura
          + bonusTravamento
          + bonusBerco
          + bonusAgrupamento
          + desvioX * 6;

        if (!melhor || score < melhor.score - EPS) {
          melhor = {
            x: xCand, y: yCand, z: zCand, w: o.w, d: o.d, h: o.h,
            ...(o.eixoCilindro ? { eixoCilindro: o.eixoCilindro } : {}),
            suportes, acrescimos,
            score,
          };
        }
      };

      // Para itens cilíndricos deitados, testa encaixe no rebaixo (berço) entre pares de cilindros paralelos
      if (l.formato === 'cilindrico') {
        for (const o of orientacoes) {
          if (o.eixoCilindro !== 'z' && o.eixoCilindro !== 'x') continue;
          const bercos = gerarPontosBercoCilindro(o, l.peso, ordemEntrega, largura, comprimento, altura, alocadas);
          for (const b of bercos) {
            avaliarCandidato(b.x, b.y, b.z, o, b.suportes, b.acrescimos, true);
            if (!balancearLateral && melhor) break;
          }
          if (!balancearLateral && melhor) break;
        }
      }

      for (const pt of pontosOrdenados) {
        if (!balancearLateral && melhor) break;
        if (agruparPrimeiro && (!empilharSobreBlocos || pt.y <= EPS) && pt.z + EPS < zFronteiraBlocoAgrupado) continue;
        for (const o of orientacoes) {
          if (pt.y + o.h > altura + EPS) continue;
          if (pt.z + o.d > comprimento + EPS) continue;

          // Testa o ponto atual, a lateral direita e encostos à esquerda de volumes já colocados na mesma altura
          const xsSet = new Set<number>([pt.x]);
          if (balancearLateral) {
            const xDir = Math.round((largura - o.w) * 100) / 100;
            if (xDir >= -EPS) xsSet.add(Math.max(0, xDir));
            for (const c of alocadas) {
              if (Math.abs(c.pos.y - pt.y) <= EPS && sobrepoeIntervalo(pt.z, pt.z + o.d, c.pos.z, c.pos.z + c.pos.comprimento, 1)) {
                const xEncostoEsq = Math.round((c.pos.x - o.w) * 100) / 100;
                if (xEncostoEsq >= -EPS) xsSet.add(Math.max(0, xEncostoEsq));
                if (l.manterAgrupado && grupoDaPos(c.pos) === grupoDe(l)) {
                  const xEncostoDir = Math.round((c.pos.x + c.pos.largura) * 100) / 100;
                  if (xEncostoDir + o.w <= largura + EPS) xsSet.add(xEncostoDir);
                }
              }
            }
          }

          for (const xCand of xsSet) {
            if (xCand < -EPS || xCand + o.w > largura + EPS) continue;
            if (colide3D(xCand, pt.y, pt.z, o.w, o.h, o.d, alocadas, l.formato, o.eixoCilindro)) continue;
            const checagem = verificarApoioEPeso(xCand, pt.y, pt.z, o.w, o.d, l.peso, ordemEntrega, alocadas, l.formato, o.eixoCilindro);
            if (!checagem.ok) continue;
            avaliarCandidato(xCand, pt.y, pt.z, o, checagem.suportes, checagem.acrescimos, false);
            if (!balancearLateral && melhor) break;
          }
          if (!balancearLateral && melhor) break;
        }
      }

      if (!melhor) {
        naoAlocados.push(l);
        continue;
      }

      pesoAcumulado += l.peso;
      const meioZAtual = comprimento / 2;
      const fracaoFrenteAloc = melhor.d > EPS ? Math.max(0, Math.min(melhor.z + melhor.d, meioZAtual) - melhor.z) / melhor.d : 0;
      pesoMetadeFrente += l.peso * fracaoFrenteAloc;
      momentoXAcumulado += l.peso * (melhor.x + melhor.w / 2);

      const pos: PosicaoCarga = {
        id: cand.id, linhaId: l.id, nome: l.nome, x: melhor.x, y: melhor.y, z: melhor.z,
        largura: melhor.w, comprimento: melhor.d, altura: melhor.h, peso: l.peso,
        formato: l.formato, tipo: l.tipo,
        embalagem: inferirTipoMercadoria(l.formato, l.tipo, l.embalagem),
        ...(melhor.eixoCilindro ? { eixoCilindro: melhor.eixoCilindro } : {}),
        ...(l.sentidoObrigatorio && l.sentidoObrigatorio !== 'livre' ? { sentidoObrigatorio: l.sentidoObrigatorio } : {}),
        destino: l.destino || '',
        cliente: l.cliente || '',
        fragil: Boolean(l.fragil),
        ordemEntrega: Math.max(1, Math.round(l.ordemEntrega ?? 1)),
        ...(l.pedidoId ? { pedidoId: l.pedidoId } : {}),
        ...(l.pedidoRotulo ? { pedidoRotulo: l.pedidoRotulo } : {}),
        ...(l.grupoId ? { grupoId: l.grupoId } : {}),
      };
      const idxNova = alocadas.length;
      alocadas.push({
        idx: idxNova,
        pos,
        permiteEmpilharEmCima: Boolean(l.permiteEmpilharEmCima),
        pesoMaximoEmCimaKg: l.permiteEmpilharEmCima ? (l.pesoMaximoEmCimaKg ?? null) : null,
        pesoAcimaKg: 0,
        ordemEntrega,
        suportes: melhor.suportes,
      });
      if (melhor.acrescimos) {
        for (const [idxSup, delta] of melhor.acrescimos.entries()) {
          alocadas[idxSup]!.pesoAcimaKg += delta;
        }
      }

      adicionarPonto(melhor.x + melhor.w, melhor.y, melhor.z);
      if (melhor.x > EPS) adicionarPonto(0, melhor.y, melhor.z);
      adicionarPonto(melhor.x, melhor.y, melhor.z + melhor.d);
      adicionarPonto(0, melhor.y, melhor.z + melhor.d);
      if (melhor.y > EPS) {
        adicionarPonto(melhor.x + melhor.w, 0, melhor.z);
        adicionarPonto(melhor.x, 0, melhor.z + melhor.d);
      }
      if (l.permiteEmpilharEmCima) {
        const ehCilindroDeitado = l.formato === 'cilindrico' && (melhor.eixoCilindro === 'x' || melhor.eixoCilindro === 'z');
        if (!ehCilindroDeitado) {
          adicionarPonto(melhor.x, melhor.y + melhor.h, melhor.z);
        }
      }

      if (pontos.length > 600) {
        pontos.sort((a, b) => a.y - b.y || a.z - b.z || a.x - b.x);
        pontos.length = 450;
      }
    }
    return { alocadas, naoAlocados };
  };

  const tentativas = temAlgumAgrupado
    ? [rodarTentativa(false, true, 'primeiro'), rodarTentativa(false, true, false)]
    : [rodarTentativa(false, true), rodarTentativa(true, true)];
  if (temAlgumAgrupado && tentativas[0]!.naoAlocados.length > 0) {
    tentativas.push(rodarTentativa(false, true, 'ultimo'));
  }
  if (temAlgumAgrupado && tentativas.every(t => t.naoAlocados.length > 0)) {
    tentativas.push(rodarTentativa(true, true, 'primeiro'));
  }
  if (temAlgumAgrupado && tentativas.every(t => t.naoAlocados.length > 0)) {
    tentativas.push(rodarTentativa(true, true, false));
  }
  // Uma única linha também tenta pilhas alinhadas, sem deslocamentos laterais
  // para equilibrar o peso que acabem desperdiçando espaço entre fileiras.
  const cargaHomogenea = linhas.length === 1 && !temAlgumAgrupado;
  if (cargaHomogenea || tentativas.every(t => t.naoAlocados.length > 0)) {
    tentativas.push(rodarTentativa(false, false));
    tentativas.push(rodarTentativa(true, false));
  }
  const medirExtensaoAgrupados = (itens: CaixaAlocada[]): number => {
    const idsAgrupados = new Set(linhas.filter(l => l.manterAgrupado).map(grupoDe));
    if (idsAgrupados.size === 0) return 0;
    let totalSpan = 0;
    for (const lid of idsAgrupados) {
      const grupo = itens.filter(i => grupoDaPos(i.pos) === lid);
      if (grupo.length <= 1) continue;
      const minZ = Math.min(...grupo.map(g => g.pos.z));
      const maxZ = Math.max(...grupo.map(g => g.pos.z + g.pos.comprimento));
      totalSpan += maxZ - minZ;
    }
    return totalSpan;
  };
  const contarDesagrupados = (itens: CaixaAlocada[]): number => {
    const idsAgrupados = new Set(linhas.filter(l => l.manterAgrupado).map(grupoDe));
    if (idsAgrupados.size === 0) return 0;
    let extras = 0;
    for (const lid of idsAgrupados) {
      const grupo = itens.filter(i => grupoDaPos(i.pos) === lid);
      if (grupo.length <= 1) continue;
      const visitados = new Set<number>();
      let componentes = 0;
      const encostam = (a: CaixaAlocada, b: CaixaAlocada) => {
        if (a.suportes.some(s => s.idx === b.idx) || b.suportes.some(s => s.idx === a.idx)) return true;
        const pa = a.pos;
        const pb = b.pos;
        const cx = (Math.abs(pa.x + pa.largura - pb.x) <= FOLGA_CONTATO_CM || Math.abs(pb.x + pb.largura - pa.x) <= FOLGA_CONTATO_CM)
          && sobrepoeIntervalo(pa.z, pa.z + pa.comprimento, pb.z, pb.z + pb.comprimento, 1)
          && sobrepoeIntervalo(pa.y, pa.y + pa.altura, pb.y, pb.y + pb.altura, 1);
        const cz = (Math.abs(pa.z + pa.comprimento - pb.z) <= FOLGA_CONTATO_CM || Math.abs(pb.z + pb.comprimento - pa.z) <= FOLGA_CONTATO_CM)
          && sobrepoeIntervalo(pa.x, pa.x + pa.largura, pb.x, pb.x + pb.largura, 1)
          && sobrepoeIntervalo(pa.y, pa.y + pa.altura, pb.y, pb.y + pb.altura, 1);
        const cy = (Math.abs(pa.y + pa.altura - pb.y) <= FOLGA_CONTATO_CM || Math.abs(pb.y + pb.altura - pa.y) <= FOLGA_CONTATO_CM)
          && sobrepoeIntervalo(pa.x, pa.x + pa.largura, pb.x, pb.x + pb.largura, 1)
          && sobrepoeIntervalo(pa.z, pa.z + pa.comprimento, pb.z, pb.z + pb.comprimento, 1);
        return cx || cz || cy;
      };
      for (let i = 0; i < grupo.length; i++) {
        if (visitados.has(i)) continue;
        componentes++;
        const fila = [i];
        visitados.add(i);
        while (fila.length > 0) {
          const u = fila.shift()!;
          for (let j = 0; j < grupo.length; j++) {
            if (!visitados.has(j) && encostam(grupo[u]!, grupo[j]!)) {
              visitados.add(j);
              fila.push(j);
            }
          }
        }
      }
      extras += Math.max(0, componentes - 1);
    }
    return extras;
  };
  // Conta volumes de outros produtos intercalados na seção longitudinal ocupada por um item agrupado
  const contarIntercalados = (itens: CaixaAlocada[]): number => {
    const idsAgrupados = new Set(linhas.filter(l => l.manterAgrupado).map(grupoDe));
    if (idsAgrupados.size === 0) return 0;
    let total = 0;
    for (const lid of idsAgrupados) {
      const grupo = itens.filter(i => grupoDaPos(i.pos) === lid);
      if (grupo.length <= 1) continue;
      const z0 = Math.min(...grupo.map(g => g.pos.z)), z1 = Math.max(...grupo.map(g => g.pos.z + g.pos.comprimento));
      for (const o of itens) {
        if (grupoDaPos(o.pos) === lid) continue;
        // Volume empilhado em cima do bloco não quebra a separação: só conta o que divide o piso da seção
        if (empilharSobreBlocos && o.pos.y > EPS) continue;
        // O bloco agrupado ocupa sua própria seção do baú: outro produto ao lado ou nos vãos dele conta como intercalado
        if (sobrepoeIntervalo(o.pos.z, o.pos.z + o.pos.comprimento, z0, z1, 5)) total++;
      }
    }
    return total;
  };
  const escolhida = tentativas.reduce((best, cur) => {
    if (cur.alocadas.length !== best.alocadas.length) {
      return cur.alocadas.length > best.alocadas.length ? cur : best;
    }
    const desagCur = contarDesagrupados(cur.alocadas);
    const desagBest = contarDesagrupados(best.alocadas);
    if (desagCur !== desagBest) {
      return desagCur < desagBest ? cur : best;
    }
    if (temAlgumAgrupado) {
      const intCur = contarIntercalados(cur.alocadas);
      const intBest = contarIntercalados(best.alocadas);
      if (intCur !== intBest) return intCur < intBest ? cur : best;
      const spanCur = medirExtensaoAgrupados(cur.alocadas);
      const spanBest = medirExtensaoAgrupados(best.alocadas);
      if (Math.abs(spanCur - spanBest) > 10) {
        return spanCur < spanBest ? cur : best;
      }
    }
    const eqCur = calcularEquilibrioCarga(veiculo, cur.alocadas.map(a => a.pos));
    const eqBest = calcularEquilibrioCarga(veiculo, best.alocadas.map(a => a.pos));
    if (eqCur.seguranca.soltos !== eqBest.seguranca.soltos) {
      return eqCur.seguranca.soltos < eqBest.seguranca.soltos ? cur : best;
    }
    if (cargaHomogenea) {
      const extensao = (itens: CaixaAlocada[]) => itens.reduce((m, a) => Math.max(m, a.pos.z + a.pos.comprimento), 0);
      const delta = extensao(cur.alocadas) - extensao(best.alocadas);
      if (Math.abs(delta) > EPS) return delta < 0 ? cur : best;
    }
    if (eqCur.seguranca.travados !== eqBest.seguranca.travados) {
      return eqCur.seguranca.travados > eqBest.seguranca.travados ? cur : best;
    }
    return eqCur.desvioLateralPct < eqBest.desvioLateralPct - 0.1 ? cur : best;
  });

  for (const l of escolhida.naoAlocados) {
    const existente = pendentes.find(p => p.linhaId === l.id && p.motivo === motivoSemEspaco);
    if (existente) existente.quantidade++;
    else pendentes.push({ linhaId: l.id, nome: l.nome, quantidade: 1, motivo: motivoSemEspaco });
  }

  const posicoes = escolhida.alocadas.map(a => a.pos);
  const ordemCarga = new Map(escolhida.alocadas.map(a => [a.pos.id, a.ordemEntrega]));
  // Sequência de entrada (carregamento): último pedido primeiro, do fundo para a porta, de baixo para cima
  posicoes.sort((a, b) => (ordemCarga.get(b.id) ?? 1) - (ordemCarga.get(a.id) ?? 1) || a.z - b.z || a.y - b.y || a.x - b.x || b.peso - a.peso);
  const totalAlocadas = posicoes.length;
  posicoes.forEach((p, idx) => {
    p.sequencia = idx + 1;
    p.ordemSaida = totalAlocadas - idx;
  });
  const peso = posicoes.reduce((n,p) => n+p.peso,0);
  const volume = posicoes.reduce((n,p) => n+p.comprimento*p.largura*p.altura/1e6,0);
  const equilibrio = calcularEquilibrioCarga(veiculo, posicoes);
  return { posicoes, pendentes, peso, volume, ocupacao: volume / (comprimento*largura*altura/1e6) * 100, capacidade, veiculo: { ...veiculo }, equilibrio };
}
