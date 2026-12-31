import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
const root = fileURLToPath(new URL('../',import.meta.url))
const source = resolve(root,'catalog-content')
const parts = readdirSync(resolve(source,'products')).filter(name=>/^\d+\.json$/.test(name)).sort()
const load = path=>JSON.parse(readFileSync(resolve(source,path),'utf8'))
const entries = parts.flatMap(name=>{
  const entries=load('products/'+name)
  if(!Array.isArray(entries)) throw Error('Formato incorrecto: '+name)
  return entries
})
const allSlugs = new Set()
for(const p of entries) { if(!p.slug || allSlugs.has(p.slug)) throw Error('Slug inválido o duplicado: '+p.slug); allSlugs.add(p.slug) }
const products = entries.filter(p=>p.published!==false).map(({published: _published,...p})=>p)
if(!products.length) throw Error('Catálogo vacío')
const categories=load('categories.json')
if(!Array.isArray(categories)) throw Error('Categorías inválidas')
const ids=new Set(categories.map(c=>c.id))
for(const p of products) if(!Array.isArray(p.categoryIds)||p.categoryIds.some(id=>!ids.has(id))) throw Error('Categoría inválida en '+p.slug)
const destination=resolve(root,'frontend/public/catalog')
mkdirSync(destination,{recursive:true})
writeFileSync(resolve(destination,'catalog.json'),JSON.stringify({ version:1,exportedAt:new Date().toISOString(),categories,products })+'\n')
console.log('Catálogo web generado:',products.length,'productos.')
