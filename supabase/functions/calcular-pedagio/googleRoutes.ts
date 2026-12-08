export function montarRotaGoogle(origem: string, destino: string, emissionType = 'GASOLINE') {
  if (!['GASOLINE', 'DIESEL', 'ELECTRIC', 'HYBRID'].includes(emissionType)) throw new Error('Tipo de combustível inválido');
  return {
    origin: { address: origem }, destination: { address: destino },
    travelMode: 'DRIVE', languageCode: 'pt-BR', regionCode: 'BR',
    computeAlternativeRoutes: false, extraComputations: ['TOLLS'],
    routeModifiers: { vehicleInfo: { emissionType } },
  };
}

type GoogleRoute = {
  distanceMeters?: number;
  duration?: string;
  travelAdvisory?: { tollInfo?: { estimatedPrice?: { currencyCode?: string; units?: string; nanos?: number }[] } };
};

export function lerRotaGoogle(data: { routes?: GoogleRoute[] }) {
  const route = data.routes?.[0];
  if (!route || !route.duration || !/^\d+(\.\d+)?s$/.test(route.duration)) throw new Error('Google Routes não retornou uma rota com tempo válido');
  const distance = route.distanceMeters ?? 0;
  if (!Number.isFinite(distance) || distance < 0) throw new Error('Distância inválida retornada pelo Google Routes');
  const toll = route.travelAdvisory?.tollInfo;
  if (toll && !toll.estimatedPrice?.length) throw new Error('Há pedágios nesta rota, mas o Google não informou o preço; informe o valor manualmente');
  let price = 0;
  for (const money of toll?.estimatedPrice ?? []) {
    if (money.currencyCode !== 'BRL') throw new Error('Google retornou pedágio em outra moeda; o cálculo exige reais (BRL)');
    const units = Number(money.units ?? '0');
    const nanos = money.nanos ?? 0;
    if (!Number.isFinite(units) || !Number.isInteger(units) || units < 0 || !Number.isInteger(nanos) || nanos < 0 || nanos >= 1e9) throw new Error('Preço de pedágio inválido retornado pelo Google');
    price += units + nanos / 1e9;
  }
  return { pedagio: price, distanciaKm: distance / 1000, tempoMin: Number(route.duration.slice(0, -1)) / 60 };
}