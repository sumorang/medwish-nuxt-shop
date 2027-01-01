import assert from 'node:assert/strict'
import http from 'node:http'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import test from 'node:test'
import { classifyHybridRequest, hybridPaths } from '../config/hybrid-routing.mjs'
import { parseCatalogCategoryPaths } from '../config/catalog-routing.mjs'
import { createHandoffManifest, legacyTarget, ssrDocumentFor } from '../config/hybrid-handoff.mjs'
import { renderHybridNginx } from '../scripts/render-hybrid-nginx.mjs'
import { httpRequest, startNitroServer } from './helpers/http.mjs'
import { findChrome, launchBrowserSession, withHostProxy, captureSpaBaseline, assertSameDocumentSpa, getSettledHeadSnapshot } from './helpers/cdp-browser.mjs'
import { assertHeadContract, normalizeBrowserSnapshot } from './helpers/head-contract.mjs'
import { buildExpectedHead } from './helpers/head-fixtures.mjs'

const categoryPaths = ['/medical-imaging','/medical-imaging/ultrasound-system','/absent-category']
const options = {catalogEnabled:true,catalogCategoryPaths:categoryPaths}
const host = 'www.medwish.com'
test('HYBRID-04A local nuxt dev enables catalogue without dotenv while production remains opt-in', async () => {
  // Load the actual Nuxt config in each environment without starting a server
  // or reading the developer's .env file.
  const require = createRequire(import.meta.url)
  const nuxtRequire = createRequire(require.resolve('nuxt/package.json'))
  const {loadNuxtConfig} = await import(pathToFileURL(nuxtRequire.resolve('@nuxt/kit')).href)
  const keys = ['NUXT_PUBLIC_HYBRID_HANDOFF_ENABLED','NUXT_PUBLIC_CATALOG_ENABLED']
  const previous = keys.map(key => process.env[key])
  const cases = [
    {mode:'development', flags:[undefined,undefined], expected:[true,true]},
    {mode:'production', flags:[undefined,undefined], expected:[false,false]},
    {mode:'development', flags:['false',undefined], expected:[false,true]},
    {mode:'development', flags:[undefined,'false'], expected:[true,false]},
    {mode:'development', flags:['','invalid'], expected:[false,false]},
    {mode:'production', flags:['true','true'], expected:[true,true]},
  ]
  function setFlags(flags){ for(const [i,key] of keys.entries()) {
    if(flags[i]===undefined)delete process.env[key];else process.env[key]=flags[i]
  } }
  try {
    for(const {mode,flags,expected} of cases){
      setFlags(flags)
      const config = await loadNuxtConfig({cwd:process.cwd(),envName:mode,dotenv:false,globalRc:false,overrides:{dev:mode==='development'}})
      assert.deepEqual([config.runtimeConfig.public.hybridHandoffEnabled,config.runtimeConfig.public.catalogEnabled],expected, `${mode}: ${flags}`)
      // Never silently approve any category URL inventory, even for local preview.
      assert.deepEqual(parseCatalogCategoryPaths(config.runtimeConfig.public.catalogCategoryPaths),[])
    }
  } finally {setFlags(previous)}
})
test('HYBRID-04A exact opt-in ownership, image search continuity and rollback', () => {
  const classify=(target,opts={})=>classifyHybridRequest({host,target,...options,...opts})
  const manifest=createHandoffManifest(hybridPaths(options),true)
  for(const prefix of ['', '/mx']) {
    for(const p of ['/product','/ce-product','/fda-product',...categoryPaths]){
      const target=prefix+p+'?pageNum=2&pageSize=12'
      assert.equal(classify(target).owner,'nuxt-page',target)
      assert.equal(classify(target,{catalogEnabled:false}).owner,prefix?'legacy-mx-page':'legacy-main-page')
      assert.equal(classify(target,{ssrEnabled:false}).owner,prefix?'legacy-mx-page':'legacy-main-page')
    }
    for(const p of ['/product-detail?id=7','/medical-imaging/ultrasound-system/probe-123','/search','/cart','/product-solution','/product?searchVal=picSearch&picSearchVal=picSearch']){
      assert.equal(classify(prefix+p).owner,prefix?'legacy-mx-page':'legacy-main-page',p)
    }
    assert.equal(ssrDocumentFor('/product?pageFlag=search&searchVal=probe',prefix,manifest),prefix+'/product?pageFlag=search&searchVal=probe')
    assert.equal(ssrDocumentFor('/product?searchVal=picSearch&picSearchVal=picSearch',prefix,manifest),null)
    assert.ok(legacyTarget('/product?searchVal=picSearch&picSearchVal=picSearch',manifest))
    assert.equal(legacyTarget('/product',manifest),null)
    assert.equal(classify(prefix+'/%70roduct').status,400)
  }
  for(const invalid of [['/cart'],['/product/detail'],['/api/foo'],['/mx/x'],['/a','/a'],['/a/../b'],['/a%2fb'],['/a.js']]) assert.throws(()=>parseCatalogCategoryPaths(invalid))
  assert.throws(()=>renderHybridNginx(options),/requires handoff/)
  const conf=renderHybridNginx({...options,handoffEnabled:true})
  assert.match(conf,/hybrid_catalog_owner/)
  assert.match(conf,/picSearchVal=picSearch/)
  assert.match(conf,/"paths":\[.*"\/product".*"\/medical-imaging"/)
})
const pc='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/122.0.0.0 Safari/537.36'
const h5='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
const categoryTree=[{id:10,label:'Medical Imaging',langCode:'medical-imaging',children:[{id:11,label:'Ultrasound System',langCode:'ultrasound-system'}]}]
const publicRow={id:71,productName:'Public ultrasound probe',productModel:'P-71',productPrice:123456,mainImgUrl:'/dev-api/mock-img/p.png',langCode:'probe-71',productTypes:11,isPrivate:0}
const privateRow={id:72,productName:'PRIVATE-MEMBER-ROW',productPrice:99,isPrivate:1}
const envelope=data=>({code:200,data})
async function startMock(){
  const calls=[]
  const server=http.createServer(async(req,res)=>{
    try {
      const url=new URL(req.url,'http://127.0.0.1'),chunks=[]
      for await(const chunk of req)chunks.push(chunk)
      const body=chunks.length?JSON.parse(Buffer.concat(chunks).toString()):null
      calls.push({path:url.pathname,query:Object.fromEntries(url.searchParams),method:req.method,body,authorization:req.headers.authorization,cookie:req.headers.cookie})
      let result
      if(url.pathname.endsWith('/ProductTypeTree')) result=envelope(categoryTree)
      else if(url.pathname.endsWith('/articleCategory/listTree'))result=envelope([])
      else if(url.pathname.endsWith('/rates/getLatest'))result=envelope({USD:1,MXN:18.5})
      else if(url.pathname==='/shop/pm/productType/11'||url.pathname==='/shop/pm/productType/10')result=envelope({pageTitle:'Ultrasound supplies',description:'Catalog metadata description',metaKeywords:'ultrasound, probe',faq:JSON.stringify([{attrKey:'Does it work?',attrValue:'See the manual.'}])})
      else if(url.pathname==='/shop/pm/product/list'){
        if(body?.productName==='fail'){res.writeHead(500).end();return}
        result={code:200,rows:body?.productName==='empty'?[]:[{...publicRow,productName:body?.exNation==='1'?'MX ultrasound probe':publicRow.productName},privateRow],total:body?.productName==='empty'?0:48}
      }else if(url.pathname==='/shop/pm/activity/list/productList')result=envelope({activityName:'Certified products',productVoList:[publicRow],productTotal:1})
      else if(url.pathname==='/shop/pm/brand/5')result=envelope({name:'Test brand',logoUrl:'/dev-api/mock-img/logo.png'})
      else if(url.pathname==='/shop/pm/sign/signList')result=envelope([{id:8,signName:'Devices'}])
      else if(url.pathname==='/shop/pm/hospitalSolution/6')result=envelope({solutionName:'Hospital solution',categoryVoList:[{categoryId:9,categoryName:'Ward'}]})
      else if(url.pathname==='/shop/pm/hospitalSolution/category/products')result={code:200,rows:[publicRow],total:1}
      else {res.writeHead(404).end();return}
      res.setHeader('content-type','application/json');res.end(JSON.stringify(result))
    } catch {res.writeHead(500).end()}
  })
  server.listen(0,'127.0.0.1');await once(server,'listening')
  return {port:server.address().port,calls,stop:()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections()})}
}
const visible=html=>html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'')
test('HYBRID-04A production Nitro six-cell SSR, backend contracts, metadata, isolation, 404 and 503', {timeout:60000}, async ()=>{
  const mock=await startMock()
  let server
  try{
    server=await startNitroServer({NUXT_MX_HOSTS:'mx.medwish.test',NUXT_API_INTERNAL_BASE:'http://127.0.0.1:'+mock.port,
      NUXT_PUBLIC_HYBRID_HANDOFF_ENABLED:'true',NUXT_PUBLIC_CATALOG_ENABLED:'true',NUXT_PUBLIC_CATALOG_CATEGORY_PATHS:JSON.stringify(categoryPaths)})
    const get=(p,hostname=host,ua=pc,credential='A')=>httpRequest(server.port,p,{Host:hostname,'User-Agent':ua,Cookie:'shop_Admin-Token=secret-cookie-'+credential,Authorization:'secret-auth-'+credential})
    for(const [hostname,prefix,site] of [[host,'','main'],[host,'/mx','mx'],['mx.medwish.test','','mx']]){
      for(const [ua,size] of [[pc,12],[h5,20]]){
        const start=mock.calls.length
        const response=await get(prefix+'/medical-imaging/ultrasound-system?pageNum=2',hostname,ua)
        assert.equal(response.status,200,response.body.slice(0,600))
        const html=visible(response.body)
        assert.match(html,/data-testid="catalog-list"/)
        assert.match(html,new RegExp('data-site-code="'+site+'"'))
        assert.match(html,new RegExp(site==='mx'?'MX ultrasound probe':'Public ultrasound probe'))
        assert.match(html,/<h1[^>]*>Ultrasound System<\/h1>/)
        assert.match(html,/<title>Ultrasound supplies/)
        assert.match(html,/name="description" content="Catalog metadata description"/)
        assert.match(html,new RegExp('rel="canonical" href="https://www.medwish.com'+(site==='mx'?'/mx':'')+'/medical-imaging/ultrasound-system\\?pageNum=2"'))
        assert.doesNotMatch(response.body,/PRIVATE-MEMBER-ROW|secret-cookie|secret-auth/)
        assert.match(html,/<summary[^>]*>Does it work\?<\/summary>/)
        const calls=mock.calls.slice(start)
        const list=calls.filter(x=>x.path==='/shop/pm/product/list')
        assert.equal(list.length,1)
        assert.deepEqual([list[0].method,list[0].body.pageNum,list[0].body.pageSize,list[0].body.exNation,list[0].body.productTypes,list[0].body.userId],['POST',2,size,site==='mx'?'1':'0','11',''])
        assert.ok(calls.every(x=>!x.authorization&&!x.cookie))
        assert.equal(calls.filter(x=>x.path==='/shop/pm/user/getInfo').length,0)
      }
    }
    // Interleave the two sites with independent credentials. The async API
    // client must retain its own context across awaits without leaking either.
    const concurrent=await Promise.all(Array.from({length:8},(_,i)=>get(i%2?'/mx/medical-imaging/ultrasound-system':'/medical-imaging/ultrasound-system',host,pc,String(i))))
    for(let i=0;i<concurrent.length;i++){
      const r=concurrent[i];assert.equal(r.status,200);assert.match(visible(r.body),i%2?/MX ultrasound probe/:/Public ultrasound probe/);assert.doesNotMatch(r.body,/secret-cookie|secret-auth|PRIVATE-MEMBER-ROW/)
    }
    assert.ok(mock.calls.every(x=>!x.authorization&&!x.cookie))
    const search=await get('/product?pageFlag=search&searchVal=probe&sort=4&pageSize=24')
    assert.equal(search.status,200)
    const searchCall=mock.calls.filter(x=>x.path==='/shop/pm/product/list').at(-1).body
    assert.deepEqual([searchCall.productName,searchCall.productTypes,searchCall.orderByColumn,searchCall.isAsc,searchCall.pageSize],['probe','','product_price','asc',24])
    for(const [path,title] of [['/ce-product','Certified products'],['/fda-product','Certified products'],['/product?pageFlag=brand&brandId=5','Test brand'],['/product?pageFlag=solution&id=6&solutionFlag=1','Hospital solution']]){
      const r=await get(path);assert.equal(r.status,200,path);assert.ok(visible(r.body).includes(title),path)
    }
    const empty=await get('/product?searchVal=empty')
    assert.equal(empty.status,200);assert.match(visible(empty.body),/No products found/)
    const failure=await get('/product?searchVal=fail')
    assert.equal(failure.status,503);assert.match(visible(failure.body),/Products are temporarily unavailable/);assert.match(failure.body,/noindex, nofollow/);assert.doesNotMatch(visible(failure.body),/rel="canonical"/)
    for(const path of ['/absent-category','/unowned-product-slug','/product?picSearchVal=picSearch']){
      const r=await get(path);assert.equal(r.status,404,path)
    }
    const home=await get('/')
    assert.equal(home.status,200);assert.doesNotMatch(visible(home.body),/<title>Ultrasound supplies/)
    assert.ok(mock.calls.every(x=>!x.authorization&&!x.cookie))
  }finally{await server?.stop();await mock.stop()}
})
test('HYBRID-04A defaults preserve direct Nitro 404 and old gateway ownership', async()=>{
  const server=await startNitroServer()
  try{
    for(const path of ['/product','/medical-imaging','/mx/product']) assert.equal((await httpRequest(server.port,path,{Host:host})).status,404,path)
  }finally{await server.stop()}
})


test('HYBRID-04A catalogue data contract, scope validation and anonymous filtering (real compiled TS)', async()=>{
  const {build}=await import('esbuild')
  const compiled=await build({entryPoints:['api/shop/catalog.ts'],bundle:true,write:false,platform:'node',format:'esm',
    plugins:[{name:'nuxt-stub',setup(b){b.onResolve({filter:/^#app$/},()=>({path:'app',namespace:'stub'}));b.onLoad({filter:/.*/,namespace:'stub'},()=>({contents:'export const useRequestEvent=()=>undefined; export const useState=()=>({value:null})',loader:'js'}))}}]})
  const lib=await import('data:text/javascript;base64,'+Buffer.from(compiled.outputFiles[0].text).toString('base64'))
  const tree=categoryTree.map(n=>({...n,children:n.children.map(c=>({...c}))}))
  const calls=[]
  const api={get:async(p,opts)=>{calls.push({p,opts});return p.includes('activity/list')?envelope({productVoList:[publicRow,privateRow],productTotal:2}):envelope({pageTitle:'Catalogue SEO',faq:'[{"attrKey":"Q","attrValue":"<b>A</b>"}]'})},
    post:async(p,body,opts)=>{calls.push({p,body,opts});return {code:200,rows:[publicRow,privateRow],total:2}}}
  const controller=new AbortController()
  const s=lib.catalogSpec('/medical-imaging',new URLSearchParams('pageFlag=brand&brandId=5&id=99&searchVal=forged&pageSize=24&sort=4'),1,true)
  assert.equal(s.mode,'regular')
  assert.equal(s.search,'')
  const result=await lib.fetchCatalog(api,s,tree,controller.signal,500)
  assert.equal(result.status,'ok')
  assert.deepEqual(result.items.map(x=>x.id),['71'])
  assert.equal(result.title,'Medical Imaging')
  assert.deepEqual(result.faq,[{name:'Q',text:'A'}])
  assert.equal(calls.find(x=>x.p==='/shop/pm/product/list').body.productTypes,'10,11')
  assert.deepEqual(calls.find(x=>x.p==='/shop/pm/product/list').body.orderByColumn,'product_price')
  assert.ok(calls.every(x=>x.opts.withToken===false&&x.opts.fetchOptions.retry===0))
  const member=await lib.fetchCatalog(api,s,tree,controller.signal,500,'123')
  assert.deepEqual(member.items.map(x=>x.id),['71','72'])
  assert.equal(calls.filter(x=>x.p==='/shop/pm/product/list').at(-1).opts.withToken,true)
  assert.equal(calls.filter(x=>x.p==='/shop/pm/product/list').at(-1).body.userId,'123')
  const before=calls.length
  const missing=await lib.fetchCatalog(api,lib.catalogSpec('/not-listed',new URLSearchParams('id=10'),0,true),tree,controller.signal,500)
  assert.equal(missing.status,'missing');assert.equal(calls.length,before)
  const ce=lib.catalogSpec('/ce-product',new URLSearchParams('pageSize=99&sort=99'),0,false)
  assert.deepEqual([ce.mode,ce.id,ce.pageSize,ce.sort],['activity','2',20,0])
  const fd=await lib.fetchCatalog(api,ce,tree,controller.signal,500)
  assert.equal(fd.items.length,1)
  assert.equal(calls.at(-1).opts.query.id,'2')
  const busted=await lib.fetchCatalog({...api,post:async()=>{throw Error('fail')}},s,tree,controller.signal,500)
  assert.equal(busted.status,'error')
  assert.equal(busted.items.length,0)
})

// R1: test actual API plugin in SSR mode, not a stub implementation of its
// request logic. A contextual composable must not be invoked after setup.
test('HYBRID-04A-R1 SSR API plugin survives awaits and isolates event/headers across apps', async()=>{
  const {build}=await import('esbuild')
  const compiled=await build({entryPoints:['plugins/api.ts'],bundle:true,write:false,platform:'node',format:'esm',
    define:{'import.meta.server':'true','import.meta.client':'false'}})
  const old=new Map(['defineNuxtPlugin','useRuntimeConfig','useRequestEvent','$fetch'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]))
  const calls=[]
  let hybrid=false, inSetup=false
  try{
    globalThis.defineNuxtPlugin=fn=>fn
    globalThis.useRuntimeConfig=()=>{assert.equal(inSetup,true);return {apiInternalBase:'http://127.0.0.1:1',public:{apiBase:'/dev-api',hybridHandoffEnabled:hybrid}}}
    globalThis.useRequestEvent=()=>{throw Error('[nuxt] instance unavailable')}
    globalThis.$fetch={raw:async(url,opts)=>{await Promise.resolve();calls.push({url,headers:Object.fromEntries(opts.headers),credentials:opts.credentials});return {_data:{code:200,data:[]},status:200}}}
    const plugin=(await import('data:text/javascript;base64,'+Buffer.from(compiled.outputFiles[0].text).toString('base64'))).default
    const make=(token,enabled)=>{hybrid=enabled;inSetup=true;try{return plugin({ssrContext:{event:{node:{req:{headers:{cookie:'session='+token,authorization:token}}}}}}).provide.api}finally{inSetup=false}}
    const a=make('A',false),b=make('B',false),h=make('PRIVATE',true)
    await Promise.resolve()
    await Promise.all([a.get('/a'),b.get('/b'),h.post('/hybrid',{}, {headers:{Authorization:'forged',Cookie:'forged'}})])
    await b.post('/b-second',{})
    await a.get('/a-public',{withToken:false})
    const byPath=Object.fromEntries(calls.map(c=>[c.url,c]))
    for(const [path,token] of [['/a','A'],['/b','B'],['/b-second','B']]){
      assert.equal(byPath[path].headers.cookie,'session='+token);assert.equal(byPath[path].headers.authorization,token)
    }
    assert.equal(byPath['/a-public'].headers.cookie,'session=A')
    assert.equal(byPath['/a-public'].headers.authorization,undefined)
    assert.equal(byPath['/hybrid'].headers.cookie,undefined)
    assert.equal(byPath['/hybrid'].headers.authorization,undefined)
    assert.equal(byPath['/hybrid'].credentials,'omit')
  }finally{for(const [key,descriptor] of old){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key]}}
})

test('HYBRID-04A-R1 runtime router has literal catalogue routes only; unknown URLs are unmatched in both modes',async()=>{
  const {build}=await import('esbuild')
  const compiled=await build({entryPoints:['config/catalog-router.ts'],bundle:true,write:false,platform:'node',format:'esm'})
  const {resolveCatalogRouteRecords}=await import('data:text/javascript;base64,'+Buffer.from(compiled.outputFiles[0].text).toString('base64'))
  const {createRouter,createMemoryHistory}=await import('vue-router')
  const component={}
  const base=[{path:'/',name:'index',component},{path:'/mx',name:'mx-index',component,meta:{site:'mx'},alias:'/mx/index'},
    {path:'/product',name:'product',component,meta:{seo:{title:'Products'}}},{path:'/mx/product',name:'mx-product',component,meta:{site:'mx'}},
    {path:'/ssr-test',name:'ssr-test',component}]
  for(const enabled of [false,true]){
    const routes=resolveCatalogRouteRecords(base,{catalogEnabled:enabled,catalogCategoryPaths:categoryPaths})
    const router=createRouter({history:createMemoryHistory(),routes})
    for(const path of ['/','/mx','/mx/index','/ssr-test'])assert.equal(router.resolve(path).matched.length,1)
    for(const prefix of ['', '/mx']){
      for(const p of ['/product','/ce-product','/fda-product',...categoryPaths]){
        const r=router.resolve(prefix+p)
        assert.equal(r.matched.length,enabled?1:0,prefix+p)
        if(enabled&&prefix)assert.equal(r.meta.site,'mx')
      }
    }
    for(const path of ['/not-registered','/mx/ssr-test','/medical-imaging/ultrasound-system/probe-123','/mx/non-exist','/PRODUCT','/product/','/cart'])
      assert.equal(router.resolve(path).matched.length,0,path)
    assert.ok(router.getRoutes().every(r=>!r.path.includes(':pathMatch')&&!r.path.includes('(.*)')))
  }
  assert.throws(()=>resolveCatalogRouteRecords([...base,{path:'/medical-imaging',name:'existing',component}],options),/collision/)
  assert.equal(base.length,5,'never mutate shared generated route records')
})

test('HYBRID-04A-R1 enabled catalogue to unmatched SPA 404 uses original head contract', {timeout:90000},async()=>{
  const chrome=findChrome();assert.ok(chrome,'real Chrome/Edge required')
  const mock=await startMock()
  let server
  try{
    server=await startNitroServer({NUXT_MX_HOSTS:'mx.medwish.test',NUXT_API_INTERNAL_BASE:'http://127.0.0.1:'+mock.port,
      NUXT_PUBLIC_HYBRID_HANDOFF_ENABLED:'true',NUXT_PUBLIC_CATALOG_ENABLED:'true',NUXT_PUBLIC_CATALOG_CATEGORY_PATHS:JSON.stringify(categoryPaths)})
    await withHostProxy(server.port,async proxy=>{
      const browser=await launchBrowserSession(chrome)
      try{
        for(const [hostname,entry,target,site] of [[host,'/product','/non-exist-page-test','main'],[host,'/mx/product','/mx/ssr-test','mx'],['mx.medwish.test','/product','/mx/non-exist','mx']]){
          await browser.navigate('http://'+hostname+entry)
          await browser.waitOrThrow(()=>browser.evalInPage(`document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false && !!document.querySelector('[data-testid="catalog-list"]')`),'catalogue hydration')
          const baseline=await captureSpaBaseline(browser,proxy)
          assert.equal(await browser.evalInPage(`document.querySelector('#__nuxt').__vue_app__.$nuxt.$router.resolve(${JSON.stringify(target)}).matched.length`),0,'unknown route matched a catalogue')
          await browser.evalInPage(`(() => { void document.querySelector('#__nuxt').__vue_app__.$nuxt.$router.push(${JSON.stringify(target)}); return true })()`)
          await browser.waitOrThrow(()=>browser.evalInPage(`location.pathname === ${JSON.stringify(target)} && document.title.startsWith('404 - Page Not Found')`),'original 404 head')
          await assertSameDocumentSpa(browser,proxy,baseline,target)
          assertHeadContract(normalizeBrowserSnapshot(await getSettledHeadSnapshot(browser)),buildExpectedHead({host:hostname,path:target,siteCode:site,routeKind:'404',statusCode:404}),target)
        }
      }finally{await browser.close()}
    })
  }finally{await server?.stop();await mock.stop()}
})

test('HYBRID-04A-R2 catalogue image recovers pre-hydration failures and keeps current source identity',async()=>{
  // Compile and mount the actual SFC with Vue's renderer. The renderer models
  // the browser's already-completed image state, without firing an error event.
  // Real SSR/browser timing is independently checked by the QA 404 probe.
  const require=createRequire(import.meta.url)
  const vue=require('vue'),compiler=require('@vue/compiler-sfc'),esbuild=require('esbuild')
  const filename=resolve('components/catalog/CatalogProductImage.vue')
  const {descriptor,errors}=compiler.parse(readFileSync(filename,'utf8'),{filename})
  assert.deepEqual(errors,[])
  const compiled=compiler.compileScript(descriptor,{id:'catalog-image-r2',inlineTemplate:true})
  const built=await esbuild.build({stdin:{contents:compiled.content,resolveDir:process.cwd(),loader:'ts',sourcefile:filename+'.ts'},
    bundle:true,write:false,platform:'node',format:'cjs',external:['vue'],alias:{'~':process.cwd()},loader:{'.jpg':'dataurl'}})
  const module={exports:{}}
  new Function('require','module','exports',built.outputFiles[0].text)(require,module,module.exports)
  const Component=module.exports.default
  const fallback='data:image/jpeg;base64,'+readFileSync(resolve('assets/images/layout/productImg.jpg')).toString('base64')

  // Real HTML elements are not proxied by Vue; model that same identity.
  const element=tag=>vue.markRaw({tag,parent:null,children:[],props:{},dataset:{},listeners:{},complete:false,naturalWidth:0,sourceWrites:[]})
  const remove=node=>{if(node.parent){const a=node.parent.children;a.splice(a.indexOf(node),1);node.parent=null}}
  const renderer=vue.createRenderer({
    createElement:element,createText:()=>element('#text'),createComment:()=>element('#comment'),setText(){},setElementText(){},
    insert(node,parent,anchor){remove(node);node.parent=parent;const i=anchor?parent.children.indexOf(anchor):-1;if(i<0)parent.children.push(node);else parent.children.splice(i,0,node)},
    remove,parentNode:node=>node.parent,nextSibling:node=>node.parent?.children[node.parent.children.indexOf(node)+1]||null,
    patchProp(node,key,previous,value){
      if(key==='onError'){node.listeners.error=value;return}
      node.props[key]=value
      if(key==='data-source')node.dataset.source=value
      if(key==='src'){
        node.sourceWrites.push(value)
        node.complete=!String(value).includes('pending')
        node.naturalWidth=node.complete&&!String(value).includes('broken')?300:0
      }
    }
  })
  function mount(initial){
    const root=element('root'),source=vue.ref(initial)
    const app=renderer.createApp({render:()=>vue.h(Component,{src:source.value,alt:'Product image'})})
    app.mount(root)
    return {app,source,img:()=>root.children.find(node=>node.tag==='img')}
  }
  const instance=mount('/mock/broken-before-mount.jpg')
  try{
    await vue.nextTick()
    const broken=instance.img()
    assert.equal(broken.props.src,fallback,'completed 404 before listener must use the real fallback without an error event')
    assert.equal(broken.dataset.source,'/mock/broken-before-mount.jpg')
    assert.equal(broken.props.alt,'Product image')
    assert.equal(broken.props.loading,'lazy')
    const lateError=broken.listeners.error
    instance.source.value='/mock/healthy.jpg';await vue.nextTick()
    const healthy=instance.img()
    assert.notEqual(healthy,broken,'different source must replace the keyed image')
    assert.equal(healthy.props.src,'/mock/healthy.jpg')
    lateError({currentTarget:broken});await vue.nextTick()
    assert.equal(healthy.props.src,'/mock/healthy.jpg','late error must not hide the replacement')

    instance.source.value='/mock/pending.jpg';await vue.nextTick()
    const pending=instance.img()
    assert.equal(pending.complete,false)
    assert.equal(pending.props.src,'/mock/pending.jpg','unloaded lazy image is not broken')
    pending.complete=true;pending.naturalWidth=0
    pending.listeners.error({currentTarget:pending});await vue.nextTick()
    assert.equal(pending.props.src,fallback,'normal post-mount error still recovers')
    const writes=pending.sourceWrites.length
    pending.complete=true;pending.naturalWidth=0
    pending.listeners.error({currentTarget:pending});await vue.nextTick()
    assert.equal(pending.sourceWrites.length,writes,'fallback error must not cause repeated source writes')

    instance.source.value='/mock/broken-cached.jpg';await vue.nextTick()
    assert.equal(instance.img().props.src,fallback,'replacement already complete with zero width must recover')
    instance.source.value='/mock/healthy-again.jpg';await vue.nextTick()
    assert.equal(instance.img().props.src,'/mock/healthy-again.jpg')
    instance.source.value='';await vue.nextTick()
    assert.equal(instance.img().props.src,fallback,'missing source retains existing fallback')
  }finally{instance.app.unmount()}
  for(const src of ['/mock/healthy-initial.jpg','/mock/pending-initial.jpg']){
    const control=mount(src)
    try{await vue.nextTick();assert.equal(control.img().props.src,src,'valid/pending initial image must not be replaced')}
    finally{control.app.unmount()}
  }
})
