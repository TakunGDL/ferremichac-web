import assert from 'node:assert/strict'
import { getCatalogPreview, getCategories, getProductDetailBySlug, QUOTE_LIMIT } from '../frontend/src/lib/staticCatalog.ts'
import { WHATSAPP, quoteMessage, quoteUrl } from '../frontend/src/lib/quote.ts'
const p = { id:'test', slug:'valvula', name:'Válvula PVC', brand:'Prueba', description:null, seoTitle:null, seoDescription:null, freeShipping:false, categoryIds:['cat'], images:[], variants:[{id:'v',sku:'ABC123',barcode:null,attributes:{Medida:'1/2'},price:100,promotionalPrice:80,currency:'MXN'}] }
let calls = 0
globalThis.fetch = async url => {
  assert.equal(url,'/catalog/catalog.json')
  calls++
  return new Response(JSON.stringify({version:1,exportedAt:'test',categories:[{id:'cat',name:'Plomería',slug:'plomeria'}],products:[p]}))
}
assert.equal((await getCatalogPreview('cat','valvula ABC123')).total,1)
assert.equal((await getCatalogPreview('other','valvula')).total,0)
assert.equal((await getCatalogPreview(undefined,'PVC',0,1)).products[0].minPrice,80)
assert.equal((await getCatalogPreview(undefined,'PVC',1,1)).products.length,0)
assert.equal((await getCategories())[0].productCount,1)
assert.equal((await getProductDetailBySlug('valvula')).variants[0].stock,QUOTE_LIMIT)
await assert.rejects(getProductDetailBySlug('missing'))
assert.equal(calls,1)
const item={key:'a',productId:'test',productName:'Válvula PVC',productSlug:'valvula',brand:null,variantId:'v',sku:'ABC123',attributes:{Medida:'1/2'},unitPrice:80,quantity:3,stock:QUOTE_LIMIT}
assert.match(quoteMessage([item]),/ABC123/)
assert.match(quoteMessage([{...item,unitPrice:0}]),/Precio por confirmar/)
assert.match(decodeURIComponent(quoteUrl([item])),/3 × Válvula PVC/)
assert.equal(WHATSAPP, 'https://wa.me/527971453184')
assert.equal(new URL(quoteUrl([item])).pathname, '/527971453184')
console.log('Pruebas de catálogo estático, paginación, búsqueda y WhatsApp: OK')
