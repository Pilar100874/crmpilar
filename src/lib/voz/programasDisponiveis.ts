// Lista curada dos principais programas do sistema que podem ser abertos
// via comando de voz. Usado na tela de configuração do Assistente de Voz.

export interface ProgramaDisponivel {
  path: string;
  label: string;
  categoria: string;
}

export const PROGRAMAS_DISPONIVEIS: ProgramaDisponivel[] = [
  // Dashboards
  { path: "/dashboard", label: "Painel Principal", categoria: "Dashboards" },
  { path: "/dashboard-atendente", label: "Dashboard Atendente", categoria: "Dashboards" },
  { path: "/dashboard-supervisor", label: "Dashboard Supervisor", categoria: "Dashboards" },
  { path: "/sla-dashboard", label: "Dashboard SLA", categoria: "Dashboards" },
  { path: "/advanced-analytics", label: "Análises Avançadas", categoria: "Dashboards" },
  { path: "/dashboard-pesquisas-satisfacao", label: "Pesquisas de Satisfação", categoria: "Dashboards" },

  // Chats / Atendimento
  { path: "/atendimento", label: "Painel de Chats", categoria: "Chats" },
  { path: "/monitor-filas", label: "Monitor de Filas", categoria: "Chats" },
  { path: "/monitor-funcionarios", label: "Monitor de Funcionários", categoria: "Chats" },
  { path: "/chat-interno", label: "Chat Interno", categoria: "Chats" },
  { path: "/agentes-chat", label: "Agentes de Chat", categoria: "Chats" },

  // Vendas
  { path: "/vendas-config", label: "Configuração de Vendas", categoria: "Vendas" },
  { path: "/roteirizador-visitas", label: "Roteirizador de Visitas", categoria: "Vendas" },
  { path: "/vendas/programacao-visitas", label: "Programação de Visitas", categoria: "Vendas" },
  { path: "/vendas/acompanhamento-visitas", label: "Acompanhamento de Visitas", categoria: "Vendas" },
  { path: "/automacoes-vendas", label: "Automações de Vendas", categoria: "Vendas" },

  // Cadastros / Listas
  { path: "/listas", label: "Listas (Hub)", categoria: "Cadastros" },
  { path: "/empresas", label: "Empresas", categoria: "Cadastros" },
  { path: "/notas", label: "Notas", categoria: "Cadastros" },
  { path: "/base-conhecimento", label: "Base de Conhecimento", categoria: "Cadastros" },
  { path: "/contatos", label: "Contatos", categoria: "Cadastros" },
  { path: "/importacao-produtos", label: "Importação de Produtos", categoria: "Cadastros" },

  // Funil / CRM
  { path: "/funil", label: "Funil de Leads", categoria: "CRM" },
  { path: "/calendario", label: "Calendário", categoria: "CRM" },
  { path: "/campanhas", label: "Campanhas", categoria: "CRM" },
  { path: "/todos", label: "Tarefas", categoria: "CRM" },

  // Marketing
  { path: "/marketing", label: "Marketing (Hub)", categoria: "Marketing" },
  { path: "/marketing/canvas", label: "Canvas de Marketing", categoria: "Marketing" },
  { path: "/marketing/automacoes", label: "Automações de Marketing", categoria: "Marketing" },
  { path: "/marketing/campanhas", label: "Campanhas de Marketing", categoria: "Marketing" },
  { path: "/marketing/monitor-respostas", label: "Monitor de Respostas do Bot", categoria: "Marketing" },
  { path: "/desenho", label: "Desenho", categoria: "Marketing" },

  // Bots
  { path: "/bot-builder", label: "Bot Builder", categoria: "Bots" },
  { path: "/bot-create", label: "Criar Bot", categoria: "Bots" },
  { path: "/bot-test", label: "Testar Bot", categoria: "Bots" },

  // E-mail
  { path: "/email", label: "E-mail", categoria: "E-mail" },
  { path: "/email-config", label: "Configuração de E-mail", categoria: "E-mail" },

  // Relatórios
  { path: "/relatorios", label: "Relatórios", categoria: "Relatórios" },

  // Logística
  { path: "/logistica-monitoramento", label: "Logística - Monitoramento", categoria: "Logística" },
  { path: "/logistica-dashboard", label: "Logística - Dashboard", categoria: "Logística" },
  { path: "/controle-veiculos", label: "Controle de Veículos", categoria: "Logística" },
  { path: "/manutencao", label: "Manutenção", categoria: "Logística" },
  { path: "/logistica/cargas", label: "Planejamento de Cargas 3D", categoria: "Logística" },

  // Ponto
  { path: "/ponto/dashboard", label: "Ponto - Dashboard RH", categoria: "Ponto" },
  { path: "/ponto/funcionarios", label: "Ponto - Funcionários", categoria: "Ponto" },
  { path: "/controle-epi", label: "DP - Controle de EPI", categoria: "Ponto" },
  { path: "/compras/necessidade", label: "Compras - Necessidade de Compra", categoria: "Compras" },
  { path: "/compras/cotacoes", label: "Compras - Cotações", categoria: "Compras" },
  { path: "/compras/pedidos", label: "Compras - Pedidos de Compra", categoria: "Compras" },
  { path: "/monitor-pedidos", label: "Monitor de Pedidos", categoria: "Vendas" },
  // PCP
  { path: "/producao/ordens", label: "Ordens de Produção", categoria: "PCP" },
  { path: "/producao/encarregado", label: "Mesa do Encarregado", categoria: "PCP" },
  { path: "/producao/agenda", label: "Agenda de Produção", categoria: "PCP" },
  { path: "/producao/apontamento", label: "Apontamento da Produção", categoria: "PCP" },
  { path: "/producao/metas", label: "Metas de Produção", categoria: "PCP" },
  { path: "/producao/analise", label: "Análise da Produção", categoria: "PCP" },
  { path: "/producao/tv", label: "Produção — Modo TV", categoria: "PCP" },
  { path: "/producao/setor", label: "Produção — Rotina do Setor", categoria: "PCP" },
  { path: "/estoque/saldos", label: "Estoque - Saldos", categoria: "Estoque" },
  { path: "/estoque/localizacoes", label: "Estoque - Localizações 3D", categoria: "Estoque" },
  { path: "/estoque/separacao", label: "Estoque - Separação de Pedidos", categoria: "Estoque" },
  { path: "/estoque/movimentacoes", label: "Estoque - Movimentações", categoria: "Estoque" },
  { path: "/estoque/importar-saldos", label: "Estoque - Importar Saldos Iniciais", categoria: "Estoque" },
  { path: "/estoque/entrada", label: "Estoque - Entrada de NF-e", categoria: "Estoque" },
  { path: "/faturamento", label: "Fiscal - Faturamento", categoria: "Fiscal" },
  { path: "/fiscal/tipos-operacao", label: "Fiscal - Tipos de operação", categoria: "Fiscal" },
  { path: "/faturamento/nova", label: "Faturamento - Nova NF-e", categoria: "Fiscal" },
  { path: "/entradas/documentos", label: "Entradas - Documentos e Manifestação", categoria: "Fiscal" },
  { path: "/fiscal/simulador", label: "Fiscal - Simulador Tributário", categoria: "Fiscal" },
  { path: "/fiscal/relatorios", label: "Fiscal - Relatórios", categoria: "Fiscal" },
  { path: "/fiscal/monitor", label: "Fiscal - Monitor e Certificados", categoria: "Fiscal" },
  { path: "/fiscal/motor-proprio", label: "Fiscal - Motor próprio NF-e", categoria: "Fiscal" },
  { path: "/faturamento/painel", label: "Fiscal - Painel de Faturamento", categoria: "Fiscal" },
  { path: "/faturamento/notas/emitidas", label: "Fiscal - NF-e Emitidas", categoria: "Fiscal" },
  { path: "/faturamento/series", label: "Fiscal - Séries e Numeração", categoria: "Fiscal" },
  { path: "/faturamento/eventos", label: "Fiscal - Eventos Fiscais", categoria: "Fiscal" },
  { path: "/entradas/painel", label: "Fiscal - Painel de Entradas", categoria: "Fiscal" },
  { path: "/fiscal/auditoria", label: "Fiscal - Auditoria Fiscal", categoria: "Fiscal" },
  { path: "/fiscal/configuracao-systax", label: "Fiscal - Configuração Systax", categoria: "Fiscal" },
  { path: "/ponto/tratamento", label: "Ponto - Tratamento", categoria: "Ponto" },
  { path: "/ponto/alertas", label: "Ponto - Antifraude", categoria: "Ponto" },
  { path: "/ponto/auditoria", label: "Ponto - Auditoria", categoria: "Ponto" },

  // TV
  { path: "/tv-vendas", label: "TV Vendas", categoria: "TV" },
  { path: "/tv-veiculos", label: "TV Veículos", categoria: "TV" },
  { path: "/tv-cameras", label: "TV Câmeras", categoria: "TV" },
  { path: "/tv-signage", label: "Gerenciador de Telas Remotas", categoria: "TV" },

  // Prospecção
  { path: "/prospeccao-empresas", label: "Prospecção de Empresas", categoria: "Prospecção" },
  { path: "/prospeccao-claude-code", label: "Prospecção Cloud Code", categoria: "Prospecção" },

  // Configurações
  { path: "/config", label: "Configurações", categoria: "Sistema" },
  { path: "/admin/assistente-voz", label: "Assistente de Voz", categoria: "Sistema" },
  { path: "/admin/menu-customizacao", label: "Personalizar Menu", categoria: "Sistema" },
];

export const EXEMPLOS_COMANDOS_VOZ: Array<{ categoria: string; frases: string[] }> = [
  {
    categoria: "Vendas & Faturamento",
    frases: [
      "Quanto faturei hoje?",
      "Quanto faturei este mês?",
      "Qual vendedor vendeu mais hoje?",
      "Qual gerente vendeu mais no mês?",
      "Mostre um gráfico de vendas dos últimos 30 dias.",
      "Qual empresa comprou mais este mês?",
      "Mostre o ranking de vendedores da semana.",
    ],
  },
  {
    categoria: "Empresas & Contatos",
    frases: [
      "Quantas empresas estão vinculadas ao gerente João?",
      "Quantas empresas cadastramos este mês?",
      "Quais empresas não responderam nenhum bot?",
      "Quais contatos estão sem WhatsApp?",
      "Abra a empresa Silva Ltda.",
    ],
  },
  {
    categoria: "Atendimento & Bots",
    frases: [
      "Quantos atendimentos estão abertos?",
      "Quantos chats em fila agora?",
      "Dispare o bot de boas vindas para o segmento premium.",
      "Quantas respostas o bot recebeu hoje?",
    ],
  },
  {
    categoria: "Logística & Veículos",
    frases: [
      "Quantos veículos estão online?",
      "Onde está o veículo ABC-1234?",
      "Quem está dirigindo o caminhão placa XYZ-9876?",
      "Abra o monitoramento logístico.",
    ],
  },
  {
    categoria: "Ponto & RH",
    frases: [
      "Quantas horas extras este mês?",
      "Quais funcionários têm mais alertas?",
      "Rode a auditoria antifraude do ponto.",
      "Quantos funcionários bateram ponto hoje?",
    ],
  },
  {
    categoria: "Ações rápidas (Abrir Programa)",
    frases: [
      "Abra o cadastro de empresas e cadastre o CNPJ 12.345.678/0001-90.",
      "Abra o roteirizador de visitas para amanhã.",
      "Abra o dashboard de vendas.",
      "Abra as automações de marketing.",
    ],
  },
];
