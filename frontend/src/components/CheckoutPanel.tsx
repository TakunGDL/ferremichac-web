import { WHATSAPP } from '../lib/quote'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import type { CartItem } from '../lib/cart'
import {
  createPublicOrder,
  type OrderReceipt,
  type PublicOrderInput,
} from '../lib/ferremichacApi'

type CheckoutPanelProps = {
  open: boolean
  items: CartItem[]
  onClose: () => void
  onOrderCreated: (receipt: OrderReceipt) => void
}

const currencyFormatter = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
})

function makeClientToken() {
  return crypto.randomUUID()
}

function CheckoutPanel({
  open,
  items,
  onClose,
  onOrderCreated,
}: CheckoutPanelProps) {
  const [clientToken, setClientToken] = useState(makeClientToken)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [fulfillmentMethod, setFulfillmentMethod] =
    useState<'pickup' | 'local_delivery'>('pickup')
  const [deliveryAddress, setDeliveryAddress] = useState('')
  const [paymentMethod, setPaymentMethod] =
    useState<'cash' | 'bank_transfer'>('cash')
  const [notes, setNotes] = useState('')
  const [receipt, setReceipt] = useState<OrderReceipt | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const subtotal = useMemo(
    () =>
      items.reduce(
        (total, item) => total + item.unitPrice * item.quantity,
        0,
      ),
    [items],
  )

  useEffect(() => {
    if (!open && receipt) {
      setClientToken(makeClientToken())
      setReceipt(null)
      setError(null)
    }
  }, [open, receipt])

  async function submitOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (items.length === 0 || submitting) {
      return
    }

    setSubmitting(true)
    setError(null)

    const payload: PublicOrderInput = {
      clientToken,
      customerName: name,
      phone,
      email: email || null,
      fulfillmentMethod,
      deliveryAddress:
        fulfillmentMethod === 'local_delivery'
          ? deliveryAddress
          : null,
      paymentMethod,
      notes: notes || null,
      items: items.map((item) => ({
        variantId: item.variantId,
        quantity: item.quantity,
      })),
    }

    try {
      const created = await createPublicOrder(payload)
      setReceipt(created)
      onOrderCreated(created)
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'No se pudo crear el pedido.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  if (!open) {
    return null
  }

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-slate-950/55 p-4 sm:p-6">
      <div className="mx-auto my-4 max-w-5xl overflow-hidden rounded-xl bg-[var(--fm-surface)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--fm-line)] bg-[var(--fm-panel)] px-5 py-4 sm:px-7">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--fm-accent-deep)]">
              Checkout FerreMichac
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-[var(--fm-ink)]">
              {receipt ? 'Pedido recibido' : 'Datos para tu pedido'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[var(--fm-line)] bg-white px-4 py-2 text-sm font-bold text-[var(--fm-text)]"
          >
            Cerrar
          </button>
        </div>

        {receipt ? (
          <div className="p-7 sm:p-10">
            <div className="mx-auto max-w-2xl text-center">
              <div className="text-5xl">✓</div>
              <p className="mt-5 text-sm font-bold uppercase tracking-[0.18em] text-[var(--fm-accent-deep)]">
                Pedido registrado
              </p>
              <h3 className="mt-2 font-display text-4xl font-bold text-[var(--fm-ink)]">
                {receipt.orderNumber}
              </h3>
              <p className="mt-4 text-[var(--fm-text)]">
                FerreMichac recibió tu solicitud. El equipo podrá revisar existencias,
                entrega y pago antes de confirmar el pedido.
              </p>

              <div className="mx-auto mt-7 max-w-md rounded-xl border border-[var(--fm-line)] bg-[var(--fm-panel)] p-5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--fm-text)]">
                    Subtotal validado
                  </span>
                  <span className="font-display text-2xl font-bold text-[var(--fm-ink)]">
                    {currencyFormatter.format(receipt.subtotal)}
                  </span>
                </div>
                <p className="mt-3 text-left text-xs leading-5 text-[var(--fm-muted)]">
                  Si elegiste entrega local, el costo de entrega se confirmará por separado.
                </p>
              </div>

              <div className="mt-7 flex flex-wrap justify-center gap-3">
                <a
                  href={WHATSAPP}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-md bg-[var(--fm-accent)] px-5 py-3 font-bold text-[var(--fm-on-accent)]"
                >
                  Contactar por WhatsApp
                </a>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-md border-2 border-[var(--fm-ink)] px-5 py-3 font-bold text-[var(--fm-ink)]"
                >
                  Volver a la tienda
                </button>
              </div>
            </div>
          </div>
        ) : (
          <form
            onSubmit={submitOrder}
            className="grid gap-0 lg:grid-cols-[1.1fr_0.9fr]"
          >
            <div className="p-5 sm:p-7">
              <div className="grid gap-5 sm:grid-cols-2">
                <label className="sm:col-span-2">
                  <span className="text-sm font-bold text-[var(--fm-ink)]">
                    Nombre completo *
                  </span>
                  <input
                    required
                    minLength={2}
                    maxLength={120}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    className="mt-2 w-full rounded-md border border-[var(--fm-line)] bg-white px-4 py-3 outline-none focus:border-[var(--fm-accent)]"
                  />
                </label>

                <label>
                  <span className="text-sm font-bold text-[var(--fm-ink)]">
                    Teléfono *
                  </span>
                  <input
                    required
                    inputMode="tel"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    placeholder="10 dígitos"
                    className="mt-2 w-full rounded-md border border-[var(--fm-line)] bg-white px-4 py-3 outline-none focus:border-[var(--fm-accent)]"
                  />
                </label>

                <label>
                  <span className="text-sm font-bold text-[var(--fm-ink)]">
                    Correo
                  </span>
                  <input
                    type="email"
                    maxLength={254}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="mt-2 w-full rounded-md border border-[var(--fm-line)] bg-white px-4 py-3 outline-none focus:border-[var(--fm-accent)]"
                  />
                </label>
              </div>

              <fieldset className="mt-7">
                <legend className="text-sm font-bold text-[var(--fm-ink)]">
                  ¿Cómo quieres recibir tu pedido?
                </legend>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="cursor-pointer rounded-lg border border-[var(--fm-line)] bg-white p-4">
                    <input
                      type="radio"
                      name="fulfillment"
                      checked={fulfillmentMethod === 'pickup'}
                      onChange={() => setFulfillmentMethod('pickup')}
                    />
                    <span className="ml-2 font-bold text-[var(--fm-ink)]">
                      Recoger en tienda
                    </span>
                    <p className="ml-5 mt-1 text-xs text-[var(--fm-muted)]">
                      Confirmaremos cuándo esté listo.
                    </p>
                  </label>

                  <label className="cursor-pointer rounded-lg border border-[var(--fm-line)] bg-white p-4">
                    <input
                      type="radio"
                      name="fulfillment"
                      checked={fulfillmentMethod === 'local_delivery'}
                      onChange={() => setFulfillmentMethod('local_delivery')}
                    />
                    <span className="ml-2 font-bold text-[var(--fm-ink)]">
                      Entrega local
                    </span>
                    <p className="ml-5 mt-1 text-xs text-[var(--fm-muted)]">
                      Costo de entrega por confirmar.
                    </p>
                  </label>
                </div>
              </fieldset>

              {fulfillmentMethod === 'local_delivery' && (
                <label className="mt-5 block">
                  <span className="text-sm font-bold text-[var(--fm-ink)]">
                    Dirección de entrega *
                  </span>
                  <textarea
                    required
                    minLength={8}
                    maxLength={500}
                    rows={3}
                    value={deliveryAddress}
                    onChange={(event) => setDeliveryAddress(event.target.value)}
                    placeholder="Calle, número, colonia, localidad y referencias."
                    className="mt-2 w-full resize-y rounded-md border border-[var(--fm-line)] bg-white px-4 py-3 outline-none focus:border-[var(--fm-accent)]"
                  />
                </label>
              )}

              <fieldset className="mt-7">
                <legend className="text-sm font-bold text-[var(--fm-ink)]">
                  Forma de pago
                </legend>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="cursor-pointer rounded-lg border border-[var(--fm-line)] bg-white p-4">
                    <input
                      type="radio"
                      name="payment"
                      checked={paymentMethod === 'cash'}
                      onChange={() => setPaymentMethod('cash')}
                    />
                    <span className="ml-2 font-bold text-[var(--fm-ink)]">
                      Efectivo
                    </span>
                    <p className="ml-5 mt-1 text-xs text-[var(--fm-muted)]">
                      Al recoger o según se confirme la entrega.
                    </p>
                  </label>

                  <label className="cursor-pointer rounded-lg border border-[var(--fm-line)] bg-white p-4">
                    <input
                      type="radio"
                      name="payment"
                      checked={paymentMethod === 'bank_transfer'}
                      onChange={() => setPaymentMethod('bank_transfer')}
                    />
                    <span className="ml-2 font-bold text-[var(--fm-ink)]">
                      Transferencia
                    </span>
                    <p className="ml-5 mt-1 text-xs text-[var(--fm-muted)]">
                      FerreMichac enviará los datos para confirmar el pago.
                    </p>
                  </label>
                </div>
              </fieldset>

              <label className="mt-5 block">
                <span className="text-sm font-bold text-[var(--fm-ink)]">
                  Notas del pedido
                </span>
                <textarea
                  maxLength={1000}
                  rows={3}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Indicaciones, referencias o comentarios."
                  className="mt-2 w-full resize-y rounded-md border border-[var(--fm-line)] bg-white px-4 py-3 outline-none focus:border-[var(--fm-accent)]"
                />
              </label>

              {error && (
                <div className="mt-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                  {error}
                </div>
              )}
            </div>

            <aside className="border-t border-[var(--fm-line)] bg-[var(--fm-panel)] p-5 sm:p-7 lg:border-l lg:border-t-0">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--fm-accent-deep)]">
                Resumen
              </p>
              <h3 className="mt-1 font-display text-2xl font-bold text-[var(--fm-ink)]">
                {items.length} {items.length === 1 ? 'partida' : 'partidas'}
              </h3>

              <div className="mt-5 max-h-80 space-y-3 overflow-y-auto">
                {items.map((item) => (
                  <div
                    key={item.key}
                    className="rounded-lg border border-[var(--fm-line)] bg-white p-4"
                  >
                    <p className="font-bold text-[var(--fm-ink)]">
                      {item.productName}
                    </p>
                    <p className="mt-1 text-xs text-[var(--fm-muted)]">
                      {item.quantity} × {currencyFormatter.format(item.unitPrice)}
                    </p>
                    <p className="mt-2 text-right font-display text-lg font-bold text-[var(--fm-ink)]">
                      {currencyFormatter.format(item.quantity * item.unitPrice)}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-6 border-t border-[var(--fm-line)] pt-5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--fm-text)]">
                    Subtotal actual
                  </span>
                  <span className="font-display text-2xl font-bold text-[var(--fm-ink)]">
                    {currencyFormatter.format(subtotal)}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-5 text-[var(--fm-muted)]">
                  PostgreSQL volverá a validar precios y existencias al enviar el pedido.
                </p>

                <button
                  type="submit"
                  disabled={submitting || items.length === 0}
                  className="mt-5 w-full rounded-md bg-[var(--fm-ink)] px-5 py-3.5 font-bold text-white hover:bg-[var(--fm-text)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? 'Validando pedido...' : 'Enviar pedido'}
                </button>
              </div>
            </aside>
          </form>
        )}
      </div>
    </div>
  )
}

export default CheckoutPanel
