import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  getAdminOrder,
  listAdminOrders,
  runAdminOrderAction,
  type AdminOrderAction,
  type AdminOrderDetail,
  type AdminOrderSummary,
  type OrderStatus,
} from '../lib/adminApi'
import {
  loadAdminSession,
  signInAdmin,
  signOutAdmin,
  type AdminSession,
} from '../lib/adminAuth'

const currencyFormatter = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
})

const dateFormatter = new Intl.DateTimeFormat('es-MX', {
  dateStyle: 'medium',
  timeStyle: 'short',
})

const statusLabels: Record<OrderStatus, string> = {
  received: 'Recibido',
  confirmed: 'Confirmado',
  preparing: 'Preparando',
  ready: 'Listo',
  completed: 'Completado',
  cancelled: 'Cancelado',
}

const paymentLabels = {
  pending: 'Pendiente',
  paid: 'Pagado',
  cancelled: 'Cancelado',
  refunded: 'Reembolsado',
}

const filters: Array<{ value: OrderStatus | null; label: string }> = [
  { value: null, label: 'Todos' },
  { value: 'received', label: 'Recibidos' },
  { value: 'confirmed', label: 'Confirmados' },
  { value: 'preparing', label: 'Preparando' },
  { value: 'ready', label: 'Listos' },
  { value: 'completed', label: 'Completados' },
  { value: 'cancelled', label: 'Cancelados' },
]

function AdminOrdersPage() {
  const [session, setSession] =
    useState<AdminSession | null>(() => loadAdminSession())
  const [email, setEmail] = useState(session?.email ?? '')
  const [password, setPassword] = useState('')
  const [filter, setFilter] = useState<OrderStatus | null>(null)
  const [orders, setOrders] = useState<AdminOrderSummary[]>([])
  const [selectedOrder, setSelectedOrder] =
    useState<AdminOrderDetail | null>(null)
  const [loginError, setLoginError] = useState<string | null>(null)
  const [adminError, setAdminError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)

  async function loadOrders(status = filter) {
    setLoading(true)
    setAdminError(null)

    try {
      const rows = await listAdminOrders(status)
      setOrders(rows)
    } catch (requestError: unknown) {
      setAdminError(
        requestError instanceof Error
          ? requestError.message
          : 'No se pudieron cargar los pedidos.',
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (session) {
      void loadOrders(filter)
    }
  }, [session, filter])

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoginError(null)
    setLoading(true)

    try {
      const newSession = await signInAdmin(email, password)
      setSession(newSession)
      setPassword('')
    } catch (requestError: unknown) {
      setLoginError(
        requestError instanceof Error
          ? requestError.message
          : 'No se pudo iniciar sesión.',
      )
    } finally {
      setLoading(false)
    }
  }

  async function logout() {
    await signOutAdmin()
    setSession(null)
    setOrders([])
    setSelectedOrder(null)
    setAdminError(null)
  }

  async function openOrder(orderId: string) {
    setLoading(true)
    setAdminError(null)

    try {
      setSelectedOrder(await getAdminOrder(orderId))
    } catch (requestError: unknown) {
      setAdminError(
        requestError instanceof Error
          ? requestError.message
          : 'No se pudo cargar el pedido.',
      )
    } finally {
      setLoading(false)
    }
  }

  async function runAction(action: AdminOrderAction) {
    if (!selectedOrder || actionLoading) {
      return
    }

    if (
      (action === 'cancel' || action === 'mark_refunded') &&
      !window.confirm(
        action === 'cancel'
          ? '¿Seguro que deseas cancelar este pedido?'
          : 'Confirma únicamente si el reembolso ya fue realizado fuera del sistema.',
      )
    ) {
      return
    }

    setActionLoading(true)
    setAdminError(null)

    try {
      await runAdminOrderAction(selectedOrder.orderId, action)
      const refreshed = await getAdminOrder(selectedOrder.orderId)
      setSelectedOrder(refreshed)
      await loadOrders(filter)
    } catch (requestError: unknown) {
      setAdminError(
        requestError instanceof Error
          ? requestError.message
          : 'No se pudo actualizar el pedido.',
      )
    } finally {
      setActionLoading(false)
    }
  }

  const totalPending = useMemo(
    () =>
      orders
        .filter((order) => order.payment_status === 'pending')
        .reduce((sum, order) => sum + Number(order.total), 0),
    [orders],
  )

  if (!session) {
    return (
      <main data-theme="technical" className="brand-shell flex min-h-screen items-center justify-center p-6">
        <section className="w-full max-w-md rounded-xl border border-[var(--fm-line)] bg-white p-7 shadow-xl">
          <a
            href="#"
            className="text-sm font-bold text-[var(--fm-accent-deep)]"
          >
            ← Volver a la tienda
          </a>

          <div className="mt-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-md bg-[var(--fm-accent)] font-display text-xl font-bold text-[var(--fm-on-accent)] shadow-[3px_3px_0_var(--fm-ink)]">
              FM
            </div>
            <p className="mt-6 text-xs font-bold uppercase tracking-[0.18em] text-[var(--fm-accent-deep)]">
              Administración
            </p>
            <h1 className="mt-1 font-display text-3xl font-bold text-[var(--fm-ink)]">
              Pedidos FerreMichac
            </h1>
            <p className="mt-2 text-sm leading-6 text-[var(--fm-muted)]">
              Acceso exclusivo para cuentas administrativas autorizadas.
            </p>
          </div>

          <form onSubmit={login} className="mt-7 space-y-5">
            <label className="block">
              <span className="text-sm font-bold text-[var(--fm-ink)]">
                Correo
              </span>
              <input
                required
                type="email"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="mt-2 w-full rounded-md border border-[var(--fm-line)] px-4 py-3 outline-none focus:border-[var(--fm-accent)]"
              />
            </label>

            <label className="block">
              <span className="text-sm font-bold text-[var(--fm-ink)]">
                Contraseña
              </span>
              <input
                required
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="mt-2 w-full rounded-md border border-[var(--fm-line)] px-4 py-3 outline-none focus:border-[var(--fm-accent)]"
              />
            </label>

            {loginError && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                {loginError}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-md bg-[var(--fm-ink)] px-5 py-3.5 font-bold text-white disabled:opacity-50"
            >
              {loading ? 'Ingresando...' : 'Entrar al panel'}
            </button>
          </form>
        </section>
      </main>
    )
  }

  return (
    <main data-theme="technical" className="brand-shell min-h-screen">
      <header className="border-b border-[var(--fm-line)] bg-[var(--fm-ink)] text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--fm-accent)]">
              FerreMichac Admin
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold">
              Pedidos
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-white/65 sm:inline">
              {session.email}
            </span>
            <a
              href="#"
              className="rounded-md border border-white/25 px-4 py-2 text-sm font-bold"
            >
              Tienda
            </a>
            <button
              type="button"
              onClick={logout}
              className="rounded-md bg-[var(--fm-accent)] px-4 py-2 text-sm font-bold text-[var(--fm-on-accent)]"
            >
              Cerrar sesión
            </button>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-6 py-8">
        {adminError && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {adminError}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-[var(--fm-line)] bg-white p-5">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--fm-muted)]">
              Pedidos visibles
            </p>
            <p className="mt-2 font-display text-3xl font-bold text-[var(--fm-ink)]">
              {orders.length}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--fm-line)] bg-white p-5">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--fm-muted)]">
              Pago pendiente
            </p>
            <p className="mt-2 font-display text-3xl font-bold text-[var(--fm-ink)]">
              {orders.filter((order) => order.payment_status === 'pending').length}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--fm-line)] bg-white p-5">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--fm-muted)]">
              Importe pendiente
            </p>
            <p className="mt-2 font-display text-3xl font-bold text-[var(--fm-ink)]">
              {currencyFormatter.format(totalPending)}
            </p>
          </div>
        </div>

        <div className="mt-7 flex flex-wrap gap-2">
          {filters.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                setFilter(item.value)
                setSelectedOrder(null)
              }}
              className={
                filter === item.value
                  ? 'rounded-md bg-[var(--fm-ink)] px-4 py-2 text-sm font-bold text-white'
                  : 'rounded-md border border-[var(--fm-line)] bg-white px-4 py-2 text-sm font-bold text-[var(--fm-text)]'
              }
            >
              {item.label}
            </button>
          ))}

          <button
            type="button"
            onClick={() => loadOrders(filter)}
            className="ml-auto rounded-md bg-[var(--fm-accent)] px-4 py-2 text-sm font-bold text-[var(--fm-on-accent)]"
          >
            Actualizar
          </button>
        </div>

        <div className="mt-7 grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
          <section className="space-y-3">
            {loading && orders.length === 0 && (
              <div className="rounded-xl border border-[var(--fm-line)] bg-white p-6 text-[var(--fm-muted)]">
                Cargando pedidos...
              </div>
            )}

            {!loading && orders.length === 0 && (
              <div className="rounded-xl border border-[var(--fm-line)] bg-white p-6 text-[var(--fm-muted)]">
                No hay pedidos para este filtro.
              </div>
            )}

            {orders.map((order) => (
              <button
                key={order.order_id}
                type="button"
                onClick={() => openOrder(order.order_id)}
                className={
                  selectedOrder?.orderId === order.order_id
                    ? 'w-full rounded-xl border-2 border-[var(--fm-accent)] bg-white p-5 text-left'
                    : 'w-full rounded-xl border border-[var(--fm-line)] bg-white p-5 text-left hover:border-[var(--fm-accent)]'
                }
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-display text-xl font-bold text-[var(--fm-ink)]">
                      {order.order_number}
                    </p>
                    <p className="mt-1 font-semibold text-[var(--fm-text)]">
                      {order.customer_name}
                    </p>
                    <p className="mt-1 text-xs text-[var(--fm-muted)]">
                      {dateFormatter.format(new Date(order.created_at))}
                    </p>
                  </div>
                  <p className="font-display text-xl font-bold text-[var(--fm-ink)]">
                    {currencyFormatter.format(Number(order.total))}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 text-xs font-bold">
                  <span className="rounded-full bg-[var(--fm-accent-soft)] px-3 py-1 text-[var(--fm-accent-deep)]">
                    {statusLabels[order.status]}
                  </span>
                  <span className="rounded-full bg-[var(--fm-panel)] px-3 py-1 text-[var(--fm-text)]">
                    {paymentLabels[order.payment_status]}
                  </span>
                  <span className="rounded-full bg-[var(--fm-panel)] px-3 py-1 text-[var(--fm-muted)]">
                    {order.item_count} {order.item_count === 1 ? 'partida' : 'partidas'}
                  </span>
                </div>
              </button>
            ))}
          </section>

          <section>
            {!selectedOrder ? (
              <div className="rounded-xl border border-dashed border-[var(--fm-line)] bg-white p-8 text-center text-[var(--fm-muted)]">
                Selecciona un pedido para revisar sus datos y acciones.
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-[var(--fm-line)] bg-white">
                <div className="border-b border-[var(--fm-line)] bg-[var(--fm-panel)] p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--fm-accent-deep)]">
                        Pedido
                      </p>
                      <h2 className="mt-1 font-display text-3xl font-bold text-[var(--fm-ink)]">
                        {selectedOrder.orderNumber}
                      </h2>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-[var(--fm-ink)]">
                        {statusLabels[selectedOrder.status]}
                      </p>
                      <p className="mt-1 text-xs text-[var(--fm-muted)]">
                        Pago: {paymentLabels[selectedOrder.paymentStatus]}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="p-5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--fm-muted)]">
                        Cliente
                      </p>
                      <p className="mt-1 font-bold text-[var(--fm-ink)]">
                        {selectedOrder.customerName}
                      </p>
                      <p className="mt-1 text-sm text-[var(--fm-text)]">
                        {selectedOrder.customerPhone}
                      </p>
                      {selectedOrder.customerEmail && (
                        <p className="mt-1 text-sm text-[var(--fm-text)]">
                          {selectedOrder.customerEmail}
                        </p>
                      )}
                    </div>

                    <div>
                      <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--fm-muted)]">
                        Entrega
                      </p>
                      <p className="mt-1 font-bold text-[var(--fm-ink)]">
                        {selectedOrder.fulfillmentMethod === 'pickup'
                          ? 'Recoger en tienda'
                          : 'Entrega local'}
                      </p>
                      {selectedOrder.deliveryAddress && (
                        <p className="mt-1 text-sm leading-6 text-[var(--fm-text)]">
                          {selectedOrder.deliveryAddress}
                        </p>
                      )}
                    </div>
                  </div>

                  {selectedOrder.notes && (
                    <div className="mt-5 rounded-lg bg-[var(--fm-panel)] p-4">
                      <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--fm-muted)]">
                        Notas
                      </p>
                      <p className="mt-2 text-sm leading-6 text-[var(--fm-text)]">
                        {selectedOrder.notes}
                      </p>
                    </div>
                  )}

                  <div className="mt-6 space-y-3">
                    {selectedOrder.items.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-lg border border-[var(--fm-line)] p-4"
                      >
                        <div className="flex justify-between gap-4">
                          <div>
                            <p className="font-bold text-[var(--fm-ink)]">
                              {item.productName}
                            </p>
                            {item.sku && (
                              <p className="mt-1 text-xs text-[var(--fm-muted)]">
                                SKU {item.sku}
                              </p>
                            )}
                            {Object.keys(item.attributes).length > 0 && (
                              <p className="mt-1 text-xs text-[var(--fm-muted)]">
                                {Object.values(item.attributes).join(' · ')}
                              </p>
                            )}
                          </div>
                          <p className="font-display text-lg font-bold text-[var(--fm-ink)]">
                            {currencyFormatter.format(Number(item.lineTotal))}
                          </p>
                        </div>
                        <p className="mt-2 text-xs text-[var(--fm-muted)]">
                          {item.quantity} × {currencyFormatter.format(Number(item.unitPrice))}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-6 flex items-center justify-between border-t border-[var(--fm-line)] pt-5">
                    <span className="font-bold text-[var(--fm-text)]">
                      Total
                    </span>
                    <span className="font-display text-3xl font-bold text-[var(--fm-ink)]">
                      {currencyFormatter.format(Number(selectedOrder.total))}
                    </span>
                  </div>

                  <div className="mt-6 flex flex-wrap gap-3">
                    {selectedOrder.status === 'received' && (
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() => runAction('confirm')}
                        className="rounded-md bg-[var(--fm-accent)] px-4 py-2.5 text-sm font-bold text-[var(--fm-on-accent)]"
                      >
                        Confirmar y reservar stock
                      </button>
                    )}

                    {selectedOrder.status === 'confirmed' && (
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() => runAction('prepare')}
                        className="rounded-md bg-[var(--fm-ink)] px-4 py-2.5 text-sm font-bold text-white"
                      >
                        Iniciar preparación
                      </button>
                    )}

                    {selectedOrder.status === 'preparing' && (
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() => runAction('ready')}
                        className="rounded-md bg-[var(--fm-ink)] px-4 py-2.5 text-sm font-bold text-white"
                      >
                        Marcar como listo
                      </button>
                    )}

                    {selectedOrder.status === 'ready' &&
                      selectedOrder.paymentStatus === 'paid' && (
                        <button
                          type="button"
                          disabled={actionLoading}
                          onClick={() => runAction('complete')}
                          className="rounded-md bg-[var(--fm-success)] px-4 py-2.5 text-sm font-bold text-white"
                        >
                          Completar y descontar inventario
                        </button>
                      )}

                    {selectedOrder.paymentStatus === 'pending' &&
                      !['cancelled', 'completed'].includes(selectedOrder.status) && (
                        <button
                          type="button"
                          disabled={actionLoading}
                          onClick={() => runAction('mark_paid')}
                          className="rounded-md border-2 border-[var(--fm-success)] px-4 py-2 text-sm font-bold text-[var(--fm-success)]"
                        >
                          Registrar pago
                        </button>
                      )}

                    {selectedOrder.paymentStatus === 'paid' &&
                      selectedOrder.status !== 'completed' && (
                        <button
                          type="button"
                          disabled={actionLoading}
                          onClick={() => runAction('mark_refunded')}
                          className="rounded-md border border-[var(--fm-line)] px-4 py-2.5 text-sm font-bold text-[var(--fm-text)]"
                        >
                          Registrar reembolso realizado
                        </button>
                      )}

                    {['received', 'confirmed', 'preparing', 'ready'].includes(
                      selectedOrder.status,
                    ) &&
                      selectedOrder.paymentStatus !== 'paid' && (
                        <button
                          type="button"
                          disabled={actionLoading}
                          onClick={() => runAction('cancel')}
                          className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-bold text-red-700"
                        >
                          Cancelar pedido
                        </button>
                      )}
                  </div>

                  {selectedOrder.status === 'ready' &&
                    selectedOrder.paymentStatus !== 'paid' && (
                      <p className="mt-4 text-sm text-[var(--fm-muted)]">
                        Registra el pago antes de completar el pedido.
                      </p>
                    )}
                </div>
              </div>
            )}
          </section>
        </div>
      </section>
    </main>
  )
}

export default AdminOrdersPage
