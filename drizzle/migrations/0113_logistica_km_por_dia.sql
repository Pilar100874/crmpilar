create index if not exists idx_veiculo_posicoes_veiculo_data on public.veiculo_posicoes (veiculo_id, data_hora);

create or replace function public.logistica_km_por_dia(
  p_veiculos uuid[], p_inicio timestamptz, p_fim timestamptz, p_dias date[]
)
returns table (veiculo_id uuid, dia date, km numeric, primeira timestamptz, ultima timestamptz, trilha jsonb)
language sql stable security invoker set search_path = public
as $$
  with f as (
    select p.veiculo_id as vid, p.lat, p.lng, coalesce(p.velocidade, 0) as v, p.data_hora as dh,
           (p.data_hora at time zone 'America/Sao_Paulo')::date as d
    from public.veiculo_posicoes p
    where p.veiculo_id = any(p_veiculos)
      and p.data_hora >= p_inicio and p.data_hora < p_fim
      and p.lat is not null and p.lng is not null
      and not (p.lat = 0 and p.lng = 0)
  ), s as (
    select f.*, lag(f.lat) over w as plat, lag(f.lng) over w as plng,
           lag(f.v) over w as pv, lag(f.dh) over w as pdh
    from f where f.d = any(p_dias)
    window w as (partition by f.vid, f.d order by f.dh)
  ), g as (
    select s.*,
      2 * 6371 * asin(least(1, sqrt(
        power(sin(radians(s.lat - s.plat) / 2), 2)
        + cos(radians(s.plat)) * cos(radians(s.lat)) * power(sin(radians(s.lng - s.plng) / 2), 2)
      ))) as seg,
      extract(epoch from s.dh - s.pdh) as segundos
    from s where s.plat is not null
  ), m as (
    select g.*,
      row_number() over (partition by g.vid, g.d order by g.dh) as rn,
      count(*) over (partition by g.vid, g.d) as n
    from g
    where (greatest(g.v, g.pv) > 5 or g.seg >= 0.3)
      and (g.segundos <= 0 or g.seg / (g.segundos / 3600.0) <= 180)
  )
  select m.vid, m.d, round(sum(m.seg)::numeric, 2), min(m.dh), max(m.dh),
    jsonb_agg(jsonb_build_array(round(m.lat::numeric, 5), round(m.lng::numeric, 5)) order by m.dh)
      filter (where m.rn = 1 or m.rn = m.n or m.rn % greatest(1, ceil(m.n / 250.0)::int) = 0)
  from m group by m.vid, m.d
$$;

revoke all on function public.logistica_km_por_dia(uuid[], timestamptz, timestamptz, date[]) from public, anon;
grant execute on function public.logistica_km_por_dia(uuid[], timestamptz, timestamptz, date[]) to authenticated, service_role;