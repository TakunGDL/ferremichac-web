#!/usr/bin/env node

/**
 * FerreMichac production smoke test.
 *
 * Required:
 *   FERREMICHAC_SMOKE_API_KEY
 *
 * Optional:
 *   FERREMICHAC_SMOKE_URL=http://127.0.0.1:8088
 */

const BASE_URL = (
  process.env.FERREMICHAC_SMOKE_URL ??
  'http://127.0.0.1:8088'
).replace(/\/$/, '')

const API_KEY = process.env.FERREMICHAC_SMOKE_API_KEY

if (!API_KEY) {
  console.error('Falta FERREMICHAC_SMOKE_API_KEY.')
  process.exit(1)
}

const apiHeaders = {
  apikey: API_KEY,
  Authorization: `Bearer ${API_KEY}`,
  'Accept-Profile': 'ferremichac',
}

async function check(name, fn) {
  try {
    const detail = await fn()
    console.log(`✓ ${name}${detail ? ` — ${detail}` : ''}`)
    return true
  } catch (error) {
    console.error(
      `✗ ${name} — ${error instanceof Error ? error.message : String(error)}`,
    )
    return false
  }
}

async function expectResponse(url, options = {}, expected = 200) {
  const response = await fetch(url, {
    ...options,
    redirect: 'follow',
    signal: AbortSignal.timeout(15_000),
  })

  if (response.status !== expected) {
    const body = await response.text().catch(() => '')
    throw new Error(
      `HTTP ${response.status}${body ? `: ${body.slice(0, 300)}` : ''}`,
    )
  }

  return response
}

let sampleProduct = null
let sampleImage = null

const results = []

results.push(
  await check('Frontend health', async () => {
    const response = await expectResponse(`${BASE_URL}/healthz`)
    const body = (await response.text()).trim()

    if (body !== 'ok') {
      throw new Error(`respuesta inesperada: ${body}`)
    }

    return '200'
  }),
)

results.push(
  await check('Supabase Storage', async () => {
    await expectResponse(`${BASE_URL}/api/storage/v1/status`)
    return '200'
  }),
)

results.push(
  await check('Catálogo público', async () => {
    const response = await expectResponse(
      `${BASE_URL}/api/rest/v1/products?select=id,slug,name&published=eq.true&order=name.asc&limit=1`,
      { headers: apiHeaders },
    )

    const rows = await response.json()

    if (!Array.isArray(rows) || rows.length === 0) {
      throw new Error('no regresó productos publicados')
    }

    sampleProduct = rows[0]
    return sampleProduct.slug
  }),
)

results.push(
  await check('Búsqueda RPC', async () => {
    const response = await expectResponse(
      `${BASE_URL}/api/rest/v1/rpc/search_catalog`,
      {
        method: 'POST',
        headers: {
          ...apiHeaders,
          'Content-Profile': 'ferremichac',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          p_search: null,
          p_category_id: null,
          p_limit: 1,
          p_offset: 0,
        }),
      },
    )

    const payload = await response.json()

    if (!payload || !Array.isArray(payload.products)) {
      throw new Error('respuesta RPC inválida')
    }

    return `${payload.products.length} resultado(s)`
  }),
)

results.push(
  await check('URL directa de producto', async () => {
    if (!sampleProduct?.slug) {
      throw new Error('sin producto de muestra')
    }

    await expectResponse(
      `${BASE_URL}/producto/${encodeURIComponent(sampleProduct.slug)}`,
    )

    return 'SPA 200'
  }),
)

results.push(
  await check('Imagen propia', async () => {
    if (!sampleProduct?.id) {
      throw new Error('sin producto de muestra')
    }

    const response = await expectResponse(
      `${BASE_URL}/api/rest/v1/product_images?select=url&product_id=eq.${encodeURIComponent(sampleProduct.id)}&active=eq.true&storage_path=not.is.null&order=sort_order.asc&limit=1`,
      { headers: apiHeaders },
    )

    const rows = await response.json()

    if (!Array.isArray(rows) || rows.length === 0) {
      return 'producto de muestra sin imagen propia; omitida'
    }

    sampleImage = rows[0]?.url

    if (!sampleImage?.startsWith('/api/storage/v1/object/public/')) {
      throw new Error('la imagen de muestra no usa Storage propio')
    }

    const imageResponse = await expectResponse(
      `${BASE_URL}${sampleImage}`,
    )

    const contentType =
      imageResponse.headers.get('content-type') ?? ''

    if (!contentType.startsWith('image/')) {
      throw new Error(`Content-Type inesperado: ${contentType}`)
    }

    return contentType
  }),
)

console.log('')

if (results.every(Boolean)) {
  console.log('FerreMichac smoke test: OK')
  process.exit(0)
}

console.error('FerreMichac smoke test: FALLÓ')
process.exit(2)
