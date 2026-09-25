-- FerreMichac owned media audit

select
  count(*) filter (where active) as active_images,
  count(*) filter (
    where active
      and storage_bucket = 'ferremichac-products'
      and storage_path is not null
      and url like '/api/storage/v1/object/public/ferremichac-products/%'
  ) as owned_images,
  count(*) filter (
    where active
      and (
        storage_path is null
        or storage_bucket is null
        or url not like '/api/storage/v1/object/public/ferremichac-products/%'
      )
  ) as external_or_pending,
  count(*) filter (
    where active
      and source_url is not null
  ) as source_urls_preserved
from ferremichac.product_images;

select
  pi.id,
  p.slug,
  pi.url,
  pi.source_url,
  pi.storage_bucket,
  pi.storage_path,
  pi.migrated_at
from ferremichac.product_images pi
join ferremichac.products p
  on p.id = pi.product_id
where pi.active
order by pi.migrated_at desc nulls last, p.slug
limit 20;
