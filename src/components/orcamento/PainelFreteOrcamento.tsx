import { AlertTriangle, Calculator, CheckCircle2, Clock, Loader2, MapPin, Minus, Plus, Route, Truck, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { SeletorTipoFrete, type TipoFrete } from "./SeletorTipoFrete";
import { CampoFreteCobrado } from "./CampoFreteCobrado";
import type { ResumoCarga } from "@/lib/orcamento/transporteFob";
import { descreverCondicaoTempo } from "@/lib/orcamento/formulaFrete";

const moeda = (valor: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(valor);

interface Props {
  tipoFrete: TipoFrete | null;
  aoEscolherTipo: (tipo: TipoFrete) => void;
  temItens: boolean;
  idaEVolta: boolean;
  aoMudarIdaEVolta: (valor: boolean) => void;
  ajudantes: number;
  aoMudarAjudantes: (valor: number) => void;
  rotaCarregando: boolean;
  rota: { distance: number; duration: number } | null;
  veiculo: { placa: string; nome: string; eixos: number; volumes: number; pesoKg: number; ocupacaoPct: number; combustivel: string } | null;
  motivoSemVeiculo: string | null;
  pedagio: { calculado: boolean; total: number; erro: string | null; semEixos: boolean; valorFixo?: boolean };
  custoVeiculo: { valor: number; formulaPropria: boolean; condicoesAplicadas?: { horas: number; itens: string[]; valor: number }[] } | null;
  temCustoCadastrado: boolean;
  avisoCusto: string | null;
  freteNoPreco: number;
  freteCobrado: number;
  aoSalvarFreteCobrado: (valor: number) => void;
  freteSugerido: number | null;
  custoTotal: number;
  falta: number;
  cobre: boolean;
  etapaCif: "livre" | "calcular" | "calculado";
  calculando: boolean;
  aoCalcular: () => void;
  aoVerPedagio: () => void;
  /** Peso e volumes dos itens do pedido; `null` enquanto não há itens. */
  carga: ResumoCarga | null;
  /** Campos da transportadora, mostrados só no frete FOB. */
  transporteFob?: React.ReactNode;
}

const kg = (valor: number) => `${valor.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} kg`;

function Bloco({ titulo, icone, children }: { titulo: string; icone: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-border bg-card p-3">
      <h4 className="mb-2.5 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {icone}
        {titulo}
      </h4>
      {children}
    </section>
  );
}

function Linha({ rotulo, valor, forte = false }: { rotulo: string; valor: React.ReactNode; forte?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3 text-xs">
      <dt className={`min-w-0 break-words ${forte ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{rotulo}</dt>
      <dd className={`shrink-0 text-right ${forte ? "text-sm font-bold text-foreground" : "font-medium text-foreground"}`}>{valor}</dd>
    </div>
  );
}

/** Aba Frete do orçamento: tipo de frete, situação do CIF, rota, veículo e composição do custo. */
export function PainelFreteOrcamento(p: Props) {
  const cif = p.tipoFrete === "cif";
  const percentual = p.custoTotal > 0 ? Math.min(100, ((p.freteNoPreco + p.freteCobrado) / p.custoTotal) * 100) : p.freteNoPreco + p.freteCobrado > 0 ? 100 : 0;

  return (
    <div className="space-y-3">
      <Bloco titulo="Tipo de frete" icone={<Truck className="h-3.5 w-3.5 text-primary" />}>
        <SeletorTipoFrete valor={p.tipoFrete} aoEscolher={p.aoEscolherTipo} />
        {p.tipoFrete === null && (
          <p className="mt-2 flex items-start gap-1.5 text-[11px] font-medium text-destructive">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Obrigatório: escolha CIF ou FOB para finalizar o orçamento.
          </p>
        )}
        {p.tipoFrete === "fob" && (
          <p className="mt-2 text-[11px] text-muted-foreground">Frete por conta do cliente: não há valor mínimo a cobrir.</p>
        )}
        {p.carga && (
          <div className="mt-2.5 border-t border-border pt-2.5" data-testid="carga-do-pedido">
            <div className="grid grid-cols-3 gap-1.5">
              {[["Volumes", String(p.carga.volumes)], ["Peso bruto", kg(p.carga.pesoBrutoKg)], ["Peso líquido", kg(p.carga.pesoLiquidoKg)]].map(([rotulo, valor]) => (
                <div key={rotulo} className="min-w-0 rounded-md bg-muted/60 p-1.5">
                  <p className="text-[10px] text-muted-foreground">{rotulo}</p>
                  <p className="break-words text-xs font-bold text-foreground">{valor}</p>
                </div>
              ))}
            </div>
            {p.carga.semPeso > 0 && (
              <p className="mt-1.5 flex items-start gap-1 text-[10px] text-warning">
                <AlertTriangle className="mt-px h-3 w-3 shrink-0" />
                {p.carga.semPeso} item(ns) sem peso cadastrado ficaram fora da soma.
              </p>
            )}
          </div>
        )}
      </Bloco>

      {p.tipoFrete === "fob" && p.transporteFob && (
        <Bloco titulo="Transportadora" icone={<Truck className="h-3.5 w-3.5 text-primary" />}>{p.transporteFob}</Bloco>
      )}

      {cif && p.temItens && (
        <section
          className={`rounded-lg border p-3 ${
            p.etapaCif === "calculado" && p.cobre
              ? "border-primary/40 bg-primary/5"
              : p.etapaCif === "calculado"
                ? "border-destructive/40 bg-destructive/5"
                : "border-border bg-muted/50"
          }`}
        >
          <div className="flex items-start gap-2">
            {p.etapaCif === "calculado" && p.cobre ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            ) : p.etapaCif === "calculado" ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
            ) : (
              <Calculator className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-foreground">
                {p.etapaCif !== "calculado"
                  ? "Calcule o custo do frete"
                  : p.cobre
                    ? "Frete coberto: pode finalizar"
                    : `Faltam ${moeda(p.falta)} para cobrir o frete`}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground break-words">
                {p.etapaCif !== "calculado"
                  ? "O pedido mudou ou ainda não foi calculado. O orçamento só é liberado depois do cálculo."
                  : "O frete embutido no preço, somado ao frete cobrado do cliente, precisa ser igual ou maior que o custo do frete com pedágio."}
              </p>
            </div>
          </div>

          <div className="mt-3">
            <CampoFreteCobrado id="orcamento-frete-cobrado" valor={p.freteCobrado} sugerido={p.freteSugerido} aoSalvar={p.aoSalvarFreteCobrado} />
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            <div className="rounded-md border border-border bg-background p-2">
              <p className="text-[10px] text-muted-foreground">Frete no preço</p>
              <p className="text-sm font-bold text-foreground break-words">{moeda(p.freteNoPreco)}</p>
            </div>
            <div className="rounded-md border border-border bg-background p-2">
              <p className="text-[10px] text-muted-foreground">Frete cobrado</p>
              <p className="text-sm font-bold text-foreground break-words">{moeda(p.freteCobrado)}</p>
            </div>
            <div className="rounded-md border border-border bg-background p-2">
              <p className="text-[10px] text-muted-foreground">Custo com pedágio</p>
              <p className="text-sm font-bold text-foreground break-words">{p.etapaCif === "calculado" ? moeda(p.custoTotal) : "A calcular"}</p>
            </div>
          </div>
          {p.etapaCif === "calculado" && (
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={Math.round(percentual)} aria-valuemin={0} aria-valuemax={100} aria-label="Cobertura do custo do frete">
              <div className={`h-full rounded-full ${p.cobre ? "bg-primary" : "bg-destructive"}`} style={{ width: `${percentual}%` }} />
            </div>
          )}
        </section>
      )}

      {p.tipoFrete !== "fob" && (<>
      <Bloco titulo="Rota" icone={<Route className="h-3.5 w-3.5 text-primary" />}>
        {p.rotaCarregando ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Calculando rota...
          </div>
        ) : p.rota ? (
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-md bg-muted/60 p-2">
              <p className="flex items-center gap-1 text-[10px] text-muted-foreground"><MapPin className="h-3 w-3" />Distância</p>
              <p className="text-base font-bold text-foreground">{p.rota.distance.toFixed(0)} km</p>
            </div>
            <div className="rounded-md bg-muted/60 p-2">
              <p className="flex items-center gap-1 text-[10px] text-muted-foreground"><Clock className="h-3 w-3" />Tempo</p>
              <p className="text-base font-bold text-foreground">{Math.floor(p.rota.duration / 60)}h {Math.round(p.rota.duration % 60)}min</p>
            </div>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Sem rota: confira o endereço do cliente.</p>
        )}
        <div className="mt-3 space-y-2.5 border-t border-border pt-2.5">
          <label htmlFor="frete-ida-volta" className="flex cursor-pointer items-center justify-between gap-2 text-xs text-foreground">
            Calcular ida e volta
            <Switch id="frete-ida-volta" checked={p.idaEVolta} onCheckedChange={p.aoMudarIdaEVolta} />
          </label>
          <div className="flex items-center justify-between gap-2 text-xs text-foreground">
            <span className="flex items-center gap-1.5"><Users className="h-3.5 w-3.5 text-muted-foreground" />Ajudantes</span>
            <div className="flex items-center gap-1">
              <Button type="button" variant="outline" size="icon" className="h-7 w-7" aria-label="Menos um ajudante" disabled={p.ajudantes <= 0} onClick={() => p.aoMudarAjudantes(Math.max(0, p.ajudantes - 1))}>
                <Minus className="h-3.5 w-3.5" />
              </Button>
              <span className="w-7 text-center text-sm font-semibold" aria-live="polite">{p.ajudantes}</span>
              <Button type="button" variant="outline" size="icon" className="h-7 w-7" aria-label="Mais um ajudante" disabled={p.ajudantes >= 10} onClick={() => p.aoMudarAjudantes(Math.min(10, p.ajudantes + 1))}>
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </Bloco>

      <Bloco titulo="Veículo e custo" icone={<Truck className="h-3.5 w-3.5 text-primary" />}>
        {p.veiculo ? (
          <div className="mb-2.5 flex items-start gap-2 rounded-md bg-muted/60 p-2">
            <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-md bg-primary text-primary-foreground">
              <span className="text-sm font-bold leading-none">{p.veiculo.eixos}</span>
              <span className="text-[8px] uppercase leading-tight">eixos</span>
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground break-words">{p.veiculo.placa} · {p.veiculo.nome}</p>
              <p className="text-[11px] text-muted-foreground break-words">
                {p.veiculo.volumes} volumes · {Math.round(p.veiculo.pesoKg)} kg · {Math.round(p.veiculo.ocupacaoPct)}% do baú · {p.veiculo.combustivel}
              </p>
            </div>
          </div>
        ) : (
          <p className="mb-2.5 text-[11px] text-muted-foreground break-words">
            {p.motivoSemVeiculo ?? "O veículo com menos eixos que leva a carga é definido ao calcular."}
          </p>
        )}
        <dl className="space-y-1.5">
          <Linha
            rotulo="Pedágios"
            valor={p.pedagio.calculado ? moeda(p.pedagio.total) : p.pedagio.erro ? "Não calculado" : "A calcular"}
          />
          <Linha
            rotulo={`Custo do veículo (${p.custoVeiculo?.formulaPropria ? "fórmula do cadastro" : "fórmula padrão"})`}
            valor={p.custoVeiculo ? moeda(p.custoVeiculo.valor) : p.temCustoCadastrado ? "Aguardando rota" : "Sem custo cadastrado"}
          />
          {p.rota && (
            <Linha
              rotulo={`Tempo de viagem${p.idaEVolta ? " (ida e volta)" : " (só ida)"}`}
              valor={`${Math.floor(p.rota.duration / 60)}h ${Math.round(p.rota.duration % 60)}min`}
            />
          )}
          <Linha rotulo="Ajudantes no cálculo" valor={p.ajudantes > 0 ? p.ajudantes : "Sem ajudante"} />
          <div className="border-t border-border pt-1.5">
            <Linha rotulo="Custo do frete com pedágio" valor={moeda(p.custoTotal)} forte />
          </div>
        </dl>
        {(p.custoVeiculo?.condicoesAplicadas ?? []).map((c, i) => (
          <p key={i} className="mt-2 text-[11px] text-muted-foreground break-words" data-testid="condicao-tempo-aplicada">
            {descreverCondicaoTempo(c)} já {c.itens.length > 1 ? "somados" : "somado"} ao custo do veículo ({moeda(c.valor)}).
          </p>
        ))}
        {p.pedagio.erro && <p className="mt-2 text-[11px] text-destructive break-words">{p.pedagio.erro}</p>}
        {p.pedagio.calculado && p.pedagio.semEixos && (
          <p className="mt-2 text-[11px] text-muted-foreground break-words">
            Este serviço de pedágio não diferencia eixos; o valor é uma estimativa para veículo de passeio.
          </p>
        )}
        {p.pedagio.calculado && p.pedagio.valorFixo && (
          <p className="mt-2 text-[11px] text-muted-foreground break-words" data-testid="pedagio-valor-fixo">
            Pedágio por valor fixo definido em API de Pedágio (nenhum provedor ativo).
          </p>
        )}
        {p.avisoCusto && <p className="mt-2 text-[11px] text-muted-foreground break-words">{p.avisoCusto}</p>}
        {/* Único botão de cálculo: analisa a carga, escolhe o veículo e calcula pedágio e custo */}
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <Button size="sm" className="h-8 min-w-0 flex-1 text-xs" onClick={p.aoCalcular} disabled={p.calculando || p.rotaCarregando || !p.temItens}>
            {p.calculando ? <><Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />Calculando...</> : "Calcular"}
          </Button>
          <Button variant="ghost" size="sm" className="h-8 text-xs text-primary" onClick={p.aoVerPedagio} disabled={!p.pedagio.calculado}>
            Ver pedágios
          </Button>
        </div>
      </Bloco>
      </>)}
    </div>
  );
}
