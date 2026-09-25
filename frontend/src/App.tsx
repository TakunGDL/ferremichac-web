import {
  useEffect,
  useState,
  type FormEvent,
  type MouseEvent,
} from 'react'
import AdminOrdersPage from './components/AdminOrdersPage'
import BrandLogo from './components/BrandLogo'
import CartDrawer from './components/CartDrawer'
import CheckoutPanel from './components/CheckoutPanel'
import ProductDetailPanel from './components/ProductDetailPanel'
import {
  cartItemKey,
  loadCart,
  saveCart,
  type AddCartItem,
  type CartItem,
} from './lib/cart'
import {
  applyAdminSeo,
  applyHomeSeo,
  applyProductSeo,
  applyUnavailableProductSeo,
} from './lib/seo'
import {
  getCatalogPreview,
  getCategories,
  getProductDetailBySlug,
  type CatalogPreview,
  type CategoryPreview,
  type OrderReceipt,
  type ProductDetail,
  type ProductPreview,
} from './lib/ferremichacApi'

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

const trustItems = [
  {
    title: 'Atención cercana',
    text: 'Te ayudamos a encontrar el material correcto para tu proyecto.',
    icon: '🤝',
  },
  {
    title: 'Entregas locales',
    text: 'Servicio para Michac, Chignahuapan y zonas cercanas.',
    icon: '🚚',
  },
  {
    title: 'Compra práctica',
    text: 'Consulta existencia, precio y opciones de compra sin complicarte.',
    icon: '🧰',
  },
]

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
  const [checkoutOpen, setCheckoutOpen] = useState(false)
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

  function navigateHome(anchor?: 'categorias' | 'catalogo') {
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

  const formattedTotal = catalog
    ? new Intl.NumberFormat('es-MX').format(catalog.total)
    : '...'

  const catalogTitle = searchTerm
    ? selectedCategory
      ? `${selectedCategory.name}: “${searchTerm}”`
      : `Resultados para “${searchTerm}”`
    : selectedCategory
      ? selectedCategory.name
      : 'Todos los productos'

  if (productRouteSlug) {
    return (
      <main data-theme="technical" className="brand-shell">
        <CartDrawer
          open={cartOpen}
          items={cart}
          onClose={() => setCartOpen(false)}
          onSetQuantity={setCartQuantity}
          onRemove={removeFromCart}
          onClear={() => setCart([])}
          onCheckout={() => {
            setCartOpen(false)
            setCheckoutOpen(true)
          }}
        />

        <CheckoutPanel
          open={checkoutOpen}
          items={cart}
          onClose={() => setCheckoutOpen(false)}
          onOrderCreated={(_receipt: OrderReceipt) => {
            setCart([])
          }}
        />

        <div className="bg-[var(--fm-ink)] px-6 py-2.5 text-center text-xs font-semibold tracking-wide text-white sm:text-sm">
          Atención por WhatsApp · Entregas locales · Compra fácil y segura
        </div>

        <header className="sticky top-0 z-30 border-b border-[var(--fm-line)] bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-5 px-6 py-4">
            <button
              type="button"
              onClick={() => navigateHome()}
              aria-label="FerreMichac inicio"
            >
              <BrandLogo />
            </button>

            <div className="flex items-center gap-3">
              <nav className="hidden items-center gap-6 text-sm font-semibold text-[var(--fm-text)] lg:flex">
                <button
                  type="button"
                  onClick={() => navigateHome('categorias')}
                  className="hover:text-[var(--fm-accent-deep)]"
                >
                  Categorías
                </button>
                <button
                  type="button"
                  onClick={() => navigateHome('catalogo')}
                  className="hover:text-[var(--fm-accent-deep)]"
                >
                  Productos
                </button>
                <a
                  className="rounded-md bg-[var(--fm-accent)] px-4 py-2.5 text-[var(--fm-on-accent)] transition hover:bg-[var(--fm-accent-deep)] hover:text-white"
                  href="https://wa.me/523348860410"
                  target="_blank"
                  rel="noreferrer"
                >
                  Cotizar por WhatsApp
                </a>
              </nav>

              <button
                type="button"
                onClick={() => setCartOpen(true)}
                className="relative rounded-md border-2 border-[var(--fm-ink)] bg-white px-4 py-2.5 text-sm font-bold text-[var(--fm-ink)] hover:bg-[var(--fm-panel)]"
              >
                🛒 Carrito
                {cartCount > 0 && (
                  <span className="absolute -right-2 -top-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-[var(--fm-accent)] px-1.5 text-xs font-extrabold text-[var(--fm-on-accent)]">
                    {cartCount}
                  </span>
                )}
              </button>
            </div>
          </div>
        </header>

        <section className="mx-auto max-w-7xl px-6 py-8 sm:py-10">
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
    <main data-theme="technical" className="brand-shell">
      <CartDrawer
        open={cartOpen}
        items={cart}
        onClose={() => setCartOpen(false)}
        onSetQuantity={setCartQuantity}
        onRemove={removeFromCart}
        onClear={() => setCart([])}
        onCheckout={() => {
          setCartOpen(false)
          setCheckoutOpen(true)
        }}
      />

      <CheckoutPanel
        open={checkoutOpen}
        items={cart}
        onClose={() => setCheckoutOpen(false)}
        onOrderCreated={(_receipt: OrderReceipt) => {
          setCart([])
        }}
      />

      <div className="bg-[var(--fm-ink)] px-6 py-2.5 text-center text-xs font-semibold tracking-wide text-white sm:text-sm">
        Atención por WhatsApp · Entregas locales · Compra fácil y segura
      </div>

      <header className="sticky top-0 z-30 border-b border-[var(--fm-line)] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-5 px-6 py-4">
          <button
            type="button"
            onClick={() => navigateHome()}
            aria-label="FerreMichac inicio"
          >
            <BrandLogo />
          </button>

          <div className="flex items-center gap-3">
            <nav className="hidden items-center gap-6 text-sm font-semibold text-[var(--fm-text)] lg:flex">
              <a className="hover:text-[var(--fm-accent-deep)]" href="#categorias">
                Categorías
              </a>
              <a className="hover:text-[var(--fm-accent-deep)]" href="#catalogo">
                Productos
              </a>
              <a
                className="rounded-md bg-[var(--fm-accent)] px-4 py-2.5 text-[var(--fm-on-accent)] transition hover:bg-[var(--fm-accent-deep)] hover:text-white"
                href="https://wa.me/523348860410"
                target="_blank"
                rel="noreferrer"
              >
                Cotizar por WhatsApp
              </a>
            </nav>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="relative rounded-md border-2 border-[var(--fm-ink)] bg-white px-4 py-2.5 text-sm font-bold text-[var(--fm-ink)] hover:bg-[var(--fm-panel)]"
            >
              🛒 Carrito
              {cartCount > 0 && (
                <span className="absolute -right-2 -top-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-[var(--fm-accent)] px-1.5 text-xs font-extrabold text-[var(--fm-on-accent)]">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      <section className="brand-grid border-b border-[var(--fm-line)]">
        <div className="mx-auto grid max-w-7xl gap-10 px-6 py-14 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:py-20">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--fm-accent)] bg-[var(--fm-accent-soft)] px-3 py-1.5 text-sm font-bold text-[var(--fm-accent-deep)]">
              <span className="h-2 w-2 rounded-full bg-[var(--fm-accent)]" />
              Ferretería cercana, ahora también en línea
            </div>

            <h1 className="mt-6 max-w-4xl font-display text-5xl font-bold leading-[0.96] tracking-tight text-[var(--fm-ink)] sm:text-6xl lg:text-7xl">
              Material correcto.
              <span className="block text-[var(--fm-accent-deep)]">
                Trabajo sin detenerse.
              </span>
            </h1>

            <p className="mt-6 max-w-2xl text-lg leading-8 text-[var(--fm-text)]">
              Herramientas, materiales, plomería, electricidad y pintura con
              atención cercana y soluciones prácticas para cada proyecto.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <a
                href="#catalogo"
                className="rounded-md bg-[var(--fm-ink)] px-6 py-3.5 font-bold text-white shadow-[4px_4px_0_var(--fm-accent)] transition hover:-translate-y-0.5"
              >
                Ver catálogo
              </a>

              <a
                href="https://wa.me/523348860410"
                target="_blank"
                rel="noreferrer"
                className="rounded-md border-2 border-[var(--fm-ink)] bg-[var(--fm-surface)] px-6 py-3 font-bold text-[var(--fm-ink)] transition hover:bg-[var(--fm-accent-soft)]"
              >
                Cotizar por WhatsApp
              </a>
            </div>
          </div>

          <aside className="relative overflow-hidden rounded-xl border-2 border-[var(--fm-ink)] bg-[var(--fm-accent)] p-7 shadow-[8px_8px_0_var(--fm-ink)]">
            <p className="font-display text-lg font-semibold uppercase tracking-wide text-[var(--fm-on-accent)]/70">
              Catálogo en línea
            </p>
            <p className="mt-2 font-display text-7xl font-bold leading-none text-[var(--fm-on-accent)]">
              {formattedTotal}
            </p>
            <p className="mt-2 max-w-xs font-semibold text-[var(--fm-on-accent)]/75">
              {selectedCategory
                ? `productos publicados en ${selectedCategory.name}`
                : 'productos publicados disponibles para consultar.'}
            </p>

            <div className="mt-8 border-t-2 border-[var(--fm-on-accent)]/20 pt-5">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--fm-on-accent)]/60">
                Identidad FerreMichac
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-[var(--fm-on-accent)]">
                Taller técnico
              </p>
            </div>
          </aside>
        </div>
      </section>

      <section className="border-b border-[var(--fm-line)] bg-[var(--fm-surface)]">
        <div className="mx-auto grid max-w-7xl gap-px bg-[var(--fm-line)] sm:grid-cols-3">
          {trustItems.map((item) => (
            <article key={item.title} className="bg-[var(--fm-surface)] px-6 py-7">
              <div className="text-2xl">{item.icon}</div>
              <h2 className="mt-3 font-display text-xl font-bold text-[var(--fm-ink)]">
                {item.title}
              </h2>
              <p className="mt-2 text-sm leading-6 text-[var(--fm-muted)]">
                {item.text}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 py-14">
        <form
          onSubmit={searchCatalog}
          className="mb-10 rounded-xl border border-[var(--fm-line)] bg-white p-4 shadow-sm sm:p-5"
        >
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--fm-muted)]">
                ⌕
              </span>
              <input
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Buscar producto, marca o SKU..."
                className="w-full rounded-md border border-[var(--fm-line)] bg-[var(--fm-surface)] py-3 pl-10 pr-4 text-[var(--fm-ink)] outline-none transition focus:border-[var(--fm-accent)]"
              />
            </div>

            <button
              type="submit"
              disabled={catalogLoading}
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
              Busca por nombre, marca o SKU en todo el catálogo publicado.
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
              No se pudo conectar con el catálogo.
            </p>
            <p className="mt-1 break-words">{error}</p>
          </div>
        )}

        <section id="categorias" className="scroll-mt-28">
          <p className="text-sm font-extrabold uppercase tracking-[0.18em] text-[var(--fm-accent-deep)]">
            Encuentra lo que necesitas
          </p>
          <div className="mt-2">
            <h2 className="font-display text-4xl font-bold tracking-tight text-[var(--fm-ink)]">
              Categorías
            </h2>
            <p className="mt-2 text-sm text-[var(--fm-muted)]">
              Filtra el catálogo por tipo de material o herramienta.
            </p>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => selectCategory(null)}
              className={
                selectedCategory === null
                  ? 'rounded-md border-2 border-[var(--fm-ink)] bg-[var(--fm-ink)] px-4 py-2.5 text-sm font-bold text-white'
                  : 'rounded-md border-2 border-[var(--fm-line)] bg-[var(--fm-surface)] px-4 py-2.5 text-sm font-bold text-[var(--fm-text)] transition hover:border-[var(--fm-accent)] hover:bg-[var(--fm-accent-soft)]'
              }
            >
              Todos
            </button>

            {categories.map((category) => (
              <button
                key={category.id}
                type="button"
                onClick={() => selectCategory(category)}
                className={
                  selectedCategory?.id === category.id
                    ? 'rounded-md border-2 border-[var(--fm-accent-deep)] bg-[var(--fm-accent)] px-4 py-2.5 text-sm font-bold text-[var(--fm-on-accent)]'
                    : 'rounded-md border-2 border-[var(--fm-line)] bg-[var(--fm-surface)] px-4 py-2.5 text-sm font-bold text-[var(--fm-text)] transition hover:border-[var(--fm-accent)] hover:bg-[var(--fm-accent-soft)]'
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

        <section id="catalogo" className="mt-16 scroll-mt-28">
          <div className="flex flex-wrap items-end justify-between gap-6 border-b-2 border-[var(--fm-ink)] pb-4">
            <div>
              <p className="text-sm font-extrabold uppercase tracking-[0.18em] text-[var(--fm-accent-deep)]">
                Catálogo real
              </p>
              <h2 className="mt-1 font-display text-4xl font-bold tracking-tight text-[var(--fm-ink)]">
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

          <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {catalog?.products.map((product) => {
              const inStock = product.totalStock > 0

              return (
                <article
                  key={product.id}
                  className="group flex min-h-72 flex-col overflow-hidden rounded-lg border border-[var(--fm-line)] bg-[var(--fm-surface)] transition duration-200 hover:-translate-y-1 hover:border-[var(--fm-accent)] hover:shadow-[6px_6px_0_var(--fm-accent-soft)]"
                >
                  <div className="relative flex h-48 items-center justify-center overflow-hidden border-b border-[var(--fm-line)] bg-[var(--fm-panel)]">
                    {product.imageUrl ? (
                      <img
                        src={product.imageUrl}
                        alt={product.imageAlt ?? product.name}
                        loading="lazy"
                        className="h-full w-full object-contain p-4 transition duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex h-20 w-20 items-center justify-center rounded-xl border-2 border-dashed border-[var(--fm-line)] bg-white text-4xl">
                        🔧
                      </div>
                    )}

                    <span
                      className={
                        inStock
                          ? 'absolute right-3 top-3 rounded-full bg-green-50/95 px-3 py-1 text-xs font-bold text-[var(--fm-success)] shadow-sm'
                          : 'absolute right-3 top-3 rounded-full bg-gray-100/95 px-3 py-1 text-xs font-bold text-[var(--fm-muted)] shadow-sm'
                      }
                    >
                      {inStock ? 'Disponible' : 'Sin existencia'}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex-1">
                      {product.brand && (
                        <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--fm-accent-deep)]">
                          {product.brand}
                        </p>
                      )}

                      <h3 className="mt-2 text-lg font-bold leading-6 text-[var(--fm-ink)]">
                        {product.name}
                      </h3>

                      <p className="mt-5 font-display text-2xl font-bold text-[var(--fm-ink)]">
                        {formatPrice(product)}
                      </p>
                    </div>

                    <div className="mt-5 flex items-center justify-between border-t border-[var(--fm-line)] pt-4 text-sm">
                      <span className="font-medium text-[var(--fm-muted)]">
                        {product.variantCount}{' '}
                        {product.variantCount === 1 ? 'variante' : 'variantes'}
                      </span>

                      <a
                        href={`/producto/${encodeURIComponent(product.slug)}`}
                        onClick={(event) => openProduct(event, product)}
                        className="font-bold text-[var(--fm-text)] transition group-hover:text-[var(--fm-accent-deep)]"
                      >
                        Ver producto →
                      </a>
                    </div>
                  </div>
                </article>
              )
            })}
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

        <section className="mt-16 rounded-xl bg-[var(--fm-ink)] px-7 py-8 text-white sm:px-9">
          <div className="grid gap-6 md:grid-cols-[1fr_auto] md:items-center">
            <div>
              <p className="text-sm font-bold uppercase tracking-[0.18em] text-[var(--fm-accent)]">
                ¿No sabes exactamente qué necesitas?
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold">
                Te ayudamos a encontrar el material correcto.
              </h2>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-white/70">
                Atención cercana, recomendaciones claras y soluciones prácticas
                para que puedas seguir con tu proyecto.
              </p>
            </div>

            <a
              href="https://wa.me/523348860410"
              target="_blank"
              rel="noreferrer"
              className="inline-flex justify-center rounded-md bg-[var(--fm-accent)] px-5 py-3 font-bold text-[var(--fm-on-accent)] transition hover:bg-white"
            >
              Hablar por WhatsApp
            </a>
          </div>
        </section>
      </section>
    </main>
  )
}

function App() {
  const [adminMode, setAdminMode] = useState(
    () => window.location.hash === '#admin',
  )

  useEffect(() => {
    const handleHashChange = () => {
      setAdminMode(window.location.hash === '#admin')
    }

    window.addEventListener('hashchange', handleHashChange)

    return () => {
      window.removeEventListener('hashchange', handleHashChange)
    }
  }, [])

  useEffect(() => {
    if (adminMode) {
      applyAdminSeo()
    }
  }, [adminMode])

  return adminMode ? <AdminOrdersPage /> : <Storefront />
}

export default App
