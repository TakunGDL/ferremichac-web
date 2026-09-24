-- FerreMichac duplicate SKU classification
-- Read-only audit. Does not modify data.

-- Summary by collision type.
with duplicate_groups as (
  select
    v.sku,
    count(*) as variant_rows,
    count(distinct v.product_id) as products_affected
  from ferremichac.variants v
  where v.sku is not null
  group by v.sku
  having count(*) > 1
)
select
  case
    when products_affected = 1 then 'same_product'
    else 'multiple_products'
  end as collision_type,
  count(*) as duplicate_skus,
  sum(variant_rows) as affected_variant_rows
from duplicate_groups
group by 1
order by 1;

-- Detailed list.
with duplicate_groups as (
  select
    v.sku,
    count(*) as variant_rows,
    count(distinct v.product_id) as products_affected
  from ferremichac.variants v
  where v.sku is not null
  group by v.sku
  having count(*) > 1
)
select
  d.sku,
  d.variant_rows,
  d.products_affected,
  case
    when d.products_affected = 1 then 'same_product'
    else 'multiple_products'
  end as collision_type,
  string_agg(distinct p.name, ' | ' order by p.name) as product_names
from duplicate_groups d
join ferremichac.variants v on v.sku = d.sku
join ferremichac.products p on p.id = v.product_id
group by d.sku, d.variant_rows, d.products_affected
order by d.products_affected desc, d.variant_rows desc, d.sku;
