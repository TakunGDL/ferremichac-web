import { useEffect, useState } from 'react'
import {
  getCatalogPreview,
  type CatalogPreview,
} from './lib/ferremichacApi'

function App() {
  const [catalog, setCatalog] = useState<CatalogPreview | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    getCatalogPreview()
      .then((data) => {
        if (active) {
          setCatalog(data)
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

    return () => {
      active = false
    }
  }, [])

  const formattedTotal = catalog
    ? new Intl.NumberFormat('es-MX').format(catalog.total)
    : '...'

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
                productos publicados disponibles por API
              </p>
            </div>
          </div>

          <div className="mt-8 flex gap-4">
            <button className="rounded-lg bg-slate-900 px-6 py-3 font-semibold text-white hover:bg-slate-700">
              Ver catálogo
            </button>

            <button className="rounded-lg border border-slate-300 bg-white px-6 py-3 font-semibold text-slate-700 hover:bg-slate-100">
              Categorías
            </button>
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

        <section className="mt-16">
          <div className="flex items-end justify-between gap-6">
            <div>
              <p className="font-medium text-emerald-700">
                Conexión real
              </p>
              <h3 className="mt-1 text-2xl font-bold text-slate-900">
                Primeros productos de PostgreSQL
              </h3>
            </div>

            {!catalog && !error && (
              <span className="text-sm text-slate-500">
                Cargando catálogo...
              </span>
            )}
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {catalog?.products.map((product) => (
              <article
                key={product.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-slate-100 text-xl">
                  🔧
                </div>

                <h4 className="font-semibold text-slate-900">
                  {product.name}
                </h4>

                <p className="mt-2 break-all text-xs text-slate-400">
                  {product.slug}
                </p>
              </article>
            ))}
          </div>
        </section>
      </section>
    </main>
  )
}

export default App
