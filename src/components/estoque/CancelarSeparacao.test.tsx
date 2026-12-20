import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BotaoCancelarPreparacao } from './CancelarSeparacao';
const { rpc } = vi.hoisted(() => ({ rpc:vi.fn() }));
vi.mock('@/integrations/supabase/client',()=>({supabase:{rpc,auth:{getUser:async()=>({data:{user:null}})}}}));

describe('cancelamento da preparação do pedido',()=>{
  beforeEach(()=>rpc.mockReset());
  it('não cancela sem local e só envia depois da confirmação',async()=>{
    rpc.mockResolvedValue({error:null});
    const feito=vi.fn();
    render(<BotaoCancelarPreparacao pedidoId="p1" onFeito={feito} />);
    fireEvent.click(screen.getByRole('button',{name:'Cancelar preparação do pedido'}));
    const continuar=screen.getByRole('button',{name:'Continuar'});
    expect(continuar).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox',{name:'Local onde os produtos foram colocados *'}),{target:{value:'   Depósito SL, vaga F02   '}});
    fireEvent.click(continuar);
    expect(rpc).not.toHaveBeenCalled();
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Local informado: Depósito SL, vaga F02');
    fireEvent.click(screen.getByRole('button',{name:/^Cancelar separação$/}));
    await waitFor(()=>expect(feito).toHaveBeenCalledOnce());
    expect(rpc).toHaveBeenCalledWith('estoque_cancelar_separacao',{p_orcamento:'p1',p_local_material:'Depósito SL, vaga F02'});
  });
  it('Voltar na confirmação não cancela nada',()=>{
    render(<BotaoCancelarPreparacao pedidoId="p2" onFeito={()=>{}} />);
    fireEvent.click(screen.getByRole('button',{name:'Cancelar preparação do pedido'}));
    fireEvent.change(screen.getByRole('textbox',{name:'Local onde os produtos foram colocados *'}),{target:{value:'F01'}});
    fireEvent.click(screen.getByRole('button',{name:'Continuar'}));
    fireEvent.click(screen.getByRole('button',{name:'Voltar'}));
    expect(rpc).not.toHaveBeenCalled();
  });
});