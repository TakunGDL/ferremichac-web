-- FerreMichac storefront catalog search
-- Migration 005
-- Public read-only catalog RPC with category, name, brand and SKU search.

create or replace function ferremichac.search_catalog(
  p_search text default null,
  p_category_id uuid default null,
  p_limit integer default 12,
  p_offset integer default 0
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with params as (
    select
      nullif(btrim(coalesce(p_search, '')), '') as search_text,
      greatest(1, least(coalesce(p_limit, 12), 48)) as page_limit,
      greatest(0, coalesce(p_offset, 0)) as page_offset
  ),
  matched as (
    select
      p.id,
      p.name,
      p.slug,
      p.brand
    from ferremichac.products p
    cross join params prm
    where p.published = true
      and (
        p_category_id is null
        or exists (
          select 1
          from ferremichac.product_categories pc
          join ferremichac.categories c
            on c.id = pc.category_id
          where pc.product_id = p.id
            and pc.category_id = p_category_id
            and c.active = true
        )
      )
      and (
        prm.search_text is null
        or p.name ilike '%' || prm.search_text || '%'
        or coalesce(p.brand, '') ilike '%' || prm.search_text || '%'
        or exists (
          select 1
          from ferremichac.variants sv
          where sv.product_id = p.id
            and sv.active = true
            and coalesce(sv.sku, '') ilike '%' || prm.search_text || '%'
        )
      )
  ),
  paged as (
    select m.*
    from matched m
    cross join params prm
    order by m.name asc, m.id
    limit (select page_limit from params)
    offset (select page_offset from params)
  ),
  enriched as (
    select
      pg.id,
      pg.name,
      pg.slug,
      pg.brand,
      img.url as image_url,
      img.alt_text as image_alt,
      stats.min_price,
      stats.max_price,
      coalesce(stats.total_stock, 0)::integer as total_stock,
      coalesce(stats.variant_count, 0)::integer as variant_count
    from paged pg
    left join lateral (
      select
        pi.url,
        pi.alt_text
      from ferremichac.product_images pi
      where pi.product_id = pg.id
        and pi.active = true
      order by pi.sort_order asc, pi.id
      limit 1
    ) img on true
    left join lateral (
      select
        min(coalesce(v.promotional_price, v.price)) as min_price,
        max(coalesce(v.promotional_price, v.price)) as max_price,
        count(*)::integer as variant_count,
        coalesce(
          sum(
            greatest(
              coalesce(inv.quantity, 0) - coalesce(inv.reserved_quantity, 0),
              0
            )
          ),
          0
        )::integer as total_stock
      from ferremichac.variants v
      left join ferremichac.inventory inv
        on inv.variant_id = v.id
      where v.product_id = pg.id
        and v.active = true
    ) stats on true
  )
  select jsonb_build_object(
    'total',
    (select count(*) from matched),
    'products',
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', e.id,
            'name', e.name,
            'slug', e.slug,
            'brand', e.brand,
            'imageUrl', e.image_url,
            'imageAlt', e.image_alt,
            'minPrice', e.min_price,
            'maxPrice', e.max_price,
            'totalStock', e.total_stock,
            'variantCount', e.variant_count
          )
          order by e.name asc, e.id
        )
        from enriched e
      ),
      '[]'::jsonb
    )
  );
$$;

revoke execute on function ferremichac.search_catalog(text, uuid, integer, integer)
  from public, anon, authenticated;

grant execute on function ferremichac.search_catalog(text, uuid, integer, integer)
  to anon, authenticated;

notify pgrst, 'reload schema';
