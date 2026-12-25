import test from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { buildTsModules } from './helpers/build-ts.mjs'

const cacheDir = await buildTsModules()
const {
  isPageRequestPath,
  isPrivatePath,
  normalizeHost,
  parseMxHosts,
  assertDevMxHosts,
  assertMxHostConfig,
  normalizeSiteEnvironment,
  pickCanonicalSearch,
  resolvePageSeoTitle,
  resolveSiteContext,
  resolveClientSiteContext,
  resolveSiteLogicalPath,
  stripBasePath
} = await import(pathToFileURL(join(cacheDir, 'site.mjs')).href)

test('isPageRequestPath: 裸根路径 /api、/dev-api、/_nuxt 及其子路径均非页面请求', () => {
  for (const path of [
    '/_nuxt', '/_nuxt/', '/_nuxt/entry.js',
    '/api', '/api/', '/api/health',
    '/dev-api', '/dev-api/', '/dev-api/shop/pm/productType/44',
    '/favicon.ico', '/robots.txt', '/sitemap.xml', '/images/logo.png',
    '/__nuxt_error?url=/', '/__nuxt_island/component'
  ]) {
    assert.equal(isPageRequestPath(path), false, `${path} must not be a page request`)
  }
  for (const path of ['/', '/mx', '/mx/', '/mx/product/123', '/ssr-test', '/product/foo.bar-baz/qux']) {
    assert.equal(isPageRequestPath(path), true, `${path} must be a page request`)
  }
})

test('normalizeHost: 端口、大写、尾部点与 IPv6 规范化', () => {
  assert.equal(normalizeHost('WWW.Medwish.COM:443'), 'www.medwish.com')
  assert.equal(normalizeHost('  MX.Medwish.Test.  '), 'mx.medwish.test')
  assert.equal(normalizeHost('[::1]:3000'), '[::1]')
  assert.equal(normalizeHost(undefined), '')
})

test('parseMxHosts + assertDevMxHosts: dev 环境拒绝非本地域名，staging/prod 允许正式域名', () => {
  assert.deepEqual(parseMxHosts('MX.Medwish.test:443, mx.localhost.'), ['mx.medwish.test', 'mx.localhost'])
  assert.deepEqual(parseMxHosts('["mx.medwish.com", "MX.medwish.com"]'), ['mx.medwish.com'])
  assert.deepEqual(parseMxHosts(''), [])
  assert.throws(() => parseMxHosts('{"bad":1}'), /Invalid NUXT_MX_HOSTS/)
  assert.throws(() => parseMxHosts('[123]'), /expected string/)

  assert.throws(() => assertDevMxHosts(['mx.medwish.com'], 'dev'), /only allows localhost/)
  assert.doesNotThrow(() => assertDevMxHosts(['mx.medwish.test', 'mx.localhost', 'localhost'], 'dev'))
  assert.doesNotThrow(() => assertDevMxHosts(['mx.medwish.com'], 'staging'))
  assert.doesNotThrow(() => assertDevMxHosts(['mx.medwish.com'], 'prod'))
})

test('M3.4.1 assertMxHostConfig: 全环境拒绝 MX Host 与主站白名单冲突及非法配置，放行独立域名', () => {
  for (const environment of ['dev', 'staging', 'prod']) {
    // dev 环境先触发本地域名限制，staging/prod 触发主站冲突，均拒绝启动
    const envMainHost = { dev: 'localhost', staging: 'staging.medwish.com', prod: 'www.medwish.com' }[environment]
    assert.throws(
      () => assertMxHostConfig({ environment, mxAllowedHosts: [envMainHost] }),
      /NUXT_MX_HOSTS/
    )
    // 即使 staging 环境误配 prod 主站域名，同样拒绝启动（跨环境主站域名保护）
    assert.throws(
      () => assertMxHostConfig({ environment, mxAllowedHosts: ['www.medwish.com'] }),
      /NUXT_MX_HOSTS/
    )
    assert.throws(
      () => assertMxHostConfig({ environment, mxAllowedHosts: ['medwish.com'] }),
      /NUXT_MX_HOSTS/
    )
    // 规范化后冲突（大小写、端口、尾部点）
    assert.throws(
      () => assertMxHostConfig({ environment, mxAllowedHosts: ['WWW.Medwish.COM:443'] }),
      /NUXT_MX_HOSTS/
    )
    // 通配符配置在格式校验阶段统一拒绝（与运行时不支持通配符匹配保持一致）
    for (const wildcardHost of ['*', '*.medwish.com', '*medwish.com', '*.mx.medwish.com', '*.medwish.com.']) {
      assert.throws(
        () => assertMxHostConfig({ environment, mxAllowedHosts: [wildcardHost] }),
        /wildcards are not supported/,
        `${environment} must reject wildcard ${wildcardHost}`
      )
    }
    // 空配置合法（未启用 MX 独立域名，仅使用主站 /mx 子路径）
    assert.doesNotThrow(() => assertMxHostConfig({ environment, mxAllowedHosts: [] }))
    assert.throws(
      () => assertMxHostConfig({ environment, mxAllowedHosts: ['https://mx.medwish.com'] }),
      /Invalid NUXT_MX_HOSTS/
    )
    // 合法 MX 独立域名不冲突
    assert.doesNotThrow(() =>
      assertMxHostConfig({ environment: environment === 'dev' ? 'dev' : environment, mxAllowedHosts: environment === 'dev' ? ['mx.localhost'] : ['mx.medwish.com', 'mexico.medwish.mx'] })
    )
  }
  // 主站白名单若被传入通配符（防御性校验），同样拒绝
  assert.throws(
    () => assertMxHostConfig({ environment: 'prod', mainAllowedHosts: ['*.medwish.com'], mxAllowedHosts: ['mx.medwish.com'] }),
    /wildcards are not supported/
  )
  // dev 环境仍拒绝非本地域名
  assert.throws(
    () => assertMxHostConfig({ environment: 'dev', mxAllowedHosts: ['mx.medwish.com'] }),
    /only allows localhost/
  )
})

test('M3.4.2 parseMxHosts + resolveSiteContext: 通过校验的精确 MX Host（含大小写/端口/尾点规范化）在运行时必定命中', () => {
  const rawVariants = [
    'MX.Medwish.COM:443',
    'mx.medwish.com.',
    ' mexico.medwish.mx '
  ]
  const parsed = parseMxHosts(rawVariants)
  assert.deepEqual(parsed, ['mx.medwish.com', 'mexico.medwish.mx'])
  assert.doesNotThrow(() => assertMxHostConfig({ environment: 'prod', mxAllowedHosts: rawVariants }))

  for (const requestHost of ['mx.medwish.com', 'MX.MEDWISH.COM', 'mx.medwish.com:443', 'mx.medwish.com.', 'mexico.medwish.mx']) {
    const ctx = resolveSiteContext({
      environment: 'prod',
      canonicalOrigin: 'https://www.medwish.com',
      extraMxHosts: parsed,
      host: requestHost,
      url: '/'
    })
    assert.equal(ctx.siteCode, 'mx', `${requestHost} must resolve to mx`)
    assert.equal(ctx.matchedBy, 'mx-host', `${requestHost} must match by mx-host`)
    assert.equal(ctx.requestBasePath, '')
    assert.equal(ctx.isTrustedHost, true)
  }
})

test('M3.4.1 resolveSiteContext: 主站 Host、MX 子路径、MX 独立域名与未知 Host /mx 识别边界', () => {
  const base = { environment: 'prod', canonicalOrigin: 'https://www.medwish.com', extraMxHosts: ['mx.medwish.com'] }

  // 1. 正常主站 Host
  const main = resolveSiteContext({ ...base, host: 'www.medwish.com', url: '/product-solution' })
  assert.equal(main.siteCode, 'main')
  assert.equal(main.matchedBy, 'main-host')
  assert.equal(main.requestBasePath, '')
  assert.equal(main.isTrustedHost, true)
  assert.equal(main.canonicalUrl, 'https://www.medwish.com/product-solution')

  // 2. 合法 MX 子路径（主站 Host + /mx/*）
  const mxSubPath = resolveSiteContext({ ...base, host: 'www.medwish.com', url: '/mx/product-solution' })
  assert.equal(mxSubPath.siteCode, 'mx')
  assert.equal(mxSubPath.matchedBy, 'mx-path')
  assert.equal(mxSubPath.requestBasePath, '/mx')
  assert.equal(mxSubPath.logicalPath, '/product-solution')
  assert.equal(mxSubPath.isTrustedHost, true)
  assert.equal(mxSubPath.canonicalUrl, 'https://www.medwish.com/mx/product-solution')

  // 3. 合法 MX 独立域名（含 /mx 物理路径时仍按 MX 独立域名处理）
  const mxDomain = resolveSiteContext({ ...base, host: 'mx.medwish.com', url: '/product-solution' })
  assert.equal(mxDomain.siteCode, 'mx')
  assert.equal(mxDomain.matchedBy, 'mx-host')
  assert.equal(mxDomain.requestBasePath, '')
  assert.equal(mxDomain.isTrustedHost, true)
  assert.equal(mxDomain.canonicalUrl, 'https://www.medwish.com/mx/product-solution')

  // 4. 未知 Host 请求 /mx：标记为不可信 Host，robots 为 noindex（Canonical 输出由 useSiteSeo 按 isTrustedHost 抑制）
  const unknownMx = resolveSiteContext({ ...base, host: 'unknown.example.com', url: '/mx/product-solution' })
  assert.equal(unknownMx.siteCode, 'mx')
  assert.equal(unknownMx.matchedBy, 'mx-path')
  assert.equal(unknownMx.isTrustedHost, false)
  assert.equal(unknownMx.robotsDirective, 'noindex, nofollow')
})

test('normalizeSiteEnvironment: 合法值原样返回，空值按 NODE_ENV 回退，非法值抛错', () => {
  assert.equal(normalizeSiteEnvironment('prod', 'dev'), 'prod')
  assert.equal(normalizeSiteEnvironment('staging', 'prod'), 'staging')
  assert.equal(normalizeSiteEnvironment('dev', 'prod'), 'dev')
  assert.equal(normalizeSiteEnvironment('', 'prod'), 'prod')
  assert.equal(normalizeSiteEnvironment(undefined, 'staging'), 'staging')
  assert.equal(normalizeSiteEnvironment(null, 'dev'), 'dev')
  assert.throws(() => normalizeSiteEnvironment('production', 'prod'), /NUXT_PUBLIC_SITE_ENV must be/)
})

test('站点识别：主站、MX 子路径、MX 独立域名、未知 Host、staging Host 边界', () => {
  const base = { canonicalOrigin: 'https://www.medwish.com', environment: 'prod', extraMxHosts: ['mx.medwish.test'] }
  const mainHome = resolveSiteContext({ ...base, host: 'www.medwish.com', url: '/' })
  assert.equal(mainHome.siteCode, 'main')
  assert.equal(mainHome.matchedBy, 'main-host')
  assert.equal(mainHome.requestBasePath, '')
  assert.equal(mainHome.canonicalUrl, 'https://www.medwish.com/')
  assert.equal(mainHome.robotsDirective, undefined)

  const mxPath = resolveSiteContext({ ...base, host: 'www.medwish.com', url: '/mx/product/123?id=9&utm_source=ad' })
  assert.equal(mxPath.siteCode, 'mx')
  assert.equal(mxPath.matchedBy, 'mx-path')
  assert.equal(mxPath.requestBasePath, '/mx')
  assert.equal(mxPath.logicalPath, '/product/123')
  assert.equal(mxPath.canonicalUrl, 'https://www.medwish.com/mx/product/123')

  const mxHost = resolveSiteContext({ ...base, host: 'mx.medwish.test', url: '/product/123?id=9&utm_source=ad' })
  assert.equal(mxHost.siteCode, 'mx')
  assert.equal(mxHost.matchedBy, 'mx-host')
  assert.equal(mxHost.requestBasePath, '')
  assert.equal(mxHost.logicalPath, '/product/123')
  assert.equal(mxHost.canonicalUrl, 'https://www.medwish.com/mx/product/123')
  assert.equal(mxHost.robotsDirective, undefined)

  const unknown = resolveSiteContext({ ...base, host: 'evil.example.com', url: '/' })
  assert.equal(unknown.matchedBy, 'fallback')
  assert.equal(unknown.isTrustedHost, false)
  assert.equal(unknown.robotsDirective, 'noindex, nofollow')

  const unknownApi = resolveSiteContext({ ...base, host: 'evil.example.com', url: '/api/health' })
  assert.equal(unknownApi.isPageRequest, false)
  assert.equal(unknownApi.robotsDirective, undefined)

  const staging = resolveSiteContext({ ...base, host: 'staging.medwish.com', url: '/' })
  assert.equal(staging.isStagingHost, true)
  assert.equal(staging.robotsDirective, 'noindex, nofollow')

  const similarPath = resolveSiteContext({ ...base, host: 'www.medwish.com', url: '/mxshop' })
  assert.equal(similarPath.siteCode, 'main')
  assert.equal(similarPath.matchedBy, 'main-host')
  assert.equal(similarPath.logicalPath, '/mxshop')

  const similarPrivate = resolveSiteContext({ ...base, host: 'www.medwish.com', url: '/cartoon?id=7' })
  assert.equal(similarPrivate.logicalPath, '/cartoon')
  assert.equal(pickCanonicalSearch('/cartoon', '?id=7'), '')
  assert.equal(pickCanonicalSearch('/order-history', '?id=7'), '')
  assert.equal(pickCanonicalSearch('/cart', '?id=7'), '')
})

test('生产环境启动后注入的 MX Host 未进入白名单时仍按主站/fallback 处理（防串站）', () => {
  const withoutWhitelist = resolveSiteContext({
    host: 'mx.medwish.test',
    url: '/',
    environment: 'prod',
    canonicalOrigin: 'https://www.medwish.com',
    extraMxHosts: []
  })
  assert.equal(withoutWhitelist.siteCode, 'main')
  assert.equal(withoutWhitelist.matchedBy, 'fallback')
  assert.equal(withoutWhitelist.robotsDirective, 'noindex, nofollow')
})

test('resolveClientSiteContext: SPA 主站 / ↔ /mx/ 切换及 MX 独立域名保持 MX', () => {
  const ssrMain = resolveSiteContext({
    host: 'www.medwish.com',
    url: '/',
    environment: 'prod',
    canonicalOrigin: 'https://www.medwish.com',
    extraMxHosts: ['mx.medwish.test']
  })

  // 主站 / -> MX 路由 /mx/（meta.site === 'mx'）
  const toMx = resolveClientSiteContext({
    host: 'www.medwish.com',
    fullPath: '/mx/',
    isMxRoute: true,
    currentContext: ssrMain,
    environment: 'prod',
    extraMxHosts: ['mx.medwish.test']
  })
  assert.equal(toMx.siteId, 1)
  assert.equal(toMx.siteCode, 'mx')
  assert.equal(toMx.requestBasePath, '/mx')
  assert.equal(toMx.language, 'es')
  assert.equal(toMx.currency, 'MXN')
  assert.equal(toMx.canonicalUrl, 'https://www.medwish.com/mx/')

  // MX 路由 /mx/ -> 主站路由 /（meta.site 无标记）
  const backToMain = resolveClientSiteContext({
    host: 'www.medwish.com',
    fullPath: '/',
    isMxRoute: false,
    currentContext: toMx,
    environment: 'prod',
    extraMxHosts: ['mx.medwish.test']
  })
  assert.equal(backToMain.siteId, 0)
  assert.equal(backToMain.siteCode, 'main')
  assert.equal(backToMain.requestBasePath, '')
  assert.equal(backToMain.language, 'en')
  assert.equal(backToMain.currency, 'USD')

  // MX 独立域名 mx.medwish.test/ -> 主站路由 /：仍保持 MX，requestBasePath=''
  const ssrMxHost = resolveSiteContext({
    host: 'mx.medwish.test',
    url: '/',
    environment: 'prod',
    canonicalOrigin: 'https://www.medwish.com',
    extraMxHosts: ['mx.medwish.test']
  })
  const mxHostClientNav = resolveClientSiteContext({
    host: 'mx.medwish.test',
    fullPath: '/ssr-test',
    isMxRoute: false,
    currentContext: ssrMxHost,
    environment: 'prod',
    extraMxHosts: ['mx.medwish.test']
  })
  assert.equal(mxHostClientNav.siteId, 1)
  assert.equal(mxHostClientNav.siteCode, 'mx')
  assert.equal(mxHostClientNav.requestBasePath, '')
  assert.equal(mxHostClientNav.matchedBy, 'mx-host')
})

test('resolveSiteLogicalPath: 按站点物理路由前缀剥离，与 requestBasePath 无关', () => {
  assert.equal(resolveSiteLogicalPath('/mx/', 'mx'), '/')
  assert.equal(resolveSiteLogicalPath('/mx', 'mx'), '/')
  assert.equal(resolveSiteLogicalPath('/mx/index', 'mx'), '/')
  assert.equal(resolveSiteLogicalPath('/mx/product/1', 'mx'), '/product/1')
  assert.equal(resolveSiteLogicalPath('/mx/cart', 'mx'), '/cart')
  assert.equal(resolveSiteLogicalPath('/mxshop', 'main'), '/mxshop')
  assert.equal(resolveSiteLogicalPath('/mxshop', 'mx'), '/mxshop')
  assert.equal(resolveSiteLogicalPath('/', 'main'), '/')
  assert.equal(resolveSiteLogicalPath('/ssr-test', 'main'), '/ssr-test')
})

test('M3.3.1 resolveSiteContext: MX 独立域名 /mx/* 保持 requestBasePath="" 且 logicalPath 正确剥离 /mx', () => {
  const base = { canonicalOrigin: 'https://www.medwish.com', environment: 'prod', extraMxHosts: ['mx.medwish.test'] }
  const mxHome = 'Medwish Mexico: One-Stop Hospital Project Solutions Provider | Buy Medical Equipment & Hospital Furniture'

  for (const url of ['/mx/', '/mx', '/mx/index']) {
    const ctx = resolveSiteContext({ ...base, host: 'mx.medwish.test', url })
    assert.equal(ctx.siteCode, 'mx')
    assert.equal(ctx.matchedBy, 'mx-host')
    assert.equal(ctx.requestBasePath, '')
    assert.equal(ctx.logicalPath, '/')
    assert.equal(ctx.canonicalUrl, 'https://www.medwish.com/mx/')
    assert.equal(resolvePageSeoTitle({ siteCode: ctx.siteCode, logicalPath: ctx.logicalPath }), mxHome)
  }

  const mxCart = resolveSiteContext({ ...base, host: 'mx.medwish.test', url: '/mx/cart?foo=1' })
  assert.equal(mxCart.requestBasePath, '')
  assert.equal(mxCart.logicalPath, '/cart')
  assert.equal(isPrivatePath(mxCart.logicalPath), true)
  assert.equal(mxCart.canonicalUrl, 'https://www.medwish.com/mx/cart')

  const mxShop = resolveSiteContext({ ...base, host: 'mx.medwish.test', url: '/mxshop' })
  assert.equal(mxShop.requestBasePath, '')
  assert.equal(mxShop.logicalPath, '/mxshop')
  assert.equal(mxShop.canonicalUrl, 'https://www.medwish.com/mx/mxshop')
})

test('M3.3.1 resolveClientSiteContext: MX 独立域名 /ssr-test ↔ /mx/ ↔ / ↔ /site-only 全程 requestBasePath=""', () => {
  const base = { environment: 'prod', extraMxHosts: ['mx.medwish.test'] }
  let current = resolveSiteContext({
    ...base,
    host: 'mx.medwish.test',
    url: '/ssr-test',
    canonicalOrigin: 'https://www.medwish.com'
  })
  assert.equal(current.requestBasePath, '')
  assert.equal(current.logicalPath, '/ssr-test')

  const steps = [
    { fullPath: '/mx/', isMxRoute: true, logicalPath: '/', canonicalUrl: 'https://www.medwish.com/mx/' },
    { fullPath: '/', isMxRoute: false, logicalPath: '/', canonicalUrl: 'https://www.medwish.com/mx/' },
    { fullPath: '/site-only', isMxRoute: false, logicalPath: '/site-only', canonicalUrl: 'https://www.medwish.com/mx/site-only' },
    { fullPath: '/mx/non-exist', isMxRoute: false, logicalPath: '/non-exist', canonicalUrl: 'https://www.medwish.com/mx/non-exist' }
  ]
  for (const step of steps) {
    const next = resolveClientSiteContext({
      ...base,
      host: 'mx.medwish.test',
      fullPath: step.fullPath,
      isMxRoute: step.isMxRoute,
      currentContext: current
    })
    assert.equal(next.siteCode, 'mx')
    assert.equal(next.matchedBy, 'mx-host')
    assert.equal(next.requestBasePath, '')
    assert.equal(next.logicalPath, step.logicalPath)
    assert.equal(next.canonicalUrl, step.canonicalUrl)
    assert.doesNotMatch(next.canonicalUrl, /\/mx\/mx/)
    current = next
  }
})

test('resolvePageSeoTitle: 首页固定完整标题不套模板，内页按站点追加品牌后缀', () => {
  const mainHome = 'One-Stop Hospital Project Solutions Provider | Buy Medical Equipment List Online & Buy Hospital Furniture Platform'
  const mxHome = 'Medwish Mexico: One-Stop Hospital Project Solutions Provider | Buy Medical Equipment & Hospital Furniture'

  assert.equal(resolvePageSeoTitle({ siteCode: 'main', logicalPath: '/' }), mainHome)
  assert.equal(resolvePageSeoTitle({ siteCode: 'main', logicalPath: '/index' }), mainHome)
  assert.equal(resolvePageSeoTitle({ siteCode: 'mx', logicalPath: '/' }), mxHome)
  assert.equal(resolvePageSeoTitle({ siteCode: 'mx', logicalPath: '/index' }), mxHome)
  // 首页即使传入了 rawTitle 也不重复追加品牌后缀
  assert.equal(resolvePageSeoTitle({ siteCode: 'main', logicalPath: '/', rawTitle: 'Home' }), mainHome)

  assert.equal(resolvePageSeoTitle({ siteCode: 'main', logicalPath: '/ssr-test', rawTitle: 'SSR 测试页' }), 'SSR 测试页 | Medwish')
  assert.equal(resolvePageSeoTitle({ siteCode: 'mx', logicalPath: '/ssr-test', rawTitle: 'SSR 测试页' }), 'SSR 测试页 | Medwish Mexico')
  assert.equal(resolvePageSeoTitle({ siteCode: 'mx', logicalPath: '/ssr-test', rawTitle: '  Test Page  ' }), 'Test Page | Medwish Mexico')
  assert.equal(resolvePageSeoTitle({ siteCode: 'main', logicalPath: '/news' }), 'Medwish')
  assert.equal(resolvePageSeoTitle({ siteCode: 'mx', logicalPath: '/news', rawTitle: '' }), 'Medwish Mexico')
})

test('isPrivatePath: 一级路径段精确匹配，/cartoon、/order-history 不误判，/mx 剥离后正常识别', () => {
  for (const path of [
    '/cart',
    '/cart/',
    '/cart/confirm',
    '/CART/CONFIRM',
    '/login',
    '/login/',
    '/order',
    '/order/detail/1'
  ]) {
    assert.equal(isPrivatePath(path), true, `${path} should be private`)
  }

  for (const path of [
    '/',
    '/cartoon',
    '/cartoon/1',
    '/order-history',
    '/order-history/1',
    '/ssr-test',
    '/mx/cart'
  ]) {
    assert.equal(isPrivatePath(path), false, `${path} should NOT be private before stripping prefix`)
  }

  for (const mxPath of ['/mx/cart', '/mx/cart/confirm', '/mx/login', '/mx/order']) {
    const logical = stripBasePath(mxPath, '/mx')
    assert.equal(isPrivatePath(logical), true, `${mxPath} -> ${logical} should be private`)
  }
  for (const mxPath of ['/mx/cartoon', '/mx/order-history']) {
    const logical = stripBasePath(mxPath, '/mx')
    assert.equal(isPrivatePath(logical), false, `${mxPath} -> ${logical} should NOT be private`)
  }
})
