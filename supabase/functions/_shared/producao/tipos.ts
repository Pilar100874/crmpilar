/** Row shapes the production data carries; kept here so the server autopilot reads the same data as the screens. */
export interface RegraEnvio { id?: string; empresa_id: string; produto_id: string; forma: 'palete' | 'caixa'; por_camada: number | null; camadas: number | null; quantidade_por_caixa: number | null; codigo_no_cliente: string | null; orientacao: string | null }
export interface SetorProducao { id: string; nome: string; unidade_id: string; encarregado_id: string | null; encarregado_nome?: string | null; ativo?: boolean }
