import assert from 'node:assert/strict'
import { test } from 'node:test'
import http from 'node:http'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { build } from 'esbuild'
import { $fetch } from 'ofetch'
import { httpRequest, startNitroServer } from './helpers/http.mjs'
import { findChrome, launchBrowserSession } from './helpers/cdp-browser.mjs'

const compile = async path => {
  const result = await build({ entryPoints: [path], bundle: true, platform: 'node', format: 'esm', write: false })
  return import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64'))
}
const apiModule = await compile('api/shop/home-content.ts')
const { DEFAULT_API_TIMEOUT_MS, createApiDeadline } = await compile('config/api.ts')
const { createHomeContentGeneration } = await compile('utils/home-content-generation.ts')
const {
  fetchHomeActivity, fetchHomeBrands, fetchHomeSolutions, fetchHomeRecommendations, fetchHomeNews, fetchHomeCertificates,
  homeActivityIds, homeActivityTarget, homeRecommendationPageSize, homeNewsIds, safeHomeMedia,
} = apiModule
const product = (id, prefix = 'QA', price = 12345) => ({
  id, productName: prefix + ' product ' + id, productModel: 'MD-' + id, mainImgUrl: '/dev-api/mock-img/' + id + '.svg',
  productPrice: price, activityPrice: id % 2 ? 10000 : null, activityVo: { id: id === 3 ? 17 : 1 },
})
const fixture = (length, prefix, offset = 0) => Array.from({ length }, (_, index) => product(index + offset + 1, prefix))
const signal = new AbortController().signal

test('B2-02 old site API contract, site distinctions and read-only price values', async () => {
  const calls = []
  const api = {
    get: async (url, config) => {
      calls.push({ method: 'GET', url, config })
      return { code: 200, data: url.includes('activity') ? { activityName: 'Stock', description: 'Description', discount: 10, productVoList: [product(1), product(2)] } : [{ dictValue: '1', dictLabel: '/logo.svg', remark: 'https://example.test/cert' }] }
    },
    post: async (url, body, config) => {
      calls.push({ method: 'POST', url, body, config })
      if (url.includes('hospitalSolution')) return { code: 200, data: [{ solutionId: 1, solutionName: 'Ward', imgUrl: '/ward.jpg', categoryVoList: [{ categoryName: 'Beds' }], productVoList: [product(1)] }] }
      if (url.includes('/brand/')) return { code: 200, rows: Array.from({length: 15}, (_, i) => ({ id: i, name: 'Brand ' + i, logoUrl: '/logo.svg' })) }
      if (url.includes('/article/')) return { code: 200, rows: [{ articleId: 2, title: 'News', mainImgUrl: '/news.svg' }] }
      return { code: 200, total: 42, rows: fixture(24, 'Recommendation') }
    },
  }
  const main = { siteId: 0, device: 'pc' }, mx = { siteId: 1, device: 'mobile' }
  assert.deepEqual(homeActivityIds(0), [1,2,3,15])
  assert.deepEqual(homeActivityIds(1), [19,15])
  const stock = await fetchHomeActivity(api, mx, 19, signal)
  assert.equal(stock.products[0].activityPrice, 10000)
  assert.equal(stock.products[1].activityPrice, null)
  assert.deepEqual(homeActivityTarget(stock), {path:'/product',query:{pageFlag:'index',flag:'index',id:'1',titleName:'Stock',breadcrumbStr:'Stock'}})
  assert.deepEqual(homeActivityTarget({...stock,id:2}), {path:'/ce-product'})
  assert.deepEqual(homeActivityTarget({...stock,id:3}), {path:'/fda-product'})
  assert.equal((await fetchHomeSolutions(api, signal))[0].categories[0], 'Beds')
  assert.equal((await fetchHomeBrands(api, main, signal)).length, 12)
  assert.equal((await fetchHomeBrands(api, mx, signal)).length, 6)
  assert.equal((await fetchHomeRecommendations(api, main, 1, signal)).items.length, 10)
  assert.equal((await fetchHomeRecommendations(api, mx, 2, signal)).items.length, 20)
  assert.equal((await fetchHomeNews(api, mx, '2', signal))[0].title, 'News')
  assert.equal((await fetchHomeCertificates(api, 'index_join', signal))[0].image, '/logo.svg')
  assert.deepEqual(calls.map(c => [c.method,c.url,c.body ?? c.config.query ?? null]), [
    ['GET','/shop/pm/activity/list/productList',{id:19,exNation:'1'}],
    ['POST','/shop/pm/hospitalSolution/list',{}],
    ['POST','/shop/pm/brand/list',{type:1,pageNum:1,pageSize:12,status:'1',exNation:'0'}],
    ['POST','/shop/pm/brand/list',{type:1,pageNum:1,pageSize:6,status:'1',exNation:'1'}],
    ['POST','/shop/pm/product/list',{pageNum:1,pageSize:10,userId:'',exNation:'0'}],
    ['POST','/shop/pm/product/list',{pageNum:2,pageSize:20,userId:'',exNation:'1'}],
    ['POST','/shop/pm/article/list',{pageNum:1,pageSize:6,articleType:'2'}],
    ['GET','/system/dict/data/type/index_join',null],
  ])
  assert.equal(DEFAULT_API_TIMEOUT_MS, 60000)
  assert.equal(apiModule.HOME_CONTENT_TIMEOUT_MS, DEFAULT_API_TIMEOUT_MS)
  assert.ok(calls.every(c => c.config.fetchOptions.retry === 0 && c.config.fetchOptions.signal instanceof AbortSignal && !c.config.fetchOptions.signal.aborted && c.config.timeout === DEFAULT_API_TIMEOUT_MS))
  assert.equal(calls[0].config.withToken,true)
  assert.equal((await fetchHomeRecommendations(api, main, 2, signal, 20)).items.length, 20)
  assert.deepEqual(calls.at(-1).body,{pageNum:2,pageSize:20,userId:'',exNation:'0'})
  await fetchHomeRecommendations(api, mx, 2, signal, 50)
  assert.equal(calls.at(-1).body.pageSize,20)
  await fetchHomeRecommendations(api, main, 1, signal, 99)
  assert.equal(calls.at(-1).body.pageSize,10)
  assert.equal(calls[1].config.withToken,false)
  assert.deepEqual(homeNewsIds('pc'), ['2','1'])
  assert.deepEqual(homeNewsIds('mobile'), ['2'])
  assert.equal(homeRecommendationPageSize('pc'),10)
  for (const url of ['javascript:alert(1)','//attacker.test/file','/\\attacker.test/file','https://user:secret@example.test/']) assert.equal(safeHomeMedia(url),'')
})

test('B2-02 request cancellation rejects late responses across site/device and unmount', async () => {
  const generation = createHomeContentGeneration()
  const main = generation.start()
  const mx = generation.start()
  assert.equal(main.signal.aborted,true)
  assert.equal(main.current(),false)
  assert.equal(mx.current(),true)
  const mainAgain = generation.start()
  assert.equal(mx.signal.aborted,true)
  assert.equal(mx.current(),false)
  assert.equal(mainAgain.current(),true)
  generation.stop()
  assert.equal(mainAgain.current(),false)
})

const listen = async (handler, port = 0) => {
  const server = http.createServer(handler)
  await new Promise((resolve,reject) => {server.once('error',reject);server.listen(port,'127.0.0.1',resolve)})
  return { server, port:server.address().port, close:()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve)}) }
}
test('B2-02 actual ofetch 60s deadline closes a hung request, preserves siblings, and honors caller cancellation (scaled deadline)', {timeout:15000}, async (t) => {
  // Observe the actual configured deadline, then shorten only that timer for the
  // real socket-abort regression so the default suite does not wait a full minute.
  const nativeTimeout = AbortSignal.timeout.bind(AbortSignal)
  const observedDeadlines = []
  t.mock.method(AbortSignal, 'timeout', ms => {
    observedDeadlines.push(ms)
    return nativeTimeout(ms === 60000 ? 1500 : ms)
  })
  const hits = []
  const closed = new Set()
  const mock = await listen((req,res) => {
    const id = new URL(req.url,'http://127.0.0.1').searchParams.get('id')
    hits.push(id)
    res.on('close', () => closed.add(id))
    if (id === '2') { res.writeHead(200,{'Content-Type':'application/json'}); res.end(JSON.stringify({data:{activityName:'Sibling',productVoList:[]}})) }
    // Requests 1 and 3 deliberately never send a response.
  })
  const api = { get: (path,config) => $fetch(path,{baseURL:'http://127.0.0.1:'+mock.port,query:config.query,timeout:config.timeout,...config.fetchOptions}) }
  const scope = {siteId:0,device:'pc'}
  const parent = new AbortController(), caller = new AbortController()
  let timer
  try {
    const started=performance.now()
    const hung=assert.rejects(fetchHomeActivity(api,scope,1,parent.signal))
    const cancelled=assert.rejects(fetchHomeActivity(api,scope,3,caller.signal))
    timer=setTimeout(()=>caller.abort(),150)
    assert.equal((await fetchHomeActivity(api,scope,2,parent.signal)).title,'Sibling')
    await cancelled
    assert.ok(performance.now()-started < 1200,'caller abort must not wait for the scaled deadline')
    await hung
    const elapsed=performance.now()-started
    assert.ok(elapsed>=1300&&elapsed<4500,'scaled deadline elapsed: '+elapsed)
    assert.ok(observedDeadlines.filter(ms=>ms===60000).length >= 3,'configured deadline must be 60000ms')
    assert.equal(parent.signal.aborted,false,'one request deadline must not abort the section generation')
    // The transport should see both formerly open connections close.
    const closeDeadline=performance.now()+2000
    while ((!closed.has('1')||!closed.has('3')) && performance.now()<closeDeadline) await new Promise(r=>setTimeout(r,20))
    assert.ok(closed.has('1')&&closed.has('3'),'hung and cancelled sockets must close')
    assert.deepEqual(hits.sort(),['1','2','3'],'no retry or duplicate request')
  } finally { clearTimeout(timer); parent.abort(); caller.abort(); await mock.close() }
})

test('B2-02 recommendation response after 5s still succeeds under the 60s request deadline', {timeout:15000}, async () => {
  const hits = []
  const mock = await listen((req,res) => {
    hits.push(req.url)
    res.writeHead(200,{'Content-Type':'application/json'})
    res.flushHeaders()
    const timer=setTimeout(()=>res.end(JSON.stringify({code:200,total:1,rows:[product(7,'Slow recommendation')]})),5300)
    res.on('close',()=>clearTimeout(timer))
  })
  const api = { post:(path,body,config) => $fetch(path,{baseURL:'http://127.0.0.1:'+mock.port,method:'POST',body,timeout:config.timeout,...config.fetchOptions,signal:createApiDeadline(config.timeout,config.fetchOptions.signal)}) }
  const parent = new AbortController()
  try {
    const started=performance.now()
    const result=await fetchHomeRecommendations(api,{siteId:0,device:'pc'},1,parent.signal)
    assert.ok(performance.now()-started>=5000)
    assert.equal(result.total,1)
    assert.equal(result.items[0].name,'Slow recommendation product 7')
    assert.equal(parent.signal.aborted,false)
    assert.deepEqual(hits,['/shop/pm/product/list'])
  } finally { parent.abort(); await mock.close() }
})

const startMock = async () => {
  const calls = []
  const control = { failBrand: false, delay: 0, failPageOnce: false }
  const mock = await listen(async (req,res) => {
    const u = new URL(req.url,'http://127.0.0.1')
    if (u.pathname.startsWith('/mock-img/')) {
      res.writeHead(200,{'Content-Type':'image/svg+xml'})
      return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="220"><rect width="400" height="220" fill="#d8e9e0"/><rect x="110" y="43" width="180" height="134" rx="14" fill="#8ab5a1"/><text x="200" y="115" font-size="17" fill="#163d26" text-anchor="middle">QA Mock Image</text></svg>')
    }
    let body = ''
    for await (const chunk of req) body += chunk
    const params = req.method === 'POST' ? JSON.parse(body || '{}') : Object.fromEntries(u.searchParams)
    const path = u.pathname, site = params.exNation === '1' ? 'MX' : 'Main'
    calls.push({path,method:req.method,params})
    const send = (data, status = 200) => {
      if (res.destroyed) return
      res.writeHead(status,{'Content-Type':'application/json'})
      res.end(JSON.stringify({code:status,...data}))
    }
    if (path.endsWith('/ProductTypeTree')) return send({data:[{id:1,label:'Medical Imaging',langCode:'medical-imaging'}]})
    if (path.endsWith('/articleCategory/listTree')) return send({data:[{id:1,label:'Hospital Projects'},{id:2,label:'Medical News'}]})
    if (path.endsWith('/banner/list')) return send({data:[{id:1,imgUrl:'/dev-api/mock-img/banner.svg',url:'/about-medwish'}]})
    if (path.endsWith('/rates/getLatest')) return send({data:{exchangeRate:21.5}})
    if (control.delay) await new Promise(resolve=>setTimeout(resolve,control.delay))
    if (path.endsWith('/activity/list/productList')) return send({data:{activityName:site+' Activity '+params.id,description:'QA Activity',discount:10,productVoList:fixture(7,site)}})
    if (path.endsWith('/hospitalSolution/list')) return send({data:Array.from({length:8},(_,i)=>({solutionId:i+1,solutionName:'Hospital Solution '+(i+1),imgUrl:'/dev-api/mock-img/solution.svg',categoryVoList:[{categoryName:'Equipment'},{categoryName:'Medical Devices'}],productVoList:fixture(3,'Solution')}))})
    if (path.endsWith('/brand/list')) return control.failBrand ? send({},500) : send({rows:Array.from({length:params.pageSize},(_,i)=>({id:i+1,name:site+' Brand '+(i+1),logoUrl:'/dev-api/mock-img/brand.svg'}))})
    if (path.endsWith('/product/list')) {
      if (control.failPageOnce && params.pageNum === 2) { control.failPageOnce=false; return send({},500) }
      const offset=(params.pageNum-1)*params.pageSize
      return send({total:45,rows:fixture(Math.min(params.pageSize,Math.max(0,45-offset)),site,offset)})
    }
    if (path.endsWith('/article/list')) return send({rows:Array.from({length:params.pageSize},(_,i)=>({articleId:i+1,title:'News '+params.articleType+' '+(i+1),mainImgUrl:'/dev-api/mock-img/news.svg'}))})
    if (path.includes('/system/dict/data/type/')) return send({data:Array.from({length:path.endsWith('index_join_sp')?1:4},(_,i)=>({dictValue:String(i+1),dictLabel:'/dev-api/mock-img/certificate-'+i+'.svg',remark:''}))})
    return send({data:[]})
  })
  return {...mock,calls,control}
}

test('B2-02 raw SSR never waits for below-fold APIs', {timeout:30000}, async () => {
  const mock = await startMock()
  let nitro
  try {
    nitro = await startNitroServer({NUXT_API_INTERNAL_BASE:'http://127.0.0.1:'+mock.port,NUXT_PUBLIC_SITE_ENV:'prod',NUXT_MX_HOSTS:'mx.medwish.test'})
    mock.control.delay=1200
    for (const [host,path] of [['www.medwish.com','/'],['www.medwish.com','/mx/'],['mx.medwish.test','/']]) {
      const raw = await httpRequest(nitro.port,path,{host})
      assert.equal(raw.status,200)
      assert.match(raw.body,/data-testid="home-below-fold"/)
      assert.equal(mock.calls.filter(c=>/activity\/list|hospitalSolution|\/brand\/list|\/product\/list|\/article\/list|dict\/data/.test(c.path)).length,0)
    }
  } finally {
    try { await nitro?.stop() } finally { await mock.close() }
  }
})

test('B2-02 production Chrome: six entries, legacy order, counts, prices and deferred navigation', {timeout:120000}, async () => {
  const mock = await startMock()
  let nitro, proxy, browser, primaryError
  const evidence = []
  let stage = 'startup'
  const screenshotDir = process.env.HOME_CONTENT_SCREENSHOTS
  try {
    nitro = await startNitroServer({NUXT_API_INTERNAL_BASE:'http://127.0.0.1:'+mock.port,NUXT_PUBLIC_SITE_ENV:'prod',NUXT_MX_HOSTS:'mx.medwish.test'})
    proxy = await listen((req,res)=>{
      if(process.env.HOME_CONTENT_DIAG) console.log('PROXY',req.method,req.url.slice(0,180))
      const api = req.url.startsWith('/dev-api/')
      const upstream = http.request({host:'127.0.0.1',port:api?mock.port:nitro.port,path:api?req.url.slice(8):req.url,method:req.method,agent:false,headers:{...req.headers,connection:'close'}},r=>{
        if(process.env.HOME_CONTENT_DIAG) console.log('RESPONSE',r.statusCode,req.url.slice(0,120))
        res.writeHead(r.statusCode,r.headers);r.pipe(res)
      })
      upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end()})
      req.pipe(upstream)
      res.on('close',()=>{if(!res.writableEnded)upstream.destroy()})
    }, 80)
    assert.ok(findChrome(),'Chrome required for homepage browser proof')
    browser=await launchBrowserSession(findChrome(),['EXCLUDE 127.0.0.1', 'MAP * ~NOTFOUND'],['--force-device-scale-factor=1','--no-proxy-server','--disable-features=HttpsUpgrades'])
    if(process.env.HOME_CONTENT_DIAG){
      await browser.send('Network.enable')
      browser.onEvent('Network.loadingFailed',e=>console.log('FAILED',e.errorText,e.type))
      browser.onEvent('Page.frameNavigated',e=>console.log('FRAME',e.frame.url))
    }
    const navigateHome = async url => {
      const [, result] = await Promise.all([browser.waitForNextLoad(), browser.send('Page.navigate', {url})])
      assert.ok(!result.errorText, 'Home navigation failed: ' + (result.errorText || ''))
      await browser.waitOrThrow(() => browser.evalInPage('Boolean(document.querySelector("#__nuxt")?.__vue_app__) && window.__domContentLoadedCount >= 1'), 'home app mounted')
      await browser.waitTwoFrames()
    }
    if(screenshotDir) mkdirSync(screenshotDir,{recursive:true})
    const read = `(() => {
      const app=window.useNuxtApp?.()??document.querySelector('#__nuxt')?.__vue_app__?.$nuxt;
      if(!app||app.isHydrating!==false)return null;
      const below=document.querySelector('[data-testid="home-below-fold"]');if(!below)return null;
      return {sections:[...below.querySelectorAll('section[data-testid]')].map(x=>x.dataset.testid),
        products:below.querySelectorAll('.recommendation-card').length, brands:below.querySelectorAll('.brand-grid button').length,
        solutions:below.querySelectorAll('.solution-card').length, newsCards:below.querySelectorAll('.news-card').length, price:below.querySelector('.product-prices strong')?.textContent,
        firstProduct:below.querySelector('.product-name')?.textContent,
        width:document.documentElement.clientWidth, scrollWidth:document.documentElement.scrollWidth,
        rem:getComputedStyle(document.documentElement).fontSize, canonical:document.querySelector('link[rel=canonical]')?.href};
    })()`
    for(const device of ['pc','mobile']){
      const mobile=device==='mobile'
      await browser.send('Emulation.setDeviceMetricsOverride',{width:mobile?375:1440,height:mobile?812:900,deviceScaleFactor:1,mobile})
      await browser.send('Emulation.setUserAgentOverride',{userAgent:mobile?'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/122.0.0.0 Safari/537.36'})
      for(const [label,host,path,mx] of [['Main','www.medwish.com','/',false],['MX-path','www.medwish.com','/mx/',true],['MX-host','mx.medwish.test','/',true]]){
        const before=mx?['home-activity-19','home-solutions','home-brands','home-activity-15']:['home-solutions','home-brands','home-activity-1','home-activity-2','home-activity-3','home-activity-15']
        const expected=mobile?[...before,'home-news-2','home-recommendations']:[...before,'home-recommendations','home-news-2','home-news-1']
        const mark=mock.calls.length
        stage = label + ' ' + device + ' navigate'
        await navigateHome(`http://${host}:${proxy.port}${path}`)
        stage = label + ' ' + device + ' module checks'
        const s=await browser.waitOrThrow(async()=>{
          const x=await browser.evalInPage(read)
          return x&&x.products===(mobile?20:10)&&x.brands===(mobile?6:12)&&x.solutions===8&&JSON.stringify(x.sections)===JSON.stringify(expected)&&x.newsCards===(mobile?6:16)?x:null
        },label+' '+device+' modules')
        assert.deepEqual(s.sections,expected,label+' '+device+' order')
        assert.ok(s.firstProduct.startsWith(mx?'MX':'Main'))
        assert.equal(s.scrollWidth,s.width,label+' '+device+' overflow')
        assert.equal(s.canonical,mx?'https://www.medwish.com/mx/':'https://www.medwish.com/')
        if(mobile)assert.equal(s.rem,'50px')
        const requestSlice=mock.calls.slice(mark)
        assert.deepEqual(requestSlice.filter(c=>c.path.endsWith('/activity/list/productList')).map(c=>Number(c.params.id)).sort((a,b)=>a-b),mx?[15,19]:[1,2,3,15])
        assert.ok(requestSlice.filter(c=>c.path.endsWith('/product/list')).every(c=>c.params.exNation===(mx?'1':'0')&&c.params.pageSize===(mobile?20:10)))
        assert.equal(requestSlice.filter(c=>c.path.endsWith('/articleCategory/listTree')).length,1)
        // Wait for client currency rate; the legacy display is $100.00 / Mex$2,150.00.
        const price=await browser.waitOrThrow(async()=>{
          const x=await browser.evalInPage(read);return x?.price===(mx?'Mex$2,150.00':'$100.00')?x.price:null
        },label+' '+device+' price')
        const visual=await browser.waitOrThrow(()=>browser.evalInPage(`(() => {
          const activity=document.querySelector('.activity-section:not(.compact-activity)');
          const brand=document.querySelector('.brands .section-heading');
          const brandCard=document.querySelector('.brand-grid button');
          const brandImage=brandCard?.querySelector('img');
          const partners=document.querySelector('.partners');
          const supplier=document.querySelector('.supplier');
          if(!activity||!brand||!brandCard||!brandImage||!partners?.querySelector('.certificates button')||!supplier)return null;
          const activityPrice=getComputedStyle(activity.querySelector('.activity-price'));
          const partnerCards=[...partners.querySelectorAll('.partner-block')].map(x=>x.getBoundingClientRect());
          const compact=document.querySelector('.compact-activity .section-heading');
          const pagination=document.querySelector('.recommendation-pagination');
          const pageButton=pagination?.querySelector('[aria-current="page"]');
          const supplierButton=supplier.querySelector('button');
          const rect=el=>{const r=el.getBoundingClientRect();return {width:r.width,height:r.height,left:r.left}};
          return {activityPrice:activityPrice.color,activityWeight:activityPrice.fontWeight,
            activitySize:activityPrice.fontSize,activityAlignment:activityPrice.textAlign,
            activityWidth:activity.querySelector('.activity-card').getBoundingClientRect().width,
            activityArrows:activity.querySelectorAll('.slide-control').length,
            brandTitle:getComputedStyle(brand.querySelector('.section-title')).color,
            brandDesc:getComputedStyle(brand.querySelector('.section-description')).color,
            brandStripe:getComputedStyle(brand,'::before').width,brandStripeDisplay:getComputedStyle(brand,'::before').display,
            brandBackground:getComputedStyle(document.querySelector('.brands')).backgroundImage,
            brandCard:rect(brandCard),brandImage:rect(brandImage),brandPadding:getComputedStyle(brandCard).padding,
            brandGap:getComputedStyle(brandCard).marginTop,
            compact:compact&&{heading:rect(compact),titleSize:getComputedStyle(compact.querySelector('.section-title')).fontSize,
              titleLine:getComputedStyle(compact.querySelector('.section-title')).lineHeight,title:rect(compact.querySelector('.section-title')),
              moreLabel:getComputedStyle(compact.querySelector('.section-more-label')).display,more:rect(compact.querySelector('.section-more'))},
            pagination:pageButton&&{page:rect(pageButton),radius:getComputedStyle(pageButton).borderRadius,
              activeColor:getComputedStyle(pageButton).color,activeBg:getComputedStyle(pageButton).backgroundColor,
              prevBg:getComputedStyle(pagination.querySelector('[aria-label="Previous page"]')).backgroundColor,
              jump:rect(pagination.querySelector('input')),size:rect(pagination.querySelector('select'))},
            activityIcon:!!activity.querySelector('.activity-heading-icon'),certArrows:partners.querySelectorAll('.partner-arrow').length,
            partnersOnSameRow:Math.abs(partnerCards[0].top-partnerCards[1].top)<1,
            supplierBg:getComputedStyle(supplier).backgroundColor,supplierDirection:getComputedStyle(supplier).flexDirection,
            supplierRadius:getComputedStyle(supplierButton).borderRadius,supplierBox:rect(supplier),supplierButton:rect(supplierButton),
            supplierMarginBottom:getComputedStyle(supplier).marginBottom};
        })()`),'legacy visual details')
        assert.equal(visual.activityPrice,'rgb(248, 99, 57)')
        assert.equal(visual.activityWeight,'700')
        assert.equal(visual.activityAlignment,'left')
        assert.equal(visual.activitySize,mobile?'15px':'24px')
        assert.equal(visual.brandTitle,'rgb(0, 0, 0)')
        assert.equal(visual.brandDesc,'rgb(0, 128, 22)')
        assert.equal(visual.brandBackground,'none')
        assert.equal(visual.brandStripeDisplay,mobile?'none':'block')
        assert.equal(visual.brandPadding,'0px 0px 3px')
        assert.equal(visual.brandGap,'10px')
        assert.ok(Math.abs(visual.brandCard.width-visual.brandImage.width)<1)
        assert.ok(Math.abs(visual.brandCard.height-visual.brandImage.height-3)<1)
        if(!mobile) assert.equal(visual.brandStripe,'5px')
        assert.equal(visual.activityIcon,true)
        assert.equal(visual.activityArrows,2)
        assert.equal(visual.certArrows,2)
        assert.equal(visual.partnersOnSameRow,true)
        assert.equal(visual.supplierBg,'rgb(232, 245, 233)')
        assert.equal(visual.supplierDirection,mobile?'column':'row')
        assert.equal(visual.supplierRadius,'20px')
        if(mobile) {
          assert.ok(Math.abs(visual.activityWidth-80)<1)
          assert.ok(Math.abs(visual.supplierBox.width-s.width)<1)
          assert.ok(Math.abs(visual.supplierBox.left)<1)
          assert.ok(Math.abs(visual.supplierButton.left-20)<1)
          assert.ok(visual.supplierButton.width>145 && visual.supplierButton.width<170)
          assert.equal(visual.supplierMarginBottom,'0px')
          if(!mx) {
            assert.equal(visual.compact.titleSize,'13px')
            assert.equal(visual.compact.titleLine,'18px')
            assert.equal(visual.compact.title.height,18)
            assert.equal(visual.compact.heading.height,54)
            assert.equal(visual.compact.moreLabel,'none')
            assert.equal(visual.compact.more.width,14)
          }
        } else {
          assert.equal(visual.pagination.page.height,40)
          assert.equal(visual.pagination.page.width,40)
          assert.equal(visual.pagination.radius,'8px')
          assert.equal(visual.pagination.activeColor,'rgb(0, 0, 0)')
          assert.equal(visual.pagination.activeBg,'rgb(221, 221, 221)')
          assert.equal(visual.pagination.prevBg,'rgb(245, 247, 250)')
          assert.equal(visual.pagination.jump.width,84)
          assert.equal(visual.pagination.jump.height,40)
          assert.equal(visual.pagination.size.width,128)
          assert.equal(visual.pagination.size.height,42)
        }
        evidence.push({label,device,...s,price,visual})
        if(screenshotDir){
          await browser.evalInPage("document.querySelector('[data-testid=home-solutions]').scrollIntoView({block:'start'});true")
          await browser.waitTwoFrames()
          const shot=await browser.send('Page.captureScreenshot',{format:'png',fromSurface:true})
          writeFileSync(join(screenshotDir,label+'-'+device+'.png'),Buffer.from(shot.data,'base64'))
        }
        if(label==='Main'&&!mobile){
          stage='PC pagination complete control, failure/retry, size and jump'
          const pag=()=>browser.evalInPage(`(() => ({active:document.querySelector('.recommendation-pagination [aria-current=page]')?.textContent, total:document.querySelector('.pagination-total')?.textContent, size:document.querySelector('.recommendation-pagination select')?.value, names:[...document.querySelectorAll('.product-name')].map(x=>x.textContent)}))()`)
          const beforePage=await pag()
          assert.equal(beforePage.total,'Total 45');assert.equal(beforePage.active,'1');assert.equal(beforePage.size,'10')
          mock.control.failPageOnce=true
          await browser.evalInPage(`document.querySelector('[aria-label="Next page"]').click();true`)
          await browser.waitOrThrow(()=>browser.evalInPage('!!document.querySelector(".page-message.retry")'),'failed next page retry')
          assert.deepEqual(await pag(),beforePage)
          await browser.evalInPage('document.querySelector(".page-message.retry").click();true')
          await browser.waitOrThrow(async()=> (await pag()).active==='2','retry loads page 2')
          await browser.evalInPage(`document.querySelector('[aria-label="Previous page"]').click();true`)
          await browser.waitOrThrow(async()=> (await pag()).active==='1','previous page')
          await browser.evalInPage(`(() => {const el=document.querySelector('[aria-label="Products per page"]');el.value='20';el.dispatchEvent(new Event('change',{bubbles:true}));return true})()`)
          await browser.waitOrThrow(async()=> {const x=await pag();return x.size==='20'&&x.names.length===20},'page size changes backend request')
          await browser.evalInPage(`(() => {const el=document.querySelector('[aria-label="Go to page"]');el.value='3';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));return true})()`)
          await browser.waitOrThrow(async()=> {const x=await pag();return x.active==='3'&&x.names.length===5},'go to last page')
          const reqs=mock.calls.filter(c=>c.path.endsWith('/product/list')).slice(-5).map(c=>[c.params.pageNum,c.params.pageSize])
          assert.deepEqual(reqs,[[2,10],[2,10],[1,10],[1,20],[3,20]])
        }
        if(label==='Main'&&mobile){
          stage='H5 certification carousel'
          await browser.evalInPage(`document.querySelector('.partner-block:nth-child(2) .partner-arrow.next').click();true`)
          await browser.waitOrThrow(()=>browser.evalInPage(`document.querySelector('.partner-images.certificates').scrollLeft>10`),'certificate next slide')
        }
      }
    }
    // Independent section failure must not suppress the recommendation or solutions.
    stage='brand failure'
    mock.control.failBrand=true
    await navigateHome(`http://www.medwish.com:${proxy.port}/`)
    await browser.waitOrThrow(async()=>{
      const x=await browser.evalInPage(read);return x?.products===20&&x.solutions===8?x:null
    },'brand failure leaves other sections')
    assert.equal((await browser.evalInPage(read)).brands,0)
    // Real CDP single click on an unimplemented solution target: one deferred hook, no navigation.
    stage='deferred solution click'
    await browser.evalInPage(`(() => {
      const app=window.useNuxtApp?.()??document.querySelector('#__nuxt').__vue_app__.$nuxt;
      window.__homeDeferred=[];app.hook('shop:deferred',payload=>window.__homeDeferred.push(payload));
      const button=document.querySelector('.solution-card');button.scrollIntoView({block:'center'});
      return true;
    })()`)
    await browser.waitTwoFrames()
    const point=await browser.evalInPage(`(() => {const r=document.querySelector('.solution-card').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`)
    const hit=await browser.evalInPage(`Boolean(document.elementFromPoint(${point.x},${point.y})?.closest('.solution-card'))`)
    assert.equal(hit,true)
    const originalTime=await browser.readTimeOrigin()
    await browser.send('Input.dispatchMouseEvent',{type:'mousePressed',x:point.x,y:point.y,button:'left',clickCount:1})
    await browser.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:point.x,y:point.y,button:'left',clickCount:1})
    const deferred=await browser.waitOrThrow(()=>browser.evalInPage('window.__homeDeferred.length===1?window.__homeDeferred[0]:null'),'single solution deferred hook')
    assert.equal(deferred.path,'/product-solution')
    assert.equal(deferred.query.id,'1')
    assert.equal(await browser.evalInPage('location.pathname'),'/')
    assert.equal(await browser.readTimeOrigin(),originalTime)
    // Same-document switch while new responses are delayed: do not show old Main prices or cards under MX.
    stage='same-document switch'
    mock.control.failBrand=false
    mock.control.delay=400
    await browser.evalInPage(`(() => {
      const app=window.useNuxtApp?.()??document.querySelector('#__nuxt').__vue_app__.$nuxt;
      window.__homeSwitchSamples=[];
      window.__homeSwitchTimer=setInterval(()=>{
        const root=document.querySelector('[data-testid="home-above-fold"]');
        const product=document.querySelector('.product-name');
        if(root?.dataset.siteCode==='mx')window.__homeSwitchSamples.push(product?.textContent??null);
      },20);
      window.__homeSwitchPromise=app.$router.push('/mx/');return true;
    })()`)
    await browser.waitOrThrow(async()=>{
      const x=await browser.evalInPage(read);return x?.firstProduct?.startsWith('MX')&&x.brands===6?x:null
    },'MX new data after same-document switch')
    const samples=await browser.evalInPage('clearInterval(window.__homeSwitchTimer);window.__homeSwitchSamples')
    assert.ok(samples.length>0&&samples.every(x=>x===null||x.startsWith('MX')),'old Main merchandise must not render under MX')
    assert.equal(await browser.readTimeOrigin(),originalTime)
    assert.deepEqual(browser.consoleErrors,[])
    if(screenshotDir) writeFileSync(join(screenshotDir,'browser-results.json'),JSON.stringify(evidence,null,2))
  } catch (error) {
    primaryError = error
    error.message = `[${stage}] ${error.message}`
    throw error
  } finally {
    const cleanup = await Promise.allSettled([browser?.close(), proxy?.close(), nitro?.stop(), mock.close()])
    const errors = cleanup.filter(result => result.status === 'rejected').map(result => result.reason)
    if (errors.length) {
      if (primaryError) primaryError.message += ' [cleanup: ' + errors.map(String).join('; ') + ']'
      else throw new AggregateError(errors, 'B2-02 browser cleanup failed')
    }
  }
})
