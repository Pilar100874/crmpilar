import type { SentidoObrigatorioCarga } from "@/lib/cubagem/planejamentoCarga";

export function ExemploSentidoCarga({ sentido = "livre", cilindro = false }: {
  sentido?: SentidoObrigatorioCarga;
  cilindro?: boolean;
}) {
  const deitado = sentido === "deitado_longitudinal" || sentido === "deitado_transversal";
  const atravessado = sentido === "transversal" || sentido === "deitado_transversal";
  const automatico = sentido === "livre";
  const emPeCilindro = cilindro && !deitado;
  const larguraTopo = emPeCilindro ? 28 : atravessado ? 48 : 22;
  const alturaTopo = emPeCilindro ? 28 : atravessado ? 22 : 44;

  return (
    <div className="basis-full rounded-md border border-border/60 bg-muted/20 px-2 py-1.5">
      <svg viewBox="0 0 280 115" className="mx-auto block h-28 w-full max-w-80 text-muted-foreground" role="img" aria-label={`Exemplo do produto ${automatico ? "com sentido automático" : deitado ? "deitado" : "em pé"}${automatico ? "" : atravessado ? ", atravessado no veículo" : ", ao longo do veículo"}`}>
        <g fill="none" stroke="currentColor" strokeWidth="1.2">
          <rect x="33" y="23" width="72" height="70" rx="3" />
          <rect x="46" y="13" width="46" height="10" rx="2" />
          <path d="M34 89h70" strokeDasharray="3 2" />
          <rect x="169" y="29" width="92" height="64" rx="3" />
          <path d="M169 48h-15v45h15M155 48l3-10h11M149 97h115" />
          <circle cx="163" cy="98" r="5" />
          <circle cx="245" cy="98" r="5" />
        </g>
        <g className="text-primary" fill="currentColor" fillOpacity="0.15" stroke="currentColor" strokeWidth="1.8" strokeDasharray={automatico ? "3 3" : undefined}>
          {emPeCilindro ? <circle cx="69" cy="58" r="14" /> : <rect x={69 - larguraTopo / 2} y={58 - alturaTopo / 2} width={larguraTopo} height={alturaTopo} rx={cilindro ? 10 : 2} />}
          <rect x={deitado && !atravessado ? 184 : 204} y={deitado ? 70 : 44} width={deitado && !atravessado ? 60 : 24} height={deitado ? 22 : 48} rx={cilindro && deitado ? 11 : 2} />
          {cilindro && !deitado && <ellipse cx="216" cy="44" rx="12" ry="4" />}
          {cilindro && deitado && !atravessado && <ellipse cx="195" cy="81" rx="4" ry="11" />}
        </g>
        <g fill="currentColor" textAnchor="middle" fontSize="8">
          <text x="69" y="9">Cabine</text>
          <text x="69" y="103">Porta</text>
          <text x="69" y="114">Vista de cima</text>
          <text x="213" y="114">Vista lateral</text>
        </g>
        {automatico && <g className="fill-primary" textAnchor="middle" fontSize="9" fontWeight="600"><text x="69" y="61">AUTO</text><text x="216" y="70">AUTO</text></g>}
      </svg>
    </div>
  );
}