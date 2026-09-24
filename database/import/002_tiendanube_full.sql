-- FerreMichac Tiendanube full import
-- Imports the complete validated Tiendanube staging dataset into the normalized catalog.
-- Expected source snapshot: 1784 rows / 1177 products / 17 rows without SKU.
-- This script intentionally preserves duplicate SKUs from the source.

begin;

do $$
declare
  v_rows bigint;
  v_products bigint;
  v_missing_sku bigint;
  v_current_products bigint;
  v_current_variants bigint;
  v_conflicts bigint;
begin
  select
    count(*),
    count(distinct url_identifier),
    count(*) filter (where nullif(btrim(sku), '') is null)
  into v_rows, v_products, v_missing_sku
  from ferremichac_import.tiendanube_products_raw;

  if v_rows <> 1784 or v_products <> 1177 or v_missing_sku <> 17 then
    raise exception
      'Preflight failed. Expected staging 1784 rows / 1177 products / 17 missing SKU; got % / % / %',
      v_rows, v_products, v_missing_sku;
  end if;

  select count(*) into v_conflicts
  from (
    select url_identifier
    from ferremichac_import.tiendanube_products_raw
    group by url_identifier
    having
      count(distinct nullif(btrim(name), '')) > 1
      or count(distinct nullif(btrim(categories), '')) > 1
      or count(distinct nullif(btrim(show_online), '')) > 1
      or count(distinct nullif(btrim(free_shipping), '')) > 1
      or count(distinct nullif(description, '')) > 1
      or count(distinct nullif(btrim(tags), '')) > 1
      or count(distinct nullif(btrim(seo_title), '')) > 1
      or count(distinct nullif(btrim(seo_description), '')) > 1
      or count(distinct nullif(btrim(brand), '')) > 1
      or count(distinct nullif(btrim(physical_product), '')) > 1
      or count(distinct nullif(btrim(visibility), '')) > 1
  ) q;

  if v_conflicts <> 0 then
    raise exception
      'Preflight failed. Found % products with conflicting product-level values across variant rows',
      v_conflicts;
  end if;

  select count(*) into v_current_products from ferremichac.products;
  select count(*) into v_current_variants from ferremichac.variants;

  if not (
    (v_current_products = 15 and v_current_variants = 67)
    or
    (v_current_products = 0 and v_current_variants = 0)
  ) then
    raise exception
      'Full import expects either the validated pilot (15 products / 67 variants) or an empty catalog. Current: % products / % variants',
      v_current_products, v_current_variants;
  end if;
end
$$;

-- Remove only normalized catalog data. Keep locations (including MAIN) intact.
truncate table
  ferremichac.product_categories,
  ferremichac.product_images,
  ferremichac.inventory,
  ferremichac.variants,
  ferremichac.categories,
  ferremichac.products;

create temp view _full_product_source as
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
group by r.url_identifier;

-- Categories.
with category_names as (
  select distinct btrim(x.category_name) as name
  from _full_product_source ps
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
from _full_product_source ps
order by ps.url_identifier;

-- Product/category relationships.
insert into ferremichac.product_categories (product_id, category_id)
select distinct
  p.id,
  c.id
from _full_product_source ps
join ferremichac.products p
  on p.source_product_key = ps.url_identifier
cross join lateral regexp_split_to_table(ps.categories, ',') as x(category_name)
join ferremichac.categories c
  on c.name = btrim(x.category_name)
where ps.categories is not null
  and nullif(btrim(x.category_name), '') is not null;

-- Variants.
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
  replace(btrim(r.price), ',', '')::numeric(12,2),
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
join ferremichac.products p
  on p.source_product_key = r.url_identifier
order by r.raw_id;

-- Inventory for MAIN. One missing source stock is conservatively imported as 0.
insert into ferremichac.inventory (
  variant_id,
  location_id,
  quantity,
  reserved_quantity
)
select
  v.id,
  l.id,
  coalesce(nullif(replace(btrim(r.stock), ',', ''), '')::integer, 0),
  0
from ferremichac_import.tiendanube_products_raw r
join ferremichac.variants v
  on v.source_row_number = r.raw_id::integer
cross join ferremichac.locations l
where l.code = 'MAIN'
order by r.raw_id;

-- Validate final row counts before committing.
do $$
declare
  v_products bigint;
  v_variants bigint;
  v_categories bigint;
  v_product_categories bigint;
  v_inventory bigint;
  v_published bigint;
  v_unpublished bigint;
  v_missing_sku bigint;
begin
  select count(*) into v_products from ferremichac.products;
  select count(*) into v_variants from ferremichac.variants;
  select count(*) into v_categories from ferremichac.categories;
  select count(*) into v_product_categories from ferremichac.product_categories;
  select count(*) into v_inventory from ferremichac.inventory;
  select count(*) filter (where published), count(*) filter (where not published)
    into v_published, v_unpublished
  from ferremichac.products;
  select count(*) into v_missing_sku
  from ferremichac.variants
  where sku is null;

  if v_products <> 1177
    or v_variants <> 1784
    or v_categories <> 12
    or v_product_categories <> 1026
    or v_inventory <> 1784
    or v_published <> 1171
    or v_unpublished <> 6
    or v_missing_sku <> 17
  then
    raise exception
      'Final validation failed. products=% variants=% categories=% product_categories=% inventory=% published=% unpublished=% missing_sku=%',
      v_products, v_variants, v_categories, v_product_categories,
      v_inventory, v_published, v_unpublished, v_missing_sku;
  end if;
end
$$;

commit;

-- Summary.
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
  count(*) as duplicate_skus,
  coalesce(sum(repetitions), 0) as affected_variant_rows
from (
  select sku, count(*) as repetitions
  from ferremichac.variants
  where sku is not null
  group by sku
  having count(*) > 1
) d;
