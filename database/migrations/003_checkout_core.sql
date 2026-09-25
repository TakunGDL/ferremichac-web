-- FerreMichac checkout core
-- Migration 003
-- Adds private-by-default customer/order tables and one controlled public RPC.

create table if not exists ferremichac.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null,
  phone_normalized text not null,
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customers_name_length check (char_length(name) between 2 and 120),
  constraint customers_phone_length check (char_length(phone_normalized) between 10 and 15),
  constraint customers_email_length check (email is null or char_length(email) <= 254)
);

create index if not exists customers_phone_normalized_idx
  on ferremichac.customers (phone_normalized);

create table if not exists ferremichac.orders (
  id uuid primary key default gen_random_uuid(),
  order_number bigint generated always as identity unique,
  client_token uuid not null unique,
  customer_id uuid not null references ferremichac.customers(id) on delete restrict,
  customer_name text not null,
  customer_phone text not null,
  customer_email text,
  status text not null default 'received',
  payment_status text not null default 'pending',
  payment_method text not null,
  fulfillment_method text not null,
  delivery_address text,
  notes text,
  currency char(3) not null default 'MXN',
  subtotal numeric(12,2) not null default 0,
  shipping_total numeric(12,2),
  total numeric(12,2) not null default 0,
  stock_validated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint orders_status_check
    check (status in ('received', 'confirmed', 'cancelled', 'completed')),
  constraint orders_payment_status_check
    check (payment_status in ('pending', 'paid', 'cancelled', 'refunded')),
  constraint orders_payment_method_check
    check (payment_method in ('cash', 'bank_transfer')),
  constraint orders_fulfillment_method_check
    check (fulfillment_method in ('pickup', 'local_delivery')),
  constraint orders_subtotal_nonnegative check (subtotal >= 0),
  constraint orders_shipping_nonnegative
    check (shipping_total is null or shipping_total >= 0),
  constraint orders_total_nonnegative check (total >= 0),
  constraint orders_delivery_address_required check (
    fulfillment_method <> 'local_delivery'
    or (
      delivery_address is not null
      and char_length(btrim(delivery_address)) between 8 and 500
    )
  )
);

create index if not exists orders_customer_id_idx
  on ferremichac.orders (customer_id);

create index if not exists orders_created_at_idx
  on ferremichac.orders (created_at desc);

create index if not exists orders_status_idx
  on ferremichac.orders (status);

create table if not exists ferremichac.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references ferremichac.orders(id) on delete cascade,
  product_id uuid not null references ferremichac.products(id) on delete restrict,
  variant_id uuid not null references ferremichac.variants(id) on delete restrict,
  product_name text not null,
  sku text,
  variant_attributes jsonb not null default '{}'::jsonb,
  unit_price numeric(12,2) not null,
  quantity integer not null,
  line_total numeric(12,2) generated always as (unit_price * quantity) stored,
  currency char(3) not null default 'MXN',
  created_at timestamptz not null default now(),
  constraint order_items_unit_price_positive check (unit_price > 0),
  constraint order_items_quantity_positive check (quantity > 0)
);

create index if not exists order_items_order_id_idx
  on ferremichac.order_items (order_id);

create index if not exists order_items_variant_id_idx
  on ferremichac.order_items (variant_id);

alter table ferremichac.customers enable row level security;
alter table ferremichac.orders enable row level security;
alter table ferremichac.order_items enable row level security;

-- No storefront role gets direct access to customer/order records.
revoke all on table ferremichac.customers from public, anon, authenticated;
revoke all on table ferremichac.orders from public, anon, authenticated;
revoke all on table ferremichac.order_items from public, anon, authenticated;

grant select, insert, update, delete
on ferremichac.customers,
   ferremichac.orders,
   ferremichac.order_items
to service_role;

grant usage, select on all sequences in schema ferremichac to service_role;

create or replace function ferremichac.create_public_order(
  p_client_token uuid,
  p_customer_name text,
  p_phone text,
  p_email text,
  p_fulfillment_method text,
  p_delivery_address text,
  p_payment_method text,
  p_notes text,
  p_items jsonb
)
returns table (
  order_id uuid,
  order_number text,
  subtotal numeric,
  total numeric
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_customer_id uuid;
  v_order_id uuid;
  v_order_number bigint;
  v_phone_normalized text;
  v_customer_name text;
  v_email text;
  v_delivery_address text;
  v_notes text;
  v_item jsonb;
  v_variant_id uuid;
  v_quantity integer;
  v_product_id uuid;
  v_product_name text;
  v_sku text;
  v_attributes jsonb;
  v_unit_price numeric(12,2);
  v_currency char(3);
  v_available_stock integer;
  v_subtotal numeric(12,2) := 0;
  v_existing_id uuid;
  v_existing_number bigint;
  v_existing_subtotal numeric(12,2);
  v_existing_total numeric(12,2);
begin
  if p_client_token is null then
    raise exception 'Falta el identificador de la solicitud.';
  end if;

  select o.id, o.order_number, o.subtotal, o.total
    into v_existing_id, v_existing_number, v_existing_subtotal, v_existing_total
  from ferremichac.orders o
  where o.client_token = p_client_token;

  if found then
    return query
    select
      v_existing_id,
      'FM-' || lpad(v_existing_number::text, 6, '0'),
      v_existing_subtotal,
      v_existing_total;
    return;
  end if;

  v_customer_name := btrim(coalesce(p_customer_name, ''));

  if char_length(v_customer_name) < 2 or char_length(v_customer_name) > 120 then
    raise exception 'El nombre debe tener entre 2 y 120 caracteres.';
  end if;

  v_phone_normalized := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');

  if char_length(v_phone_normalized) < 10 or char_length(v_phone_normalized) > 15 then
    raise exception 'El teléfono debe contener entre 10 y 15 dígitos.';
  end if;

  v_email := nullif(btrim(coalesce(p_email, '')), '');

  if v_email is not null then
    if char_length(v_email) > 254 or position('@' in v_email) <= 1 then
      raise exception 'El correo electrónico no es válido.';
    end if;
  end if;

  if p_fulfillment_method not in ('pickup', 'local_delivery') then
    raise exception 'Método de entrega no válido.';
  end if;

  if p_payment_method not in ('cash', 'bank_transfer') then
    raise exception 'Método de pago no válido.';
  end if;

  v_delivery_address := nullif(btrim(coalesce(p_delivery_address, '')), '');

  if p_fulfillment_method = 'local_delivery'
     and (
       v_delivery_address is null
       or char_length(v_delivery_address) < 8
       or char_length(v_delivery_address) > 500
     ) then
    raise exception 'Agrega una dirección válida para la entrega local.';
  end if;

  v_notes := nullif(btrim(coalesce(p_notes, '')), '');

  if v_notes is not null and char_length(v_notes) > 1000 then
    raise exception 'Las notas no pueden superar 1000 caracteres.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'El carrito no es válido.';
  end if;

  if jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 50 then
    raise exception 'El pedido debe contener entre 1 y 50 partidas.';
  end if;

  if (
    select count(*) <> count(distinct item->>'variant_id')
    from jsonb_array_elements(p_items) as items(item)
  ) then
    raise exception 'El carrito contiene variantes duplicadas.';
  end if;

  insert into ferremichac.customers (
    name,
    phone,
    phone_normalized,
    email
  )
  values (
    v_customer_name,
    btrim(p_phone),
    v_phone_normalized,
    v_email
  )
  returning id into v_customer_id;

  insert into ferremichac.orders as new_order (
    client_token,
    customer_id,
    customer_name,
    customer_phone,
    customer_email,
    payment_method,
    fulfillment_method,
    delivery_address,
    notes,
    subtotal,
    shipping_total,
    total,
    stock_validated_at
  )
  values (
    p_client_token,
    v_customer_id,
    v_customer_name,
    btrim(p_phone),
    v_email,
    p_payment_method,
    p_fulfillment_method,
    case
      when p_fulfillment_method = 'local_delivery' then v_delivery_address
      else null
    end,
    v_notes,
    0,
    case
      when p_fulfillment_method = 'pickup' then 0
      else null
    end,
    0,
    now()
  )
  returning new_order.id, new_order.order_number
    into v_order_id, v_order_number;

  for v_item in
    select item
    from jsonb_array_elements(p_items) as items(item)
  loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'Una partida del carrito no es válida.';
    end if;

    if coalesce(v_item->>'variant_id', '') !~
      '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$'
    then
      raise exception 'Una variante del carrito no es válida.';
    end if;

    if coalesce(v_item->>'quantity', '') !~ '^[0-9]+$' then
      raise exception 'Una cantidad del carrito no es válida.';
    end if;

    v_variant_id := (v_item->>'variant_id')::uuid;
    v_quantity := (v_item->>'quantity')::integer;

    if v_quantity < 1 or v_quantity > 99 then
      raise exception 'Cada partida debe tener entre 1 y 99 unidades.';
    end if;

    select
      p.id,
      p.name,
      v.sku,
      v.attributes,
      coalesce(v.promotional_price, v.price),
      v.currency,
      coalesce(sum(i.quantity - i.reserved_quantity), 0)::integer
    into
      v_product_id,
      v_product_name,
      v_sku,
      v_attributes,
      v_unit_price,
      v_currency,
      v_available_stock
    from ferremichac.variants v
    join ferremichac.products p
      on p.id = v.product_id
    left join ferremichac.inventory i
      on i.variant_id = v.id
    where v.id = v_variant_id
      and v.active = true
      and p.published = true
    group by
      p.id,
      p.name,
      v.sku,
      v.attributes,
      v.promotional_price,
      v.price,
      v.currency;

    if not found then
      raise exception 'Uno de los productos ya no está disponible.';
    end if;

    if v_unit_price is null or v_unit_price <= 0 then
      raise exception 'Uno de los productos tiene el precio pendiente de confirmar.';
    end if;

    if v_available_stock < v_quantity then
      raise exception
        'Existencia insuficiente para %. Disponible: %.',
        v_product_name,
        v_available_stock;
    end if;

    insert into ferremichac.order_items (
      order_id,
      product_id,
      variant_id,
      product_name,
      sku,
      variant_attributes,
      unit_price,
      quantity,
      currency
    )
    values (
      v_order_id,
      v_product_id,
      v_variant_id,
      v_product_name,
      v_sku,
      coalesce(v_attributes, '{}'::jsonb),
      v_unit_price,
      v_quantity,
      v_currency
    );

    v_subtotal := v_subtotal + (v_unit_price * v_quantity);
  end loop;

  update ferremichac.orders
  set
    subtotal = v_subtotal,
    total = v_subtotal,
    updated_at = now()
  where id = v_order_id;

  return query
  select
    v_order_id,
    'FM-' || lpad(v_order_number::text, 6, '0'),
    v_subtotal,
    v_subtotal;
end;
$$;

revoke execute on function ferremichac.create_public_order(
  uuid, text, text, text, text, text, text, text, jsonb
) from public, anon, authenticated;

grant execute on function ferremichac.create_public_order(
  uuid, text, text, text, text, text, text, text, jsonb
) to anon, authenticated;

notify pgrst, 'reload schema';
