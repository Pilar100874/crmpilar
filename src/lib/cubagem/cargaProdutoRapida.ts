import { capacidadeEfetivaPesoKg, type DadosCubagemVeiculo } from './calculosCubagem';
import { simularCarga, type PosicaoCarga, type VolumeCarga } from './planejamentoCarga';

/**
 * Carga de um único produto para a visualização 3D.
 *
 * O motor completo custa cada vez mais por volume (centenas de volumes levam
 * de dezenas de segundos a minutos), o que deixava a tela presa em
 * "Organizando a carga...". Uma carga de um só produto se repete em seções
 * idênticas ao longo do baú: o motor organiza uma amostra, a primeira seção
 * completa é copiada até o fim (pilhas alinhadas) e o motor fecha apenas o
 * trecho que sobra. Quando a amostra não fecha uma seção que possa ser
 * repetida, a cena mostra só a amostra e avisa que está incompleta, em vez de
 * inventar uma organização.
 */
export const LIMITE_MOTOR_DIRETO = 200;
const AMOSTRAS = [96, 320];
const EPS = 0.05;
/** Mesmo limite que o motor usa para não sobrecarregar o eixo dianteiro. */
const FRACAO_MAXIMA_METADE_FRENTE = 0.55;

export interface CargaProdutoRapida {
  posicoes: PosicaoCarga[];
  /** A cena não mostra todos os volumes pedidos por limite de cálculo. */
  truncado: boolean;
}

const face = (lista: PosicaoCarga[]) => new Set(lista.map(p => [
  p.x, p.y, p.largura, p.altura,
].map(n => Math.round(n * 10)).join('|') + `|${p.eixoCilindro ?? ''}`));

/**
 * Primeira seção completa da amostra que pode ser repetida: o motor já passou
 * dela (há volumes depois), nenhum volume a atravessa e a face de trás é igual
 * à da frente, de modo que a seção seguinte encosta nela exatamente como a
 * primeira encosta na parede da cabine.
 */
export function secaoRepetida(posicoes: PosicaoCarga[]): { tamanho: number; bloco: PosicaoCarga[] } | null {
  const fins = [...new Set(posicoes.map(p => Math.round((p.z + p.comprimento) * 100) / 100))].sort((a, b) => a - b);
  for (const tamanho of fins) {
    if (posicoes.some(p => p.z < tamanho - EPS && p.z + p.comprimento > tamanho + EPS)) continue;
    const bloco = posicoes.filter(p => p.z + p.comprimento <= tamanho + EPS);
    if (bloco.length === 0 || bloco.length === posicoes.length) continue;
    const frente = face(bloco.filter(p => p.z <= EPS));
    const fundo = face(bloco.filter(p => p.z + p.comprimento >= tamanho - EPS));
    if (frente.size === fundo.size && [...frente].every(c => fundo.has(c))) return { tamanho, bloco };
    return null;
  }
  return null;
}

/** Copia a seção ao longo do baú; o motor fecha o trecho final como um baú mais curto encostado na última seção. */
function copiarSecao(
  veiculo: DadosCubagemVeiculo,
  linha: VolumeCarga,
  alvo: number,
  tamanho: number,
  bloco: PosicaoCarga[],
): PosicaoCarga[] {
  const comprimento = Number(veiculo.comprimento_interno_cm);
  const blocos = Math.min(Math.floor((comprimento + EPS) / tamanho), Math.floor(alvo / bloco.length));
  const posicoes: PosicaoCarga[] = [];
  for (let k = 0; k < blocos; k++) {
    for (const p of bloco) posicoes.push({ ...p, id: `${linha.id}:${posicoes.length}`, z: p.z + k * tamanho });
  }
  const faltam = alvo - posicoes.length;
  const sobra = comprimento - blocos * tamanho;
  if (faltam > 0 && sobra > EPS) {
    try {
      const resto = simularCarga(
        {
          comprimento_interno_cm: sobra,
          largura_interna_cm: veiculo.largura_interna_cm,
          altura_interna_cm: veiculo.altura_interna_cm,
          capacidade_peso_kg: faltam * linha.peso,
        },
        [{ ...linha, quantidade: Math.min(faltam, 2 * bloco.length) }],
      ).posicoes;
      for (const p of resto) posicoes.push({ ...p, id: `${linha.id}:${posicoes.length}`, z: p.z + blocos * tamanho });
    } catch {
      // A sobra não comporta o produto: fica vazia, como no motor completo.
    }
  }
  return posicoes;
}

export function organizarCargaProduto(
  veiculo: DadosCubagemVeiculo,
  linha: VolumeCarga,
  limiteDireto = LIMITE_MOTOR_DIRETO,
  amostras = AMOSTRAS,
): CargaProdutoRapida {
  if (linha.quantidade <= limiteDireto) {
    return { posicoes: simularCarga(veiculo, [linha]).posicoes, truncado: false };
  }
  const comprimento = Number(veiculo.comprimento_interno_cm);
  const capacidade = capacidadeEfetivaPesoKg(veiculo) ?? 0;
  const alvo = linha.peso > 0
    ? Math.min(linha.quantidade, Math.floor((capacidade + 1e-8) / linha.peso))
    : linha.quantidade;

  let amostra: PosicaoCarga[] = [];
  for (const tamanhoAmostra of amostras) {
    amostra = simularCarga(veiculo, [{ ...linha, quantidade: Math.min(alvo, tamanhoAmostra) }]).posicoes;
    const secao = secaoRepetida(amostra);
    if (!secao) continue;

    // Com muito peso na metade da frente o motor deixa de empilhar ali para
    // poupar o eixo dianteiro. A cópia segue a mesma regra baixando as pilhas
    // de todas as seções, da mais alta para a mais baixa, até caber no limite.
    const topos = [...new Set(secao.bloco.map(p => Math.round((p.y + p.altura) * 100) / 100))].sort((a, b) => b - a);
    for (const topo of topos) {
      const bloco = secao.bloco.filter(p => p.y + p.altura <= topo + EPS);
      const posicoes = copiarSecao(veiculo, linha, alvo, secao.tamanho, bloco);
      const meio = comprimento / 2;
      const pesoFrente = posicoes.reduce((soma, p) => soma + p.peso * (p.comprimento > 0
        ? Math.max(0, Math.min(p.z + p.comprimento, meio) - p.z) / p.comprimento
        : 0), 0);
      if (pesoFrente <= capacidade * FRACAO_MAXIMA_METADE_FRENTE + 1e-8) {
        if (topo === topos[0] || posicoes.length === alvo) return { posicoes, truncado: false };
      }
    }
  }
  return { posicoes: amostra, truncado: amostra.length < alvo };
}
