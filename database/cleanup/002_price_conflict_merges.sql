\set ON_ERROR_STOP on

-- FerreMichac price-conflict duplicate consolidation
-- Phase 6.8b
-- Applies the five user-approved selling prices and consolidates the duplicate product records.
-- Duplicate inventory is never summed; for the same location, the greater quantity is preserved.

begin;

create temp table _price_merge_plan (
  sku text primary key,
  canonical_slug text not null,
  duplicate_slug text not null,
  expected_canonical_price numeric(12,2) not null,
  expected_duplicate_price numeric(12,2) not null,
  selected_price numeric(12,2) not null,
  reason text not null
);

insert into _price_merge_plan (
  sku,
  canonical_slug,
  duplicate_slug,
  expected_canonical_price,
  expected_duplicate_price,
  selected_price,
  reason
) values
  ('11338',
   'brocas-8-pz-madera',
   'juego-de-brocas-para-madera-8pz',
   125.00, 105.00, 125.00,
   'User approved selling price 125.00 for the duplicate 8-piece wood drill-bit product.'),

  ('11724',
   'cinta-de-montage-doble-cara',
   'cinta-doble-cara-de-19-mm-x-1-5-m2',
   27.00, 28.00, 28.00,
   'User approved selling price 28.00; grouped tape product is retained because it also contains SKU 11725.'),

  ('14577',
   'flexometro-gripper-contra-impactos-3-m-1oalt',
   'flexometro-truper-gripper-3m1',
   77.00, 62.00, 77.00,
   'User approved selling price 77.00; the stocked record is retained.'),

  ('29955',
   'disco-abrasivo-para-desbaste',
   'disco-para-desbaste-de-metaltipo-27diametro-4-1-2-pretul',
   30.00, 27.00, 30.00,
   'User approved selling price 30.00; grouped grinding-disc product is retained because it also contains SKU 29956.'),

  ('49344',
   'valvula-de-adminision-con-flotador',
   'valvula-de-llenado-de-plastico-con-flotador-para-tanque-bajo',
   76.00, 69.00, 76.00,
   'User approved selling price 76.00 for the duplicate toilet fill/inlet valve.');

create temp view _resolved_price_merge_plan as
select
  mp.sku,
  mp.expected_canonical_price,
  mp.expected_duplicate_price,
  mp.selected_price,
  mp.reason,
  cp.id as canonical_product_id,
  cp.slug as canonical_slug,
  dp.id as duplicate_product_id,
  dp.slug as duplicate_slug,
  cv.id as canonical_variant_id,
  dv.id as duplicate_variant_id,
  cv.price as canonical_current_price,
  dv.price as duplicate_current_price
from _price_merge_plan mp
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
  v_duplicate_variant_mismatch integer;
  v_price_mismatch integer;
  v_duplicate_images integer;
begin
  select count(*) into v_plan_rows from _price_merge_plan;
  select count(*) into v_resolved_rows from _resolved_price_merge_plan;

  if v_plan_rows <> 5 or v_resolved_rows <> 5 then
    raise exception
      'Price merge preflight failed: expected 5 planned/resolved rows, got % planned and % resolved',
      v_plan_rows, v_resolved_rows;
  end if;

  select count(*) into v_duplicate_variant_mismatch
  from _resolved_price_merge_plan p
  where (
    select count(*)
    from ferremichac.variants v
    where v.product_id = p.duplicate_product_id
  ) <> 1;

  if v_duplicate_variant_mismatch <> 0 then
    raise exception
      'Price merge preflight failed: % duplicate products no longer have exactly one variant',
      v_duplicate_variant_mismatch;
  end if;

  select count(*) into v_price_mismatch
  from _resolved_price_merge_plan p
  where p.canonical_current_price is distinct from p.expected_canonical_price
     or p.duplicate_current_price is distinct from p.expected_duplicate_price;

  if v_price_mismatch <> 0 then
    raise exception
      'Price merge preflight failed: % pairs have prices different from the audited values',
      v_price_mismatch;
  end if;

  select count(*) into v_duplicate_images
  from ferremichac.product_images pi
  join _resolved_price_merge_plan p
    on p.duplicate_product_id = pi.product_id;

  if v_duplicate_images <> 0 then
    raise exception
      'Price merge preflight failed: duplicate products have % product images; image migration must be handled first',
      v_duplicate_images;
  end if;
end
$$;

-- Snapshot both sides before changing price, inventory or deleting the duplicate.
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
  p.reason || ' Selected price=' || p.selected_price::text,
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
from _resolved_price_merge_plan p
join ferremichac.products cp on cp.id = p.canonical_product_id
join ferremichac.products dp on dp.id = p.duplicate_product_id
join ferremichac.variants cv on cv.id = p.canonical_variant_id
join ferremichac.variants dv on dv.id = p.duplicate_variant_id;

-- Preserve any category assigned only to the duplicate product.
insert into ferremichac.product_categories (product_id, category_id)
select distinct
  p.canonical_product_id,
  pc.category_id
from _resolved_price_merge_plan p
join ferremichac.product_categories pc
  on pc.product_id = p.duplicate_product_id
on conflict do nothing;

-- Fill only missing canonical product metadata.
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
from _resolved_price_merge_plan p
join ferremichac.products dp
  on dp.id = p.duplicate_product_id
where cp.id = p.canonical_product_id;

-- Apply the explicitly approved selling prices.
update ferremichac.variants cv
set
  price = p.selected_price,
  updated_at = now()
from _resolved_price_merge_plan p
where cv.id = p.canonical_variant_id;

-- Preserve inventory without double-counting.
-- If the duplicate has a higher quantity for the same location, keep that higher quantity.
insert into ferremichac.inventory (
  variant_id,
  location_id,
  quantity,
  reserved_quantity
)
select
  p.canonical_variant_id,
  di.location_id,
  di.quantity,
  di.reserved_quantity
from _resolved_price_merge_plan p
join ferremichac.inventory di
  on di.variant_id = p.duplicate_variant_id
on conflict (variant_id, location_id) do update
set
  quantity = greatest(ferremichac.inventory.quantity, excluded.quantity),
  reserved_quantity = least(
    greatest(ferremichac.inventory.reserved_quantity, excluded.reserved_quantity),
    greatest(ferremichac.inventory.quantity, excluded.quantity)
  ),
  updated_at = now();

-- Delete only the five isolated duplicate products.
-- Their variant, inventory and category links cascade by FK.
delete from ferremichac.products dp
using _resolved_price_merge_plan p
where dp.id = p.duplicate_product_id;

do $$
declare
  v_remaining_duplicate_products integer;
  v_cross_product_skus integer;
  v_products bigint;
  v_variants bigint;
  v_inventory bigint;
  v_history_rows integer;
  v_wrong_selected_prices integer;
begin
  select count(*) into v_remaining_duplicate_products
  from ferremichac.products p
  join _price_merge_plan mp on p.slug = mp.duplicate_slug;

  if v_remaining_duplicate_products <> 0 then
    raise exception
      'Post-merge validation failed: % duplicate products remain',
      v_remaining_duplicate_products;
  end if;

  select count(*) into v_wrong_selected_prices
  from _price_merge_plan mp
  join ferremichac.products p on p.slug = mp.canonical_slug
  join ferremichac.variants v
    on v.product_id = p.id and v.sku = mp.sku
  where v.price is distinct from mp.selected_price;

  if v_wrong_selected_prices <> 0 then
    raise exception
      'Post-merge validation failed: % selected prices were not applied',
      v_wrong_selected_prices;
  end if;

  select count(*) into v_cross_product_skus
  from (
    select v.sku
    from ferremichac.variants v
    where v.sku is not null
    group by v.sku
    having count(distinct v.product_id) > 1
  ) q;

  if v_cross_product_skus <> 12 then
    raise exception
      'Post-merge validation failed: expected 12 remaining cross-product duplicate SKUs, got %',
      v_cross_product_skus;
  end if;

  select count(*) into v_products from ferremichac.products;
  select count(*) into v_variants from ferremichac.variants;
  select count(*) into v_inventory from ferremichac.inventory;

  if v_products <> 1166 or v_variants <> 1773 or v_inventory <> 1773 then
    raise exception
      'Post-merge validation failed: expected 1166 products / 1773 variants / 1773 inventory rows; got % / % / %',
      v_products, v_variants, v_inventory;
  end if;

  select count(*) into v_history_rows
  from ferremichac_import.product_merge_history;

  if v_history_rows <> 11 then
    raise exception
      'Post-merge validation failed: expected 11 total merge history rows, got %',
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
  (select count(*) from ferremichac_import.product_merge_history) as merge_history_rows;

select
  mp.sku,
  p.name as retained_product,
  p.slug as retained_slug,
  v.price as selected_price,
  coalesce(i.quantity, 0) as stock_main
from _price_merge_plan mp
join ferremichac.products p on p.slug = mp.canonical_slug
join ferremichac.variants v
  on v.product_id = p.id and v.sku = mp.sku
left join ferremichac.locations l on l.code = 'MAIN'
left join ferremichac.inventory i
  on i.variant_id = v.id and i.location_id = l.id
order by mp.sku;
