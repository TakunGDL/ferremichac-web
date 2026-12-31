import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
const root = fileURLToPath(new URL('../',import.meta.url))
const source = resolve(root,'catalog-content')
const parts = readdirSync(resolve(source,'products')).filter(name=>/^\d+\.json$/.test(name)).sort()
const load = path=>JSON.parse(readFileSync(resolve(source,path),'utf8'))
const products = parts.flatMap(name=>{
  const entries=load('products/'+name)
  if(!Array.isArray(entries)) throw Error('Formato incorrecto: '+name)
  return entries
})
if(!products.length) throw Error('Catálogo vacío')
const categories=load('categories.json')
if(!Array.isArray(categories)) throw Error('Categorías inválidas')
const ids=new Set(categories.map(c=>c.id))
for(const p of products) if(!Array.isArray(p.categoryIds)||p.categoryIds.some(id=>!ids.has(id))) throw Error('Categoría inválida en '+p.slug)
const destination=resolve(root,'frontend/public/catalog')
mkdirSync(destination,{recursive:true})
writeFileSync(resolve(destination,'catalog.json'),JSON.stringify({ version:1,exportedAt:new Date().toISOString(),categories,products })+'\n')
console.log('Catálogo web generado:',products.length,'productos.')
