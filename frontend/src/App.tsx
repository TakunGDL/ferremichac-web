import { useEffect, useState } from 'react'
import {
  getCatalogPreview,
  getCategories,
  type CatalogPreview,
  type CategoryPreview,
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

function App() {
  const [catalog, setCatalog] = useState<CatalogPreview | null>(null)
  const [categories, setCategories] = useState<CategoryPreview[]>([])
  const [selectedCategory, setSelectedCategory] =
    useState<CategoryPreview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [catalogLoading, setCatalogLoading] = useState(true)

  useEffect(() => {
    let active = true

    Promise.all([
      getCategories(),
      getCatalogPreview(),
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

    try {
      const catalogData = await getCatalogPreview(category?.id)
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

  const formattedTotal = catalog
    ? new Intl.NumberFormat('es-MX').format(catalog.total)
    : '...'

  const catalogTitle = selectedCategory
    ? selectedCategory.name
    : 'Todos los productos'

  return (
    <main className="min-h-screen bg-[var(--fm-sand)] text-[var(--fm-charcoal)]">
      <div className="bg-[var(--fm-charcoal)] px-6 py-2.5 text-center text-xs font-semibold tracking-wide text-white sm:text-sm">
        Atención por WhatsApp · Entregas locales · Compra fácil y segura
      </div>

      <header className="sticky top-0 z-30 border-b border-black/10 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-6 py-4">
          <a href="#" className="flex items-center gap-3" aria-label="FerreMichac inicio">
            <div className="flex h-12 w-12 items-center justify-center rounded-md bg-[var(--fm-orange)] font-display text-2xl font-extrabold text-black shadow-[3px_3px_0_#151515]">
              FM
            </div>
            <div className="leading-none">
              <p className="font-display text-2xl font-extrabold uppercase tracking-tight text-black">
                FerreMichac
              </p>
              <p className="mt-1 text-xs font-semibold uppercase tracking-[0.18em] text-[var(--fm-steel)]">
                Ferretería y materiales
              </p>
            </div>
          </a>

          <nav className="hidden items-center gap-6 text-sm font-semibold text-[var(--fm-graphite)] md:flex">
            <a className="hover:text-[var(--fm-orange-deep)]" href="#categorias">
              Categorías
            </a>
            <a className="hover:text-[var(--fm-orange-deep)]" href="#catalogo">
              Productos
            </a>
            <a
              className="rounded-md bg-[var(--fm-orange)] px-4 py-2.5 text-black transition hover:bg-[var(--fm-orange-deep)] hover:text-white"
              href="https://wa.me/523348860410"
              target="_blank"
              rel="noreferrer"
            >
              Cotizar por WhatsApp
            </a>
          </nav>

          <a
            className="rounded-md bg-[var(--fm-orange)] px-3 py-2 text-sm font-bold text-black md:hidden"
            href="#catalogo"
          >
            Catálogo
          </a>
        </div>
      </header>

      <section className="brand-grid border-b border-black/10">
        <div className="mx-auto grid max-w-7xl gap-10 px-6 py-14 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:py-20">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--fm-orange)] bg-[var(--fm-orange-soft)] px-3 py-1.5 text-sm font-bold text-[#8a4a00]">
              <span className="h-2 w-2 rounded-full bg-[var(--fm-orange)]" />
              Ferretería cercana, ahora también en línea
            </div>

            <h1 className="mt-6 max-w-4xl font-display text-5xl font-extrabold uppercase leading-[0.92] tracking-tight text-black sm:text-6xl lg:text-7xl">
              Material correcto.
              <span className="block text-[var(--fm-orange-deep)]">
                Trabajo sin detenerse.
              </span>
            </h1>

            <p className="mt-6 max-w-2xl text-lg leading-8 text-[var(--fm-graphite)]">
              Herramientas, materiales, plomería, electricidad y pintura con
              atención cercana y soluciones prácticas para cada proyecto.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <a
                href="#catalogo"
                className="rounded-md bg-[var(--fm-charcoal)] px-6 py-3.5 font-bold text-white shadow-[4px_4px_0_var(--fm-orange)] transition hover:-translate-y-0.5"
              >
                Ver catálogo
              </a>

              <a
                href="https://wa.me/523348860410"
                target="_blank"
                rel="noreferrer"
                className="rounded-md border-2 border-[var(--fm-charcoal)] bg-white px-6 py-3 font-bold text-[var(--fm-charcoal)] transition hover:bg-[var(--fm-orange-soft)]"
              >
                Cotizar por WhatsApp
              </a>
            </div>
          </div>

          <aside className="relative overflow-hidden rounded-xl border-2 border-[var(--fm-charcoal)] bg-[var(--fm-orange)] p-7 shadow-[8px_8px_0_var(--fm-charcoal)]">
            <p className="font-display text-xl font-bold uppercase tracking-wide text-black/70">
              Catálogo en línea
            </p>
            <p className="mt-2 font-display text-7xl font-extrabold leading-none text-black">
              {formattedTotal}
            </p>
            <p className="mt-2 max-w-xs font-semibold text-black/75">
              {selectedCategory
                ? `productos publicados en ${selectedCategory.name}`
                : 'productos publicados disponibles para consultar.'}
            </p>

            <div className="mt-8 border-t-2 border-black/20 pt-5">
              <p className="text-sm font-bold uppercase tracking-wider text-black/60">
                Propuesta visual 01
              </p>
              <p className="mt-1 font-display text-2xl font-bold uppercase text-black">
                Obra cálida
              </p>
            </div>
          </aside>
        </div>
      </section>

      <section className="border-b border-black/10 bg-white">
        <div className="mx-auto grid max-w-7xl gap-px bg-[var(--fm-concrete)] sm:grid-cols-3">
          {trustItems.map((item) => (
            <article key={item.title} className="bg-white px-6 py-7">
              <div className="text-2xl">{item.icon}</div>
              <h2 className="mt-3 font-display text-xl font-bold uppercase tracking-wide text-black">
                {item.title}
              </h2>
              <p className="mt-2 text-sm leading-6 text-[var(--fm-steel)]">
                {item.text}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 py-14">
        {error && (
          <div className="mb-8 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <p className="font-semibold">
              No se pudo conectar con el catálogo.
            </p>
            <p className="mt-1 break-words">{error}</p>
          </div>
        )}

        <section id="categorias" className="scroll-mt-28">
          <p className="text-sm font-extrabold uppercase tracking-[0.18em] text-[var(--fm-orange-deep)]">
            Encuentra lo que necesitas
          </p>
          <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-4xl font-extrabold uppercase tracking-tight text-black">
                Categorías
              </h2>
              <p className="mt-2 text-sm text-[var(--fm-steel)]">
                Filtra el catálogo por tipo de material o herramienta.
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => selectCategory(null)}
              className={
                selectedCategory === null
                  ? 'rounded-md border-2 border-black bg-black px-4 py-2.5 text-sm font-bold text-white'
                  : 'rounded-md border-2 border-black/15 bg-white px-4 py-2.5 text-sm font-bold text-[var(--fm-graphite)] transition hover:border-[var(--fm-orange)] hover:bg-[var(--fm-orange-soft)]'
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
                    ? 'rounded-md border-2 border-[var(--fm-orange-deep)] bg-[var(--fm-orange)] px-4 py-2.5 text-sm font-bold text-black'
                    : 'rounded-md border-2 border-black/15 bg-white px-4 py-2.5 text-sm font-bold text-[var(--fm-graphite)] transition hover:border-[var(--fm-orange)] hover:bg-[var(--fm-orange-soft)]'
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
          <div className="flex flex-wrap items-end justify-between gap-6 border-b-2 border-black pb-4">
            <div>
              <p className="text-sm font-extrabold uppercase tracking-[0.18em] text-[var(--fm-orange-deep)]">
                Catálogo real
              </p>
              <h2 className="mt-1 font-display text-4xl font-extrabold uppercase tracking-tight text-black">
                {catalogTitle}
              </h2>
              <p className="mt-2 text-sm text-[var(--fm-steel)]">
                Mostrando hasta 12 productos publicados.
              </p>
            </div>

            {catalogLoading && (
              <span className="rounded-full bg-[var(--fm-orange-soft)] px-3 py-1.5 text-sm font-semibold text-[#8a4a00]">
                Cargando catálogo...
              </span>
            )}
          </div>

          {!catalogLoading && catalog?.products.length === 0 && !error && (
            <div className="mt-6 rounded-lg border border-[var(--fm-concrete)] bg-white p-6 text-[var(--fm-graphite)]">
              No hay productos publicados en esta categoría.
            </div>
          )}

          <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {catalog?.products.map((product) => {
              const inStock = product.totalStock > 0

              return (
                <article
                  key={product.id}
                  className="group flex min-h-72 flex-col overflow-hidden rounded-lg border border-black/10 bg-white transition duration-200 hover:-translate-y-1 hover:border-[var(--fm-orange)] hover:shadow-[6px_6px_0_var(--fm-orange-soft)]"
                >
                  <div className="flex items-center justify-between border-b border-black/10 bg-[#f8f5ef] px-5 py-4">
                    <div className="flex h-11 w-11 items-center justify-center rounded-md bg-[var(--fm-orange)] text-xl">
                      🔧
                    </div>

                    <span
                      className={
                        inStock
                          ? 'rounded-full bg-green-50 px-3 py-1 text-xs font-bold text-[var(--fm-success)]'
                          : 'rounded-full bg-gray-100 px-3 py-1 text-xs font-bold text-[var(--fm-steel)]'
                      }
                    >
                      {inStock ? 'Disponible' : 'Sin existencia'}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex-1">
                      {product.brand && (
                        <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--fm-orange-deep)]">
                          {product.brand}
                        </p>
                      )}

                      <h3 className="mt-2 text-lg font-bold leading-6 text-[var(--fm-charcoal)]">
                        {product.name}
                      </h3>

                      <p className="mt-5 font-display text-2xl font-extrabold text-black">
                        {formatPrice(product)}
                      </p>
                    </div>

                    <div className="mt-5 flex items-center justify-between border-t border-black/10 pt-4 text-sm">
                      <span className="font-medium text-[var(--fm-steel)]">
                        {product.variantCount}{' '}
                        {product.variantCount === 1 ? 'variante' : 'variantes'}
                      </span>

                      <span className="font-bold text-[var(--fm-charcoal)] transition group-hover:text-[var(--fm-orange-deep)]">
                        Ver producto →
                      </span>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        </section>

        <section className="mt-16 rounded-xl bg-[var(--fm-charcoal)] px-7 py-8 text-white sm:px-9">
          <div className="grid gap-6 md:grid-cols-[1fr_auto] md:items-center">
            <div>
              <p className="text-sm font-bold uppercase tracking-[0.18em] text-[var(--fm-orange)]">
                ¿No sabes exactamente qué necesitas?
              </p>
              <h2 className="mt-2 font-display text-3xl font-extrabold uppercase">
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
              className="inline-flex justify-center rounded-md bg-[var(--fm-orange)] px-5 py-3 font-bold text-black transition hover:bg-white"
            >
              Hablar por WhatsApp
            </a>
          </div>
        </section>
      </section>
    </main>
  )
}

export default App
