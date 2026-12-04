# Roadmap — Atendimento
## Montagem e simulação de cargas
- [x] Criar montagem com produtos e volumes consolidados e simulação 3D com limites de peso e espaço (apoio no piso, sem empilhamento automático)
- [x] Disponibilizar acesso no Controle de Veículos e atalho direto às medidas de cada veículo
- [x] Validar montagem e simulação com dados salvos em desktop e celular; dados de teste removidos e medidas originais restauradas
## Cubagem 3D de produtos e veículos
- [x] Criar cálculo compartilhado para formatos retangular/cilíndrico e separação individual/caixa/palete, com testes
- [x] Adicionar aba Cubagem 3D ao produto com medidas, peso, consolidação e visualizador interativo
- [x] Adicionar medidas internas, cubagem e capacidades de peso ao cadastro de veículos com visualizador 3D
- [x] Persistir os novos campos, validar gravação/reabertura e responsividade sem rolagem horizontal
## Precisão do estoque
- [x] Revisar consultas genéricas e catálogo de voz; validar saldo fracionado nas rotas alternativas
- [x] Saldo decimal aditivo e consumidores de produtos atualizados sem recalcular históricos
- [x] Validar entradas fracionadas, saída/devolução e leitura pela tela
## Navegação em formulários por etapas
- [x] Revisar assistentes restantes e proteger trocas internas em Marketing, Listas, Configurações e Atendimento; cancelar/descarte/reinício validado no Marketing
- [x] Avisar antes de trocar de módulo com preenchimento pendente, inclusive navegação por botões
- [x] Limpar rascunhos de entrada/saída de veículos ao sair e revisar demais assistentes
- [x] Testar permanência, descarte e reinício em celular e desktop
## Produtos e produção
- [x] Prioridade por grupo com setas e promoção direta; testes de leitura/ordem/cálculo e troca no celular em blocos/tabela
- [ ] Validar gravação/reabertura da prioridade pela tela — produto produzido disponível sem tipo fiscal obrigatório; não inventar classificação fiscal
- [x] Alinhar edição de produtos aos contatos e conferir todas as abas em celular, tablet e desktop
- [x] Revisar seleção, previsão, duplicação, colagem, importações e validações salvas das matérias-primas
- [x] Corrigir a rejeição genérica de matéria-prima na gravação e ao colar uma ficha
- [x] Impedir matérias-primas repetidas e permitir copiar/colar dados entre produtos
- [x] Adicionar funcionários extras por serviço na ficha de produção e validar gravação/reabertura no celular
- [x] Adicionar ícones às abas, metas por matéria-prima e setup de reposição por máquina; validar cálculo e gravação
- [x] Substituir regras de largura por compatibilidade e produção simultânea por matéria-prima/máquina; validar gravação e cálculo
- [x] Configurar larguras, rendimento simultâneo e restrições de matéria-prima por máquina; validar cálculo e persistência no celular
- [x] Ficha de produção com quantidade-base, materiais e substitutos com consumo próprio
- [x] Etapas sequenciais com máquinas alternativas, capacidade e cálculo de consumo/tempo
- [x] Validar gravação e reabertura da ficha de produção
- [x] Classificações de matéria-prima, produzido e comercializável e abas condicionais de produção/máquinas
- [x] Cadastros de máquinas e conhecimento dos usuários
- [x] Filtrar e bloquear produtos não comercializáveis nos orçamentos e validar o fluxo

- [x] Corrigir avanço após respostas curtas no roteiro de orçamento e limitar repetição por silêncio
- [ ] Validar captura de respostas curtas em ligação real — depende de instalar novos aparelhos compilados e atender o teste
- [x] Padronizar cabeçalhos e organização visual dos painéis do Atendimento
- [x] Painel comparativo de produtividade no menu Chats com registros reais
- [x] Minha jornada no Atendimento com evolução diária/mensal e pendências
- [x] Validar indicadores, autoria, permissões e uso em computador/celular
- [x] Aplicar prioridade e alerta de recados também aos responsáveis assumidos
- [x] Simplificar encaminhamento de recados com seleção/cadastro central e alerta urgente nos Agendados
- [x] Atualizar menu radial com atalhos úteis à fila e ao cliente ativo, sem cortes ou ações sem contexto
- [x] Corrigir busca do cabeçalho em todas as visualizações e manter a pesquisa ao abrir a agenda central
- [x] Abrir cadastros na área central com os mesmos formulários de Empresas e Contatos do Listas
- [x] Preservar regras do módulo Empresas e vincular automaticamente cadastros ao criador
- [x] Ajustar janela de puxar/criar cadastro no Atendimento
- [x] Corrigir filtro por contato/empresa em todas as abas da fila
- [x] Colocar filtro e criação ao lado do título Contatos
- [x] Ocultar menu Visita nos cartões e cabeçalho até existir endereço na empresa vinculada
- [x] Bloquear novos orçamentos sem empresa e contato completos e abrir cadastro para correção
- [x] Copiloto de respostas (3 sugestões no chat)
- [x] Próximo cliente (botão + Alt+↓)
- [x] Próximo cliente e cliente anterior no topo da fila, ao lado do tour (Alt+↓ / Alt+↑)
- [x] Repetir último pedido
- [x] Urgência dos recebidos
- [x] Régua de follow-up de orçamentos (cria tarefas D+2/D+5)
- [x] Termômetro da carteira
- [x] Reconquista de orçamento perdido (15 dias)
- [x] Resumo pós-ligação (Pilar Fone com gravação)
- [x] Atalhos (Histórico, Tarefa, Agenda, Orçamentos) só aparecem quando o contato tem registro
- [x] Selo de crédito no cartão
- [ ] Robô IA diário ligando para Potenciais — aguarda decisão de horário/quantidade
- [ ] Plantão fora do horário no WhatsApp — aguarda definir horário e texto da resposta
- [ ] Tela de Orçamentos: recurso para repetir último pedido (removido do menu do cartão)
- [x] Pedidos em aberto diários nos Agendados + motivo obrigatório na perda

## Compras, Estoque, Fiscal e Faturamento
- [x] Concluir telas de Nova NF-e, relatórios, simulação, eventos e monitoramento
- [x] Completar entrada XML, conferência, vínculos, estoque e financeiro com idempotência
- [x] Registrar consultas Systax e bloquear resultados incompletos
- [x] Integrar contrato seguro do motor próprio externo, distribuição DF-e e manifestação
- [ ] Validar emissão/DF-e reais — homologação externa depende de serviço implantado, documentação Systax e certificado de teste
- [x] Necessidade de compra (mínimo, vendas, produção, data ideal) e cotações por fornecedor
- [x] Estoque: saldos, ajustes, movimentações e entrada de NF-e por XML/manual com de-para
- [x] Tributação via motor Systax (tela de token/licença, campos fiscais nos cadastros) e faturamento de pedidos finalizados com baixa de estoque
- [x] Substituir emissão e recebimento do provedor aposentado pelo emissor/DF-e do Coletor
- [ ] Validar integração Systax — depende do endereço da API, token e licença contratados (formato do retorno a confirmar com a documentação Systax)
## Emissor NF-e próprio (Coletor)
- [x] Organizar Compras, Estoque e Faturamento no menu principal com Configurações próprias, preservando outros menus e destinos existentes
- [x] Remover integração do provedor aposentado das telas, consultas e serviços; preservar notas históricas e bloqueio de homologação
- [x] Cadastrar responsável técnico por unidade e incluí-lo no XML; gravação/reabertura verificadas com cadastro temporário removido
- [x] Mostrar saúde do Coletor e fila fiscal no Monitor, sem confundir atividade dos outros módulos
- [x] Mapear autorizadores de todas as 27 UFs nos dois ambientes e testar roteamento
- [x] Fila fiscal no CRM, ponte do Coletor, XML 4.00 assinado, SEFAZ (SP, RS, SVRS, AN), eventos, inutilização, DF-e e DANFE
- [ ] Homologar uma NF-e real por unidade — depende de gerar e instalar Coletor 2.1.14, certificado A1 e credenciais Systax; nenhuma UF foi homologada nesta alteração
- [x] Remover o provedor anterior — solicitado explicitamente antes da homologação; emissão real continua bloqueada
- [x] Limpar tela residual de recebimento e validar acesso ao DF-e do Coletor pelo Estoque; serviços antigos inexistentes e notas históricas preservadas
