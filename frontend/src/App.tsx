function App() {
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

      <section className="mx-auto max-w-7xl px-6 py-20">
        <div className="max-w-3xl">
          <p className="mb-3 font-medium text-emerald-700">
            Nueva tienda FerreMichac
          </p>

          <h2 className="text-5xl font-bold tracking-tight text-slate-900">
            Construye, repara y mejora.
          </h2>

          <p className="mt-6 text-lg leading-8 text-slate-600">
            Nuestro nuevo catálogo está conectado a la infraestructura
            propia de FerreMichac.
          </p>

          <div className="mt-8 flex gap-4">
            <button className="rounded-lg bg-slate-900 px-6 py-3 font-semibold text-white hover:bg-slate-700">
              Ver catálogo
            </button>

            <button className="rounded-lg border border-slate-300 bg-white px-6 py-3 font-semibold text-slate-700 hover:bg-slate-100">
              Categorías
            </button>
          </div>
        </div>
      </section>
    </main>
  )
}

export default App
