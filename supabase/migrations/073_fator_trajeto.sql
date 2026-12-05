-- 073 · Fator de trajeto: a distância em linha reta vezes um fator da loja (ex.: 1,3), para chegar
-- perto do caminho de verdade pelas ruas. Os km das zonas passam a valer como "km de trajeto".

alter table public.stores add column if not exists fator_trajeto numeric(3, 2) not null default 1
  check (fator_trajeto between 1 and 2);

create or replace function public.resolve_delivery(p_store uuid, p_lon double precision, p_lat double precision)
returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare
  v_pt geometry := st_setsrid(st_makepoint(p_lon, p_lat), 4326);
  v_loja geometry;
  v_dist numeric;
  v_bairro record;
  v_mun record;
  v_zona record;
  v_taxa_bairro numeric;
  v_zona_km uuid;
  v_fator numeric;
begin
  select z.* into v_zona from delivery_zones z where false;  -- começa sem zona
  select localizacao, coalesce(fator_trajeto, 1) into v_loja, v_fator from stores where id = p_store;
  if v_loja is not null then
    -- linha reta × fator de trajeto da loja (1 = linha reta; 1,3 ≈ caminho pelas ruas na cidade)
    v_dist := round((st_distance(v_loja::geography, v_pt::geography) / 1000)::numeric * v_fator, 2);
  end if;
  select b.id, b.nome, b.municipio_nome into v_bairro from geo_bairros b where st_contains(b.geom, v_pt) limit 1;
  select m.cod_ibge, m.nome into v_mun from geo_municipios m where st_contains(m.geom, v_pt) limit 1;

  -- 1) bairro marcado numa zona (pode ter taxa própria)
  if v_bairro.id is not null then
    select z.* into v_zona from zone_bairros zb join delivery_zones z on z.id = zb.zone_id
    where zb.store_id = p_store and zb.bairro_id = v_bairro.id;
    select zb.taxa into v_taxa_bairro from zone_bairros zb where zb.store_id = p_store and zb.bairro_id = v_bairro.id;
  end if;
  -- 2) município inteiro numa zona
  if v_zona.id is null and v_mun.cod_ibge is not null then
    select z.* into v_zona from zone_municipios zm join delivery_zones z on z.id = zm.zone_id
    where zm.store_id = p_store and zm.municipio_cod = v_mun.cod_ibge;
  end if;
  -- bairro numa zona com km: vale a distância real, nos dois sentidos.
  -- A parte do bairro dentro de um círculo menor fica com a zona menor; a que passa do km fica com a próxima.
  if v_zona.id is not null and v_zona.raio_km is not null and v_dist is not null then
    select z.id into v_zona_km from delivery_zones z
    where z.store_id = p_store and z.raio_km is not null and v_dist <= z.raio_km
    order by z.raio_km limit 1;
    if v_zona_km is distinct from v_zona.id then
      select z.* into v_zona from delivery_zones z where z.id = v_zona_km;  -- sem zona que cubra: não entrega
      v_taxa_bairro := null;  -- a taxa própria do bairro vale só dentro da zona dele
    end if;
  end if;
  -- 3) zona por distância, só onde o IBGE não tem bairro (nos outros lugares vale o bairro marcado)
  if v_zona.id is null and v_dist is not null and v_bairro.id is null then
    select z.* into v_zona from delivery_zones z
    where z.store_id = p_store and z.raio_km is not null and v_dist <= z.raio_km
    order by z.raio_km limit 1;
  end if;

  return jsonb_build_object(
    'atende', v_zona.id is not null,
    'bairro_id', v_bairro.id,
    'bairro', coalesce(v_bairro.nome, v_mun.nome),
    'municipio', coalesce(v_bairro.municipio_nome, v_mun.nome),
    'distancia_km', v_dist,
    'zona_id', v_zona.id,
    'zona', v_zona.nome,
    'taxa', coalesce(v_taxa_bairro, v_zona.taxa),
    'tempo_min', v_zona.tempo_min,
    'tempo_max', v_zona.tempo_max,
    'pedido_minimo', v_zona.pedido_minimo,
    'gratis_acima', v_zona.gratis_acima
  );
end $$;
