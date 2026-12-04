import tractorUnitAsset from "@/assets/models/tractor-unit.glb.asset.json";
import dayCabTractorAsset from "@/assets/models/day-cab-tractor.glb.asset.json";
import panelVanAsset from "@/assets/models/panel-van.glb.asset.json";
import boxTruckAsset from "@/assets/models/box-truck.glb.asset.json";
import flatbedTruckAsset from "@/assets/models/flatbed-truck.glb.asset.json";
import refrigeratedTruckAsset from "@/assets/models/refrigerated-truck.glb.asset.json";
import dryVanTrailerAsset from "@/assets/models/dry-van-trailer.glb.asset.json";
import curtainsideTrailerAsset from "@/assets/models/curtainside-trailer.glb.asset.json";

export type CodigoModeloVeiculo3D =
  | "van_furgao"
  | "van_aberta"
  | "toco_bau_4x2"
  | "toco_aberta_4x2"
  | "truck_bau_6x2"
  | "truck_aberta_6x2"
  | "carreta_bau"
  | "carreta_aberta"
  | "carreta_sider";

export type TipoCarroceria3D = "bau" | "aberta" | "sider" | "bitrem" | "conteiner" | "graneleiro" | "tanque";
export type TipoPiso3D = "madeira" | "metal";
export type CodigoCavalo3D = "sleeper_4x2" | "day_cab_6x4";
export type StatusImportacaoModelo = "glb_importado" | "adaptado_modular";

export type TipoCarroceriaCadastro = "bau" | "bitrem" | "carroceria" | "conteiner" | "graneleiro" | "tanque";

export const TIPOS_CARROCERIA_VEICULO: { valor: TipoCarroceriaCadastro; rotulo: string }[] = [
  { valor: "bau", rotulo: "Baú" },
  { valor: "bitrem", rotulo: "Bitrem" },
  { valor: "carroceria", rotulo: "Carroceria" },
  { valor: "conteiner", rotulo: "Contêiner" },
  { valor: "graneleiro", rotulo: "Graneleiro" },
  { valor: "tanque", rotulo: "Tanque" },
];

export const OPCOES_NUMERO_EIXOS = [2, 3, 4, 5, 6, 7, 8, 9] as const;

export function mapearTipoCarroceriaCadastro(tipo?: string | null): TipoCarroceria3D | null {
  switch (tipo) {
    case "bau":
      return "bau";
    case "bitrem":
      return "bitrem";
    case "carroceria":
      return "aberta";
    case "conteiner":
      return "conteiner";
    case "graneleiro":
      return "graneleiro";
    case "tanque":
      return "tanque";
    default:
      return null;
  }
}

export interface DefinicaoCabineGlb {
  id: string;
  nome: string;
  glbUrl: string;
  /** Fração do comprimento original (da frente para trás) que corresponde à cabine preservada */
  fracaoCabineFrente: number;
  /** Comprimento real aproximado da cabine (metros) para posicionamento sem deformação */
  comprimentoCabineM: number;
  /** Largura real aproximada da cabine (metros) */
  larguraCabineM: number;
  /** Se true, usa o cavalo mecânico inteiro sem recorte (carretas) */
  cavaloCompleto?: boolean;
  autor: string;
  licenca: string;
  fonteUrl: string;
}

export interface ModeloVeiculoBiblioteca3D {
  codigo: CodigoModeloVeiculo3D;
  nome: string;
  categoria: "Van" | "Toco 4x2" | "Truck 6x2" | "Carreta";
  descricao: string;
  tipoCarroceria: TipoCarroceria3D;
  tipoPisoPadrao: TipoPiso3D;
  eixosTotais: number;
  eixosTraseiros: number;
  ehCarreta: boolean;
  cabinePadraoId: string;
  /** URL do GLB completo representativo (usado em prévia/catálogo) */
  glbReferenciaUrl: string;
  /** Status transparente: modelo GLB importado direto ou adaptado modularmente ao padrão brasileiro */
  statusImportacao: StatusImportacaoModelo;
  notaAdaptacao: string;
  dimensoesInternasPadraoCm: {
    comprimento: number;
    largura: number;
    altura: number;
    pesoUtilKg: number;
  };
  credito: string;
  licenca: string;
  fonteUrl: string;
}

export interface ConfigVeiculo3D {
  modeloCodigo: CodigoModeloVeiculo3D;
  tipoCarroceria: TipoCarroceria3D;
  eixosTraseiros: number;
  ehCarreta: boolean;
  cavaloCodigo: CodigoCavalo3D;
  tipoPiso: TipoPiso3D;
  modeloCustomId?: string | null;
  modeloCustomGlbUrl?: string | null;
  modeloCustomNome?: string | null;
}

export const CABINES_GLB: Record<string, DefinicaoCabineGlb> = {
  van_panel: {
    id: "van_panel",
    nome: "Cabine Van Furgão (GLB)",
    glbUrl: panelVanAsset.url,
    // Frente em z=+2.824 até divisória atrás das portas/bancos em z=+0.20 (total 5.669m -> 46,3%)
    fracaoCabineFrente: 0.463,
    comprimentoCabineM: 2.62,
    larguraCabineM: 2.06,
    autor: "vinish.dev",
    licenca: "CC BY 4.0",
    fonteUrl: "https://vinish.dev/free-3d-models/vans",
  },
  caminhao_urbano: {
    id: "caminhao_urbano",
    nome: "Cabine Caminhão 4x2 (GLB)",
    glbUrl: boxTruckAsset.url,
    // Frente em z=+3.336 até vão limpo entre fim da cabine (+1.58) e início do baú (+1.39) -> z=+1.48 (28,2%)
    fracaoCabineFrente: 0.282,
    comprimentoCabineM: 1.86,
    larguraCabineM: 2.7,
    autor: "vinish.dev",
    licenca: "CC BY 4.0",
    fonteUrl: "https://vinish.dev/free-3d-models/trucks",
  },
  caminhao_pesado: {
    id: "caminhao_pesado",
    nome: "Cabine Caminhão 6x2 (GLB)",
    glbUrl: flatbedTruckAsset.url,
    // Frente em z=+4.467 até vão limpo entre fim da cabine (+2.55) e início da carroceria (+2.27) -> z=+2.41 (23,2%)
    fracaoCabineFrente: 0.232,
    comprimentoCabineM: 2.06,
    larguraCabineM: 2.95,
    autor: "vinish.dev",
    licenca: "CC BY 4.0",
    fonteUrl: "https://vinish.dev/free-3d-models/trucks",
  },
  sleeper_4x2: {
    id: "sleeper_4x2",
    nome: "Cavalo Mecânico 4x2 Sleeper (Teto Alto)",
    glbUrl: tractorUnitAsset.url,
    fracaoCabineFrente: 1,
    comprimentoCabineM: 5.98,
    larguraCabineM: 2.95,
    cavaloCompleto: true,
    autor: "vinish.dev",
    licenca: "CC BY 4.0",
    fonteUrl: "https://vinish.dev/free-3d-models/trucks",
  },
  day_cab_6x4: {
    id: "day_cab_6x4",
    nome: "Cavalo Mecânico 6x4 Day Cab (Teto Baixo)",
    glbUrl: dayCabTractorAsset.url,
    fracaoCabineFrente: 1,
    comprimentoCabineM: 6.44,
    larguraCabineM: 2.95,
    cavaloCompleto: true,
    autor: "vinish.dev",
    licenca: "CC BY 4.0",
    fonteUrl: "https://vinish.dev/free-3d-models/semi-trucks",
  },
};

export const CAVALOS_MECANICOS: { codigo: CodigoCavalo3D; nome: string; descricao: string; glbUrl: string }[] = [
  {
    codigo: "sleeper_4x2",
    nome: "Cavalo 4x2 Sleeper (Teto Alto)",
    descricao: "Cabine leito azul com defletores, tanques e 5ª roda (GLB)",
    glbUrl: tractorUnitAsset.url,
  },
  {
    codigo: "day_cab_6x4",
    nome: "Cavalo 6x4 Day Cab (Tração Dupla)",
    descricao: "Cabine curta vermelha com 2 eixos de tração e 5ª roda (GLB)",
    glbUrl: dayCabTractorAsset.url,
  },
];

export const BIBLIOTECA_VEICULOS_3D: ModeloVeiculoBiblioteca3D[] = [
  {
    codigo: "van_furgao",
    nome: "Van Furgão",
    categoria: "Van",
    descricao: "Furgão fechado compacto com portas traseiras articuladas e raio-X.",
    tipoCarroceria: "bau",
    tipoPisoPadrao: "madeira",
    eixosTotais: 2,
    eixosTraseiros: 1,
    ehCarreta: false,
    cabinePadraoId: "van_panel",
    glbReferenciaUrl: panelVanAsset.url,
    statusImportacao: "glb_importado",
    notaAdaptacao: "Modelo GLB importado (Panel Van) com baú interno paramétrico para raio-X e cubagem exata.",
    dimensoesInternasPadraoCm: { comprimento: 330, largura: 175, altura: 185, pesoUtilKg: 1500 },
    credito: '"Panel Van" by vinish.dev',
    licenca: "CC BY 4.0",
    fonteUrl: "https://vinish.dev/free-3d-models/vans",
  },
  {
    codigo: "van_aberta",
    nome: "Van Carroceria Aberta",
    categoria: "Van",
    descricao: "Chassi-cabine de van com carroceria aberta, grades laterais e proteção frontal.",
    tipoCarroceria: "aberta",
    tipoPisoPadrao: "madeira",
    eixosTotais: 2,
    eixosTraseiros: 1,
    ehCarreta: false,
    cabinePadraoId: "van_panel",
    glbReferenciaUrl: panelVanAsset.url,
    statusImportacao: "adaptado_modular",
    notaAdaptacao: "Adaptado ao padrão brasileiro: cabine GLB da van combinada com carroceria aberta modular (grades + proteção frontal).",
    dimensoesInternasPadraoCm: { comprimento: 320, largura: 195, altura: 150, pesoUtilKg: 1600 },
    credito: '"Panel Van" by vinish.dev (adaptado modularmente)',
    licenca: "CC BY 4.0",
    fonteUrl: "https://vinish.dev/free-3d-models/vans",
  },
  {
    codigo: "toco_bau_4x2",
    nome: "Toco Baú 4x2",
    categoria: "Toco 4x2",
    descricao: "Caminhão semipesado de 2 eixos com baú fechado, paredes e teto independentes.",
    tipoCarroceria: "bau",
    tipoPisoPadrao: "madeira",
    eixosTotais: 2,
    eixosTraseiros: 1,
    ehCarreta: false,
    cabinePadraoId: "caminhao_urbano",
    glbReferenciaUrl: boxTruckAsset.url,
    statusImportacao: "glb_importado",
    notaAdaptacao: "Modelo GLB importado (Box Truck 2 eixos) com baú paramétrico sem deformar cabine ou rodas.",
    dimensoesInternasPadraoCm: { comprimento: 600, largura: 225, altura: 235, pesoUtilKg: 6000 },
    credito: '"Box Truck" by vinish.dev',
    licenca: "CC BY 4.0",
    fonteUrl: "https://vinish.dev/free-3d-models/trucks",
  },
  {
    codigo: "toco_aberta_4x2",
    nome: "Toco Carroceria Aberta 4x2",
    categoria: "Toco 4x2",
    descricao: "Caminhão de 2 eixos com piso de madeira/metal, grades laterais e guarda-corpo frontal.",
    tipoCarroceria: "aberta",
    tipoPisoPadrao: "madeira",
    eixosTotais: 2,
    eixosTraseiros: 1,
    ehCarreta: false,
    cabinePadraoId: "caminhao_urbano",
    glbReferenciaUrl: flatbedTruckAsset.url,
    statusImportacao: "adaptado_modular",
    notaAdaptacao: "Adaptado modularmente para 2 eixos (4x2): cabine GLB + carroceria aberta brasileira com grades e proteção frontal.",
    dimensoesInternasPadraoCm: { comprimento: 620, largura: 230, altura: 220, pesoUtilKg: 6500 },
    credito: '"Box Truck" / "Flatbed Truck" by vinish.dev (adaptado para 4x2)',
    licenca: "CC BY 4.0",
    fonteUrl: "https://vinish.dev/free-3d-models/trucks",
  },
  {
    codigo: "truck_bau_6x2",
    nome: "Truck Baú 6x2",
    categoria: "Truck 6x2",
    descricao: "Caminhão pesado de 3 eixos com baú longo e paredes/teto independentes para raio-X.",
    tipoCarroceria: "bau",
    tipoPisoPadrao: "madeira",
    eixosTotais: 3,
    eixosTraseiros: 2,
    ehCarreta: false,
    cabinePadraoId: "caminhao_pesado",
    glbReferenciaUrl: refrigeratedTruckAsset.url,
    statusImportacao: "glb_importado",
    notaAdaptacao: "Modelo GLB importado (3 eixos) com baú paramétrico que respeita exatamente a cubagem cadastrada.",
    dimensoesInternasPadraoCm: { comprimento: 820, largura: 245, altura: 260, pesoUtilKg: 14000 },
    credito: '"Refrigerated Truck" / "Flatbed Truck" by vinish.dev',
    licenca: "CC BY 4.0",
    fonteUrl: "https://vinish.dev/free-3d-models/trucks",
  },
  {
    codigo: "truck_aberta_6x2",
    nome: "Truck Carroceria Aberta 6x2",
    categoria: "Truck 6x2",
    descricao: "Caminhão de 3 eixos com carroceria aberta, grades laterais e proteção frontal da carga.",
    tipoCarroceria: "aberta",
    tipoPisoPadrao: "madeira",
    eixosTotais: 3,
    eixosTraseiros: 2,
    ehCarreta: false,
    cabinePadraoId: "caminhao_pesado",
    glbReferenciaUrl: flatbedTruckAsset.url,
    statusImportacao: "glb_importado",
    notaAdaptacao: "Modelo GLB importado (Flatbed Truck 3 eixos) com grades e piso paramétricos nas dimensões reais.",
    dimensoesInternasPadraoCm: { comprimento: 840, largura: 245, altura: 250, pesoUtilKg: 14500 },
    credito: '"Flatbed Truck" by vinish.dev',
    licenca: "CC BY 4.0",
    fonteUrl: "https://vinish.dev/free-3d-models/trucks",
  },
  {
    codigo: "carreta_bau",
    nome: "Carreta Baú",
    categoria: "Carreta",
    descricao: "Cavalo mecânico GLB configurável + semirreboque baú de 3 eixos com modo raio-X.",
    tipoCarroceria: "bau",
    tipoPisoPadrao: "madeira",
    eixosTotais: 5,
    eixosTraseiros: 3,
    ehCarreta: true,
    cabinePadraoId: "sleeper_4x2",
    glbReferenciaUrl: dryVanTrailerAsset.url,
    statusImportacao: "glb_importado",
    notaAdaptacao: "Cavalo mecânico GLB (4x2 ou 6x4) acoplado ao semirreboque baú modular com 3 eixos.",
    dimensoesInternasPadraoCm: { comprimento: 1460, largura: 248, altura: 270, pesoUtilKg: 28000 },
    credito: '"Tractor Unit" + "Dry Van Trailer" by vinish.dev',
    licenca: "CC BY 4.0",
    fonteUrl: "https://vinish.dev/free-3d-models/truck-trailers",
  },
  {
    codigo: "carreta_aberta",
    nome: "Carreta Carroceria Aberta",
    categoria: "Carreta",
    descricao: "Cavalo mecânico GLB configurável + semirreboque grade baixa/aberta de 3 eixos.",
    tipoCarroceria: "aberta",
    tipoPisoPadrao: "metal",
    eixosTotais: 5,
    eixosTraseiros: 3,
    ehCarreta: true,
    cabinePadraoId: "sleeper_4x2",
    glbReferenciaUrl: flatbedTruckAsset.url,
    statusImportacao: "adaptado_modular",
    notaAdaptacao: "Adaptado modularmente: cavalo mecânico GLB + semirreboque aberto brasileiro com grades, piso metálico/madeira e proteção frontal.",
    dimensoesInternasPadraoCm: { comprimento: 1360, largura: 248, altura: 260, pesoUtilKg: 29000 },
    credito: '"Tractor Unit" by vinish.dev (semirreboque aberto adaptado modularmente)',
    licenca: "CC BY 4.0",
    fonteUrl: "https://vinish.dev/free-3d-models/semi-trucks",
  },
  {
    codigo: "carreta_sider",
    nome: "Carreta Sider",
    categoria: "Carreta",
    descricao: "Cavalo mecânico GLB configurável + semirreboque sider com lonas laterais independentes.",
    tipoCarroceria: "sider",
    tipoPisoPadrao: "madeira",
    eixosTotais: 5,
    eixosTraseiros: 3,
    ehCarreta: true,
    cabinePadraoId: "sleeper_4x2",
    glbReferenciaUrl: curtainsideTrailerAsset.url,
    statusImportacao: "glb_importado",
    notaAdaptacao: "Cavalo mecânico GLB + semirreboque sider (Curtainside) com lonas translúcidas/ocultáveis para raio-X.",
    dimensoesInternasPadraoCm: { comprimento: 1460, largura: 248, altura: 280, pesoUtilKg: 28000 },
    credito: '"Tractor Unit" + "Curtainside Trailer" by vinish.dev',
    licenca: "CC BY 4.0",
    fonteUrl: "https://vinish.dev/free-3d-models/truck-trailers",
  },
];

export function obterModeloBiblioteca(codigo?: string | null): ModeloVeiculoBiblioteca3D {
  const encontrado = BIBLIOTECA_VEICULOS_3D.find((m) => m.codigo === codigo);
  return encontrado ?? BIBLIOTECA_VEICULOS_3D[2]!; // Toco Baú 4x2 como padrão
}

export function inferirConfigVeiculo3D(params: {
  comprimentoCm?: number | null;
  nome?: string | null;
  tipoVeiculo?: string | null;
  numeroEixos?: number | null;
  tipoCarroceria?: string | null;
  configSalva?: Partial<ConfigVeiculo3D> | null;
}): ConfigVeiculo3D {
  const texto = `${params.nome ?? ""} ${params.tipoVeiculo ?? ""}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const tipoVeiculoNorm = (params.tipoVeiculo ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
  const c = Number(params.comprimentoCm ?? 600);
  const eixosCadastro =
    params.numeroEixos !== null && params.numeroEixos !== undefined && Number.isFinite(Number(params.numeroEixos))
      ? Math.max(2, Math.min(9, Math.round(Number(params.numeroEixos))))
      : null;
  const tipoCadastro = mapearTipoCarroceriaCadastro(params.tipoCarroceria);

  let codigo: CodigoModeloVeiculo3D = "toco_bau_4x2";
  const ehAberta = tipoCadastro === "aberta" || tipoCadastro === "graneleiro" || /abert|grade|prancha|carroceria|flatbed|graneleir/.test(texto);
  const ehSider = /sider|lonad|curtain/.test(texto);
  const ehBitrem = tipoCadastro === "bitrem" || /bitrem|rodotrem/.test(texto);
  const nomeEhVan = /van|furgao|sprinter|ducato|master|\bhr\b|bongo|iveco daily/.test(texto);
  const tipoEhCarreta = tipoVeiculoNorm === "carreta" || /carreta|semirreboque|cavalo/.test(texto);
  const tipoEhTruck = tipoVeiculoNorm === "truck";
  const tipoEhVuc = tipoVeiculoNorm === "vuc";
  const tipoExplicitoNaoCarreta = tipoEhTruck || tipoEhVuc || tipoVeiculoNorm === "carro";

  if (params.configSalva?.modeloCodigo && BIBLIOTECA_VEICULOS_3D.some((m) => m.codigo === params.configSalva?.modeloCodigo)) {
    codigo = params.configSalva.modeloCodigo;
  } else if (
    ehBitrem ||
    tipoEhCarreta ||
    (eixosCadastro !== null && eixosCadastro >= 5) ||
    (!tipoExplicitoNaoCarreta && c >= 1000)
  ) {
    codigo = ehSider ? "carreta_sider" : ehAberta ? "carreta_aberta" : "carreta_bau";
  } else if (tipoEhTruck) {
    if (eixosCadastro !== null && eixosCadastro <= 2) {
      codigo = ehAberta ? "toco_aberta_4x2" : "toco_bau_4x2";
    } else if (eixosCadastro === null && nomeEhVan) {
      codigo = ehAberta ? "van_aberta" : "van_furgao";
    } else {
      codigo = ehAberta ? "truck_aberta_6x2" : "truck_bau_6x2";
    }
  } else if (
    tipoEhVuc ||
    ((eixosCadastro === null || eixosCadastro <= 2) && (nomeEhVan || c <= 420))
  ) {
    codigo = ehAberta ? "van_aberta" : "van_furgao";
  } else if ((eixosCadastro !== null && eixosCadastro >= 3) || /truck|6x2|3 eixos|bitruck/.test(texto) || c >= 720) {
    codigo = ehAberta ? "truck_aberta_6x2" : "truck_bau_6x2";
  } else {
    codigo = ehAberta ? "toco_aberta_4x2" : "toco_bau_4x2";
  }

  const modelo = obterModeloBiblioteca(codigo);
  const ehCarreta = ehBitrem || (eixosCadastro !== null && eixosCadastro >= 5) ? true : (params.configSalva?.ehCarreta ?? modelo.ehCarreta);
  const cavaloCodigo: CodigoCavalo3D =
    params.configSalva?.cavaloCodigo ?? (ehBitrem || (eixosCadastro !== null && eixosCadastro >= 6) ? "day_cab_6x4" : "sleeper_4x2");
  const eixosCavalo = cavaloCodigo === "day_cab_6x4" ? 3 : 2;
  const eixosTraseiros =
    eixosCadastro !== null
      ? ehCarreta
        ? Math.max(2, Math.min(6, eixosCadastro - eixosCavalo))
        : Math.max(1, Math.min(4, eixosCadastro - 1))
      : ehBitrem
        ? 4
        : (params.configSalva?.eixosTraseiros ?? modelo.eixosTraseiros);

  return {
    modeloCodigo: modelo.codigo,
    tipoCarroceria: tipoCadastro ?? params.configSalva?.tipoCarroceria ?? modelo.tipoCarroceria,
    eixosTraseiros,
    ehCarreta,
    cavaloCodigo,
    tipoPiso: params.configSalva?.tipoPiso ?? (tipoCadastro === "conteiner" || tipoCadastro === "tanque" ? "metal" : modelo.tipoPisoPadrao),
    modeloCustomId: params.configSalva?.modeloCustomId ?? null,
    modeloCustomGlbUrl: params.configSalva?.modeloCustomGlbUrl ?? null,
    modeloCustomNome: params.configSalva?.modeloCustomNome ?? null,
  };
}