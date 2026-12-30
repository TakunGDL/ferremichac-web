// Run on LAB01, where supabase-db and the loopback Storage gateway are available.
// Read-only SQL; no credentials or database dumps are written to the public tree.
import { execFileSync } from 'node:child_process'
import { mkdir, writeFile, rename, rm, mkdtemp } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'

const root = fileURLToPath(new URL('../', import.meta.url))
const destination = resolve(root, 'frontend/public/catalog')
const sql = `
SELECT jsonb_build_object(
  'version', 1, 'exportedAt', now(),
  'categories', COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'id',c.id,'name',c.name,'slug',c.slug) ORDER BY c.name,c.id)
    FROM ferremichac.categories c WHERE c.active), '[]'::jsonb),
  'products', COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'id',p.id,'name',p.name,'slug',p.slug,'brand',p.brand,
    'description',p.description,'seoTitle',p.seo_title,'seoDescription',p.seo_description,
    'freeShipping',false,
    'categoryIds',COALESCE((SELECT jsonb_agg(pc.category_id) FROM ferremichac.product_categories pc
      JOIN ferremichac.categories c ON c.id=pc.category_id AND c.active WHERE pc.product_id=p.id),'[]'::jsonb),
    'variants',COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'id',v.id,'sku',v.sku,'barcode',v.barcode,'attributes',v.attributes,
      'price',v.price,'promotionalPrice',v.promotional_price,'currency',v.currency)
      ORDER BY v.source_row_number NULLS LAST,v.id)
      FROM ferremichac.variants v WHERE v.product_id=p.id AND v.active),'[]'::jsonb),
    'images',COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'id',i.id,'variantId',i.variant_id,'altText',i.alt_text,'sortOrder',i.sort_order,
      'bucket',i.storage_bucket,'path',i.storage_path) ORDER BY i.sort_order,i.id)
      FROM ferremichac.product_images i WHERE i.product_id=p.id AND i.active),'[]'::jsonb)
    ) ORDER BY p.name,p.id) FROM ferremichac.products p WHERE p.published),'[]'::jsonb)
);
`
const container = process.env.FERREMICHAC_DB_CONTAINER || 'supabase-db'
const output = execFileSync('docker', ['exec', '-i', container, 'psql', '-X', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-At'], {
  input: 'BEGIN READ ONLY;\n' + sql + '\nROLLBACK;\n', encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
})
const snapshot = JSON.parse(output.split('\n').find(line => line.startsWith('{')) || 'null')
if (!snapshot?.products?.length) throw new Error('No hay productos publicados; se conserva la versión previa.')
await mkdir(resolve(root, 'frontend/public'), { recursive: true })
await mkdir(resolve(root, 'data'), { recursive: true })
const staging = await mkdtemp(resolve(root, 'data/.catalog-export-'))
let images = 0
try {
  await mkdir(join(staging, 'images'))
  for (const product of snapshot.products) {
    if (!product.slug || !product.name) throw new Error('Producto sin nombre o slug: ' + product.id)
    for (const image of product.images) {
      if (image.bucket !== 'ferremichac-products' || !image.path || image.path.split('/').some(segment => !segment || segment === '.' || segment === '..')) {
        throw new Error('Imagen sin copia local válida: ' + image.id + '. Revisa Storage antes de publicar.')
      }
      const url = 'http://127.0.0.1:54321/storage/v1/object/public/' + image.bucket + '/' + image.path.split('/').map(encodeURIComponent).join('/')
      const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000) })
      const kind = response.headers.get('content-type')?.split(';')[0]
      const ext = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/avif': 'avif' }[kind]
      if (!response.ok || !ext) throw new Error('No se pudo recuperar imagen ' + image.id + ': HTTP ' + response.status + ' ' + kind)
      const bytes = Buffer.from(await response.arrayBuffer())
      if (!bytes.length || bytes.length > 25 * 1024 * 1024) throw new Error('Tamaño de imagen no permitido: ' + image.id)
      const filename = createHash('sha256').update(bytes).digest('hex') + '.' + ext
      await writeFile(join(staging, 'images', filename), bytes)
      image.url = '/catalog/images/' + filename
      delete image.bucket
      delete image.path
      images++
      if (images % 50 === 0) console.log('Imágenes recuperadas:', images)
    }
  }
  await writeFile(join(staging, 'catalog.json'), JSON.stringify(snapshot) + '\n')
  // Keep the previous export recoverable if the final rename fails.
  const previous = resolve(root, 'data/static-export-previous')
  await rm(previous, { recursive: true, force: true })
  let hadPrevious = false
  try { await rename(destination, previous); hadPrevious = true } catch (error) { if (error.code !== 'ENOENT') throw error }
  try { await rename(staging, destination) } catch (error) {
    if (hadPrevious) await rename(previous, destination)
    throw error
  }
  console.log(JSON.stringify({ products: snapshot.products.length, variants: snapshot.products.reduce((n,p)=>n+p.variants.length,0), categories: snapshot.categories.length, images }, null, 2))
  console.log('Catálogo local generado. Revisa precios, descripciones y fotografías antes de subirlo a GitHub.')
} finally {
  await rm(staging, { recursive: true, force: true })
}
