import { useEffect, useMemo, useRef, useState } from "react";
import { CircleCheck, TriangleAlert, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { duracao, mensagemErro, nomesDe, sb } from "@/components/producao/comum";
import { dataBr } from "@/lib/estoque/contexto";
import type { DadosProducao } from "@/lib/producao/dadosProducao";
import { pendenciasDoDia, type EquipeIncompleta } from "@/lib/producao/liberacaoRotina";
import { pessoasDaProducao, pessoasParaApoio } from "@/lib/producao/rotinaDoDia";
import { PESO_CONHECIMENTO } from "@/lib/producao/planejamento";

interface Props {
  item: EquipeIncompleta | null;
  aoFechar: () => void;
  dados: DadosProducao;
  dia: string;
  hoje: string;
  estabelecimentoId: string;
  /** Free shift minutes of each person on the day, to show who is available first. */
  livres: Map<string, number>;
  recarregar: () => void;
}

/** Puts a person on a service that has fewer people than the machine asks for, showing the result before saving. */
export function CompletarEquipeDialog({ item, aoFechar, dados, dia, hoje, estabelecimentoId, livres, recarregar }: Props) {
  const nomes = useMemo(() => nomesDe(dados), [dados]);
  const [pessoa, setPessoa] = useState(""), [salvando, setSalvando] = useState(false);
  const papel: "operador" | "extra" = item && item.faltam - item.faltamAjudantes > 0 ? "operador" : "extra";
  const candidatos = useMemo(() => {
    if (!item) return [];
    const ausentes = new Set(dados.faltas.filter(f => f.data === dia).map(f => f.funcionario_id));
    const jaAqui = new Set((dados.escala ?? []).filter(x => x.data === dia && x.maquina_id === item.maquinaId).map(x => x.funcionario_id));
    const base = papel === 'extra' ? pessoasParaApoio(dados) : pessoasDaProducao(dados).map(p => ({ ...p, operador: dados.operadores.some(o => o.id === p.id) }));
    return base.filter(p => !ausentes.has(p.id) && !jaAqui.has(p.id))
      .map(p => {
        const vinculo = dados.habilitados.find(h => h.maquina_id === item.maquinaId && h.usuario_id === p.id);
        return { ...p, livre: livres.has(p.id) ? livres.get(p.id)! : null, habilitado: !!vinculo, conhecimento: PESO_CONHECIMENTO[vinculo?.grau_conhecimento ?? ''] ?? 0 };
      })
      .sort((a, b) => papel === 'extra'
        ? Number(a.operador) - Number(b.operador) || (b.livre ?? 0) - (a.livre ?? 0) || a.nome.localeCompare(b.nome, "pt-BR")
        : b.conhecimento - a.conhecimento || Number(b.habilitado) - Number(a.habilitado) || (b.livre ?? 0) - (a.livre ?? 0) || a.nome.localeCompare(b.nome, "pt-BR"));
  }, [item, papel, dados, dia, livres]);
  const chaveItem = item ? `${item.ordemId}|${item.maquinaId}|${item.etapa}|${item.inicio}|${papel}` : "";
  const ultimaChave = useRef("");
  useEffect(() => {
    if (!chaveItem) { ultimaChave.current = ""; setPessoa(""); return; }
    if (ultimaChave.current !== chaveItem) {
      ultimaChave.current = chaveItem;
      setPessoa(candidatos[0]?.id ?? "");
      return;
    }
    setPessoa(atual => (atual && candidatos.some(c => c.id === atual) ? atual : candidatos[0]?.id ?? ""));
  }, [chaveItem, candidatos]);
  const novaEscala = (id: string) => [...(dados.escala ?? []).filter(x => x.data !== dia || x.funcionario_id !== id), { id: "nova-escala", data: dia, maquina_id: item!.maquinaId, funcionario_id: id, papel }];
  const previa = useMemo(() => {
    if (!item || !pessoa) return null;
    const depois = pendenciasDoDia({ ...dados, escala: novaEscala(pessoa) }, hoje, dia);
    const aqui = depois.equipe.filter(x => x.ordemId === item.ordemId && x.maquinaId === item.maquinaId && x.etapa === item.etapa).reduce((s, x) => s + x.faltam, 0);
    return { aqui, outros: depois.equipe.filter(x => x.maquinaId !== item.maquinaId) };
  }, [item, pessoa, dados, hoje, dia]); // eslint-disable-line react-hooks/exhaustive-deps

  const salvar = async () => {
    if (!item || !pessoa) return toast.error("Escolha quem vai completar a equipe");
    setSalvando(true);
    const { error } = await sb.from("producao_escala_dia").upsert({ estabelecimento_id: estabelecimentoId, data: dia, maquina_id: item.maquinaId, funcionario_id: pessoa, papel }, { onConflict: "funcionario_id,data" });
    setSalvando(false);
    if (error) return toast.error(mensagemErro(error, "Não foi possível completar a equipe"));
    toast.success(`${nomes.pessoa(pessoa)} colocado(a) na ${nomes.maquina(item.maquinaId)} em ${dataBr(dia)}`);
    recarregar(); aoFechar();
  };

  return <Dialog open={!!item} onOpenChange={o => !o && aoFechar()}>
    <DialogContent className="max-w-md" data-testid="completar-equipe">
      <DialogHeader>
        <DialogTitle>Completar equipe</DialogTitle>
        {item && <DialogDescription>OP nº {item.numero} · {nomes.produto(item.produtoId)} na {nomes.maquina(item.maquinaId)}, {item.inicio} – {item.fim} de {dia === hoje ? "hoje" : dataBr(dia)}. Falta(m) <b>{item.faltam} pessoa(s)</b>{item.faltamAjudantes ? ` (${item.faltamAjudantes} ajudante(s))` : ""}.</DialogDescription>}
      </DialogHeader>
      {item && <div className="space-y-3">
        {candidatos.length ? <Select value={pessoa} onValueChange={setPessoa}>
          <SelectTrigger aria-label="Quem vai completar a equipe" data-testid="completar-equipe-pessoa"><SelectValue placeholder="Escolha quem vai completar a equipe" /></SelectTrigger>
          <SelectContent>{candidatos.map(p => <SelectItem key={p.id} value={p.id}>{p.nome} — {p.livre == null ? "sem produção lançada neste dia" : p.livre > 0 ? `${duracao(p.livre)} livre` : "ocupado(a) em outro serviço"}{p.habilitado ? "" : " · não habilitado nesta máquina"}</SelectItem>)}</SelectContent>
        </Select> : <p className="rounded-lg border border-warning/40 bg-warning/5 p-2.5 text-sm"><TriangleAlert className="mr-1 inline h-4 w-4 text-warning" />Não há mais ninguém presente neste dia para colocar aqui. Revise as faltas, lance horas extras ou mude a sequência em O que produzir.</p>}
        <p className="text-xs text-muted-foreground">{papel === "operador" ? "A pessoa escolhida passa a operar esta máquina o dia todo e deixa de ser chamada para outras." : "A pessoa escolhida entra como ajudante extra neste serviço."}</p>
        {previa && <div className={`space-y-1 rounded-lg border p-2.5 text-sm ${previa.aqui || previa.outros.length ? "border-warning/40 bg-warning/5" : "border-success/40 bg-success/5"}`} data-testid="completar-equipe-previa">
          <p className="font-medium">{previa.aqui ? <><TriangleAlert className="mr-1 inline h-4 w-4 text-warning" />Ainda vai faltar {previa.aqui} pessoa(s) neste serviço.</> : <><CircleCheck className="mr-1 inline h-4 w-4 text-success" />A equipe deste serviço fica completa.</>}</p>
          {previa.outros.map(o => <p key={`${o.ordemId}-${o.maquinaId}-${o.etapa}`} className="text-xs">Atenção: a OP nº {o.numero} na {nomes.maquina(o.maquinaId)} fica com {o.faltam} pessoa(s) a menos.</p>)}
        </div>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" size="sm" onClick={aoFechar}>Cancelar</Button>
          <Button size="sm" disabled={!pessoa || salvando} onClick={salvar} data-testid="completar-equipe-salvar"><UserPlus className="mr-1 h-4 w-4" />{salvando ? "Salvando..." : "Colocar na equipe"}</Button>
        </div>
      </div>}
    </DialogContent>
  </Dialog>;
}
