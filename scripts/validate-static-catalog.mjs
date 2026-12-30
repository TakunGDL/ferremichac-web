import { readFileSync, statSync, readdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
const publicDir = fileURLToPath(new URL('../frontend/public/', import.meta.url))
const data = JSON.parse(readFileSync(resolve(publicDir, 'catalog/catalog.json'), 'utf8'))
if (data.version !== 1 || !Array.isArray(data.products) || !data.products.length || !Array.isArray(data.categories)) throw new Error('Catálogo vacío o inválido. Ejecuta la exportación antes de compilar.')
const slugs = new Set()
const allowed = (value, keys) => Object.keys(value).every(key => keys.includes(key))
for (const product of data.products) {
  if (!allowed(product, ['id','name','slug','brand','description','seoTitle','seoDescription','freeShipping','categoryIds','variants','images']) || !product.name || !product.slug || slugs.has(product.slug)) throw new Error('Producto inválido o duplicado: ' + product.slug)
  slugs.add(product.slug)
  for (const variant of product.variants) {
    if (!allowed(variant, ['id','sku','barcode','attributes','price','promotionalPrice','currency']) || variant.currency !== 'MXN' || [variant.price,variant.promotionalPrice].some(p=>p!==null&&(typeof p!=='number'||!Number.isFinite(p)||p<0))) throw new Error('Variante inválida: ' + variant.id)
  }
  for (const image of product.images) {
    if (!allowed(image, ['id','variantId','altText','sortOrder','url']) || !/^\/catalog\/images\/[a-f0-9]{64}\.(webp|jpg|png|gif|avif)$/.test(image.url)) throw new Error('Ruta o campos de imagen inválidos: ' + image.id)
    const stat = statSync(resolve(publicDir, '.'+image.url))
    if (!stat.isFile() || !stat.size || stat.size > 25*1024*1024) throw new Error('Imagen inválida: '+image.url)
  }
}
const files = readdirSync(publicDir, { recursive: true, withFileTypes: true }).filter(file=>file.isFile())
if (files.length > 19900) throw new Error('Demasiados archivos para Cloudflare Pages Free.')
for (const file of files) if(statSync(resolve(file.parentPath,file.name)).size > 25*1024*1024) throw new Error('Archivo demasiado grande: '+file.name)
const xml = ['<?xml version="1.0" encoding="UTF-8"?>','<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">','<url><loc>https://www.ferremichac.com/</loc></url>',...Array.from(slugs, slug=>'<url><loc>https://www.ferremichac.com/producto/'+encodeURIComponent(slug).replace(/&/g,'&amp;')+'</loc></url>'),'</urlset>'].join('\n')
writeFileSync(resolve(publicDir,'sitemap.xml'),xml+'\n')
console.log('Catálogo validado:',data.products.length,'productos; sitemap generado.')
