import {
  capacidadeEfetivaPesoKg,
  volumeVeiculoM3,
  type DadosCubagemVeiculo,
} from "./calculosCubagem";
import {
  calcularEquilibrioCarga,
  simularCarga,
  validarMontagem,
  type ResultadoCarga,
  type VolumeCarga,
} from "./planejamentoCarga";

export type VeiculoParaSugestao = DadosCubagemVeiculo & {
  id: string;
  name: string;
  plate: string;
  unidade_id?: string | null;
};

export interface SugestaoVeiculo<T extends VeiculoParaSugestao = VeiculoParaSugestao> {
  veiculo: T;
  disponivel: boolean;
  motivoIndisponivel: string | null;
  cabeTudo: boolean;
  alocados: number;
  totalVolumes: number;
  pendentes: number;
  ocupacaoPct: number;
  pesoCargaKg: number;
  capacidadeKg: number | null;
  volumeBauM3: number | null;
  soltos: number;
  desvioLateralPct: number;
  recomendado: boolean;
  motivoRecomendacao: string | null;
  resultado: ResultadoCarga | null;
}

export interface ProgressoSugestaoVeiculos {
  processados: number;
  total: number;
  porcentagem: number;
  veiculoAtual: string;
}

/**
 * Avalia todos os veículos cadastrados para a carga informada e ordena do mais adequado ao menos adequado.
 * Prioriza o menor veículo em que 100% da carga cabe com segurança (sem volumes soltos),
 * evitando desperdiçar caminhões grandes para cargas que cabem em veículos menores.
 */
export function sugerirVeiculosParaCarga<T extends VeiculoParaSugestao>(
  veiculos: T[],
  linhas: VolumeCarga[],
  aoProgredir?: (progresso: ProgressoSugestaoVeiculos) => void,
): SugestaoVeiculo<T>[] {
  const totalVolumes = linhas.reduce((acc, l) => acc + Math.max(0, Math.round(Number(l.quantidade) || 0)), 0);
  const pesoTotalSolicitado = linhas.reduce((acc, l) => acc + (Number(l.peso) || 0) * Math.max(0, Number(l.quantidade) || 0), 0);
  const totalVeiculos = veiculos.length;

  const avaliarVeiculo = (veiculo: T): SugestaoVeiculo<T> => {
    const volumeBauM3 = volumeVeiculoM3(veiculo);
    const capacidadeKg = capacidadeEfetivaPesoKg(veiculo);
    const pbt = Number(veiculo.peso_bruto_maximo_kg);
    const tara = Number(veiculo.tara_kg);
    const avisoPeso =
      Number.isFinite(pbt) && pbt > 0 && Number.isFinite(tara) && tara > 0 && pbt <= tara
        ? `PBT (${pbt} kg) é menor ou igual à tara (${tara} kg)`
        : null;

    if (volumeBauM3 === null) {
      return {
        veiculo,
        disponivel: false,
        motivoIndisponivel: "Sem medidas internas cadastradas",
        cabeTudo: false,
        alocados: 0,
        totalVolumes,
        pendentes: totalVolumes,
        ocupacaoPct: 0,
        pesoCargaKg: 0,
        capacidadeKg,
        volumeBauM3: null,
        soltos: 0,
        desvioLateralPct: 0,
        recomendado: false,
        motivoRecomendacao: null,
        resultado: null,
      };
    }

    if (capacidadeKg === null || capacidadeKg <= 0) {
      return {
        veiculo,
        disponivel: false,
        motivoIndisponivel: avisoPeso ?? "Capacidade de peso inválida (verifique PBT e tara)",
        cabeTudo: false,
        alocados: 0,
        totalVolumes,
        pendentes: totalVolumes,
        ocupacaoPct: 0,
        pesoCargaKg: 0,
        capacidadeKg,
        volumeBauM3,
        soltos: 0,
        desvioLateralPct: 0,
        recomendado: false,
        motivoRecomendacao: null,
        resultado: null,
      };
    }

    const erroValidacao = validarMontagem(veiculo, linhas);
    if (erroValidacao) {
      return {
        veiculo,
        disponivel: false,
        motivoIndisponivel: erroValidacao,
        cabeTudo: false,
        alocados: 0,
        totalVolumes,
        pendentes: totalVolumes,
        ocupacaoPct: 0,
        pesoCargaKg: 0,
        capacidadeKg,
        volumeBauM3,
        soltos: 0,
        desvioLateralPct: 0,
        recomendado: false,
        motivoRecomendacao: null,
        resultado: null,
      };
    }

    const resultado = simularCarga(veiculo, linhas);
    const pendentes = resultado.pendentes.reduce((n, p) => n + p.quantidade, 0);
    const alocados = resultado.posicoes.length;
    const cabeTudo = totalVolumes > 0 && pendentes === 0 && alocados === totalVolumes;
    const eq = resultado.equilibrio ?? calcularEquilibrioCarga(veiculo, resultado.posicoes);

    return {
      veiculo,
      disponivel: true,
      motivoIndisponivel: null,
      cabeTudo,
      alocados,
      totalVolumes,
      pendentes,
      ocupacaoPct: resultado.ocupacao,
      pesoCargaKg: resultado.peso,
      capacidadeKg: resultado.capacidade,
      volumeBauM3,
      soltos: eq.seguranca.soltos,
      desvioLateralPct: eq.desvioLateralPct,
      recomendado: false,
      motivoRecomendacao: null,
      resultado,
    };
  };

  const lista: SugestaoVeiculo<T>[] = veiculos.map((veiculo, indice) => {
    if (aoProgredir && totalVeiculos > 0) {
      aoProgredir({
        processados: indice,
        total: totalVeiculos,
        porcentagem: Math.round((indice / totalVeiculos) * 100),
        veiculoAtual: veiculo.name,
      });
    }
    const item = avaliarVeiculo(veiculo);
    if (aoProgredir && totalVeiculos > 0) {
      const feitos = indice + 1;
      aoProgredir({
        processados: feitos,
        total: totalVeiculos,
        porcentagem: Math.round((feitos / totalVeiculos) * 100),
        veiculoAtual: veiculo.name,
      });
    }
    return item;
  });

  lista.sort((a, b) => {
    if (a.disponivel !== b.disponivel) return a.disponivel ? -1 : 1;
    if (!a.disponivel) return a.veiculo.name.localeCompare(b.veiculo.name);
    if (a.cabeTudo !== b.cabeTudo) return a.cabeTudo ? -1 : 1;
    if (a.cabeTudo && b.cabeTudo) {
      if (a.soltos !== b.soltos) return a.soltos - b.soltos;
      // Prefere o menor veículo em que tudo cabe (melhor aproveitamento sem desperdício de porte)
      const volA = a.volumeBauM3 ?? Number.POSITIVE_INFINITY;
      const volB = b.volumeBauM3 ?? Number.POSITIVE_INFINITY;
      if (Math.abs(volA - volB) > 0.05) return volA - volB;
      if (Math.abs(a.ocupacaoPct - b.ocupacaoPct) > 0.5) return b.ocupacaoPct - a.ocupacaoPct;
      return a.desvioLateralPct - b.desvioLateralPct;
    }
    // Nenhum comporta 100%: prioriza quem leva mais volumes
    if (a.alocados !== b.alocados) return b.alocados - a.alocados;
    return b.ocupacaoPct - a.ocupacaoPct;
  });

  const melhor = lista.find((item) => item.disponivel && item.alocados > 0);
  if (melhor) {
    melhor.recomendado = true;
    if (melhor.cabeTudo) {
      const pctPeso = melhor.capacidadeKg ? Math.round((pesoTotalSolicitado / melhor.capacidadeKg) * 100) : 0;
      melhor.motivoRecomendacao = `Comporta 100% da carga (${Math.round(melhor.ocupacaoPct)}% do baú · ${pctPeso}% do peso) no menor veículo ideal.`;
    } else {
      melhor.motivoRecomendacao = `Maior capacidade para esta carga (${melhor.alocados} de ${melhor.totalVolumes} volumes; ${melhor.pendentes} excedente(s)).`;
    }
  }

  return lista;
}