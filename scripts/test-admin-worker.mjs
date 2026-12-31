import assert from 'node:assert/strict'
import worker from '../worker/admin.mjs'
const issuer='https://test-team.cloudflareaccess.com', origin='https://example.workers.dev', email='admin@example.com', aud='test-aud'
const env={ACCESS_ISSUER:issuer,ACCESS_AUD:aud,ADMIN_EMAILS:email,GITHUB_TOKEN:'fake-for-test',ASSETS:{fetch:async()=>new Response('<html>app</html>')}}
const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify'])
const jwk=await crypto.subtle.exportKey('jwk',pair.publicKey);jwk.kid='test-key'
const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url')
async function token(overrides={}){const s=b64({alg:'RS256',kid:'test-key'})+'.'+b64({iss:issuer,aud:[aud],email,exp:Math.floor(Date.now()/1000)+600,...overrides});return s+'.'+Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,new TextEncoder().encode(s))).toString('base64url')}
const existing={id:'p1',name:'Prueba',slug:'prueba',brand:null,description:null,seoTitle:null,seoDescription:null,freeShipping:false,categoryIds:['c1'],variants:[{id:'v1',sku:'ABC',barcode:null,attributes:{},price:20,promotionalPrice:null,currency:'MXN'}],images:[]}
const encoded=x=>Buffer.from(JSON.stringify(x)).toString('base64')
let writes=0,treePayload,patchPayload,ghCalls=0
const originalFetch=globalThis.fetch;globalThis.fetch=async (url,options={})=>{
 if(url===issuer+'/cdn-cgi/access/certs')return Response.json({keys:[jwk]})
 assert.match(url,/^https:\/\/api\.github\.com\/repos\/TakunGDL\/ferremichac-web\//);ghCalls++
 const path=url.split('/ferremichac-web/')[1],method=options.method||'GET'
 if(method==='GET'&&path==='git/ref/heads/feature/catalogo-estatico')return Response.json({object:{sha:'head1'}})
 if(method==='GET'&&path==='git/commits/head1')return Response.json({tree:{sha:'tree1'}})
 if(path.startsWith('contents/catalog-content/products/01.json?'))return Response.json({sha:'revision1',content:encoded([existing])})
 if(path.startsWith('contents/catalog-content/categories.json?'))return Response.json({sha:'cats',content:encoded([{id:'c1',name:'Prueba'}])})
 if(method==='POST'&&path==='git/trees'){writes++;treePayload=JSON.parse(options.body);return Response.json({sha:'tree2'})}
 if(method==='POST'&&path==='git/commits')return Response.json({sha:'commit2'})
 if(method==='PATCH'&&path==='git/refs/heads/feature/catalogo-estatico'){patchPayload=JSON.parse(options.body);return Response.json({object:{sha:'commit2'}})}
 throw Error('unexpected '+method+' '+path)
}
const request=(path,jwt,body,reqOrigin=origin)=>new Request(origin+path,{method:body?'POST':'GET',headers:{...(jwt?{'Cf-Access-Jwt-Assertion':jwt}:{}),...(body?{Origin:reqOrigin,'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})})
try{
 assert.equal((await worker.fetch(request('/'),env)).status,200)
 assert.equal((await worker.fetch(request('/admin'),{})).status,503)
 assert.equal((await worker.fetch(request('/admin'),env)).status,403)
 assert.equal((await worker.fetch(request('/admin',await token({email:'other@example.com'})),env)).status,403)
 assert.equal((await worker.fetch(request('/admin',await token({aud:['wrong']})),env)).status,403)
 assert.equal((await worker.fetch(request('/admin',await token({exp:1})),env)).status,403)
 const valid=await token();const parts=valid.split('.');const forged=parts[0]+'.'+parts[1]+'.'+(parts[2][0]==='A'?'B':'A')+parts[2].slice(1)
 assert.equal((await worker.fetch(request('/admin',forged),env)).status,403)
 assert.equal(ghCalls,0)
 const page=await worker.fetch(request('/admin',valid),env);assert.equal(page.status,200);assert.match(page.headers.get('Cache-Control'),/no-store/)
 const body={part:'01',id:'p1',revision:'revision1',product:{...existing,name:'Actualizado',published:false},image:null}
 assert.equal((await worker.fetch(request('/admin/api/product',valid,body,'https://evil.example'),env)).status,403);assert.equal(ghCalls,0)
 assert.equal((await worker.fetch(request('/admin/api/product',valid,{...body,revision:'old'}),env)).status,409);assert.equal(writes,0)
 const result=await worker.fetch(request('/admin/api/product',valid,body),env);assert.equal(result.status,200);assert.equal((await result.json()).commit,'commit2');assert.equal(writes,1);assert.equal(patchPayload.force,false)
 const saved=JSON.parse(treePayload.tree[0].content)[0];assert.equal(saved.name,'Actualizado');assert.equal(saved.published,false);assert.equal(saved.id,'p1');assert.equal(saved.slug,'prueba');assert.equal(saved.variants[0].id,'v1')
 console.log('OK: acceso faltante/no autorizado, email, audiencia, expiración, firma, CSRF, conflicto y edición simulada sin force push.')
}finally{globalThis.fetch=originalFetch}
