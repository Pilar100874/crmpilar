/**
 * Peso por eixo no planejamento de carga.
 *
 * Usa as distâncias dos eixos do cadastro do veículo quando as duas estão informadas; sem elas, cai
 * numa geometria típica por quantidade de eixos (caminhão rígido até 4 eixos; cavalo + carreta a
 * partir de 5). Os limites são os legais por conjunto de eixos. Orienta a arrumação, não substitui a balança.
 */
export interface VeiculoPesoEixo {
  comprimento_interno_cm?: number | string | null;
  numero_eixos?: number | null;
  tara_kg?: number | string | null;
  /** Rígido: do eixo dianteiro ao centro dos eixos traseiros. Carreta: do pino-rei ao centro dos eixos da carreta. */
  distancia_entre_eixos_cm?: number | string | null;
  /** Rígido: do eixo dianteiro ao início da carroceria. Carreta: do início da carroceria ao pino-rei. */
  distancia_apoio_dianteiro_cm?: number | string | null;
}

/** Rótulos das duas distâncias conforme o tipo de veículo (carreta a partir de 5 eixos). */
export function rotulosDistanciaEixos(numeroEixos: number | string | null | undefined) {
  return Number(numeroEixos) >= 5
    ? { entreEixos: "Do pino-rei ao centro dos eixos da carreta (cm)", apoio: "Do início da carroceria ao pino-rei (cm)" }
    : { entreEixos: "Distância entre eixos (cm)", apoio: "Do eixo dianteiro ao início da carroceria (cm)" };
}

/** As duas distâncias quando o cadastro as tem completas; null faz a análise usar a geometria típica. */
export function distanciasEixosCadastradas(veiculo: VeiculoPesoEixo): { entreEixos: number; apoio: number } | null {
  const vazio = (v: unknown) => v === null || v === undefined || String(v).trim() === "";
  if (vazio(veiculo.distancia_entre_eixos_cm) || vazio(veiculo.distancia_apoio_dianteiro_cm)) return null;
  const entreEixos = numero(veiculo.distancia_entre_eixos_cm);
  const apoio = numero(veiculo.distancia_apoio_dianteiro_cm);
  return entreEixos > 0 && apoio >= 0 ? { entreEixos, apoio } : null;
}

export interface VolumePesoEixo {
  z: number;
  comprimento: number;
  peso: number;
}

export type StatusPesoEixo = "ok" | "tolerancia" | "excedido";

export interface GrupoPesoEixo {
  chave: "dianteiro" | "tracao" | "traseiro" | "carreta";
  nome: string;
  eixos: number;
  /** Peso da carga apoiado neste conjunto. */
  cargaKg: number;
  /** Parte da tara (peso do veículo vazio) neste conjunto; 0 quando a tara não está cadastrada. */
  taraKg: number;
  totalKg: number;
  limiteKg: number;
  usoPct: number;
  status: StatusPesoEixo;
}

export interface AnalisePesoEixos {
  grupos: GrupoPesoEixo[];
  status: StatusPesoEixo;
  /** true = sem tara cadastrada: os pesos mostram só a carga. */
  semTara: boolean;
  /** true = usou as distâncias dos eixos do cadastro; false = geometria típica (estimativa). */
  medidasCadastradas: boolean;
  mensagem: string;
}

/** Tolerância legal por eixo na pesagem (12,5%). */
export const TOLERANCIA_PESO_EIXO = 0.125;

/** Limite legal por conjunto de eixos (kg). */
const LIMITE_DIANTEIRO = 6000;
const LIMITE_DIANTEIRO_DUPLO = 12000;
const LIMITE_EIXO_ISOLADO = 10000;
const LIMITE_TANDEM_DUPLO = 17000;
const LIMITE_TANDEM_TRIPLO = 25500;
const limiteConjuntoTraseiro = (eixos: number) =>
  eixos <= 1 ? LIMITE_EIXO_ISOLADO : eixos === 2 ? LIMITE_TANDEM_DUPLO : eixos === 3 ? LIMITE_TANDEM_TRIPLO : 8500 * eixos;

function numero(v: unknown) {
  const n = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

function statusDoUso(totalKg: number, limiteKg: number): StatusPesoEixo {
  if (totalKg <= limiteKg) return "ok";
  return totalKg <= limiteKg * (1 + TOLERANCIA_PESO_EIXO) ? "tolerancia" : "excedido";
}

interface Conjunto { chave: GrupoPesoEixo["chave"]; nome: string; eixos: number; limiteKg: number; parteTara: number }

/** Conjuntos de eixos por quantidade total; null quando o veículo não informa eixos válidos. */
export function conjuntosDeEixos(numeroEixos: number | null | undefined): { articulado: boolean; conjuntos: Conjunto[] } | null {
  const n = Math.round(Number(numeroEixos));
  if (!Number.isFinite(n) || n < 2) return null;
  if (n <= 4) {
    const dianteiros = n === 4 ? 2 : 1;
    const traseiros = n - dianteiros;
    const taraFrente = n === 2 ? 0.55 : n === 3 ? 0.45 : 0.5;
    return {
      articulado: false,
      conjuntos: [
        { chave: "dianteiro", nome: dianteiros === 2 ? "Eixos dianteiros" : "Eixo dianteiro", eixos: dianteiros, limiteKg: dianteiros === 2 ? LIMITE_DIANTEIRO_DUPLO : LIMITE_DIANTEIRO, parteTara: taraFrente },
        { chave: "traseiro", nome: traseiros === 2 ? "Eixos traseiros" : "Eixo traseiro", eixos: traseiros, limiteKg: limiteConjuntoTraseiro(traseiros), parteTara: 1 - taraFrente },
      ],
    };
  }
  const tracao = n === 5 ? 1 : 2;
  const carreta = n - 1 - tracao;
  return {
    articulado: true,
    conjuntos: [
      { chave: "dianteiro", nome: "Eixo dianteiro do cavalo", eixos: 1, limiteKg: LIMITE_DIANTEIRO, parteTara: 0.25 },
      { chave: "tracao", nome: tracao === 2 ? "Eixos de tração do cavalo" : "Eixo de tração do cavalo", eixos: tracao, limiteKg: limiteConjuntoTraseiro(tracao), parteTara: 0.3 },
      { chave: "carreta", nome: "Eixos da carreta", eixos: carreta, limiteKg: limiteConjuntoTraseiro(carreta), parteTara: 0.45 },
    ],
  };
}

/**
 * Distribui o peso da carga entre os conjuntos de eixos pela posição de cada volume ao longo do
 * compartimento (z = 0 na parede da cabine, crescendo até a porta traseira).
 */
export function analisarPesoPorEixo(veiculo: VeiculoPesoEixo, posicoes: VolumePesoEixo[]): AnalisePesoEixos | null {
  const comprimento = numero(veiculo.comprimento_interno_cm);
  const modelo = conjuntosDeEixos(veiculo.numero_eixos);
  if (!modelo || comprimento <= 0) return null;

  let pesoCarga = 0;
  let momento = 0;
  for (const p of posicoes) {
    const peso = Math.max(0, numero(p.peso));
    pesoCarga += peso;
    momento += peso * (numero(p.z) + numero(p.comprimento) / 2);
  }
  const centro = pesoCarga > 0 ? momento / pesoCarga : comprimento / 2;

  const medidas = distanciasEixosCadastradas(veiculo);
  const cargaPorConjunto: Record<string, number> = {};
  if (!modelo.articulado) {
    // Eixo dianteiro à frente do compartimento (sob a cabine); conjunto traseiro a 62% do comprimento.
    const apoioFrente = medidas ? -medidas.apoio : -Math.min(120, comprimento * 0.2);
    const apoioTras = medidas ? medidas.entreEixos - medidas.apoio : comprimento * 0.62;
    const tras = pesoCarga * (centro - apoioFrente) / (apoioTras - apoioFrente);
    cargaPorConjunto.traseiro = Math.max(0, tras);
    cargaPorConjunto.dianteiro = Math.max(0, pesoCarga - tras);
  } else {
    // Carreta apoiada no pino-rei (perto da frente) e no conjunto de eixos traseiro.
    const pino = medidas ? medidas.apoio : Math.min(120, comprimento * 0.1);
    const apoioCarreta = medidas ? medidas.apoio + medidas.entreEixos : comprimento * 0.78;
    const naCarreta = Math.max(0, pesoCarga * (centro - pino) / (apoioCarreta - pino));
    const noPino = Math.max(0, pesoCarga - naCarreta);
    cargaPorConjunto.carreta = naCarreta;
    cargaPorConjunto.tracao = noPino * 0.88;
    cargaPorConjunto.dianteiro = noPino * 0.12;
  }

  const tara = Math.max(0, numero(veiculo.tara_kg));
  const semTara = tara <= 0;
  const grupos: GrupoPesoEixo[] = modelo.conjuntos.map((c) => {
    const cargaKg = cargaPorConjunto[c.chave] ?? 0;
    const taraKg = tara * c.parteTara;
    const totalKg = cargaKg + taraKg;
    return {
      chave: c.chave, nome: c.nome, eixos: c.eixos, cargaKg, taraKg, totalKg, limiteKg: c.limiteKg,
      usoPct: (totalKg / c.limiteKg) * 100, status: statusDoUso(totalKg, c.limiteKg),
    };
  });

  const status: StatusPesoEixo = grupos.some((g) => g.status === "excedido") ? "excedido" : grupos.some((g) => g.status === "tolerancia") ? "tolerancia" : "ok";
  const piores = grupos.filter((g) => g.status === status && status !== "ok").map((g) => g.nome.toLowerCase());
  const mensagem = status === "ok"
    ? "Todos os eixos dentro do limite legal."
    : status === "tolerancia"
      ? `Acima do limite, mas dentro da tolerância de 12,5%: ${piores.join(", ")}.`
      : `Excesso de peso: ${piores.join(", ")}. Redistribua a carga ou use um veículo maior.`;
  return { grupos, status, semTara, medidasCadastradas: !!medidas, mensagem };
}
