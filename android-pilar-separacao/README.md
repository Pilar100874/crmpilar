# Pilar Separação — APK Android

Aplicativo para o operador do estoque. Abre somente a tela de separação do sistema:

- **Separar pedidos** em quatro etapas (como separar, escolher pedido, onde colocar, separar com mapa).
- **Vagas de separação**: o que há em cada vaga, pedido, cliente, itens e quem fez cada etapa.
- **Localizar produto**: endereços e quantidades de um produto, com o lugar no mapa.

A tela é a mesma da web (`/separacao`), então toda melhoria feita lá chega ao aplicativo sem nova instalação.
A entrada usa o e-mail e a senha do sistema e fica guardada no aparelho. Qualquer outro endereço do sistema
volta para a separação.

Segurar o canto superior direito da tela abre as opções: recarregar e atualizar o aplicativo.

## Coletas sem internet

Na etapa Separar, use **Preparar uso offline** enquanto conectado. A tela publicada
prepara os arquivos e guarda somente os pedidos escolhidos, os endereços e as vagas no aparelho.
O primeiro acesso precisa de internet; a prévia do editor não instala o cache offline.

Sem conexão, o operador pode bipar códigos e guardar quantidades como **coletas pendentes**.
Não há trava exclusiva sem internet: combine a coleta com os demais operadores.
Ao reconectar, abra **Ver coletas pendentes** e **Validar e sincronizar pendências**.
O sistema confere a conta, a unidade atual, as travas, o saldo e a vaga; conflitos ficam guardados,
sem confirmar o item nem liberar o pedido. Repetir uma tentativa não duplica a movimentação.

Coletas offline aceitam quantidades parciais até o saldo preparado; ajustes acima do pedido,
fechamento antecipado, cancelamentos, embalagem e paletização continuam exigindo conexão.
Após sincronizar, reabra a separação e prepare novamente para trabalhar com dados atualizados.
Não limpe os dados do aplicativo nem desinstale enquanto houver pendências: elas ficam neste aparelho.

## Compilação

O APK é gerado pelo GitHub Actions em `.github/workflows/build-pilar-separacao.yml` e publicado na release
`pilar-separacao-latest`; o manifesto fica em `public/apps/pilar-separacao-latest.json`.

```bash
./gradlew assembleRelease
```

A versão vem do arquivo `VERSION`.
