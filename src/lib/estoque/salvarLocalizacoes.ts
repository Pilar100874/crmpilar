export function falhaConexaoLocalizacoes(erro: unknown): boolean {
  const mensagem = erro && typeof erro === "object" && "message" in erro
    ? String(erro.message) : String(erro);
  return /failed to fetch|fail to fesh|networkerror|network request failed|load failed/i.test(mensagem);
}

// Uma resposta perdida não prova que a gravação falhou: nunca repetir escritas.
export async function salvarEAtualizarLocalizacoes<T>(
  salvar: () => Promise<T>,
  atualizar: (resultado: T) => Promise<void>,
): Promise<{ resultado: T; erroAtualizacao?: unknown }> {
  const resultado = await salvar();
  try {
    await atualizar(resultado);
  } catch (erro) {
    if (!falhaConexaoLocalizacoes(erro)) return { resultado, erroAtualizacao: erro };
    try {
      await atualizar(resultado);
    } catch (erroAtualizacao) {
      return { resultado, erroAtualizacao };
    }
  }
  return { resultado };
}