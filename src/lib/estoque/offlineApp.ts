export function contextoSemWorker(url: URL, prod: boolean, iframe: boolean) {
  const host = url.hostname.toLowerCase();
  return !prod || iframe || url.searchParams.get('sw') === 'off'
    || /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+\.(?:lovable\.app|gpt-eng\.com|gptengineer\.run)$/.test(host)
    || /^project--.+-dev\.(?:lovable\.app|gpt-eng\.com|gptengineer\.run)$/.test(host)
    || /^live--[0-9a-f-]{36}(?:-thr[_-][a-z0-9]+)?\.[^.]+\.(?:lovable\.app|gpt-eng\.com|gptengineer\.run)$/.test(host)
    || /(^|\.)(?:lovableproject(?:-dev)?\.com|beta\.lovable\.dev)$/.test(host);
}
export async function registrarOfflineApp() {
  if (!('serviceWorker' in navigator)) return;
  if (contextoSemWorker(new URL(location.href), import.meta.env.PROD, window.self !== window.top)) {
    for (const r of await navigator.serviceWorker.getRegistrations()) {
      if ([r.active, r.installing, r.waiting].some(w => w && new URL(w.scriptURL).pathname === '/sw.js')) await r.unregister();
    }
    return;
  }
  await navigator.serviceWorker.register('/sw.js');
}
export async function prepararPaginaOffline() {
  if (contextoSemWorker(new URL(location.href), import.meta.env.PROD, window.self !== window.top)) return false;
  const registro = await navigator.serviceWorker.ready;
  if (!registro.active) throw new Error('Aguarde a preparação do aplicativo e tente novamente.');
  const resposta = await fetch('/separacao', { cache: 'reload' });
  if (!resposta.ok) throw new Error('Não foi possível preparar a tela offline.');
  await (await caches.open('pilar-separacao-paginas')).put('/separacao', resposta);
  return true;
}