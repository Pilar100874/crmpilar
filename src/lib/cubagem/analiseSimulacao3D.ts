import {
  capacidadeEfetivaPesoKg,
  numeroPositivo,
  volumeVeiculoM3,
  type DadosCubagemVeiculo,
} from "./calculosCubagem";
import {
  calcularEquilibrioCarga,
  inferirTipoMercadoria,
  orientacoesPermitidas,
  type PosicaoCarga,
  type ResultadoCarga,
  type VolumeCarga,
} from "./planejamentoCarga";
import { corPorEntrega } from "./coresModos";
import type { ConfigVeiculo3D } from "./bibliotecaVeiculos3D";

const EPS = 0.25;

export interface SecaoPesoBarra {
  indice: number;
  pesoKg: number;
  pesoToneladas: number;
  percentualAltura: number;
  cor: string;
}

export interface ParcelaGrupoEixos {
  rotulo: string;
  pesoKg: number;
  percentual: number;
}

export interface VolumePesadoChip {
  id: string;
  linhaId: string;
  rotulo: string;
  pesoKg: number;
}

export interface AnalisePesoDetalhada {
  pesoTotalKg: number;
  centroMassaComprimentoM: number;
  centroMassaComprimentoPct: number;
  centroMassaLarguraPct: number;
  ladoCentroMassa: "à esquerda" | "centralizado" | "à direita";
  desvioLateralCm: number;
  alturaCentroMassaM: number;
  pesoEsquerdoKg: number;
  pesoDireitoKg: number;
  secoes: SecaoPesoBarra[];
  gruposEixos: ParcelaGrupoEixos[];
  volumesMaisPesados: VolumePesadoChip[];
}

function corTermicaSecao(proporcao: number): string {
  const t = Math.max(0, Math.min(1, proporcao));
  if (t >= 0.88) return "#e15b3b";
  if (t >= 0.72) return "#e28337";
  if (t >= 0.56) return "#dfb538";
  if (t >= 0.38) return "#c7d937";
  if (t >= 0.2) return "#8bd438";
  return "#26c443";
}

export function calcularAnalisePesoCarga(
  veiculo: { comprimento: number; largura: number; altura: number },
  posicoes: PosicaoCarga[],
  configVeiculo?: Pick<ConfigVeiculo3D, "ehCarreta" | "tipoCarroceria"> | null,
): AnalisePesoDetalhada {
  const compCm = Math.max(100, veiculo.comprimento || 600);
  const largCm = Math.max(50, veiculo.largura || 220);

  let pesoTotal = 0;
  let somaZ = 0;
  let somaX = 0;
  let somaY = 0;
  let pesoEsq = 0;
  let pesoDir = 0;
  const meioX = largCm / 2;

  for (const p of posicoes) {
    const w = Number.isFinite(p.peso) && p.peso > 0 ? p.peso : 0;
    if (w <= 0) continue;
    const cx = p.x + p.largura / 2;
    const cy = p.y + p.altura / 2;
    const cz = p.z + p.comprimento / 2;
    pesoTotal += w;
    somaZ += cz * w;
    somaX += cx * w;
    somaY += cy * w;

    const x0 = p.x;
    const x1 = p.x + p.largura;
    if (x1 <= meioX) {
      pesoEsq += w;
    } else if (x0 >= meioX) {
      pesoDir += w;
    } else {
      const fracEsq = (meioX - x0) / Math.max(p.largura, 0.001);
      pesoEsq += w * fracEsq;
      pesoDir += w * (1 - fracEsq);
    }
  }

  const cmZCm = pesoTotal > 0 ? somaZ / pesoTotal : compCm / 2;
  const cmXCm = pesoTotal > 0 ? somaX / pesoTotal : meioX;
  const cmYCm = pesoTotal > 0 ? somaY / pesoTotal : 0;

  const cmZPct = Math.max(0, Math.min(100, (cmZCm / compCm) * 100));
  const cmXPct = Math.max(0, Math.min(100, (cmXCm / largCm) * 100));
  const desvioLateralCm = Math.abs(cmXCm - meioX);
  const ladoCentroMassa: AnalisePesoDetalhada["ladoCentroMassa"] =
    Math.abs(cmXPct - 50) <= 1.5 ? "centralizado" : cmXPct < 50 ? "à esquerda" : "à direita";

  // Divide o compartimento em 8 seções iguais (ou menos se veículo curto)
  const qtdSecoes = compCm >= 700 ? 8 : Math.max(4, Math.min(8, Math.round(compCm / 100)));
  const tamSecao = compCm / qtdSecoes;
  const pesosSecao = new Array<number>(qtdSecoes).fill(0);

  for (const p of posicoes) {
    const w = Number.isFinite(p.peso) && p.peso > 0 ? p.peso : 0;
    if (w <= 0) continue;
    const z0 = Math.max(0, Math.min(compCm, p.z));
    const z1 = Math.max(z0, Math.min(compCm, p.z + p.comprimento));
    const span = z1 - z0;
    if (span <= 0.001) {
      const idx = Math.min(qtdSecoes - 1, Math.max(0, Math.floor(z0 / tamSecao)));
      pesosSecao[idx] = (pesosSecao[idx] ?? 0) + w;
      continue;
    }
    const iIni = Math.max(0, Math.floor(z0 / tamSecao));
    const iFim = Math.min(qtdSecoes - 1, Math.floor(Math.max(z0, z1 - 0.001) / tamSecao));
    for (let i = iIni; i <= iFim; i++) {
      const s0 = i * tamSecao;
      const s1 = (i + 1) * tamSecao;
      const inter = Math.max(0, Math.min(z1, s1) - Math.max(z0, s0));
      if (inter > 0) pesosSecao[i] = (pesosSecao[i] ?? 0) + w * (inter / span);
    }
  }

  const maxSecao = pesosSecao.reduce((m, v) => Math.max(m, v), 0);
  const secoes: SecaoPesoBarra[] = pesosSecao.map((kg, indice) => {
    const prop = maxSecao > 0 ? kg / maxSecao : 0;
    return {
      indice,
      pesoKg: Math.round(kg),
      pesoToneladas: Math.round((kg / 1000) * 10) / 10,
      percentualAltura: maxSecao > 0 ? Math.max(14, Math.round(prop * 100)) : 14,
      cor: kg > 0.1 ? corTermicaSecao(prop) : "#334155",
    };
  });

  // Estimativa de parcela da carga por grupo de eixos (estática de viga simplesmente apoiada)
  const ehCarreta =
    Boolean(configVeiculo?.ehCarreta) ||
    configVeiculo?.tipoCarroceria === "bitrem" ||
    compCm >= 1000;

  const gruposEixos: ParcelaGrupoEixos[] = [];
  if (ehCarreta) {
    // Pino-rei ~12% do comprimento; centro dos eixos do semirreboque ~78% do comprimento
    const posPinoRei = 0.12;
    const posSemirreboque = 0.78;
    const fracZ = cmZPct / 100;
    const fracSemirreboque = Math.max(0.05, Math.min(0.92, (fracZ - posPinoRei) / (posSemirreboque - posPinoRei)));
    const fracPinoRei = 1 - fracSemirreboque;
    const fracDianteiroCavalo = fracPinoRei * 0.055;
    const fracTracaoCavalo = fracPinoRei - fracDianteiroCavalo;

    gruposEixos.push(
      {
        rotulo: "Eixo dianteiro do cavalo",
        pesoKg: Math.round(pesoTotal * fracDianteiroCavalo),
        percentual: Math.round(fracDianteiroCavalo * 100),
      },
      {
        rotulo: "Tração do cavalo",
        pesoKg: Math.round(pesoTotal * fracTracaoCavalo),
        percentual: Math.round(fracTracaoCavalo * 100),
      },
      {
        rotulo: "Eixos do semirreboque",
        pesoKg: Math.round(pesoTotal * fracSemirreboque),
        percentual: Math.round(fracSemirreboque * 100),
      },
    );
  } else {
    const fracZ = cmZPct / 100;
    const fracTraseiro = Math.max(0.15, Math.min(0.88, fracZ));
    const fracDianteiro = 1 - fracTraseiro;
    gruposEixos.push(
      {
        rotulo: "Eixo dianteiro",
        pesoKg: Math.round(pesoTotal * fracDianteiro),
        percentual: Math.round(fracDianteiro * 100),
      },
      {
        rotulo: "Eixos traseiros",
        pesoKg: Math.round(pesoTotal * fracTraseiro),
        percentual: Math.round(fracTraseiro * 100),
      },
    );
  }

  // Top 5 volumes mais pesados (deduplicando apenas por id)
  const ordenadosPeso = [...posicoes]
    .filter((p) => p.peso > 0)
    .sort((a, b) => b.peso - a.peso)
    .slice(0, 5);

  const volumesMaisPesados: VolumePesadoChip[] = ordenadosPeso.map((p, idx) => {
    const nomeCurto = p.nome.length > 14 ? `${p.nome.slice(0, 12).trim()}…` : p.nome;
    return {
      id: p.id,
      linhaId: p.linhaId,
      rotulo: `${nomeCurto || `VOL-${String(idx + 1).padStart(3, "0")}`}`,
      pesoKg: Math.round(p.peso),
    };
  });

  return {
    pesoTotalKg: Math.round(pesoTotal),
    centroMassaComprimentoM: Math.round((cmZCm / 100) * 100) / 100,
    centroMassaComprimentoPct: Math.round(cmZPct),
    centroMassaLarguraPct: Math.round(cmXPct),
    ladoCentroMassa,
    desvioLateralCm: Math.round(desvioLateralCm),
    alturaCentroMassaM: Math.round((cmYCm / 100) * 100) / 100,
    pesoEsquerdoKg: Math.round(pesoEsq),
    pesoDireitoKg: Math.round(pesoDir),
    secoes,
    gruposEixos,
    volumesMaisPesados,
  };
}

export interface ResumoEntregaPainel {
  ordemEntrega: number;
  rotuloDestino: string;
  cor: string;
  totalVolumes: number;
  volumesABordo: number;
}

export interface AnaliseEntregasPainel {
  entregas: ResumoEntregaPainel[];
  entregaAtiva: number | null;
  rotuloEntregaAtiva: string | null;
  acessiveisIds: string[];
  exigemMovimentacao: number;
  totalDescarregados: number;
}

function sobrepoeIntervalo(a0: number, a1: number, b0: number, b1: number): boolean {
  return Math.min(a1, b1) - Math.max(a0, b0) > EPS;
}

/**
 * Verifica se um volume `v` pode ser retirado direto pelas portas traseiras (+Z)
 * sem mover nenhuma outra carga em `restantes`:
 * - nada apoiado sobre ele (y >= v.y + v.altura - EPS com sobreposição em X e Z)
 * - caminho reto livre até as portas (z >= v.z + v.comprimento - EPS com sobreposição em X e Y)
 */
export function volumeAcessivelParaDescarga(v: PosicaoCarga, restantes: PosicaoCarga[]): boolean {
  for (const o of restantes) {
    if (o.id === v.id) continue;
    // Bloqueio superior (algum volume apoiado em cima)
    if (
      o.y >= v.y + v.altura - EPS &&
      sobrepoeIntervalo(v.x, v.x + v.largura, o.x, o.x + o.largura) &&
      sobrepoeIntervalo(v.z, v.z + v.comprimento, o.z, o.z + o.comprimento)
    ) {
      return false;
    }
    // Bloqueio no caminho reto até as portas traseiras (+Z)
    if (
      o.z >= v.z + v.comprimento - EPS &&
      sobrepoeIntervalo(v.x, v.x + v.largura, o.x, o.x + o.largura) &&
      sobrepoeIntervalo(v.y, v.y + v.altura, o.y, o.y + o.altura)
    ) {
      return false;
    }
  }
  return true;
}

export function calcularEntregasEAcessibilidade(
  posicoes: PosicaoCarga[],
  idsDescarregados: string[],
  entregaDestacada: number | null,
): AnaliseEntregasPainel {
  const descarregadosSet = new Set(idsDescarregados);
  const mapa = new Map<number, PosicaoCarga[]>();

  for (const p of posicoes) {
    const ordem = Math.max(1, Math.round(Number(p.ordemEntrega) || 1));
    const lista = mapa.get(ordem);
    if (lista) lista.push(p);
    else mapa.set(ordem, [p]);
  }

  const ordens = [...mapa.keys()].sort((a, b) => a - b);
  const entregas: ResumoEntregaPainel[] = ordens.map((ordem) => {
    const itens = mapa.get(ordem)!;
    const destino = itens.find((i) => i.destino?.trim())?.destino?.trim();
    const cliente = itens.find((i) => i.cliente?.trim())?.cliente?.trim();
    const pedidos = [...new Set(itens.map((i) => i.pedidoRotulo?.trim()).filter(Boolean))] as string[];
    const rotuloPedido = pedidos.length === 1 ? `${pedidos[0]}${cliente ? ` · ${cliente}` : ""}` : pedidos.length > 1 ? `${pedidos.length} pedidos` : "";
    const rotuloDestino = rotuloPedido || destino || cliente || `Pedido ${String(ordem).padStart(2, "0")}`;
    const volumesABordo = itens.filter((i) => !descarregadosSet.has(i.id)).length;
    return {
      ordemEntrega: ordem,
      rotuloDestino,
      cor: corPorEntrega(ordem),
      totalVolumes: itens.length,
      volumesABordo,
    };
  });

  const entregaAtiva =
    entregaDestacada !== null && mapa.has(entregaDestacada)
      ? entregaDestacada
      : (entregas.find((e) => e.volumesABordo > 0)?.ordemEntrega ?? entregas[0]?.ordemEntrega ?? null);

  if (entregaAtiva === null) {
    return {
      entregas,
      entregaAtiva: null,
      rotuloEntregaAtiva: null,
      acessiveisIds: [],
      exigemMovimentacao: 0,
      totalDescarregados: idsDescarregados.length,
    };
  }

  // Considera que entregas anteriores já saíram e descarregados virtuais já saíram
  const aBordoConsiderados = posicoes.filter(
    (p) => !descarregadosSet.has(p.id) && Math.max(1, Math.round(Number(p.ordemEntrega) || 1)) >= entregaAtiva,
  );
  const daEntregaAtiva = aBordoConsiderados.filter(
    (p) => Math.max(1, Math.round(Number(p.ordemEntrega) || 1)) === entregaAtiva,
  );

  // Descarga em ondas: se um volume da própria entrega sai, libera o de trás da mesma entrega
  const acessiveisIds: string[] = [];
  let restantes = [...aBordoConsiderados];
  let mudou = true;
  while (mudou) {
    mudou = false;
    const liberadosAgora: string[] = [];
    for (const v of restantes) {
      const ordemV = Math.max(1, Math.round(Number(v.ordemEntrega) || 1));
      if (ordemV !== entregaAtiva) continue;
      if (volumeAcessivelParaDescarga(v, restantes)) {
        liberadosAgora.push(v.id);
      }
    }
    if (liberadosAgora.length > 0) {
      const setAgora = new Set(liberadosAgora);
      acessiveisIds.push(...liberadosAgora);
      restantes = restantes.filter((r) => !setAgora.has(r.id));
      mudou = true;
    }
  }

  const rotuloEntregaAtiva = entregas.find((e) => e.ordemEntrega === entregaAtiva)?.rotuloDestino ?? null;

  return {
    entregas,
    entregaAtiva,
    rotuloEntregaAtiva,
    acessiveisIds,
    exigemMovimentacao: Math.max(0, daEntregaAtiva.length - acessiveisIds.length),
    totalDescarregados: idsDescarregados.length,
  };
}

/**
 * Heurística simples (ordem original do manifesto, primeiro encaixe viável)
 * usada na coluna "A SIMPLES" do modo Comparação para contrastar com a otimização avançada.
 */
export function simularCargaSimples(
  veiculo: DadosCubagemVeiculo,
  linhas: VolumeCarga[],
): ResultadoCarga {
  const comp = numeroPositivo(veiculo.comprimento_interno_cm) ?? 0;
  const larg = numeroPositivo(veiculo.largura_interna_cm) ?? 0;
  const alt = numeroPositivo(veiculo.altura_interna_cm) ?? 0;
  const capKg = capacidadeEfetivaPesoKg(veiculo);
  const volM3 = volumeVeiculoM3(veiculo) ?? 0;

  const posicoes: PosicaoCarga[] = [];
  const pendentes: ResultadoCarga["pendentes"] = [];
  let pesoTotal = 0;
  let volUsado = 0;
  let seq = 1;

  const colide = (x: number, y: number, z: number, l: number, a: number, c: number) =>
    posicoes.some(
      (p) =>
        x < p.x + p.largura - EPS &&
        x + l > p.x + EPS &&
        y < p.y + p.altura - EPS &&
        y + a > p.y + EPS &&
        z < p.z + p.comprimento - EPS &&
        z + c > p.z + EPS,
    );

  const temApoio = (x: number, y: number, z: number, l: number, c: number) => {
    if (y <= EPS) return true;
    let area = 0;
    for (const p of posicoes) {
      if (Math.abs(p.y + p.altura - y) > EPS) continue;
      const ox = Math.max(0, Math.min(x + l, p.x + p.largura) - Math.max(x, p.x));
      const oz = Math.max(0, Math.min(z + c, p.z + p.comprimento) - Math.max(z, p.z));
      area += ox * oz;
    }
    return area >= l * c * 0.6;
  };

  // Mantém estritamente a ordem original das linhas do manifesto
  for (const linha of linhas) {
    const qtd = Math.max(0, Math.floor(linha.quantidade || 0));
    const orients = orientacoesPermitidas(linha, false);
    const ori = orients[0];
    if (!ori) {
      if (qtd > 0) pendentes.push({ linhaId: linha.id, nome: linha.nome, quantidade: qtd, motivo: "Sem orientação válida" });
      continue;
    }
    let faltantes = 0;
    for (let u = 0; u < qtd; u++) {
      if (capKg !== null && pesoTotal + linha.peso > capKg + 0.01) {
        faltantes++;
        continue;
      }
      const zs = [0, ...new Set(posicoes.map((p) => p.z + p.comprimento))].sort((a, b) => a - b);
      const xs = [0, ...new Set(posicoes.map((p) => p.x + p.largura))].sort((a, b) => a - b);
      const ys = [0, ...new Set(posicoes.map((p) => p.y + p.altura))].sort((a, b) => a - b);

      let colocado = false;
      for (const z of zs) {
        if (z + ori.d > comp + EPS) continue;
        for (const y of ys) {
          if (y + ori.h > alt + EPS) continue;
          for (const x of xs) {
            if (x + ori.w > larg + EPS) continue;
            if (!colide(x, y, z, ori.w, ori.h, ori.d) && temApoio(x, y, z, ori.w, ori.d)) {
              posicoes.push({
                id: `simples-${linha.id}-${u}`,
                linhaId: linha.id,
                nome: linha.nome,
                x,
                y,
                z,
                comprimento: ori.d,
                largura: ori.w,
                altura: ori.h,
                peso: linha.peso,
                formato: linha.formato,
                tipo: linha.tipo,
                embalagem: inferirTipoMercadoria(linha.formato, linha.tipo, linha.embalagem),
                destino: linha.destino,
                cliente: linha.cliente,
                fragil: linha.fragil,
                ordemEntrega: linha.ordemEntrega,
                sequencia: seq++,
                eixoCilindro: ori.eixoCilindro,
              });
              pesoTotal += linha.peso;
              volUsado += (ori.d * ori.w * ori.h) / 1e6;
              colocado = true;
              break;
            }
          }
          if (colocado) break;
        }
        if (colocado) break;
      }
      if (!colocado) faltantes++;
    }
    if (faltantes > 0) {
      pendentes.push({ linhaId: linha.id, nome: linha.nome, quantidade: faltantes, motivo: "Sem espaço disponível" });
    }
  }

  return {
    veiculo,
    posicoes,
    pendentes,
    peso: Math.round(pesoTotal * 100) / 100,
    volume: Math.round(volUsado * 1000) / 1000,
    capacidade: Math.round(volM3 * 1000) / 1000,
    ocupacao: volM3 > 0 ? Math.min(100, Math.round((volUsado / volM3) * 1000) / 10) : 0,
    equilibrio: calcularEquilibrioCarga(veiculo, posicoes),
  };
}

export interface MetricasColunaComparacao {
  rotulo: string;
  volumesTransportados: number;
  volumesRestantes: number;
  pesoTotalKg: number;
  aproveitamentoPct: number;
  espacoDisponivelM3: number;
  pisoLivrePortasM: number;
  conflitosOrdemEntrega: number;
  desvioLateralCm: number;
  veiculosParaLevarTudo: number;
  violacoesValidador: number;
  tempoMs: number;
}

/** Conta quantos volumes estão bloqueados por volumes de entregas posteriores (conflito de ordem de entrega) */
export function contarConflitosOrdemEntrega(posicoes: PosicaoCarga[]): number {
  let conflitos = 0;
  for (const v of posicoes) {
    const ordemV = Math.max(1, Math.round(Number(v.ordemEntrega) || 1));
    const bloqueadoPorPosterior = posicoes.some((o) => {
      if (o.id === v.id) return false;
      const ordemO = Math.max(1, Math.round(Number(o.ordemEntrega) || 1));
      if (ordemO <= ordemV) return false;
      const emCima =
        o.y >= v.y + v.altura - EPS &&
        sobrepoeIntervalo(v.x, v.x + v.largura, o.x, o.x + o.largura) &&
        sobrepoeIntervalo(v.z, v.z + v.comprimento, o.z, o.z + o.comprimento);
      const atrasNoCaminho =
        o.z >= v.z + v.comprimento - EPS &&
        sobrepoeIntervalo(v.x, v.x + v.largura, o.x, o.x + o.largura) &&
        sobrepoeIntervalo(v.y, v.y + v.altura, o.y, o.y + o.altura);
      return emCima || atrasNoCaminho;
    });
    if (bloqueadoPorPosterior) conflitos++;
  }
  return conflitos;
}

export function calcularMetricasComparacao(
  rotulo: string,
  resultado: ResultadoCarga,
  totalVolumesSolicitados: number,
  tempoMs: number,
): MetricasColunaComparacao {
  const { veiculo, posicoes } = resultado;
  const compCm = numeroPositivo(veiculo.comprimento_interno_cm) ?? 600;
  const largCm = numeroPositivo(veiculo.largura_interna_cm) ?? 230;
  const altCm = numeroPositivo(veiculo.altura_interna_cm) ?? 220;
  const dimV = { comprimento: compCm, largura: largCm, altura: altCm };
  const volBauM3 = (compCm * largCm * altCm) / 1e6;
  const volOcupadoM3 = posicoes.reduce((acc, p) => acc + (p.comprimento * p.largura * p.altura) / 1e6, 0);
  const espacoDisponivelM3 = Math.max(0, Math.round((volBauM3 - volOcupadoM3) * 10) / 10);
  const maxZ = posicoes.reduce((m, p) => Math.max(m, p.z + p.comprimento), 0);
  const pisoLivrePortasM = Math.max(0, Math.round(((compCm - maxZ) / 100) * 100) / 100);
  const equilibrio = resultado.equilibrio ?? calcularEquilibrioCarga(veiculo, posicoes);
  const analisePeso = calcularAnalisePesoCarga(dimV, posicoes);
  const volumesRestantes = Math.max(0, totalVolumesSolicitados - posicoes.length);
  const veiculosParaLevarTudo =
    posicoes.length > 0 ? Math.max(1, Math.ceil(totalVolumesSolicitados / posicoes.length)) : 1;

  return {
    rotulo,
    volumesTransportados: posicoes.length,
    volumesRestantes,
    pesoTotalKg: Math.round(resultado.peso),
    aproveitamentoPct: Math.round(resultado.ocupacao),
    espacoDisponivelM3,
    pisoLivrePortasM,
    conflitosOrdemEntrega: contarConflitosOrdemEntrega(posicoes),
    desvioLateralCm: analisePeso.desvioLateralCm,
    veiculosParaLevarTudo,
    violacoesValidador: equilibrio.seguranca.soltos,
    tempoMs: Math.max(1, Math.round(tempoMs)),
  };
}

export interface OpcaoVeiculoComparacao {
  id: string;
  placa: string;
  nome: string;
  ocupacaoPct: number;
  recomendado: boolean;
}

/** Filtra apenas veículos diferentes do principal em que 100% da carga cabe para comparação lado a lado. */
export function filtrarVeiculosCompativeisComparacao<
  T extends { id: string; plate: string; name: string },
>(
  sugestoes: { veiculo: T; cabeTudo: boolean; ocupacaoPct: number; recomendado: boolean }[],
  veiculoPrincipalId: string,
): OpcaoVeiculoComparacao[] {
  return sugestoes
    .filter((s) => s.cabeTudo && s.veiculo.id !== veiculoPrincipalId)
    .map((s) => ({
      id: s.veiculo.id,
      placa: s.veiculo.plate,
      nome: s.veiculo.name,
      ocupacaoPct: Math.round(s.ocupacaoPct),
      recomendado: s.recomendado,
    }));
}