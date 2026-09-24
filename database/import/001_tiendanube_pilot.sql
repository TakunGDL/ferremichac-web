-- FerreMichac Tiendanube pilot import
-- Imports 15 representative products (67 variant rows) from staging into the normalized catalog.
-- Safe to run only while the normalized catalog is still empty.

begin;

do $$
declare
  v_rows bigint;
  v_products bigint;
  v_missing_sku bigint;
  v_final_rows bigint;
begin
  select count(*),
         count(distinct url_identifier),
         count(*) filter (where nullif(btrim(sku), '') is null)
    into v_rows, v_products, v_missing_sku
  from ferremichac_import.tiendanube_products_raw;

  if v_rows <> 1784 or v_products <> 1177 or v_missing_sku <> 17 then
    raise exception
      'Preflight failed. Expected staging 1784 rows / 1177 products / 17 missing SKU; got % / % / %',
      v_rows, v_products, v_missing_sku;
  end if;

  select
    (select count(*) from ferremichac.products) +
    (select count(*) from ferremichac.variants) +
    (select count(*) from ferremichac.categories) +
    (select count(*) from ferremichac.product_categories) +
    (select count(*) from ferremichac.inventory)
    into v_final_rows;

  if v_final_rows <> 0 then
    raise exception
      'Pilot import requires an empty normalized catalog. Current row total: %',
      v_final_rows;
  end if;
end
$$;

create temp table _pilot_slugs (
  slug text primary key
) on commit drop;

insert into _pilot_slugs (slug) values
  ('seper-pintura-en-aerosol-de-byp-168wn'),
  ('brocha-practica-mango-de-plastico'),
  ('cable-de-cobre-thhw-ls-volteck-maxima-seguridad-y-eficiencia'),
  ('tapon-pvc-61'),
  ('portacandado-acero-zincado-3-1-4'),
  ('juego-de-puntas-destornillador-32pz1'),
  ('juego-de-39pzs-de-herramientas'),
  ('flotador-electrico-3m1'),
  ('escalera-tipo-tijera-de-aluminio1'),
  ('centro-de-carga-metalico-1-polo-de-sobreponer'),
  ('pintura-en-aerosol-400ml-pretul'),
  ('flexometro-gripper-contra-impactos-3-m-1oalt'),
  ('flexometro-truper-gripper-3m1'),
  ('fumigador-manual-tipo-mochila-15-litros-10udp'),
  ('fumigador-de-15-l-manual-de-mochila1');

do $$
declare
  v_pilot_products bigint;
  v_pilot_rows bigint;
begin
  select count(distinct r.url_identifier), count(*)
    into v_pilot_products, v_pilot_rows
  from ferremichac_import.tiendanube_products_raw r
  join _pilot_slugs p on p.slug = r.url_identifier;

  if v_pilot_products <> 15 or v_pilot_rows <> 67 then
    raise exception
      'Pilot selection mismatch. Expected 15 products / 67 rows; got % / %',
      v_pilot_products, v_pilot_rows;
  end if;
end
$$;

-- Product-level source values are present on the first Tiendanube row and blank
-- on continuation rows. MAX(NULLIF(...)) safely recovers the non-empty value.
create temp view _pilot_product_source as
select
  r.url_identifier,
  max(nullif(btrim(r.name), '')) as name,
  max(nullif(btrim(r.categories), '')) as categories,
  max(nullif(btrim(r.show_online), '')) as show_online,
  max(nullif(btrim(r.free_shipping), '')) as free_shipping,
  max(nullif(r.description, '')) as description,
  max(nullif(btrim(r.tags), '')) as tags,
  max(nullif(btrim(r.seo_title), '')) as seo_title,
  max(nullif(btrim(r.seo_description), '')) as seo_description,
  max(nullif(btrim(r.brand), '')) as brand,
  max(nullif(btrim(r.physical_product), '')) as physical_product,
  max(nullif(btrim(r.visibility), '')) as visibility
from ferremichac_import.tiendanube_products_raw r
join _pilot_slugs p on p.slug = r.url_identifier
group by r.url_identifier;

-- Categories used by the pilot.
with category_names as (
  select distinct btrim(x.category_name) as name
  from _pilot_product_source ps
  cross join lateral regexp_split_to_table(ps.categories, ',') as x(category_name)
  where ps.categories is not null
    and nullif(btrim(x.category_name), '') is not null
)
insert into ferremichac.categories (name, slug, active)
select
  name,
  trim(both '-' from regexp_replace(
    translate(lower(name), 'áéíóúüñ', 'aeiouun'),
    '[^a-z0-9]+',
    '-',
    'g'
  )) as slug,
  true
from category_names
order by name;

-- Products.
insert into ferremichac.products (
  slug,
  name,
  description,
  brand,
  tags,
  seo_title,
  seo_description,
  published,
  free_shipping,
  physical,
  source_system,
  source_product_key
)
select
  ps.url_identifier,
  ps.name,
  ps.description,
  ps.brand,
  case
    when ps.tags is null then '{}'::text[]
    else regexp_split_to_array(ps.tags, '\\s*,\\s*')
  end,
  ps.seo_title,
  ps.seo_description,
  (
    upper(coalesce(ps.show_online, 'NO')) in ('SÍ', 'SI')
    and lower(coalesce(ps.visibility, '')) = 'visible'
  ),
  upper(coalesce(ps.free_shipping, 'NO')) in ('SÍ', 'SI'),
  upper(coalesce(ps.physical_product, 'SÍ')) not in ('NO', 'FALSE', '0'),
  'tiendanube',
  ps.url_identifier
from _pilot_product_source ps
order by ps.url_identifier;

-- Product/category relationships.
insert into ferremichac.product_categories (product_id, category_id)
select distinct
  p.id,
  c.id
from _pilot_product_source ps
join ferremichac.products p
  on p.source_product_key = ps.url_identifier
cross join lateral regexp_split_to_table(ps.categories, ',') as x(category_name)
join ferremichac.categories c
  on c.name = btrim(x.category_name)
where ps.categories is not null
  and nullif(btrim(x.category_name), '') is not null;

-- One normalized variant per raw Tiendanube row.
insert into ferremichac.variants (
  product_id,
  sku,
  barcode,
  mpn,
  attributes,
  price,
  promotional_price,
  cost,
  currency,
  weight_kg,
  height_cm,
  width_cm,
  depth_cm,
  active,
  source_row_number
)
select
  p.id,
  nullif(btrim(r.sku), ''),
  nullif(btrim(r.barcode), ''),
  nullif(btrim(r.mpn), ''),
  (
    case
      when nullif(btrim(r.property_1_name), '') is not null
       and nullif(btrim(r.property_1_value), '') is not null
      then jsonb_build_object(btrim(r.property_1_name), btrim(r.property_1_value))
      else '{}'::jsonb
    end
    ||
    case
      when nullif(btrim(r.property_2_name), '') is not null
       and nullif(btrim(r.property_2_value), '') is not null
      then jsonb_build_object(btrim(r.property_2_name), btrim(r.property_2_value))
      else '{}'::jsonb
    end
    ||
    case
      when nullif(btrim(r.property_3_name), '') is not null
       and nullif(btrim(r.property_3_value), '') is not null
      then jsonb_build_object(btrim(r.property_3_name), btrim(r.property_3_value))
      else '{}'::jsonb
    end
  ),
  case
    when nullif(btrim(r.price), '') is null then null
    else replace(btrim(r.price), ',', '')::numeric(12,2)
  end,
  case
    when nullif(btrim(r.promotional_price), '') is null then null
    else replace(btrim(r.promotional_price), ',', '')::numeric(12,2)
  end,
  case
    when nullif(btrim(r.cost), '') is null then null
    else replace(btrim(r.cost), ',', '')::numeric(12,2)
  end,
  'MXN',
  case when nullif(btrim(r.weight_kg), '') is null then null else replace(btrim(r.weight_kg), ',', '')::numeric(10,3) end,
  case when nullif(btrim(r.height_cm), '') is null then null else replace(btrim(r.height_cm), ',', '')::numeric(10,2) end,
  case when nullif(btrim(r.width_cm), '') is null then null else replace(btrim(r.width_cm), ',', '')::numeric(10,2) end,
  case when nullif(btrim(r.depth_cm), '') is null then null else replace(btrim(r.depth_cm), ',', '')::numeric(10,2) end,
  true,
  r.raw_id::integer
from ferremichac_import.tiendanube_products_raw r
join _pilot_slugs s on s.slug = r.url_identifier
join ferremichac.products p on p.source_product_key = r.url_identifier
order by r.raw_id;

-- Inventory for MAIN. A missing source stock is treated conservatively as 0.
insert into ferremichac.inventory (
  variant_id,
  location_id,
  quantity,
  reserved_quantity
)
select
  v.id,
  l.id,
  coalesce(
    nullif(replace(btrim(r.stock), ',', ''), '')::integer,
    0
  ),
  0
from ferremichac_import.tiendanube_products_raw r
join _pilot_slugs s on s.slug = r.url_identifier
join ferremichac.variants v on v.source_row_number = r.raw_id::integer
cross join ferremichac.locations l
where l.code = 'MAIN'
order by r.raw_id;

commit;

-- Post-import verification.
select
  (select count(*) from ferremichac.products) as products,
  (select count(*) from ferremichac.variants) as variants,
  (select count(*) from ferremichac.categories) as categories,
  (select count(*) from ferremichac.product_categories) as product_categories,
  (select count(*) from ferremichac.inventory) as inventory_rows,
  (select count(*) from ferremichac.products where published) as published_products,
  (select count(*) from ferremichac.products where not published) as unpublished_products,
  (select count(*) from ferremichac.variants where sku is null) as variants_without_sku;

select
  p.name,
  count(v.id) as variants,
  min(v.price) as min_price,
  max(v.price) as max_price,
  sum(i.quantity) as total_stock,
  p.published
from ferremichac.products p
join ferremichac.variants v on v.product_id = p.id
join ferremichac.inventory i on i.variant_id = v.id
group by p.id, p.name, p.published
order by variants desc, p.name;
