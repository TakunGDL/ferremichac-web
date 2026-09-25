\set ON_ERROR_STOP on

-- FerreMichac remaining cross-product SKU action plan
-- Phase 6.8b planning only. Read-only; no catalog data is modified.

create temp table _remaining_plan (
  sku text primary key,
  action_group text not null,
  recommended_action text not null
);

insert into _remaining_plan (sku, action_group, recommended_action) values
  ('10363','reconcile_group_before_merge','Same PVC reduction product pair as 10459. Keep untouched until the whole reduction group stock is reconciled.'),
  ('10398','reconcile_group_before_merge','Same PVC reduction product pair as 10459. Keep untouched until the whole reduction group stock is reconciled.'),
  ('10399','reconcile_group_before_merge','Same PVC reduction product pair as 10459. Keep untouched until the whole reduction group stock is reconciled.'),
  ('10459','reconcile_group_before_merge','Same variant/price but source stock differs. Verify physical stock, then merge the whole PVC reduction duplicate product pair.'),
  ('24583','reconcile_stock_before_merge','Same 15 L backpack sprayer and price, but stock differs 0 vs 1. Verify physical stock before merging.'),

  ('11338','choose_price_before_merge','Probable duplicate product. Choose the current selling price (125 vs 105) before merging.'),
  ('11724','choose_price_before_merge','Probable duplicate variant. Choose the current selling price (27 vs 28) before merging.'),
  ('14577','choose_price_before_merge','Probable duplicate product. Choose the current selling price (62 vs 77) before merging.'),
  ('29955','choose_price_before_merge','Probable duplicate variant. Choose the current selling price (30 vs 27) before merging.'),
  ('49344','choose_price_before_merge','Probable duplicate product. Choose the current selling price (76 vs 69) before merging.'),

  ('15028','assign_correct_sku_keep_both','Cultivator and weeder appear to be distinct products. Keep both and correct one SKU when the physical/product code is known.'),
  ('25076','assign_correct_sku_keep_both','Duplex outlet and assembled plate appear distinct. Keep both and correct one SKU when verified.'),
  ('44351','assign_correct_sku_keep_both','#10 and #12 screws are distinct sizes. Keep both and correct the reused SKU.'),
  ('48735','assign_correct_sku_keep_both','#14 multi-purpose screw and #14 sheet-metal screw may be distinct. Keep both pending code verification.'),

  ('46122','manual_identity_review','Packaging/type differs between the two records. Verify whether these are truly the same product.'),
  ('48493','manual_identity_review','Isolated-ground receptacle versus assembled plate may be different assemblies. Verify identity before any merge.'),
  ('49505','manual_identity_review','WC push button versus lever/button may be different mechanisms. Verify identity before any merge.');

-- Summary.
select
  action_group,
  count(*) as skus
from _remaining_plan
group by action_group
order by action_group;

-- Detailed current state.
with duplicate_cross_product as (
  select
    v.sku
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
  left join ferremichac.inventory i on i.variant_id = v.id
)
select
  rp.action_group,
  rp.sku,
  rp.recommended_action,
  string_agg(
    d.product_name || ' [' ||
    'price=' || coalesce(d.price::text,'null') ||
    ', stock=' || coalesce(d.stock_main::text,'null') ||
    ', attrs=' || coalesce(d.attributes::text,'{}') || ']',
    ' || ' order by d.product_name
  ) as records
from _remaining_plan rp
join detail d on d.sku = rp.sku
group by rp.action_group, rp.sku, rp.recommended_action
order by rp.action_group, rp.sku;

-- Safety check: the plan must exactly cover every remaining cross-product duplicate SKU.
do $$
declare
  v_remaining integer;
  v_planned integer;
  v_unplanned integer;
begin
  select count(*) into v_remaining
  from (
    select sku
    from ferremichac.variants
    where sku is not null
    group by sku
    having count(distinct product_id) > 1
  ) q;

  select count(*) into v_planned from _remaining_plan;

  select count(*) into v_unplanned
  from (
    select sku
    from ferremichac.variants
    where sku is not null
    group by sku
    having count(distinct product_id) > 1
    except
    select sku from _remaining_plan
  ) q;

  if v_remaining <> 17 or v_planned <> 17 or v_unplanned <> 0 then
    raise exception
      'Remaining SKU plan mismatch: remaining=% planned=% unplanned=%',
      v_remaining, v_planned, v_unplanned;
  end if;
end
$$;
