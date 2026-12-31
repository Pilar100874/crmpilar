/** Production sectors: every machine belongs to one and each sector has a supervisor. */
import type { SetorProducao } from '../../../supabase/functions/_shared/producao/tipos.ts';
export type { SetorProducao };
type MaquinaSetor = { id: string; nome: string; setor_id?: string | null };

export const SEM_SETOR_ID = 'sem-setor';
export const setorDaMaquina = (setores: SetorProducao[], m?: { setor_id?: string | null } | null) => setores.find(s => s.id === m?.setor_id);
export const meusSetores = (setores: SetorProducao[], usuarioId?: string | null) => (usuarioId ? setores.filter(s => s.encarregado_id === usuarioId) : []);
/** Sector name with its supervisor, as shown next to a machine. */
export const rotuloSetor = (s?: SetorProducao | null) => (s ? `${s.nome}${s.encarregado_nome ? ` · Encarregado: ${s.encarregado_nome}` : ' · sem encarregado'}` : 'Sem setor');
/** Sectors a machine form may offer: active ones of the machine's unit, plus the one already saved. */
export const setoresParaMaquina = (setores: SetorProducao[], unidadeId: string, atualId?: string | null) => setores.filter(s => s.unidade_id === unidadeId && (s.ativo !== false || s.id === atualId));

export type UsuarioParaEncarregado = { id: string; nome: string; unidade_id: string | null };
/** Supervisors must belong to the same company unit as the sector they lead. */
export const encarregadosDaUnidade = <T extends UsuarioParaEncarregado>(usuarios: T[], unidadeId: string) => unidadeId ? usuarios.filter(u => u.unidade_id === unidadeId) : [];
export const encarregadoPertenceAUnidade = (usuario: { unidade_id?: string | null } | undefined, unidadeId: string) => !!usuario && !!unidadeId && usuario.unidade_id === unidadeId;

/** Machines grouped by sector: the sectors the user supervises first, then by name, machines without a sector last. */
export function maquinasPorSetor<M extends MaquinaSetor>(maquinas: M[], setores: SetorProducao[], usuarioId?: string | null) {
  const grupos = new Map<string, { setor: SetorProducao | null; meu: boolean; maquinas: M[] }>();
  for (const m of maquinas) {
    const setor = setorDaMaquina(setores, m) ?? null, chave = setor?.id ?? SEM_SETOR_ID;
    if (!grupos.has(chave)) grupos.set(chave, { setor, meu: !!setor && !!usuarioId && setor.encarregado_id === usuarioId, maquinas: [] });
    grupos.get(chave)!.maquinas.push(m);
  }
  return [...grupos.values()].sort((a, b) => Number(!a.setor) - Number(!b.setor) || Number(b.meu) - Number(a.meu) || (a.setor?.nome ?? '').localeCompare(b.setor?.nome ?? '', 'pt-BR'));
}

/** What each supervisor has on hand: machines, stopped ones, planned orders and raw materials still to check. */
export function resumoDosSetores<M extends MaquinaSetor>(
  maquinas: M[], setores: SetorProducao[], usuarioId: string | null | undefined,
  d: { paradas: { maquina_id: string }[]; requisicoes: { maquina_id: string | null; status: string }[]; ordens: { etapas: { maquinaId: string }[] }[] },
) {
  return maquinasPorSetor(maquinas, setores, usuarioId).map(g => {
    const ids = new Set(g.maquinas.map(m => m.id));
    return {
      ...g,
      paradas: g.maquinas.filter(m => d.paradas.some(p => p.maquina_id === m.id)).length,
      ordens: d.ordens.filter(o => o.etapas.some(e => ids.has(e.maquinaId))).length,
      aConferir: d.requisicoes.filter(q => q.maquina_id && ids.has(q.maquina_id) && q.status !== 'conferida').length,
    };
  });
}
