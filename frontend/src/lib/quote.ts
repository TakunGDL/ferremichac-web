import type { CartItem } from './cart'
export const WHATSAPP = 'https://wa.me/527971453184'
const format = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' })
export function quoteMessage(items: CartItem[]) {
  const lines = items.map(item => {
    const label = Object.values(item.attributes).filter(Boolean).join(' / ')
    return '- ' + item.quantity + ' × ' + item.productName + (label ? ' (' + label + ')' : '') + (item.sku ? ' [SKU ' + item.sku + ']' : '') + (item.unitPrice > 0 ? ' · ' + format.format(item.unitPrice * item.quantity) : ' · Precio por confirmar')
  })
  return ['Hola, quiero cotizar estos productos de FerreMichac:', ...lines, '', '¿Me confirman precios, existencias y opciones de entrega o recolección? Gracias.'].join('\n')
}
export function quoteUrl(items: CartItem[]) {
  return WHATSAPP + '?text=' + encodeURIComponent(quoteMessage(items))
}
