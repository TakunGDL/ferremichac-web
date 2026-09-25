export type ProductPreview = {
  id: string
  name: string
  slug: string
}

export type CatalogPreview = {
  total: number
  products: ProductPreview[]
}

const API_BASE = '/api/rest/v1'

function getApiKey() {
  const apiKey = import.meta.env.VITE_FERREMICHAC_API_KEY?.trim()

  if (!apiKey) {
    throw new Error(
      'Falta VITE_FERREMICHAC_API_KEY en frontend/.env.local',
    )
  }

  return apiKey
}

function getHeaders(): HeadersInit {
  const apiKey = getApiKey()

  return {
    apikey: apiKey,
    Authorization: `Bearer ${apiKey}`,
    'Accept-Profile': 'ferremichac',
    Prefer: 'count=exact',
  }
}

function parseTotal(contentRange: string | null) {
  if (!contentRange) {
    throw new Error('La API no devolvió Content-Range')
  }

  const total = contentRange.split('/').at(-1)

  if (!total || total === '*') {
    throw new Error('La API no devolvió el total exacto del catálogo')
  }

  return Number(total)
}

export async function getCatalogPreview(): Promise<CatalogPreview> {
  const response = await fetch(
    `${API_BASE}/products?select=id,name,slug&order=name.asc&limit=6`,
    {
      headers: getHeaders(),
    },
  )

  if (!response.ok) {
    const details = await response.text()
    throw new Error(
      `No se pudo consultar el catálogo (HTTP ${response.status}): ${details}`,
    )
  }

  const products = (await response.json()) as ProductPreview[]

  return {
    total: parseTotal(response.headers.get('content-range')),
    products,
  }
}
