# Pilar Separação — APK Android

Aplicativo para o operador do estoque. Abre somente a tela de separação do sistema:

- **Separar pedidos** em quatro etapas (como separar, escolher pedido, onde colocar, separar com mapa).
- **Vagas de separação**: o que há em cada vaga, pedido, cliente, itens e quem fez cada etapa.
- **Localizar produto**: endereços e quantidades de um produto, com o lugar no mapa.

A tela é a mesma da web (`/separacao`), então toda melhoria feita lá chega ao aplicativo sem nova instalação.
A entrada usa o e-mail e a senha do sistema e fica guardada no aparelho. Qualquer outro endereço do sistema
volta para a separação.

Segurar o canto superior direito da tela abre as opções: recarregar e atualizar o aplicativo.

## Compilação

O APK é gerado pelo GitHub Actions em `.github/workflows/build-pilar-separacao.yml` e publicado na release
`pilar-separacao-latest`; o manifesto fica em `public/apps/pilar-separacao-latest.json`.

```bash
./gradlew assembleRelease
```

A versão vem do arquivo `VERSION`.
