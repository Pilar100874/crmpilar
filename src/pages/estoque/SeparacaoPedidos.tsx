import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Ban, Layers, Loader2, LogOut, PackageCheck, PackageOpen, Route, Search, type LucideIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { EmbalarPedidos } from "@/components/separacao/EmbalarPedidos";
import { MontarPalete } from "@/components/separacao/MontarPalete";
import { LocalizarProdutoSimples } from "@/components/separacao/LocalizarProdutoSimples";
import { SepararPedidos } from "@/components/separacao/SepararPedidos";
import { VagasSeparacaoSimples } from "@/components/separacao/VagasSeparacaoSimples";
import { carregarTodosPaginado, useContextoInterno } from "@/lib/estoque/contexto";
import type { SetorEstoque } from "@/lib/estoque/localizacoes";
import { useConexaoSeparacao, useSeparacaoOffline } from '@/hooks/useSeparacaoOffline';
import { ColetaOffline } from '@/components/separacao/ColetaOffline';
import { pedidosAguardandoBaixa } from '@/lib/estoque/offlineSeparacao';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';

type Tela = "separar" | "embalar" | "palete" | "vagas" | "localizar" | "cancelar";
function SeparacaoLocal() {
  const estado = useSeparacaoOffline();
  return <ColetaOffline estado={estado} />;
}
/** Only this route may open local drafts without a live session; online access stays protected. */
export function EntradaSeparacaoAvulsa() {
  const online = useConexaoSeparacao();
  return online ? <ProtectedRoute><SeparacaoPedidos avulsa /></ProtectedRoute> : <SeparacaoLocal />;
}
const TELAS: { id: Tela; titulo: string; ajuda: string; icone: LucideIcon }[] = [
  { id: "separar", titulo: "Separar pedidos", ajuda: "Passo a passo: escolha o pedido e siga o caminho até cada item.", icone: Route },
  { id: "embalar", titulo: "Embalar e etiquetar", ajuda: "Confira os itens separados, monte os volumes e emita uma etiqueta por volume.", icone: PackageOpen },
  { id: "palete", titulo: "Montar palete", ajuda: "Etapa opcional: empilhe caixas e produtos soltos no palete, com orientação e simulação em 3D.", icone: Layers },
  { id: "vagas", titulo: "Vagas de separação", ajuda: "Veja o que há em cada vaga: pedido, cliente e itens.", icone: PackageCheck },
  { id: "cancelar", titulo: "Cancelar separação", ajuda: "Escolha o pedido para cancelar a separação, embalagens e paletes e informe onde ficou o material.", icone: Ban },
  { id: "localizar", titulo: "Localizar produto", ajuda: "Descubra em qual endereço está um produto.", icone: Search },
];

/**
 * The warehouse operator's screen: picking in guided steps, picking slots and product lookup, with large controls.
 * `avulsa` is the full-screen version the Android app opens, without the system menu.
 */
export default function SeparacaoPedidos({ avulsa = false }: { avulsa?: boolean }) {
  const offline = useSeparacaoOffline();
  const [verPendentes, setVerPendentes] = useState(false);
  const { estabelecimentoId, usuarioId } = useContextoInterno();
  const navigate = useNavigate();
  const [parametros, setParametros] = useSearchParams();
  const tela = TELAS.find(t => t.id === parametros.get("tela"))?.id ?? null;
  const [setores, setSetores] = useState<SetorEstoque[] | null>(null);
  const [erro, setErro] = useState("");
  const [operador, setOperador] = useState("");
  const abrir = (destino: Tela | null) => setParametros(destino ? { tela: destino } : {});

  useEffect(() => {
    if (!estabelecimentoId) return;
    let ativo = true;
    carregarTodosPaginado<SetorEstoque>((a, b) => supabase.from("estoque_setores").select("*").eq("estabelecimento_id", estabelecimentoId).order("nome").order("id").range(a, b).returns<SetorEstoque[]>())
      .then(dados => { if (ativo) setSetores(dados); }, () => { if (ativo) { setErro("Não foi possível abrir o estoque. Verifique a internet e tente de novo."); setSetores([]); } });
    return () => { ativo = false; };
  }, [estabelecimentoId]);
  useEffect(() => {
    if (!usuarioId) return;
    let ativo = true;
    supabase.from("usuarios").select("nome").eq("id", usuarioId).maybeSingle().then(({ data }) => { if (ativo && data?.nome) setOperador(data.nome); });
    return () => { ativo = false; };
  }, [usuarioId]);
  async function sair() { await supabase.auth.signOut(); navigate("/login?next=/separacao"); }

  const atual = TELAS.find(t => t.id === tela);
  const pronto = !!estabelecimentoId && !!usuarioId && !!setores;
  // A fully collected order must be written off before any other routine opens.
  const exigeBaixa = !!offline.preparacao && pedidosAguardandoBaixa(offline.preparacao).length > 0;
  if (!offline.online || verPendentes || exigeBaixa) return <ColetaOffline estado={offline} onVoltar={() => setVerPendentes(false)} />;
  return <div className={avulsa ? "min-h-screen bg-background" : "min-w-0"} data-testid="separacao-pedidos">
    {!!offline.preparacao?.pendentes.length && <div className="flex flex-wrap items-center gap-2 border-b bg-warning/10 p-3 text-xs"><span>{offline.preparacao.pendentes.length} coletas aguardam confirmação neste aparelho.</span><Button size="sm" variant="outline" onClick={() => setVerPendentes(true)}>Ver coletas pendentes</Button></div>}
    <header className={`flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border bg-card px-3 py-2 sm:py-3 ${avulsa ? "sticky top-0 z-10" : "rounded-t-xl"}`}>
      {tela && <Button type="button" variant="outline" className="h-9 shrink-0 text-sm max-sm:w-9 max-sm:px-0" title="Início" onClick={() => abrir(null)}><ArrowLeft className="h-4 w-4 sm:mr-2" /><span className="max-sm:sr-only">Início</span></Button>}
      <h1 className="min-w-[8rem] flex-1 break-words text-base font-semibold sm:text-lg">{atual?.titulo ?? "Separação de pedidos"}</h1>
      {operador && <p className="min-w-0 truncate text-xs text-muted-foreground sm:text-sm" data-testid="operador">Operador: <strong className="text-foreground">{operador}</strong></p>}
      {avulsa && !tela && <Button type="button" variant="ghost" className="h-9" onClick={() => void sair()}><LogOut className="mr-2 h-4 w-4" />Sair</Button>}
    </header>
    <main className={`p-2.5 pb-28 sm:p-4 sm:pb-28 lg:pb-4 ${tela === "separar" || tela === "embalar" ? "bg-muted/20" : ""}`}>
      {erro && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{erro}</p>}
      {!pronto && !erro && <p className="flex items-center gap-2 py-8 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Abrindo...</p>}
      {pronto && !tela && <div className="mx-auto w-full max-w-3xl space-y-3">
        <p className="text-sm text-muted-foreground">O que você quer fazer?</p>
        <div className="grid gap-3 sm:grid-cols-2">{TELAS.map(t => <button key={t.id} type="button" onClick={() => abrir(t.id)} className="group flex min-h-0 items-center gap-3 rounded-2xl border border-border bg-card p-3 text-left shadow-sm transition-colors hover:border-primary focus-visible:border-primary focus-visible:outline-none">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10"><t.icone className="h-5 w-5 text-primary" /></span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-bold">{t.titulo}</span><span className="block text-sm text-muted-foreground">{t.ajuda}</span></span>
          <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
        </button>)}</div>
      </div>}
      {pronto && tela === "separar" && <SepararPedidos estabelecimentoId={estabelecimentoId!} usuarioId={usuarioId!} setores={setores!} onInicio={() => abrir(null)} />}
      {pronto && tela === "embalar" && <EmbalarPedidos estabelecimentoId={estabelecimentoId!} usuarioId={usuarioId!} />}
      {pronto && tela === "palete" && <MontarPalete estabelecimentoId={estabelecimentoId!} usuarioId={usuarioId!} />}
      {pronto && tela === "vagas" && <VagasSeparacaoSimples estabelecimentoId={estabelecimentoId!} setores={setores!} />}
      {pronto && tela === "cancelar" && <VagasSeparacaoSimples estabelecimentoId={estabelecimentoId!} setores={setores!} cancelamento />}
      {pronto && tela === "localizar" && <LocalizarProdutoSimples estabelecimentoId={estabelecimentoId!} setores={setores!} />}
    </main>
  </div>;
}
