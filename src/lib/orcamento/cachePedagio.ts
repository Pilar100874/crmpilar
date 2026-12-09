/**
 * O valor do pedágio só depende da rota (origem e destino), dos eixos, do combustível e do serviço
 * configurado. Enquanto nada disso muda, a consulta anterior é reaproveitada sem chamar a API de novo.
 */
export interface DadosConsultaPedagio {
  estabelecimentoId: string;
  provider: string | null | undefined;
  configuracoes?: unknown;
  origemCep: string;
  destinoCep: string;
  origemEndereco: string;
  destinoEndereco: string;
  eixos: number | null | undefined;
  combustivel: string | null | undefined;
  /** Veículo com TAG: muda o valor nos serviços que aplicam o desconto. */
  tag?: boolean | null;
}

const texto = (valor: string | null | undefined) => String(valor ?? "").trim().toLowerCase();

export function chaveConsultaPedagio(d: DadosConsultaPedagio): string {
  return JSON.stringify([
    d.estabelecimentoId,
    texto(d.provider),
    d.configuracoes ?? null,
    d.origemCep.replace(/\D/g, ""),
    d.destinoCep.replace(/\D/g, ""),
    texto(d.origemEndereco),
    texto(d.destinoEndereco),
    typeof d.eixos === "number" ? d.eixos : null,
    texto(d.combustivel),
    d.tag === true,
  ]);
}

/** Guarda só consultas bem-sucedidas, durante a sessão do navegador. */
export function criarCachePedagio<T>() {
  const consultas = new Map<string, T>();
  return {
    ler: (chave: string) => consultas.get(chave),
    guardar: (chave: string, resultado: T) => { consultas.set(chave, resultado); },
  };
}
