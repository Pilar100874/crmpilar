// Regras puras da prospecção automática do disparo em massa: aprimorar dados, validar
// carteira, escolher canais e montar a mensagem personalizada. Nada aqui grava ou envia.

export type CanalProspeccao = "whatsapp" | "email";
export type SituacaoCarteira = "novo" | "sem_responsavel" | "meu" | "outro_usuario";

export const MAX_PROSPECTS_POR_DISPARO = 50;
/** Pausa entre mensagens de WhatsApp, para o número não ser bloqueado por envio em rajada. */
export const PAUSA_WHATSAPP_MS = { min: 8_000, max: 20_000 };

export interface Prospect {
  id: string;
  nome: string;
  nome_fantasia?: string | null;
  cnpj?: string | null;
  email?: string | null;
  telefone?: string | null;
  whatsapp?: string | null;
  site?: string | null;
  endereco?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  estado?: string | null;
  cep?: string | null;
  cnae_principal?: string | null;
  cnae_descricao?: string | null;
  segmento_nome?: string | null;
  descricao?: string | null;
  contato_nome?: string | null;
  contato_cargo?: string | null;
  contato_email?: string | null;
  contato_telefone?: string | null;
  porte?: string | null;
  situacao_cadastral?: string | null;
  data_fundacao?: string | null;
}

export interface DadosReceita {
  razaoSocial?: string; nomeFantasia?: string; situacaoCadastral?: string; dataAbertura?: string; porte?: string;
  cnaePrincipal?: { codigo: string; descricao: string } | null;
  email?: string; telefone?: string; cep?: string; logradouro?: string; numero?: string; complemento?: string;
  bairro?: string; cidade?: string; uf?: string;
}
export interface DadosCep { logradouro?: string; bairro?: string; cidade?: string; uf?: string }

export interface Carteira { situacao: SituacaoCarteira; responsavel?: string | null; prospectado_em?: string | null }
export interface Remetente { nome: string }

const vazio = (v?: string | null) => !v || !String(v).trim();
const texto = (v?: string | null) => (vazio(v) ? "" : String(v).trim());

/** WhatsApp em dígitos com o 55 (formato usado no envio e para reconhecer a resposta); null se não for um número válido. */
export function digitosWhatsapp(v?: string | null): string | null {
  let d = (v || "").replace(/\D/g, "");
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  if (d.length !== 10 && d.length !== 11) return null;
  if (d.length === 11 && d[2] !== "9") return null;
  return `55${d}`;
}

export function emailValido(v?: string | null): string | null {
  const e = texto(v).toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && !e.endsWith("@placeholder.local") ? e : null;
}

/** Celular (com o nono dígito) serve para WhatsApp; telefone fixo só vale quando veio no campo WhatsApp. */
export function whatsappDoProspect(p: Prospect): string | null {
  const direto = digitosWhatsapp(p.whatsapp);
  if (direto) return direto;
  for (const candidato of [p.contato_telefone, p.telefone]) {
    const d = digitosWhatsapp(candidato);
    if (d && d.length === 13) return d;
  }
  return null;
}
export function emailDoProspect(p: Prospect): string | null {
  return emailValido(p.email) || emailValido(p.contato_email);
}

/** Preenche só o que falta no prospect com os dados da Receita Federal e do CEP; devolve os campos aprimorados. */
export function aprimorarProspect(p: Prospect, receita?: DadosReceita | null, cep?: DadosCep | null): { prospect: Prospect; aprimorados: string[] } {
  const novo: Prospect = { ...p };
  const aprimorados: string[] = [];
  const preencher = (campo: keyof Prospect, valor?: string | null) => {
    if (vazio(novo[campo] as string) && !vazio(valor)) { (novo as any)[campo] = texto(valor); aprimorados.push(campo); }
  };
  if (receita) {
    preencher("nome", receita.razaoSocial || receita.nomeFantasia);
    if (texto(receita.nomeFantasia) && texto(receita.nomeFantasia) !== texto(novo.nome)) preencher("nome_fantasia", receita.nomeFantasia);
    const endereco = [receita.logradouro, receita.numero].filter((x) => !vazio(x)).join(", ") + (vazio(receita.complemento) ? "" : ` - ${receita.complemento}`);
    preencher("endereco", endereco);
    preencher("bairro", receita.bairro);
    preencher("cidade", receita.cidade);
    preencher("estado", receita.uf);
    preencher("cep", receita.cep);
    preencher("cnae_principal", receita.cnaePrincipal?.codigo);
    preencher("cnae_descricao", receita.cnaePrincipal?.descricao);
    preencher("email", emailValido(receita.email));
    preencher("telefone", receita.telefone);
    preencher("porte", receita.porte);
    preencher("data_fundacao", receita.dataAbertura);
    // A situação da Receita é a oficial: sempre prevalece sobre o que a busca trouxe.
    if (!vazio(receita.situacaoCadastral) && texto(receita.situacaoCadastral) !== texto(novo.situacao_cadastral)) {
      novo.situacao_cadastral = texto(receita.situacaoCadastral);
      aprimorados.push("situacao_cadastral");
    }
  }
  if (cep) {
    preencher("endereco", cep.logradouro);
    preencher("bairro", cep.bairro);
    preencher("cidade", cep.cidade);
    preencher("estado", cep.uf);
  }
  return { prospect: novo, aprimorados };
}

/** Empresa baixada, inapta, suspensa ou nula na Receita não deve ser prospectada. */
export function situacaoImpede(situacao?: string | null): boolean {
  return /BAIXAD|INAPT|SUSPENS|NULA/i.test(texto(situacao));
}

export interface AvaliacaoProspect { pode: boolean; rotulo: string; motivo: string; tom: "ok" | "aviso" | "bloqueado" }

/** Decide se a empresa pode receber a prospecção: carteira de outro usuário e prospecção repetida bloqueiam. */
export function avaliarProspect(p: Prospect, carteira?: Carteira | null): AvaliacaoProspect {
  if (vazio(p.nome)) return { pode: false, rotulo: "Sem nome", motivo: "A empresa não tem nome para o cadastro.", tom: "bloqueado" };
  if (!whatsappDoProspect(p) && !emailDoProspect(p)) return { pode: false, rotulo: "Sem canal", motivo: "Não há WhatsApp nem e-mail válidos para enviar a mensagem.", tom: "bloqueado" };
  if (situacaoImpede(p.situacao_cadastral)) return { pode: false, rotulo: "Inativa na Receita", motivo: `Situação na Receita Federal: ${texto(p.situacao_cadastral)}.`, tom: "bloqueado" };
  if (!carteira) return { pode: false, rotulo: "Não conferida", motivo: "A carteira ainda não foi conferida.", tom: "bloqueado" };
  if (carteira.situacao === "outro_usuario") return { pode: false, rotulo: "De outro usuário", motivo: `Cliente já é da carteira de ${texto(carteira.responsavel) || "outro usuário"}.`, tom: "bloqueado" };
  if (carteira.prospectado_em) return { pode: false, rotulo: "Já prospectada", motivo: "Esta empresa já recebeu uma prospecção.", tom: "bloqueado" };
  if (carteira.situacao === "meu") return { pode: true, rotulo: "Já é sua", motivo: "A empresa já está na sua carteira.", tom: "aviso" };
  if (carteira.situacao === "sem_responsavel") return { pode: true, rotulo: "Sem responsável", motivo: "Já cadastrada, sem usuário responsável. Fica vinculada a você no primeiro contato.", tom: "aviso" };
  return { pode: true, rotulo: "Nova", motivo: "Será cadastrada e vinculada a você no primeiro contato.", tom: "ok" };
}

/** Canais em que a mensagem pode sair para esta empresa, entre os escolhidos. */
export function canaisDoProspect(p: Prospect, escolhidos: CanalProspeccao[]): CanalProspeccao[] {
  return escolhidos.filter((c) => (c === "whatsapp" ? !!whatsappDoProspect(p) : !!emailDoProspect(p)));
}

export const VARIAVEIS_PROSPECCAO = [
  { chave: "empresa", rotulo: "Empresa" },
  { chave: "contato", rotulo: "Contato" },
  { chave: "cidade", rotulo: "Cidade" },
  { chave: "segmento", rotulo: "Segmento" },
  { chave: "meu_nome", rotulo: "Meu nome" },
] as const;
type ChaveVariavel = (typeof VARIAVEIS_PROSPECCAO)[number]["chave"];
const PADRAO_VARIAVEL = /\{\{\s*(empresa|contato|cidade|segmento|meu_nome)\s*\}\}/gi;

export function valoresDoProspect(p: Prospect, remetente: Remetente): Record<ChaveVariavel, string> {
  const empresa = texto(p.nome_fantasia) || texto(p.nome);
  return {
    empresa,
    // Sem nome de contato, a mensagem trata a própria empresa pelo nome.
    contato: texto(p.contato_nome).split(" ")[0] || empresa,
    cidade: texto(p.cidade),
    segmento: texto(p.segmento_nome) || texto(p.cnae_descricao),
    meu_nome: texto(remetente.nome),
  };
}

export function preencherMensagem(modelo: string, p: Prospect, remetente: Remetente): string {
  const valores = valoresDoProspect(p, remetente);
  return modelo
    .replace(PADRAO_VARIAVEL, (_, chave: string) => valores[chave.toLowerCase() as ChaveVariavel] || "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/ +([,.!?;:])/g, "$1")
    .trim();
}

/** Variáveis usadas no texto que ficariam em branco para esta empresa. */
export function variaveisSemDado(modelo: string, p: Prospect, remetente: Remetente): string[] {
  const valores = valoresDoProspect(p, remetente);
  const usadas = new Set([...modelo.matchAll(PADRAO_VARIAVEL)].map((m) => m[1].toLowerCase() as ChaveVariavel));
  return [...usadas].filter((chave) => !valores[chave]);
}

export interface MensagensProspeccao { whatsapp: string; assunto: string; email: string }

export const MENSAGENS_PADRAO: MensagensProspeccao = {
  whatsapp: "Olá, {{contato}}! Aqui é {{meu_nome}}. Conheci a {{empresa}} e acredito que podemos ajudar no dia a dia de vocês. Posso enviar mais informações?",
  assunto: "Apresentação para a {{empresa}}",
  email: "Olá, {{contato}}!\n\nAqui é {{meu_nome}}. Conheci a {{empresa}} e acredito que podemos ajudar no dia a dia de vocês.\n\nSe fizer sentido, respondo por aqui com mais informações.\n\nAbraço,\n{{meu_nome}}",
};

/** Primeiro problema que impede o envio, ou null quando as mensagens estão prontas. */
export function validarMensagens(canais: CanalProspeccao[], m: MensagensProspeccao): string | null {
  if (canais.length === 0) return "Escolha ao menos um canal: WhatsApp ou e-mail.";
  if (canais.includes("whatsapp") && vazio(m.whatsapp)) return "Escreva a mensagem do WhatsApp.";
  if (canais.includes("email") && vazio(m.assunto)) return "Escreva o assunto do e-mail.";
  if (canais.includes("email") && vazio(m.email)) return "Escreva o texto do e-mail.";
  return null;
}

export function pausaWhatsapp(aleatorio: () => number = Math.random): number {
  return Math.round(PAUSA_WHATSAPP_MS.min + aleatorio() * (PAUSA_WHATSAPP_MS.max - PAUSA_WHATSAPP_MS.min));
}

/** Resultado de um prospect a partir dos canais tentados: só conta como contato feito se algum canal aceitou. */
export function resultadoDoEnvio(tentativas: { canal: CanalProspeccao; ok: boolean; erro?: string }[]): { canais: CanalProspeccao[]; erro: string | null } {
  const canais = tentativas.filter((t) => t.ok).map((t) => t.canal);
  const falhas = tentativas.filter((t) => !t.ok).map((t) => `${t.canal === "whatsapp" ? "WhatsApp" : "E-mail"}: ${t.erro || "não enviado"}`);
  return { canais, erro: falhas.length ? falhas.join(" · ") : null };
}

/** Remetentes da caixa de entrada (endereço + data mais recente) para reconhecer quem respondeu por e-mail. */
export function remetentesRecebidos(emails: { from_email?: string | null; folder?: string | null; date?: string | null; created_at?: string | null }[]): { email: string; data: string | null }[] {
  const ultimos = new Map<string, string | null>();
  for (const e of emails) {
    if (e.folder && e.folder !== "inbox") continue;
    const bruto = String(e.from_email || "").toLowerCase();
    const endereco = emailValido(bruto.match(/<([^>]+)>/)?.[1] || bruto);
    if (!endereco) continue;
    const data = e.date || e.created_at || null;
    const atual = ultimos.get(endereco);
    if (!ultimos.has(endereco) || (data && (!atual || new Date(data).getTime() > new Date(atual).getTime()))) ultimos.set(endereco, data);
  }
  return [...ultimos].map(([email, data]) => ({ email, data }));
}
