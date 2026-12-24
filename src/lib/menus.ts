// Definição centralizada de todos os menus disponíveis no sistema
// Este arquivo é usado para sincronizar os menus do Layout.tsx com as permissões do GruposAcessoCRUD

export interface MenuConfigItem {
  id: string;
  label: string;
  category?: string;
}

export const MENU_CONFIG: MenuConfigItem[] = [
  // Dashboards
  { id: "Dashboards", label: "Dashboards (Categoria)", category: "Dashboards" },
  { id: "Dashboard", label: "Painel Principal", category: "Dashboards" },
  { id: "Dashboard Atendente", label: "Dashboard Atendente", category: "Dashboards" },
  { id: "Dashboard Supervisor", label: "Dashboard Supervisor", category: "Dashboards" },
  { id: "SLA Dashboard", label: "Dashboard SLA", category: "Dashboards" },
  { id: "Analytics Dashboard", label: "Analytics Avançado", category: "Dashboards" },
  { id: "Dashboard CSAT/NPS", label: "Pesquisas de Satisfação", category: "Dashboards" },
  
  
  // Chats / Atendimento
  { id: "Atendimento", label: "Chats (Categoria)", category: "Chats" },
  { id: "Painel Chats", label: "Painel de Chats", category: "Chats" },
  { id: "Jornada Equipe", label: "Jornada da equipe", category: "Chats" },
  { id: "Monitor de Filas", label: "Monitor de Filas", category: "Chats" },
  { id: "Monitor de Funcionários", label: "Monitor de Funcionários", category: "Chats" },
  { id: "Teste Roteamento", label: "Teste de Roteamento", category: "Chats" },
  { id: "Config Atendimento", label: "Configurações de Atendimento", category: "Chats" },
  
  // Vendas
  { id: "Vendas", label: "Vendas (Categoria)", category: "Vendas" },
  { id: "Monitor de Pedidos", label: "Monitor de Pedidos", category: "Vendas" },
  { id: "Pedidos Perdidos", label: "Pedidos perdidos", category: "Vendas" },
  { id: "Config Vendas", label: "Configuração de Vendas", category: "Vendas" },

  // PCP
  { id: "PCP", label: "PCP (Categoria)", category: "PCP" },
  { id: "Ordens de Produção", label: "Ordens de Produção", category: "PCP" },
  { id: "Mesa do Encarregado", label: "Mesa do Encarregado", category: "PCP" },
  { id: "Agenda de Produção", label: "Agenda de Produção", category: "PCP" },
  { id: "Apontamento da Produção", label: "Apontamento da Produção", category: "PCP" },
  { id: "Metas de Produção", label: "Metas de Produção", category: "PCP" },
  { id: "Análise da Produção", label: "Análise da Produção", category: "PCP" },
  { id: "Produção Modo TV", label: "Produção — Modo TV", category: "PCP" },
  { id: "Produção Rotina do Setor", label: "Produção — Rotina do Setor", category: "PCP" },
  
  // Assistente
  { id: "Assistente", label: "Assistente (Categoria)", category: "Assistente" },
  { id: "Contagem Inteligente", label: "Contagem Inteligente", category: "Assistente" },
  
  // Outros menus principais
  { id: "Clientes", label: "Funil de Leads", category: "Principal" },
  { id: "Campanhas", label: "Calendário", category: "Principal" },
  { id: "Conteúdos", label: "Listas", category: "Principal" },
  { id: "Email", label: "E-mail", category: "Principal" },
  { id: "Desenho", label: "Marketing", category: "Principal" },
  { id: "Relatórios", label: "Relatórios", category: "Principal" },
  { id: "Logística Grupo", label: "Logística (Categoria)", category: "Logística" },
  { id: "Logística", label: "Rastreamento (veículos, monitoramento, histórico)", category: "Logística" },
  { id: "Marketplaces", label: "Marketplaces", category: "Principal" },
  { id: "Ads", label: "Ads", category: "Principal" },
  { id: "Robô de Preços", label: "Robô de Preços", category: "Principal" },
  { id: "Integrações IA (MCP)", label: "Integrações IA (MCP)", category: "Principal" },
  { id: "Agentes IA", label: "Plataforma de Agentes IA", category: "Principal" },
  
  // TV Dashboards
  { id: "TV", label: "TV (Categoria)", category: "TV" },
  { id: "TV Vendas", label: "TV Vendas", category: "TV" },
  { id: "TV Veículos", label: "TV Veículos", category: "TV" },
  { id: "TV Portaria", label: "TV Portaria", category: "TV" },
  { id: "TV Câmeras", label: "TV Câmeras (Mosaico)", category: "TV" },
  { id: "TV Signage", label: "Gerenciador de Telas Remotas", category: "TV" },

  // DP / Controle de Ponto
  { id: "DP", label: "DP (Categoria)", category: "Ponto" },
  { id: "Controle de Ponto", label: "Controle de Ponto (Categoria)", category: "Ponto" },
  { id: "Ponto Dashboard", label: "Dashboard RH", category: "Ponto" },
  { id: "Ponto Funcionários", label: "Funcionários", category: "Ponto" },
  { id: "Ponto Registro", label: "Registro via App", category: "Ponto" },
  { id: "Ponto Tratamento", label: "Tratamento", category: "Ponto" },
  { id: "Ponto Ajustes", label: "Ajustes", category: "Ponto" },
  { id: "Ponto Espelho", label: "Espelho de Ponto", category: "Ponto" },
  { id: "Ponto Exportação", label: "Exportação Domínio", category: "Ponto" },
  { id: "Ponto Alertas", label: "Antifraude", category: "Ponto" },
  { id: "Ponto Auditoria", label: "Auditoria", category: "Ponto" },
  { id: "Ponto Config", label: "Configurações (Empresas, Equipamentos, Coletor, Exportação)", category: "Ponto" },

  
  { id: "Configurações", label: "Configurações", category: "Sistema" },
  { id: "Admin", label: "Admin (Categoria)", category: "Sistema" },
  { id: "Admin Assistente Voz", label: "Assistente de Voz", category: "Sistema" },
  
  { id: "Admin Menu Customizacao", label: "Personalizar Menu", category: "Sistema" },
  { id: "Macros", label: "Macros", category: "Sistema" },
  { id: "Avisos", label: "Avisos", category: "Sistema" },

  // Controle de Visitantes
  { id: "Controle de Visitantes", label: "Controle de Visitantes (Menu)", category: "Visitantes" },
  { id: "Operacional Hub", label: "Operacional Hub (Tarefas, Materiais, Equipes)", category: "Principal" },
  { id: "Pilar Ferramentas", label: "Pilar Ferramentas (Almoxarifado)", category: "Principal" },
  { id: "Manutenção", label: "Manutenção (Frota: manutenções, defeitos, biblioteca)", category: "Logística" },
  { id: "Planejamento de Cargas 3D", label: "Planejamento de Cargas 3D (Simulador e cubagem de cargas)", category: "Logística" },
  { id: "Transportadoras", label: "Transportadoras (entrada/saída de veículos de terceiros)", category: "Principal" },

  // Portaria
  { id: "Atendimento Portaria", label: "Portaria (Categoria)", category: "Portaria" },
  { id: "Portaria Painel", label: "Painel da Portaria", category: "Portaria" },
  { id: "Portaria Pendencias", label: "Pendências da Portaria", category: "Portaria" },
  { id: "Portaria Relatorio Unidades", label: "Relatório por Unidade", category: "Portaria" },

  // Livro de Ocorrência
  { id: "Livro de Ocorrência", label: "Livro de Ocorrência (Portaria + Encomendas)", category: "Portaria" },
  { id: "Portaria", label: "Interfone", category: "Portaria" },
  { id: "Porteiros", label: "Cadastro de Porteiros", category: "Portaria" },

  // Editores
  { id: "Editores", label: "Editores (Categoria)", category: "Editores" },
  { id: "Editores Modelos", label: "Modelos de Documento", category: "Editores" },
  { id: "Editores Gerar", label: "Gerar Documento", category: "Editores" },
  { id: "Editores Documentos", label: "Documentos Gerados", category: "Editores" },
];

// Lista apenas dos IDs dos menus (para compatibilidade com código existente)
export const MENUS_DISPONIVEIS = MENU_CONFIG.map(menu => menu.id);

// Agrupar menus por categoria para exibição organizada
export const getMenusByCategory = () => {
  const categories: Record<string, MenuConfigItem[]> = {};
  
  MENU_CONFIG.forEach(menu => {
    const category = menu.category || 'Outros';
    if (!categories[category]) {
      categories[category] = [];
    }
    categories[category].push(menu);
  });
  
  return categories;
};

// Ordem das categorias para exibição
export const CATEGORY_ORDER = ['Dashboards', 'Chats', 'Vendas', 'PCP', 'Assistente', 'Principal', 'TV', 'Ponto', 'Visitantes', 'Sistema'];
