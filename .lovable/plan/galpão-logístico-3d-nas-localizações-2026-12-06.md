# Galpão logístico 3D nas Localizações

## Resultado
Evoluir **Estoque → Localizações · 3D** para um galpão industrial interativo, sem substituir o Planejamento de Cargas nem alterar os endereços, vínculos de produtos e saldos existentes.

## Modelo e licença — primeiro passo obrigatório
- O kit solicitado foi localizado no CGTrader: **Warehouse and Logistics Kit 187 PBR Assets Racking Docks**, com GLB, galpão demonstrativo de 30 × 40 m, estruturas, paletes, docas e empilhadeiras. O anúncio informa 253.300 triângulos para o conjunto de peças, 47 texturas de até 2.048 px e validação glTF pelo autor. Isso não confirma o custo gráfico do galpão montado.
- Kit comprado recebido: `Warehouse-Logistics-Kit-v1.0.2-GLB.zip`. A licença incluída permite uso e modificação em aplicativos próprios e restringe redistribuição como arquivo avulso, pacote, template ou asset store. Usar somente as peças necessárias na aplicação, sem disponibilizar o ZIP ou o catálogo bruto para download.
- Alternativa identificada: **Warehouse Starter**, do mesmo autor, gratuito e CC0, anunciado com 15 peças e pacote GLB de 8,3 MB. Não equivale ao galpão completo: inspecionar seu conteúdo antes de confirmar quais estruturas atende.
- Inspeção inicial do arquivo real concluída: `Demo/wk_demo_warehouse.glb`, 17.608.088 bytes, GLB 2 com tamanho consistente, 1.468 nós, 162 malhas, 57 materiais e 47 imagens incorporadas, sem imagens externas ou extensões obrigatórias. Há nomes identificáveis de cobertura, racks, docas, paletes e empilhadeiras. As malhas únicas somam 193.466 triângulos, mas a cena montada repete 3.448.674 triângulos: não carregar a demonstração inteira sem otimização, especialmente em celular/tablet. Escala, compatibilidade visual e orçamento gráfico final ainda exigem conferência no renderizador.
- Não substituir o modelo solicitado por caixas genéricas. Se nenhum arquivo elegível atender ao galpão completo, manter a tela atual e informar quais peças faltam.

## Experiência e navegação
- Galpão realista com materiais originais, iluminação PBR, sombras suaves e porta-paletes azuis e laranjas, respeitando os limites gráficos do celular e tablet.
- Rotação 360°, zoom, deslocamento, vistas isométrica e superior, primeira pessoa e tela cheia.
- Primeira pessoa com controles de mouse/teclado e toque; saída explícita para retornar à vista orbital.
- Ocultar/exibir a cobertura sem remover a estrutura; depender da identificação dos elementos no GLB.
- Selecionar porta-paletes e posições individualmente. Manter as ruas em sequência e os três layouts existentes: Tradicional, Escama de peixe e Híbrido.
- Mostrar o código junto à posição clicada e o painel de detalhes correspondente, incluindo seleção feita pela lista e pela busca.
- Carregamento com progresso e recuperação de falhas sem perder cadastro ou seleção; manter a consulta em lista disponível.

## Dados do Digital Twin
- Reutilizar Setor, Rua, Módulo, Nível e Posição e os vínculos já salvos; relacionar os objetos da cena a esses identificadores, sem depender dos nomes internos do modelo como chave de negócio.
- Introduzir estados persistidos de posição: disponível (verde), ocupada (azul), reservada (amarelo), bloqueada (vermelho) e inativa (cinza), com cores semânticas próprias.
- Preservar o significado atual dos vínculos: produto associado não comprova quantidade física. Não usar o saldo total do produto como saldo do endereço nem inventar quantidades ou capacidades.
- Painel com endereço, SKU, produto(s), quantidade por endereço, capacidade com unidade e status. Dados não cadastrados aparecem como não informados, não como zero.
- Preparar um contrato de leitura para futura integração WMS, sem conectar serviço externo nem executar movimentações de estoque nesta etapa.
- Não migrar automaticamente saldos existentes para posições; não alterar pedidos, registros concluídos ou permissões.

## Detalhes técnicos
- Manter React 18, Three.js, React Three Fiber 8 e Drei 9 existentes.
- Usar `useGLTF`, com materiais/texturas preservados e cópias independentes das cenas. Publicar o modelo elegível em `/public/models/warehouse.glb`, conforme solicitado; não referenciar esse caminho antes de o arquivo existir e ser validado.
- Separar carregamento do modelo, mapeamento logístico e controles de câmera em módulos pequenos; manter a geometria compartilhada para os endereços e os layouts.
- Reutilizar as peças GLB compradas para montar um galpão dimensionado ao setor salvo, em vez de assumir que as oito ruas fixas da demonstração representam o estoque real. Instanciar estruturas repetidas, reduzir detalhes distantes e paletes decorativos, otimizar com Meshopt e dimensionar texturas preservando os materiais. Draco somente com decodificador local configurado. Preservar nomes e hierarquia necessários à cobertura e à seleção.
- Desenhar sob demanda; iniciar quadros explicitamente durante navegação, mantendo os limites de qualidade e a recuperação WebGL já implementados.
- Adicionar somente os campos de posição necessários, com regras de acesso equivalentes às atuais, migração preservando dados e permissões existentes, e usuários internos resolvidos antes da gravação.

## Verificação
- Testar mapeamento endereço ↔ objeto, ordem das ruas, cinco estados e ausência de inferência indevida de quantidades.
- Conferir no navegador o galpão real carregado, seleção, painel, cobertura, três vistas, primeira pessoa e tela cheia em desktop, tablet e celular.
- Testar falha de download/perda de contexto e confirmar que a lista e os dados permanecem disponíveis.
- Medir objetos e triângulos da cena montada; desempenho em aparelhos físicos permanece uma verificação adicional, não comprovada pelo navegador do ambiente.

## Dependência para iniciar a cena final
O kit e a licença já foram recebidos e inspecionados. Próximo passo: aprovação do plano, otimização dos modelos e validação visual antes de substituir o mapa atual. Nenhuma compra adicional será realizada.