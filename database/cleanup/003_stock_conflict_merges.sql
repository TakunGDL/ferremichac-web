\set ON_ERROR_STOP on

-- FerreMichac stock-conflict duplicate consolidation
-- Phase 6.8c
-- Applies physically verified stock:
--   SKU 10459 = 5
--   SKU 24583 = 1
-- Also consolidates the three matching PVC reduction variants in the same duplicate product.
-- Inventory is explicitly set to the verified quantity and is never summed.

begin;

create temp table _stock_merge_plan (
  sku text primary key,
  canonical_slug text not null,
  duplicate_slug text not null,
  expected_price numeric(12,2) not null,
  expected_canonical_stock integer not null,
  expected_duplicate_stock integer not null,
  selected_stock integer not null,
  reason text not null
);

insert into _stock_merge_plan (
  sku,
  canonical_slug,
  duplicate_slug,
  expected_price,
  expected_canonical_stock,
  expected_duplicate_stock,
  selected_stock,
  reason
) values
  ('10363',
   'reduccion-bushing-de-pvc1',
   'reduccion-bushing-pvc-3-a-21',
   15.00, 4, 4, 4,
   'Matching PVC reduction variant; both source records report stock 4.'),

  ('10398',
   'reduccion-bushing-de-pvc1',
   'reduccion-bushing-pvc-3-a-21',
   17.00, 4, 4, 4,
   'Matching PVC reduction variant; both source records report stock 4.'),

  ('10399',
   'reduccion-bushing-de-pvc1',
   'reduccion-bushing-pvc-3-a-21',
   17.00, 4, 4, 4,
   'Matching PVC reduction variant; both source records report stock 4.'),

  ('10459',
   'reduccion-bushing-de-pvc1',
   'reduccion-bushing-pvc-3-a-21',
   47.00, 2, 5, 5,
   'Physical inventory verified by user: stock 5 for the 6 x 4 inch PVC reduction.'),

  ('24583',
   'fumigador-manual-tipo-mochila-15-litros-10udp',
   'fumigador-de-15-l-manual-de-mochila1',
   835.00, 1, 0, 1,
   'Physical inventory verified by user: stock 1 for the 15 L backpack sprayer.');

create temp view _resolved_stock_merge_plan as
select
  mp.sku,
  mp.expected_price,
  mp.expected_canonical_stock,
  mp.expected_duplicate_stock,
  mp.selected_stock,
  mp.reason,
  cp.id as canonical_product_id,
  cp.slug as canonical_slug,
  dp.id as duplicate_product_id,
  dp.slug as duplicate_slug,
  cv.id as canonical_variant_id,
  dv.id as duplicate_variant_id,
  cv.price as canonical_price,
  dv.price as duplicate_price,
  ci.quantity as canonical_stock,
  di.quantity as duplicate_stock
from _stock_merge_plan mp
join ferremichac.products cp on cp.slug = mp.canonical_slug
join ferremichac.products dp on dp.slug = mp.duplicate_slug
join ferremichac.variants cv
  on cv.product_id = cp.id and cv.sku = mp.sku
join ferremichac.variants dv
  on dv.product_id = dp.id and dv.sku = mp.sku
join ferremichac.locations l on l.code = 'MAIN'
join ferremichac.inventory ci
  on ci.variant_id = cv.id and ci.location_id = l.id
join ferremichac.inventory di
  on di.variant_id = dv.id and di.location_id = l.id;

do $$
declare
  v_plan_rows integer;
  v_resolved_rows integer;
  v_price_mismatches integer;
  v_stock_mismatches integer;
  v_duplicate_products integer;
  v_bad_duplicate_variant_counts integer;
  v_duplicate_images integer;
  v_nonmain_inventory integer;
begin
  select count(*) into v_plan_rows from _stock_merge_plan;
  select count(*) into v_resolved_rows from _resolved_stock_merge_plan;

  if v_plan_rows <> 5 or v_resolved_rows <> 5 then
    raise exception
      'Stock merge preflight failed: expected 5 planned/resolved rows, got % planned and % resolved',
      v_plan_rows, v_resolved_rows;
  end if;

  select count(*) into v_price_mismatches
  from _resolved_stock_merge_plan p
  where p.canonical_price is distinct from p.expected_price
     or p.duplicate_price is distinct from p.expected_price;

  if v_price_mismatches <> 0 then
    raise exception
      'Stock merge preflight failed: % pairs have prices different from the audited values',
      v_price_mismatches;
  end if;

  select count(*) into v_stock_mismatches
  from _resolved_stock_merge_plan p
  where p.canonical_stock is distinct from p.expected_canonical_stock
     or p.duplicate_stock is distinct from p.expected_duplicate_stock;

  if v_stock_mismatches <> 0 then
    raise exception
      'Stock merge preflight failed: % pairs have stock different from the audited values',
      v_stock_mismatches;
  end if;

  select count(distinct duplicate_product_id)
    into v_duplicate_products
  from _resolved_stock_merge_plan;

  if v_duplicate_products <> 2 then
    raise exception
      'Stock merge preflight failed: expected exactly 2 duplicate products, got %',
      v_duplicate_products;
  end if;

  select count(*) into v_bad_duplicate_variant_counts
  from (
    select
      p.duplicate_product_id,
      count(distinct p.duplicate_variant_id) as planned_variants,
      (
        select count(*)
        from ferremichac.variants v
        where v.product_id = p.duplicate_product_id
      ) as actual_variants
    from _resolved_stock_merge_plan p
    group by p.duplicate_product_id
  ) q
  where planned_variants <> actual_variants;

  if v_bad_duplicate_variant_counts <> 0 then
    raise exception
      'Stock merge preflight failed: % duplicate products contain variants outside the merge plan',
      v_bad_duplicate_variant_counts;
  end if;

  select count(*) into v_duplicate_images
  from ferremichac.product_images pi
  where pi.product_id in (
    select distinct duplicate_product_id
    from _resolved_stock_merge_plan
  );

  if v_duplicate_images <> 0 then
    raise exception
      'Stock merge preflight failed: duplicate products have % product images; image migration must be handled first',
      v_duplicate_images;
  end if;

  select count(*) into v_nonmain_inventory
  from ferremichac.inventory i
  join ferremichac.locations l on l.id = i.location_id
  where i.variant_id in (
    select duplicate_variant_id
    from _resolved_stock_merge_plan
  )
    and l.code <> 'MAIN';

  if v_nonmain_inventory <> 0 then
    raise exception
      'Stock merge preflight failed: duplicate variants have % inventory rows outside MAIN',
      v_nonmain_inventory;
  end if;
end
$$;

-- Save complete before-state snapshots for every consolidated SKU.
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
  p.reason || ' Selected stock=' || p.selected_stock::text,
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
from _resolved_stock_merge_plan p
join ferremichac.products cp on cp.id = p.canonical_product_id
join ferremichac.products dp on dp.id = p.duplicate_product_id
join ferremichac.variants cv on cv.id = p.canonical_variant_id
join ferremichac.variants dv on dv.id = p.duplicate_variant_id;

-- Preserve any categories carried only by a duplicate product.
insert into ferremichac.product_categories (product_id, category_id)
select distinct
  p.canonical_product_id,
  pc.category_id
from _resolved_stock_merge_plan p
join ferremichac.product_categories pc
  on pc.product_id = p.duplicate_product_id
on conflict do nothing;

-- Fill only missing canonical product metadata.
-- DISTINCT ON avoids multiple UPDATE source rows for the PVC group.
with product_pairs as (
  select distinct on (canonical_product_id, duplicate_product_id)
    canonical_product_id,
    duplicate_product_id
  from _resolved_stock_merge_plan
  order by canonical_product_id, duplicate_product_id
)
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
from product_pairs pp
join ferremichac.products dp on dp.id = pp.duplicate_product_id
where cp.id = pp.canonical_product_id;

-- Set MAIN inventory to the physically verified / reconciled quantity.
update ferremichac.inventory i
set
  quantity = p.selected_stock,
  reserved_quantity = least(i.reserved_quantity, p.selected_stock),
  updated_at = now()
from _resolved_stock_merge_plan p
join ferremichac.locations l on l.code = 'MAIN'
where i.variant_id = p.canonical_variant_id
  and i.location_id = l.id;

-- Delete the two duplicate products only after all snapshots and stock corrections exist.
-- Their duplicate variants, inventory and category links cascade by FK.
delete from ferremichac.products dp
where dp.id in (
  select distinct duplicate_product_id
  from _resolved_stock_merge_plan
);

do $$
declare
  v_remaining_duplicate_products integer;
  v_wrong_stock integer;
  v_cross_product_skus integer;
  v_products bigint;
  v_variants bigint;
  v_inventory bigint;
  v_history_rows integer;
begin
  select count(*) into v_remaining_duplicate_products
  from ferremichac.products p
  where p.id in (
    select distinct duplicate_product_id
    from _resolved_stock_merge_plan
  );

  if v_remaining_duplicate_products <> 0 then
    raise exception
      'Post-merge validation failed: % duplicate products remain',
      v_remaining_duplicate_products;
  end if;

  select count(*) into v_wrong_stock
  from _stock_merge_plan mp
  join ferremichac.products p on p.slug = mp.canonical_slug
  join ferremichac.variants v
    on v.product_id = p.id and v.sku = mp.sku
  join ferremichac.locations l on l.code = 'MAIN'
  join ferremichac.inventory i
    on i.variant_id = v.id and i.location_id = l.id
  where i.quantity <> mp.selected_stock;

  if v_wrong_stock <> 0 then
    raise exception
      'Post-merge validation failed: % verified stock values were not applied',
      v_wrong_stock;
  end if;

  select count(*) into v_cross_product_skus
  from (
    select v.sku
    from ferremichac.variants v
    where v.sku is not null
    group by v.sku
    having count(distinct v.product_id) > 1
  ) q;

  if v_cross_product_skus <> 7 then
    raise exception
      'Post-merge validation failed: expected 7 remaining cross-product duplicate SKUs, got %',
      v_cross_product_skus;
  end if;

  select count(*) into v_products from ferremichac.products;
  select count(*) into v_variants from ferremichac.variants;
  select count(*) into v_inventory from ferremichac.inventory;

  if v_products <> 1164 or v_variants <> 1768 or v_inventory <> 1768 then
    raise exception
      'Post-merge validation failed: expected 1164 products / 1768 variants / 1768 inventory rows; got % / % / %',
      v_products, v_variants, v_inventory;
  end if;

  select count(*) into v_history_rows
  from ferremichac_import.product_merge_history;

  if v_history_rows <> 16 then
    raise exception
      'Post-merge validation failed: expected 16 total merge history rows, got %',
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
  v.price,
  i.quantity as stock_main
from _stock_merge_plan mp
join ferremichac.products p on p.slug = mp.canonical_slug
join ferremichac.variants v
  on v.product_id = p.id and v.sku = mp.sku
join ferremichac.locations l on l.code = 'MAIN'
join ferremichac.inventory i
  on i.variant_id = v.id and i.location_id = l.id
order by mp.sku;
