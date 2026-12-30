import type { CatalogPreview, CategoryPreview, ProductDetail, ProductPreview } from './ferremichacApi'

// Request limit, not a representation of available inventory.
export const QUOTE_LIMIT = 999
type Entry = Omit<ProductDetail, 'variants'> & {
  categoryIds: string[]
  variants: Array<Omit<ProductDetail['variants'][number], 'stock'>>
}
type Snapshot = { version: 1; exportedAt: string; categories: Omit<CategoryPreview, 'productCount'>[]; products: Entry[] }
let pending: Promise<Snapshot> | undefined
function snapshot() {
  if (!pending) {
    pending = fetch('/catalog/catalog.json').then(async response => {
      if (!response.ok) throw new Error('El catálogo aún no está publicado.')
      const result = await response.json() as Snapshot
      if (result.version !== 1 || !Array.isArray(result.products) || !Array.isArray(result.categories) || !result.products.length) {
        throw new Error('El catálogo aún no está publicado.')
      }
      return result
    }).catch(error => { pending = undefined; throw error })
  }
  return pending
}
const normalize = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es-MX')
function preview(p: Entry): ProductPreview {
  const prices = p.variants.map(v => v.promotionalPrice ?? v.price).filter((price): price is number => typeof price === 'number' && price > 0)
  return {
    id: p.id, name: p.name, slug: p.slug, brand: p.brand,
    imageUrl: p.images[0]?.url ?? null, imageAlt: p.images[0]?.altText ?? null,
    minPrice: prices.length ? Math.min(...prices) : null,
    maxPrice: prices.length ? Math.max(...prices) : null,
    totalStock: 0, variantCount: p.variants.length,
  }
}
export async function getCategories(): Promise<CategoryPreview[]> {
  const data = await snapshot()
  return data.categories.map(c => ({ ...c, productCount: data.products.filter(p => p.categoryIds.includes(c.id)).length }))
}
export async function getCatalogPreview(categoryId?: string, term?: string, offset = 0, limit = 12): Promise<CatalogPreview> {
  const data = await snapshot()
  const tokens = normalize(term?.trim() ?? '').split(/\s+/).filter(Boolean)
  const products = data.products.filter(p => {
    if (categoryId && !p.categoryIds.includes(categoryId)) return false
    const haystack = normalize([p.name, p.brand, p.description, ...p.variants.flatMap(v => [v.sku, v.barcode, ...Object.values(v.attributes)])].filter(Boolean).join(' '))
    return tokens.every(token => haystack.includes(token))
  })
  return { total: products.length, products: products.slice(offset, offset + limit).map(preview) }
}
export async function getProductDetailBySlug(slug: string): Promise<ProductDetail> {
  const p = (await snapshot()).products.find(entry => entry.slug === slug)
  if (!p) throw new Error('El producto solicitado no está publicado.')
  return { ...p, variants: p.variants.map(v => ({ ...v, stock: QUOTE_LIMIT })) }
}
