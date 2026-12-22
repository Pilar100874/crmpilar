import { simularCarga } from './planejamentoCarga';
import { organizarCargaProduto } from './cargaProdutoRapida';
import { sugerirVeiculosParaCarga } from './sugerirVeiculoCarga';
import { analisarCargaOrcamento, calcularSugestoesAumentoItem } from './otimizacaoCargaOrcamento';

self.onmessage = (e) => {
  try {
    if (e.data?.tipo === 'sugerir_veiculos') {
      const sugestoes = sugerirVeiculosParaCarga(e.data.veiculos, e.data.linhas, (progresso) => {
        self.postMessage({ tipo: 'progresso', ...progresso });
      });
      self.postMessage({ tipo: 'concluido', sugestoes });
      return;
    }
    if (e.data?.tipo === 'analisar_orcamento') {
      const analise = analisarCargaOrcamento(e.data.veiculos, e.data.linhas, (progresso) => {
        self.postMessage({ tipo: 'progresso', ...progresso });
      });
      self.postMessage({ tipo: 'analise_orcamento', analise });
      return;
    }
    if (e.data?.tipo === 'sugestoes_aumento') {
      const sugestoesAumento = calcularSugestoesAumentoItem(e.data.veiculo, e.data.linhas, e.data.resultadoBase ?? null);
      self.postMessage({ tipo: 'sugestoes_aumento', sugestoesAumento });
      return;
    }
    if (e.data?.tipo === 'carga_produto') {
      // Um só produto: repete a seção já organizada em vez de calcular volume a volume.
      self.postMessage({ tipo: 'carga_produto', ...organizarCargaProduto(e.data.veiculo, e.data.linha) });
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
