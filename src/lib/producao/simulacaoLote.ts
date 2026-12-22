import { calcularProducao, converterQuantidade, type FichaProducao } from './fichaProducao';

/**
 * What-if scenario of one batch. It reads only the recipe parameters (materials, machines, crew, checklist):
 * stock balances never take part, so the same scenario gives the same answer on any day.
 */
export interface CenarioLote {
  quantidade: number;
  /** Working hours per day, used to turn minutes into working days. */
  horasDia: number;
  /** Chosen option per material group and per step (group/step id → option id). */
  escolhas: Record<string, string>;
  /** Steps whose machine is already set for this product: no product changeover, so no initial setup. */
  semTrocaProduto: string[];
  /** Raw-material reloads typed by the user per step; absent = suggested from the material cycles. */
  reposicoes: Record<string, number>;
  /** People available in the shift; null = do not check. */
  pessoasDisponiveis?: number | null;
}
export interface DadosSimulacaoLote {
  materias: { id: string; unidade?: string | null; preco_tabela?: number | null }[];
  /** Trained operators registered per machine. */
  operadoresPorMaquina: Record<string, number>;
  /** Inactive machines or machines under maintenance. */
  indisponiveis: string[];
}
export interface AlertaSimulacao { tipo: 'impede' | 'atencao'; texto: string }

export const cenarioInicial = (): Omit<CenarioLote, 'quantidade' | 'escolhas'> => ({ horasDia: 8, semTrocaProduto: [], reposicoes: {}, pessoasDisponiveis: null });

const inteiro = (n: unknown) => Math.max(0, Math.round(Number(n) || 0));

export function simularLote(f: FichaProducao, c: CenarioLote, d: DadosSimulacaoLote) {
  const r = calcularProducao(f, c.quantidade, c.escolhas, d.indisponiveis);
  if (!r) return null;
  const horasDia = Number.isFinite(c.horasDia) && c.horasDia > 0 ? Math.min(24, c.horasDia) : 8;

  const materiais = r.materiais.map(m => {
    const grupo = f.materiais.find(g => g.id === m.grupo_id)!;
    const info = d.materias.find(x => x.id === m.produto_id);
    const u = (info?.unidade || '').trim();
    const naUnidadeDoCadastro = u ? converterQuantidade(m.quantidade_com_perda, m.unidade, u) : m.quantidade_com_perda;
    return {
      ...m, nome: grupo.nome, substituto: grupo.opcoes[0]?.id !== m.opcao_id, alternativas: grupo.opcoes.length - 1,
      /** Whole loads of this material (reels, bags...) the batch goes through. */
      cargas: m.ciclos != null ? Math.ceil(m.ciclos - 1e-9) : null,
      custo: naUnidadeDoCadastro != null && info?.preco_tabela != null ? naUnidadeDoCadastro * Number(info.preco_tabela) : null,
    };
  });
  const custos = materiais.map(m => m.custo);
  const custoTotal = materiais.length && custos.every(x => x != null) ? custos.reduce((s: number, x) => s + (x as number), 0) : null;

  const maiorCapacidade = Math.max(0, ...r.etapas.map(e => e.capacidade));
  const etapas = r.etapas.map((e, i) => {
    const etapa = f.etapas[i];
    const o = etapa.opcoes.find(x => x.id === c.escolhas[etapa.id]) || etapa.opcoes[0];
    const material = materiais.find(m => m.grupo_id === etapa.material_regra_id);
    const reposicoesSugeridas = material?.cargas ? Math.max(0, material.cargas - 1) : 0;
    const reposicoes = c.reposicoes[etapa.id] == null ? reposicoesSugeridas : inteiro(c.reposicoes[etapa.id]);
    const trocaProduto = !c.semTrocaProduto.includes(etapa.id);
    const setup = trocaProduto ? e.setup : 0;
    const minutosReposicao = reposicoes * e.setupTrocaMaterial;
    return {
      etapa_id: etapa.id, nome: etapa.nome, maquina_id: o.maquina_id, alternativa: etapa.opcoes[0]?.id !== o.id, alternativas: etapa.opcoes.length - 1,
      capacidade: e.capacidade, simultaneos: e.simultaneos, material_id: e.material_id, erro: e.erro, parada: d.indisponiveis.includes(o.maquina_id),
      trocaProduto, setupCadastrado: e.setup, setup, reposicoesSugeridas, reposicoes, setupReposicao: e.setupTrocaMaterial, minutosReposicao,
      minutosProducao: e.minutosProducao, minutos: e.minutosProducao == null ? null : setup + minutosReposicao + e.minutosProducao,
      /** Stops of the machine in this batch that count as setups. */
      setups: (setup > 0 ? 1 : 0) + (e.setupTrocaMaterial > 0 ? reposicoes : 0), maxSetupsDia: o.max_setups_dia ?? null,
      operadoresNecessarios: o.operadores_necessarios || 0, operadoresTreinados: d.operadoresPorMaquina[o.maquina_id] || 0,
      gargalo: r.etapas.length > 1 && !r.incompativel && e.capacidade === r.capacidadeLinha && maiorCapacidade > e.capacidade,
    };
  });
  const minutos = r.incompativel ? null : etapas.reduce((s, e) => s + (e.minutos ?? 0), 0);
  const dias = minutos == null ? null : minutos / (horasDia * 60);

  const operadores = etapas.reduce((s, e) => s + e.operadoresNecessarios, 0);
  const extras = (f.funcionarios_extras ?? []).reduce((s, a) => s + (a.quantidade || 0), 0);
  const pessoas = operadores + extras;
  const disponiveis = c.pessoasDisponiveis == null ? null : inteiro(c.pessoasDisponiveis);
  const faltamPessoas = disponiveis == null ? 0 : Math.max(0, pessoas - disponiveis);

  const alertas: AlertaSimulacao[] = [];
  etapas.forEach((e, i) => {
    const onde = `Etapa ${i + 1} (${e.nome})`;
    if (e.erro) alertas.push({ tipo: 'impede', texto: `${onde}: a máquina não aceita a matéria-prima escolhida.` });
    if (e.parada) alertas.push({ tipo: 'impede', texto: `${onde}: a máquina escolhida está inativa ou em manutenção.` });
    if (e.gargalo) alertas.push({ tipo: 'atencao', texto: `${onde} é o gargalo: produz ${e.capacidade.toLocaleString('pt-BR', { maximumFractionDigits: 4 })} por minuto e limita a linha.` });
    if (e.operadoresTreinados < Math.max(1, e.operadoresNecessarios)) alertas.push({ tipo: 'atencao', texto: e.operadoresTreinados ? `${onde}: precisa de ${e.operadoresNecessarios} funcionário(s) para operar, mas só ${e.operadoresTreinados} tem conhecimento cadastrado na máquina.` : `${onde}: nenhum funcionário tem conhecimento cadastrado nesta máquina.` });
    const diasMaquina = Math.max(1, Math.ceil((e.minutos ?? 0) / (horasDia * 60) - 1e-9));
    if (e.maxSetupsDia && e.setups / diasMaquina > e.maxSetupsDia) alertas.push({ tipo: 'atencao', texto: `${onde}: ${e.setups} parada(s) de setup em ${diasMaquina} dia(s), acima do ideal de ${e.maxSetupsDia} por dia.` });
  });
  if (faltamPessoas > 0) alertas.push({ tipo: 'impede', texto: `Faltam ${faltamPessoas} pessoa(s): o lote precisa de ${pessoas} e só ${disponiveis} estão disponíveis.` });

  return {
    materiais, etapas, minutos, dias, horasDia, capacidadeLinha: r.capacidadeLinha, custoTotal, custoUnitario: custoTotal == null ? null : custoTotal / c.quantidade,
    equipe: { operadores, extras, pessoas, disponiveis, faltam: faltamPessoas },
    alertas, podeProduzir: !alertas.some(a => a.tipo === 'impede'),
  };
}
export type ResultadoSimulacaoLote = NonNullable<ReturnType<typeof simularLote>>;

/** 95 → "1h 35min"; keeps fractions of a minute only for short times. */
export function duracao(minutos: number | null | undefined): string {
  if (minutos == null || !Number.isFinite(minutos)) return '—';
  if (minutos < 60) return `${minutos.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} min`;
  const total = Math.round(minutos); const h = Math.floor(total / 60); const m = total % 60;
  return m ? `${h}h ${m}min` : `${h}h`;
}
