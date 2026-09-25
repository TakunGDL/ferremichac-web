-- FerreMichac admin order workflow
-- Migration 004
-- Adds private admin authorization, audit trail, and authenticated admin RPCs.

create schema if not exists ferremichac_private authorization postgres;

revoke all on schema ferremichac_private from public;
revoke all on schema ferremichac_private from anon;
revoke all on schema ferremichac_private from authenticated;

create table if not exists ferremichac_private.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists ferremichac_private.order_admin_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references ferremichac.orders(id) on delete cascade,
  actor_user_id uuid not null references auth.users(id) on delete restrict,
  action text not null,
  from_status text,
  to_status text,
  from_payment_status text,
  to_payment_status text,
  created_at timestamptz not null default now()
);

create index if not exists order_admin_events_order_id_idx
  on ferremichac_private.order_admin_events (order_id, created_at desc);

alter table ferremichac_private.admin_users enable row level security;
alter table ferremichac_private.order_admin_events enable row level security;

revoke all on table ferremichac_private.admin_users
  from public, anon, authenticated;
revoke all on table ferremichac_private.order_admin_events
  from public, anon, authenticated;

grant select, insert, update, delete
on ferremichac_private.admin_users,
   ferremichac_private.order_admin_events
to service_role;

alter table ferremichac.orders
  drop constraint if exists orders_status_check;

alter table ferremichac.orders
  add constraint orders_status_check
  check (
    status in (
      'received',
      'confirmed',
      'preparing',
      'ready',
      'completed',
      'cancelled'
    )
  );

create or replace function ferremichac_private.assert_admin()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
begin
  v_user_id := auth.uid();

  if v_user_id is null then
    raise exception 'Sesión administrativa requerida.'
      using errcode = '42501';
  end if;

  if not exists (
    select 1
    from ferremichac_private.admin_users au
    where au.user_id = v_user_id
      and au.active = true
  ) then
    raise exception 'Esta cuenta no está autorizada para administrar FerreMichac.'
      using errcode = '42501';
  end if;

  return v_user_id;
end;
$$;

revoke execute on function ferremichac_private.assert_admin()
  from public, anon, authenticated;

create or replace function ferremichac.admin_list_orders(
  p_status text default null
)
returns table (
  order_id uuid,
  order_number text,
  customer_name text,
  customer_phone text,
  status text,
  payment_status text,
  payment_method text,
  fulfillment_method text,
  subtotal numeric,
  total numeric,
  item_count integer,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform ferremichac_private.assert_admin();

  if p_status is not null
     and p_status not in (
       'received',
       'confirmed',
       'preparing',
       'ready',
       'completed',
       'cancelled'
     ) then
    raise exception 'Filtro de estado no válido.';
  end if;

  return query
  select
    o.id,
    'FM-' || lpad(o.order_number::text, 6, '0'),
    o.customer_name,
    o.customer_phone,
    o.status,
    o.payment_status,
    o.payment_method,
    o.fulfillment_method,
    o.subtotal,
    o.total,
    count(oi.id)::integer,
    o.created_at
  from ferremichac.orders o
  left join ferremichac.order_items oi
    on oi.order_id = o.id
  where p_status is null or o.status = p_status
  group by o.id
  order by o.created_at desc
  limit 200;
end;
$$;

revoke execute on function ferremichac.admin_list_orders(text)
  from public, anon, authenticated;
grant execute on function ferremichac.admin_list_orders(text)
  to authenticated;

create or replace function ferremichac.admin_get_order(
  p_order_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  perform ferremichac_private.assert_admin();

  select jsonb_build_object(
    'orderId', o.id,
    'orderNumber', 'FM-' || lpad(o.order_number::text, 6, '0'),
    'customerName', o.customer_name,
    'customerPhone', o.customer_phone,
    'customerEmail', o.customer_email,
    'status', o.status,
    'paymentStatus', o.payment_status,
    'paymentMethod', o.payment_method,
    'fulfillmentMethod', o.fulfillment_method,
    'deliveryAddress', o.delivery_address,
    'notes', o.notes,
    'currency', o.currency,
    'subtotal', o.subtotal,
    'shippingTotal', o.shipping_total,
    'total', o.total,
    'stockValidatedAt', o.stock_validated_at,
    'createdAt', o.created_at,
    'updatedAt', o.updated_at,
    'items', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', oi.id,
            'productId', oi.product_id,
            'variantId', oi.variant_id,
            'productName', oi.product_name,
            'sku', oi.sku,
            'attributes', oi.variant_attributes,
            'unitPrice', oi.unit_price,
            'quantity', oi.quantity,
            'lineTotal', oi.line_total,
            'currency', oi.currency
          )
          order by oi.created_at, oi.id
        )
        from ferremichac.order_items oi
        where oi.order_id = o.id
      ),
      '[]'::jsonb
    )
  )
  into v_result
  from ferremichac.orders o
  where o.id = p_order_id;

  if v_result is null then
    raise exception 'Pedido no encontrado.';
  end if;

  return v_result;
end;
$$;

revoke execute on function ferremichac.admin_get_order(uuid)
  from public, anon, authenticated;
grant execute on function ferremichac.admin_get_order(uuid)
  to authenticated;

create or replace function ferremichac.admin_order_action(
  p_order_id uuid,
  p_action text
)
returns table (
  order_id uuid,
  status text,
  payment_status text,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_status text;
  v_payment_status text;
  v_new_status text;
  v_new_payment_status text;
  v_item record;
  v_inventory_id uuid;
  v_quantity integer;
  v_reserved integer;
begin
  v_actor := ferremichac_private.assert_admin();

  select o.status, o.payment_status
    into v_status, v_payment_status
  from ferremichac.orders o
  where o.id = p_order_id
  for update;

  if not found then
    raise exception 'Pedido no encontrado.';
  end if;

  v_new_status := v_status;
  v_new_payment_status := v_payment_status;

  if p_action = 'confirm' then
    if v_status <> 'received' then
      raise exception 'Solo un pedido recibido puede confirmarse.';
    end if;

    for v_item in
      select oi.variant_id, oi.quantity, oi.product_name
      from ferremichac.order_items oi
      where oi.order_id = p_order_id
      order by oi.id
    loop
      select inv.id, inv.quantity, inv.reserved_quantity
        into v_inventory_id, v_quantity, v_reserved
      from ferremichac.inventory inv
      join ferremichac.locations loc
        on loc.id = inv.location_id
      where inv.variant_id = v_item.variant_id
        and loc.code = 'MAIN'
      for update of inv;

      if not found then
        raise exception
          'No existe inventario principal para %.',
          v_item.product_name;
      end if;

      if (v_quantity - v_reserved) < v_item.quantity then
        raise exception
          'Existencia insuficiente para %. Disponible: %.',
          v_item.product_name,
          (v_quantity - v_reserved);
      end if;

      update ferremichac.inventory
      set
        reserved_quantity = reserved_quantity + v_item.quantity,
        updated_at = now()
      where id = v_inventory_id;
    end loop;

    v_new_status := 'confirmed';

  elsif p_action = 'prepare' then
    if v_status <> 'confirmed' then
      raise exception 'Solo un pedido confirmado puede pasar a preparación.';
    end if;

    v_new_status := 'preparing';

  elsif p_action = 'ready' then
    if v_status <> 'preparing' then
      raise exception 'Solo un pedido en preparación puede marcarse como listo.';
    end if;

    v_new_status := 'ready';

  elsif p_action = 'complete' then
    if v_status <> 'ready' then
      raise exception 'Solo un pedido listo puede completarse.';
    end if;

    if v_payment_status <> 'paid' then
      raise exception 'El pedido debe estar pagado antes de completarlo.';
    end if;

    for v_item in
      select oi.variant_id, oi.quantity, oi.product_name
      from ferremichac.order_items oi
      where oi.order_id = p_order_id
      order by oi.id
    loop
      select inv.id, inv.quantity, inv.reserved_quantity
        into v_inventory_id, v_quantity, v_reserved
      from ferremichac.inventory inv
      join ferremichac.locations loc
        on loc.id = inv.location_id
      where inv.variant_id = v_item.variant_id
        and loc.code = 'MAIN'
      for update of inv;

      if not found
         or v_reserved < v_item.quantity
         or v_quantity < v_item.quantity then
        raise exception
          'La reserva de inventario para % es inconsistente.',
          v_item.product_name;
      end if;

      update ferremichac.inventory
      set
        quantity = quantity - v_item.quantity,
        reserved_quantity = reserved_quantity - v_item.quantity,
        updated_at = now()
      where id = v_inventory_id;
    end loop;

    v_new_status := 'completed';

  elsif p_action = 'cancel' then
    if v_status not in ('received', 'confirmed', 'preparing', 'ready') then
      raise exception 'Este pedido ya no puede cancelarse.';
    end if;

    if v_payment_status = 'paid' then
      raise exception
        'Registra el reembolso realizado antes de cancelar un pedido pagado.';
    end if;

    if v_status in ('confirmed', 'preparing', 'ready') then
      for v_item in
        select oi.variant_id, oi.quantity, oi.product_name
        from ferremichac.order_items oi
        where oi.order_id = p_order_id
        order by oi.id
      loop
        select inv.id, inv.quantity, inv.reserved_quantity
          into v_inventory_id, v_quantity, v_reserved
        from ferremichac.inventory inv
        join ferremichac.locations loc
          on loc.id = inv.location_id
        where inv.variant_id = v_item.variant_id
          and loc.code = 'MAIN'
        for update of inv;

        if not found or v_reserved < v_item.quantity then
          raise exception
            'La reserva de inventario para % es inconsistente.',
            v_item.product_name;
        end if;

        update ferremichac.inventory
        set
          reserved_quantity = reserved_quantity - v_item.quantity,
          updated_at = now()
        where id = v_inventory_id;
      end loop;
    end if;

    v_new_status := 'cancelled';

    if v_payment_status = 'pending' then
      v_new_payment_status := 'cancelled';
    end if;

  elsif p_action = 'mark_paid' then
    if v_status in ('cancelled', 'completed') then
      raise exception 'No se puede registrar el pago en este estado.';
    end if;

    if v_payment_status <> 'pending' then
      raise exception 'El pago ya no está pendiente.';
    end if;

    v_new_payment_status := 'paid';

  elsif p_action = 'mark_refunded' then
    if v_payment_status <> 'paid' then
      raise exception 'Solo un pago registrado como pagado puede marcarse como reembolsado.';
    end if;

    v_new_payment_status := 'refunded';

  else
    raise exception 'Acción administrativa no válida.';
  end if;

  update ferremichac.orders o
  set
    status = v_new_status,
    payment_status = v_new_payment_status,
    updated_at = now()
  where o.id = p_order_id;

  insert into ferremichac_private.order_admin_events (
    order_id,
    actor_user_id,
    action,
    from_status,
    to_status,
    from_payment_status,
    to_payment_status
  )
  values (
    p_order_id,
    v_actor,
    p_action,
    v_status,
    v_new_status,
    v_payment_status,
    v_new_payment_status
  );

  return query
  select
    o.id,
    o.status,
    o.payment_status,
    o.updated_at
  from ferremichac.orders o
  where o.id = p_order_id;
end;
$$;

revoke execute on function ferremichac.admin_order_action(uuid, text)
  from public, anon, authenticated;
grant execute on function ferremichac.admin_order_action(uuid, text)
  to authenticated;

notify pgrst, 'reload schema';
