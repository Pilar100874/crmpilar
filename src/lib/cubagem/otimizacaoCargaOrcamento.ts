import {
  capacidadeEfetivaPesoKg,
  volumeVeiculoM3,
  type DadosCubagemVeiculo,
} from "./calculosCubagem";
import {
  simularCarga,
  validarMontagem,
  type ResultadoCarga,
  type VolumeCarga,
} from "./planejamentoCarga";
import {
  sugerirVeiculosParaCarga,
  type ProgressoSugestaoVeiculos,
  type SugestaoVeiculo,
  type VeiculoParaSugestao,
} from "./sugerirVeiculoCarga";

export interface SugestaoAumentoItem {
  linhaId: string;
  produtoId: string;
  nome: string;
  quantidadeAtual: number;
  volumesExtras: number;
  novaQuantidade: number;
  novaOcupacaoPct: number;
  novoPesoPct: number;
  limitante: "espaco" | "peso";
}

export interface ReducaoItemOrcamento {
  linhaId: string;
  produtoId: string;
  nome: string;
  quantidadeAtual: number;
  reduzirVolumes: number;
  novaQuantidade: number;
}

export interface SugestaoReducaoVeiculoMenor<T extends VeiculoParaSugestao = VeiculoParaSugestao> {
  veiculoAtual: T;
  ocupacaoAtualPct: number;
  espacoOciosoAtualPct: number;
  veiculoMenor: T;
  ocupacaoMenorPct: number;
  totalVolumesReduzir: number;
  reducoes: ReducaoItemOrcamento[];
  ganhoAproveitamentoPct: number;
  resultadoReduzido: ResultadoCarga;
  resumo: string;
}

export interface AnaliseCargaOrcamento<T extends VeiculoParaSugestao = VeiculoParaSugestao> {
  sugestoes: SugestaoVeiculo<T>[];
  melhorVeiculo: SugestaoVeiculo<T> | null;
  sugestoesAumento: SugestaoAumentoItem[];
  sugestaoReducao: SugestaoReducaoVeiculoMenor<T> | null;
}

/** Calcula quantos volumes extras de cada item do pedido ainda cabem no veículo (por espaço 3D e peso útil). */
export function calcularSugestoesAumentoItem(
  veiculo: DadosCubagemVeiculo,
  linhas: VolumeCarga[],
  resultadoBase?: ResultadoCarga | null,
): SugestaoAumentoItem[] {
  if (!linhas.length || validarMontagem(veiculo, linhas) !== null) return [];
  const base = resultadoBase ?? simularCarga(veiculo, linhas);
  const totalAtual = linhas.reduce((acc, l) => acc + l.quantidade, 0);
  // Se a carga atual já não cabe 100% neste veículo, não há folga para adicionar mais itens
  if (base.posicoes.length < totalAtual) return [];

  const capacidadeKg = capacidadeEfetivaPesoKg(veiculo) ?? 0;
  const volumeBauM3 = volumeVeiculoM3(veiculo) ?? 0;
  const pesoRestanteKg = Math.max(0, capacidadeKg - base.peso);
  const volumeOcupadoM3 = base.posicoes.reduce(
    (acc, p) => acc + (p.comprimento * p.largura * p.altura) / 1e6,
    0,
  );
  const volumeRestanteM3 = Math.max(0, volumeBauM3 - volumeOcupadoM3);

  const lista: SugestaoAumentoItem[] = [];

  for (const linha of linhas) {
    const volUnitM3 =
      linha.formato === "cilindrico"
        ? (Math.PI * Math.pow(linha.largura / 2, 2) * linha.altura) / 1e6
        : (linha.comprimento * linha.largura * linha.altura) / 1e6;
    const maxPorPeso = linha.peso > 0 ? Math.floor(pesoRestanteKg / linha.peso) : 0;
    const maxPorVolume = volUnitM3 > 0 ? Math.floor(volumeRestanteM3 / volUnitM3) : 0;
    const tetoTeorico = Math.min(maxPorPeso, maxPorVolume, 500);

    if (tetoTeorico <= 0) {
      lista.push({
        linhaId: linha.id,
        produtoId: linha.produtoIds[0] ?? linha.id,
        nome: linha.nome,
        quantidadeAtual: linha.quantidade,
        volumesExtras: 0,
        novaQuantidade: linha.quantidade,
        novaOcupacaoPct: Math.round(base.ocupacao),
        novoPesoPct: capacidadeKg > 0 ? Math.round((base.peso / capacidadeKg) * 100) : 0,
        limitante: maxPorPeso <= maxPorVolume ? "peso" : "espaco",
      });
      continue;
    }

    // Busca binária usando o simulador 3D real para garantir que todos os volumes extras caibam fisicamente
    let lo = 0;
    let hi = tetoTeorico;
    let melhorRes: ResultadoCarga = base;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      const testeLinhas = linhas.map((l) =>
        l.id === linha.id ? { ...l, quantidade: l.quantidade + mid } : l,
      );
      const res = simularCarga(veiculo, testeLinhas);
      if (res.posicoes.length >= totalAtual + mid) {
        lo = mid;
        melhorRes = res;
      } else {
        hi = mid - 1;
      }
    }

    const limitante: "espaco" | "peso" =
      lo >= maxPorPeso && maxPorPeso <= maxPorVolume ? "peso" : "espaco";

    lista.push({
      linhaId: linha.id,
      produtoId: linha.produtoIds[0] ?? linha.id,
      nome: linha.nome,
      quantidadeAtual: linha.quantidade,
      volumesExtras: lo,
      novaQuantidade: linha.quantidade + lo,
      novaOcupacaoPct: Math.round(melhorRes.ocupacao),
      novoPesoPct: capacidadeKg > 0 ? Math.round((melhorRes.peso / capacidadeKg) * 100) : 0,
      limitante,
    });
  }

  return lista.sort((a, b) => b.novaOcupacaoPct - a.novaOcupacaoPct || b.volumesExtras - a.volumesExtras);
}

/**
 * Detecta quando o veículo recomendado fica com espaço ocioso muito grande (ocupação <= 65% e peso <= 70%)
 * e um caminhão menor da frota levaria quase toda a carga (faltando poucos volumes, ex.: 1 a 3 volumes ou até 12%),
 * calculando exatamente quais volumes reduzir para caber 100% no veículo menor.
 */
export function calcularSugestaoReducaoVeiculoMenor<T extends VeiculoParaSugestao>(
  sugestoes: SugestaoVeiculo<T>[],
  linhas: VolumeCarga[],
): SugestaoReducaoVeiculoMenor<T> | null {
  const melhor = sugestoes.find((s) => s.recomendado && s.cabeTudo) ?? sugestoes.find((s) => s.cabeTudo);
  if (!melhor || !linhas.length) return null;

  const totalVolumes = linhas.reduce((acc, l) => acc + l.quantidade, 0);
  if (totalVolumes <= 1) return null;

  const usoPesoAtualPct =
    melhor.capacidadeKg && melhor.capacidadeKg > 0
      ? (melhor.pesoCargaKg / melhor.capacidadeKg) * 100
      : 0;

  // Só sugere reduzir para um veículo menor se o veículo atual tiver espaço ocioso relevante
  if (melhor.ocupacaoPct > 65 || usoPesoAtualPct > 70) return null;

  const limiteFaltantes = Math.max(3, Math.ceil(totalVolumes * 0.12));
  const volMelhor = melhor.volumeBauM3 ?? Infinity;
  const capMelhor = melhor.capacidadeKg ?? Infinity;

  const candidatosMenores = sugestoes
    .filter((s) => {
      if (!s.disponivel || s.cabeTudo || s.alocados <= 0 || !s.resultado) return false;
      if (s.veiculo.id === melhor.veiculo.id) return false;
      if (s.pendentes < 1 || s.pendentes > limiteFaltantes) return false;
      const volMenor = s.volumeBauM3 ?? Infinity;
      const capMenor = s.capacidadeKg ?? Infinity;
      const ehMenor = volMenor < volMelhor - 0.01 || (Math.abs(volMenor - volMelhor) <= 0.01 && capMenor < capMelhor);
      if (!ehMenor) return false;
      const usoPesoMenor = s.capacidadeKg && s.capacidadeKg > 0 ? (s.pesoCargaKg / s.capacidadeKg) * 100 : 0;
      return s.ocupacaoPct >= melhor.ocupacaoPct + 15 || usoPesoMenor >= usoPesoAtualPct + 15;
    })
    .sort((a, b) => a.pendentes - b.pendentes || b.ocupacaoPct - a.ocupacaoPct);

  for (const cand of candidatosMenores) {
    const resMenor = cand.resultado!;
    // Contabiliza quantas unidades de cada linha foram efetivamente alocadas no veículo menor
    const alocadasPorLinha = new Map<string, number>();
    for (const p of resMenor.posicoes) {
      alocadasPorLinha.set(p.linhaId, (alocadasPorLinha.get(p.linhaId) ?? 0) + 1);
    }

    const reducoes: ReducaoItemOrcamento[] = [];
    for (const l of linhas) {
      const alocadosLinha = alocadasPorLinha.get(l.id) ?? 0;
      const reduzir = l.quantidade - alocadosLinha;
      if (reduzir > 0) {
        reducoes.push({
          linhaId: l.id,
          produtoId: l.produtoIds[0] ?? l.id,
          nome: l.nome,
          quantidadeAtual: l.quantidade,
          reduzirVolumes: reduzir,
          novaQuantidade: alocadosLinha,
        });
      }
    }

    const totalReduzir = reducoes.reduce((acc, r) => acc + r.reduzirVolumes, 0);
    if (totalReduzir <= 0 || totalReduzir > limiteFaltantes) continue;

    const linhasReduzidas = linhas
      .map((l) => {
        const red = reducoes.find((r) => r.linhaId === l.id);
        return red ? { ...l, quantidade: red.novaQuantidade } : l;
      })
      .filter((l) => l.quantidade > 0);

    if (!linhasReduzidas.length) continue;
    const totalApos = linhasReduzidas.reduce((acc, l) => acc + l.quantidade, 0);
    const resultadoReduzido = simularCarga(cand.veiculo, linhasReduzidas);
    if (resultadoReduzido.posicoes.length < totalApos) continue;

    const ocupacaoAtualPct = Math.round(melhor.ocupacaoPct);
    const espacoOciosoAtualPct = Math.max(0, 100 - ocupacaoAtualPct);
    const ocupacaoMenorPct = Math.round(resultadoReduzido.ocupacao);
    const ganhoAproveitamentoPct = Math.max(0, ocupacaoMenorPct - ocupacaoAtualPct);
    const textoItens = reducoes
      .map((r) => `${r.reduzirVolumes} × ${r.nome}`)
      .join(", ");

    return {
      veiculoAtual: melhor.veiculo,
      ocupacaoAtualPct,
      espacoOciosoAtualPct,
      veiculoMenor: cand.veiculo,
      ocupacaoMenorPct,
      totalVolumesReduzir: totalReduzir,
      reducoes,
      ganhoAproveitamentoPct,
      resultadoReduzido,
      resumo: `Reduzindo ${totalReduzir} ${totalReduzir === 1 ? "volume" : "volumes"} (${textoItens}), 100% da carga cabe em ${cand.veiculo.plate} · ${cand.veiculo.name} (${ocupacaoMenorPct}% de ocupação) em vez de deixar ${espacoOciosoAtualPct}% ocioso em ${melhor.veiculo.plate} · ${melhor.veiculo.name}.`,
    };
  }

  return null;
}

export function analisarCargaOrcamento<T extends VeiculoParaSugestao>(
  veiculos: T[],
  linhas: VolumeCarga[],
  aoProgredir?: (progresso: ProgressoSugestaoVeiculos) => void,
): AnaliseCargaOrcamento<T> {
  const sugestoes = sugerirVeiculosParaCarga(veiculos, linhas, aoProgredir);
  const melhorVeiculo = sugestoes.find((s) => s.recomendado) ?? sugestoes[0] ?? null;
  const sugestoesAumento =
    melhorVeiculo && melhorVeiculo.cabeTudo
      ? calcularSugestoesAumentoItem(melhorVeiculo.veiculo, linhas, melhorVeiculo.resultado)
      : [];
  const sugestaoReducao = calcularSugestaoReducaoVeiculoMenor(sugestoes, linhas);

  return {
    sugestoes,
    melhorVeiculo,
    sugestoesAumento,
    sugestaoReducao,
  };
}