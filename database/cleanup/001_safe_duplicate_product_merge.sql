\set ON_ERROR_STOP on

-- FerreMichac safe duplicate product consolidation
-- Phase 6.8a
-- Consolidates six high-confidence duplicate products only.
-- It does NOT touch price-conflict, stock-conflict, distinct-product, or manual-review cases.

begin;

create table if not exists ferremichac_import.product_merge_history (
  id bigint generated always as identity primary key,
  canonical_product_id uuid not null,
  duplicate_product_id uuid not null,
  sku text not null,
  canonical_slug text not null,
  duplicate_slug text not null,
  reason text not null,
  canonical_snapshot jsonb not null,
  duplicate_snapshot jsonb not null,
  merged_at timestamptz not null default now()
);

create temp table _merge_plan (
  sku text primary key,
  canonical_slug text not null,
  duplicate_slug text not null,
  reason text not null
);

insert into _merge_plan (sku, canonical_slug, duplicate_slug, reason) values
  ('10362', 'cople-de-pvc', 'cople-pvc-41',
   '4-inch PVC coupling already exists as a variant of the grouped Cople de PVC product.'),
  ('23549', 'juego-de-3-piezas-para-instalar-cerraduras',
   'kit3-brocasierras-para-madera-para-cerradurasblisterpretul',
   'Same SKU, category, price and stock; both are single-variant records for the same 3-piece lock installation kit.'),
  ('45418', 'cople-de-pvc', 'cople-de-pvc-3-41',
   '3/4-inch PVC coupling already exists as a variant of the grouped Cople de PVC product.'),
  ('46200', 'clavija-electrica', 'clavija-sin-tierra-industrial1',
   'Industrial no-ground plug already exists as a variant of the grouped Clavija electrica product.'),
  ('46996', 'temporizadores', 'mini-temporizador-analogico-1-evento-intervalos-de-15-min',
   'Mini 15-minute timer already exists as a variant of the grouped Temporizadores product.'),
  ('58006', 'bolsa-de-estopa-klintek', 'estopa-blanca-500g1',
   'White 500 g estopa already exists as a variant of the grouped Bolsa de estopa product.');

create temp view _resolved_merge_plan as
select
  mp.sku,
  mp.reason,
  cp.id as canonical_product_id,
  cp.slug as canonical_slug,
  dp.id as duplicate_product_id,
  dp.slug as duplicate_slug,
  cv.id as canonical_variant_id,
  dv.id as duplicate_variant_id
from _merge_plan mp
join ferremichac.products cp on cp.slug = mp.canonical_slug
join ferremichac.products dp on dp.slug = mp.duplicate_slug
join ferremichac.variants cv
  on cv.product_id = cp.id and cv.sku = mp.sku
join ferremichac.variants dv
  on dv.product_id = dp.id and dv.sku = mp.sku;

do $$
declare
  v_plan_rows integer;
  v_resolved_rows integer;
  v_bad_duplicate_variants integer;
  v_price_mismatches integer;
  v_duplicate_images integer;
  v_duplicate_stock_greater integer;
begin
  select count(*) into v_plan_rows from _merge_plan;
  select count(*) into v_resolved_rows from _resolved_merge_plan;

  if v_plan_rows <> 6 or v_resolved_rows <> 6 then
    raise exception
      'Merge preflight failed: expected 6 planned/resolved rows, got % planned and % resolved',
      v_plan_rows, v_resolved_rows;
  end if;

  select count(*) into v_bad_duplicate_variants
  from _resolved_merge_plan p
  where (
    select count(*)
    from ferremichac.variants v
    where v.product_id = p.duplicate_product_id
  ) <> 1;

  if v_bad_duplicate_variants <> 0 then
    raise exception
      'Merge preflight failed: % duplicate products have more than one variant',
      v_bad_duplicate_variants;
  end if;

  select count(*) into v_price_mismatches
  from _resolved_merge_plan p
  join ferremichac.variants cv on cv.id = p.canonical_variant_id
  join ferremichac.variants dv on dv.id = p.duplicate_variant_id
  where cv.price is distinct from dv.price
     or cv.promotional_price is distinct from dv.promotional_price;

  if v_price_mismatches <> 0 then
    raise exception
      'Merge preflight failed: % candidate pairs no longer have matching prices',
      v_price_mismatches;
  end if;

  select count(*) into v_duplicate_images
  from ferremichac.product_images pi
  join _resolved_merge_plan p on p.duplicate_product_id = pi.product_id;

  if v_duplicate_images <> 0 then
    raise exception
      'Merge preflight failed: duplicate products have % product images; image merge must be handled first',
      v_duplicate_images;
  end if;

  select count(*) into v_duplicate_stock_greater
  from _resolved_merge_plan p
  join ferremichac.inventory ci on ci.variant_id = p.canonical_variant_id
  join ferremichac.inventory di on di.variant_id = p.duplicate_variant_id
  join ferremichac.locations l on l.id = ci.location_id and l.id = di.location_id
  where l.code = 'MAIN'
    and di.quantity > ci.quantity;

  if v_duplicate_stock_greater <> 0 then
    raise exception
      'Merge preflight failed: % duplicate variants have stock greater than their canonical variants',
      v_duplicate_stock_greater;
  end if;
end
$$;

-- Persist complete before-state snapshots in the private import schema.
insert into ferremichac_import.product_merge_history (
  canonical_product_id,
  duplicate_product_id,
  sku,
  canonical_slug,
  duplicate_slug,
  reason,
  canonical_snapshot,
  duplicate_snapshot
)
select
  p.canonical_product_id,
  p.duplicate_product_id,
  p.sku,
  p.canonical_slug,
  p.duplicate_slug,
  p.reason,
  jsonb_build_object(
    'product', to_jsonb(cp),
    'variant', to_jsonb(cv),
    'inventory', (
      select coalesce(jsonb_agg(to_jsonb(i) order by i.location_id), '[]'::jsonb)
      from ferremichac.inventory i
      where i.variant_id = cv.id
    ),
    'categories', (
      select coalesce(jsonb_agg(to_jsonb(pc) order by pc.category_id), '[]'::jsonb)
      from ferremichac.product_categories pc
      where pc.product_id = cp.id
    )
  ),
  jsonb_build_object(
    'product', to_jsonb(dp),
    'variant', to_jsonb(dv),
    'inventory', (
      select coalesce(jsonb_agg(to_jsonb(i) order by i.location_id), '[]'::jsonb)
      from ferremichac.inventory i
      where i.variant_id = dv.id
    ),
    'categories', (
      select coalesce(jsonb_agg(to_jsonb(pc) order by pc.category_id), '[]'::jsonb)
      from ferremichac.product_categories pc
      where pc.product_id = dp.id
    )
  )
from _resolved_merge_plan p
join ferremichac.products cp on cp.id = p.canonical_product_id
join ferremichac.products dp on dp.id = p.duplicate_product_id
join ferremichac.variants cv on cv.id = p.canonical_variant_id
join ferremichac.variants dv on dv.id = p.duplicate_variant_id;

-- Preserve any category assigned only to the duplicate product.
insert into ferremichac.product_categories (product_id, category_id)
select distinct
  p.canonical_product_id,
  pc.category_id
from _resolved_merge_plan p
join ferremichac.product_categories pc
  on pc.product_id = p.duplicate_product_id
on conflict do nothing;

-- Fill only missing canonical metadata from the duplicate.
update ferremichac.products cp
set
  description = coalesce(nullif(cp.description, ''), dp.description),
  brand = coalesce(nullif(cp.brand, ''), dp.brand),
  tags = case
    when cardinality(cp.tags) = 0 then dp.tags
    else cp.tags
  end,
  seo_title = coalesce(nullif(cp.seo_title, ''), dp.seo_title),
  seo_description = coalesce(nullif(cp.seo_description, ''), dp.seo_description),
  published = cp.published or dp.published,
  free_shipping = cp.free_shipping or dp.free_shipping,
  updated_at = now()
from _resolved_merge_plan p
join ferremichac.products dp
  on dp.id = p.duplicate_product_id
where cp.id = p.canonical_product_id;

-- Delete only the six isolated duplicate products.
-- Variants, inventory and duplicate category links cascade by FK.
delete from ferremichac.products dp
using _resolved_merge_plan p
where dp.id = p.duplicate_product_id;

do $$
declare
  v_remaining_duplicate_products integer;
  v_cross_product_skus integer;
  v_products bigint;
  v_variants bigint;
  v_inventory bigint;
  v_history_rows integer;
begin
  select count(*) into v_remaining_duplicate_products
  from ferremichac.products p
  join _merge_plan mp on p.slug = mp.duplicate_slug;

  if v_remaining_duplicate_products <> 0 then
    raise exception
      'Post-merge validation failed: % duplicate products remain',
      v_remaining_duplicate_products;
  end if;

  select count(*) into v_cross_product_skus
  from (
    select v.sku
    from ferremichac.variants v
    where v.sku is not null
    group by v.sku
    having count(distinct v.product_id) > 1
  ) q;

  if v_cross_product_skus <> 17 then
    raise exception
      'Post-merge validation failed: expected 17 remaining cross-product duplicate SKUs, got %',
      v_cross_product_skus;
  end if;

  select count(*) into v_products from ferremichac.products;
  select count(*) into v_variants from ferremichac.variants;
  select count(*) into v_inventory from ferremichac.inventory;

  if v_products <> 1171 or v_variants <> 1778 or v_inventory <> 1778 then
    raise exception
      'Post-merge validation failed: expected 1171 products / 1778 variants / 1778 inventory rows; got % / % / %',
      v_products, v_variants, v_inventory;
  end if;

  select count(*) into v_history_rows
  from ferremichac_import.product_merge_history
  where duplicate_slug in (select duplicate_slug from _merge_plan);

  if v_history_rows < 6 then
    raise exception
      'Post-merge validation failed: expected at least 6 merge history rows, got %',
      v_history_rows;
  end if;
end
$$;

commit;

select
  (select count(*) from ferremichac.products) as products,
  (select count(*) from ferremichac.variants) as variants,
  (select count(*) from ferremichac.inventory) as inventory_rows,
  (
    select count(*)
    from (
      select sku
      from ferremichac.variants
      where sku is not null
      group by sku
      having count(distinct product_id) > 1
    ) d
  ) as cross_product_duplicate_skus,
  (
    select count(*)
    from ferremichac_import.product_merge_history
  ) as merge_history_rows;

select
  sku,
  canonical_slug,
  duplicate_slug,
  merged_at
from ferremichac_import.product_merge_history
order by merged_at, id;
