/** Itens importantes do cadastro que faltam para o contato aberto. */
export interface DadosCadastro {
  nome?: string;
  telefone?: string;
  whatsapp?: string;
  email?: string;
  companies?: any[];
}

const vazio = (v: unknown) => !String(v ?? "").trim();

export function pendenciasCadastro(d: DadosCadastro): string[] {
  const faltas: string[] = [];
  if (vazio(d.nome)) faltas.push("Nome do contato");
  if (vazio(d.telefone) && vazio(d.whatsapp)) faltas.push("Telefone ou WhatsApp");
  if (vazio(d.email)) faltas.push("E-mail");
  const empresas = (d.companies || []).map((c: any) => c?.empresas || c).filter((e: any) => e?.id);
  if (empresas.length === 0) faltas.push("Empresa vinculada");
  else if (empresas.every((e: any) => vazio(e.cnpj) && vazio(e.cpf))) faltas.push("CNPJ/CPF da empresa");
  return faltas;
}

/** Pontos dos Detalhes do cliente onde cada pendência é corrigida. */
export type CampoPendente = "nome" | "whatsapp" | "email" | "vincularEmpresa" | "documentoEmpresa";

const CAMPO_DA_PENDENCIA: Record<string, CampoPendente> = {
  "Nome do contato": "nome",
  "Telefone ou WhatsApp": "whatsapp",
  "E-mail": "email",
  "Empresa vinculada": "vincularEmpresa",
  "CNPJ/CPF da empresa": "documentoEmpresa",
};

/** Pendências que os Detalhes do cliente conseguem destacar e focar; as demais seguem para o cadastro completo. */
export function camposPendentes(faltas: string[]): CampoPendente[] {
  return faltas.flatMap((falta) => (CAMPO_DA_PENDENCIA[falta] ? [CAMPO_DA_PENDENCIA[falta]] : []));
}
