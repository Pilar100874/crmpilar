import type { PosicaoCarga } from "./planejamentoCarga";
import type { ModoVisualizacao3D } from "./simuladorStore";

const PALETA_CATEGORICA = [
  "#38bdf8",
  "#a3e635",
  "#f59e0b",
  "#f472b6",
  "#818cf8",
  "#2dd4bf",
  "#fb7185",
  "#facc15",
];

export function corPorEntrega(ordemEntrega: number): string {
  const idx = Math.max(0, Math.round(Number(ordemEntrega) || 1) - 1);
  return PALETA_CATEGORICA[idx % PALETA_CATEGORICA.length] ?? "#2dd4bf";
}

function hashTexto(texto: string): number {
  let h = 0;
  for (let i = 0; i < texto.length; i++) {
    h = (h * 31 + texto.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export function corPorPeso(peso: number, minPeso: number, maxPeso: number): string {
  const faixa = Math.max(maxPeso - minPeso, 0.001);
  const t = Math.max(0, Math.min(1, (peso - minPeso) / faixa));
  if (t < 0.33) return "#22c55e";
  if (t < 0.66) return "#f59e0b";
  return "#ef4444";
}

export function resolverCorModo(
  pos: PosicaoCarga,
  modo: ModoVisualizacao3D,
  minPeso: number,
  maxPeso: number,
): string | null {
  switch (modo) {
    case "realista":
    case "raiox":
    case "comparacao":
      return null;
    case "tecnico":
      return "#334155";
    case "destino": {
      const chave = pos.destino?.trim() || `Entrega ${pos.ordemEntrega ?? 1}`;
      return PALETA_CATEGORICA[hashTexto(chave) % PALETA_CATEGORICA.length] ?? "#38bdf8";
    }
    case "cliente": {
      const chave = pos.cliente?.trim() || "Cliente padrão";
      return PALETA_CATEGORICA[hashTexto(chave) % PALETA_CATEGORICA.length] ?? "#818cf8";
    }
    case "produto": {
      const chave = pos.grupoId || pos.nome || pos.linhaId;
      return PALETA_CATEGORICA[hashTexto(chave) % PALETA_CATEGORICA.length] ?? "#a3e635";
    }
    case "peso":
      return corPorPeso(pos.peso, minPeso, maxPeso);
    case "fragilidade":
      return pos.fragil ? "#ef4444" : "#334155";
    case "sequencia": {
      return corPorEntrega(pos.ordemEntrega ?? 1);
    }
  }
}

export interface Ponto3D {
  x: number;
  y: number;
  z: number;
}

export interface BaiaPedidoLayout {
  ordemEntrega: number;
  rotulo: string;
  xMin: number;
  xMax: number;
  zMin: number;
  zMax: number;
}

export interface LayoutEsperaPedidos {
  pontos: Ponto3D[];
  baias: BaiaPedidoLayout[];
  areaTotal: {
    xMin: number;
    xMax: number;
    zMin: number;
    zMax: number;
  };
}

/**
 * Calcula ao mesmo tempo as baias demarcadas por pedido no piso (ao lado direito +X do veículo)
 * e as posições exatas de espera de cada volume dentro da sua própria baia.
 * Empilha em camadas verticais quando a baia enche e ajusta a largura da área se necessário,
 * garantindo que nenhum material ultrapasse as faixas da sua baia nem cubra o rótulo do pedido.
 */
export function calcularLayoutEsperaPedidos(
  posicoes: PosicaoCarga[],
  bauLarguraM: number,
  bauComprimentoM: number,
  escalaCmParaM: number,
): LayoutEsperaPedidos {
  const areaXMin = bauLarguraM / 2 + 0.95;
  const margemInterna = 0.28;
  const folga = 0.1;
  const reservaTextoX = 0.72;
  const compMinArea = Math.max(bauComprimentoM * 1.08, 6.0);

  if (posicoes.length === 0) {
    const qtdPadrao = bauComprimentoM >= 10 ? 4 : 3;
    const larguraPadrao = 5.2;
    const zMin = -compMinArea / 2;
    const compBaia = compMinArea / qtdPadrao;
    const baias: BaiaPedidoLayout[] = Array.from({ length: qtdPadrao }, (_, i) => ({
      ordemEntrega: i + 1,
      rotulo: `PEDIDO ${String(i + 1).padStart(2, "0")}`,
      xMin: areaXMin,
      xMax: areaXMin + larguraPadrao,
      zMin: zMin + i * compBaia,
      zMax: zMin + (i + 1) * compBaia,
    }));
    return {
      pontos: [],
      baias,
      areaTotal: {
        xMin: areaXMin,
        xMax: areaXMin + larguraPadrao,
        zMin,
        zMax: zMin + compMinArea,
      },
    };
  }

  // Agrupa índices por número de pedido (ordemEntrega), mantendo ordem crescente
  const mapaPedidos = new Map<number, number[]>();
  posicoes.forEach((p, idx) => {
    const pedido = Math.max(1, Math.round(Number(p.ordemEntrega) || 1));
    const lista = mapaPedidos.get(pedido);
    if (lista) lista.push(idx);
    else mapaPedidos.set(pedido, [idx]);
  });
  const pedidosOrdenados = [...mapaPedidos.keys()].sort((a, b) => a - b);

  // Altura máxima confortável de empilhamento na baia de expedição (em metros)
  const maxAlturaPilha = 2.1;
  const larguraBaseUtil = Math.max(4.4, bauLarguraM * 1.9);

  // Primeiro, organiza cada pedido em coordenadas locais (x >= 0, z >= 0, y >= 0)
  interface SlotLocal {
    idx: number;
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    d: number;
  }
  interface GrupoCalculado {
    ordemEntrega: number;
    slots: SlotLocal[];
    larguraUsada: number;
    compUsado: number;
  }

  const grupos: GrupoCalculado[] = [];
  let maiorLarguraGrupo = larguraBaseUtil;

  for (const ordemEntrega of pedidosOrdenados) {
    const indices = mapaPedidos.get(ordemEntrega)!;
    // Comprimento alvo para a baia deste pedido (proporcional ao espaço do pátio, mínimo suficiente para o maior item)
    const maxDItem = Math.max(...indices.map((i) => posicoes[i]!.comprimento * escalaCmParaM), 0.4);
    const maxWItem = Math.max(...indices.map((i) => posicoes[i]!.largura * escalaCmParaM), 0.4);
    const compAlvoBaia = Math.max(
      (compMinArea - margemInterna * 2 * pedidosOrdenados.length) / pedidosOrdenados.length,
      maxDItem + folga,
    );
    const largAlvoBaia = Math.max(larguraBaseUtil, maxWItem + folga);

    // Calcula posições em camadas (preenche x e z dentro da baia; quando enche, sobe uma camada em y)
    // Se exceder a altura máxima confortável de pilha, amplia a largura X da baia.
    let larguraTentativa = largAlvoBaia;
    let slotsFinais: SlotLocal[] = [];
    let maxX = 0;
    let maxZ = 0;

    for (let tentativa = 0; tentativa < 6; tentativa++) {
      const slots: SlotLocal[] = [];
      let cursorX = 0;
      let cursorZ = 0;
      let cursorY = 0;
      let maxDLinha = 0;
      let maxHCamada = 0;
      let xMaxLocal = 0;
      let zMaxLocal = 0;
      let estourouAltura = false;

      for (const idx of indices) {
        const p = posicoes[idx]!;
        const w = p.largura * escalaCmParaM;
        const h = p.altura * escalaCmParaM;
        const d = p.comprimento * escalaCmParaM;

        if (cursorX > 0 && cursorX + w > larguraTentativa) {
          cursorX = 0;
          cursorZ += maxDLinha + folga;
          maxDLinha = 0;
        }
        if (cursorZ > 0 && cursorZ + d > compAlvoBaia) {
          cursorX = 0;
          cursorZ = 0;
          cursorY += maxHCamada + 0.015;
          maxDLinha = 0;
          maxHCamada = 0;
          if (cursorY + h > maxAlturaPilha && tentativa < 5) {
            estourouAltura = true;
            break;
          }
        }

        slots.push({
          idx,
          x: cursorX + w / 2,
          y: cursorY + h / 2,
          z: cursorZ + d / 2,
          w,
          h,
          d,
        });
        xMaxLocal = Math.max(xMaxLocal, cursorX + w);
        zMaxLocal = Math.max(zMaxLocal, cursorZ + d);
        cursorX += w + folga;
        maxDLinha = Math.max(maxDLinha, d);
        maxHCamada = Math.max(maxHCamada, h);
      }

      if (!estourouAltura) {
        slotsFinais = slots;
        maxX = xMaxLocal;
        maxZ = zMaxLocal;
        break;
      }
      larguraTentativa *= 1.45;
    }

    // Inverte a ordem das camadas verticais na pilha para que os primeiros volumes a sair (idx menor)
    // saiam do topo para baixo, evitando que itens de cima fiquem flutuando no ar durante a animação.
    const niveisY = [...new Set(slotsFinais.map((s) => Math.round(s.y * 1000)))].sort((a, b) => a - b);
    if (niveisY.length > 1) {
      const totalCamadas = niveisY.length;
      // Reatribui os slots da última camada (mais alta) para os menores índices do pedido
      const slotsOrdenadosTopoPrimeiro = [...slotsFinais].sort((a, b) => {
        const camA = niveisY.indexOf(Math.round(a.y * 1000));
        const camB = niveisY.indexOf(Math.round(b.y * 1000));
        if (camA !== camB) return camB - camA;
        return a.z !== b.z ? a.z - b.z : a.x - b.x;
      });
      if (totalCamadas > 1) {
        slotsFinais = indices.map((idx, posNoPedido) => {
          const destinoSlot = slotsOrdenadosTopoPrimeiro[posNoPedido]!;
          return { ...destinoSlot, idx };
        });
      }
    }

    maiorLarguraGrupo = Math.max(maiorLarguraGrupo, maxX);
    grupos.push({
      ordemEntrega,
      slots: slotsFinais,
      larguraUsada: maxX,
      compUsado: Math.max(maxZ, compAlvoBaia),
    });
  }

  const larguraTotalArea = maiorLarguraGrupo + margemInterna * 2 + reservaTextoX;
  const compTotalArea = Math.max(
    compMinArea,
    grupos.reduce((acc, g) => acc + g.compUsado + margemInterna * 2, 0),
  );
  const zAreaMin = -compTotalArea / 2;
  const xAreaMax = areaXMin + larguraTotalArea;

  const pontos: Ponto3D[] = new Array(posicoes.length);
  const baias: BaiaPedidoLayout[] = [];

  // Distribui o comprimento total entre as baias garantindo espaço mínimo para cada grupo
  const somaComp = grupos.reduce((acc, g) => acc + g.compUsado + margemInterna * 2, 0);
  const fatorExtraZ = somaComp > 0 ? Math.max(1, compTotalArea / somaComp) : 1;
  let cursorBaiaZ = zAreaMin;

  for (const grupo of grupos) {
    const compBaia = (grupo.compUsado + margemInterna * 2) * fatorExtraZ;
    const baiaZMin = cursorBaiaZ;
    const baiaZMax = cursorBaiaZ + compBaia;
    cursorBaiaZ = baiaZMax;

    baias.push({
      ordemEntrega: grupo.ordemEntrega,
      rotulo: `PEDIDO ${String(grupo.ordemEntrega).padStart(2, "0")}`,
      xMin: areaXMin,
      xMax: xAreaMax,
      zMin: baiaZMin,
      zMax: baiaZMax,
    });

    const inicioXConteudo = areaXMin + margemInterna;
    const inicioZConteudo = baiaZMin + margemInterna;
    for (const slot of grupo.slots) {
      pontos[slot.idx] = {
        x: inicioXConteudo + slot.x,
        y: slot.y,
        z: inicioZConteudo + slot.z,
      };
    }
  }

  return {
    pontos,
    baias,
    areaTotal: {
      xMin: areaXMin,
      xMax: xAreaMax,
      zMin: zAreaMin,
      zMax: zAreaMin + compTotalArea,
    },
  };
}

export function calcularPosicoesEspera(
  posicoes: PosicaoCarga[],
  bauLarguraM: number,
  bauComprimentoM: number,
  escalaCmParaM: number,
): Ponto3D[] {
  return calcularLayoutEsperaPedidos(posicoes, bauLarguraM, bauComprimentoM, escalaCmParaM).pontos;
}

export interface MetricasCarregamentoAoVivo {
  carregados: number;
  restantes: number;
  totalAlocados: number;
  pesoCarregadoKg: number;
  pesoTotalKg: number;
  capacidadeKg: number | null;
  volumeCarregadoM3: number;
  volumeTotalAlocadoM3: number;
  volumeCompartimentoM3: number | null;
  aproveitamentoPct: number;
  aproveitamentoTotalPct: number;
  naoAlocadas: number;
}

/**
 * Calcula os indicadores ao vivo do quadro de métricas da simulação conforme os volumes
 * são removidos um a um do lado do veículo e colocados no compartimento.
 */
export function calcularMetricasCarregamentoAoVivo(
  posicoes: PosicaoCarga[],
  etapaAtual: number,
  capacidadeKg: number | null,
  volumeCompartimentoM3: number | null,
  naoAlocadas: number,
): MetricasCarregamentoAoVivo {
  const totalAlocados = posicoes.length;
  const carregados = Math.max(0, Math.min(totalAlocados, Math.round(etapaAtual)));
  const restantes = Math.max(0, totalAlocados - carregados);

  let pesoCarregadoKg = 0;
  let pesoTotalKg = 0;
  let volumeCarregadoM3 = 0;
  let volumeTotalAlocadoM3 = 0;

  for (let i = 0; i < totalAlocados; i++) {
    const p = posicoes[i]!;
    const vol = (p.comprimento * p.largura * p.altura) / 1e6;
    pesoTotalKg += p.peso;
    volumeTotalAlocadoM3 += vol;
    if (i < carregados) {
      pesoCarregadoKg += p.peso;
      volumeCarregadoM3 += vol;
    }
  }

  const capVol = volumeCompartimentoM3 && volumeCompartimentoM3 > 0 ? volumeCompartimentoM3 : null;
  const aproveitamentoPct = capVol ? (volumeCarregadoM3 / capVol) * 100 : 0;
  const aproveitamentoTotalPct = capVol ? (volumeTotalAlocadoM3 / capVol) * 100 : 0;

  return {
    carregados,
    restantes,
    totalAlocados,
    pesoCarregadoKg,
    pesoTotalKg,
    capacidadeKg,
    volumeCarregadoM3,
    volumeTotalAlocadoM3,
    volumeCompartimentoM3: capVol,
    aproveitamentoPct,
    aproveitamentoTotalPct,
    naoAlocadas: Math.max(0, Math.round(naoAlocadas)),
  };
}

export function montarResumoSimulacao(params: {
  alocados: number;
  totalVolumes: number;
  nomeCompartimento: string;
  pesoTotalKg: number;
  ocupacaoTotalPct: number;
  naoAlocadas: number;
}): string {
  const pesoFmt = Math.round(params.pesoTotalKg).toLocaleString("pt-BR");
  const ocupacaoFmt = Math.round(params.ocupacaoTotalPct);
  const sufixo =
    params.naoAlocadas <= 0
      ? "Nada ficou de fora."
      : params.naoAlocadas === 1
        ? "1 volume ficou de fora."
        : `${params.naoAlocadas.toLocaleString("pt-BR")} volumes ficaram de fora.`;
  return `Carga calculada. ${params.alocados.toLocaleString("pt-BR")} de ${params.totalVolumes.toLocaleString("pt-BR")} volumes ${params.nomeCompartimento}, ${pesoFmt} kg e ${ocupacaoFmt}% do volume. ${sufixo}`;
}

/**
 * Interpolação cúbica suave para a etapa de animação de cada volume.
 * Retorna t em [0, 1] onde 0 = no piso do galpão e 1 = na posição final validada.
 */
export function progressoVolumeAnimado(indice: number, total: number, progressoGlobal: number): number {
  if (total <= 0) return 1;
  const passo = 1 / total;
  const inicio = indice * passo;
  const bruto = (progressoGlobal - inicio) / passo;
  const clamped = Math.max(0, Math.min(1, bruto));
  return clamped * clamped * (3 - 2 * clamped);
}

export type NivelPesoMetro = "vazio" | "leve" | "medio" | "pesado";

export const CORES_NIVEL_PESO: Record<NivelPesoMetro, string> = {
  vazio: "#475569",
  leve: "#22c55e",
  medio: "#f59e0b",
  pesado: "#ef4444",
};

export interface FaixaPesoMetro {
  indice: number;
  inicioCm: number;
  fimCm: number;
  inicioM: number;
  fimM: number;
  rotulo: string;
  pesoKg: number;
  percentualCarga: number;
  nivel: NivelPesoMetro;
  cor: string;
}

export interface ResumoPesoPorMetro {
  comprimentoCm: number;
  pesoTotalKg: number;
  pesoMaximoMetroKg: number;
  limiteMedioPorMetroKg: number | null;
  faixas: FaixaPesoMetro[];
}

function formatarMetroCurto(metros: number): string {
  return Number.isInteger(metros) ? String(metros) : metros.toFixed(1).replace(".", ",");
}

/**
 * Divide o comprimento interno do compartimento em faixas de 1 metro (da cabine para a porta)
 * e calcula o peso acumulado em cada metro, rateando proporcionalmente volumes que cruzam
 * mais de uma faixa.
 */
export function calcularDistribuicaoPesoPorMetro(
  posicoes: PosicaoCarga[],
  comprimentoInternoCm: number,
  capacidadeKg?: number | null,
): ResumoPesoPorMetro {
  const comprimentoCm = Math.max(100, Math.round(comprimentoInternoCm || 600));
  const qtdFaixas = Math.max(1, Math.ceil(comprimentoCm / 100));
  const pesos = new Array<number>(qtdFaixas).fill(0);

  let pesoTotalKg = 0;
  for (const p of posicoes) {
    const peso = Number.isFinite(p.peso) && p.peso > 0 ? p.peso : 0;
    if (peso <= 0) continue;
    pesoTotalKg += peso;

    const zIni = Math.max(0, Math.min(comprimentoCm, p.z));
    const compVol = Math.max(0.001, p.comprimento);
    const zFim = Math.max(zIni, Math.min(comprimentoCm, p.z + compVol));
    const trechoTotal = zFim - zIni;

    if (trechoTotal <= 0.0001) {
      const idx = Math.min(qtdFaixas - 1, Math.max(0, Math.floor(zIni / 100)));
      pesos[idx] = (pesos[idx] ?? 0) + peso;
      continue;
    }

    const faixaIni = Math.max(0, Math.floor(zIni / 100));
    const faixaFim = Math.min(qtdFaixas - 1, Math.floor(Math.max(zIni, zFim - 0.0001) / 100));
    for (let i = faixaIni; i <= faixaFim; i++) {
      const fIni = i * 100;
      const fFim = Math.min(comprimentoCm, (i + 1) * 100);
      const sobreposicao = Math.max(0, Math.min(zFim, fFim) - Math.max(zIni, fIni));
      if (sobreposicao > 0) {
        pesos[i] = (pesos[i] ?? 0) + peso * (sobreposicao / trechoTotal);
      }
    }
  }

  const pesoMaximoMetroKg = pesos.reduce((m, v) => Math.max(m, v), 0);
  const comprimentoM = comprimentoCm / 100;
  const limiteMedioPorMetroKg =
    capacidadeKg && capacidadeKg > 0 && comprimentoM > 0 ? capacidadeKg / comprimentoM : null;

  const faixas: FaixaPesoMetro[] = pesos.map((pesoBruto, indice) => {
    const inicioCm = indice * 100;
    const fimCm = Math.min(comprimentoCm, (indice + 1) * 100);
    const inicioM = inicioCm / 100;
    const fimM = fimCm / 100;
    const pesoKg = Math.round(pesoBruto * 10) / 10;
    const percentualCarga = pesoTotalKg > 0 ? (pesoBruto / pesoTotalKg) * 100 : 0;

    let nivel: NivelPesoMetro = "vazio";
    if (pesoBruto > 0.01) {
      const proporcao = pesoMaximoMetroKg > 0 ? pesoBruto / pesoMaximoMetroKg : 0;
      const acimaLimite = limiteMedioPorMetroKg !== null && pesoBruto > limiteMedioPorMetroKg * 1.15;
      if (acimaLimite || proporcao >= 0.75) {
        nivel = "pesado";
      } else if (proporcao >= 0.4) {
        nivel = "medio";
      } else {
        nivel = "leve";
      }
    }
    const cor = CORES_NIVEL_PESO[nivel];

    return {
      indice,
      inicioCm,
      fimCm,
      inicioM,
      fimM,
      rotulo: `${formatarMetroCurto(inicioM)}–${formatarMetroCurto(fimM)} m`,
      pesoKg,
      percentualCarga,
      nivel,
      cor,
    };
  });

  return {
    comprimentoCm,
    pesoTotalKg: Math.round(pesoTotalKg * 10) / 10,
    pesoMaximoMetroKg: Math.round(pesoMaximoMetroKg * 10) / 10,
    limiteMedioPorMetroKg: limiteMedioPorMetroKg ? Math.round(limiteMedioPorMetroKg * 10) / 10 : null,
    faixas,
  };
}