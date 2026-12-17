import { codigoLocalizacao, ehVagaChao, enderecoExibido, nivelExibido, numeroRua, type ComPlanta, type LocalizacaoEstoque } from "./localizacoes";
import type { VinculoWMS } from "./referenciasProdutos";

/** How much of the warehouse one QR label (or reading) covers. */
export type EscopoLeitura = "setor" | "rua" | "coluna" | "nivel" | "posicao";
export const ESCOPOS_LEITURA: { id: EscopoLeitura; nome: string }[] = [
  { id: "posicao", nome: "Posição" }, { id: "nivel", nome: "Nível" }, { id: "coluna", nome: "Coluna" }, { id: "rua", nome: "Linha" }, { id: "setor", nome: "Depósito" },
];
/** A rack target narrows by rua > modulo (coluna) > nivel > posicao; a floor slot is `chao`. */
export interface AlvoLeitura { setorId: string; /** A whole line as shown to people (the lines the user formed in the editor); `rua` alone is the legacy creation line. */ linha?: number; rua?: number; modulo?: number; nivel?: number; posicao?: number; chao?: number }

const PARAMETRO = "ler";
const inteiro = (texto: string | undefined) => { const n = Number(texto); return texto && Number.isInteger(n) && n > 0 ? n : undefined; };
const dois = (n: number) => String(n).padStart(2, "0");

/** Compact label payload: `setor[.rua[.modulo[.nivel[.posicao]]]]` or `setor.c.posicao` for a floor slot. */
export function codificarLeitura(a: AlvoLeitura) {
  if (a.chao) return `${a.setorId}.c.${a.chao}`;
  if (a.linha) return `${a.setorId}.l.${a.linha}`;
  const partes: (string | number)[] = [a.setorId];
  for (const parte of [a.rua, a.modulo, a.nivel, a.posicao]) { if (!parte) break; partes.push(parte); }
  return partes.join(".");
}
export function urlLeitura(origem: string, a: AlvoLeitura) {
  return `${origem.replace(/\/$/, "")}/estoque/localizacoes?${PARAMETRO}=${codificarLeitura(a)}`;
}
/** Accepts what the camera read: the label link or just its payload. */
export function decodificarLeitura(texto: string): AlvoLeitura | null {
  let carga = texto.trim();
  if (!carga) return null;
  const marca = carga.indexOf(`${PARAMETRO}=`);
  if (marca >= 0) carga = decodeURIComponent(carga.slice(marca + PARAMETRO.length + 1).split(/[&#]/)[0]);
  const [setorId, ...resto] = carga.split(".");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(setorId)) return null;
  if (resto[0] === "c") { const chao = inteiro(resto[1]); return chao && resto.length === 2 ? { setorId, chao } : null; }
  if (resto[0] === "l") { const linha = inteiro(resto[1]); return linha && resto.length === 2 ? { setorId, linha } : null; }
  if (resto.length > 4) return null;
  const numeros = resto.map(inteiro);
  if (numeros.some(n => !n)) return null;
  const [rua, modulo, nivel, posicao] = numeros;
  return { setorId, rua, modulo, nivel, posicao };
}
export function escopoDoAlvo(a: AlvoLeitura): EscopoLeitura {
  if (a.chao || a.posicao) return "posicao";
  return a.nivel ? "nivel" : a.modulo ? "coluna" : a.rua || a.linha ? "rua" : "setor";
}
/** Scopes the reader can switch to from what was read: the label's own scope and every wider one. */
export function escoposDisponiveis(a: AlvoLeitura): EscopoLeitura[] {
  if (a.chao) return ["posicao", "setor"];
  const ordem: EscopoLeitura[] = ["posicao", "nivel", "coluna", "rua", "setor"];
  return ordem.slice(ordem.indexOf(escopoDoAlvo(a)));
}
/** The same reading seen at a wider scope; never narrower than what the label holds. */
export function ampliarAlvo(a: AlvoLeitura, escopo: EscopoLeitura, c?: ComPlanta): AlvoLeitura {
  if (!escoposDisponiveis(a).includes(escopo)) return a;
  if (a.chao) return escopo === "setor" ? { setorId: a.setorId } : a;
  if (a.linha) return escopo === "setor" ? { setorId: a.setorId } : a;
  // The street of a rack is the line it is shown in, which the user may have formed from racks of several creation lines.
  if (escopo === "rua" && a.rua && a.modulo) return { setorId: a.setorId, linha: enderecoExibido(c, a.rua, a.modulo).linha };
  return {
    setorId: a.setorId,
    rua: escopo === "setor" ? undefined : a.rua,
    modulo: ["setor", "rua"].includes(escopo) ? undefined : a.modulo,
    nivel: ["posicao", "nivel"].includes(escopo) ? a.nivel : undefined,
    posicao: escopo === "posicao" ? a.posicao : undefined,
  };
}
export function enderecosDoAlvo<T extends LocalizacaoEstoque>(a: AlvoLeitura, locais: T[], c?: ComPlanta): T[] {
  return locais.filter(l => {
    if (l.setor_id !== a.setorId) return false;
    if (a.chao) return ehVagaChao(l) && l.posicao === a.chao;
    if (a.linha) return !ehVagaChao(l) && enderecoExibido(c, l.rua, l.modulo).linha === a.linha;
    if (!a.rua) return true;
    if (ehVagaChao(l)) return false;
    return l.rua === a.rua && (!a.modulo || l.modulo === a.modulo) && (!a.nivel || l.nivel === a.nivel) && (!a.posicao || l.posicao === a.posicao);
  });
}
/** `c` is the plan of the target sector: with it the label follows the sequence defined in the editor. */
export function rotuloAlvo(a: AlvoLeitura, nomeSetor = "Depósito", c?: ComPlanta) {
  const e = a.rua ? enderecoExibido(c, a.rua, a.modulo ?? 1) : { linha: a.linha ?? 0, modulo: 0 }, linha = e.linha;
  if (a.chao) return codigoLocalizacao({ rua: 1, modulo: 1, nivel: 1, posicao: a.chao, temporaria: a.chao < 2001 }, c);
  if (a.linha) return `Linha ${dois(a.linha)}`;
  if (!a.rua) return `Depósito ${nomeSetor}`;
  if (!a.modulo) return `Linha ${dois(linha)}`;
  const base = `R${dois(c?.tipo_armazenagem === "chao" ? linha : numeroRua(c, linha))}-L${dois(linha)}-M${dois(e.modulo)}`;
  if (!a.nivel) return base;
  if (!a.posicao) return `${base}-N${dois(nivelExibido(c, a.rua, a.modulo, a.nivel))}`;
  return codigoLocalizacao({ rua: a.rua, modulo: a.modulo, nivel: a.nivel, posicao: a.posicao, temporaria: false }, c);
}

export interface ItemLido { produto_id: string; nome: string; codigo: string; unidade: string; quantidade: number | null }
export interface ResumoLeitura {
  /** Occupied addresses inside the scope, with what each one holds. */
  enderecos: { id: string; codigo: string; itens: ItemLido[] }[];
  /** One line per product with the sum over the whole scope; links without quantity are counted apart. */
  produtos: (Omit<ItemLido, "quantidade"> & { total: number; semQuantidade: number; enderecos: number })[];
  vazios: number;
}
export function resumoLeitura(enderecos: LocalizacaoEstoque[], vinculos: VinculoWMS[], c?: ComPlanta): ResumoLeitura {
  const produtos = new Map<string, ResumoLeitura["produtos"][number]>();
  const ocupados: ResumoLeitura["enderecos"] = [];
  for (const local of enderecos) {
    const itens = vinculos.filter(v => v.localizacao_id === local.id).map(v => ({
      produto_id: v.produto_id, nome: v.produtos?.nome || "Produto indisponível", codigo: v.produtos?.codigo || "",
      unidade: v.produtos?.unidade || "", quantidade: v.quantidade == null || v.quantidade <= 0 ? null : Number(v.quantidade),
    }));
    if (!itens.length) continue;
    ocupados.push({ id: local.id, codigo: codigoLocalizacao(local, c), itens });
    for (const item of itens) {
      const atual = produtos.get(item.produto_id) ?? { produto_id: item.produto_id, nome: item.nome, codigo: item.codigo, unidade: item.unidade, total: 0, semQuantidade: 0, enderecos: 0 };
      atual.enderecos += 1;
      if (item.quantidade == null) atual.semQuantidade += 1; else atual.total += item.quantidade;
      produtos.set(item.produto_id, atual);
    }
  }
  ocupados.sort((a, b) => a.codigo.localeCompare(b.codigo, "pt-BR", { numeric: true }));
  return { enderecos: ocupados, produtos: [...produtos.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")), vazios: enderecos.length - ocupados.length };
}

/** Labels to print for a sector, one per position, column, street or the sector itself. */
export type TipoEtiqueta = "posicao" | "coluna" | "rua" | "setor";
export interface EtiquetaEndereco { titulo: string; detalhe: string; alvo: AlvoLeitura }
export function etiquetasDoSetor(setorId: string, nomeSetor: string, locais: LocalizacaoEstoque[], tipo: TipoEtiqueta, filtro: { rua?: number; modulo?: number } = {}, c?: ComPlanta): EtiquetaEndereco[] {
  if (tipo === "setor") return [{ titulo: nomeSetor, detalhe: "Depósito inteiro", alvo: { setorId } }];
  const vistos = new Map<string, EtiquetaEndereco>();
  for (const l of locais) {
    const chao = ehVagaChao(l);
    if (chao && (tipo !== "posicao" || filtro.rua || filtro.modulo)) continue;
    const e = enderecoExibido(c, l.rua, l.modulo);
    // The filter picks what people read on the racks: the shown line and its position.
    if (!chao && ((filtro.rua && e.linha !== filtro.rua) || (filtro.modulo && e.modulo !== filtro.modulo))) continue;
    const alvo: AlvoLeitura = chao ? { setorId, chao: l.posicao }
      : tipo === "rua" ? { setorId, linha: e.linha }
      : tipo === "coluna" ? { setorId, rua: l.rua, modulo: l.modulo }
      : { setorId, rua: l.rua, modulo: l.modulo, nivel: l.nivel, posicao: l.posicao };
    const chave = codificarLeitura(alvo);
    if (!vistos.has(chave)) vistos.set(chave, { titulo: rotuloAlvo(alvo, nomeSetor, c), detalhe: `${nomeSetor} · ${chao ? "Vaga no chão" : tipo === "rua" ? "Linha inteira" : tipo === "coluna" ? "Coluna inteira" : "Posição"}`, alvo });
  }
  return [...vistos.values()].sort((a, b) => Number(!!a.alvo.chao) - Number(!!b.alvo.chao) || a.titulo.localeCompare(b.titulo, "pt-BR", { numeric: true }));
}
