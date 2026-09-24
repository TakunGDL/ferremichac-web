-- FerreMichac Tiendanube staging
-- Migration 002
-- Raw import table. All source columns are text on purpose so the original
-- export can be loaded losslessly before validation/normalization.

create schema if not exists ferremichac_import authorization postgres;

revoke all on schema ferremichac_import from public;
revoke all on schema ferremichac_import from anon;
revoke all on schema ferremichac_import from authenticated;

create table if not exists ferremichac_import.tiendanube_products_raw (
  raw_id bigint generated always as identity primary key,
  url_identifier text not null,
  name text,
  categories text,
  property_1_name text,
  property_1_value text,
  property_2_name text,
  property_2_value text,
  property_3_name text,
  property_3_value text,
  price text,
  promotional_price text,
  weight_kg text,
  height_cm text,
  width_cm text,
  depth_cm text,
  stock text,
  sku text,
  barcode text,
  show_online text,
  free_shipping text,
  description text,
  tags text,
  seo_title text,
  seo_description text,
  brand text,
  physical_product text,
  mpn text,
  sex text,
  age_range text,
  cost text,
  visibility text,
  source_file text,
  imported_at timestamptz not null default now()
);

revoke all on table ferremichac_import.tiendanube_products_raw from public;
revoke all on table ferremichac_import.tiendanube_products_raw from anon;
revoke all on table ferremichac_import.tiendanube_products_raw from authenticated;

create index if not exists tiendanube_raw_url_identifier_idx
  on ferremichac_import.tiendanube_products_raw (url_identifier);

create index if not exists tiendanube_raw_sku_idx
  on ferremichac_import.tiendanube_products_raw (sku)
  where sku is not null and btrim(sku) <> '';
