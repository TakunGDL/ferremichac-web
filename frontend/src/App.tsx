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
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              FerreMichac
            </h1>
            <p className="text-sm text-slate-500">
              Ferretería y materiales
            </p>
          </div>

          <span className="rounded-full bg-emerald-100 px-4 py-2 text-sm font-medium text-emerald-800">
            TakunCode LAB
          </span>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-6 py-16">
        <div className="max-w-3xl">
          <p className="mb-3 font-medium text-emerald-700">
            Nueva tienda FerreMichac
          </p>

          <h2 className="text-5xl font-bold tracking-tight text-slate-900">
            Construye, repara y mejora.
          </h2>

          <p className="mt-6 text-lg leading-8 text-slate-600">
            Nuestro catálogo ya consulta directamente la infraestructura
            propia de FerreMichac.
          </p>

          <div className="mt-8 inline-flex rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
            <div>
              <p className="text-3xl font-bold text-slate-900">
                {formattedTotal}
              </p>
              <p className="text-sm text-slate-500">
                {selectedCategory
                  ? `productos en ${selectedCategory.name}`
                  : 'productos publicados disponibles por API'}
              </p>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap gap-4">
            <a
              href="#catalogo"
              className="rounded-lg bg-slate-900 px-6 py-3 font-semibold text-white hover:bg-slate-700"
            >
              Ver catálogo
            </a>

            <a
              href="#categorias"
              className="rounded-lg border border-slate-300 bg-white px-6 py-3 font-semibold text-slate-700 hover:bg-slate-100"
            >
              Categorías
            </a>
          </div>

          {error && (
            <div className="mt-8 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              <p className="font-semibold">
                No se pudo conectar con el catálogo.
              </p>
              <p className="mt-1 break-words">
                {error}
              </p>
            </div>
          )}
        </div>

        <section id="categorias" className="mt-16 scroll-mt-6">
          <div>
            <p className="font-medium text-emerald-700">
              Explora
            </p>
            <h3 className="mt-1 text-2xl font-bold text-slate-900">
              Categorías
            </h3>
            <p className="mt-2 text-sm text-slate-500">
              Selecciona una categoría para filtrar el catálogo.
            </p>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => selectCategory(null)}
              className={
                selectedCategory === null
                  ? 'rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white'
                  : 'rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100'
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
                    ? 'rounded-full bg-emerald-700 px-4 py-2 text-sm font-semibold text-white'
                    : 'rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100'
                }
              >
                {category.name}
                <span className="ml-2 text-xs opacity-70">
                  {category.productCount}
                </span>
              </button>
            ))}
          </div>
        </section>

        <section id="catalogo" className="mt-16 scroll-mt-6">
          <div className="flex items-end justify-between gap-6">
            <div>
              <p className="font-medium text-emerald-700">
                Catálogo real
              </p>
              <h3 className="mt-1 text-2xl font-bold text-slate-900">
                {catalogTitle}
              </h3>
              <p className="mt-2 text-sm text-slate-500">
                Mostrando hasta 12 productos publicados.
              </p>
            </div>

            {catalogLoading && (
              <span className="text-sm text-slate-500">
                Cargando catálogo...
              </span>
            )}
          </div>

          {!catalogLoading && catalog?.products.length === 0 && !error && (
            <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6 text-slate-600">
              No hay productos publicados en esta categoría.
            </div>
          )}

          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {catalog?.products.map((product) => {
              const inStock = product.totalStock > 0

              return (
                <article
                  key={product.id}
                  className="flex min-h-64 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-xl">
                      🔧
                    </div>

                    <span
                      className={
                        inStock
                          ? 'rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800'
                          : 'rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-500'
                      }
                    >
                      {inStock ? 'Disponible' : 'Sin existencia'}
                    </span>
                  </div>

                  <div className="mt-5 flex-1">
                    {product.brand && (
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                        {product.brand}
                      </p>
                    )}

                    <h4 className="mt-1 text-lg font-semibold leading-6 text-slate-900">
                      {product.name}
                    </h4>

                    <p className="mt-4 text-xl font-bold text-slate-900">
                      {formatPrice(product)}
                    </p>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-sm text-slate-500">
                    <span>
                      {product.variantCount}{' '}
                      {product.variantCount === 1 ? 'variante' : 'variantes'}
                    </span>

                    <span className="font-medium text-slate-700">
                      Ver producto
                    </span>
                  </div>
                </article>
              )
            })}
          </div>
        </section>
      </section>
    </main>
  )
}

export default App
