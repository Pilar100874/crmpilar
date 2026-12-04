import { simularCarga } from './planejamentoCarga';
import { sugerirVeiculosParaCarga } from './sugerirVeiculoCarga';

self.onmessage = (e) => {
  try {
    if (e.data?.tipo === 'sugerir_veiculos') {
      const sugestoes = sugerirVeiculosParaCarga(e.data.veiculos, e.data.linhas, (progresso) => {
        self.postMessage({ tipo: 'progresso', ...progresso });
      });
      self.postMessage({ tipo: 'concluido', sugestoes });
      return;
    }
    self.postMessage({ resultado: simularCarga(e.data.veiculo, e.data.linhas) });
  } catch (erro) {
    self.postMessage({
      tipo: 'erro',
      erro: erro instanceof Error ? erro.message : 'Falha ao simular a carga.',
    });
  }
};
