import { getAdminAccessToken } from './adminAuth'

export type OrderStatus =
  | 'received'
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'completed'
  | 'cancelled'

export type PaymentStatus =
  | 'pending'
  | 'paid'
  | 'cancelled'
  | 'refunded'

export type AdminOrderSummary = {
  order_id: string
  order_number: string
  customer_name: string
  customer_phone: string
  status: OrderStatus
  payment_status: PaymentStatus
  payment_method: 'cash' | 'bank_transfer'
  fulfillment_method: 'pickup' | 'local_delivery'
  subtotal: number | string
  total: number | string
  item_count: number
  created_at: string
}

export type AdminOrderItem = {
  id: string
  productId: string
  variantId: string
  productName: string
  sku: string | null
  attributes: Record<string, string>
  unitPrice: number | string
  quantity: number
  lineTotal: number | string
  currency: string
}

export type AdminOrderDetail = {
  orderId: string
  orderNumber: string
  customerName: string
  customerPhone: string
  customerEmail: string | null
  status: OrderStatus
  paymentStatus: PaymentStatus
  paymentMethod: 'cash' | 'bank_transfer'
  fulfillmentMethod: 'pickup' | 'local_delivery'
  deliveryAddress: string | null
  notes: string | null
  currency: string
  subtotal: number | string
  shippingTotal: number | string | null
  total: number | string
  stockValidatedAt: string
  createdAt: string
  updatedAt: string
  items: AdminOrderItem[]
}

export type AdminOrderAction =
  | 'confirm'
  | 'prepare'
  | 'ready'
  | 'complete'
  | 'cancel'
  | 'mark_paid'
  | 'mark_refunded'

const API_BASE = '/api/rest/v1'

function getApiKey() {
  const apiKey = import.meta.env.VITE_FERREMICHAC_API_KEY?.trim()

  if (!apiKey) {
    throw new Error(
      'Falta VITE_FERREMICHAC_API_KEY en frontend/.env.local',
    )
  }

  return apiKey
}

async function adminRpc<T>(
  functionName: string,
  body: Record<string, unknown>,
): Promise<T> {
  const accessToken = await getAdminAccessToken()

  const response = await fetch(`${API_BASE}/rpc/${functionName}`, {
    method: 'POST',
    headers: {
      apikey: getApiKey(),
      Authorization: `Bearer ${accessToken}`,
      'Accept-Profile': 'ferremichac',
      'Content-Profile': 'ferremichac',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })

  if (!response.ok) {
    const details = await response.json().catch(() => null)
    const message =
      details && typeof details.message === 'string'
        ? details.message
        : `Error administrativo (HTTP ${response.status}).`

    throw new Error(message)
  }

  return (await response.json()) as T
}

export async function listAdminOrders(
  status: OrderStatus | null,
): Promise<AdminOrderSummary[]> {
  return adminRpc<AdminOrderSummary[]>(
    'admin_list_orders',
    { p_status: status },
  )
}

export async function getAdminOrder(
  orderId: string,
): Promise<AdminOrderDetail> {
  return adminRpc<AdminOrderDetail>(
    'admin_get_order',
    { p_order_id: orderId },
  )
}

export async function runAdminOrderAction(
  orderId: string,
  action: AdminOrderAction,
) {
  return adminRpc<
    Array<{
      order_id: string
      status: OrderStatus
      payment_status: PaymentStatus
      updated_at: string
    }>
  >(
    'admin_order_action',
    {
      p_order_id: orderId,
      p_action: action,
    },
  )
}
