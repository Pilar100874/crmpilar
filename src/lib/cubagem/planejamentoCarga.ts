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
  sequencia?: number;
}
export interface ResultadoCarga {
  posicoes: PosicaoCarga[]; pendentes: { linhaId: string; nome: string; quantidade: number; motivo: string }[];
  peso: number; volume: number; ocupacao: number; capacidade: number; veiculo: DadosCubagemVeiculo;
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
      return lista;
    }
  }

  const cilindro = formato === 'cilindrico';
  if (!permiteQualquerAngulo) {
    if (preferirRotacionado) {
      adicionar(D, W, H, cilindro ? 'y' : undefined);
      adicionar(W, D, H, cilindro ? 'y' : undefined);
    } else {
      adicionar(W, D, H, cilindro ? 'y' : undefined);
      adicionar(D, W, H, cilindro ? 'y' : undefined);
    }
    return lista;
  }

  if (cilindro) {
    const diam = Math.max(W, D);
    if (preferirRotacionado) {
      adicionar(H, diam, diam, 'x');
      adicionar(diam, H, diam, 'z');
      adicionar(diam, diam, H, 'y');
    } else {
      adicionar(diam, diam, H, 'y');
      adicionar(diam, H, diam, 'z');
      adicionar(H, diam, diam, 'x');
    }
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
): boolean {
  for (const c of alocadas) {
    const p = c.pos;
    if (
      x < p.x + p.largura - EPS && x + w > p.x + EPS &&
      y < p.y + p.altura - EPS && y + h > p.y + EPS &&
      z < p.z + p.comprimento - EPS && z + d > p.z + EPS
    ) {
      return true;
    }
  }
  return false;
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
  alocadas: CaixaAlocada[],
): { ok: boolean; suportes: { idx: number; fracao: number }[]; acrescimos?: Map<number, number> } {
  if (y <= EPS) return { ok: true, suportes: [] };
  const areaBase = w * d;
  let areaApoiada = 0;
  const contatos: { idx: number; area: number }[] = [];

  for (const c of alocadas) {
    const p = c.pos;
    if (Math.abs(p.y + p.altura - y) > 0.01) continue;
    const area = areaSobreposicaoXZ(x, w, z, d, p.x, p.largura, p.z, p.comprimento);
    if (area <= EPS) continue;
    if (!c.permiteEmpilharEmCima) return { ok: false, suportes: [] };
    areaApoiada += area;
    contatos.push({ idx: c.idx, area });
  }

  if (areaApoiada + EPS < areaBase * APOIO_MINIMO_RATIO || !contatos.length) {
    return { ok: false, suportes: [] };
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

/** Empilhamento 3D respeitando permissão de empilhamento, limite de peso suportado em cima (com propagação entre camadas) e sustentação física. */
export function simularCarga(veiculo: DadosCubagemVeiculo, linhas: VolumeCarga[]): ResultadoCarga {
  const erro = validarMontagem(veiculo, linhas);
  if (erro) throw new Error(erro);
  const comprimento = Number(veiculo.comprimento_interno_cm), largura = Number(veiculo.largura_interna_cm), altura = Number(veiculo.altura_interna_cm);
  const capacidade = capacidadeEfetivaPesoKg(veiculo) ?? 0;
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

  // Ordena itens para alocar primeiro bases empilháveis (maior resistência e peso/base) e por último não-empilháveis
  candidatos.sort((a, b) => {
    const empA = a.linha.permiteEmpilharEmCima ? 1 : 0;
    const empB = b.linha.permiteEmpilharEmCima ? 1 : 0;
    if (empA !== empB) return empB - empA;
    const capA = a.linha.permiteEmpilharEmCima ? (a.linha.pesoMaximoEmCimaKg ?? Number.POSITIVE_INFINITY) : -1;
    const capB = b.linha.permiteEmpilharEmCima ? (b.linha.pesoMaximoEmCimaKg ?? Number.POSITIVE_INFINITY) : -1;
    if (capA !== capB) return capB - capA;
    const areaA = a.linha.largura * a.linha.comprimento;
    const areaB = b.linha.largura * b.linha.comprimento;
    if (Math.abs(areaA - areaB) > EPS) return areaB - areaA;
    return b.linha.peso - a.linha.peso;
  });

  const motivoSemEspaco = algumPermiteEmpilhar ? 'Sem espaço livre (piso e empilhamento)' : 'Sem espaço livre no piso';

  const rodarTentativa = (preferirRotacionado: boolean) => {
    const alocadas: CaixaAlocada[] = [];
    const naoAlocados: VolumeCarga[] = [];
    const pontos: { x: number; y: number; z: number }[] = [{ x: 0, y: 0, z: 0 }];
    const pontosVistos = new Set<string>(['0|0|0']);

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

    for (const cand of candidatos) {
      const l = cand.linha;
      const orientacoes = orientacoesPermitidas(l, preferirRotacionado);

      // Bases empilháveis preenchem camada por camada (piso primeiro); não-empilháveis aproveitam topos próximos ao fundo
      const pontosOrdenados = [...pontos].sort((a, b) => (
        l.permiteEmpilharEmCima
          ? (a.y - b.y || a.z - b.z || a.x - b.x)
          : (a.z - b.z || a.y - b.y || a.x - b.x)
      ));

      let melhor: {
        x: number; y: number; z: number; w: number; d: number; h: number; eixoCilindro?: 'y' | 'x' | 'z';
        suportes: { idx: number; fracao: number }[];
        acrescimos?: Map<number, number>;
      } | null = null;

      for (const pt of pontosOrdenados) {
        for (const o of orientacoes) {
          if (pt.y + o.h > altura + EPS) continue;
          if (pt.x + o.w > largura + EPS || pt.z + o.d > comprimento + EPS) continue;
          if (colide3D(pt.x, pt.y, pt.z, o.w, o.h, o.d, alocadas)) continue;
          const checagem = verificarApoioEPeso(pt.x, pt.y, pt.z, o.w, o.d, l.peso, alocadas);
          if (!checagem.ok) continue;
          melhor = {
            x: pt.x, y: pt.y, z: pt.z, w: o.w, d: o.d, h: o.h,
            ...(o.eixoCilindro ? { eixoCilindro: o.eixoCilindro } : {}),
            suportes: checagem.suportes, acrescimos: checagem.acrescimos,
          };
          break;
        }
        if (melhor) break;
      }

      if (!melhor) {
        naoAlocados.push(l);
        continue;
      }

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
        ordemEntrega: l.ordemEntrega ?? 1,
      };
      const idxNova = alocadas.length;
      alocadas.push({
        idx: idxNova,
        pos,
        permiteEmpilharEmCima: Boolean(l.permiteEmpilharEmCima),
        pesoMaximoEmCimaKg: l.permiteEmpilharEmCima ? (l.pesoMaximoEmCimaKg ?? null) : null,
        pesoAcimaKg: 0,
        suportes: melhor.suportes,
      });
      if (melhor.acrescimos) {
        for (const [idxSup, delta] of melhor.acrescimos.entries()) {
          alocadas[idxSup]!.pesoAcimaKg += delta;
        }
      }

      adicionarPonto(melhor.x + melhor.w, melhor.y, melhor.z);
      adicionarPonto(melhor.x, melhor.y, melhor.z + melhor.d);
      if (melhor.y > EPS) {
        adicionarPonto(melhor.x + melhor.w, 0, melhor.z);
        adicionarPonto(melhor.x, 0, melhor.z + melhor.d);
      }
      if (l.permiteEmpilharEmCima) {
        adicionarPonto(melhor.x, melhor.y + melhor.h, melhor.z);
      }

      if (pontos.length > 600) {
        pontos.sort((a, b) => a.y - b.y || a.z - b.z || a.x - b.x);
        pontos.length = 450;
      }
    }
    return { alocadas, naoAlocados };
  };

  const tNormal = rodarTentativa(false);
  const tRotacionada = tNormal.naoAlocados.length > 0 ? rodarTentativa(true) : tNormal;
  const escolhida = tRotacionada.alocadas.length > tNormal.alocadas.length ? tRotacionada : tNormal;

  for (const l of escolhida.naoAlocados) {
    const existente = pendentes.find(p => p.linhaId === l.id && p.motivo === motivoSemEspaco);
    if (existente) existente.quantidade++;
    else pendentes.push({ linhaId: l.id, nome: l.nome, quantidade: 1, motivo: motivoSemEspaco });
  }

  const posicoes = escolhida.alocadas.map(a => a.pos);
  // Sequência de carregamento: do fundo para a porta, de baixo para cima, da esquerda para a direita
  posicoes.sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x || b.peso - a.peso);
  posicoes.forEach((p, idx) => { p.sequencia = idx + 1; });
  const peso = posicoes.reduce((n,p) => n+p.peso,0);
  const volume = posicoes.reduce((n,p) => n+p.comprimento*p.largura*p.altura/1e6,0);
  return { posicoes, pendentes, peso, volume, ocupacao: volume / (comprimento*largura*altura/1e6) * 100, capacidade, veiculo: { ...veiculo } };
}
