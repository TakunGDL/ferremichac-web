// Recover our own public storefront images from the previously captured sitemap.
// Windows/Linux: Node 22+ and curl (built into current Windows). No SQL or keys.
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
const exec = promisify(execFile)
const root = fileURLToPath(new URL('../',import.meta.url))
const dir = resolve(root,'catalog-content/products')
const target=resolve(root,'frontend/public/catalog/images')
const map=JSON.parse(await readFile(resolve(root,'catalog-content/tiendanube-images.json'),'utf8'))
const args=process.argv.slice(2)
if(args.some(a=>a!=='--apply'&&!/^--limit=[1-9]\d*$/.test(a))) throw Error('Uso: node scripts/recover-tiendanube-photos.mjs [--apply] [--limit=5]')
const apply=args.includes('--apply'), limit=Number(args.find(a=>a.startsWith('--limit='))?.split('=')[1]??Infinity)
const parts=new Map(),jobs=[],seen=new Set();let products=0,without=0,already=0
for(const name of (await readdir(dir)).filter(n=>/^\d+\.json$/.test(n)).sort()){
 const entries=JSON.parse(await readFile(join(dir,name),'utf8'));parts.set(name,entries)
 for(const p of entries){
  if(seen.has(p.slug))throw Error('Slug duplicado: '+p.slug);seen.add(p.slug);products++
  if(p.images.length){already++;continue}
  const urls=map[p.slug];if(!Array.isArray(urls)||!urls.length){without++;continue}
  jobs.push({p,name,urls})
 }
}
console.log(JSON.stringify({productos:products,yaConFotos:already,sinReferencia:without,pendientes:jobs.length,aProcesar:Math.min(jobs.length,limit),modo:apply?'copiar portada':'auditoría'},null,2))
if(!apply||!jobs.length)process.exit(0)
await mkdir(target,{recursive:true})
const queue=jobs.slice(0,limit),changed=new Set(),failures=[];let cursor=0,success=0
function extension(b){
 if(b.length>12&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP')return 'webp'
 if(b.length>3&&b[0]===255&&b[1]===216&&b[2]===255)return 'jpg'
 if(b.length>8&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'png'
 if(b.length>6&&['GIF87a','GIF89a'].includes(b.toString('ascii',0,6)))return 'gif'
 if(b.length>12&&b.toString('ascii',4,8)==='ftyp'&&['avif','avis'].includes(b.toString('ascii',8,12)))return 'avif'
 throw Error('El archivo no es una imagen compatible')
}
async function download(url){
 const u=new URL(url)
 if(u.protocol!=='https:'||u.hostname!=='dcdn-us.mitiendanube.com'||u.port||u.username||u.password||!u.pathname.startsWith('/stores/002/535/796/products/'))throw Error('URL ajena a FerreMichac')
 const {stdout}=await exec(process.platform==='win32'?'curl.exe':'curl',['--fail','--silent','--show-error','--proto','=https','--max-time','35','--retry','1','--retry-delay','2','--max-filesize','26214400',u.href],{encoding:'buffer',maxBuffer:27*1024*1024,windowsHide:true})
 if(stdout.length>25*1024*1024)throw Error('Imagen demasiado grande')
 const ext=extension(stdout),hash=createHash('sha256').update(stdout).digest('hex'),file=hash+'.'+ext
 await writeFile(join(target,file),stdout)
 return {id:'tiendanube-'+hash,variantId:null,altText:null,sortOrder:0,url:'/catalog/images/'+file}
}
async function worker(){
 while(cursor<queue.length){
  const {p,name,urls}=queue[cursor++];let image,lastError
  for(const url of urls){try{image=await download(url);break}catch(e){lastError=e.message}}
  if(!image){failures.push(p.slug);console.warn('No recuperada:',p.slug,String(lastError).split('\n')[0]);continue}
  image.id=p.id+'-'+image.id;image.altText=p.name;p.images=[image];changed.add(name);success++
  if(success%25===0||success===queue.length)console.log('Fotos recuperadas:',success,'/',queue.length)
 }
}
await Promise.all(Array.from({length:4},worker))
for(const name of changed)await writeFile(join(dir,name),JSON.stringify(parts.get(name),null,2)+'\n')
console.log(JSON.stringify({recuperadas:success,fallidas:failures.length,productosFallidos:failures},null,2))
console.log('Revisa el catálogo y ejecuta npm --prefix frontend run build. El script no publica ni cambia precios.')
if(failures.length)process.exitCode=2
