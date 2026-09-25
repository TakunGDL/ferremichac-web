\set ON_ERROR_STOP on

-- FerreMichac cross-product SKU triage
-- Read-only recommendations based on the imported Tiendanube snapshot.
-- No catalog data is modified. A temporary table is used only for this psql session.

create temp table _sku_triage (
  sku text primary key,
  suggested_class text not null,
  rationale text not null
);

insert into _sku_triage (sku, suggested_class, rationale) values
  ('10362','probable_duplicate','Same PVC coupling/size and same price; generic product has stock while specific duplicate has none.'),
  ('10363','probable_duplicate','Same bushing measure and price; one product name appears to be an overly specific legacy duplicate.'),
  ('10398','probable_duplicate','Same bushing measure and price under the same two product records.'),
  ('10399','probable_duplicate','Same bushing measure and price under the same two product records.'),
  ('10459','probable_duplicate_stock_conflict','Same bushing measure and price, but source stock differs between records; requires physical-stock reconciliation.'),
  ('11338','probable_duplicate_price_conflict','Both describe an 8-piece wood drill-bit set, but prices differ.'),
  ('11724','probable_duplicate_price_conflict','Both describe 19 mm x 1.5 m double-sided tape; prices differ by 1.'),
  ('14577','probable_duplicate_price_conflict','Both describe the 3 m Gripper flexometer; prices differ.'),
  ('15028','probable_distinct_sku_error','Cultivator and weeder are different garden-tool names despite sharing SKU.'),
  ('23549','probable_duplicate','Both describe a 3-piece lock-installation hole-saw kit with same price/stock.'),
  ('24583','probable_duplicate_stock_conflict','Both describe a 15 L backpack sprayer; same price but stock differs.'),
  ('25076','probable_distinct_sku_error','Duplex grounded outlet vs assembled plate with outlet/switch appear to be different products.'),
  ('29955','probable_duplicate_price_conflict','Both describe a 4-1/2 inch metal grinding disc; prices differ.'),
  ('44351','probable_distinct_sku_error','#10 multi-purpose screw vs #12 multi-purpose screw are different sizes.'),
  ('45418','probable_duplicate','Both describe a 3/4 inch PVC coupling at the same price.'),
  ('46122','needs_manual_review','Rubber plug 2-pack vs plastic no-ground electrical plug may be related but packaging/type differ.'),
  ('46200','probable_duplicate','Both describe an industrial no-ground plug at the same price.'),
  ('46996','probable_duplicate','Both describe a mini analog 15-minute timer at same price/stock.'),
  ('48493','needs_manual_review','Isolated-ground duplex receptacle vs assembled isolated-ground plate may be different assemblies.'),
  ('48735','probable_distinct_sku_error','#14 multi-purpose screw vs #14 sheet-metal screw may be different products.'),
  ('49344','probable_duplicate_price_conflict','Both describe a toilet fill/inlet valve with float; prices differ.'),
  ('49505','needs_manual_review','WC plastic button vs sanitary lever/button may represent different mechanisms.'),
  ('58006','probable_duplicate','Both describe white 500 g tow/estopa at the same price.');

with duplicate_cross_product as (
  select sku
  from ferremichac.variants
  where sku is not null
  group by sku
  having count(distinct product_id) > 1
),
detail as (
  select
    v.sku,
    p.name as product_name,
    p.slug,
    v.attributes,
    v.price,
    i.quantity as stock_main,
    p.published,
    v.source_row_number
  from ferremichac.variants v
  join duplicate_cross_product d on d.sku = v.sku
  join ferremichac.products p on p.id = v.product_id
  left join ferremichac.inventory i on i.variant_id = v.id
  left join ferremichac.locations l on l.id = i.location_id and l.code = 'MAIN'
)
select
  t.sku,
  t.suggested_class,
  t.rationale,
  string_agg(
    d.product_name || ' [price=' || coalesce(d.price::text,'null') ||
    ', stock=' || coalesce(d.stock_main::text,'null') || ']',
    ' || ' order by d.product_name
  ) as records
from _sku_triage t
join detail d on d.sku = t.sku
group by t.sku, t.suggested_class, t.rationale
order by
  case t.suggested_class
    when 'probable_duplicate' then 1
    when 'probable_duplicate_price_conflict' then 2
    when 'probable_duplicate_stock_conflict' then 3
    when 'probable_distinct_sku_error' then 4
    else 5
  end,
  t.sku;

select suggested_class, count(*) as skus
from _sku_triage
group by suggested_class
order by suggested_class;
