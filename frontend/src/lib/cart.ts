export type CartItem = {
  key: string
  productId: string
  productName: string
  productSlug: string
  brand: string | null
  variantId: string
  sku: string | null
  attributes: Record<string, string>
  unitPrice: number
  quantity: number
  stock: number
}

export type AddCartItem = Omit<CartItem, 'key' | 'quantity'> & {
  quantity: number
}

const STORAGE_KEY = 'ferremichac.quote.v1'

export function cartItemKey(productId: string, variantId: string) {
  return `${productId}:${variantId}`
}

export function loadCart(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)

    if (!raw) {
      return []
    }

    const parsed = JSON.parse(raw)

    if (!Array.isArray(parsed)) {
      return []
    }

    return parsed.filter(
      (item): item is CartItem =>
        item &&
        typeof item.key === 'string' &&
        typeof item.productId === 'string' &&
        typeof item.productName === 'string' &&
        typeof item.variantId === 'string' &&
        typeof item.unitPrice === 'number' &&
        Number.isFinite(item.unitPrice) &&
        typeof item.quantity === 'number' &&
        item.quantity > 0 &&
        typeof item.stock === 'number' &&
        item.stock >= 0,
    )
  } catch {
    return []
  }
}

export function saveCart(items: CartItem[]) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
}
