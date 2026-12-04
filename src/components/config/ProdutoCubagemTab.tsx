import { ArrowUp, Box, Boxes, Cylinder, Layers, Package, Rotate3D, Scale } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { VisualizadorCubagem3D } from "@/components/cubagem/VisualizadorCubagem3D";
import { formatarCubagem, resumoCubagemProduto, type DadosCubagemProduto } from "@/lib/cubagem/calculosCubagem";
import { cn } from "@/lib/utils";

interface ProdutoCubagemTabProps {
  dados: DadosCubagemProduto;
  onChange: (alterado: Partial<DadosCubagemProduto>) => void;
}

function CampoMedida({ id, label, valor, aoMudar, obrigatorio = false, passo = "0.01" }: { id: string; label: string; valor: string | number | null | undefined; aoMudar: (valor: string) => void; obrigatorio?: boolean; passo?: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="whitespace-nowrap text-xs sm:text-sm">{label}{obrigatorio ? " *" : ""}</Label>
      <Input id={id} type="number" inputMode="decimal" min="0" step={passo} value={valor ?? ""} onChange={evento => aoMudar(evento.target.value)} placeholder="0,00" className="min-w-0" />
    </div>
  );
}

function Indicador({ titulo, valor, detalhe }: { titulo: string; valor: string; detalhe: string }) {
  return <div className="rounded-lg border bg-muted/30 p-3"><p className="text-xs text-muted-foreground">{titulo}</p><p className="mt-1 break-words text-lg font-semibold text-foreground">{valor}</p><p className="mt-0.5 text-xs text-muted-foreground">{detalhe}</p></div>;
}

export function ProdutoCubagemTab({ dados, onChange }: ProdutoCubagemTabProps) {
  const resumo = resumoCubagemProduto(dados);
  const cilindro = dados.formato_geometrico === "cilindrico";
  const agrupamento = dados.tipo_agrupamento || "individual";
  const consolidado = agrupamento !== "individual";
  const permiteEmpilhar = Boolean(dados.permite_empilhamento_acima);
  const semLimitePeso = dados.sem_limite_peso_empilhamento ?? true;
  const permiteQualquerAngulo = Boolean(dados.permite_girar_qualquer_angulo);
  const visualizacao = consolidado ? {
    comprimento: dados.embalagem_comprimento,
    largura: dados.embalagem_largura,
    altura: dados.embalagem_altura,
    formato: "retangular",
  } : dados;

  return (
    <div className="space-y-4">
      <div>
        <h3 className="flex items-center gap-2 text-base font-semibold"><Boxes className="h-5 w-5 text-primary" />Cubagem e separação</h3>
        <p className="mt-1 text-sm text-muted-foreground">Informe as medidas reais e veja a geometria proporcional antes de salvar.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-sm">Dimensões de um item</CardTitle><CardDescription>Escolha a forma que melhor representa o produto.</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant={!cilindro ? "default" : "outline"} className="h-auto min-h-11 whitespace-normal py-2" onClick={() => onChange({ formato_geometrico: "retangular" })}><Box className="mr-2 h-4 w-4 shrink-0" />Retangular</Button>
              <Button type="button" variant={cilindro ? "default" : "outline"} className="h-auto min-h-11 whitespace-normal py-2" onClick={() => onChange({ formato_geometrico: "cilindrico" })}><Cylinder className="mr-2 h-4 w-4 shrink-0" />Cilíndrico</Button>
            </div>
            <div className={cn("grid gap-3", cilindro ? "grid-cols-2" : "grid-cols-1 sm:grid-cols-3")}>
              {!cilindro && <CampoMedida id="produto-cubagem-comprimento" label="Comprimento (cm)" valor={dados.comprimento} aoMudar={valor => onChange({ comprimento: valor })} />}
              {!cilindro && <CampoMedida id="produto-cubagem-largura" label="Largura (cm)" valor={dados.largura} aoMudar={valor => onChange({ largura: valor })} />}
              {cilindro && <CampoMedida id="produto-cubagem-diametro" label="Diâmetro (cm)" valor={dados.diametro} aoMudar={valor => onChange({ diametro: valor })} />}
              <CampoMedida id="produto-cubagem-altura" label="Altura (cm)" valor={dados.altura} aoMudar={valor => onChange({ altura: valor })} />
            </div>
            <CampoMedida id="produto-cubagem-peso_unitario" label="Peso unitário (kg)" valor={dados.peso_unitario} aoMudar={valor => onChange({ peso_unitario: valor })} passo="0.001" />
          </CardContent>
        </Card>

        <VisualizadorCubagem3D {...visualizacao} formato={dados.formato_geometrico} tipoAgrupamento={agrupamento} titulo={consolidado ? `Volume de separação: ${agrupamento}` : "Produto unitário"} />
      </div>

      <Card>
        <CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-sm"><Package className="h-4 w-4 text-primary" />Como este item será separado</CardTitle><CardDescription>Um item ou vários itens podem formar uma única caixa ou um palete.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-2 sm:grid-cols-3">
            {([
              { valor: "individual", nome: "Item individual", descricao: "Usa as medidas do produto", Icone: Package },
              { valor: "caixa", nome: "Forma uma caixa", descricao: "Usa as medidas da caixa", Icone: Box },
              { valor: "palete", nome: "Forma um palete", descricao: "Usa as medidas do palete", Icone: Layers },
            ] as const).map(({ valor, nome, descricao, Icone }) => (
              <button key={valor} type="button" onClick={() => onChange({ tipo_agrupamento: valor })} className={cn("rounded-lg border p-3 text-left transition-colors", agrupamento === valor ? "border-primary bg-accent" : "bg-card hover:bg-muted/50")}>
                <Icone className={cn("mb-2 h-5 w-5", agrupamento === valor ? "text-primary" : "text-muted-foreground")} />
                <span className="block text-sm font-medium">{nome}</span><span className="mt-0.5 block text-xs text-muted-foreground">{descricao}</span>
              </button>
            ))}
          </div>

          {consolidado && (
            <div className="space-y-4 rounded-lg border border-primary/30 bg-accent/30 p-3 sm:p-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <CampoMedida id="produto-cubagem-quantidade_por_agrupamento" label={`Itens por ${agrupamento}`} valor={dados.quantidade_por_agrupamento} aoMudar={valor => onChange({ quantidade_por_agrupamento: valor })} obrigatorio passo="1" />
                <CampoMedida id="produto-cubagem-embalagem_comprimento" label="Comprimento (cm)" valor={dados.embalagem_comprimento} aoMudar={valor => onChange({ embalagem_comprimento: valor })} obrigatorio />
                <CampoMedida id="produto-cubagem-embalagem_largura" label="Largura (cm)" valor={dados.embalagem_largura} aoMudar={valor => onChange({ embalagem_largura: valor })} obrigatorio />
                <CampoMedida id="produto-cubagem-embalagem_altura" label="Altura total (cm)" valor={dados.embalagem_altura} aoMudar={valor => onChange({ embalagem_altura: valor })} obrigatorio />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <CampoMedida id="produto-cubagem-embalagem_peso" label={`Peso bruto do ${agrupamento} (kg)`} valor={dados.embalagem_peso} aoMudar={valor => onChange({ embalagem_peso: valor })} passo="0.001" />
                <p className="self-center rounded-md bg-background/70 p-3 text-xs leading-relaxed text-muted-foreground">Se o peso bruto ficar vazio, o sistema estima pela quantidade × peso unitário. Na separação, as dimensões individuais são ignoradas e prevalecem as medidas informadas aqui.</p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm"><Layers className="h-4 w-4 text-primary" />Empilhamento sobre o material</CardTitle>
          <CardDescription>Defina se outros itens podem ser apoiados em cima deste material e qual peso ele suporta.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
            <div className="space-y-0.5">
              <Label htmlFor="produto-cubagem-permite_empilhamento_acima" className="text-sm font-medium cursor-pointer">
                Permite empilhar outros materiais em cima
              </Label>
              <p className="text-xs text-muted-foreground">
                {permiteEmpilhar ? "Outros volumes podem ser empilhados sobre este produto." : "Nenhum outro item poderá ser empilhado sobre este material."}
              </p>
            </div>
            <Switch
              id="produto-cubagem-permite_empilhamento_acima"
              checked={permiteEmpilhar}
              onCheckedChange={(checked) => onChange({
                permite_empilhamento_acima: checked,
                ...(checked ? {} : { peso_maximo_empilhamento_kg: "", sem_limite_peso_empilhamento: true }),
              })}
            />
          </div>

          {permiteEmpilhar && (
            <div className="space-y-3 rounded-lg border border-primary/30 bg-accent/30 p-3 sm:p-4">
              <div className="grid gap-2 sm:grid-cols-2">
                <Button
                  type="button"
                  variant={semLimitePeso ? "default" : "outline"}
                  className="h-auto min-h-10 whitespace-normal py-2"
                  onClick={() => onChange({ sem_limite_peso_empilhamento: true, peso_maximo_empilhamento_kg: "" })}
                >
                  Sem limite de peso
                </Button>
                <Button
                  type="button"
                  variant={!semLimitePeso ? "default" : "outline"}
                  className="h-auto min-h-10 whitespace-normal py-2"
                  onClick={() => onChange({ sem_limite_peso_empilhamento: false })}
                >
                  Com limite de peso (kg)
                </Button>
              </div>
              {!semLimitePeso && (
                <div className="max-w-xs">
                  <CampoMedida
                    id="produto-cubagem-peso_maximo_empilhamento_kg"
                    label="Peso máximo suportado em cima (kg)"
                    valor={dados.peso_maximo_empilhamento_kg}
                    aoMudar={valor => onChange({ peso_maximo_empilhamento_kg: valor })}
                    obrigatorio
                  />
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm"><Rotate3D className="h-4 w-4 text-primary" />Orientação na armazenagem e carga</CardTitle>
          <CardDescription>Informe se o material precisa permanecer com o lado para cima ou se pode ser acomodado em qualquer ângulo.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => onChange({ permite_girar_qualquer_angulo: false })}
              className={cn("rounded-lg border p-3 text-left transition-colors", !permiteQualquerAngulo ? "border-primary bg-accent" : "bg-card hover:bg-muted/50")}
            >
              <ArrowUp className={cn("mb-2 h-5 w-5", !permiteQualquerAngulo ? "text-primary" : "text-muted-foreground")} />
              <span className="block text-sm font-medium">Manter lado para cima</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">Sempre em pé; pode girar apenas na horizontal.</span>
            </button>
            <button
              type="button"
              onClick={() => onChange({ permite_girar_qualquer_angulo: true })}
              className={cn("rounded-lg border p-3 text-left transition-colors", permiteQualquerAngulo ? "border-primary bg-accent" : "bg-card hover:bg-muted/50")}
            >
              <Rotate3D className={cn("mb-2 h-5 w-5", permiteQualquerAngulo ? "text-primary" : "text-muted-foreground")} />
              <span className="block text-sm font-medium">Qualquer ângulo</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">Pode deitar ou girar em qualquer eixo no veículo.</span>
            </button>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-3">
        <Indicador titulo="Cubagem usada na separação" valor={formatarCubagem(resumo.volumeSeparacaoM3)} detalhe={consolidado ? `1 ${agrupamento} com ${resumo.quantidade} item(ns)` : "Volume de cada item"} />
        <Indicador titulo="Cubagem proporcional por item" valor={formatarCubagem(resumo.cubagemPorItemM3)} detalhe={consolidado ? "Volume consolidado ÷ quantidade" : "Igual ao volume de separação"} />
        <Indicador titulo="Peso do volume" valor={resumo.pesoSeparacaoKg === null ? "—" : `${resumo.pesoSeparacaoKg.toLocaleString("pt-BR", { maximumFractionDigits: 3 })} kg`} detalhe={consolidado ? "Peso bruto ou estimado" : "Peso unitário informado"} />
      </div>
      <div className="flex items-start gap-2 rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground"><Scale className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><p>A visualização preserva as proporções entre as medidas. A cubagem usa centímetros convertidos para metros cúbicos; cilindros usam a fórmula π × raio² × altura.</p></div>
    </div>
  );
}
