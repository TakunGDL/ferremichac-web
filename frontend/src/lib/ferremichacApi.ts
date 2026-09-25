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

export type CategoryPreview = {
  id: string
  name: string
  slug: string
  productCount: number
}

export type VariantDetail = {
  id: string
  sku: string | null
  barcode: string | null
  attributes: Record<string, string>
  price: number | null
  promotionalPrice: number | null
  currency: string
  stock: number
}

export type ProductDetail = {
  id: string
  name: string
  slug: string
  brand: string | null
  description: string | null
  freeShipping: boolean
  variants: VariantDetail[]
}

export type PublicOrderInput = {
  clientToken: string
  customerName: string
  phone: string
  email: string | null
  fulfillmentMethod: 'pickup' | 'local_delivery'
  deliveryAddress: string | null
  paymentMethod: 'cash' | 'bank_transfer'
  notes: string | null
  items: Array<{
    variantId: string
    quantity: number
  }>
}

export type OrderReceipt = {
  orderId: string
  orderNumber: string
  subtotal: number
  total: number
}

type OrderReceiptRow = {
  order_id: string
  order_number: string
  subtotal: number | string
  total: number | string
}

type ProductRow = {
  id: string
  name: string
  slug: string
  brand: string | null
}

type ProductDetailRow = ProductRow & {
  description: string | null
  free_shipping: boolean
}

type VariantRow = {
  id: string
  product_id: string
  price: number | string | null
  promotional_price: number | string | null
}

type VariantDetailRow = VariantRow & {
  sku: string | null
  barcode: string | null
  attributes: Record<string, string> | null
  currency: string
}

type InventoryRow = {
  variant_id: string
  quantity: number
  reserved_quantity: number
}

type CategoryRow = {
  id: string
  name: string
  slug: string
}

type ProductCategoryRow = {
  category_id: string
  product_id: string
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

export async function getCategories(): Promise<CategoryPreview[]> {
  const [{ data: categories }, { data: relationships }] = await Promise.all([
    fetchJson<CategoryRow[]>(
      '/categories?select=id,name,slug&active=eq.true&order=name.asc',
    ),
    fetchJson<ProductCategoryRow[]>(
      '/product_categories?select=category_id,product_id',
    ),
  ])

  const productCounts = new Map<string, number>()

  for (const relationship of relationships) {
    productCounts.set(
      relationship.category_id,
      (productCounts.get(relationship.category_id) ?? 0) + 1,
    )
  }

  return categories.map((category) => ({
    ...category,
    productCount: productCounts.get(category.id) ?? 0,
  }))
}

async function getProductRows(
  categoryId?: string,
): Promise<{ products: ProductRow[]; total: number }> {
  if (!categoryId) {
    const {
      data: products,
      response,
    } = await fetchJson<ProductRow[]>(
      '/products?select=id,name,slug,brand&order=name.asc&limit=12',
      true,
    )

    return {
      products,
      total: parseTotal(response.headers.get('content-range')),
    }
  }

  const {
    data: relationships,
    response,
  } = await fetchJson<ProductCategoryRow[]>(
    `/product_categories?select=category_id,product_id&category_id=eq.${encodeURIComponent(categoryId)}&limit=12`,
    true,
  )

  const total = parseTotal(response.headers.get('content-range'))

  if (relationships.length === 0) {
    return {
      products: [],
      total,
    }
  }

  const productIds = relationships
    .map((relationship) => relationship.product_id)
    .join(',')

  const { data: products } = await fetchJson<ProductRow[]>(
    `/products?select=id,name,slug,brand&id=in.(${productIds})&order=name.asc`,
  )

  return {
    products,
    total,
  }
}

export async function getCatalogPreview(
  categoryId?: string,
): Promise<CatalogPreview> {
  const {
    products: productRows,
    total,
  } = await getProductRows(categoryId)

  if (productRows.length === 0) {
    return {
      total,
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
      `/inventory?select=variant_id,quantity,reserved_quantity&variant_id=in.(${variantIds.join(',')})`,
    )

    inventoryRows = inventoryResult.data
  }

  const stockByVariant = new Map(
    inventoryRows.map((row) => [
      row.variant_id,
      Math.max(0, row.quantity - row.reserved_quantity),
    ]),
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
      (stock, variant) => stock + (stockByVariant.get(variant.id) ?? 0),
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
    total,
    products,
  }
}

export async function getProductDetail(
  productId: string,
): Promise<ProductDetail> {
  const encodedProductId = encodeURIComponent(productId)

  const { data: products } = await fetchJson<ProductDetailRow[]>(
    `/products?select=id,name,slug,brand,description,free_shipping&id=eq.${encodedProductId}&limit=1`,
  )

  const product = products[0]

  if (!product) {
    throw new Error('El producto solicitado no está disponible.')
  }

  const { data: variants } = await fetchJson<VariantDetailRow[]>(
    `/variants?select=id,product_id,sku,barcode,attributes,price,promotional_price,currency&active=eq.true&product_id=eq.${encodedProductId}&order=source_row_number.asc`,
  )

  const variantIds = variants.map((variant) => variant.id)

  let inventoryRows: InventoryRow[] = []

  if (variantIds.length > 0) {
    const inventoryResult = await fetchJson<InventoryRow[]>(
      `/inventory?select=variant_id,quantity,reserved_quantity&variant_id=in.(${variantIds.join(',')})`,
    )

    inventoryRows = inventoryResult.data
  }

  const stockByVariant = new Map(
    inventoryRows.map((row) => [
      row.variant_id,
      Math.max(0, row.quantity - row.reserved_quantity),
    ]),
  )

  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    brand: product.brand,
    description: product.description,
    freeShipping: product.free_shipping,
    variants: variants.map((variant) => ({
      id: variant.id,
      sku: variant.sku,
      barcode: variant.barcode,
      attributes: variant.attributes ?? {},
      price: toNumber(variant.price),
      promotionalPrice: toNumber(variant.promotional_price),
      currency: variant.currency,
      stock: stockByVariant.get(variant.id) ?? 0,
    })),
  }
}


export async function createPublicOrder(
  input: PublicOrderInput,
): Promise<OrderReceipt> {
  const response = await fetch(`${API_BASE}/rpc/create_public_order`, {
    method: 'POST',
    headers: {
      ...getHeaders(),
      'Content-Type': 'application/json',
      'Content-Profile': 'ferremichac',
    },
    body: JSON.stringify({
      p_client_token: input.clientToken,
      p_customer_name: input.customerName,
      p_phone: input.phone,
      p_email: input.email,
      p_fulfillment_method: input.fulfillmentMethod,
      p_delivery_address: input.deliveryAddress,
      p_payment_method: input.paymentMethod,
      p_notes: input.notes,
      p_items: input.items.map((item) => ({
        variant_id: item.variantId,
        quantity: item.quantity,
      })),
    }),
  })

  if (!response.ok) {
    const details = await response.json().catch(() => null)
    const message =
      details && typeof details.message === 'string'
        ? details.message
        : `No se pudo crear el pedido (HTTP ${response.status}).`

    throw new Error(message)
  }

  const rows = (await response.json()) as OrderReceiptRow[]
  const row = rows[0]

  if (!row) {
    throw new Error('La API no devolvió la confirmación del pedido.')
  }

  return {
    orderId: row.order_id,
    orderNumber: row.order_number,
    subtotal: Number(row.subtotal),
    total: Number(row.total),
  }
}
