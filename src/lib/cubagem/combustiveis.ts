import { supabase } from "@/integrations/supabase/client";

/** Combustível do cadastro da empresa; `codigo` é o que fica gravado nos veículos e nos custos. */
export interface Combustivel {
  id: string;
  codigo: string;
  nome: string;
  preco: number;
}

export const COMBUSTIVEL_PADRAO = "diesel";

/** Nomes dos combustíveis que o sistema sempre ofereceu, usados só quando o cadastro ainda não foi lido. */
const ROTULOS_CONHECIDOS: Record<string, string> = {
  diesel: "Diesel", gasolina: "Gasolina", etanol: "Etanol", flex: "Flex", gnv: "GNV", eletrico: "Elétrico", hibrido: "Híbrido",
};

const semAcento = (texto: string) => texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Código gravado a partir do nome ("Diesel S10" → "diesel_s10"), sem repetir um código já usado. */
export function codigoDoCombustivel(nome: string, existentes: readonly string[] = []): string {
  const base = semAcento(nome).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 50) || "combustivel";
  if (!existentes.includes(base)) return base;
  let n = 2;
  while (existentes.includes(`${base}_${n}`)) n++;
  return `${base}_${n}`;
}

const mesmoNome = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Motivo para recusar o nome de um combustível, ou null quando ele pode ser salvo. */
export function erroNomeCombustivel(nome: string, lista: readonly Combustivel[], idAtual?: string): string | null {
  const limpo = nome.trim();
  if (!limpo) return "Informe o nome do combustível";
  if (limpo.length > 60) return "O nome do combustível pode ter até 60 letras";
  if (lista.some(c => c.id !== idAtual && mesmoNome(c.nome, limpo))) return "Já existe um combustível com este nome";
  return null;
}

/** O veículo da frota precisa ter o tipo de combustível escolhido; devolve o aviso quando falta. */
export function erroCombustivelObrigatorio(codigo: string | null | undefined): string | null {
  return codigo && codigo.trim() ? null : "Selecione o tipo de combustível do veículo";
}

/** Preço do litro (ou kWh) do combustível no cadastro; 0 quando ele não está cadastrado. */
export function precoDoCombustivel(lista: readonly Combustivel[] | null | undefined, codigo: string | null | undefined): number {
  const achado = lista?.find(c => c.codigo === (codigo || COMBUSTIVEL_PADRAO));
  return Number(achado?.preco) || 0;
}

/** Nome do combustível para mostrar na tela; sem cadastro correspondente usa o nome conhecido ou o próprio código. */
export function rotuloCombustivel(codigo: string | null | undefined, lista?: readonly Combustivel[] | null): string {
  const valor = codigo || COMBUSTIVEL_PADRAO;
  return lista?.find(c => c.codigo === valor)?.nome ?? ROTULOS_CONHECIDOS[valor] ?? valor;
}

/**
 * Opções de um seletor de combustível: o cadastro e, se o valor já gravado não estiver mais nele,
 * esse valor também, para o campo nunca aparecer vazio nem trocar o combustível sem o usuário pedir.
 */
export function opcoesCombustivel(lista: readonly Combustivel[], atual?: string | null): { valor: string; rotulo: string }[] {
  const opcoes = lista.map(c => ({ valor: c.codigo, rotulo: c.nome }));
  if (atual && !opcoes.some(o => o.valor === atual)) opcoes.push({ valor: atual, rotulo: `${rotuloCombustivel(atual)} (fora do cadastro)` });
  return opcoes;
}

/** Lê o cadastro de combustíveis da empresa, em ordem de nome. */
export async function buscarCombustiveis(estabelecimentoId: string): Promise<Combustivel[]> {
  const { data, error } = await supabase
    .from("combustiveis")
    .select("id,codigo,nome,preco")
    .eq("estabelecimento_id", estabelecimentoId)
    .order("nome");
  if (error) throw error;
  return (data ?? []).map(c => ({ id: c.id, codigo: c.codigo, nome: c.nome, preco: Number(c.preco) || 0 }));
}
