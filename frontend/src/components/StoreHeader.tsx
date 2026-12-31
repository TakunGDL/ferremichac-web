import BrandLogo from './BrandLogo'
import { WHATSAPP } from '../lib/quote'

type Props = { count: number; onHome: (anchor?: 'buscar' | 'categorias' | 'catalogo') => void; onQuote: () => void }

export default function StoreHeader({ count, onHome, onQuote }: Props) {
  return (
    <>
      <div className="bg-[var(--fm-ink)] px-3 py-1.5 text-center text-[11px] font-semibold text-white sm:text-xs">
        Atención en Michac · Entregas locales · Cotiza por WhatsApp
      </div>
      <header className="sticky top-0 z-30 border-b border-[var(--fm-line)] bg-white shadow-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2 sm:px-6 lg:flex-nowrap lg:gap-6">
          <button type="button" onClick={() => onHome()} aria-label="FerreMichac inicio" className="shrink-0">
            <BrandLogo compact />
          </button>
          <nav aria-label="Navegación principal" className="order-3 flex w-full items-center justify-around gap-1 border-t border-[var(--fm-line)] pt-1 text-xs font-bold text-[var(--fm-text)] sm:text-sm lg:order-2 lg:w-auto lg:justify-start lg:gap-5 lg:border-0 lg:pt-0">
            <button type="button" onClick={() => onHome('buscar')} className="min-h-10 px-2 hover:text-[var(--fm-accent-deep)]">Buscar</button>
            <button type="button" onClick={() => onHome('categorias')} className="min-h-10 px-2 hover:text-[var(--fm-accent-deep)]">Categorías</button>
            <button type="button" onClick={() => onHome('catalogo')} className="min-h-10 px-2 hover:text-[var(--fm-accent-deep)]">Productos</button>
          </nav>
          <div className="order-2 flex items-center gap-2 lg:order-3">
            <a href={WHATSAPP} target="_blank" rel="noreferrer" className="hidden rounded-md bg-[var(--fm-accent)] px-4 py-2.5 text-sm font-bold text-[var(--fm-ink)] hover:bg-[var(--fm-accent-deep)] hover:text-white md:inline-flex">WhatsApp</a>
            <button type="button" onClick={onQuote} aria-label={`Lista de cotización (${count})`} className="inline-flex min-h-10 items-center gap-2 rounded-md border border-[var(--fm-ink)] px-2.5 py-2 text-xs font-bold text-[var(--fm-ink)] hover:bg-[var(--fm-panel)] sm:px-4 sm:text-sm">
              <span className="sm:hidden">Cotización</span><span className="hidden sm:inline">Lista de cotización</span>
              <span className="rounded-full bg-[var(--fm-accent)] px-2 py-0.5 text-xs">{count}</span>
            </button>
          </div>
        </div>
      </header>
    </>
  )
}
