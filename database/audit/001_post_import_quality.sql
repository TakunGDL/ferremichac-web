-- FerreMichac post-import data quality audit
-- Read-only checks. This file does not modify data.

-- 1) Core counts
select
  (select count(*) from ferremichac.products) as products,
  (select count(*) from ferremichac.variants) as variants,
  (select count(*) from ferremichac.categories) as categories,
  (select count(*) from ferremichac.product_categories) as product_categories,
  (select count(*) from ferremichac.inventory) as inventory_rows;

-- 2) Duplicate SKUs
select
  sku,
  count(*) as repetitions,
  count(distinct product_id) as products_affected
from ferremichac.variants
where sku is not null
group by sku
having count(*) > 1
order by repetitions desc, sku;

-- 3) Variants without SKU
select
  p.name,
  p.slug,
  v.id as variant_id,
  v.attributes,
  v.price
from ferremichac.variants v
join ferremichac.products p on p.id = v.product_id
where v.sku is null
order by p.name, v.source_row_number;

-- 4) Products with all variants at price 0
select
  p.name,
  p.slug,
  count(v.id) as variants,
  min(v.price) as min_price,
  max(v.price) as max_price,
  p.published
from ferremichac.products p
join ferremichac.variants v on v.product_id = p.id
group by p.id, p.name, p.slug, p.published
having max(v.price) = 0
order by p.name;

-- 5) Individual zero-price variants
select
  p.name,
  p.slug,
  v.sku,
  v.attributes,
  v.price,
  p.published
from ferremichac.variants v
join ferremichac.products p on p.id = v.product_id
where v.price = 0
order by p.name, v.source_row_number;

-- 6) Products without categories
select
  p.name,
  p.slug,
  p.published
from ferremichac.products p
left join ferremichac.product_categories pc on pc.product_id = p.id
where pc.product_id is null
order by p.name;

-- 7) Source rows with missing stock (imported as quantity 0)
select
  raw_id,
  url_identifier,
  name,
  sku,
  stock
from ferremichac_import.tiendanube_products_raw
where nullif(btrim(stock), '') is null;

-- 8) Inventory totals
select
  count(*) filter (where quantity = 0) as variants_out_of_stock,
  count(*) filter (where quantity > 0) as variants_with_stock,
  sum(quantity) as total_units
from ferremichac.inventory;

-- 9) Published/unpublished totals
select published, count(*) as products
from ferremichac.products
group by published
order by published desc;
