// Módulos internos declarados manualmente (complementam os gerados automaticamente).
// Use quando a tela não expõe as abas em um formato reconhecido pelo gerador.

import type { ModuloInternoGerado } from "./modulosInternos.gerado";

export const MODULOS_INTERNOS_EXTRAS: Record<string, ModuloInternoGerado[]> = {
  "Painel Chats": [{ id: "minha-jornada", label: "Minha jornada" }],
  "Config Atendimento": [
    { id: "agentes-voz", label: "Agentes de Voz" },
  ],
  "Compras": [
    { id: "necessidade", label: "Necessidade de Compra" },
    { id: "cotacoes", label: "Cotações" },
    { id: "pedidos", label: "Pedidos de Compra" },
    { id: "condicoes", label: "Condições de Pagamento" },
  ],
  "Estoque": [
    { id: "saldos", label: "Saldos" },
    { id: "localizacoes", label: "Localizações · 3D" },
    { id: "separacao", label: "Separação de pedidos" },
    { id: "movimentacoes", label: "Movimentações" },
    { id: "importar-saldos", label: "Importar Saldos Iniciais" },
    { id: "entrada", label: "Importar NF-e / XML" },
    { id: "painel", label: "Painel e Conferência de Entradas" },
    { id: "documentos", label: "Documentos e Manifestação" },
  ],
  "Faturamento": [
    { id: "painel", label: "Painel" },
    { id: "faturar", label: "Faturar Pedidos" },
    { id: "nova", label: "Nova NF-e" },
    { id: "emitidas", label: "NF-e Emitidas" },
    { id: "rascunhos", label: "Rascunhos" },
    { id: "rejeitadas", label: "Rejeitadas" },
    { id: "canceladas", label: "Canceladas" },
    { id: "devolucoes", label: "Devoluções" },
    { id: "eventos", label: "Eventos e Inutilização" },
    { id: "auditoria", label: "Auditoria Systax" },
    { id: "simulador", label: "Simulador Tributário" },
    { id: "relatorios", label: "Relatórios" },
    { id: "monitor", label: "Monitor e Certificados" },
    { id: "series", label: "Séries e Numeração" },
    { id: "tipos-operacao", label: "Tipos de operação" },
    { id: "systax", label: "Configuração Systax" },
    { id: "motor-proprio", label: "Emissor NF-e próprio" },
  ],
};
