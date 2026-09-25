\set ON_ERROR_STOP on

-- FerreMichac duplicate-product consolidation planning
-- Read-only. Expands cross-product duplicate SKU cases to ALL variants
-- belonging to the affected products, so product-level merges can be assessed safely.

with cross_product_skus as (
  select v.sku
  from ferremichac.variants v
  where v.sku is not null
  group by v.sku
  having count(distinct v.product_id) > 1
),
affected_products as (
  select distinct v.product_id
  from ferremichac.variants v
  join cross_product_skus d on d.sku = v.sku
),
product_categories as (
  select
    pc.product_id,
    string_agg(c.name, ' | ' order by c.name) as categories
  from ferremichac.product_categories pc
  join ferremichac.categories c on c.id = pc.category_id
  group by pc.product_id
),
duplicate_membership as (
  select
    v.product_id,
    count(*) filter (where d.sku is not null) as duplicate_sku_variants,
    count(*) as total_variants,
    count(*) filter (where d.sku is null) as nonduplicate_variants
  from ferremichac.variants v
  left join cross_product_skus d on d.sku = v.sku
  where v.product_id in (select product_id from affected_products)
  group by v.product_id
)
select
  p.id as product_id,
  p.name,
  p.slug,
  coalesce(pc.categories, '[sin categoria]') as categories,
  p.published,
  dm.total_variants,
  dm.duplicate_sku_variants,
  dm.nonduplicate_variants,
  sum(coalesce(i.quantity,0)) as total_stock,
  min(v.price) as min_price,
  max(v.price) as max_price
from ferremichac.products p
join duplicate_membership dm on dm.product_id = p.id
join ferremichac.variants v on v.product_id = p.id
left join product_categories pc on pc.product_id = p.id
left join ferremichac.inventory i on i.variant_id = v.id
group by
  p.id, p.name, p.slug, pc.categories, p.published,
  dm.total_variants, dm.duplicate_sku_variants, dm.nonduplicate_variants
order by p.name;

-- Full variant detail for affected products.
with cross_product_skus as (
  select v.sku
  from ferremichac.variants v
  where v.sku is not null
  group by v.sku
  having count(distinct v.product_id) > 1
),
affected_products as (
  select distinct v.product_id
  from ferremichac.variants v
  join cross_product_skus d on d.sku = v.sku
)
select
  p.id as product_id,
  p.name as product_name,
  v.id as variant_id,
  v.sku,
  case
    when d.sku is not null then 'cross_product_duplicate'
    else 'unique_within_affected_product'
  end as sku_status,
  v.attributes,
  v.price,
  v.promotional_price,
  coalesce(i.quantity,0) as stock_main,
  v.source_row_number
from ferremichac.products p
join ferremichac.variants v on v.product_id = p.id
left join cross_product_skus d on d.sku = v.sku
left join ferremichac.inventory i on i.variant_id = v.id
where p.id in (select product_id from affected_products)
order by p.name, v.source_row_number;
