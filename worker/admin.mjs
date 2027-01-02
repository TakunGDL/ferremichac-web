// Admin API: Cloudflare Access JWT + explicit email allowlist. No client secrets.
const REPO = 'TakunGDL/ferremichac-web'
const BRANCH = 'feature/catalogo-estatico'
const CAT = 'catalog-content/categories.json'
const BANNER = 'catalog-content/banner.json'
const MAX_IMAGE = 900_000
const MAX_BODY = 1_400_000
const enc = new TextEncoder(), dec = new TextDecoder('utf-8', {fatal:true})
const partPath = n => `catalog-content/products/${n}.json`
const safePart = n => typeof n === 'string' && /^\d{2,3}$/.test(n)
class HttpError extends Error { constructor(status,message){super(message);this.status=status} }
function fail(status,message){throw new HttpError(status,message)}
const noCache = {'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'}
const json = (value,status=200) => new Response(JSON.stringify(value),{status,headers:{...noCache,'Content-Type':'application/json; charset=utf-8'}})
const bytes64 = s => { const raw=atob(s.replace(/\s/g,'')); const out=new Uint8Array(raw.length); for(let i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i); return out }
const b64url = s => bytes64(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'='))
function str(v,max,required=false){if(typeof v!=='string'||v.length>max||(required&&!v.trim()))fail(400,'Campo de texto inválido');return v.trim()}
function price(v){if(v===null)return null;if(typeof v!=='number'||!Number.isFinite(v)||v<0||v>10_000_000||Math.abs(v*100-Math.round(v*100))>0.00001)fail(400,'Precio inválido');return v}
const nullable = (v,max) => v===null?null:str(v??'',max)||null
let keyCache = {issuer:'',until:0,keys:[]}
async function authorize(req,env){
  const issuer=env.ACCESS_ISSUER, aud=env.ACCESS_AUD
  const emails=(env.ADMIN_EMAILS||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean)
  if(!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer||'')||!aud||!emails.length){console.warn('FM_ADMIN_AUTH: config_incomplete');fail(503,'Administración aún no configurada. Contacta al propietario.')}
  const jwt=req.headers.get('Cf-Access-Jwt-Assertion')||''
  if(jwt.length>16000||!/^[-\w]+\.[-\w]+\.[-\w]+$/.test(jwt)){console.warn('FM_ADMIN_AUTH: token_missing_or_malformed');fail(403,'Acceso privado. Inicia sesión con Cloudflare Access.')}
  let stage='token_decode'
  try{
    const [h,p,s]=jwt.split('.'),head=JSON.parse(dec.decode(b64url(h))),claims=JSON.parse(dec.decode(b64url(p)))
    const now=Math.floor(Date.now()/1000)
    stage='algorithm_or_key_id';if(head.alg!=='RS256'||typeof head.kid!=='string')throw Error('claim')
    stage='issuer_mismatch';if(claims.iss!==issuer)throw Error('claim')
    stage='audience_mismatch';if(!(Array.isArray(claims.aud)?claims.aud:[claims.aud]).includes(aud))throw Error('claim')
    stage='token_time';if(!Number.isFinite(claims.exp)||claims.exp<=now||(claims.nbf!==undefined&&(!Number.isFinite(claims.nbf)||claims.nbf>now)))throw Error('claim')
    stage='email_not_allowed';if(typeof claims.email!=='string'||!emails.includes(claims.email.toLowerCase()))throw Error('claim')
    stage='verification_keys'
    if(keyCache.issuer!==issuer||keyCache.until<=Date.now()||!keyCache.keys.some(k=>k.kid===head.kid)){
      stage='verification_keys_fetch'
      const r=await fetch(issuer+'/cdn-cgi/access/certs',{redirect:'manual',headers:{Accept:'application/json','User-Agent':'FerreMichac-admin/1.0'}})
      if(!r.ok){stage='verification_keys_http_'+r.status;throw Error('keys')}
      stage='verification_keys_json'
      const d=await r.json()
      stage='verification_keys_format'
      if(!Array.isArray(d.keys)||!d.keys.length)throw Error('keys')
      keyCache={issuer,until:Date.now()+300000,keys:d.keys}
    }
    stage='signing_key';const jwk=keyCache.keys.find(k=>k.kid===head.kid&&k.kty==='RSA');if(!jwk)throw Error('key')
    const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify'])
    stage='signature_invalid';if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,b64url(s),enc.encode(h+'.'+p)))throw Error('signature')
    return claims.email
  }catch{console.warn('FM_ADMIN_AUTH: '+stage);if(stage.startsWith('verification_keys'))fail(503,'No se pudo verificar la sesión con Cloudflare. Intenta nuevamente.');fail(403,'Sesión no autorizada o vencida.')}
}
async function gh(env,path,method='GET',body){
  if(!env.GITHUB_TOKEN)fail(503,'Falta configurar la clave privada de publicación.')
  const operation=path.startsWith('contents/')?'contents':path.startsWith('git/')?'git':'other'
  const log=reason=>console.warn('FM_ADMIN_GITHUB: '+method+' '+operation+' '+reason)
  let r
  try{
    r=await fetch(`https://api.github.com/repos/${REPO}/${path}`,{method,redirect:'manual',headers:{Authorization:`Bearer ${env.GITHUB_TOKEN}`,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'FerreMichac-admin/1.0',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})})
  }catch{log('network_error');fail(502,'No se pudo establecer conexión con GitHub. Intenta nuevamente.')}
  if(!r.ok){
    log('http_'+r.status)
    if(r.status===401||r.status===403||r.status===404)fail(502,'GitHub rechazó la solicitud (HTTP '+r.status+'). Revisa el token, permisos y acceso al repositorio.')
    if(r.status===409||r.status===422)fail(409,'El catálogo cambió mientras editabas o GitHub rechazó la escritura. Recarga y vuelve a intentar.')
    fail(502,'GitHub no respondió correctamente (HTTP '+r.status+').')
  }
  try{return await r.json()}catch{log('invalid_json');fail(502,'GitHub devolvió una respuesta inválida.')}
}
async function readFile(env,path,ref=BRANCH){
  const r=await gh(env,`contents/${path}?ref=${encodeURIComponent(ref)}`)
  try{
    if(typeof r?.sha!=='string'||typeof r?.content!=='string'||!r.content.trim()||(r.encoding&&r.encoding!=='base64'))throw Error('file')
    return {sha:r.sha,data:JSON.parse(dec.decode(bytes64(r.content)))}
  }catch{console.warn('FM_ADMIN_GITHUB: GET contents invalid_file');fail(502,'No se pudo leer el archivo del catálogo en GitHub.')}
}
async function head(env){const r=await gh(env,`git/ref/heads/${BRANCH}`);const c=await gh(env,`git/commits/${r.object.sha}`);return {sha:r.object.sha,tree:c.tree.sha}}
async function save(env,base,path,data,attachment,message){
  const entries=[{path,mode:'100644',type:'blob',content:JSON.stringify(data,null,2)+'\n'}]
  if(attachment){const blob=await gh(env,'git/blobs','POST',{content:attachment.base64,encoding:'base64'});entries.push({path:attachment.path,mode:'100644',type:'blob',sha:blob.sha})}
  const tree=await gh(env,'git/trees','POST',{base_tree:base.tree,tree:entries})
  const commit=await gh(env,'git/commits','POST',{message,tree:tree.sha,parents:[base.sha]})
  await gh(env,`git/refs/heads/${BRANCH}`,'PATCH',{sha:commit.sha,force:false})
  return commit.sha
}
async function attachment(v,folder){
  if(v==null)return null
  if(typeof v!=='string'||v.length>Math.ceil(MAX_IMAGE/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(v))fail(400,'Imagen inválida o demasiado grande (máximo 900 KB).')
  let b;try{b=bytes64(v)}catch{fail(400,'Imagen inválida')}
  if(b.length<16||b.length>MAX_IMAGE)fail(400,'Imagen inválida o demasiado grande.')
  const ascii=(i,j)=>String.fromCharCode(...b.slice(i,j));let ext
  if(ascii(0,4)==='RIFF'&&ascii(8,12)==='WEBP')ext='webp';else if(b[0]===255&&b[1]===216&&b[2]===255)ext='jpg';else if([137,80,78,71,13,10,26,10].every((x,i)=>b[i]===x))ext='png';else fail(400,'Usa una fotografía WEBP, JPG o PNG.')
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('')
  const url=`/${folder}/${hash}.${ext}`;return {url,path:'frontend/public'+url,base64:v}
}
async function readBody(req){
  if(req.headers.get('Origin')!==new URL(req.url).origin||!req.headers.get('Content-Type')?.startsWith('application/json'))fail(403,'Solicitud no autorizada.')
  if(Number(req.headers.get('Content-Length'))>MAX_BODY)fail(413,'Solicitud demasiado grande.')
  const reader=req.body?.getReader();if(!reader)fail(400,'Solicitud vacía')
  const chunks=[];let len=0;while(true){const {value,done}=await reader.read();if(done)break;len+=value.byteLength;if(len>MAX_BODY){await reader.cancel();fail(413,'Solicitud demasiado grande.')}chunks.push(value)}
  const b=new Uint8Array(len);let offset=0;for(const chunk of chunks){b.set(chunk,offset);offset+=chunk.byteLength}try{return JSON.parse(dec.decode(b))}catch{fail(400,'JSON inválido')}
}
function productFields(input,old,categories){
  if(!input||typeof input!=='object'||!Array.isArray(input.variants)||!input.variants.length||input.variants.length>100)fail(400,'Incluye entre 1 y 100 variantes.')
  const name=str(input.name,200,true),id=old?.id??crypto.randomUUID()
  const slug=old?.slug??((name.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,100)||'producto')+'-'+id.slice(0,8))
  if(!Array.isArray(input.categoryIds)||input.categoryIds.some(c=>!categories.has(c)))fail(400,'Categoría no válida.')
  const known=new Set((old?.variants||[]).map(v=>v.id)),used=new Set()
  const variants=input.variants.map(v=>{
    if(!v||typeof v!=='object')fail(400,'Variante inválida')
    const vid=v.id||crypto.randomUUID();if((v.id&&!known.has(v.id))||used.has(vid))fail(400,'Variante inválida o repetida.');used.add(vid)
    if(!v.attributes||Array.isArray(v.attributes)||typeof v.attributes!=='object'||Object.keys(v.attributes).length>5)fail(400,'Atributos inválidos')
    const attributes=Object.fromEntries(Object.entries(v.attributes).map(([k,val])=>[str(k,60,true),str(val,100,true)]))
    const p=price(v.price),promo=price(v.promotionalPrice);if(promo!==null&&(p===null||promo>p))fail(400,'El precio promocional debe ser menor o igual al precio normal.')
    return {id:vid,sku:nullable(v.sku,100),barcode:nullable(v.barcode,100),attributes,price:p,promotionalPrice:promo,currency:'MXN'}
  })
  return {id,name,slug,brand:nullable(input.brand,100),description:nullable(input.description,2000),seoTitle:old?.seoTitle??null,seoDescription:old?.seoDescription??null,freeShipping:old?.freeShipping??false,categoryIds:[...new Set(input.categoryIds)],variants,images:(old?.images||[]).map(i=>({...i,variantId:used.has(i.variantId)?i.variantId:null})),published:input.published!==false}
}
async function api(req,env,path,email){
  if(req.method==='GET'){
    if(path==='/admin/api/parts'){const response=await gh(env,`contents/catalog-content/products?ref=${encodeURIComponent(BRANCH)}`);const list=Array.isArray(response)?response:response?.entries;if(!Array.isArray(list)){console.warn('FM_ADMIN_GITHUB: GET contents invalid_directory');fail(502,'GitHub no devolvió la lista de archivos del catálogo.')}return json({email,parts:list.filter(x=>x.type==='file'&&/^\d{2,3}\.json$/.test(x.name)).map(x=>x.name.slice(0,-5)).sort(),categories:(await readFile(env,CAT)).data})}
    if(path==='/admin/api/banner')return json(await readFile(env,BANNER))
    const part=path.match(/^\/admin\/api\/part\/(\d{2,3})$/)?.[1];if(part)return json(await readFile(env,partPath(part)))
  }
  if(req.method==='POST'&&(path==='/admin/api/product'||path==='/admin/api/banner')){
    const b=await readBody(req);if(!b||typeof b!=='object'||typeof b.revision!=='string')fail(400,'Revisión no válida.')
    const base=await head(env)
    if(path.endsWith('/product')){
      if(!safePart(b.part))fail(400,'Archivo inválido.')
      const current=await readFile(env,partPath(b.part),base.sha);if(b.revision!==current.sha)fail(409,'Este archivo cambió. Recarga antes de guardar.')
      const existing=current.data.find(x=>x.id===b.id);if(b.id&&!existing)fail(404,'Producto no encontrado.')
      const categories=new Set((await readFile(env,CAT,base.sha)).data.map(x=>x.id))
      const p=productFields(b.product,existing,categories),image=await attachment(b.image,'catalog/images')
      if(image)p.images=[{id:crypto.randomUUID(),variantId:null,altText:p.name,sortOrder:0,url:image.url},...p.images.slice(1).map((x,i)=>({...x,sortOrder:i+1}))]
      if(b.removeImage===true&&!image)p.images=p.images.slice(1).map((x,i)=>({...x,sortOrder:i}))
      const products=existing?current.data.map(x=>x.id===existing.id?p:x):[...current.data,p]
      const commit=await save(env,base,partPath(b.part),products,image,'FerreMichac: actualizar producto desde administración')
      return json({commit,product:p})
    }
    const current=await readFile(env,BANNER,base.sha);if(b.revision!==current.sha)fail(409,'El banner cambió. Recarga antes de guardar.')
    const image=await attachment(b.image,'banners'),banner={enabled:b.enabled===true,title:str(b.title,120,b.enabled===true),description:str(b.description,500),image:image?.url??(b.removeImage===true?'':current.data.image)}
    const commit=await save(env,base,BANNER,banner,image,'FerreMichac: actualizar banner desde administración');return json({commit})
  }
  fail(404,'Ruta no encontrada.')
}
export default {async fetch(req,env){
  const path=new URL(req.url).pathname
  if(path!=='/admin'&&!path.startsWith('/admin/'))return env.ASSETS.fetch(req)
  try{
    const email=await authorize(req,env)
    if(path.startsWith('/admin/api/'))return await api(req,env,path,email)
    if((path==='/admin'||path==='/admin/')&&req.method==='GET'){
      const asset=await env.ASSETS.fetch(new Request(new URL('/',req.url),req));const headers=new Headers(asset.headers);for(const [k,v] of Object.entries(noCache))headers.set(k,v);return new Response(asset.body,{status:asset.status,headers})
    }
    fail(404,'Ruta no encontrada.')
  }catch(e){if(!(e instanceof HttpError))console.warn('FM_ADMIN_API: unexpected_error');return json({error:e instanceof HttpError?e.message:'Ocurrió un error interno. No se guardaron cambios confirmados.'},e instanceof HttpError?e.status:500)}
}}
