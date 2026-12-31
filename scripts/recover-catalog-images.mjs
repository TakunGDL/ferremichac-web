// LAB01 only. Dry run by default; --apply copies already-owned public product photos.
// No private data, external image downloads, database writes or automatic git push.
import { execFileSync } from 'node:child_process'
import { readFile, readdir, mkdir, writeFile, mkdtemp, rm, copyFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'

const root = fileURLToPath(new URL('../', import.meta.url))
const source = resolve(root, 'catalog-content/products')
const target = resolve(root, 'frontend/public/catalog/images')
const apply = process.argv.includes('--apply')
if (process.argv.slice(2).some(arg => arg !== '--apply')) throw Error('Solo se admite --apply; sin opciones realiza una auditoría.')
const sql = `SELECT COALESCE(jsonb_agg(jsonb_build_object('slug',p.slug,'name',p.name,
 'id',i.id,'variantId',i.variant_id,'sku',v.sku,'altText',i.alt_text,'sortOrder',i.sort_order,
 'bucket',i.storage_bucket,'path',i.storage_path) ORDER BY p.slug,i.sort_order,i.id),'[]'::jsonb)
 FROM ferremichac.product_images i JOIN ferremichac.products p ON p.id=i.product_id
 LEFT JOIN ferremichac.variants v ON v.id=i.variant_id AND v.product_id=p.id AND v.active
 WHERE p.published AND i.active;`
const output = execFileSync('docker',['exec','-i',process.env.FERREMICHAC_DB_CONTAINER || 'supabase-db','psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-At'],{input:'BEGIN READ ONLY;\n'+sql+'\nROLLBACK;\n',encoding:'utf8',maxBuffer:32*1024*1024})
const images = JSON.parse(output.split('\n').find(line=>line.startsWith('[')) || 'null')
if (!Array.isArray(images) || !images.length) throw Error('No se encontraron fotografías activas. No se modificó el catálogo.')
const parts = new Map(), products = new Map()
for (const name of (await readdir(source)).filter(x=>/^\d+\.json$/.test(x)).sort()) {
  const entries = JSON.parse(await readFile(join(source,name),'utf8'))
  parts.set(name,entries)
  for (const p of entries) {
    if (products.has(p.slug)) throw Error('Slug duplicado: '+p.slug)
    products.set(p.slug,{p,name})
  }
}
const norm = s=>String(s??'').normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('es-MX')
const jobs = [], skipped = {}, changed = new Set(), matched = new Set()
const skip = label=>skipped[label]=(skipped[label]||0)+1
for (const i of images) {
  const match = products.get(i.slug)
  if (!match || norm(match.p.name)!==norm(i.name)) { skip('producto sin coincidencia exacta'); continue }
  if (match.p.images.length) { skip('producto ya tiene fotos'); continue }
  if (i.bucket!=='ferremichac-products' || !i.path || i.path.split('/').some(s=>!s||s==='.'||s==='..')) { skip('ruta no válida'); continue }
  let variantId = null
  if (i.variantId) {
    const variants = match.p.variants.filter(v=>i.sku && v.sku===i.sku)
    if (variants.length!==1) { skip('variante sin SKU único'); continue }
    variantId=variants[0].id
  }
  jobs.push({i,match,variantId}); matched.add(i.slug)
}
console.log(JSON.stringify({modo:apply?'importar':'auditoría',productosActuales:products.size,fotosLAB:images.length,fotosCoincidentes:jobs.length,productosConNuevasFotos:matched.size,omitidas:skipped},null,2))
if (!apply || !jobs.length) process.exit(0)
// All downloads must succeed before the editable catalog is changed.
await mkdir(resolve(root,'data'),{recursive:true})
const stage=await mkdtemp(resolve(root,'data/.catalog-export-'))
try {
  for (const [n,{i,match,variantId}] of jobs.entries()) {
    const url='http://127.0.0.1:54321/storage/v1/object/public/'+i.bucket+'/'+i.path.split('/').map(encodeURIComponent).join('/')
    const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(30000)})
    const kind=res.headers.get('content-type')?.split(';')[0]
    const ext={'image/webp':'webp','image/jpeg':'jpg','image/png':'png','image/gif':'gif','image/avif':'avif'}[kind]
    if (!res.ok || !ext) throw Error('No se pudo obtener foto '+i.id+' HTTP '+res.status)
    const bytes=Buffer.from(await res.arrayBuffer())
    if (!bytes.length || bytes.length>25*1024*1024) throw Error('Tamaño inválido: '+i.id)
    const file=createHash('sha256').update(bytes).digest('hex')+'.'+ext
    await writeFile(join(stage,file),bytes)
    match.p.images.push({id:i.id,variantId,altText:match.p.name,sortOrder:i.sortOrder??0,url:'/catalog/images/'+file})
    changed.add(match.name)
    if ((n+1)%50===0 || n===jobs.length-1) console.log('Recuperadas:',n+1,'/',jobs.length)
  }
  // Only new photos and changed source parts. No DB dump, no prices altered.
  await mkdir(target,{recursive:true})
  for (const name of await readdir(stage)) await copyFile(join(stage,name),join(target,name))
  for (const name of changed) await writeFile(join(source,name),JSON.stringify(parts.get(name),null,2)+'\n')
  console.log('Fotos incorporadas localmente. Ejecuta npm --prefix frontend run build y revisa git diff antes de publicar.')
} finally { await rm(stage,{recursive:true,force:true}) }
