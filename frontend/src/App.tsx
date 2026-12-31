import { WHATSAPP } from './lib/quote'
import {
  useEffect,
  useState,
  type FormEvent,
  type MouseEvent,
} from 'react'
import StoreHeader from './components/StoreHeader'
import CatalogImage from './components/CatalogImage'
import CartDrawer from './components/CartDrawer'
import ProductDetailPanel from './components/ProductDetailPanel'
import {
  cartItemKey,
  loadCart,
  saveCart,
  type AddCartItem,
  type CartItem,
} from './lib/cart'
import {
  applyHomeSeo,
  applyProductSeo,
  applyUnavailableProductSeo,
} from './lib/seo'
import {
  type CatalogPreview,
  type CategoryPreview,
  type ProductDetail,
  type ProductPreview,
} from './lib/ferremichacApi'
import { getCatalogPreview, getCategories, getProductDetailBySlug } from './lib/staticCatalog'
import { banner } from './config/banner'

const currencyFormatter = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
})

function formatPrice(product: ProductPreview) {
  if (product.minPrice === null) {
    return 'Precio por confirmar'
  }

  if (
    product.maxPrice === null ||
    product.minPrice === product.maxPrice
  ) {
    return currencyFormatter.format(product.minPrice)
  }

  return `${currencyFormatter.format(product.minPrice)} – ${currencyFormatter.format(product.maxPrice)}`
}

function getProductSlugFromPath() {
  const match = window.location.pathname.match(/^\/producto\/([^/]+)\/?$/)

  if (!match) {
    return null
  }

  try {
    return decodeURIComponent(match[1])
  } catch {
    return match[1]
  }
}

const featuredSlugs = ['taladro-percutor-1-2-600w-stanley', 'flexometro-gripper-contra-impactos-3-m-1oalt', 'llave-ajustable-perico-pavonado-10-pretul']

function FeaturedTools() {
  const [items, setItems] = useState<ProductDetail[]>([])
  useEffect(() => {
    let active = true
    Promise.allSettled(featuredSlugs.map(getProductDetailBySlug)).then(results => {
      if (active) setItems(results.flatMap(result => result.status === 'fulfilled' && result.value.images.length ? [result.value] : []))
    })
    return () => { active = false }
  }, [])
  if (!items.length) return null
  return <aside className="rounded-xl border border-[var(--fm-line)] bg-white p-3 shadow-sm sm:p-4">
    <h2 className="mb-3 font-display text-lg font-bold">Herramientas para tu proyecto</h2>
    <div className="grid grid-cols-3 gap-2 sm:gap-3">
      {items.map(item => <a key={item.id} href={`/producto/${encodeURIComponent(item.slug)}`} className="group min-w-0 overflow-hidden rounded-lg border border-[var(--fm-line)] bg-white hover:border-[var(--fm-accent)]">
        <div className="aspect-square overflow-hidden bg-white"><CatalogImage src={item.images[0]?.url} alt={item.name} eager className="h-full w-full object-contain p-1 group-hover:scale-[1.03]" /></div>
        <p className="border-t border-[var(--fm-line)] p-2 text-xs font-semibold leading-4 text-[var(--fm-ink)] sm:text-sm">{item.name}</p>
      </a>)}
    </div>
  </aside>
}

function FloatingContact({ hidden }: { hidden: boolean }) {
  if (hidden) return null
  return <a href={WHATSAPP} target="_blank" rel="noreferrer" aria-label="Hablar con FerreMichac por WhatsApp" className="fixed bottom-4 right-4 z-35 rounded-full bg-[#137a53] px-5 py-3 text-sm font-bold text-white shadow-lg hover:bg-[#0e6040] focus-visible:outline-2 focus-visible:outline-offset-4 sm:bottom-6 sm:right-6">WhatsApp</a>
}

function Storefront() {
  const [catalog, setCatalog] = useState<CatalogPreview | null>(null)
  const [categories, setCategories] = useState<CategoryPreview[]>([])
  const [selectedCategory, setSelectedCategory] =
    useState<CategoryPreview | null>(null)
  const [selectedProduct, setSelectedProduct] =
    useState<ProductDetail | null>(null)
  const [productRouteSlug, setProductRouteSlug] = useState<string | null>(
    () => getProductSlugFromPath(),
  )
  const [cart, setCart] = useState<CartItem[]>(() => loadCart())
  const [cartOpen, setCartOpen] = useState(false)
  const [searchInput, setSearchInput] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [productError, setProductError] = useState<string | null>(null)
  const [catalogLoading, setCatalogLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [productLoading, setProductLoading] = useState(false)

  useEffect(() => {
    saveCart(cart)
  }, [cart])

  useEffect(() => {
    const handlePopState = () => {
      setProductRouteSlug(getProductSlugFromPath())
    }

    window.addEventListener('popstate', handlePopState)

    return () => {
      window.removeEventListener('popstate', handlePopState)
    }
  }, [])

  useEffect(() => {
    let active = true

    if (!productRouteSlug) {
      setSelectedProduct(null)
      setProductError(null)
      applyHomeSeo()
      return () => {
        active = false
      }
    }

    setProductLoading(true)
    setProductError(null)

    getProductDetailBySlug(productRouteSlug)
      .then((detail) => {
        if (!active) {
          return
        }

        setSelectedProduct(detail)
        applyProductSeo(detail)
        window.scrollTo({ top: 0, behavior: 'smooth' })
      })
      .catch((requestError: unknown) => {
        if (!active) {
          return
        }

        setSelectedProduct(null)
        applyUnavailableProductSeo()
        setProductError(
          requestError instanceof Error
            ? requestError.message
            : 'No se pudo cargar la ficha del producto.',
        )
      })
      .finally(() => {
        if (active) {
          setProductLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [productRouteSlug])

  useEffect(() => {
    let active = true

    Promise.all([
      getCategories(),
      getCatalogPreview(undefined, ''),
    ])
      .then(([categoryRows, catalogData]) => {
        if (active) {
          setCategories(categoryRows)
          setCatalog(catalogData)
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Ocurrió un error inesperado al consultar el catálogo.',
          )
        }
      })
      .finally(() => {
        if (active) {
          setCatalogLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [])

  async function selectCategory(category: CategoryPreview | null) {
    setSelectedCategory(category)
    setCatalogLoading(true)
    setError(null)
    setSelectedProduct(null)
    setProductError(null)

    try {
      const catalogData = await getCatalogPreview(
        category?.id,
        searchTerm,
      )
      setCatalog(catalogData)
      document
        .getElementById('catalogo')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Ocurrió un error inesperado al consultar la categoría.',
      )
    } finally {
      setCatalogLoading(false)
    }
  }

  async function searchCatalog(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()

    const nextSearch = searchInput.trim()

    setCatalogLoading(true)
    setError(null)
    setSelectedProduct(null)
    setProductError(null)

    try {
      const catalogData = await getCatalogPreview(
        selectedCategory?.id,
        nextSearch,
      )
      setSearchTerm(nextSearch)
      setCatalog(catalogData)
      document
        .getElementById('catalogo')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'No se pudo realizar la búsqueda.',
      )
    } finally {
      setCatalogLoading(false)
    }
  }

  async function clearSearch() {
    setSearchInput('')
    setSearchTerm('')
    setCatalogLoading(true)
    setError(null)
    setSelectedProduct(null)
    setProductError(null)

    try {
      setCatalog(
        await getCatalogPreview(selectedCategory?.id, ''),
      )
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'No se pudo limpiar la búsqueda.',
      )
    } finally {
      setCatalogLoading(false)
    }
  }

  async function loadMoreCatalog() {
    if (
      !catalog ||
      loadingMore ||
      catalog.products.length >= catalog.total
    ) {
      return
    }

    setLoadingMore(true)
    setError(null)

    try {
      const nextPage = await getCatalogPreview(
        selectedCategory?.id,
        searchTerm,
        catalog.products.length,
        12,
      )

      setCatalog((current) => {
        if (!current) {
          return nextPage
        }

        const productsById = new Map(
          current.products.map((product) => [product.id, product]),
        )

        for (const product of nextPage.products) {
          productsById.set(product.id, product)
        }

        return {
          total: nextPage.total,
          products: Array.from(productsById.values()),
        }
      })
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'No se pudieron cargar más productos.',
      )
    } finally {
      setLoadingMore(false)
    }
  }

  function navigateHome(anchor?: 'buscar' | 'categorias' | 'catalogo') {
    const target = anchor ? `/#${anchor}` : '/'

    window.history.pushState({}, '', target)
    setProductRouteSlug(null)

    window.setTimeout(() => {
      if (anchor) {
        document
          .getElementById(anchor)
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
    }, 0)
  }

  function closeProductPage() {
    if (window.history.state?.fromCatalog) {
      window.history.back()
      return
    }

    navigateHome('catalogo')
  }

  function openProduct(
    event: MouseEvent<HTMLAnchorElement>,
    product: ProductPreview,
  ) {
    if (
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return
    }

    event.preventDefault()

    window.history.pushState(
      { fromCatalog: true },
      '',
      `/producto/${encodeURIComponent(product.slug)}`,
    )
    setProductRouteSlug(product.slug)
  }

  function addToCart(item: AddCartItem) {
    const key = cartItemKey(item.productId, item.variantId)

    setCart((current) => {
      const existing = current.find((cartItem) => cartItem.key === key)

      if (!existing) {
        return [
          ...current,
          {
            ...item,
            key,
            quantity: Math.min(item.quantity, item.stock),
          },
        ]
      }

      return current.map((cartItem) =>
        cartItem.key === key
          ? {
              ...cartItem,
              ...item,
              key,
              quantity: Math.min(
                cartItem.quantity + item.quantity,
                item.stock,
              ),
            }
          : cartItem,
      )
    })

    setCartOpen(true)
  }

  function setCartQuantity(key: string, quantity: number) {
    setCart((current) =>
      current
        .map((item) =>
          item.key === key
            ? {
                ...item,
                quantity: Math.min(
                  item.stock,
                  Math.max(0, quantity),
                ),
              }
            : item,
        )
        .filter((item) => item.quantity > 0),
    )
  }

  function removeFromCart(key: string) {
    setCart((current) => current.filter((item) => item.key !== key))
  }

  const cartCount = cart.reduce(
    (total, item) => total + item.quantity,
    0,
  )

  const catalogTitle = searchTerm
    ? selectedCategory
      ? `${selectedCategory.name}: “${searchTerm}”`
      : `Resultados para “${searchTerm}”`
    : selectedCategory
      ? selectedCategory.name
      : 'Todos los productos'

  if (productRouteSlug) {
    return (
      <main data-theme="technical" className="brand-shell pb-20">
        <CartDrawer
          open={cartOpen}
          items={cart}
          onClose={() => setCartOpen(false)}
          onSetQuantity={setCartQuantity}
          onRemove={removeFromCart}
          onClear={() => setCart([])}
        />

        <StoreHeader count={cartCount} onHome={navigateHome} onQuote={() => setCartOpen(true)} />
        <FloatingContact hidden={cartOpen} />

        <section className="mx-auto max-w-7xl px-3 py-5 sm:px-6 sm:py-8">
          <nav className="flex flex-wrap items-center gap-2 text-sm text-[var(--fm-muted)]">
            <button
              type="button"
              onClick={() => navigateHome()}
              className="font-bold text-[var(--fm-text)] hover:text-[var(--fm-accent-deep)]"
            >
              Inicio
            </button>
            <span>/</span>
            <button
              type="button"
              onClick={() => navigateHome('catalogo')}
              className="font-bold text-[var(--fm-text)] hover:text-[var(--fm-accent-deep)]"
            >
              Productos
            </button>
            {selectedProduct && (
              <>
                <span>/</span>
                <span className="max-w-md truncate">
                  {selectedProduct.name}
                </span>
              </>
            )}
          </nav>

          {productLoading && (
            <div className="mt-8 rounded-xl border border-[var(--fm-line)] bg-white p-8 text-sm font-semibold text-[var(--fm-muted)]">
              Cargando producto...
            </div>
          )}

          {productError && (
            <div className="mt-8 rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
              <p className="font-bold">No se pudo abrir este producto.</p>
              <p className="mt-2">{productError}</p>
              <button
                type="button"
                onClick={() => navigateHome('catalogo')}
                className="mt-5 rounded-md bg-[var(--fm-ink)] px-5 py-3 font-bold text-white"
              >
                Volver al catálogo
              </button>
            </div>
          )}

          {selectedProduct && !productLoading && (
            <ProductDetailPanel
              product={selectedProduct}
              onClose={closeProductPage}
              onAddToCart={addToCart}
            />
          )}
        </section>
      </main>
    )
  }

  return (
    <main data-theme="technical" className="brand-shell pb-20">
      <CartDrawer
        open={cartOpen}
        items={cart}
        onClose={() => setCartOpen(false)}
        onSetQuantity={setCartQuantity}
        onRemove={removeFromCart}
        onClear={() => setCart([])}
      />

      <StoreHeader count={cartCount} onHome={navigateHome} onQuote={() => setCartOpen(true)} />
        <FloatingContact hidden={cartOpen} />

      {banner.enabled && (
        <section className="mx-auto max-w-7xl px-6 py-5">
          <a href={WHATSAPP} target="_blank" rel="noreferrer" className="flex flex-wrap items-center justify-between gap-4 rounded-lg bg-[var(--fm-accent)] p-6 text-[var(--fm-on-accent)]">
            <div><h2 className="font-display text-2xl font-bold">{banner.title}</h2><p>{banner.description}</p></div>
            {banner.image && <img src={banner.image} alt={banner.title} className="max-h-40 max-w-full object-contain" />}
          </a>
        </section>
      )}
      <section className="brand-grid border-b border-[var(--fm-line)]">
        <div className="mx-auto grid max-w-7xl gap-5 px-4 py-7 sm:px-6 sm:py-10 lg:grid-cols-[1fr_1fr] lg:items-center lg:gap-10">
          <div>
            <p className="mb-2 text-sm font-bold text-[var(--fm-accent-deep)]">Ferretería en Michac, Chignahuapan</p>
            <h1 className="font-display text-4xl font-bold leading-[1.06] tracking-tight text-[var(--fm-ink)] sm:text-5xl lg:text-6xl">Material correcto.<span className="block text-[var(--fm-accent-deep)]">Trabajo sin detenerse.</span></h1>
            <p className="mt-3 max-w-xl text-base leading-6 text-[var(--fm-text)] sm:text-lg">Herramientas, materiales, plomería, electricidad y pintura. Consulta precios y cotiza lo que necesitas.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <a href="#buscar" className="rounded-md bg-[var(--fm-ink)] px-5 py-3 text-sm font-bold text-white hover:bg-[var(--fm-text)]">Explorar catálogo</a>
              <a href={WHATSAPP} target="_blank" rel="noreferrer" className="rounded-md border border-[var(--fm-ink)] bg-white px-5 py-3 text-sm font-bold text-[var(--fm-ink)] hover:bg-[var(--fm-accent-soft)]">Solicitar cotización</a>
            </div>
          </div>
          <FeaturedTools />
        </div>
      </section>

      <section id="buscar" className="mx-auto max-w-7xl scroll-mt-32 px-3 py-6 sm:px-6 sm:py-8">
        <form
          onSubmit={searchCatalog}
          className="mb-6 rounded-xl border border-[var(--fm-line)] bg-white p-3 shadow-sm sm:p-4"
        >
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--fm-muted)]">
                ⌕
              </span>
              <input
                type="search"
                aria-label="Buscar por producto, marca o SKU"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Buscar producto, marca o SKU..."
                className="w-full rounded-md border border-[var(--fm-line)] bg-[var(--fm-surface)] py-3 pl-10 pr-4 text-[var(--fm-ink)] outline-none transition focus:border-[var(--fm-accent)]"
              />
            </div>

            <button
              type="submit"
              disabled={catalogLoading || loadingMore}
              className="rounded-md bg-[var(--fm-ink)] px-6 py-3 font-bold text-white transition hover:bg-[var(--fm-text)] disabled:opacity-50"
            >
              Buscar
            </button>

            {searchTerm && (
              <button
                type="button"
                onClick={() => void clearSearch()}
                className="rounded-md border border-[var(--fm-line)] bg-white px-5 py-3 font-bold text-[var(--fm-text)] hover:border-[var(--fm-accent)]"
              >
                Limpiar
              </button>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--fm-muted)]">
            <span>
              Precios orientativos en MXN. Confirma precio y existencia por WhatsApp.
            </span>
            {searchTerm && catalog && (
              <span className="font-bold text-[var(--fm-accent-deep)]">
                {new Intl.NumberFormat('es-MX').format(catalog.total)} resultados
              </span>
            )}
          </div>
        </form>

        {error && (
          <div className="mb-8 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <p className="font-semibold">
              No se pudo cargar el catálogo.
            </p>
            <p className="mt-1 break-words">{error}</p>
          </div>
        )}

        <section id="categorias" className="scroll-mt-32">
          <div className="mt-2">
            <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--fm-ink)] sm:text-3xl">
              Categorías
            </h2>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => selectCategory(null)}
              aria-pressed={selectedCategory === null}
              disabled={catalogLoading || loadingMore}
              className={
                selectedCategory === null
                  ? 'rounded-md border-2 border-[var(--fm-ink)] bg-[var(--fm-ink)] px-3 py-2 text-sm font-bold text-white'
                  : 'rounded-md border-2 border-[var(--fm-line)] bg-[var(--fm-surface)] px-3 py-2 text-sm font-bold text-[var(--fm-text)] transition hover:border-[var(--fm-accent)] hover:bg-[var(--fm-accent-soft)]'
              }
            >
              Todos
            </button>

            {categories.map((category) => (
              <button
                key={category.id}
                type="button"
                onClick={() => selectCategory(category)}
                aria-pressed={selectedCategory?.id === category.id}
                disabled={catalogLoading || loadingMore}
                className={
                  selectedCategory?.id === category.id
                    ? 'rounded-md border-2 border-[var(--fm-accent-deep)] bg-[var(--fm-accent)] px-3 py-2 text-sm font-bold text-[var(--fm-on-accent)]'
                    : 'rounded-md border-2 border-[var(--fm-line)] bg-[var(--fm-surface)] px-3 py-2 text-sm font-bold text-[var(--fm-text)] transition hover:border-[var(--fm-accent)] hover:bg-[var(--fm-accent-soft)]'
                }
              >
                {category.name}
                <span className="ml-2 text-xs opacity-60">
                  {category.productCount}
                </span>
              </button>
            ))}
          </div>
        </section>

        <section id="catalogo" className="mt-7 scroll-mt-32">
          <div className="flex flex-wrap items-end justify-between gap-6 border-b-2 border-[var(--fm-ink)] pb-4">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--fm-ink)] sm:text-3xl">
                {catalogTitle}
              </h2>
              <p className="mt-2 text-sm text-[var(--fm-muted)]">
                {catalog
                  ? `Mostrando ${catalog.products.length} de ${new Intl.NumberFormat('es-MX').format(catalog.total)} productos.`
                  : 'Cargando productos...'}
              </p>
            </div>

            {catalogLoading && (
              <span className="rounded-full bg-[var(--fm-accent-soft)] px-3 py-1.5 text-sm font-semibold text-[var(--fm-accent-deep)]">
                Cargando catálogo...
              </span>
            )}
          </div>

          {!catalogLoading && catalog?.products.length === 0 && !error && (
            <div className="mt-6 rounded-lg border border-[var(--fm-line)] bg-[var(--fm-surface)] p-6 text-[var(--fm-text)]">
              No hay productos publicados en esta categoría.
            </div>
          )}

          <div className="mt-4 grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
            {catalog?.products.map(product => <a key={product.id} href={`/producto/${encodeURIComponent(product.slug)}`} onClick={event => openProduct(event,product)} className="group flex min-w-0 flex-col overflow-hidden rounded-lg border border-[var(--fm-line)] bg-white transition hover:border-[var(--fm-accent)] hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fm-accent-deep)]">
              <div className="aspect-[5/4] overflow-hidden border-b border-[var(--fm-line)] bg-white sm:aspect-[4/3]">
                <CatalogImage src={product.imageUrl} alt={product.imageAlt ?? product.name} className="h-full w-full object-contain p-2 transition duration-300 group-hover:scale-[1.03]" />
              </div>
              <div className="flex flex-1 flex-col p-3 sm:p-4">
                {product.brand && <p className="mb-1 text-xs font-semibold text-[var(--fm-muted)]">{product.brand}</p>}
                <h3 className="flex-1 text-sm font-bold leading-5 text-[var(--fm-ink)] sm:text-base">{product.name}</h3>
                <p className="mt-2 font-display text-lg font-bold leading-tight text-[var(--fm-ink)] sm:text-xl">{formatPrice(product)}</p>
                <p className="mt-1 text-xs text-[var(--fm-muted)]">Existencia por confirmar</p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-1 border-t border-[var(--fm-line)] pt-2 text-xs">
                  <span className="text-[var(--fm-muted)]">{product.variantCount} {product.variantCount === 1 ? 'variante' : 'variantes'}</span>
                  <span className="font-bold text-[var(--fm-text)] group-hover:text-[var(--fm-accent-deep)]">Ver producto →</span>
                </div>
              </div>
            </a>)}
          </div>

          {catalog &&
            catalog.products.length < catalog.total &&
            !catalogLoading && (
              <div className="mt-9 flex flex-col items-center gap-3">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => void loadMoreCatalog()}
                  className="rounded-md bg-[var(--fm-ink)] px-7 py-3.5 font-bold text-white transition hover:bg-[var(--fm-text)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loadingMore ? 'Cargando más...' : 'Mostrar más productos'}
                </button>
                <p className="text-xs text-[var(--fm-muted)]">
                  {new Intl.NumberFormat('es-MX').format(
                    catalog.total - catalog.products.length,
                  )}{' '}
                  productos restantes
                </p>
              </div>
            )}
        </section>

        <footer className="mt-8 rounded-xl bg-[var(--fm-ink)] p-5 text-white sm:p-7">
          <div className="grid gap-5 sm:grid-cols-[1fr_1fr_auto] sm:items-center">
            <div><h2 className="font-display text-xl font-bold">FerreMichac</h2><p className="mt-1 text-sm text-white/80">Michac, Chignahuapan, Puebla</p><p className="mt-2 text-sm text-white/80">Recolección y entregas locales previa confirmación.</p></div>
            <div><h3 className="font-semibold">Formas de pago</h3><p className="mt-1 text-sm text-white/80">Efectivo, tarjeta, transferencia o CoDi. Confirma tu pedido por WhatsApp.</p></div>
            <a href={WHATSAPP} target="_blank" rel="noreferrer" className="inline-flex justify-center rounded-md bg-[var(--fm-accent)] px-4 py-3 text-sm font-bold text-[var(--fm-ink)] hover:bg-white">Contactar a FerreMichac</a>
          </div>
        </footer>
      </section>
    </main>
  )
}

export default Storefront
