// Leituras e envios da prospecção automática. As decisões (carteira, canais, mensagem) vêm
// de prospeccaoAutomatica.ts; o cadastro, o vínculo e a tarefa na resposta ficam no banco.
import { supabase } from "@/integrations/supabase/client";
import { getEstabelecimentoId, getUserIdFromAuth } from "@/lib/estabelecimentoUtils";
import { buscarCNPJ } from "@/lib/cadastros/cnpjService";
import { buscarCEP } from "@/lib/cadastros/cepService";
import { maskWhatsApp } from "@/lib/masks";
import { escaparHtmlEmail } from "@/components/envio-massa/emailMensagem";
import {
  aprimorarProspect, canaisDoProspect, emailDoProspect, preencherMensagem, resultadoDoEnvio, whatsappDoProspect,
  type CanalProspeccao, type Carteira, type MensagensProspeccao, type Prospect, type Remetente,
} from "./prospeccaoAutomatica";

export interface ProspectConferido { prospect: Prospect; aprimorados: string[]; carteira: Carteira | null }
export interface RemetenteProspeccao extends Remetente { estabelecimentoId: string; whatsappNumeroId: string | null }

const CAMPOS = "id,nome,nome_fantasia,cnpj,email,telefone,whatsapp,site,endereco,bairro,cidade,estado,cep,cnae_principal,cnae_descricao,segmento_nome,descricao,contato_nome,contato_cargo,contato_email,contato_telefone,porte,situacao_cadastral,data_fundacao";

/** Empresas encontradas na prospecção que ainda não viraram cadastro. */
export async function carregarProspects(): Promise<Prospect[]> {
  const { data, error } = await supabase.from("prospeccao_empresas").select(CAMPOS).is("empresa_id", null).order("created_at", { ascending: false }).order("id").limit(500);
  if (error) throw new Error("Não foi possível carregar as empresas prospectadas");
  return (data ?? []) as unknown as Prospect[];
}

export async function carregarRemetente(): Promise<RemetenteProspeccao> {
  const [usuarioId, estabelecimentoId] = await Promise.all([getUserIdFromAuth(), getEstabelecimentoId()]);
  if (!usuarioId || !estabelecimentoId) throw new Error("Usuário não identificado. Entre novamente.");
  const { data } = await supabase.from("usuarios").select("nome, whatsapp_numero_id").eq("id", usuarioId).maybeSingle();
  return { nome: data?.nome || "", estabelecimentoId, whatsappNumeroId: (data as any)?.whatsapp_numero_id ?? null };
}

/** Aprimora cada empresa com a Receita Federal e o CEP e confere a carteira; não grava nada. */
export async function aprimorarEConferir(prospects: Prospect[], aoAvancar?: (feitos: number) => void): Promise<ProspectConferido[]> {
  const itens: ProspectConferido[] = [];
  for (const p of prospects) {
    const cnpj = (p.cnpj || "").replace(/\D/g, "");
    const receita = cnpj.length === 14 ? await buscarCNPJ(cnpj).catch(() => null) : null;
    let { prospect, aprimorados } = aprimorarProspect(p, receita);
    if (prospect.cep && (!prospect.endereco || !prospect.cidade || !prospect.estado || !prospect.bairro)) {
      const cep = await buscarCEP(prospect.cep).catch(() => null);
      const comCep = aprimorarProspect(prospect, null, cep);
      prospect = comCep.prospect;
      aprimorados = [...aprimorados, ...comCep.aprimorados];
    }
    itens.push({ prospect, aprimorados, carteira: null });
    aoAvancar?.(itens.length);
  }
  const { data, error } = await supabase.rpc("prospeccao_conferir_carteira", {
    p_itens: itens.map(({ prospect }) => ({ chave: prospect.id, cnpj: prospect.cnpj || "", email: emailDoProspect(prospect) || "", whatsapp: whatsappDoProspect(prospect) || "" })),
  });
  if (error) throw new Error("Não foi possível conferir a carteira dos clientes");
  const porChave = new Map<string, Carteira>(((data as any[]) ?? []).map((c) => [c.chave, c as Carteira]));
  return itens.map((i) => ({ ...i, carteira: porChave.get(i.prospect.id) ?? null }));
}

async function enviarWhatsapp(numero: string, texto: string, customerId: string, remetente: RemetenteProspeccao) {
  const { data, error } = await supabase.functions.invoke("send-agent-message", {
    body: { estabelecimento_id: remetente.estabelecimentoId, telefone: numero, text: texto, mensagem: texto, canal: "whatsapp", whatsappNumeroId: remetente.whatsappNumeroId || undefined, origem: "prospeccao" },
  });
  if (error || data?.success === false) throw new Error(data?.invalid_number ? "número sem WhatsApp" : data?.reason || data?.error || "o WhatsApp não confirmou o envio");
  // A mensagem enviada entra no histórico da conversa; falhar aqui não desfaz o envio.
  const { data: conversa } = await supabase.from("conversations").select("id").eq("customer_id", customerId).eq("canal", "whatsapp").order("updated_at", { ascending: false }).limit(1).maybeSingle();
  if (conversa?.id) await supabase.from("messages").insert({ conversation_id: conversa.id, sender: "agent", text: texto, attachments: [], payload: { origem: "prospeccao" } });
}

async function enviarEmail(para: string, assunto: string, corpo: string, remetente: RemetenteProspeccao) {
  const { data: configuracoes, error: configError } = await supabase.from("email_oauth_config").select("provider, enabled").eq("estabelecimento_id", remetente.estabelecimentoId);
  if (configError) throw new Error("não foi possível consultar a configuração de e-mail");
  const funcao = configuracoes?.some((c) => c.provider === "google" && c.enabled) ? "gmail-send-email" : "send-email-smtp";
  const html = `<p>${escaparHtmlEmail(corpo).replace(/\n/g, "<br>")}</p>`;
  const { data, error } = await supabase.functions.invoke(funcao, { body: { to: para, subject: assunto.replace(/[\r\n]/g, " ").trim(), body: corpo, html } });
  if (error || data?.success !== true) throw new Error(data?.error || "o serviço de e-mail não confirmou o envio");
}

export interface ResultadoProspeccao { canais: CanalProspeccao[]; erro: string | null }

/**
 * Primeiro contato de uma empresa: cadastra, envia pelos canais escolhidos e só então vincula a
 * quem enviou. Nenhuma tarefa é criada aqui; ela nasce quando o cliente responder.
 */
export async function enviarProspeccao(p: Prospect, canaisEscolhidos: CanalProspeccao[], mensagens: MensagensProspeccao, remetente: RemetenteProspeccao): Promise<ResultadoProspeccao> {
  const canais = canaisDoProspect(p, canaisEscolhidos);
  if (canais.length === 0) throw new Error("Empresa sem os canais escolhidos");
  const whatsapp = whatsappDoProspect(p);
  const { data: preparado, error } = await supabase.rpc("prospeccao_preparar_contato", {
    p: { ...p, prospeccao_empresa_id: p.id, email: emailDoProspect(p) || "", whatsapp: whatsapp ? maskWhatsApp(whatsapp) : "" } as any,
  });
  if (error || !preparado) throw new Error(error?.message || "Não foi possível cadastrar a empresa");
  const { contato_id, customer_id } = preparado as { contato_id: string; customer_id: string };

  const textoWhats = preencherMensagem(mensagens.whatsapp, p, remetente);
  const assunto = preencherMensagem(mensagens.assunto, p, remetente);
  const textoEmail = preencherMensagem(mensagens.email, p, remetente);
  const tentativas: { canal: CanalProspeccao; ok: boolean; erro?: string }[] = [];
  for (const canal of canais) {
    try {
      if (canal === "whatsapp") await enviarWhatsapp(whatsapp!, textoWhats, customer_id, remetente);
      else await enviarEmail(emailDoProspect(p)!, assunto, textoEmail, remetente);
      tentativas.push({ canal, ok: true });
    } catch (e) {
      tentativas.push({ canal, ok: false, erro: e instanceof Error ? e.message : "não enviado" });
    }
  }
  const resultado = resultadoDoEnvio(tentativas);
  const { error: erroConcluir } = await supabase.rpc("prospeccao_concluir_contato", {
    p_contato: contato_id, p_canais: resultado.canais,
    p_assunto: resultado.canais.includes("email") ? assunto : null,
    p_mensagem: resultado.canais.includes("whatsapp") ? textoWhats : textoEmail,
    p_erro: resultado.erro,
  } as any);
  if (erroConcluir && resultado.canais.length > 0) return { canais: resultado.canais, erro: "Mensagem enviada, mas o vínculo com você não foi gravado. Não reenvie; vincule o cliente no cadastro." };
  return resultado;
}

/** Respostas por e-mail só são vistas ao ler a caixa de entrada: cria a tarefa de quem respondeu. */
export async function registrarRespostasEmail(recebidos: { email: string; data?: string | null }[]): Promise<number> {
  if (recebidos.length === 0) return 0;
  const { data, error } = await supabase.rpc("prospeccao_registrar_respostas_email", { p_emails: recebidos.slice(0, 500) as any });
  return error ? 0 : Number(data) || 0;
}
