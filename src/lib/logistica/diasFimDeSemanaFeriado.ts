/**
 * Regras puras do relatório de uso de veículos em finais de semana e feriados:
 * quais dias entram no relatório e como os km de cada dia são somados.
 * Datas circulam como texto 'yyyy-MM-dd' (dia de Brasília) para não depender do fuso do navegador.
 */

export type TipoDia = 'sabado' | 'domingo' | 'feriado';

export interface Feriado {
  data: string;
  nome: string;
  /** Ponto facultativo (Carnaval, Corpus Christi): só entra quando o usuário pede. */
  facultativo?: boolean;
}

export interface DiaRelatorio {
  data: string;
  tipo: TipoDia;
  /** "Sábado", "Domingo" ou o nome do feriado. */
  nome: string;
}

/** Dias com menos km que isso são oscilação do GPS com o veículo parado e não entram. */
export const KM_MINIMO_DIA = 1;

export const MAX_MESES_RELATORIO = 12;

const p2 = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;
const utc = (ano: number, mes: number, dia: number) => new Date(Date.UTC(ano, mes - 1, dia));
const somarDias = (d: Date, dias: number) => new Date(d.getTime() + dias * 86400000);

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher). */
export function pascoa(ano: number): string {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return iso(utc(ano, mes, dia));
}

/** Feriados nacionais do ano, mais os pontos facultativos marcados como tal. */
export function feriadosNacionais(ano: number): Feriado[] {
  const [a, m, d] = pascoa(ano).split('-').map(Number);
  const dPascoa = utc(a, m, d);
  const fixo = (mes: number, dia: number, nome: string): Feriado => ({ data: iso(utc(ano, mes, dia)), nome });
  return [
    fixo(1, 1, 'Confraternização Universal'),
    { data: iso(somarDias(dPascoa, -48)), nome: 'Carnaval', facultativo: true },
    { data: iso(somarDias(dPascoa, -47)), nome: 'Carnaval', facultativo: true },
    { data: iso(somarDias(dPascoa, -2)), nome: 'Sexta-feira Santa' },
    fixo(4, 21, 'Tiradentes'),
    fixo(5, 1, 'Dia do Trabalho'),
    { data: iso(somarDias(dPascoa, 60)), nome: 'Corpus Christi', facultativo: true },
    fixo(9, 7, 'Independência do Brasil'),
    fixo(10, 12, 'Nossa Senhora Aparecida'),
    fixo(11, 2, 'Finados'),
    fixo(11, 15, 'Proclamação da República'),
    fixo(11, 20, 'Consciência Negra'),
    fixo(12, 25, 'Natal'),
  ];
}

const MES_VALIDO = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Quantos meses o período cobre (0 quando inválido ou invertido). */
export function mesesNoPeriodo(mesInicio: string, mesFim: string): number {
  if (!MES_VALIDO.test(mesInicio) || !MES_VALIDO.test(mesFim)) return 0;
  const [ai, mi] = mesInicio.split('-').map(Number);
  const [af, mf] = mesFim.split('-').map(Number);
  const n = (af - ai) * 12 + (mf - mi) + 1;
  return n > 0 ? n : 0;
}

/** Motivo pelo qual o período não pode ser usado, ou null quando está certo. */
export function erroDoPeriodo(mesInicio: string, mesFim: string): string | null {
  if (!MES_VALIDO.test(mesInicio) || !MES_VALIDO.test(mesFim)) return 'Informe o mês inicial e o mês final.';
  const n = mesesNoPeriodo(mesInicio, mesFim);
  if (n === 0) return 'O mês final precisa ser igual ou posterior ao mês inicial.';
  if (n > MAX_MESES_RELATORIO) return `Escolha no máximo ${MAX_MESES_RELATORIO} meses por relatório.`;
  return null;
}

/** Instantes (horário de Brasília) que delimitam o período: início incluído, fim excluído. */
export function limitesDoPeriodo(mesInicio: string, mesFim: string): { inicioIso: string; fimIso: string } {
  const [af, mf] = mesFim.split('-').map(Number);
  const prox = utc(mf === 12 ? af + 1 : af, mf === 12 ? 1 : mf + 1, 1);
  return {
    inicioIso: `${mesInicio}-01T00:00:00-03:00`,
    fimIso: `${iso(prox)}T00:00:00-03:00`,
  };
}

/**
 * Sábados, domingos e feriados do período, em ordem de data.
 * Um feriado que cai no fim de semana aparece uma vez só, como feriado.
 */
export function diasConsiderados(opts: {
  mesInicio: string;
  mesFim: string;
  feriadosCadastrados?: Array<{ data: string; nome: string }>;
  incluirFacultativos?: boolean;
}): DiaRelatorio[] {
  if (mesesNoPeriodo(opts.mesInicio, opts.mesFim) === 0) return [];
  const [ai, mi] = opts.mesInicio.split('-').map(Number);
  const [af, mf] = opts.mesFim.split('-').map(Number);
  const inicio = utc(ai, mi, 1);
  const fim = utc(mf === 12 ? af + 1 : af, mf === 12 ? 1 : mf + 1, 1);

  const feriados = new Map<string, string>();
  for (let ano = ai; ano <= af; ano++) {
    for (const f of feriadosNacionais(ano)) {
      if (f.facultativo && !opts.incluirFacultativos) continue;
      feriados.set(f.data, f.nome);
    }
  }
  // Os feriados cadastrados pela empresa (municipais, estaduais) prevalecem no nome.
  for (const f of opts.feriadosCadastrados ?? []) {
    if (f?.data) feriados.set(String(f.data).slice(0, 10), f.nome || 'Feriado');
  }

  const dias: DiaRelatorio[] = [];
  for (let d = inicio; d < fim; d = somarDias(d, 1)) {
    const data = iso(d);
    const semana = d.getUTCDay();
    const feriado = feriados.get(data);
    if (feriado) dias.push({ data, tipo: 'feriado', nome: feriado });
    else if (semana === 6) dias.push({ data, tipo: 'sabado', nome: 'Sábado' });
    else if (semana === 0) dias.push({ data, tipo: 'domingo', nome: 'Domingo' });
  }
  return dias;
}

export interface UsoDia {
  veiculoId: string;
  data: string;
  km: number;
}

export interface ResumoUso {
  kmSabado: number;
  kmDomingo: number;
  kmFeriado: number;
  kmTotal: number;
  diasComUso: number;
}

export const resumoVazio = (): ResumoUso => ({ kmSabado: 0, kmDomingo: 0, kmFeriado: 0, kmTotal: 0, diasComUso: 0 });

const arred = (n: number) => Math.round(n * 10) / 10;

/** Um dia só conta como uso quando o veículo rodou pelo menos o mínimo. */
export const diaComUso = (km: number) => Number(km) >= KM_MINIMO_DIA;

/** Soma os km de um conjunto de dias, separando sábado, domingo e feriado. */
export function resumirUso(usos: UsoDia[], dias: DiaRelatorio[]): ResumoUso {
  const tipoPorData = new Map(dias.map((d) => [d.data, d.tipo]));
  const r = resumoVazio();
  for (const u of usos) {
    const tipo = tipoPorData.get(u.data);
    if (!tipo || !diaComUso(u.km)) continue;
    if (tipo === 'sabado') r.kmSabado += u.km;
    else if (tipo === 'domingo') r.kmDomingo += u.km;
    else r.kmFeriado += u.km;
    r.kmTotal += u.km;
    r.diasComUso += 1;
  }
  return {
    kmSabado: arred(r.kmSabado),
    kmDomingo: arred(r.kmDomingo),
    kmFeriado: arred(r.kmFeriado),
    kmTotal: arred(r.kmTotal),
    diasComUso: r.diasComUso,
  };
}

export const SEM_UNIDADE = 'Sem unidade';

/** Agrupa por unidade em ordem alfabética, deixando "Sem unidade" por último. */
export function agruparPorUnidade<T extends { unidadeNome?: string | null }>(itens: T[]): Array<{ unidade: string; itens: T[] }> {
  const grupos = new Map<string, T[]>();
  for (const it of itens) {
    const nome = (it.unidadeNome || '').trim() || SEM_UNIDADE;
    if (!grupos.has(nome)) grupos.set(nome, []);
    grupos.get(nome)!.push(it);
  }
  return Array.from(grupos.entries())
    .sort(([a], [b]) => (a === SEM_UNIDADE ? 1 : b === SEM_UNIDADE ? -1 : a.localeCompare(b, 'pt-BR')))
    .map(([unidade, itens]) => ({ unidade, itens }));
}
