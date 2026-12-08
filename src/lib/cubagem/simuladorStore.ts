import { create } from "zustand";
import type { ConfigVeiculo3D } from "./bibliotecaVeiculos3D";

export type TipoMercadoria3D =
  | "caixa_papelao"
  | "caixa_madeira"
  | "palete"
  | "palete_stretch"
  | "engradado"
  | "tambor"
  | "bobina"
  | "fardo"
  | "sacaria"
  | "embalagem_industrial";

export type ModoVisualizacao3D =
  | "realista"
  | "tecnico"
  | "raiox"
  | "destino"
  | "cliente"
  | "produto"
  | "peso"
  | "fragilidade"
  | "sequencia"
  | "comparacao";

export type ModoRaioX3D =
  | "fechado"
  | "semitransparente"
  | "transparente"
  | "estrutura"
  | "sem_teto"
  | "sem_laterais"
  | "somente_piso";

export type VistaCamera3D = "isometrica" | "frontal" | "traseira" | "lateral" | "superior";
export type TipoProjecao3D = "perspectiva" | "ortografica";
export type QualidadeGrafica3D = "baixo" | "medio" | "alto" | "ultra";
export type VelocidadeAnimacao = 0.5 | 1 | 2 | 4;

export const TIPOS_MERCADORIA_3D: { valor: TipoMercadoria3D; rotulo: string }[] = [
  { valor: "caixa_papelao", rotulo: "Caixa de papelão" },
  { valor: "caixa_madeira", rotulo: "Caixa de madeira" },
  { valor: "palete", rotulo: "Palete" },
  { valor: "palete_stretch", rotulo: "Palete com filme stretch" },
  { valor: "engradado", rotulo: "Engradado" },
  { valor: "tambor", rotulo: "Tambor" },
  { valor: "bobina", rotulo: "Bobina" },
  { valor: "fardo", rotulo: "Fardo" },
  { valor: "sacaria", rotulo: "Sacaria" },
  { valor: "embalagem_industrial", rotulo: "Embalagem industrial" },
];

export const MODOS_VISUALIZACAO_3D: { valor: ModoVisualizacao3D; rotulo: string; descricao: string }[] = [
  { valor: "realista", rotulo: "Realista", descricao: "Mostra o veículo e as embalagens com texturas e cores reais" },
  { valor: "tecnico", rotulo: "Técnico", descricao: "Exibe os volumes em tom neutro com contorno para leitura técnica" },
  { valor: "raiox", rotulo: "Raio-X", descricao: "Deixa a carroceria semitransparente para enxergar o interior" },
  { valor: "destino", rotulo: "Destino", descricao: "Colore a carga conforme o destino ou rota de entrega" },
  { valor: "cliente", rotulo: "Cliente", descricao: "Colore os volumes separando visualmente por cliente" },
  { valor: "peso", rotulo: "Peso", descricao: "Colore a carga por faixa de peso e aponta o peso a cada 1 metro" },
  { valor: "fragilidade", rotulo: "Fragilidade", descricao: "Destaca em vermelho os itens marcados como frágeis" },
  { valor: "sequencia", rotulo: "Por pedido", descricao: "Colore cada pedido de uma cor, na ordem de entrega, e numera os volumes (#1, #2...) na ordem de carregamento" },
  { valor: "produto", rotulo: "Por produto", descricao: "Colore os volumes separando visualmente por produto" },
  { valor: "comparacao", rotulo: "Comparação", descricao: "Coloca um segundo veículo lado a lado para comparar a carga" },
];

export const MODOS_RAIOX_3D: { valor: ModoRaioX3D; rotulo: string }[] = [
  { valor: "fechado", rotulo: "1. Carroceria fechada" },
  { valor: "semitransparente", rotulo: "2. Semitransparente" },
  { valor: "transparente", rotulo: "3. Totalmente transparente" },
  { valor: "estrutura", rotulo: "4. Estrutura metálica" },
  { valor: "sem_teto", rotulo: "5. Sem teto" },
  { valor: "sem_laterais", rotulo: "6. Sem paredes laterais" },
  { valor: "somente_piso", rotulo: "7. Somente piso e carga" },
];

export interface EstadoSimulador3D {
  modoVisualizacao: ModoVisualizacao3D;
  modoRaioX: ModoRaioX3D;
  transparencia: number;
  planoCorteAtivo: boolean;
  planoCorte: number;
  portasAbertas: boolean;
  entregaDestacada: number | null;
  idsDescarregados: string[];
  vista: VistaCamera3D;
  projecao: TipoProjecao3D;
  qualidade: QualidadeGrafica3D;
  reinicioCamera: number;
  reproduzindo: boolean;
  velocidade: VelocidadeAnimacao;
  progressoAnimacao: number;
  etapaAtual: number;
  totalEtapas: number;
  modeloGlbUrl: string | null;
  modeloGlbNome: string | null;
  configVeiculo: ConfigVeiculo3D | null;
  setModoVisualizacao: (modo: ModoVisualizacao3D) => void;
  setModoRaioX: (modo: ModoRaioX3D) => void;
  setTransparencia: (valor: number) => void;
  setPlanoCorteAtivo: (ativo: boolean) => void;
  setPlanoCorte: (valor: number) => void;
  setPortasAbertas: (abertas: boolean) => void;
  setEntregaDestacada: (ordem: number | null) => void;
  descarregarVolumes: (ids: string[]) => void;
  restaurarDescargaVirtual: () => void;
  setVista: (vista: VistaCamera3D) => void;
  setProjecao: (projecao: TipoProjecao3D) => void;
  setQualidade: (qualidade: QualidadeGrafica3D) => void;
  resetarCamera: () => void;
  setReproduzindo: (reproduzindo: boolean) => void;
  setVelocidade: (velocidade: VelocidadeAnimacao) => void;
  setProgressoAnimacao: (progresso: number) => void;
  configurarAnimacao: (totalEtapas: number, iniciarReproducao?: boolean) => void;
  avancarEtapa: (delta: number) => void;
  reiniciarAnimacao: () => void;
  setModeloGlb: (url: string | null, nome?: string | null) => void;
  setConfigVeiculo: (config: ConfigVeiculo3D | null) => void;
  atualizarConfigVeiculo: (patch: Partial<ConfigVeiculo3D>) => void;
}

export function opacidadePadraoRaioX(modo: ModoRaioX3D): number {
  switch (modo) {
    case "fechado":
      return 0;
    case "semitransparente":
      return 62;
    case "transparente":
      return 92;
    case "estrutura":
      return 86;
    case "sem_teto":
      return 20;
    case "sem_laterais":
      return 25;
    case "somente_piso":
      return 100;
  }
}

export const useSimulador3DStore = create<EstadoSimulador3D>((set) => ({
  modoVisualizacao: "realista",
  modoRaioX: "semitransparente",
  transparencia: 58,
  planoCorteAtivo: false,
  planoCorte: 100,
  portasAbertas: true,
  entregaDestacada: null,
  idsDescarregados: [],
  vista: "isometrica",
  projecao: "perspectiva",
  qualidade: "medio",
  reinicioCamera: 0,
  reproduzindo: false,
  velocidade: 1,
  progressoAnimacao: 0,
  etapaAtual: 0,
  totalEtapas: 0,
  modeloGlbUrl: null,
  modeloGlbNome: null,
  configVeiculo: null,
  setModoVisualizacao: (modoVisualizacao) =>
    set((s) => ({
      modoVisualizacao,
      entregaDestacada: modoVisualizacao === "sequencia" ? s.entregaDestacada : null,
      modoRaioX:
        (modoVisualizacao === "raiox" || modoVisualizacao === "peso") && s.modoRaioX === "fechado"
          ? "semitransparente"
          : s.modoRaioX,
      transparencia:
        (modoVisualizacao === "raiox" || modoVisualizacao === "peso") && s.transparencia < 30 ? 68 : s.transparencia,
    })),
  setModoRaioX: (modoRaioX) => set({ modoRaioX, transparencia: opacidadePadraoRaioX(modoRaioX) }),
  setTransparencia: (valor) => set({ transparencia: Math.max(0, Math.min(100, Math.round(valor))) }),
  setPlanoCorteAtivo: (planoCorteAtivo) => set({ planoCorteAtivo }),
  setPlanoCorte: (valor) => set({ planoCorte: Math.max(0, Math.min(100, Math.round(valor))) }),
  setPortasAbertas: (portasAbertas) => set({ portasAbertas }),
  setEntregaDestacada: (entregaDestacada) => set({ entregaDestacada }),
  descarregarVolumes: (ids) =>
    set((s) => ({
      idsDescarregados: [...new Set([...s.idsDescarregados, ...ids])],
    })),
  restaurarDescargaVirtual: () => set({ idsDescarregados: [] }),
  setVista: (vista) => set({ vista }),
  setProjecao: (projecao) => set({ projecao }),
  setQualidade: (qualidade) => set({ qualidade }),
  resetarCamera: () => set((s) => ({ vista: "isometrica", reinicioCamera: s.reinicioCamera + 1 })),
  setReproduzindo: (reproduzindo) => set({ reproduzindo }),
  setVelocidade: (velocidade) => set({ velocidade }),
  setProgressoAnimacao: (progresso) =>
    set((s) => {
      const clamped = Math.max(0, Math.min(1, progresso));
      return {
        progressoAnimacao: clamped,
        etapaAtual: Math.round(clamped * s.totalEtapas),
      };
    }),
  configurarAnimacao: (totalEtapas, iniciarReproducao = false) =>
    set({
      totalEtapas,
      progressoAnimacao: iniciarReproducao ? 0 : totalEtapas > 0 ? 1 : 0,
      etapaAtual: iniciarReproducao ? 0 : totalEtapas,
      reproduzindo: iniciarReproducao && totalEtapas > 0,
      idsDescarregados: [],
      entregaDestacada: null,
    }),
  avancarEtapa: (delta) =>
    set((s) => {
      if (s.totalEtapas <= 0) return s;
      const etapa = Math.max(0, Math.min(s.totalEtapas, s.etapaAtual + delta));
      return {
        reproduzindo: false,
        etapaAtual: etapa,
        progressoAnimacao: etapa / s.totalEtapas,
      };
    }),
  reiniciarAnimacao: () => set({ reproduzindo: false, progressoAnimacao: 0, etapaAtual: 0 }),
  setModeloGlb: (modeloGlbUrl, modeloGlbNome = null) => set({ modeloGlbUrl, modeloGlbNome }),
  setConfigVeiculo: (configVeiculo) => set({ configVeiculo }),
  atualizarConfigVeiculo: (patch) =>
    set((s) => ({
      configVeiculo: s.configVeiculo ? { ...s.configVeiculo, ...patch } : null,
    })),
}));