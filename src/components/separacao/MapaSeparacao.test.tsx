import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MapaSeparacao } from './MapaSeparacao';
describe('escolha visual de vaga', () => {
  it('seleciona somente posições disponíveis por clique ou teclado', () => {
    const escolher = vi.fn();
    render(<MapaSeparacao obstaculos={[]} trecho={[]} descricao="Vagas" selecionaveis={['livre']} onSelecionar={escolher} marcas={[
      { id: 'livre', x: 0, z: 0, tipo: 'vaga', rotulo: 'SEP 1' },
      { id: 'ocupada', x: 2, z: 0, tipo: 'vaga', rotulo: 'SEP 2' },
    ]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Escolher vaga SEP 1' }));
    fireEvent.keyDown(screen.getByRole('button', { name: 'Escolher vaga SEP 1' }), { key: 'Enter' });
    fireEvent.click(screen.getByText('SEP 2'));
    expect(escolher.mock.calls).toEqual([['livre'], ['livre']]);
    expect(screen.queryByRole('button', { name: 'Escolher vaga SEP 2' })).not.toBeInTheDocument();
  });
});
