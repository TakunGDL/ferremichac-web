-- FerreMichac catalog core
-- Migration 001
-- Creates the first normalized catalog/inventory model plus a private import schema.

create schema if not exists ferremichac_import authorization postgres;

revoke all on schema ferremichac_import from public;
revoke all on schema ferremichac_import from anon;
revoke all on schema ferremichac_import from authenticated;

create table if not exists ferremichac.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists ferremichac.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  brand text,
  tags text[] not null default '{}',
  seo_title text,
  seo_description text,
  published boolean not null default false,
  free_shipping boolean not null default false,
  physical boolean not null default true,
  source_system text not null default 'tiendanube',
  source_product_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists ferremichac.product_categories (
  product_id uuid not null references ferremichac.products(id) on delete cascade,
  category_id uuid not null references ferremichac.categories(id) on delete cascade,
  primary key (product_id, category_id)
);

create table if not exists ferremichac.variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references ferremichac.products(id) on delete cascade,
  sku text,
  barcode text,
  mpn text,
  attributes jsonb not null default '{}'::jsonb,
  price numeric(12,2),
  promotional_price numeric(12,2),
  cost numeric(12,2),
  currency char(3) not null default 'MXN',
  weight_kg numeric(10,3),
  height_cm numeric(10,2),
  width_cm numeric(10,2),
  depth_cm numeric(10,2),
  active boolean not null default true,
  source_row_number integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint variants_price_nonnegative check (price is null or price >= 0),
  constraint variants_promo_nonnegative check (promotional_price is null or promotional_price >= 0),
  constraint variants_cost_nonnegative check (cost is null or cost >= 0),
  constraint variants_weight_nonnegative check (weight_kg is null or weight_kg >= 0),
  constraint variants_height_nonnegative check (height_cm is null or height_cm >= 0),
  constraint variants_width_nonnegative check (width_cm is null or width_cm >= 0),
  constraint variants_depth_nonnegative check (depth_cm is null or depth_cm >= 0)
);

-- Deliberately NOT unique yet: the Tiendanube export contains duplicate/missing SKUs.
create index if not exists variants_sku_idx on ferremichac.variants (sku)
where sku is not null and btrim(sku) <> '';

create index if not exists variants_barcode_idx on ferremichac.variants (barcode)
where barcode is not null and btrim(barcode) <> '';

create index if not exists variants_product_id_idx on ferremichac.variants (product_id);

create table if not exists ferremichac.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references ferremichac.products(id) on delete cascade,
  variant_id uuid references ferremichac.variants(id) on delete cascade,
  url text not null,
  alt_text text,
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists product_images_product_sort_idx
  on ferremichac.product_images (product_id, sort_order);

create table if not exists ferremichac.locations (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists ferremichac.inventory (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references ferremichac.variants(id) on delete cascade,
  location_id uuid not null references ferremichac.locations(id) on delete restrict,
  quantity integer not null default 0,
  reserved_quantity integer not null default 0,
  updated_at timestamptz not null default now(),
  unique (variant_id, location_id),
  constraint inventory_quantity_nonnegative check (quantity >= 0),
  constraint inventory_reserved_nonnegative check (reserved_quantity >= 0),
  constraint inventory_reserved_lte_quantity check (reserved_quantity <= quantity)
);

create index if not exists inventory_variant_idx on ferremichac.inventory (variant_id);

insert into ferremichac.locations (code, name)
values ('MAIN', 'FerreMichac principal')
on conflict (code) do nothing;

-- RLS on every table exposed through the ferremichac schema.
alter table ferremichac.categories enable row level security;
alter table ferremichac.products enable row level security;
alter table ferremichac.product_categories enable row level security;
alter table ferremichac.variants enable row level security;
alter table ferremichac.product_images enable row level security;
alter table ferremichac.locations enable row level security;
alter table ferremichac.inventory enable row level security;

-- Minimum API privileges.
grant usage on schema ferremichac to anon, authenticated, service_role;

grant select on ferremichac.categories,
                ferremichac.products,
                ferremichac.product_categories,
                ferremichac.variants,
                ferremichac.product_images,
                ferremichac.inventory
to anon, authenticated;

grant select, insert, update, delete on all tables in schema ferremichac to service_role;

-- Public catalog policies.
drop policy if exists categories_public_read on ferremichac.categories;
create policy categories_public_read
on ferremichac.categories
for select
to anon, authenticated
using (active = true);

drop policy if exists products_public_read on ferremichac.products;
create policy products_public_read
on ferremichac.products
for select
to anon, authenticated
using (published = true);

drop policy if exists product_categories_public_read on ferremichac.product_categories;
create policy product_categories_public_read
on ferremichac.product_categories
for select
to anon, authenticated
using (
  exists (
    select 1
    from ferremichac.products p
    where p.id = product_id and p.published = true
  )
);

drop policy if exists variants_public_read on ferremichac.variants;
create policy variants_public_read
on ferremichac.variants
for select
to anon, authenticated
using (
  active = true
  and exists (
    select 1
    from ferremichac.products p
    where p.id = product_id and p.published = true
  )
);

drop policy if exists product_images_public_read on ferremichac.product_images;
create policy product_images_public_read
on ferremichac.product_images
for select
to anon, authenticated
using (
  active = true
  and exists (
    select 1
    from ferremichac.products p
    where p.id = product_id and p.published = true
  )
);

-- MVP: exact stock is readable by storefront clients. We can replace this later
-- with an availability view if we decide not to expose quantities.
drop policy if exists inventory_public_read on ferremichac.inventory;
create policy inventory_public_read
on ferremichac.inventory
for select
to anon, authenticated
using (
  exists (
    select 1
    from ferremichac.variants v
    join ferremichac.products p on p.id = v.product_id
    where v.id = variant_id
      and v.active = true
      and p.published = true
  )
);

-- locations are intentionally not granted to anon/authenticated yet.
