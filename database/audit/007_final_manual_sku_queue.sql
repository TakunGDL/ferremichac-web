\set ON_ERROR_STOP on

-- FerreMichac final unresolved SKU review queue
-- Read-only. These seven cases require merchant/physical verification.
-- They do not block the storefront because variants are identified by UUID.

create temp table _manual_queue (
  sku text primary key,
  issue_type text not null,
  decision_needed text not null
);

insert into _manual_queue (sku, issue_type, decision_needed) values
  ('15028','sku_reused_between_distinct_products',
   'Confirm the correct SKU for Cultivador para jardín and for Deshierbador para jardín; keep both products.'),
  ('25076','sku_reused_between_distinct_products',
   'Confirm the correct SKU for Contacto duplex aterrizado and for Placa armada con contacto e interruptor; keep both products.'),
  ('44351','sku_reused_between_distinct_products',
   'Confirm the correct SKU for Pija #10 multiuso and Pija #12 multiuso; keep both products.'),
  ('48735','sku_reused_between_distinct_products',
   'Confirm whether these are distinct products and assign the correct SKU to each if so.'),
  ('46122','product_identity_review',
   'Verify whether the rubber 2-pack plug and plastic no-ground plug are the same sellable item or separate products.'),
  ('48493','product_identity_review',
   'Verify whether the isolated-ground duplex receptacle and assembled isolated-ground plate are the same sellable item or separate products.'),
  ('49505','product_identity_review',
   'Verify whether the WC plastic button and sanitary lever/button are the same mechanism or separate products.');

select
  issue_type,
  count(*) as cases
from _manual_queue
group by issue_type
order by issue_type;

with duplicate_cross_product as (
  select v.sku
  from ferremichac.variants v
  where v.sku is not null
  group by v.sku
  having count(distinct v.product_id) > 1
),
detail as (
  select
    v.sku,
    p.name as product_name,
    p.slug,
    v.attributes,
    v.price,
    i.quantity as stock_main,
    v.source_row_number
  from ferremichac.variants v
  join duplicate_cross_product d on d.sku = v.sku
  join ferremichac.products p on p.id = v.product_id
  left join ferremichac.locations l on l.code = 'MAIN'
  left join ferremichac.inventory i
    on i.variant_id = v.id and i.location_id = l.id
)
select
  q.issue_type,
  q.sku,
  q.decision_needed,
  string_agg(
    d.product_name || ' [price=' || coalesce(d.price::text,'null') ||
    ', stock=' || coalesce(d.stock_main::text,'null') ||
    ', attrs=' || coalesce(d.attributes::text,'{}') || ']',
    ' || ' order by d.product_name
  ) as records
from _manual_queue q
join detail d on d.sku = q.sku
group by q.issue_type, q.sku, q.decision_needed
order by q.issue_type, q.sku;

do $$
declare
  v_remaining integer;
  v_planned integer;
begin
  select count(*) into v_remaining
  from (
    select sku
    from ferremichac.variants
    where sku is not null
    group by sku
    having count(distinct product_id) > 1
  ) q;

  select count(*) into v_planned from _manual_queue;

  if v_remaining <> 7 or v_planned <> 7 then
    raise exception
      'Final manual queue mismatch: remaining=% planned=%',
      v_remaining, v_planned;
  end if;
end
$$;
