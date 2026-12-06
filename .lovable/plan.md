# Galpão logístico 3D nas Localizações

## Resultado
Evoluir **Estoque → Localizações · 3D** para um galpão industrial interativo, sem substituir o Planejamento de Cargas nem alterar os endereços, vínculos de produtos e saldos existentes.

## Modelo e licença — primeiro passo obrigatório
- O kit solicitado foi localizado no CGTrader: **Warehouse and Logistics Kit 187 PBR Assets Racking Docks**, com GLB, galpão demonstrativo de 30 × 40 m, estruturas, paletes, docas e empilhadeiras. O anúncio informa 253.300 triângulos para o conjunto de peças, 47 texturas de até 2.048 px e validação glTF pelo autor. Isso não confirma o custo gráfico do galpão montado.
- A licença comercial proíbe redistribuir os arquivos, inclusive modificados. Não comprar nem publicar o GLB sem autorização adequada para disponibilização em aplicação web. Aguardar o arquivo e sua licença enviados pelo usuário.
- Alternativa identificada: **Warehouse Starter**, do mesmo autor, gratuito e CC0, anunciado com 15 peças e pacote GLB de 8,3 MB. Não equivale ao galpão completo: inspecionar seu conteúdo antes de confirmar quais estruturas atende.
- Antes de implementar a cena, validar o arquivo real: tamanho, materiais/texturas incorporadas, escala, quantidade de triângulos, nomes das partes, compatibilidade e licença. Nenhum modelo ainda foi baixado ou validado neste trabalho.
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
- Preferir Meshopt, texturas dimensionadas e instanciamento dos modelos reais repetidos. Draco somente com decodificador local configurado. Preservar nomes e hierarquia necessários à cobertura e à seleção.
- Desenhar sob demanda; iniciar quadros explicitamente durante navegação, mantendo os limites de qualidade e a recuperação WebGL já implementados.
- Adicionar somente os campos de posição necessários, com regras de acesso equivalentes às atuais, migração preservando dados e permissões existentes, e usuários internos resolvidos antes da gravação.

## Verificação
- Testar mapeamento endereço ↔ objeto, ordem das ruas, cinco estados e ausência de inferência indevida de quantidades.
- Conferir no navegador o galpão real carregado, seleção, painel, cobertura, três vistas, primeira pessoa e tela cheia em desktop, tablet e celular.
- Testar falha de download/perda de contexto e confirmar que a lista e os dados permanecem disponíveis.
- Medir objetos e triângulos da cena montada; desempenho em aparelhos físicos permanece uma verificação adicional, não comprovada pelo navegador do ambiente.

## Dependência para iniciar a cena final
Arquivo GLB adequado e licença compatível, ou alternativa CC0 que efetivamente contenha as peças necessárias. A aprovação do plano não autoriza compras.