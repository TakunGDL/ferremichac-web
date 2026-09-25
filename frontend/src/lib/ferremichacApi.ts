export type ProductPreview = {
  id: string
  name: string
  slug: string
  brand: string | null
  minPrice: number | null
  maxPrice: number | null
  totalStock: number
  variantCount: number
}

export type CatalogPreview = {
  total: number
  products: ProductPreview[]
}

type ProductRow = {
  id: string
  name: string
  slug: string
  brand: string | null
}

type VariantRow = {
  id: string
  product_id: string
  price: number | string | null
  promotional_price: number | string | null
}

type InventoryRow = {
  variant_id: string
  quantity: number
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

function getHeaders(includeExactCount = false): HeadersInit {
  const apiKey = getApiKey()

  return {
    apikey: apiKey,
    Authorization: `Bearer ${apiKey}`,
    'Accept-Profile': 'ferremichac',
    ...(includeExactCount ? { Prefer: 'count=exact' } : {}),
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

function toNumber(value: number | string | null) {
  if (value === null) {
    return null
  }

  const parsed = Number(value)

  return Number.isFinite(parsed) ? parsed : null
}

async function fetchJson<T>(
  path: string,
  includeExactCount = false,
): Promise<{ data: T; response: Response }> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: getHeaders(includeExactCount),
  })

  if (!response.ok) {
    const details = await response.text()

    throw new Error(
      `No se pudo consultar el catálogo (HTTP ${response.status}): ${details}`,
    )
  }

  return {
    data: (await response.json()) as T,
    response,
  }
}

export async function getCatalogPreview(): Promise<CatalogPreview> {
  const {
    data: productRows,
    response: productsResponse,
  } = await fetchJson<ProductRow[]>(
    '/products?select=id,name,slug,brand&order=name.asc&limit=12',
    true,
  )

  if (productRows.length === 0) {
    return {
      total: parseTotal(productsResponse.headers.get('content-range')),
      products: [],
    }
  }

  const productIds = productRows.map((product) => product.id).join(',')

  const { data: variantRows } = await fetchJson<VariantRow[]>(
    `/variants?select=id,product_id,price,promotional_price&active=eq.true&product_id=in.(${productIds})`,
  )

  const variantIds = variantRows.map((variant) => variant.id)

  let inventoryRows: InventoryRow[] = []

  if (variantIds.length > 0) {
    const inventoryResult = await fetchJson<InventoryRow[]>(
      `/inventory?select=variant_id,quantity&variant_id=in.(${variantIds.join(',')})`,
    )

    inventoryRows = inventoryResult.data
  }

  const stockByVariant = new Map(
    inventoryRows.map((row) => [row.variant_id, row.quantity]),
  )

  const variantsByProduct = new Map<string, VariantRow[]>()

  for (const variant of variantRows) {
    const productVariants = variantsByProduct.get(variant.product_id) ?? []
    productVariants.push(variant)
    variantsByProduct.set(variant.product_id, productVariants)
  }

  const products = productRows.map<ProductPreview>((product) => {
    const variants = variantsByProduct.get(product.id) ?? []

    const prices = variants
      .map((variant) =>
        toNumber(variant.promotional_price) ?? toNumber(variant.price),
      )
      .filter((price): price is number => price !== null)

    const totalStock = variants.reduce(
      (total, variant) => total + (stockByVariant.get(variant.id) ?? 0),
      0,
    )

    return {
      ...product,
      minPrice: prices.length > 0 ? Math.min(...prices) : null,
      maxPrice: prices.length > 0 ? Math.max(...prices) : null,
      totalStock,
      variantCount: variants.length,
    }
  })

  return {
    total: parseTotal(productsResponse.headers.get('content-range')),
    products,
  }
}
