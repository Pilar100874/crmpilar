import {
  capacidadeEfetivaPesoKg,
  cubagemVeiculoCompleta,
  numeroPositivo,
  resumoCubagemProduto,
  volumeVeiculoM3,
  type DadosCubagemProduto,
  type DadosCubagemVeiculo,
} from "./calculosCubagem";

export interface VeiculoParaCapacidade extends DadosCubagemVeiculo {
  id: string;
  name: string;
  plate: string;
  vehicle_type?: string;
}

export interface CapacidadeNoVeiculo {
  veiculo: VeiculoParaCapacidade;
  volumeVeiculoM3: number;
  capacidadePesoKg: number;
  volumesPorCamada: number;
  maxCamadas: number;
  maxVolumes: number;
  maxUnidades: number;
  maxUnidadesPorEspaco: number;
  pesoCargaMaximaKg: number;
  ocupacaoVolumePct: number;
  ocupacaoPesoPct: number;
  limitante: "dimensao" | "espaco" | "peso" | "peso_invalido";
  avisoPeso: string | null;
}

export interface AnalisePedidoVeiculo {
  quantidadePedido: number;
  volumesNecessarios: number;
  veiculoIdeal: CapacidadeNoVeiculo | null;
  cabeEmUmaViagem: boolean;
  viagensNecessarias: number;
  faltamUnidades: number;
  faltamVolumes: number;
  aproveitamentoPct: number;
}

function maximoNaCamada(vLargura: number, vComprimento: number, w: number, c: number): number {
  // Testa orientação normal + aproveitamento da faixa lateral/frontal sobrando na outra orientação
  const calcular = (bw: number, bc: number) => {
    const cols = Math.floor((vLargura + 1e-6) / bw);
    const rows = Math.floor((vComprimento + 1e-6) / bc);
    if (cols <= 0 || rows <= 0) return 0;
    const principal = cols * rows;
    const sobraL = vLargura - cols * bw;
    const sobraC = vComprimento - rows * bc;
    const extraL = Math.floor((sobraL + 1e-6) / bc) * Math.floor((vComprimento + 1e-6) / bw);
    const extraC = Math.floor((vLargura + 1e-6) / bc) * Math.floor((sobraC + 1e-6) / bw);
    return principal + Math.max(extraL, extraC);
  };
  return Math.max(calcular(w, c), calcular(c, w));
}

export function extrairVolumeEfetivoProduto(dados: DadosCubagemProduto) {
  const resumo = resumoCubagemProduto(dados);
  const agrupado = resumo.agrupado;
  const cilindro = !agrupado && dados.formato_geometrico === "cilindrico";
  const comprimento = numeroPositivo(agrupado ? dados.embalagem_comprimento : cilindro ? dados.diametro : dados.comprimento);
  const largura = numeroPositivo(agrupado ? dados.embalagem_largura : cilindro ? dados.diametro : dados.largura);
  const altura = numeroPositivo(agrupado ? dados.embalagem_altura : dados.altura);
  const peso = resumo.pesoSeparacaoKg;
  const volumeM3 = resumo.volumeSeparacaoM3;
  if (comprimento === null || largura === null || altura === null || peso === null || volumeM3 === null) {
    return null;
  }
  const permiteEmpilhar = Boolean(dados.permite_empilhamento_acima);
  const semLimite = dados.sem_limite_peso_empilhamento ?? (dados.peso_maximo_empilhamento_kg === null || dados.peso_maximo_empilhamento_kg === undefined || String(dados.peso_maximo_empilhamento_kg).trim() === "");
  const pesoMaximoAcimaKg = permiteEmpilhar && !semLimite ? numeroPositivo(dados.peso_maximo_empilhamento_kg) : null;
  const permiteQualquerAngulo = Boolean(dados.permite_girar_qualquer_angulo);
  return {
    agrupado,
    tipoAgrupamento: agrupado ? (dados.tipo_agrupamento as "caixa" | "palete") : "individual" as const,
    itensPorVolume: resumo.quantidade,
    comprimento,
    largura,
    altura,
    peso,
    volumeM3,
    permiteEmpilhar,
    pesoMaximoAcimaKg,
    permiteQualquerAngulo,
  };
}

export function veiculoTemCubagemEPeso(v: DadosCubagemVeiculo): boolean {
  return volumeVeiculoM3(v) !== null && (capacidadeEfetivaPesoKg(v) ?? 0) > 0;
}

export function veiculoTemMedidasInternas(v: DadosCubagemVeiculo): boolean {
  return cubagemVeiculoCompleta(v);
}

export function diagnosticoPesoVeiculo(v: DadosCubagemVeiculo): string | null {
  const capKg = capacidadeEfetivaPesoKg(v);
  if (capKg !== null && capKg > 0) return null;
  const tara = numeroPositivo(v.tara_kg);
  const pbt = numeroPositivo(v.peso_bruto_maximo_kg);
  if (tara !== null && pbt !== null && pbt <= tara) {
    return `PBT (${pbt.toLocaleString("pt-BR")} kg) menor ou igual à tara (${tara.toLocaleString("pt-BR")} kg) — ajuste no cadastro do veículo.`;
  }
  return "Capacidade de peso não informada — informe no cadastro do veículo.";
}

export function calcularCapacidadeNosVeiculos(
  dados: DadosCubagemProduto,
  veiculos: VeiculoParaCapacidade[],
): CapacidadeNoVeiculo[] {
  const vol = extrairVolumeEfetivoProduto(dados);
  if (!vol) return [];

  const resultados: CapacidadeNoVeiculo[] = [];
  for (const v of veiculos) {
    const vM3 = volumeVeiculoM3(v);
    if (vM3 === null) continue;
    const capKg = capacidadeEfetivaPesoKg(v);
    const avisoPeso = diagnosticoPesoVeiculo(v);
    const pesoValido = capKg !== null && capKg > 0;

    const vC = Number(v.comprimento_interno_cm);
    const vL = Number(v.largura_interna_cm);
    const vA = Number(v.altura_interna_cm);

    const orientacoesVerticais: [number, number, number][] = vol.permiteQualquerAngulo
      ? [
          [vol.largura, vol.comprimento, vol.altura],
          [vol.largura, vol.altura, vol.comprimento],
          [vol.altura, vol.comprimento, vol.largura],
        ]
      : [[vol.largura, vol.comprimento, vol.altura]];

    let volumesPorCamada = 0;
    let maxCamadas = 0;
    let maxPorEspaco = 0;

    for (const [oL, oC, oA] of orientacoesVerticais) {
      if (oA > vA + 1e-6) continue;
      const naCamada = maximoNaCamada(vL, vC, oL, oC);
      if (naCamada <= 0) continue;
      let camadas = 1;
      if (vol.permiteEmpilhar) {
        const porAltura = Math.floor((vA + 1e-6) / oA);
        const porPesoEmp = vol.pesoMaximoAcimaKg !== null
          ? 1 + Math.floor((vol.pesoMaximoAcimaKg + 1e-6) / vol.peso)
          : porAltura;
        camadas = Math.max(1, Math.min(porAltura, porPesoEmp));
      }
      const totalEspaco = naCamada * camadas;
      if (totalEspaco > maxPorEspaco) {
        maxPorEspaco = totalEspaco;
        volumesPorCamada = naCamada;
        maxCamadas = camadas;
      }
    }

    const maxUnidadesPorEspaco = maxPorEspaco * vol.itensPorVolume;
    const maxPorPeso = pesoValido ? Math.floor((capKg + 1e-6) / vol.peso) : 0;
    const maxVolumes = pesoValido ? Math.min(maxPorEspaco, maxPorPeso) : 0;
    const maxUnidades = maxVolumes * vol.itensPorVolume;
    const pesoCargaMaximaKg = maxVolumes * vol.peso;
    const limitante: CapacidadeNoVeiculo["limitante"] = !pesoValido
      ? "peso_invalido"
      : maxPorEspaco === 0
        ? "dimensao"
        : maxPorPeso < maxPorEspaco
          ? "peso"
          : "espaco";

    resultados.push({
      veiculo: v,
      volumeVeiculoM3: vM3,
      capacidadePesoKg: pesoValido ? capKg : 0,
      volumesPorCamada,
      maxCamadas,
      maxVolumes,
      maxUnidades,
      maxUnidadesPorEspaco,
      pesoCargaMaximaKg,
      ocupacaoVolumePct: Math.min(100, ((maxVolumes * vol.volumeM3) / vM3) * 100),
      ocupacaoPesoPct: pesoValido ? Math.min(100, (pesoCargaMaximaKg / capKg) * 100) : 0,
      limitante,
      avisoPeso,
    });
  }

  // Ordena do menor veículo apto para o maior (deixando sem capacidade no final)
  return resultados.sort((a, b) => {
    if (a.maxUnidades === 0 && b.maxUnidades > 0) return 1;
    if (b.maxUnidades === 0 && a.maxUnidades > 0) return -1;
    return a.maxUnidades - b.maxUnidades || a.volumeVeiculoM3 - b.volumeVeiculoM3;
  });
}

export function analisarPedidoNosVeiculos(
  quantidadePedido: number,
  itensPorVolume: number,
  capacidades: CapacidadeNoVeiculo[],
): AnalisePedidoVeiculo | null {
  if (!Number.isFinite(quantidadePedido) || quantidadePedido <= 0) return null;
  const qtd = Math.floor(quantidadePedido);
  const volumesNecessarios = Math.ceil(qtd / Math.max(1, itensPorVolume));
  const aptos = capacidades.filter(c => c.maxVolumes > 0);
  if (!aptos.length) {
    return {
      quantidadePedido: qtd,
      volumesNecessarios,
      veiculoIdeal: null,
      cabeEmUmaViagem: false,
      viagensNecessarias: 0,
      faltamUnidades: 0,
      faltamVolumes: 0,
      aproveitamentoPct: 0,
    };
  }

  // Veículo ideal: o menor veículo que comporta todos os volumes do pedido em 1 viagem
  const ideal = aptos.find(c => c.maxVolumes >= volumesNecessarios) ?? null;
  if (ideal) {
    const faltamVolumes = Math.max(0, ideal.maxVolumes - volumesNecessarios);
    const faltamUnidades = Math.max(0, ideal.maxUnidades - qtd);
    return {
      quantidadePedido: qtd,
      volumesNecessarios,
      veiculoIdeal: ideal,
      cabeEmUmaViagem: true,
      viagensNecessarias: 1,
      faltamUnidades,
      faltamVolumes,
      aproveitamentoPct: Math.min(100, (volumesNecessarios / ideal.maxVolumes) * 100),
    };
  }

  // Excede o maior veículo: usa o maior como referência e calcula viagens e saldo da última viagem
  const maior = aptos[aptos.length - 1]!;
  const viagensNecessarias = Math.ceil(volumesNecessarios / maior.maxVolumes);
  const capacidadeTotalVolumes = viagensNecessarias * maior.maxVolumes;
  const capacidadeTotalUnidades = viagensNecessarias * maior.maxUnidades;
  return {
    quantidadePedido: qtd,
    volumesNecessarios,
    veiculoIdeal: maior,
    cabeEmUmaViagem: false,
    viagensNecessarias,
    faltamUnidades: Math.max(0, capacidadeTotalUnidades - qtd),
    faltamVolumes: Math.max(0, capacidadeTotalVolumes - volumesNecessarios),
    aproveitamentoPct: Math.min(100, (volumesNecessarios / capacidadeTotalVolumes) * 100),
  };
}