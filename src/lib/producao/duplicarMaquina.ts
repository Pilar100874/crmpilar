import type { Tables } from '@/integrations/supabase/types';

export type FormMaquina = {
  nome: string;
  fabricante: string;
  modelo: string;
  setor_id: string;
  observacoes: string;
  ativo: boolean;
  em_manutencao: boolean;
  unidade_id: string;
};

/** Copia somente os dados do cadastro; vínculos e histórico continuam pertencendo à máquina original. */
export function dadosParaDuplicarMaquina(
  maquina: Tables<'producao_maquinas'>,
  existentes: Pick<Tables<'producao_maquinas'>, 'nome'>[],
): FormMaquina {
  const nomes = new Set(existentes.map(item => item.nome.trim().toLocaleLowerCase('pt-BR')));
  const nomeBase = maquina.nome.trim();
  let nome = `${nomeBase} (cópia)`;
  for (let numero = 2; nomes.has(nome.toLocaleLowerCase('pt-BR')); numero += 1) {
    nome = `${nomeBase} (cópia ${numero})`;
  }

  return {
    nome,
    fabricante: maquina.fabricante || '',
    modelo: maquina.modelo || '',
    setor_id: maquina.setor_id || '',
    observacoes: maquina.observacoes || '',
    ativo: maquina.ativo,
    em_manutencao: maquina.em_manutencao,
    unidade_id: maquina.unidade_id || '',
  };
}
