import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import test from 'node:test'
import { createPinia, setActivePinia } from 'pinia'
import { buildTsModules } from './helpers/build-ts.mjs'

const outDir = await buildTsModules()
const loadCompiled = (name) => import(pathToFileURL(join(outDir, name)).href)
const { SHOP_LINKS } = await loadCompiled('shop-links.mjs')
const { computeShopRootFontSize } = await loadCompiled('rem.mjs')
const {
  MIGRATED_SHOP_LOGICAL_PATHS,
  buildAllCategoriesTarget,
  buildCategorySlugPath,
  buildCategoryTarget,
  buildSearchTarget,
  collectCategoryIds,
  createMigratedRouteMatcher,
  isMigratedShopLogicalPath,
  slugifyCategoryLabel,
  toShopPath,
} = await loadCompiled('shop-navigation.mjs')
const { createShopDeferredRegistry } = await loadCompiled('shop-deferred.mjs')
const { useAppStore } = await loadCompiled('app-store.mjs')

test('B1.1 站内路径构建：Main 无前缀，MX 子路径与独立域名均补齐 /mx', () => {
  assert.equal(toShopPath('/', '', 'main'), '/')
  assert.equal(toShopPath('/index', '', 'main'), '/index')
  assert.equal(toShopPath('/product', '', 'main'), '/product')
  assert.equal(toShopPath('/privacy', '', 'main'), '/privacy')

  assert.equal(toShopPath('/', '/mx', 'mx'), '/mx/')
  assert.equal(toShopPath('/index', '/mx', 'mx'), '/mx/index')
  assert.equal(toShopPath('/product', '/mx', 'mx'), '/mx/product')

  // MX 独立域名：requestBasePath=""，仍需补齐物理路由前缀 /mx
  assert.equal(toShopPath('/', '', 'mx'), '/mx/')
  assert.equal(toShopPath('/product', '', 'mx'), '/mx/product')
  assert.equal(toShopPath('/mx/product', '', 'mx'), '/mx/product')
})

test('B1.1 分类 URL 构建与旧站 useProductPageturns 规则一致', () => {
  assert.equal(slugifyCategoryLabel('Hospital Furniture & Equipment'), 'hospital-furniture-and-equipment')
  assert.equal(slugifyCategoryLabel('  ICU / Operating Room  '), 'icu-operating-room')
  assert.equal(slugifyCategoryLabel("Doctor's Guide: Beds"), 'doctor-s-guide-beds')
  assert.equal(slugifyCategoryLabel(' -- ICU @ Room! //  '), 'icu-room')
  assert.equal(slugifyCategoryLabel('???'), '')
  assert.equal(
    buildCategorySlugPath([
      { id: 1, label: 'Medical', langCode: 'Medical' },
      { id: 2, label: 'Hospital Furniture & Equipment', langCode: 'Hospital Furniture & Equipment' },
    ]),
    '/medical/hospital-furniture-and-equipment'
  )

  const slugTarget = buildCategoryTarget(
    { id: 2, label: 'Hospital Furniture & Equipment', langCode: 'Hospital Furniture & Equipment' },
    '/mx',
    [{ id: 1, label: 'Medical', langCode: 'Medical' }],
    'mx'
  )
  assert.deepEqual(slugTarget, {
    path: '/mx/medical/hospital-furniture-and-equipment',
  })

  const leafOnly = buildCategoryTarget(
    { id: 9, label: 'Default Node' },
    '',
    [],
    'main'
  )
  assert.deepEqual(leafOnly, { path: '/product', query: { id: '9', titleName: 'Default Node' } })

  const treeNode = {
    id: 10,
    label: 'Surgery',
    children: [
      { id: 11, label: 'OT Table', children: [{ id: 12, label: 'Electric' }] },
      { id: 13, label: 'Lamp' },
    ],
  }
  assert.deepEqual(collectCategoryIds(treeNode), [10, 11, 12, 13])
  assert.deepEqual(buildCategoryTarget(treeNode, '', [], 'main'), {
    path: '/product',
    query: { id: '10,11,12,13', titleName: 'Surgery' },
  })

  assert.deepEqual(buildAllCategoriesTarget('', 'mx'), {
    path: '/mx/product',
    query: { pageFlag: 'allproduct' },
  })
  assert.deepEqual(buildSearchTarget('  hospital bed  ', '/mx', 'mx'), {
    path: '/mx/product',
    query: { pageFlag: 'search', searchVal: 'hospital bed' },
  })
  assert.equal(buildSearchTarget('   ', '/mx', 'mx'), null)
})

test('B1.4 路由可用性守卫：放行首页、7 个政策页、Certifications / Level Rules 与 About / Contact Us，其余静态页与业务页全部拦截', () => {
  assert.deepEqual(MIGRATED_SHOP_LOGICAL_PATHS, [
    '/',
    '/index',
    '/privacy-policy',
    '/terms-and-conditions',
    '/shipping-policy',
    '/return-and-refund-policy',
    '/transaction-rules',
    '/pntellectual-property-policy',
    '/logistics-terms',
    '/certifications',
    '/level-rules',
    '/about-medwish',
    '/contact-us',
  ])
  assert.ok(Object.isFrozen(MIGRATED_SHOP_LOGICAL_PATHS))

  const mainMatch = createMigratedRouteMatcher('', 'main')
  assert.equal(mainMatch('/'), true)
  assert.equal(mainMatch('/index'), true)
  assert.equal(mainMatch('/index?utm_source=test#top'), true)

  const mxSubMatch = createMigratedRouteMatcher('/mx', 'mx')
  assert.equal(mxSubMatch('/mx/'), true)
  assert.equal(mxSubMatch('/mx/index?a=1'), true)
  assert.equal(mxSubMatch('/product'), false, 'MX 子路径下未带 /mx 前缀的路径不得跨站放行')

  const mxDomainMatch = createMigratedRouteMatcher('', 'mx')
  assert.equal(mxDomainMatch('/'), true, 'MX 独立域名站点根入口视为已迁移首页')
  assert.equal(mxDomainMatch('/product'), false, 'MX 独立域名下未带 /mx 前缀的非根路径不得放行')
  assert.equal(mxDomainMatch('/mx/'), true)
  assert.equal(mxDomainMatch('/mx/index'), true)

  const migratedPolicies = [
    '/privacy-policy',
    '/terms-and-conditions',
    '/shipping-policy',
    '/return-and-refund-policy',
    '/transaction-rules',
    '/pntellectual-property-policy',
    '/logistics-terms',
  ]
  for (const path of migratedPolicies) {
    assert.equal(isMigratedShopLogicalPath(path), true, `${path} 应已在 B1.2 放行`)
    assert.equal(mainMatch(path), true, `Main 应放行 ${path}`)
    assert.equal(mxSubMatch(`/mx${path}`), true, `MX 应放行 /mx${path}`)
    assert.equal(mxDomainMatch(`/mx${path}`), true, `MX 独立域名规范化路径应放行 /mx${path}`)
    assert.equal(mxDomainMatch(path), false, `MX 独立域名逻辑路径 ${path} 未带 /mx 前缀时不放行`)
    assert.equal(isMigratedShopLogicalPath(`${path}/extra`), false, `${path}/extra 不应放行`)
    assert.equal(isMigratedShopLogicalPath(`${path}.html`), false, `${path}.html 不应放行`)
  }

  const migratedB13 = ['/certifications', '/level-rules']
  for (const path of migratedB13) {
    assert.equal(isMigratedShopLogicalPath(path), true, `${path} 应已在 B1.3 放行`)
    assert.equal(mainMatch(path), true, `Main 应放行 ${path}`)
    assert.equal(mainMatch(`${path}?from=footer#top`), true, `Main 带 query/hash 应放行 ${path}`)
    assert.equal(mxSubMatch(`/mx${path}`), true, `MX 应放行 /mx${path}`)
    assert.equal(mxDomainMatch(`/mx${path}`), true, `MX 独立域名规范化路径应放行 /mx${path}`)
    assert.equal(mxDomainMatch(path), false, `MX 独立域名逻辑路径 ${path} 未带 /mx 前缀时不放行`)
    assert.equal(isMigratedShopLogicalPath(`${path}/extra`), false, `${path}/extra 不应放行`)
    assert.equal(isMigratedShopLogicalPath(`${path}.html`), false, `${path}.html 不应放行`)
  }

  const migratedB14 = ['/about-medwish', '/contact-us']
  for (const path of migratedB14) {
    assert.equal(isMigratedShopLogicalPath(path), true, `${path} 应已在 B1.4 放行`)
    assert.equal(mainMatch(path), true, `Main 应放行 ${path}`)
    assert.equal(mainMatch(`${path}?from=footer#top`), true, `Main 带 query/hash 应放行 ${path}`)
    assert.equal(mxSubMatch(`/mx${path}`), true, `MX 应放行 /mx${path}`)
    assert.equal(mxDomainMatch(`/mx${path}`), true, `MX 独立域名规范化路径应放行 /mx${path}`)
    assert.equal(mxDomainMatch(path), false, `MX 独立域名逻辑路径 ${path} 未带 /mx 前缀时不放行`)
    assert.equal(isMigratedShopLogicalPath(`${path}/extra`), false, `${path}/extra 不应放行`)
    assert.equal(isMigratedShopLogicalPath(`${path}.html`), false, `${path}.html 不应放行`)
  }

  const unmigrated = [
    // B1.5 待迁移 1 个静态页
    '/financing-services',
    '/profiles-add',
    '/grade',
    '/product',
    '/product-detail/123',
    '/search',
    '/login',
    '/register',
    '/cart',
    '/order',
    '/my',
    '/blog',
    '/blog/hospital-projects-register',
    '/non-exist-page-test',
  ]
  for (const path of unmigrated) {
    assert.equal(isMigratedShopLogicalPath(path), false, `${path} 不应在 B1.3 放行`)
    assert.equal(mainMatch(path), false, `Main 不应放行 ${path}`)
    assert.equal(mxSubMatch(`/mx${path}`), false, `MX 不应放行 /mx${path}`)
    assert.equal(mxDomainMatch(`/mx${path}`), false, `MX 独立域名不应放行 /mx${path}`)
  }
})

test('B1.1 rem 适配：按 750px 断点与旧站 19.2 / 7.5 规则计算根字号', () => {
  assert.equal(computeShopRootFontSize(1920), '100px')
  assert.equal(computeShopRootFontSize(1440), '75px')
  assert.equal(computeShopRootFontSize(751), `${751 / 19.2}px`)
  assert.equal(computeShopRootFontSize(750), '100px')
  assert.equal(computeShopRootFontSize(375), '50px')
  assert.equal(computeShopRootFontSize(0), '')
})

test('B1.1 币种内存状态：Main 默认 USD、MX 默认 MXN，同站切换不覆盖、跨站重置，无 Cookie 写入', () => {
  setActivePinia(createPinia())
  const store = useAppStore()

  store.ensureCurrencyForSite('main')
  assert.equal(store.currency, 'USD')
  assert.equal(store.currencyInitializedForSite, 'main')

  store.changeCurrency('MXN')
  assert.equal(store.currency, 'MXN')
  store.ensureCurrencyForSite('main')
  assert.equal(store.currency, 'MXN', '同站重复初始化不得覆盖用户已选币种')

  store.ensureCurrencyForSite('mx')
  assert.equal(store.currency, 'MXN')
  assert.equal(store.currencyInitializedForSite, 'mx')

  store.changeCurrency('USD')
  store.ensureCurrencyForSite('mx')
  assert.equal(store.currency, 'USD')

  store.ensureCurrencyForSite('main')
  assert.equal(store.currency, 'USD')

  store.changeCurrency('EUR')
  assert.equal(store.currency, 'USD', '非法币种不得覆盖当前币种')

  // 静态校验：stores/app.ts 与切换器组件不得写 Cookie 或调用汇率接口
  for (const rel of ['stores/app.ts', 'components/layout/LayoutCurrencySwitcher.vue']) {
    const source = readFileSync(join(process.cwd(), rel), 'utf8')
    assert.equal(/useCookie|document\.cookie|\bfetch\(|\$fetch\b/.test(source), false, `${rel} 不得写 Cookie 或请求接口`)
  }
})

test('B1.1 shop:deferred 注册表：单实例内广播一次，多实例（多 SSR 请求）完全隔离', async () => {
  const registryA = createShopDeferredRegistry()
  const registryB = createShopDeferredRegistry()
  const receivedA = []
  const receivedB = []
  let callsA = 0

  registryA.on((payload) => {
    callsA += 1
    receivedA.push(payload)
  })
  registryB.on((payload) => receivedB.push(payload))

  const payload = { feature: 'category', siteCode: 'mx', path: '/mx/product', query: { pageFlag: 'allproduct' } }
  await registryA.emit(payload)

  assert.equal(callsA, 1)
  assert.deepEqual(receivedA, [payload])
  assert.deepEqual(receivedB, [])

  registryA.clear()
  await registryA.emit({ feature: 'auth', siteCode: 'main' })
  assert.equal(callsA, 1, 'clear 后不再触发旧监听器')
})

test('B1.1 外部链接常量与旧站一致，且不包含伪造交易/登录数据', () => {
  assert.equal(SHOP_LINKS.whatsapp, 'https://wa.me/+8613073336659')
  assert.equal(SHOP_LINKS.supplierLogin, 'https://www.medwish.com/gys/login')
  assert.equal(
    SHOP_LINKS.operationManualPdf,
    'https://medwish.oss-us-west-1.aliyuncs.com/2025/03/11/99e2eb3716ae40b180a45bf125ce1bb0.pdf'
  )

  const layoutDir = join(process.cwd(), 'components', 'layout')
  const cartSource = readFileSync(join(layoutDir, 'LayoutCartEntry.vue'), 'utf8')
  const favSource = readFileSync(join(layoutDir, 'LayoutFavEntry.vue'), 'utf8')
  assert.equal(/cartCount|favCount|wishlistCount|badge-num|cart-badge/i.test(cartSource), false, '购物车入口不得伪造角标数量')
  assert.equal(/cartCount|favCount|wishlistCount|badge-num|fav-badge/i.test(favSource), false, '收藏入口不得伪造角标数量')
})
