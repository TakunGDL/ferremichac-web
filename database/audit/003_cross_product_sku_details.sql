-- FerreMichac cross-product duplicate SKU detail audit
-- Read-only. Focuses only on SKUs used by more than one product.

with duplicate_cross_product as (
  select
    v.sku
  from ferremichac.variants v
  where v.sku is not null
  group by v.sku
  having count(distinct v.product_id) > 1
),
product_categories as (
  select
    pc.product_id,
    string_agg(c.name, ' | ' order by c.name) as categories
  from ferremichac.product_categories pc
  join ferremichac.categories c on c.id = pc.category_id
  group by pc.product_id
)
select
  v.sku,
  p.name as product_name,
  p.slug,
  coalesce(pc.categories, '[sin categoria]') as categories,
  v.attributes,
  v.price,
  v.promotional_price,
  i.quantity as stock_main,
  p.published,
  v.source_row_number
from ferremichac.variants v
join duplicate_cross_product d on d.sku = v.sku
join ferremichac.products p on p.id = v.product_id
left join product_categories pc on pc.product_id = p.id
left join ferremichac.inventory i on i.variant_id = v.id
left join ferremichac.locations l on l.id = i.location_id and l.code = 'MAIN'
order by v.sku, p.name, v.source_row_number;
