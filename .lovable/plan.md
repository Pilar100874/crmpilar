# Ajuste de longarinas no estoque 3D

## O que será entregue
- Ao selecionar um endereço, uma área **Longarinas do módulo** permitirá configurar o conjunto daquela rua, módulo e nível.
- Um campo em centímetros e um controle deslizante mudarão a altura das longarinas; a prévia 3D acompanhará o ajuste antes de salvar.
- A opção **Remover longarinas e piso do nível** abrirá o vão para materiais altos, sem excluir endereços, produtos ou vínculos.
- **Restaurar padrão** trará o conjunto de volta à altura original, e **Salvar longarinas** manterá a configuração para as próximas visitas.
- A configuração valerá para todas as posições do mesmo módulo e nível; produtos ocupantes acompanharão a altura da base.

## Detalhes técnicos
- Criar uma tabela protegida por empresa para guardar somente os ajustes por setor, rua, módulo e nível, com permissões e políticas de acesso.
- Extrair regras puras para altura padrão, limites e identificação do conjunto, com testes para níveis removidos, reposicionados e restaurados.
- Passar os ajustes à cena existente, reutilizando as peças GLB e mantendo os endereços selecionáveis.
- Validar gravação, recarregamento e aparência em desktop e celular, sem rolagem horizontal e sem apagar dados existentes.
