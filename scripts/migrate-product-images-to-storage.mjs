#!/usr/bin/env node

/**
 * FerreMichac · move imported product images into owned Supabase Storage.
 *
 * Required:
 *   FERREMICHAC_SERVICE_ROLE_KEY
 *
 * Optional:
 *   FERREMICHAC_SUPABASE_URL=http://127.0.0.1:54321
 *   FERREMICHAC_STORAGE_BUCKET=ferremichac-products
 *   FERREMICHAC_IMAGE_MIGRATION_LIMIT=0   (0 = all)
 *   FERREMICHAC_IMAGE_MIGRATION_CONCURRENCY=4
 *
 * The script is resumable:
 * - already migrated rows are skipped
 * - uploads use deterministic paths
 * - the DB row changes only after the uploaded object is publicly readable
 */

import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const SUPABASE_URL = (
  process.env.FERREMICHAC_SUPABASE_URL ??
  'http://127.0.0.1:54321'
).replace(/\/$/, '')

const SERVICE_KEY = process.env.FERREMICHAC_SERVICE_ROLE_KEY
const BUCKET =
  process.env.FERREMICHAC_STORAGE_BUCKET ??
  'ferremichac-products'
const LIMIT = Number(
  process.env.FERREMICHAC_IMAGE_MIGRATION_LIMIT ?? 0,
)
const CONCURRENCY = Number(
  process.env.FERREMICHAC_IMAGE_MIGRATION_CONCURRENCY ?? 4,
)
const MAX_BYTES = 10 * 1024 * 1024
const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(scriptDir, '..')
const REPORT_DIR = path.join(repoRoot, 'database/audit')
const PUBLIC_PREFIX =
  `/api/storage/v1/object/public/${BUCKET}`

const allowedMimeTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
])

if (!SERVICE_KEY) {
  console.error('Falta FERREMICHAC_SERVICE_ROLE_KEY.')
  process.exit(1)
}

function headers(extra = {}) {
  return {
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
    ...extra,
  }
}

async function responseError(response) {
  const body = await response.text().catch(() => '')

  return `HTTP ${response.status}${body ? `: ${body}` : ''}`
}

async function ensureBucket() {
  const getResponse = await fetch(
    `${SUPABASE_URL}/storage/v1/bucket/${encodeURIComponent(BUCKET)}`,
    { headers: headers() },
  )

  if (getResponse.ok) {
    const bucket = await getResponse.json()

    if (!bucket.public) {
      throw new Error(
        `El bucket ${BUCKET} ya existe pero no es público. No se modificó automáticamente.`,
      )
    }

    console.log(`Bucket existente: ${BUCKET} (público)`)
    return
  }

  const getBody = await getResponse.text()
  let missingBucket = getResponse.status === 404

  if (getBody) {
    try {
      const details = JSON.parse(getBody)
      missingBucket =
        missingBucket ||
        details?.code === 'NoSuchBucket' ||
        String(details?.statusCode) === '404'
    } catch {
      // Keep the HTTP status based result for non-JSON responses.
    }
  }

  if (!missingBucket) {
    throw new Error(
      `No se pudo consultar el bucket: HTTP ${getResponse.status}${getBody ? `: ${getBody}` : ''}`,
    )
  }

  const createResponse = await fetch(
    `${SUPABASE_URL}/storage/v1/bucket`,
    {
      method: 'POST',
      headers: headers({
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify({
        id: BUCKET,
        name: BUCKET,
        public: true,
        file_size_limit: MAX_BYTES,
        allowed_mime_types: Array.from(allowedMimeTypes),
      }),
    },
  )

  if (!createResponse.ok) {
    throw new Error(
      `No se pudo crear el bucket: ${await responseError(createResponse)}`,
    )
  }

  console.log(`Bucket creado: ${BUCKET} (público)`)
}

async function fetchImageRows() {
  const rows = []
  const pageSize = 500

  for (let offset = 0; ; offset += pageSize) {
    const response = await fetch(
      `${SUPABASE_URL}/rest/v1/product_images?select=id,product_id,url,source_url,storage_bucket,storage_path,alt_text&active=eq.true&order=created_at.asc&limit=${pageSize}&offset=${offset}`,
      {
        headers: headers({
          'Accept-Profile': 'ferremichac',
        }),
      },
    )

    if (!response.ok) {
      throw new Error(
        `No se pudo leer product_images: ${await responseError(response)}`,
      )
    }

    const page = await response.json()
    rows.push(...page)

    if (page.length < pageSize) {
      break
    }
  }

  return rows
}

function extensionFor(contentType, sourceUrl) {
  if (contentType === 'image/jpeg') return 'jpg'
  if (contentType === 'image/png') return 'png'
  if (contentType === 'image/webp') return 'webp'
  if (contentType === 'image/gif') return 'gif'

  try {
    const ext = new URL(sourceUrl).pathname
      .split('.')
      .pop()
      ?.toLowerCase()

    if (['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext)) {
      return ext === 'jpeg' ? 'jpg' : ext
    }
  } catch {
    // handled by MIME validation before upload
  }

  return 'img'
}

async function downloadImage(sourceUrl) {
  const response = await fetch(sourceUrl, {
    redirect: 'follow',
    headers: {
      'User-Agent':
        'FerreMichac-Media-Migration/1.0 (+owned media migration)',
      Accept: 'image/avif,image/webp,image/png,image/jpeg,image/gif,image/*',
    },
    signal: AbortSignal.timeout(30_000),
  })

  if (!response.ok) {
    throw new Error(
      `Descarga falló: ${await responseError(response)}`,
    )
  }

  const rawContentType =
    response.headers.get('content-type')?.split(';')[0]?.trim() ?? ''
  const contentType =
    rawContentType === 'image/jpg'
      ? 'image/jpeg'
      : rawContentType

  if (!allowedMimeTypes.has(contentType)) {
    throw new Error(
      `Tipo de archivo no permitido: ${contentType || 'desconocido'}`,
    )
  }

  const arrayBuffer = await response.arrayBuffer()

  if (arrayBuffer.byteLength === 0) {
    throw new Error('La imagen descargada está vacía.')
  }

  if (arrayBuffer.byteLength > MAX_BYTES) {
    throw new Error(
      `La imagen excede 10 MB (${arrayBuffer.byteLength} bytes).`,
    )
  }

  return {
    body: new Uint8Array(arrayBuffer),
    contentType,
    bytes: arrayBuffer.byteLength,
  }
}

async function uploadImage(storagePath, image) {
  const encodedPath = storagePath
    .split('/')
    .map(encodeURIComponent)
    .join('/')

  const response = await fetch(
    `${SUPABASE_URL}/storage/v1/object/${encodeURIComponent(BUCKET)}/${encodedPath}`,
    {
      method: 'POST',
      headers: headers({
        'Content-Type': image.contentType,
        'cache-control': 'max-age=31536000',
        'x-upsert': 'true',
      }),
      body: image.body,
    },
  )

  if (!response.ok) {
    throw new Error(
      `Upload falló: ${await responseError(response)}`,
    )
  }
}

async function verifyPublicObject(storagePath) {
  const encodedPath = storagePath
    .split('/')
    .map(encodeURIComponent)
    .join('/')

  const response = await fetch(
    `${SUPABASE_URL}/storage/v1/object/public/${encodeURIComponent(BUCKET)}/${encodedPath}`,
    {
      method: 'GET',
      signal: AbortSignal.timeout(15_000),
    },
  )

  if (!response.ok) {
    throw new Error(
      `La verificación pública falló: HTTP ${response.status}`,
    )
  }

  const contentType =
    response.headers.get('content-type')?.split(';')[0]?.trim() ?? ''

  if (!contentType.startsWith('image/')) {
    throw new Error(
      `La URL pública no devolvió una imagen: ${contentType || 'sin Content-Type'}`,
    )
  }
}

async function updateImageRow(row, storagePath) {
  const publicUrl = `${PUBLIC_PREFIX}/${storagePath}`
  const originalUrl = row.source_url || row.url

  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/product_images?id=eq.${encodeURIComponent(row.id)}`,
    {
      method: 'PATCH',
      headers: headers({
        'Content-Profile': 'ferremichac',
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      }),
      body: JSON.stringify({
        source_url: originalUrl,
        storage_bucket: BUCKET,
        storage_path: storagePath,
        url: publicUrl,
        migrated_at: new Date().toISOString(),
      }),
    },
  )

  if (!response.ok) {
    throw new Error(
      `No se pudo actualizar product_images: ${await responseError(response)}`,
    )
  }

  return publicUrl
}

async function migrateRow(row) {
  if (
    row.storage_bucket === BUCKET &&
    row.storage_path &&
    row.url?.startsWith(PUBLIC_PREFIX)
  ) {
    return {
      id: row.id,
      status: 'skipped',
      reason: 'already_migrated',
      url: row.url,
    }
  }

  const sourceUrl = row.source_url || row.url

  if (!/^https?:\/\//i.test(sourceUrl)) {
    return {
      id: row.id,
      status: 'skipped',
      reason: 'not_external_http_url',
      url: sourceUrl,
    }
  }

  const image = await downloadImage(sourceUrl)
  const extension = extensionFor(image.contentType, sourceUrl)
  const storagePath =
    `products/${row.product_id}/${row.id}.${extension}`

  await uploadImage(storagePath, image)
  await verifyPublicObject(storagePath)
  const newUrl = await updateImageRow(row, storagePath)

  return {
    id: row.id,
    status: 'migrated',
    bytes: image.bytes,
    contentType: image.contentType,
    sourceUrl,
    storagePath,
    url: newUrl,
  }
}

async function mapConcurrent(items, concurrency, worker) {
  const results = new Array(items.length)
  let cursor = 0

  async function run() {
    while (true) {
      const index = cursor
      cursor += 1

      if (index >= items.length) {
        return
      }

      try {
        results[index] = await worker(items[index], index)
      } catch (error) {
        results[index] = {
          id: items[index]?.id,
          status: 'failed',
          url: items[index]?.url,
          error:
            error instanceof Error
              ? error.message
              : 'Error desconocido',
        }
      }
    }
  }

  await Promise.all(
    Array.from(
      {
        length: Math.max(
          1,
          Math.min(concurrency, items.length || 1),
        ),
      },
      () => run(),
    ),
  )

  return results
}

await ensureBucket()

const allRows = await fetchImageRows()
const candidates = allRows.filter(
  (row) =>
    !(
      row.storage_bucket === BUCKET &&
      row.storage_path &&
      row.url?.startsWith(PUBLIC_PREFIX)
    ),
)

const selected =
  LIMIT > 0
    ? candidates.slice(0, LIMIT)
    : candidates

console.log(`Imágenes activas en BD: ${allRows.length}`)
console.log(`Pendientes de migrar: ${candidates.length}`)
console.log(
  `Procesando en esta ejecución: ${selected.length}`,
)
console.log('')

let completed = 0

const results = await mapConcurrent(
  selected,
  CONCURRENCY,
  async (row) => {
    const result = await migrateRow(row)
    completed += 1

    if (
      completed % 25 === 0 ||
      completed === selected.length
    ) {
      console.log(
        `Procesadas: ${completed}/${selected.length}`,
      )
    }

    return result
  },
)

const migrated = results.filter(
  (item) => item?.status === 'migrated',
)
const failed = results.filter(
  (item) => item?.status === 'failed',
)
const skipped = results.filter(
  (item) => item?.status === 'skipped',
)

await fs.mkdir(REPORT_DIR, { recursive: true })

const reportPath = path.join(
  REPORT_DIR,
  `product-image-storage-${new Date()
    .toISOString()
    .replaceAll(':', '-')
    .replaceAll('.', '-')}.json`,
)

await fs.writeFile(
  reportPath,
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      bucket: BUCKET,
      totalActiveRows: allRows.length,
      pendingBeforeRun: candidates.length,
      attempted: selected.length,
      migrated: migrated.length,
      failed: failed.length,
      skipped: skipped.length,
      results,
    },
    null,
    2,
  ),
  'utf8',
)

console.log('')
console.log(`Migradas: ${migrated.length}`)
console.log(`Fallidas: ${failed.length}`)
console.log(`Omitidas: ${skipped.length}`)
console.log(`Reporte: ${reportPath}`)

if (failed.length > 0) {
  console.log('')
  console.log('Primeras fallas:')

  for (const item of failed.slice(0, 10)) {
    console.log(`- ${item.id}: ${item.error}`)
  }

  process.exitCode = 2
}
