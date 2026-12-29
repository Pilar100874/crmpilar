import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ClipboardList, Clock, Layers, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Chip, duracao, mensagemErro, sb } from "@/components/producao/comum";
import { Carregando, ErroCarga, EstadoVazio } from "@/components/producao/visual";
import { useDadosProducao } from "@/hooks/useProducao";
import type { ServicoAvulsoProducao } from "@/lib/producao/dadosProducao";

interface FormServico {
  id?: string;
  nome: string;
  setor_id: string;
  duracao_padrao_minutos: string;
  descricao: string;
  ativo: boolean;
}

const VAZIO: FormServico = { nome: "", setor_id: "", duracao_padrao_minutos: "60", descricao: "", ativo: true };

/** Catalog of non-production ad-hoc tasks (e.g. sector cleaning) available to assign in the day routine. */
export default function ServicosAvulsosProducao() {
  const { data, isLoading, isError, estabelecimentoId, recarregar } = useDadosProducao();
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<"ativos" | "inativos" | "todos">("ativos");
  const [form, setForm] = useState<FormServico | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [excluir, setExcluir] = useState<ServicoAvulsoProducao | null>(null);

  const setores = data?.setores ?? [];
  const nomeSetor = (id: string | null) => setores.find(s => s.id === id)?.nome ?? null;

  const lista = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return (data?.servicosAvulsos ?? []).filter(s => {
      if (filtro === "ativos" && !s.ativo) return false;
      if (filtro === "inativos" && s.ativo) return false;
      if (!termo) return true;
      const setor = nomeSetor(s.setor_id) ?? "";
      return `${s.nome} ${setor} ${s.descricao ?? ""}`.toLowerCase().includes(termo);
    });
  }, [data?.servicosAvulsos, busca, filtro, setores]); // eslint-disable-line react-hooks/exhaustive-deps

  const salvar = async () => {
    if (!form || !estabelecimentoId) return;
    const nome = form.nome.trim();
    const minutos = Math.round(Number(form.duracao_padrao_minutos));
    if (!nome) return toast.error("Informe o nome do serviço");
    if (!Number.isFinite(minutos) || minutos <= 0 || minutos > 1440) {
      return toast.error("Informe uma duração padrão entre 1 e 1440 minutos");
    }
    setSalvando(true);
    const payload = {
      estabelecimento_id: estabelecimentoId,
      nome,
      setor_id: form.setor_id || null,
      duracao_padrao_minutos: minutos,
      descricao: form.descricao.trim() || null,
      ativo: form.ativo,
      updated_at: new Date().toISOString(),
    };
    const { error } = form.id
      ? await sb.from("producao_servicos_avulsos").update(payload).eq("id", form.id)
      : await sb.from("producao_servicos_avulsos").insert(payload);
    setSalvando(false);
    if (error) return toast.error(mensagemErro(error, "Não foi possível salvar o serviço"));
    toast.success(form.id ? "Serviço atualizado" : "Serviço cadastrado");
    setForm(null);
    recarregar();
  };

  const alternarAtivo = async (s: ServicoAvulsoProducao) => {
    const { error } = await sb.from("producao_servicos_avulsos").update({ ativo: !s.ativo, updated_at: new Date().toISOString() }).eq("id", s.id);
    if (error) return toast.error(mensagemErro(error, "Não foi possível atualizar o serviço"));
    toast.success(s.ativo ? "Serviço inativado" : "Serviço reativado");
    recarregar();
  };

  const confirmarExclusao = async () => {
    if (!excluir) return;
    const { error } = await sb.from("producao_servicos_avulsos").delete().eq("id", excluir.id);
    if (error) return toast.error(mensagemErro(error, "Não foi possível excluir o serviço"));
    toast.success("Serviço excluído");
    setExcluir(null);
    recarregar();
  };

  if (isLoading || !estabelecimentoId) return <Carregando />;
  if (isError || !data) return <div className="p-3 sm:p-6"><ErroCarga aoTentar={recarregar} /></div>;

  return (
    <div className="min-w-0 space-y-4 p-3 sm:p-6" data-testid="servicos-avulsos-tela">
      <header className="-mx-3 -mt-3 border-b border-border/50 px-3 py-3 sm:-mx-6 sm:-mt-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><ClipboardList className="h-4 w-4" /></span>
            <div className="min-w-0">
              <h1 className="font-cardTitle text-xl font-bold text-foreground sm:text-2xl">Serviços avulsos da produção</h1>
              <p className="text-xs text-muted-foreground">Cadastre tarefas fora da produção (como limpeza de setor ou organização) para atribuir aos funcionários no tempo livre da Rotina do Dia.</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" asChild><Link to="/producao/encarregado?aba=rotina&ver=pessoas"><ArrowLeft className="mr-1 h-4 w-4" />Voltar à Rotina do Dia</Link></Button>
            <Button size="sm" onClick={() => setForm(VAZIO)} data-testid="novo-servico-avulso"><Plus className="mr-1 h-4 w-4" />Novo serviço</Button>
          </div>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-56">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por nome, setor ou descrição..." className="h-9 pl-8" aria-label="Buscar serviços avulsos" />
        </div>
        <div className="flex flex-wrap gap-1 rounded-lg border bg-muted/40 p-1">
          {(["ativos", "inativos", "todos"] as const).map(f => (
            <button key={f} type="button" onClick={() => setFiltro(f)} className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors ${filtro === f ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground"}`}>{f}</button>
          ))}
        </div>
      </div>

      {!lista.length ? (
        <EstadoVazio icone={ClipboardList} titulo="Nenhum serviço avulso encontrado" acao={<Button size="sm" onClick={() => setForm(VAZIO)}><Plus className="mr-1 h-4 w-4" />Cadastrar primeiro serviço</Button>}>
          Exemplos: limpeza do setor de rebobinagem, organização de paletes, contagem de insumos ou manutenção preventiva leve.
        </EstadoVazio>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {lista.map(s => {
            const setor = nomeSetor(s.setor_id);
            return (
              <Card key={s.id} className="min-w-0 rounded-xl border bg-card shadow-none" data-testid="servico-avulso-card">
                <CardContent className="flex h-full flex-col justify-between gap-3 p-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-start justify-between gap-1.5">
                      <h2 className="min-w-0 flex-1 break-words text-sm font-semibold">{s.nome}</h2>
                      <Chip tom={s.ativo ? "bom" : "neutro"}>{s.ativo ? "Ativo" : "Inativo"}</Chip>
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" />Padrão: <b className="font-medium text-foreground">{duracao(s.duracao_padrao_minutos)}</b></span>
                      {setor && <span className="inline-flex items-center gap-1"><Layers className="h-3.5 w-3.5" />{setor}</span>}
                    </div>
                    {s.descricao && <p className="break-words text-xs text-muted-foreground">{s.descricao}</p>}
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-1.5 border-t pt-2">
                    <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => alternarAtivo(s)}>{s.ativo ? "Inativar" : "Reativar"}</Button>
                    <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => setForm({ id: s.id, nome: s.nome, setor_id: s.setor_id ?? "", duracao_padrao_minutos: String(s.duracao_padrao_minutos), descricao: s.descricao ?? "", ativo: s.ativo })}><Pencil className="mr-1 h-3 w-3" />Editar</Button>
                    <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-destructive hover:text-destructive" aria-label={`Excluir ${s.nome}`} onClick={() => setExcluir(s)}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={!!form} onOpenChange={open => !open && setForm(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{form?.id ? "Editar serviço avulso" : "Novo serviço avulso"}</DialogTitle></DialogHeader>
          {form && (
            <div className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="srv-nome">Nome do serviço</Label>
                <Input id="srv-nome" placeholder="Ex.: Limpeza do setor de rebobinagem" value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value })} />
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="srv-setor">Setor (opcional)</Label>
                  <Select value={form.setor_id || "nenhum"} onValueChange={v => setForm({ ...form, setor_id: v === "nenhum" ? "" : v })}>
                    <SelectTrigger id="srv-setor" className="h-9"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="nenhum">Sem setor específico</SelectItem>
                      {setores.map(s => <SelectItem key={s.id} value={s.id}>{s.nome}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="srv-duracao">Duração padrão (minutos)</Label>
                  <Input id="srv-duracao" type="number" min="1" max="1440" step="5" value={form.duracao_padrao_minutos} onChange={e => setForm({ ...form, duracao_padrao_minutos: e.target.value })} />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="srv-desc">Descrição / orientação (opcional)</Label>
                <Textarea id="srv-desc" rows={3} placeholder="Detalhes do que precisa ser feito..." value={form.descricao} onChange={e => setForm({ ...form, descricao: e.target.value })} />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={form.ativo} onCheckedChange={v => setForm({ ...form, ativo: v === true })} />
                <span>Serviço ativo para uso na Rotina do Dia</span>
              </label>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)}>Cancelar</Button>
            <Button onClick={salvar} disabled={salvando}>{salvando ? "Salvando..." : "Salvar"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DeleteConfirmDialog
        open={!!excluir}
        onOpenChange={open => !open && setExcluir(null)}
        title="Excluir serviço avulso?"
        description={excluir ? `O serviço "${excluir.nome}" será removido do cadastro. Lançamentos já registrados na Rotina do Dia serão mantidos.` : ""}
        onConfirm={confirmarExclusao}
      />
    </div>
  );
}