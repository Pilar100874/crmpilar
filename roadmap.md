# Roadmap — Biblioteca Modular de Veículos 3D (GLB)

## Estabilidade em tablets e celulares
- [x] Reduzir consumo gráfico e adicionar recuperação do Planejamento de Carga 3D e Localizações 3D.
- [x] Validar fluxos completos e perda de contexto WebGL em viewports móveis, sem erros no console.
- [x] Melhorar hierarquia, enquadramento da câmera e controles do Planejamento e das Localizações 3D em tablets e celulares.
- [x] Reiniciar o Planejamento de Cargas na primeira etapa e sem dados ao confirmar a saída para outro módulo.

## Localizações de estoque
- [x] Cadastro de setores e endereços (Rua, Módulo, Nível e Posição) com geração rápida.
- [x] Associar produtos às posições e consultar por endereço ou produto.
- [x] Visualização 3D selecionável nos layouts tradicional, escama de peixe e híbrido.
- [x] Integrar ao menu de estoque, testar persistência e conferir desktop/celular.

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