import { simularCarga } from './planejamentoCarga';
self.onmessage = (e) => {
  try { self.postMessage({ resultado: simularCarga(e.data.veiculo, e.data.linhas) }); }
  catch (erro) { self.postMessage({ erro: erro instanceof Error ? erro.message : 'Falha ao simular a carga.' }); }
};
