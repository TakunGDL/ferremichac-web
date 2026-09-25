export type ProductPreview = {
  id: string
  name: string
  slug: string
  brand: string | null
  imageUrl: string | null
  imageAlt: string | null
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

export type ProductImage = {
  id: string
  variantId: string | null
  url: string
  altText: string | null
  sortOrder: number
}

export type ProductDetail = {
  id: string
  name: string
  slug: string
  brand: string | null
  description: string | null
  seoTitle: string | null
  seoDescription: string | null
  freeShipping: boolean
  images: ProductImage[]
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

type ProductDetailRow = {
  id: string
  name: string
  slug: string
  brand: string | null
  description: string | null
  seo_title: string | null
  seo_description: string | null
  free_shipping: boolean
}

type VariantDetailRow = {
  id: string
  product_id: string
  price: number | string | null
  promotional_price: number | string | null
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

type ProductImageRow = {
  id: string
  variant_id: string | null
  url: string
  alt_text: string | null
  sort_order: number
}

type CatalogRpcResponse = {
  total: number | string
  products: Array<{
    id: string
    name: string
    slug: string
    brand: string | null
    imageUrl: string | null
    imageAlt: string | null
    minPrice: number | string | null
    maxPrice: number | string | null
    totalStock: number
    variantCount: number
  }>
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

export async function getCatalogPreview(
  categoryId?: string,
  searchTerm?: string,
  offset = 0,
  limit = 12,
): Promise<CatalogPreview> {
  const response = await fetch(`${API_BASE}/rpc/search_catalog`, {
    method: 'POST',
    headers: {
      ...getHeaders(),
      'Content-Type': 'application/json',
      'Content-Profile': 'ferremichac',
    },
    body: JSON.stringify({
      p_search: searchTerm?.trim() || null,
      p_category_id: categoryId ?? null,
      p_limit: limit,
      p_offset: offset,
    }),
  })

  if (!response.ok) {
    const details = await response.json().catch(() => null)
    const message =
      details && typeof details.message === 'string'
        ? details.message
        : `No se pudo buscar en el catálogo (HTTP ${response.status}).`

    throw new Error(message)
  }

  const result = (await response.json()) as CatalogRpcResponse

  return {
    total: Number(result.total),
    products: result.products.map((product) => ({
      id: product.id,
      name: product.name,
      slug: product.slug,
      brand: product.brand,
      imageUrl: product.imageUrl,
      imageAlt: product.imageAlt,
      minPrice: toNumber(product.minPrice),
      maxPrice: toNumber(product.maxPrice),
      totalStock: product.totalStock,
      variantCount: product.variantCount,
    })),
  }
}

async function buildProductDetail(
  product: ProductDetailRow,
): Promise<ProductDetail> {
  const encodedProductId = encodeURIComponent(product.id)

  const [{ data: variants }, { data: images }] = await Promise.all([
    fetchJson<VariantDetailRow[]>(
      `/variants?select=id,product_id,sku,barcode,attributes,price,promotional_price,currency&active=eq.true&product_id=eq.${encodedProductId}&order=source_row_number.asc`,
    ),
    fetchJson<ProductImageRow[]>(
      `/product_images?select=id,variant_id,url,alt_text,sort_order&product_id=eq.${encodedProductId}&active=eq.true&order=sort_order.asc,id.asc`,
    ),
  ])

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
    seoTitle: product.seo_title,
    seoDescription: product.seo_description,
    freeShipping: product.free_shipping,
    images: images.map((image) => ({
      id: image.id,
      variantId: image.variant_id,
      url: image.url,
      altText: image.alt_text,
      sortOrder: image.sort_order,
    })),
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

export async function getProductDetail(
  productId: string,
): Promise<ProductDetail> {
  const encodedProductId = encodeURIComponent(productId)

  const { data: products } = await fetchJson<ProductDetailRow[]>(
    `/products?select=id,name,slug,brand,description,seo_title,seo_description,free_shipping&id=eq.${encodedProductId}&limit=1`,
  )

  const product = products[0]

  if (!product) {
    throw new Error('El producto solicitado no está disponible.')
  }

  return buildProductDetail(product)
}

export async function getProductDetailBySlug(
  slug: string,
): Promise<ProductDetail> {
  const encodedSlug = encodeURIComponent(slug)

  const { data: products } = await fetchJson<ProductDetailRow[]>(
    `/products?select=id,name,slug,brand,description,seo_title,seo_description,free_shipping&slug=eq.${encodedSlug}&limit=1`,
  )

  const product = products[0]

  if (!product) {
    throw new Error('El producto solicitado no está disponible.')
  }

  return buildProductDetail(product)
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
