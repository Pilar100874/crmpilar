create or replace function public.logistica_unidades_visiveis()
returns table (id uuid, nome text)
language sql stable security definer set search_path = public
as $$
  with permitidas as (
    select u.id, u.nome, u.estabelecimento_id,
      exists (select 1 from public.veiculos v where v.estabelecimento_id = u.estabelecimento_id) as tem_veiculo
    from public.unidades u
    where auth.uid() is not null
      and (
        u.estabelecimento_id = public.get_user_estabelecimento_id(auth.uid())
        or (
          (exists (select 1 from public.administradores a where a.id = auth.uid())
            or public.has_role(auth.uid(), 'admin'::public.app_role))
          and exists (select 1 from public.veiculos v where v.estabelecimento_id = u.estabelecimento_id)
        )
      )
  )
  select p.id, p.nome::text
  from permitidas p
  where p.tem_veiculo or not exists (select 1 from permitidas x where x.tem_veiculo)
  order by p.nome
$$;

revoke all on function public.logistica_unidades_visiveis() from public, anon;
grant execute on function public.logistica_unidades_visiveis() to authenticated, service_role;