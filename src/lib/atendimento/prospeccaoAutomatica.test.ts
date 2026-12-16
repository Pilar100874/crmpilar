import { describe, expect, it } from "vitest";
import {
  aprimorarProspect, avaliarProspect, canaisDoProspect, digitosWhatsapp, preencherMensagem, resultadoDoEnvio,
  remetentesRecebidos, validarMensagens, variaveisSemDado, whatsappDoProspect, MENSAGENS_PADRAO, type Prospect,
} from "./prospeccaoAutomatica";

const base: Prospect = { id: "p1", nome: "Padaria Sol Ltda", nome_fantasia: "Padaria Sol", whatsapp: "(11) 98888-7777", email: "contato@padariasol.com.br", cidade: "Embu" };
const eu = { nome: "Marcos" };

describe("carteira na prospecção automática", () => {
  it("cliente de outro usuário não recebe a prospecção", () => {
    const a = avaliarProspect(base, { situacao: "outro_usuario", responsavel: "Ana" });
    expect(a.pode).toBe(false);
    expect(a.motivo).toContain("Ana");
  });
  it("empresa nova e empresa sem responsável podem ser prospectadas", () => {
    expect(avaliarProspect(base, { situacao: "novo" }).pode).toBe(true);
    expect(avaliarProspect(base, { situacao: "sem_responsavel" }).pode).toBe(true);
  });
  it("empresa que já recebeu prospecção não recebe de novo", () => {
    expect(avaliarProspect(base, { situacao: "meu", prospectado_em: "2026-12-01T10:00:00Z" }).pode).toBe(false);
  });
  it("sem conferência de carteira não libera o envio", () => {
    expect(avaliarProspect(base, null).pode).toBe(false);
  });
  it("sem WhatsApp e sem e-mail não há como contatar", () => {
    expect(avaliarProspect({ ...base, whatsapp: null, email: null }, { situacao: "novo" }).pode).toBe(false);
  });
  it("empresa baixada na Receita fica bloqueada", () => {
    expect(avaliarProspect({ ...base, situacao_cadastral: "BAIXADA" }, { situacao: "novo" }).pode).toBe(false);
  });
});

describe("dados aprimorados pela Receita Federal", () => {
  it("preenche só o que falta e a situação oficial prevalece", () => {
    const { prospect, aprimorados } = aprimorarProspect({ ...base, cidade: null, situacao_cadastral: "ATIVA" }, {
      razaoSocial: "Outra Razão", cidade: "Embu das Artes", uf: "SP", situacaoCadastral: "INAPTA", cnaePrincipal: { codigo: "1091102", descricao: "Padaria" },
    });
    expect(prospect.nome).toBe("Padaria Sol Ltda");
    expect(prospect.cidade).toBe("Embu das Artes");
    expect(prospect.situacao_cadastral).toBe("INAPTA");
    expect(aprimorados).toEqual(expect.arrayContaining(["cidade", "estado", "cnae_descricao", "situacao_cadastral"]));
  });
  it("usa o e-mail da Receita quando a busca não trouxe", () => {
    expect(aprimorarProspect({ ...base, email: null }, { email: "FISCAL@sol.com.br" }).prospect.email).toBe("fiscal@sol.com.br");
  });
});

describe("canais e mensagem personalizada", () => {
  it("normaliza o WhatsApp com 55 e recusa número incompleto", () => {
    expect(digitosWhatsapp("+55 (11) 98888-7777")).toBe("5511988887777");
    expect(digitosWhatsapp("98888-7777")).toBeNull();
  });
  it("telefone fixo do cadastro não vira WhatsApp, celular vira", () => {
    expect(whatsappDoProspect({ ...base, whatsapp: null, telefone: "(11) 4704-1234" })).toBeNull();
    expect(whatsappDoProspect({ ...base, whatsapp: null, telefone: "(11) 97777-1234" })).toBe("5511977771234");
  });
  it("só usa os canais que a empresa tem", () => {
    expect(canaisDoProspect({ ...base, email: null }, ["whatsapp", "email"])).toEqual(["whatsapp"]);
  });
  it("troca as variáveis e trata a empresa pelo nome quando não há contato", () => {
    expect(preencherMensagem("Olá, {{contato}}! Sou {{meu_nome}}, de {{cidade}}.", base, eu)).toBe("Olá, Padaria Sol! Sou Marcos, de Embu.");
    expect(preencherMensagem("Olá, {{contato}}!", { ...base, contato_nome: "João Silva" }, eu)).toBe("Olá, João!");
  });
  it("aponta a variável sem dado para a empresa", () => {
    expect(variaveisSemDado("Vocês de {{segmento}} em {{cidade}}", base, eu)).toEqual(["segmento"]);
  });
  it("exige mensagem de cada canal escolhido", () => {
    expect(validarMensagens([], MENSAGENS_PADRAO)).not.toBeNull();
    expect(validarMensagens(["email"], { ...MENSAGENS_PADRAO, assunto: " " })).toContain("assunto");
    expect(validarMensagens(["whatsapp", "email"], MENSAGENS_PADRAO)).toBeNull();
  });
  it("só conta como contato feito quando algum canal aceitou a mensagem", () => {
    expect(resultadoDoEnvio([{ canal: "whatsapp", ok: false, erro: "número inválido" }, { canal: "email", ok: true }])).toEqual({ canais: ["email"], erro: "WhatsApp: número inválido" });
    expect(resultadoDoEnvio([{ canal: "whatsapp", ok: false }]).canais).toEqual([]);
  });
});

describe("resposta por e-mail", () => {
  it("lê o endereço do remetente, ignora enviados e fica com a data mais recente", () => {
    expect(remetentesRecebidos([
      { from_email: "João <Joao@Sol.com.br>", folder: "inbox", date: "2026-12-10T10:00:00Z" },
      { from_email: "joao@sol.com.br", folder: "inbox", date: "2026-12-12T10:00:00Z" },
      { from_email: "eu@pilar.com.br", folder: "sent", date: "2026-12-13T10:00:00Z" },
    ])).toEqual([{ email: "joao@sol.com.br", data: "2026-12-12T10:00:00Z" }]);
  });
});
