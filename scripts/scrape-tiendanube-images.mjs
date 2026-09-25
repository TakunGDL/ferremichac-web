#!/usr/bin/env node

/**
 * FerreMichac · Tiendanube product image importer
 *
 * Reads published product ids/slugs from the local PostgREST API, visits the
 * current public Tiendanube product URL, extracts the Open Graph image and
 * generates SQL that can be reviewed before importing.
 *
 * It DOES NOT modify PostgreSQL by itself.
 */

import fs from 'node:fs/promises'
import path from 'node:path'

const STORE_URL = process.env.FERREMICHAC_SOURCE_STORE_URL ?? 'https://www.ferremichac.com'
const API_URL = process.env.FERREMICHAC_LOCAL_API_URL ?? 'http://127.0.0.1:54321/rest/v1'
const API_KEY = process.env.FERREMICHAC_API_KEY
const OUTPUT =
  process.env.FERREMICHAC_IMAGE_SQL ??
  path.resolve('database/import/generated_product_images.sql')
const CONCURRENCY = Number(process.env.FERREMICHAC_IMAGE_CONCURRENCY ?? 6)

if (!API_KEY) {
  console.error('Falta FERREMICHAC_API_KEY.')
  process.exit(1)
}

function sqlLiteral(value) {
  if (value === null || value === undefined) {
    return 'null'
  }

  return `'${String(value).replaceAll("'", "''")}'`
}

function decodeHtml(value) {
  return value
    .replaceAll('&amp;', '&')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
}

function isLikelyProductImage(value) {
  if (!value || value.includes('empty-placeholder')) {
    return false
  }

  try {
    const url = new URL(value)

    return (
      url.protocol === 'https:' &&
      url.pathname.includes('/products/')
    )
  } catch {
    return false
  }
}

function extractMeta(html, property) {
  const escaped = property.replace(/[.*+?^$()|[\]{}\\]/g, '\\$&')
  const patterns = [
    new RegExp(
      `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["'][^>]*>`,
      'i',
    ),
    new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["'][^>]*>`,
      'i',
    ),
  ]

  for (const pattern of patterns) {
    const match = html.match(pattern)

    if (match?.[1]) {
      return decodeHtml(match[1].trim())
    }
  }

  return null
}

async function fetchProducts() {
  const products = []
  const pageSize = 500

  for (let offset = 0; ; offset += pageSize) {
    const response = await fetch(
      `${API_URL}/products?select=id,slug,name&published=eq.true&order=name.asc&limit=${pageSize}&offset=${offset}`,
      {
        headers: {
          apikey: API_KEY,
          Authorization: `Bearer ${API_KEY}`,
          'Accept-Profile': 'ferremichac',
        },
      },
    )

    if (!response.ok) {
      throw new Error(
        `No se pudo leer el catálogo local (HTTP ${response.status}): ${await response.text()}`,
      )
    }

    const rows = await response.json()
    products.push(...rows)

    if (rows.length < pageSize) {
      break
    }
  }

  return products
}

async function fetchProductImage(product) {
  const url = `${STORE_URL.replace(/\/$/, '')}/productos/${encodeURIComponent(product.slug)}/`

  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'FerreMichac-Migration/1.0 (+catalog image migration)',
        Accept: 'text/html,application/xhtml+xml',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(15_000),
    })

    if (!response.ok) {
      return {
        product,
        sourceUrl: url,
        imageUrl: null,
        error: `HTTP ${response.status}`,
      }
    }

    const html = await response.text()
    const candidateImage =
      extractMeta(html, 'og:image:secure_url') ??
      extractMeta(html, 'og:image')

    const imageUrl = isLikelyProductImage(candidateImage)
      ? candidateImage
      : null

    return {
      product,
      sourceUrl: url,
      imageUrl,
      error: imageUrl
        ? null
        : candidateImage
          ? 'og:image no corresponde a una imagen de producto'
          : 'Sin og:image',
    }
  } catch (error) {
    return {
      product,
      sourceUrl: url,
      imageUrl: null,
      error: error instanceof Error ? error.message : 'Error desconocido',
    }
  }
}

async function mapConcurrent(items, concurrency, worker) {
  const results = new Array(items.length)
  let index = 0

  async function run() {
    while (true) {
      const current = index
      index += 1

      if (current >= items.length) {
        return
      }

      results[current] = await worker(items[current], current)
    }
  }

  await Promise.all(
    Array.from(
      { length: Math.max(1, Math.min(concurrency, items.length)) },
      () => run(),
    ),
  )

  return results
}

const products = await fetchProducts()

console.log(`Productos publicados encontrados: ${products.length}`)
console.log(`Origen: ${STORE_URL}`)
console.log('Consultando imágenes...')

let processed = 0

const results = await mapConcurrent(
  products,
  CONCURRENCY,
  async (product) => {
    const result = await fetchProductImage(product)
    processed += 1

    if (processed % 50 === 0 || processed === products.length) {
      console.log(`Procesados: ${processed}/${products.length}`)
    }

    return result
  },
)

const found = results.filter((result) => result.imageUrl)
const missing = results.filter((result) => !result.imageUrl)

const lines = [
  '-- Generated by scripts/scrape-tiendanube-images.mjs',
  `-- Source: ${STORE_URL}`,
  `-- Generated: ${new Date().toISOString()}`,
  `-- Images found: ${found.length}`,
  `-- Missing/errors: ${missing.length}`,
  '',
  'begin;',
  '',
]

for (const result of found) {
  lines.push(
    'insert into ferremichac.product_images (product_id, url, alt_text, sort_order, active)',
    'select',
    `  ${sqlLiteral(result.product.id)}::uuid,`,
    `  ${sqlLiteral(result.imageUrl)},`,
    `  ${sqlLiteral(result.product.name)},`,
    '  0,',
    '  true',
    'where not exists (',
    '  select 1',
    '  from ferremichac.product_images pi',
    `  where pi.product_id = ${sqlLiteral(result.product.id)}::uuid`,
    `    and pi.url = ${sqlLiteral(result.imageUrl)}`,
    ');',
    '',
  )
}

lines.push('commit;', '')

if (missing.length > 0) {
  lines.push('-- Products without an imported image:')

  for (const result of missing) {
    lines.push(
      `-- ${result.product.slug} | ${result.error} | ${result.sourceUrl}`,
    )
  }

  lines.push('')
}

await fs.mkdir(path.dirname(OUTPUT), { recursive: true })
await fs.writeFile(OUTPUT, lines.join('\n'), 'utf8')

console.log('')
console.log(`Imágenes encontradas: ${found.length}`)
console.log(`Sin imagen/error: ${missing.length}`)
console.log(`SQL generado: ${OUTPUT}`)
console.log('')
console.log('Revisa el archivo antes de ejecutarlo. Este script no modificó PostgreSQL.')
