# Roadmap — Biblioteca Modular de Veículos 3D (GLB)

## Materiais e máquinas da ficha de produção
- [x] Embalagens por material, consumo preservado e exclusão das regras/rendimentos da esteira; marcação mantida ao reler a ficha.
- [x] Bloqueio por matéria-prima e máquina explícito; 83 testes passaram, telas conferidas em computador/tablet/celular com dados simulados e piloto atualizado. Nenhum produto real salvo.

## Módulo de produção
- [x] Prioridade dos pedidos sobre reposição, entregas consideradas e prazo padrão configurável (10 dias inicialmente), com campo para dias corridos ou de trabalho. Testes e telas conferidos em computador/celular com dados e gravações simulados.
- [x] Base e motor de planejamento (13 testes): motivo em cada ordem, fila, capacidade por máquina/operador, substituição de insumo, limpeza, agrupamento e horas extras.
- [x] Mesa do Encarregado (fila com simulação de impacto, agrupamentos, faltas e máquinas paradas, previsões de quebra, horas extras, reposição, matéria-prima antecipada com conferência, configuração e piloto automático), Apontamento (dia, bobinas com conciliação, limpeza) e Metas x Produzido; conferidas em computador e celular com dados simulados e acesso de tela simulado, sem gravar nada.
- [x] Estoque na conclusão: entrada do produto acabado, baixa das matérias-primas confirmadas e baixa do consumo real da bobina na pesagem; regras do banco conferidas em operação desfeita ao final.
- [x] Telas no menu Vendas, nas permissões e na busca por voz.
- [x] Produção — Modo TV (/producao/tv): por máquina, hoje e próximos dias de trabalho, situação da matéria-prima no local, meta x produzido, paradas e faltas; conferido em TV, computador e celular com dados e acesso simulados. Tela cheia não conferida em TV real; precisa ser liberada nos grupos de acesso.
- [x] Exigências do cliente por produto (palete/caixa e empilhamento) na aba Recebimento, mostradas na fila, apontamento e modo TV; modelo da etiqueta de despacho aplicado às etiquetas de volume e palete com aviso do que falta. Conferido com gravações simuladas; impressão conferida em PDF de exemplo.
- [ ] Liberar "Mesa do Encarregado", "Apontamento da Produção" e "Metas de Produção" nos grupos de acesso que vão usá-las (depende do administrador).
- [x] Piloto automático no servidor (ao lançar algo na produção e de hora em hora), reposição descontando pedidos aprovados não faturados e custo estimado das horas extras; 9 testes novos, regra da trava conferida no banco em operação desfeita, telas conferidas em computador e celular com dados simulados e chamada real ao servidor com o piloto desligado.
- [ ] Conferir o piloto automático ligado com ordens reais: hoje não há ordens abertas nem piloto ligado em nenhuma empresa.
- [x] O que produzir: Nova Ordem, busca, Data de todos e Legenda reorganizados; ordenação por atraso, solicitação e término provável; data digitada tratada como entrega. 17 testes e tela em computador/tablet/celular conferidos, sem gravações.
- [x] Estoque mínimo só junto de pedidos sem risco de entrega; recálculo automático após apontamento, exclusão de apontamento e conclusão de produção (testes da regra e do recálculo).
- [x] OP dividida somente quando a etapa não cabe no tempo disponível do dia em uma máquina, mesmo com entrega futura, e a divisão antecipa o término; 310 testes passaram e piloto atualizado.
- [ ] Liberar o PCP para outros grupos além de Administrador: aguarda a escolha do usuário.
- OEE e rastreabilidade de lotes: fora, por decisão do usuário.

## Pedidos, alçada de desconto e monitoramento
- [x] Estágios do pedido, alçada por usuário, limite de crédito, ordem de compra e entrega pedida; regra de aprovação conferida no banco com conta real (pedido temporário removido).
- [x] Monitor de Pedidos, Pedidos de Compra e Ordens de Produção conferidos na tela em computador e celular com acesso de tela simulado (o grupo da conta disponível não libera as telas novas); dados temporários removidos.
- [ ] Conferir na tela do Atendimento o tipo Orçamento/Pedido, a ordem de compra, a entrega pedida e o preço editável: a fila da conta disponível estava vazia; testes automáticos dos campos passaram.
- [ ] Liberar "Monitor de Pedidos" e "Ordens de Produção" nos grupos de acesso que devem usá-las (depende do administrador).

## Google Routes na API de Pedágio
- [x] Adicionar opção com conexão segura e estimativas de ida/volta, sem remover TollGuru.
- [x] Quatro testes passaram; função publicada e opção/combustível/ausência de chave conferidos na tela, sem alterar configuração. Consultas reais Google não são suportadas no ambiente de teste; validar cálculo após publicar em domínio autorizado.

## Usuário e conhecimento obrigatórios na máquina
- [x] Exigir usuário e grau de conhecimento pelo menu antes de salvar, preservando pelo menos um vínculo.
- [x] Cinco testes passaram; cadastro, releitura e recusas de criação incompleta/exclusão do último vínculo conferidos com conta de teste. Dados temporários removidos.

## Correções de orçamentos e importações
- [x] Corrigir a geração automática do código de compartilhamento em todos os orçamentos sem código informado.
- [x] Carregar todo o cadastro na prévia e nas importações de produtos e saldos iniciais, sem aceitar leituras incompletas.
- [x] Testar produtos além dos primeiros 1.000 e validar a gravação real de orçamento sem código.

## Estabilidade em tablets e celulares
- [x] Corrigir reprodução, retomada e progresso da carga sob demanda nos controles desktop/mobile; testes passaram, conferência visual bloqueada pelo acesso disponível.
- [x] Reduzir consumo gráfico e adicionar recuperação do Planejamento de Carga 3D e Localizações 3D.
- [x] Validar fluxos completos e perda de contexto WebGL em viewports móveis, sem erros no console.
- [x] Melhorar hierarquia, enquadramento da câmera e controles do Planejamento e das Localizações 3D em tablets e celulares.
- [x] Reiniciar o Planejamento de Cargas na primeira etapa e sem dados ao confirmar a saída para outro módulo.

## Separação de pedidos para o operador (web e Android)
- [x] Coletas offline: preparação por conta, leituras e quantidades pendentes, confirmação idempotente e entrada local com sessão vencida; 12 testes passaram, computador/celular conferidos com dados simulados e cache gerado reabriu sem rede mantendo a coleta. Sem movimentar estoque real.
- [x] Offline: aviso fixo sem internet, confirmação dos riscos antes de guardar cada coleta, baixa obrigatória a cada pedido separado (demais pedidos bloqueados) e descarte confirmado de coleta recusada; 15 testes passaram e a tela foi conferida em computador e celular com dados simulados.
- [x] Itens em falta de produção interna mostram a data provável de término da produção (ordens abertas do pedido ou de estoque) na conferência, no fim da separação e no picking do mapa 3D; testes passaram, tela não conferida com pedido real em falta.
- [x] Lista de separação colorida por disponibilidade, produção, compra aguardando recebimento e falta de estoque, com alternância entre cartões e lista; 10 testes passaram e a conferência visual em computador, tablet e celular usou pedidos simulados, sem alterar estoque real.
- [ ] Conferir primeira abertura e reabertura sem internet no APK físico após publicação; depende de aparelho e versão publicada.
- [x] Tela por etapas (como separar, escolher pedido por cliente/data, vaga sugerida, parada a parada com mapa), vagas de separação e localizar produto, em Estoque → Separação de pedidos e em /separacao.
- [x] Trava item por item (só os itens da parada em que o operador está; decisão do usuário) e registro de quem fez cada etapa.
- [x] Projeto do aplicativo Android Pilar Separação e rotina que gera o instalador.
- [ ] Primeiro instalador do Pilar Separação: é gerado pelo GitHub depois que o código chegar ao repositório; conferir a instalação em aparelho físico.

## Localizações de estoque
- [x] Uso no celular e tablet (barras cobrindo a tela, desenho pequeno, mover com o dedo, botões pequenos): barras compactas, planta enquadrada nos objetos, botões maiores, um dedo desloca planta/mapa e dois dedos aproximam. Conferido em tela simulada de celular/tablet (planta com toque); gestos do mapa 3D em aparelho físico não verificados.
- [x] Adicionar Desfazer (botão e Ctrl+Z/⌘Z) para as alterações do editor, incluindo longarinas, objetos únicos/grupos, medidas e vagas; 94 testes passaram e compilação OK. Longarinas persistem com Salvar alterações. Conferência visual autenticada bloqueada pelo grupo de acesso; nenhum dado real alterado.
- [x] Gerar PDF de separação para pedido ou produtos pesquisados, com endereços, totais e campos de conferência; sete testes passaram e PDF conferido por texto e imagem. Conferência do botão na tela bloqueada pelo grupo de acesso da sessão disponível.
- [x] Adicionar limpeza geral das pesquisas e substituir a anterior ao usar busca de endereço, produtos/pedido, QR code ou contagem por área; 18 testes passaram e a troca dos termos/saída da contagem foi conferida na tela autenticada, sem gravações. Os termos usados não retornaram produtos nesta sessão, portanto a remoção de resultados preenchidos não foi conferida visualmente.
- [x] Ampliar área 3D, isolar/enquadrar o módulo selecionado, adicionar zoom/vista frontal e retirar a frase sobre seleção/grade; 32 testes passaram e visualização autenticada conferida em desktop/tablet/celular sem rolagem horizontal ou erros, sem salvar alterações. Desempenho e gestos em aparelhos físicos não verificados.
- [x] Aumentar a quantidade de porta-paletes de um setor já salvo: novos endereços entram ao salvar e os existentes ficam congelados no lugar; 112 testes passaram e criar/aumentar/salvar/reler foi conferido com conta de teste real (4 → 8 endereços). Setor e vínculo temporários removidos.
- [x] Numerar longarinas em sequência e proteger alterações/exclusões de elementos ocupados na tela e na gravação; 30 testes passaram, nove gravações indevidas recusadas pela sessão real, módulo vazio salvo/relido e desbloqueio após retirar produtos conferidos em desktop/tablet/celular. Dados temporários removidos. Teste transacional opcional depende de DATABASE_URL com permissão de escrita; a conexão restrita disponível foi substituída pela verificação autenticada.
- [x] Criar novas longarinas diretamente no desenho, confirmar exclusões e mover todas as travessas; 44 testes passaram e adição/arraste/exclusão/gravação/releitura conferidos com conta de teste, sem alterar endereços. Prévia validada em desktop/tablet/celular; setor de teste removido.
- [x] Planta por arraste de porta-paletes e áreas no chão, com grade de 25 cm, rotação e salvamento compartilhado com o 3D; 37 testes passaram e criação/edição/releitura real validada com conta de teste em celular/tablet (acesso de tela simulado). Setores e vínculo temporário removidos.
- [x] Corrigir o apoio do produto sobre o palete e limitar a altura ao próximo nível; níveis removidos usam o apoio inferior sem mudar vínculos. 40 testes passaram; prévia de produto real conferida em celular/tablet com acesso simulado, sem gravações.
- [x] Editor visual de criação/edição com prévia de módulo/setor, medidas, distribuição e longarinas. 39 testes passaram; prévia conferida em três tamanhos com acesso simulado, pois o grupo da sessão não liberou a tela; gravação/edição reais não verificadas nesta mudança de apresentação.
- [x] Criar setores permanentes no chão, sem porta-paletes, com medidas e endereços próprios.
- [x] Permitir ajustar largura/profundidade dos módulos e áreas de chão, preservando vínculos; validado no tablet.
- [x] Mostrar bobinas no chão conforme dimensões, empilhando quantidades em unidades (não kg); 60 testes passaram e criação/edição foi validada no celular, sem rolagem horizontal. Dados temporários removidos.
- [x] Preservar formato e medidas cadastrados até o modelo do mapa, corrigindo produtos cilíndricos exibidos como caixas; testar também embalagens agrupadas.
- [x] Permitir reposicionar ou remover longarinas por módulo e nível, com prévia e gravação preservando endereços e produtos.
- [x] Usar modelos dimensionais 3D dos produtos lado a lado em cada posição e manter as fotos somente na relação do endereço.
- [x] Inspecionar o kit GLB comprado, a licença incluída e o peso gráfico do galpão completo.
- [x] Finalizar o mapa Digital Twin com os modelos reais comprados e validar seleção, estados e navegação.
- [x] Seguir a referência de porta-paletes azuis/laranjas, sem paredes, docas nem empilhadeira.
- [x] Cadastro de setores e endereços (Rua, Módulo, Nível e Posição) com geração rápida.
- [x] Associar produtos às posições e consultar por endereço ou produto.
- [x] Visualização 3D selecionável nos layouts tradicional, escama de peixe e híbrido.
- [x] Integrar ao menu de estoque, testar persistência e conferir desktop/celular.
- [x] Criar movimentação por arraste ou digitação, com tudo ou produto/quantidade.
- [x] Criar vagas temporárias no chão e validar ida e retorno dos materiais.

## Sentido de transporte no pedido
- [x] Melhorar as ilustrações e exibi-las somente nas opções dos dropdowns do pedido e planejamento.
- [x] Exibir e conferir exemplos visuais do sentido no pedido e no planejamento de carga.
- [x] Informar e salvar o sentido por item no pedido (desktop e Atendimento/celular).
- [x] Aplicar a trava nas simulações, sugestões de veículo e ajustes de quantidade.
- [x] Validar persistência e orientações com testes e navegador.

- [x] Baixar, validar e hospedar modelos GLB gratuitos (`vinish.dev`, CC BY 4.0) via CDN de assets (`src/assets/models/*.glb.asset.json`)
- [x] Criar bucket privado `modelos-veiculos-3d`, tabela `veiculos_modelos_3d` e coluna `cv_vehicles.modelo_3d_config` com RLS
- [x] Criar `src/assets/models/CREDITS.md` e catálogo modular `src/lib/cubagem/bibliotecaVeiculos3D.ts` (+ testes)
- [x] Criar componentes modulares 3D (`CabineGlb3D`, `CarroceriaModular3D`, `ChassiEEixos3D`) e integrar em `Veiculo3D.tsx`
- [x] Criar catálogo visual com miniaturas 3D e área administrativa para importar novos arquivos GLB (`CatalogoVeiculos3D.tsx`)
- [x] Integrar biblioteca 3D, seleção de cavalo/semirreboque e catálogo no Planejamento de Cargas 3D e no Visualizador 3D
- [x] Validar build (`build OK`), testes unitários (61/61) e hospedagem dos 8 GLBs no CDN (visualização final no navegador aguardando acesso da conta ao grupo de Logística)
## Movimento de porta-paletes ocupados
- [x] Liberar movimento com material, mantendo divisórias, medidas, longarinas e exclusão bloqueadas; 51 testes passaram, arraste/digitação/salvar/reabrir conferidos com porta-paletes ocupado de teste e três alterações estruturais recusadas no banco.

## Exclusão de posições salvas vazias
- [x] Excluir vagas, áreas e porta-paletes vazios no editor com confirmação e desfazer antes de salvar.
- [x] Persistir exclusão com proteção de material; conferir salvar/reabrir, bloqueio de ocupados e expansão sem recriar excluídos.

## Excluir todos os orçamentos
- [x] Excluídos os 6 orçamentos em aberto (com itens e histórico), a pedido do usuário; contagem conferida em zero.

## Custos comuns da frota
- [x] Reunir os cinco valores em configuração comum por empresa.
- [x] Aplicar valores a custos atuais e futuros; 25 testes passaram e os dois custos salvos foram conferidos iguais. Conferência visual bloqueada pelo acesso da sessão disponível.

- [x] Aplicar refeição comum de R$ 60 por pessoa, conforme resposta do usuário.

## Orçamentos somente no Atendimento
- [x] Remover o módulo independente de Vendas, redirecionar acessos antigos e validar menu, redirecionamento e orçamento pelo Atendimento; seis testes passaram, submenu conferido sem Orçamento e `/orcamentos` abriu `/atendimento`.

## Sessão nas chamadas fiscais
- [x] Renovar a sessão antes das chamadas fiscais e tentar uma única vez após 401; 64 testes fiscais passaram e a verificação do Coletor foi conferida autenticada, inclusive com 401 seguido de renovação e resposta 200.

## Disponibilidade SEFAZ no Faturamento
- [x] Tratar falha da fonte como consulta não confirmada sem erro 502; função publicada, cinco testes passaram e consulta/Atualizar autenticados retornaram HTTP 200 com os 27 estados não confirmados.
- [x] Exibir os 26 estados e o DF com serviços e horário da fonte oficial; quatro testes passaram e a tabela oficial capturada foi interpretada e exibida corretamente.
- [x] Conferir atualização, detalhes e ausência de rolagem horizontal em computador/celular; falha real mostra Não confirmado, nunca Offline.
- [ ] Obter disponibilidade automaticamente no Cloud: o Portal Nacional encerra a conexão (Connection reset by peer). Depende de acesso aceito pela fonte ou de um serviço de leitura autorizado; há link direto para consulta oficial.

## Picking no mapa 3D
- [x] Marcar vagas fixas como separação no Editar; só elas recebem pedidos.
- [x] Painel de picking: vários pedidos, trajeto mais curto, pedido de cada item e vaga de separação automática (conferido na tela com pedidos simulados).
- [ ] Confirmar coleta movendo o material para a vaga do pedido: regra gravada no banco, mas não exercitada com pedido real (não há pedido liberado nem vaga marcada).

## Prospecção automática no disparo em massa
- [x] Opção Prospecção automática no Disparo em massa: buscar empresas com IA, aprimorar pela Receita Federal, conferir carteira (cliente de outro usuário bloqueado), mensagem personalizada por WhatsApp e e-mail e envio um a um.
- [x] Vínculo com quem fez o primeiro contato só depois de a mensagem sair; tarefa criada somente quando o cliente responde (pedido do usuário). Regras conferidas no banco em ensaio desfeito e telas conferidas até a prévia, sem enviar.
- [ ] Conferir um envio real (WhatsApp e e-mail) e a tarefa criada na resposta: depende de o usuário disparar para uma empresa de verdade.

## Separação com quantidade diferente do pedido
- [x] Novo visual da tela de separação por etapas (conferido no celular e no computador com pedidos simulados).
- [x] Pegar menos em um endereço e completar em outro, ou fechar o item com o que foi separado; acima do pedido só para peso ou medida (decisão do usuário). Regras conferidas no banco em ensaio desfeito.
- [x] Pedido mostra a quantidade original e a separada no Monitor de Pedidos e nas vagas de separação.
- [ ] Conferir um ajuste gravado de verdade aparecendo no Monitor de Pedidos: depende de o usuário separar um pedido real com quantidade diferente.
- [x] Mapa fora da tela fixa: botão abre o galpão em 3D com zoom; tela no padrão visual delicado do sistema (conferido no computador com pedidos simulados).
- [x] Marcação "Exige leitura na separação" no cadastro do produto: sem bipar o código a coleta é recusada (tela conferida com pedido simulado; regra conferida no banco em ensaio desfeito).

## Separação parcial do pedido
- [x] Parar a separação e continuar em outro momento (conferido na tela com pedido simulado).
- [x] Faturar só o que foi separado: o que faltou vira pedido de saldo, que pode ser excluído (decisão do usuário). Regra conferida no banco em ensaio desfeito; janela conferida na tela com pedido simulado.
- [ ] Conferir um faturamento parcial de verdade até a nota fiscal: depende de o usuário separar parte de um pedido real.

## Setores por unidade e pedido em vários setores
- [x] Cada setor do estoque pertence a uma unidade; administrador vê todos, os demais só os da sua unidade (regra conferida no banco em ensaio desfeito; tela conferida com usuário não administrador).
- [x] Pedido com itens em mais de um setor: uma vaga de separação em cada setor, sem o material atravessar de um setor para outro (decisão do usuário); conferido por teste e na tela com um setor.
- [ ] Conferir na tela um pedido com itens em dois setores e a troca de unidade pelo administrador: hoje só existe o setor SL e a conferência foi feita com usuário não administrador.

## Depósitos e unidade escolhida
- [x] Nomes dos depósitos cadastrados em cada unidade (criar e excluir conferidos na tela, na unidade SP Embu).
- [x] Escolha da unidade no seletor de estabelecimento do menu principal; estoque, entradas e telas fiscais abrem na unidade escolhida (janela conferida na tela, sem trocar de unidade).
- [x] Unidades liberadas por usuário no cadastro de usuários (decisão do usuário).
- [ ] Conferir a troca de unidade por um usuário não administrador com unidades liberadas: depende de o administrador liberar unidades para alguém.
- [ ] Pedidos por unidade: os pedidos ainda não guardam a unidade, então Monitor de Pedidos e Faturar pedidos não filtram por ela; aguarda o usuário dizer como o pedido recebe a unidade.

## Estação de separação e embalagem — referências Pickfold
- [x] Refinar o visual do picking e da embalagem conforme as imagens: mapa/bancada em destaque, leitor lateral e cartões compactos; conferidos no computador, tablet e celular com pedidos simulados, sem alterar pedidos reais. Quatro testes de seleção e coleta individual passaram.
- [x] Separação com leitor do item, lista compacta e mapa fixo no computador/tablet, por botão no celular.
- [x] Embalagem dos pedidos separados: cadastro de tipos, conferência por leitura, volumes, peso e etiquetas individuais.
- [x] Testes de quantidades, leitura obrigatória, volumes e etiquetas; conferência da estação e da embalagem com pedidos simulados.
- [ ] Leitor físico, câmera e balança em aparelho real: depende dos equipamentos do usuário.

## Revisão da embalagem
- [x] Somar adições com o saldo atual do volume; chamada conferida com tela desatualizada e outro operador simulado.
- [x] Preservar peso medido ao reabrir e pedir nova conferência quando os itens ou a embalagem mudarem; testes e tela com pedidos simulados conferidos.

## Embalagem como a referência
- [x] Caixa em 3D que gira, com os produtos arrumados por simulação, aviso do que não cabe e sugestão da menor embalagem.
- [x] Queda dos itens ao colocar e fechamento animado (abas, fita, etiqueta); conferido com pedido simulado.

## Cancelar separação
- [x] Cancelar a separação pelo Monitor de Pedidos e pelas Vagas de separação (3D e tela do operador); material fica na vaga; ensaiado no banco sem gravar.
- [x] Pontos da revisão da simulação de embalagem: peso de toda a pilha, limite de unidades sem falso "não cabe", simulação sem travar a leitura, embalagem sugerida só pelo botão Usar.

## Exigências de recebimento e ordem de compra
- [x] Guardar exigências na empresa e no pedido; herança e preservação no saldo conferidas em registros temporários removidos.
- [x] Campos no cadastro conferidos no computador e celular; campos reais do orçamento conferidos isoladamente no navegador.
- [x] Aprovação sem OC recusada e com OC aceita no banco; 15 testes passaram. Pré-validação evita gravar pedido incompleto e nova tentativa reutiliza o documento.

## Cancelamento com local obrigatório
- [x] Exigir local na confirmação e registrar com o operador; histórico disponível no Monitor de Pedidos.
- [x] Cancelamento completo disponível na separação, embalagem e montagem de palete, além das vagas e Monitor.
- [x] 21 testes passaram; confirmação e Voltar conferidos no navegador com resposta simulada; chamadas reais sem local/sem parâmetro recusadas sem alterar pedidos.

## Celular e tablet: carga 3D, localizações 3D e separação
- [x] Planejamento de carga: cabeçalho em uma linha, etapas legíveis, sugestão de veículo, caminhão de terceiros, rodapé e espaço para o botão de voz (conferido no celular e tablet em todas as etapas).
- [x] Localizações 3D: seletor de depósito legível, painel de endereços largo no celular, controles do 3D nos cantos; modo Editar conferido.
- [x] Separação: tela sem quadro duplicado, cabeçalho compacto, embalagem, palete e vagas conferidos com o pedido existente.
- [ ] Estação de separação com pedido em andamento no celular/tablet: não há pedido liberado para separar agora; depende de existir um.

## Escolha visual da vaga e confirmação por item
- [x] Escolher pelo mapa entre as vagas disponíveis do depósito, preservando reservas.
- [x] Confirmar e gravar um item por vez, mantendo os demais pendentes para retomada.
- [x] 19 testes passaram; escolha visual, coleta individual, pausa e retomada conferidas no computador e celular com respostas simuladas, sem movimentar pedidos reais.

## Liberação para planejamento de carga
- [x] Listar apenas pedidos separados e validar novamente ao incluir, abrir, simular e salvar; gravação protegida pela mesma regra.
- [x] Exigir paletização completa nos pedidos com recebimento em paletes e mostrar a pendência na separação e montagem.
- [x] 24 testes passaram e dez casos da regra de preparação foram conferidos sem gravar dados; avisos conferidos no navegador com respostas simuladas e leitura real da lista autenticada.
- [ ] Fluxo completo em tela: o grupo da sessão disponível não libera Planejamento de carga; depende de acesso autorizado. Nenhum pedido real foi movimentado.

## Separação por depósitos escolhidos
- [x] Filtrar pedidos e coleta pelos depósitos escolhidos, informando pendências externas sem colocá-las no trajeto; conferido no computador, tablet e celular com pedidos simulados.
- [x] Proteger conclusão integral, embalagem, paletização, carga e preparação de NF-e; manter acesso às notas existentes. Regras de leitura e coleta testadas sem movimentar pedidos reais.

## Trava de posição por entrega programada
- [x] Pedido com entrega programada não muda de posição e ninguém passa à frente (fila, agrupamentos, piloto automático, pedido novo e banco).
- [x] Permissão no cadastro do usuário (definida só por administrador ou gestor) para liberar a posição de um pedido travado; liberação conferida na tela com dados simulados.

## Avisos práticos no Modo TV
- [x] Destacar entregas programadas e posição travada, inclusive ordens sem previsão.
- [x] Mostrar pendências de matéria-prima, solicitação/conferência, ficha, máquinas, operadores e risco de prazo, respeitando a seleção.
- [x] Conferido em TV (1920), computador (1280) e celular (411) com pedidos simulados, sem rolagem horizontal; 98 testes de produção passaram.

## Rotina do setor por QR code
- [x] QR code por máquina no Modo TV abrindo a Rotina do Setor no celular (volta para a máquina lida depois do login).
- [x] Rotina com o que fazer, matéria-prima (conferência com câmera), máquina e equipe (paradas com tempo, faltas, limpeza) e apontamento da produção; conferida com dados e gravações simulados.
- [ ] Liberar "Produção — Rotina do Setor" nos grupos de acesso dos encarregados (depende do administrador).

## Carga no cartão do produto
- [x] Estabilizar a abertura e preservar a seleção do veículo e o modo 3D; carga calculada em worker sem remontar o canvas. Conferido em computador, tablet e celular com página isolada e respostas simuladas, pois a sessão disponível não acessa Configurações de Vendas.
- [x] Melhorar a compactação das bobinas sem alterar a orientação cadastrada; Bob Interfolha 60 testado com as medidas reais e limites de peso/empilhamento. 144 testes de carga passaram.

## Ficha: máquinas por matéria-prima e equipe
- [x] Regras de exceção e rendimento por material individual, preservando fichas antigas no cálculo, simulação e planejamento; validações atualizadas no banco.
- [x] Etapa Equipe separada para operadores e auxiliares; 142 testes passaram e computador/tablet/celular conferidos com dados simulados, sem gravar produtos reais.

## Equipe automática na Agenda de Produção
- [x] Escolher automaticamente operadores habilitados e ajudantes do setor produtivo, respeitando unidade, faltas e conflitos de horário.
- [x] Mostrar máquina e equipe automática por item, incluindo serviços e avisos de pessoas faltantes.
- [x] Conferir testes, telas e atualização do serviço de planejamento.

## Mesa e Agenda unificadas
- [x] Integrar a Agenda na Mesa e manter os endereços antigos compatíveis.
- [x] Retirar atalhos de TV/Metas da Mesa e a Agenda duplicada dos menus.
- [x] Conferir navegação e visual em computador, tablet e celular; 11 testes passaram.

## Ordens dentro da Mesa
- [x] Integrar as ordens, reposições e configuração na Mesa, preservando atalhos antigos.
- [x] Remover Ordens de Produção dos menus separados; navegação e formulário conferidos em computador, tablet e celular, sem gravação real.

## Lista unificada da Mesa
- [x] Unir pedidos, ordens e reposições, preservando criação, histórico e configuração.
- [x] Manter agrupamento, geração automática e aprovação de reposições junto da lista.
- [x] Conferir testes, atalhos e visual em computador, tablet e celular com respostas simuladas, sem alterar ordens reais.

## Rotina do dia do encarregado
- [x] Faltas de hoje e futuras, horas extras de hoje e futuras, máquina parada e manutenção programada.
- [x] Sequência do dia com troca de funcionário entre máquinas e pessoas extras, valendo mais que a sugestão.
- [x] Aprovação do dia liberando a TV e conferência dos apontamentos; dias futuros visíveis e ajustáveis.
- [x] Conferido em computador, tablet e celular com gravações simuladas, sem alterar dados reais.

## Ajustes em O que produzir
- [x] Retirar criação/aprovação e ações concorrentes; ajustar datas de todos e quantidade só de estoque mínimo, sem criar ordem.
- [x] Guardar ajustes e recalcular necessidades; 213 testes passaram, tela conferida em 1280/1076/411 com gravações simuladas, ajuste temporário gravado/relido/removido e lote inválido recusado integralmente. Consumo do ajuste ao criar ordem conferido por revisão, sem criar ordem real.

## Planejamento automático completo do PCP
- [x] Criar sozinho as ordens de itens de pedido e de reposição de estoque mínimo (confirmado pelo usuário), sem duplicar; conferido de verdade: OP nº 15, 16 e 17 criadas.
- [x] Manter a mesma equipe na máquina de um dia para o outro (menos troca de funcionário).
- [x] Liberar a sequência do dia na TV automaticamente e liberar de novo ao mudar falta, máquina parada, escala ou hora extra.
- [x] Documento de acompanhamento de metas em PDF para o supervisor (Rotina do dia e Metas x Produzido).
- [x] 223 testes do PCP; Rotina e TV conferidas em 1280 e 411 com dados reais.

## Limite percentual de reposição
- [x] Campo percentual editável persistente (0 a 100) e regra compartilhada no planejamento e piloto publicado.
- [x] 220 testes passaram, incluindo limite, cobertura e lote; edição, validação, salvar/recarregar e três larguras conferidos na tela. Inicialmente 50%, editável pelo usuário; ordens existentes preservadas.

## Soluções para quebras previstas
- [x] Sugestões por motivo com atalhos de horas extras e rotina, sem alterar dados automaticamente.
- [x] Sete testes passaram: sugestões e destinos dos atalhos. Conferência visual não concluída: a sessão disponível não libera PCP e as leituras demonstrativas não carregaram a Mesa; nenhum dado ou permissão real alterado.

## Unificação da Rotina do Dia
- [x] Nova Ordem em O que produzir; histórico e geração automática dentro de Rotina do Dia, preservando atalhos antigos.
- [x] Navegação conferida em 1280/1076/411: formulário abre/cancela sem gravar, três áreas da rotina e atalhos antigos; sem rolagem horizontal. Dois testes de atalhos passaram e build OK.

## Visual da Rotina do Dia
- [x] Datas em blocos, navegação compacta com ícones e destaque laranja claro, títulos alinhados e cartões sem gradiente/sombra; lançamentos preservados.
- [x] Quatro etapas, seleção de dia futuro, retorno a Hoje e abas internas conferidos em 1280/1076/411, sem rolagem horizontal nem gravações. Build OK.

## Simplificação da Rotina do Dia
- [x] Remover Geração automática e mover o controle do piloto para Configurações, preservando valores e atalhos antigos.
- [x] Duas abas, atalhos antigos, Nova Ordem e controle do piloto conferidos em 1280/1076/411, sem rolagem horizontal; gravações do controle simuladas, sem alterar valores reais.

## Abertura guiada da Rotina do Dia
- [x] Assistente de faltas, substitutos livres e habilitados no setor e novas paradas, com previsão das mudanças e replanejamento.
- [x] Separar paradas e faltas futuras em item superior, preservando registros existentes.
- [x] 237 testes passaram; quatro etapas, aviso, ocorrência separada, acompanhamento e histórico conferidos em 1280/1076/411 com gravações simuladas, sem alterar faltas, escala ou paradas reais.

## Setores na agenda visual de tempo
- [x] Separar a visualização por setores sem perder a ocupação completa de quem trabalha em vários.
- [x] Permitir definir e ajustar o setor dos serviços, incluindo arraste e formulário.
- [x] Conferir testes, seleção de setores e gravações simuladas em computador e celular, sem alterar dados reais.

## Cessão para setor não produtivo
- [x] Incluir Ceder funcionário nos serviços e reservar dia todo ou parte do dia, com destino informado.
- [x] 328 testes passaram; cessão parcial, dia inteiro, intervalo e edição conferidos com gravações simuladas em 1280 e 390, sem alterar dados reais.

## Detalhes da OP na agenda visual
- [x] Adicionar botão nas OPs para abrir os dados do item selecionado sem alterar a rotina.
- [x] Abertura, troca entre OPs, teclado e fechamento conferidos em 1280 e 390 com dados simulados, sem gravações. 329 testes passaram.

## Troca de auxiliar pela OP
- [x] Permitir escolher outro auxiliar nos detalhes expandidos da OP, com abrangência explícita de máquina/dia.
- [x] Priorizar o apoio escolhido sem duplicar equipe e respeitar disponibilidade.
- [x] 312 testes passaram; troca e confirmação conferidas em computador e celular com gravações simuladas, sem alterar dados reais.

## Troca de operador pela OP
- [x] Permitir escolher e confirmar outro operador pelos detalhes expandidos, com abrangência de máquina/dia explícita.
- [x] Filtrar operadores habilitados e disponíveis, priorizar conhecimento e preservar os demais membros da equipe.
- [x] 317 testes passaram; escolher, cancelar e confirmar conferidos em computador e celular com gravações simuladas, sem alterar dados reais.

## Proteção de qualidade na divisão de OPs
- [x] Opção por produto na ficha, preservada na leitura e respeitada no planejamento e piloto automático.
- [x] Motivo do bloqueio em O que produzir e nos detalhes expandidos da OP; 332 testes passaram, opção conferida em computador/celular sem alterar produtos reais.

## Apontamento completo e simplificado
- [x] Reunir lançamentos de todas as datas e consulta dos registros concluídos.
- [x] Lançar consumo previsto/realizado, produção, perdas, horas, equipe e limpeza na própria OP; gravação conjunta de apontamento, bobinas e limpeza.
- [x] Usar o consumo registrado na conclusão sem duplicar baixa de estoque; 374 testes passaram, tela conferida em computador/celular e recusa real de horas ausentes sem gravar dados. Nenhum apontamento real criado.
