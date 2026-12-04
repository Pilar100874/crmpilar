import type { SentidoObrigatorioCarga } from "@/lib/cubagem/planejamentoCarga";

type Ponto = [number, number, number];
const projetar = ([l, w, h]: Ponto) => [50 + l - w * 0.65, 38 + l * 0.28 + w * 0.4 - h] as const;
const pontos = (lista: Ponto[]) => lista.map(p => projetar(p).join(",")).join(" ");

export function ExemploSentidoCarga({ sentido = "livre", cilindro = false }: {
  sentido?: SentidoObrigatorioCarga;
  cilindro?: boolean;
}) {
  const deitado = sentido === "deitado_longitudinal" || sentido === "deitado_transversal";
  const atravessado = sentido === "transversal" || sentido === "deitado_transversal";
  const automatico = sentido === "livre";
  const l = deitado ? (atravessado ? 20 : 48) : (atravessado ? 20 : 32);
  const w = atravessado ? (deitado ? 32 : 30) : 18;
  const h = deitado ? 18 : 34;
  const a = 56 - l / 2;
  const b = 20 - w / 2;
  const face = (ps: Ponto[], opacite: number) => <polygon points={pontos(ps)} fill="currentColor" fillOpacity={opacite} stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" />;
  const eixo: Ponto = deitado ? (atravessado ? [0, 1, 0] : [1, 0, 0]) : [0, 0, 1];
  const tamanho = deitado ? (atravessado ? 30 : 46) : 34;
  const centro: Ponto = [56, 20, deitado ? 10 : 17];
  const anel = (lado: number, raio = 10) => Array.from({ length: 32 }, (_, i) => {
    const t = i * Math.PI / 16;
    const p: Ponto = centro.map((v, j) => v + eixo[j] * lado * tamanho / 2) as Ponto;
    if (eixo[2]) { p[0] += Math.cos(t) * raio; p[1] += Math.sin(t) * raio; }
    else if (eixo[0]) { p[1] += Math.cos(t) * raio; p[2] += Math.sin(t) * raio; }
    else { p[0] += Math.cos(t) * raio; p[2] += Math.sin(t) * raio; }
    return projetar(p);
  });
  const fundo = anel(-1);
  const frente = anel(1);
  const superficie = [...fundo, ...frente].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const contorno: (readonly [number, number])[] = [];
  for (const p of superficie) {
    while (contorno.length >= 2) {
      const a = contorno[contorno.length - 2]; const b = contorno[contorno.length - 1];
      if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
      contorno.pop();
    }
    contorno.push(p);
  }
  const inferior = contorno.length;
  for (const p of superficie.slice().reverse()) {
    while (contorno.length > inferior) {
      const a = contorno[contorno.length - 2]; const b = contorno[contorno.length - 1];
      if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
      contorno.pop();
    }
    contorno.push(p);
  }
  const caminho = (ps: (readonly [number, number])[]) => ps.map(p => p.join(",")).join(" ");

  return (
    <svg viewBox="0 0 174 110" className="h-20 w-32 shrink-0 text-muted-foreground" role="img" aria-label={`Exemplo do produto ${automatico ? "com sentido automático" : deitado ? "deitado" : "em pé"}${automatico ? "" : atravessado ? ", atravessado no veículo" : ", ao longo do veículo"}`}>
      <ellipse cx="85" cy="85" rx="73" ry="10" className="fill-muted" />
      <g stroke="currentColor" strokeWidth="1" strokeLinejoin="round">
        <polygon points={pontos([[0,0,0],[100,0,0],[100,40,0],[0,40,0]])} className="fill-muted" />
        <polygon points={pontos([[0,40,0],[100,40,0],[100,40,-5],[0,40,-5]])} fill="currentColor" fillOpacity="0.3" />
        <path d="M14 51V30l9-13 23 7v22" className="fill-muted" />
        <path d="M23 17l-6 12 12 4V20z" className="fill-background" />
        <path d="M29 20l17 4v11l-17-5z" className="fill-background" />
        <path d="M15 38l12 5v13l-12-5z" fill="currentColor" fillOpacity="0.2" />
        <path d="M29 34v20M33 38l5 1M12 52l16 6" fill="none" />
        {[31,106,132].map((x,i)=><g key={x}><ellipse cx={x} cy={i ? 82-(i-1)*7 : 62} rx="6" ry="8" className="fill-foreground"/><ellipse cx={x} cy={i ? 82-(i-1)*7 : 62} rx="2.5" ry="4" className="fill-background"/></g>)}
        <polyline points={pontos([[0,0,0],[0,0,40],[100,0,40],[100,0,0]])} fill="none" strokeOpacity="0.35" />
        <polyline points={pontos([[0,40,0],[0,40,40],[100,40,40],[100,40,0]])} fill="none" strokeOpacity="0.35" />
        <path d={`M${projetar([0,0,40])}L${projetar([0,40,40])}M${projetar([100,0,40])}L${projetar([100,40,40])}`} fill="none" strokeOpacity="0.35" />
      </g>
      <g className="text-primary" strokeDasharray={automatico ? "3 2" : undefined}>
        {cilindro ? <>
          <polygon points={caminho(contorno)} fill="currentColor" fillOpacity="0.4" stroke="currentColor" strokeWidth="1.1" />
          <polygon points={caminho(frente)} className="fill-background" stroke="currentColor" strokeWidth="1.2" />
          <polygon points={caminho(frente)} fill="currentColor" fillOpacity="0.2" />
          <polygon points={caminho(anel(1,3))} fill="currentColor" fillOpacity="0.6" />
        </> : <>
          {face([[a,b,0],[a+l,b,0],[a+l,b,h],[a,b,h]],0.3)}
          {face([[a+l,b,0],[a+l,b+w,0],[a+l,b+w,h],[a+l,b,h]],0.5)}
          {face([[a,b,h],[a+l,b,h],[a+l,b+w,h],[a,b+w,h]],0.15)}
        </>}
      </g>
      {automatico && <g className="text-primary" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M76 17a12 8 0 0 1 21 5M99 17l-2 5-6-1M97 32a12 8 0 0 1-21-5M74 32l2-5 6 1" /></g>}
      <g fill="currentColor" fontSize="9" fontWeight="500"><text x="5" y="105">Cabine</text><text x="145" y="105">Porta</text></g>
    </svg>
  );
}
