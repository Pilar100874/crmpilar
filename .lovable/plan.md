# Movimentação entre endereços e chão temporário

## O que será criado

- Um assistente de movimentação em **Estoque → Localizações · 3D**, aberto pelo botão **Mover produtos**, ao arrastar um endereço na lista ou ao arrastar uma posição ocupada no mapa 3D.
- Antes de confirmar, o usuário escolhe:
  - **Mover tudo** do endereço de origem; ou
  - **Um produto**, informando a quantidade, limitada ao que existe na origem.
- Origem e destino também poderão ser escolhidos por digitação/seleção, sem depender do arraste.
- Botão **Criar vaga no chão** para gerar endereços temporários identificados como **CHÃO · T01**, **CHÃO · T02** etc., visíveis no mapa e na lista para receber e devolver materiais depois.
- As vagas temporárias aparecem no piso, separadas dos porta-paletes, sem alterar ruas, módulos, níveis ou longarinas.

## Regras e segurança dos dados

- Uma única operação no banco fará a movimentação completa: valida origem, destino e quantidades, bloqueia os registros durante a troca, soma quantidades quando o mesmo produto já existe no destino e evita duplicidade ou perda em caso de erro.
- A movimentação muda somente a localização dos produtos; não altera o saldo total do estoque.
- Quantidades antigas não informadas precisarão ser preenchidas antes da movimentação, para não inventar valores.
- O destino deve ser diferente da origem e pertencer à mesma empresa do usuário.

## Verificação

- Testes das regras de escolha, quantidade e códigos do chão temporário.
- Conferência no navegador do fluxo por digitação e por arraste, incluindo ida ao chão e retorno ao endereço definitivo.
- Conferência em desktop e celular, sem rolagem horizontal, e remoção dos dados temporários de teste.

## Detalhes técnicos

- Nova coluna opcional de identificação de endereço temporário e funções transacionais no banco para criar vagas no chão e mover produtos.
- Componente compartilhado para o assistente de movimentação e regras puras em `src/lib/estoque`.
- Eventos de arraste na lista e nas posições do mapa, mantendo a seleção e a navegação 3D existentes.
