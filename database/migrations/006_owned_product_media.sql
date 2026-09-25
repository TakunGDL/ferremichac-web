-- FerreMichac owned product media
-- Migration 006
-- Preserves original image URLs and records owned Storage object locations.

begin;

alter table ferremichac.product_images
  add column if not exists source_url text,
  add column if not exists storage_bucket text,
  add column if not exists storage_path text,
  add column if not exists migrated_at timestamptz;

update ferremichac.product_images
set source_url = url
where source_url is null
  and url ~ '^https?://';

create unique index if not exists product_images_storage_object_uidx
  on ferremichac.product_images (storage_bucket, storage_path)
  where storage_bucket is not null
    and storage_path is not null;

alter table ferremichac.product_images
  drop constraint if exists product_images_storage_pair_check;

alter table ferremichac.product_images
  add constraint product_images_storage_pair_check
  check (
    (storage_bucket is null and storage_path is null)
    or
    (storage_bucket is not null and storage_path is not null)
  );

commit;

notify pgrst, 'reload schema';
