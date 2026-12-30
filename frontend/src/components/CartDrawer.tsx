import type { CartItem } from '../lib/cart'
import { quoteUrl, quoteMessage } from '../lib/quote'
import { useState } from 'react'

type CartDrawerProps = {
  open: boolean
  items: CartItem[]
  onClose: () => void
  onSetQuantity: (key: string, quantity: number) => void
  onRemove: (key: string) => void
  onClear: () => void
}

const currencyFormatter = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
})

function attributeLabel(attributes: Record<string, string>) {
  const values = Object.values(attributes).filter(Boolean)

  return values.length > 0 ? values.join(' · ') : 'Presentación estándar'
}

function CartDrawer({
  open,
  items,
  onClose,
  onSetQuantity,
  onRemove,
  onClear,
}: CartDrawerProps) {
  const [copyStatus, setCopyStatus] = useState('')
  const itemCount = items.reduce((total, item) => total + item.quantity, 0)
  const hasUnpriced = items.some(item => item.unitPrice <= 0)
  const subtotal = items.reduce(
    (total, item) => total + item.unitPrice * item.quantity,
    0,
  )

  return (
    <>
      <button
        type="button"
        aria-label="Cerrar lista"
        onClick={onClose}
        className={
          open
            ? 'fixed inset-0 z-40 cursor-default bg-slate-950/45 opacity-100 transition'
            : 'pointer-events-none fixed inset-0 z-40 bg-slate-950/0 opacity-0 transition'
        }
      />

      <aside
        aria-hidden={!open}
        className={
          open
            ? 'fixed inset-y-0 right-0 z-50 flex w-full max-w-md translate-x-0 flex-col bg-[var(--fm-surface)] shadow-2xl transition-transform duration-200'
            : 'fixed inset-y-0 right-0 z-50 flex w-full max-w-md translate-x-full flex-col bg-[var(--fm-surface)] shadow-2xl transition-transform duration-200'
        }
      >
        <div className="flex items-center justify-between border-b border-[var(--fm-line)] px-5 py-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--fm-accent-deep)]">
              Tu cotización
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-[var(--fm-ink)]">
              Lista · {itemCount}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[var(--fm-line)] px-3 py-2 text-sm font-bold text-[var(--fm-text)] hover:border-[var(--fm-accent)]"
          >
            Cerrar
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5">
          {items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--fm-line)] bg-[var(--fm-panel)] p-8 text-center">
              <div className="text-4xl">🛒</div>
              <p className="mt-4 font-display text-xl font-bold text-[var(--fm-ink)]">
                Tu lista está vacía
              </p>
              <p className="mt-2 text-sm leading-6 text-[var(--fm-muted)]">
                Abre un producto, elige su variante y agrega la cantidad que necesitas.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {items.map((item) => (
                <article
                  key={item.key}
                  className="rounded-xl border border-[var(--fm-line)] bg-white p-4"
                >
                  <div className="flex gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-[var(--fm-accent)] text-xl">
                      🔧
                    </div>

                    <div className="min-w-0 flex-1">
                      {item.brand && (
                        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--fm-accent-deep)]">
                          {item.brand}
                        </p>
                      )}
                      <h3 className="mt-1 font-bold leading-5 text-[var(--fm-ink)]">
                        {item.productName}
                      </h3>
                      <p className="mt-1 truncate text-xs text-[var(--fm-muted)]">
                        {attributeLabel(item.attributes)}
                      </p>
                      {item.sku && (
                        <p className="mt-1 text-xs text-[var(--fm-muted)]">
                          SKU {item.sku}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemove(item.key)}
                      className="self-start text-xs font-bold text-[var(--fm-danger)]"
                    >
                      Quitar
                    </button>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-3 border-t border-[var(--fm-line)] pt-4">
                    <div className="inline-flex items-center rounded-md border border-[var(--fm-line)]">
                      <button
                        type="button"
                        onClick={() => onSetQuantity(item.key, item.quantity - 1)}
                        className="h-9 w-9 font-bold text-[var(--fm-text)]"
                      >
                        −
                      </button>

                      <span className="min-w-10 text-center text-sm font-bold text-[var(--fm-ink)]">
                        {item.quantity}
                      </span>

                      <button
                        type="button"
                        disabled={item.quantity >= item.stock}
                        onClick={() => onSetQuantity(item.key, item.quantity + 1)}
                        className="h-9 w-9 font-bold text-[var(--fm-text)] disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        +
                      </button>
                    </div>

                    <div className="text-right">
                      <p className="text-xs text-[var(--fm-muted)]">
                        {item.unitPrice > 0 ? currencyFormatter.format(item.unitPrice) + ' c/u' : 'Precio por confirmar'}
                      </p>
                      <p className="font-display text-lg font-bold text-[var(--fm-ink)]">
                        {item.unitPrice > 0 ? currencyFormatter.format(item.unitPrice * item.quantity) : 'Por confirmar'}
                      </p>
                    </div>
                  </div>

                  <p className="mt-2 text-right text-xs text-[var(--fm-muted)]">
                    Existencia por confirmar
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-[var(--fm-line)] bg-[var(--fm-panel)] px-5 py-5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[var(--fm-text)]">
              {hasUnpriced ? 'Subtotal de precios conocidos' : 'Subtotal orientativo'}
            </span>
            <span className="font-display text-2xl font-bold text-[var(--fm-ink)]">
              {currencyFormatter.format(subtotal)}
            </span>
          </div>

          <p className="mt-2 text-xs leading-5 text-[var(--fm-muted)]">
            Precios, existencias y entrega se confirmarán por WhatsApp. La solicitud no constituye una compra.
          </p>

          <button
            type="button"
            disabled={items.length === 0}
            onClick={() => window.open(quoteUrl(items), '_blank', 'noopener,noreferrer')}
            className="mt-4 w-full rounded-md bg-[var(--fm-ink)] px-5 py-3.5 font-bold text-white hover:bg-[var(--fm-text)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            Enviar lista por WhatsApp
          </button>

          {items.length > 0 && (
            <button type="button" className="mt-3 text-sm font-bold" onClick={async () => {
              try { await navigator.clipboard.writeText(quoteMessage(items)); setCopyStatus('Lista copiada') }
              catch { setCopyStatus('No se pudo copiar. Utiliza el botón de WhatsApp.') }
            }}>Copiar lista</button>
          )}
          <p role="status" className="text-xs">{copyStatus}</p>
          {items.length > 0 && (
            <div className="mt-3 flex items-center justify-between">
              <button
                type="button"
                onClick={onClose}
                className="text-sm font-bold text-[var(--fm-text)]"
              >
                Seguir explorando
              </button>

              <button
                type="button"
                onClick={onClear}
                className="text-sm font-bold text-[var(--fm-danger)]"
              >
                Vaciar lista
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  )
}

export default CartDrawer
