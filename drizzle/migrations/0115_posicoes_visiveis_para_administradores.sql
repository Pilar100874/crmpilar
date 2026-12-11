alter policy "Posições visíveis via veículo do estabelecimento" on public.veiculo_posicoes
to authenticated
using (
  exists (
    select 1 from public.veiculos v
    where v.id = veiculo_posicoes.veiculo_id
      and (
        v.estabelecimento_id = public.get_user_estabelecimento_id(auth.uid())
        or exists (select 1 from public.administradores a where a.id = auth.uid())
        or public.has_role(auth.uid(), 'admin'::public.app_role)
      )
  )
);