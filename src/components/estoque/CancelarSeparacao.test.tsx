import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BotaoCancelarPreparacao } from './CancelarSeparacao';
const { rpc } = vi.hoisted(() => ({ rpc:vi.fn() }));
vi.mock('@/integrations/supabase/client',()=>({supabase:{rpc,auth:{getUser:async()=>({data:{user:null}})}}}));

describe('cancelamento da preparação do pedido',()=>{
  beforeEach(()=>{
    Element.prototype.scrollIntoView = vi.fn();
    rpc.mockReset();
    rpc.mockImplementation((nome: string) => nome === 'estoque_locais_cancelamento' ? {range: (inicio: number) => Promise.resolve({data: inicio === 0 ? [{id:'vaga-1',deposito:'SL',codigo:'CHÃO · F02'}] : [],error:null})} : Promise.resolve({error:null}));
  });
  function mostrar(pedidoId: string, onFeito: () => void) {
    return render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><BotaoCancelarPreparacao pedidoId={pedidoId} onFeito={onFeito} /></QueryClientProvider>);
  }
  async function escolher() {
    const seletor = await screen.findByRole('combobox', {name:'Posição de separação *'});
    await waitFor(()=>expect(seletor).not.toBeDisabled());
    fireEvent.keyDown(seletor,{key:'ArrowDown'});
    fireEvent.click(await screen.findByRole('option',{name:'SL — CHÃO · F02'}));
  }
  it('não cancela sem local e só envia depois da confirmação',async()=>{
    const feito=vi.fn();
    mostrar('p1', feito);
    fireEvent.click(screen.getByRole('button',{name:'Cancelar preparação do pedido'}));
    const continuar=screen.getByRole('button',{name:'Continuar'});
    expect(continuar).toBeDisabled();
    await escolher();
    fireEvent.click(continuar);
    expect(rpc.mock.calls.filter(([nome])=>nome==='estoque_cancelar_separacao')).toHaveLength(0);
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Local informado: SL — CHÃO · F02');
    fireEvent.click(screen.getByRole('button',{name:/^Cancelar separação$/}));
    await waitFor(()=>expect(feito).toHaveBeenCalledOnce());
    expect(rpc).toHaveBeenCalledWith('estoque_cancelar_separacao',{p_orcamento:'p1',p_local_material:'vaga-1'});
  });
  it('Voltar na confirmação não cancela nada',async()=>{
    mostrar('p2', ()=>{});
    fireEvent.click(screen.getByRole('button',{name:'Cancelar preparação do pedido'}));
    await escolher();
    fireEvent.click(screen.getByRole('button',{name:'Continuar'}));
    fireEvent.click(screen.getByRole('button',{name:'Voltar'}));
    expect(rpc.mock.calls.filter(([nome])=>nome==='estoque_cancelar_separacao')).toHaveLength(0);
  });
});