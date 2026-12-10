/**
 * Desenho explicativo de como medir as distâncias dos eixos do cadastro do veículo.
 * A = distância entre eixos (ou pino-rei → eixos da carreta); B = apoio dianteiro → início da carroceria.
 */
interface Props { numeroEixos?: number | string | null }

const Y_RODA = 92;
const RAIO = 11;

function Rodas({ centro, quantidade }: { centro: number; quantidade: number }) {
  const passo = RAIO * 2 + 3;
  const inicio = centro - ((quantidade - 1) * passo) / 2;
  return (
    <>
      {Array.from({ length: quantidade }, (_, i) => (
        <g key={i}>
          <circle cx={inicio + i * passo} cy={Y_RODA} r={RAIO} className="fill-foreground/80" />
          <circle cx={inicio + i * passo} cy={Y_RODA} r={4} className="fill-background" />
        </g>
      ))}
    </>
  );
}

/** Cota horizontal com setas nas pontas e a letra no meio. */
function Cota({ de, ate, y, letra, deY, ateY }: { de: number; ate: number; y: number; letra: string; deY: number; ateY: number }) {
  const meio = (de + ate) / 2;
  return (
    <g className="stroke-primary fill-primary" strokeWidth={1.5}>
      <line x1={de} y1={deY} x2={de} y2={y} strokeDasharray="3 3" />
      <line x1={ate} y1={ateY} x2={ate} y2={y} strokeDasharray="3 3" />
      <line x1={de} y1={y} x2={ate} y2={y} />
      <path d={`M${de} ${y} l6 -4 v8 z`} stroke="none" />
      <path d={`M${ate} ${y} l-6 -4 v8 z`} stroke="none" />
      <circle cx={meio} cy={y} r={9} className="fill-background" />
      <text x={meio} y={y + 4} textAnchor="middle" fontSize={12} fontWeight={700} stroke="none">{letra}</text>
    </g>
  );
}

export function DesenhoDistanciaEixos({ numeroEixos }: Props) {
  const n = Math.round(Number(numeroEixos)) || 2;
  const carreta = n >= 5;

  let desenho: JSX.Element;
  if (!carreta) {
    const dianteiros = n === 4 ? 2 : 1;
    const traseiros = Math.max(1, Math.min(3, n - dianteiros));
    const xFrente = 52, xTras = 250, xCarroceria = 96;
    desenho = (
      <>
        {/* cabine */}
        <path d="M20 84 V52 l14 -22 h44 v54 z" className="fill-muted stroke-foreground/60" strokeWidth={1.5} />
        <path d="M38 36 h30 v16 h-40 z" className="fill-background stroke-foreground/40" strokeWidth={1} />
        {/* carroceria */}
        <rect x={xCarroceria} y={22} width={234} height={56} rx={2} className="fill-muted stroke-foreground/60" strokeWidth={1.5} />
        <text x={xCarroceria + 117} y={54} textAnchor="middle" fontSize={11} className="fill-muted-foreground">carroceria</text>
        {/* chassi */}
        <rect x={20} y={78} width={310} height={6} className="fill-foreground/40" />
        <Rodas centro={xFrente} quantidade={dianteiros} />
        <Rodas centro={xTras} quantidade={traseiros} />
        <Cota de={xFrente} ate={xTras} y={122} letra="A" deY={Y_RODA} ateY={Y_RODA} />
        <Cota de={xFrente} ate={xCarroceria} y={10} letra="B" deY={Y_RODA} ateY={22} />
      </>
    );
  } else {
    const tracao = n === 5 ? 1 : 2;
    const eixosCarreta = Math.max(1, Math.min(4, n - 1 - tracao));
    const xCarroceria = 84, xPino = 112, xCarreta = 290;
    desenho = (
      <>
        {/* cavalo */}
        <path d="M12 84 V50 l12 -20 h40 v54 z" className="fill-muted stroke-foreground/60" strokeWidth={1.5} />
        <rect x={12} y={78} width={118} height={6} className="fill-foreground/40" />
        <Rodas centro={34} quantidade={1} />
        <Rodas centro={104} quantidade={tracao} />
        {/* carreta */}
        <rect x={xCarroceria} y={20} width={262} height={52} rx={2} className="fill-muted stroke-foreground/60" strokeWidth={1.5} />
        <text x={xCarroceria + 140} y={50} textAnchor="middle" fontSize={11} className="fill-muted-foreground">carroceria</text>
        <rect x={xCarroceria} y={72} width={262} height={5} className="fill-foreground/40" />
        {/* pino-rei */}
        <path d={`M${xPino - 5} 72 h10 l-5 8 z`} className="fill-primary" />
        <text x={xPino + 9} y={68} fontSize={9} className="fill-muted-foreground">pino-rei</text>
        <Rodas centro={xCarreta} quantidade={eixosCarreta} />
        <Cota de={xPino} ate={xCarreta} y={122} letra="A" deY={80} ateY={Y_RODA} />
        <Cota de={xCarroceria} ate={xPino} y={9} letra="B" deY={20} ateY={72} />
      </>
    );
  }

  return (
    <figure className="rounded-md border bg-muted/30 p-3" data-testid="desenho-distancia-eixos">
      <svg viewBox="0 0 360 134" role="img" className="w-full max-w-md mx-auto h-auto"
        aria-label={carreta
          ? "Desenho da carreta: A vai do pino-rei ao centro dos eixos da carreta; B vai do início da carroceria ao pino-rei"
          : "Desenho do caminhão: A vai do eixo dianteiro ao centro dos eixos traseiros; B vai do eixo dianteiro ao início da carroceria"}>
        {desenho}
      </svg>
      <figcaption className="mt-2 space-y-0.5 text-xs text-muted-foreground">
        {carreta ? (
          <>
            <p><strong className="text-primary">A</strong> — do pino-rei (engate da carreta no cavalo) até o centro dos eixos da carreta.</p>
            <p><strong className="text-primary">B</strong> — do início da carroceria (parede da frente) até o pino-rei.</p>
          </>
        ) : (
          <>
            <p><strong className="text-primary">A</strong> — do centro da roda dianteira até o centro da roda traseira. Com dois ou três eixos juntos, meça até o meio do conjunto.</p>
            <p><strong className="text-primary">B</strong> — do centro da roda dianteira até o início da carroceria (parede da frente, por dentro).</p>
          </>
        )}
        <p>Meça com a trena no chão, em linha reta, e informe em centímetros.</p>
      </figcaption>
    </figure>
  );
}
