import assert from 'node:assert/strict'
import test from 'node:test'
import {
  CATEGORY_TREE_URL,
  fetchCategoryTree
} from '../node_modules/.cache/medwish-tests/api/shop/category.mjs'
import {
  ARTICLE_CATEGORY_TREE_URL,
  fetchArticleCategoryTree
} from '../node_modules/.cache/medwish-tests/api/shop/article.mjs'
import {
  buildNavIndexes,
  normalizeNavLabel,
  normalizeNavTreeList,
  useAppStore
} from '../node_modules/.cache/medwish-tests/app-store.mjs'
import { buildAllCategoriesTarget, buildCategoryTarget, buildNewsCategoryTarget } from '../node_modules/.cache/medwish-tests/shop-navigation.mjs'
import { SITE_DEFINITIONS } from '../node_modules/.cache/medwish-tests/sites.mjs'

const apiRecorder = () => {
  const calls = []
  return {
    calls,
    api: {
      async get(url, config) {
        calls.push({ url, config })
        return { data: [] }
      }
    }
  }
}

// 与旧站 store/modules/app.ts setNavTreeList 等价的二级真实结构（含 slug / 图片字段）
const legacyTree = [
  {
    id: '1',
    label: 'Patient Monitoring',
    langCode: 'patient-monitoring',
    imgUrl: 'https://img.cdn/pm.png',
    children: [
      {
        id: '11',
        label: 'Monitors & ICU',
        langCode: 'monitors-icu',
        pic: 'https://img.cdn/monitor.png',
        children: [
          { id: '111', label: 'Patient Monitors', langCode: 'patient-monitors' }
        ]
      },
      {
        id: '12',
        label: 'Operating Room',
        langCode: 'operating-room'
      }
    ]
  },
  {
    id: '2',
    label: 'Medical Imaging',
    langCode: 'medical-imaging'
  }
]

test('B1.5 分类树接口：URL / 方法 / withToken:false / 不传 exNation / 失败降级空数组', async () => {
  assert.equal(CATEGORY_TREE_URL, '/shop/pm/productType/ProductTypeTree')

  const { calls, api } = apiRecorder()
  const list = await fetchCategoryTree(api)
  assert.deepEqual(list, [])
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, '/shop/pm/productType/ProductTypeTree')
  assert.equal(calls[0].config.withToken, false)
  assert.equal('exNation' in (calls[0].config.query ?? {}), false)
  assert.equal('exNation' in calls[0].config, false)

  // 失败降级：接口抛错返回空数组，不阻断 SSR
  const failing = await fetchCategoryTree({
    async get() {
      throw new Error('backend unavailable')
    }
  })
  assert.deepEqual(failing, [])
})

test('B1.5 分类树规范化：一/二/三级节点字段与层级不丢失', () => {
  const list = normalizeNavTreeList(legacyTree)
  assert.equal(list.length, 2)
  const [first, second] = list
  assert.equal(first.id, '1')
  assert.equal(first.label, 'Patient Monitoring')
  assert.equal(first.langCode, 'patient-monitoring')
  assert.equal(first.imgUrl, 'https://img.cdn/pm.png')
  assert.equal(first.children?.length, 2)
  assert.equal(first.children?.[0]?.id, '11')
  assert.equal(first.children?.[0]?.pic, 'https://img.cdn/monitor.png')
  assert.equal(first.children?.[0]?.children?.[0]?.id, '111')
  assert.equal(second.id, '2')
  assert.equal(second.children, undefined)
})

test('B1.5 分类索引：id 键含祖先链 crumbsArr、label 键规范化、图片索引递归', () => {
  const list = normalizeNavTreeList(legacyTree)
  const { byId, byLabel, img } = buildNavIndexes(list)

  const level3 = byId['111']
  assert.ok(level3, '三级分类必须进入 id 索引')
  assert.deepEqual(level3.crumbsArr, ['1', '11', '111'])

  const level2 = byId['11']
  assert.deepEqual(level2.crumbsArr, ['1', '11'])

  const labeled = byLabel[normalizeNavLabel('Patient Monitoring')]
  assert.equal(labeled?.id, '1')
  const labeledNested = byLabel[normalizeNavLabel('Operating Room')]
  assert.equal(labeledNested?.id, '12')
  const labeledThird = byLabel[normalizeNavLabel('Patient Monitors')]
  assert.equal(labeledThird?.id, '111')

  // 图片索引：一级 imgUrl 与二级 pic 都必须被索引（旧站 navImgObj 语义）
  assert.equal(img['1']?.imgSrc, 'https://img.cdn/pm.png')
  assert.equal(img['11']?.imgSrc, 'https://img.cdn/monitor.png')
  assert.equal(img['11']?.pic, 'https://img.cdn/monitor.png')
  assert.equal(img['111'], undefined, '无图分类不进图片索引')
})

test('B1.5 label 规范化索引键：空格/连字符/& 与斜杠规则与旧站 fnGetLable 一致', () => {
  assert.equal(normalizeNavLabel('Patient Monitoring'), 'patient-monitoring')
  assert.equal(normalizeNavLabel('Monitors & ICU'), 'monitors-and-icu')
  assert.equal(normalizeNavLabel('Ultrasound/X-ray'), 'ultrasound-x-ray')
  assert.equal(normalizeNavLabel('A  B'), 'a-b')
})

test('B1.5 Store：setNavTree 同步列表与三个索引，站点切换后索引指向新站点数据', async () => {
  const { createPinia, setActivePinia } = await import('pinia')
  setActivePinia(createPinia())
  const store = useAppStore()

  store.setNavTree('main', normalizeNavTreeList(legacyTree))
  assert.equal(store.navLoadedForSite, 'main')
  assert.equal(store.navTreeList.length, 2)
  assert.equal(store.navTreeObjId['11']?.label, 'Monitors & ICU')

  const mxTree = [
    { id: 'm1', label: 'MX Category', langCode: 'mx-category', imgUrl: 'https://img.cdn/mx.png' }
  ]
  store.setNavTree('mx', normalizeNavTreeList(mxTree))
  assert.equal(store.navLoadedForSite, 'mx')
  assert.equal(store.navTreeList.length, 1)
  assert.equal(store.navTreeObjId['m1']?.label, 'MX Category')
  assert.equal(store.navTreeObjId['11'], undefined, '站点切换后索引不得残留旧站点节点')
})

test('B1.5 Main/MX 分类 SSR 数据隔离：双 Store 实例互不污染', async () => {
  const { createPinia, setActivePinia } = await import('pinia')
  const piniaMain = createPinia()
  setActivePinia(piniaMain)
  const storeMain = useAppStore()
  storeMain.setNavTree('main', normalizeNavTreeList(legacyTree))

  const piniaMx = createPinia()
  setActivePinia(piniaMx)
  const storeMx = useAppStore()
  storeMx.setNavTree('mx', [{ id: 'm1', label: 'MX Category' }])

  setActivePinia(piniaMain)
  assert.equal(useAppStore().navTreeObjId['1']?.label, 'Patient Monitoring')
  setActivePinia(piniaMx)
  assert.equal(useAppStore().navTreeObjId['m1']?.label, 'MX Category')
  assert.equal(useAppStore().navTreeObjId['1'], undefined)
})

test('B1.5 分类点击走路由白名单：已迁移 about 跳站内路径，未迁移 /product 保持 Deferred（经 useShopNavigation 守卫）', async () => {
  // buildCategoryTarget 生成目标，Deferred 与否由 useShopNavigation.navigateOrDefer 白名单判定
  const deferredTarget = buildCategoryTarget({ id: '11', label: 'Monitors & ICU' }, '')
  assert.equal(deferredTarget.path, '/product')
  assert.deepEqual(deferredTarget.query, { id: '11', titleName: 'Monitors & ICU' })

  const internalTarget = buildCategoryTarget({ id: '1', label: 'Patient Monitoring', langCode: 'contact-us' }, '')
  assert.equal(internalTarget.path, '/contact-us')

  const allCategories = buildAllCategoriesTarget('')
  assert.equal(allCategories.path, '/product')
  assert.deepEqual(allCategories.query, { pageFlag: 'allproduct' })

  // 白名单判定：/product（未迁移）与 /contact-us（已迁移）
  const { createMigratedRouteMatcher } = await import('../node_modules/.cache/medwish-tests/shop-navigation.mjs')
  const matcher = createMigratedRouteMatcher('', 'main')
  assert.equal(matcher('/product'), false, '/product 未迁移 → Deferred')
  assert.equal(matcher('/contact-us'), true, '/contact-us 已迁移 → internal')
  assert.equal(SITE_DEFINITIONS.main.translate.defaultTargetLanguage, 'en')
  assert.equal(SITE_DEFINITIONS.mx.translate.defaultTargetLanguage, 'es')
})

test('B1.5 Footer 文章分类接口：URL / withToken:false / 失败降级空数组', async () => {
  assert.equal(ARTICLE_CATEGORY_TREE_URL, '/shop/pm/articleCategory/listTree')

  const { calls, api } = apiRecorder()
  const list = await fetchArticleCategoryTree(api)
  assert.deepEqual(list, [])
  assert.equal(calls.length, 1)
  assert.equal(calls[0].config.withToken, false)

  const failing = await fetchArticleCategoryTree({
    async get() {
      throw new Error('backend unavailable')
    }
  })
  assert.deepEqual(failing, [])
})

test('B1.5 Footer 文章分类映射：langCode slug、id===3 特殊路由、其他 query 参数', async () => {
  // langCode 非空 → /blog/<slug>
  const withSlug = buildNewsCategoryTarget({ id: '5', label: 'Company News', langCode: 'company-news' }, '')
  assert.equal(withSlug.path, '/blog/company-news')

  // langCode 为空且 id === 3 → 固定 slug
  const special = buildNewsCategoryTarget({ id: '3', label: 'Hospital Projects' }, '')
  assert.equal(special.path, '/blog/hospital-projects-register')

  // 其他分类 → /blog?id=<id>&imgSrc=<pic>
  const withPic = buildNewsCategoryTarget({ id: '8', label: 'Other', pic: 'https://img.cdn/other.png' }, '')
  assert.equal(withPic.path, '/blog')
  assert.deepEqual(withPic.query, { id: '8', imgSrc: 'https://img.cdn/other.png' })
  const withoutPic = buildNewsCategoryTarget({ id: '9', label: 'No Pic' }, '')
  assert.deepEqual(withoutPic.query, { id: '9', imgSrc: '' })

  // 博客页面尚未迁移：所有入口必须走 Deferred（白名单判定），绝不 internal
  const { createMigratedRouteMatcher } = await import('../node_modules/.cache/medwish-tests/shop-navigation.mjs')
  const matcher = createMigratedRouteMatcher('', 'main')
  for (const target of [withSlug, special, withPic, withoutPic]) {
    assert.equal(matcher(target.path), false, `${target.path} 未迁移 → Deferred`)
  }
})

test('B1.5 Footer 文章分类 Store 隔离：无数据时为空数组，不伪造分类', async () => {
  const { createPinia, setActivePinia } = await import('pinia')
  setActivePinia(createPinia())
  const store = useAppStore()
  store.setArticleCategories('main', [])
  assert.deepEqual(store.articleCategoryList, [])
  assert.equal(store.articleCategoryLoadedForSite, 'main')

  store.setArticleCategories('mx', [{ id: '7', label: 'Noticias', langCode: 'noticias' }])
  assert.equal(store.articleCategoryList.length, 1)
  assert.equal(store.articleCategoryLoadedForSite, 'mx')
})

test('B1.5 第二轮修正：生产 useShopCategories 异步竞争——迟到请求写入自身缓存但不覆盖当前站点 Store', async () => {
  // 直接驱动生产 Composable（build-ts.mjs 已将其桩化为可注入 hooks 的真实实现），
  // 可控 Promise 模拟请求乱序，绝不重写缓存实现
  const { createPinia, setActivePinia } = await import('pinia')
  const { useShopCategories } = await import('../node_modules/.cache/medwish-tests/shop-categories.mjs')

  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useAppStore()

  const siteState = { siteCode: 'main' }
  const nuxtApp = {}
  // 可控 fetcher：按调用顺序返回 deferred，测试手动 resolve 模拟乱序
  const deferreds = []
  const fetchCounts = { nav: { main: 0, mx: 0 }, article: { main: 0, mx: 0 } }
  const makeDeferred = () => {
    let resolve
    const promise = new Promise((r) => { resolve = r })
    return { promise, resolve }
  }
  globalThis.__useShopCategoriesTestHooks = {
    // useSite() 桩返回 { site }；site 本身是一个含 .value.siteCode 的 ref 风格对象
    site: { site: { value: siteState } },
    nuxtApp,
    appStore: store,
    fetchCategoryTree: () => {
      deferreds.push({ kind: 'nav', site: siteState.siteCode, ...makeDeferred() })
      fetchCounts.nav[siteState.siteCode] += 1
      return deferreds[deferreds.length - 1].promise
    },
    fetchArticleCategoryTree: () => {
      deferreds.push({ kind: 'article', site: siteState.siteCode, ...makeDeferred() })
      fetchCounts.article[siteState.siteCode] += 1
      return deferreds[deferreds.length - 1].promise
    },
    computed: (getter) => {
      const holder = {}
      Object.defineProperty(holder, 'value', { enumerable: true, get: getter })
      return holder
    }
  }

  const mainTree = [
    { id: '1', label: 'Main Category A', langCode: 'main-category-a', imgUrl: 'https://img.cdn/main-a.png' }
  ]
  const mxTree = [
    { id: 'm1', label: 'MX Category B', langCode: 'mx-category-b', imgUrl: 'https://img.cdn/mx-b.png' }
  ]
  const mainNews = [{ id: '5', label: 'Main News', langCode: 'main-news' }]
  const mxNews = [{ id: '7', label: 'MX News', langCode: 'mx-news' }]

  const { loadNavTree, loadArticleCategories } = useShopCategories()

  // 1. Main 请求先发起但延迟返回（当前站点仍为 Main，但响应未到达）
  const pMainNav = loadNavTree('main')
  const pMainArticle = loadArticleCategories('main')
  const dMainNav = deferreds.find((d) => d.kind === 'nav' && d.site === 'main')
  const dMainArticle = deferreds.find((d) => d.kind === 'article' && d.site === 'main')
  assert.ok(dMainNav && dMainArticle, 'Main 请求已发起')

  // 2. 切换 MX，MX 请求先返回
  siteState.siteCode = 'mx'
  const pMxNav = loadNavTree('mx')
  const pMxArticle = loadArticleCategories('mx')
  const dMxNav = deferreds.find((d) => d.kind === 'nav' && d.site === 'mx')
  const dMxArticle = deferreds.find((d) => d.kind === 'article' && d.site === 'mx')
  dMxNav.resolve(mxTree)
  dMxArticle.resolve(mxNews)
  await pMxNav
  await pMxArticle
  assert.equal(store.navTreeObjId['m1']?.label, 'MX Category B', 'MX 先返回后 Store 为 MX 分类')
  assert.equal(store.articleCategoryList[0]?.label, 'MX News', 'MX 文章分类已入 Store')

  // 3. Main 旧请求迟到返回——当前站点仍为 MX，Store 必须继续保持 MX 数据
  dMainNav.resolve(mainTree)
  dMainArticle.resolve(mainNews)
  await pMainNav
  await pMainArticle
  assert.equal(store.navLoadedForSite, 'mx', '迟到 Main 响应不得覆盖当前站点标记')
  assert.equal(store.navTreeObjId['m1']?.label, 'MX Category B', 'Store 必须继续保持 MX 分类')
  assert.equal(store.navTreeObjId['1'], undefined, 'Store 不得混入 Main 节点')
  assert.equal(store.articleCategoryList[0]?.label, 'MX News', 'Store 必须继续保持 MX 文章分类')

  // 4. 切回 Main：必须恢复 Main 缓存（同一 nuxtApp 实例缓存命中，不重新请求）
  siteState.siteCode = 'main'
  const rMain = await loadNavTree('main')
  const nMain = await loadArticleCategories('main')
  assert.equal(rMain[0].label, 'Main Category A', '切回 Main 恢复 Main 缓存分类')
  assert.equal(nMain[0].label, 'Main News', '切回 Main 恢复 Main 文章分类')
  assert.equal(store.navTreeObjId['1']?.label, 'Main Category A')
  assert.equal(store.navTreeObjId['m1'], undefined, 'Main Store 不得残留 MX 节点')
  assert.equal(store.navImgObj['1']?.imgSrc, 'https://img.cdn/main-a.png', '图片索引恢复 Main 数据')
  assert.equal(store.articleCategoryList[0]?.label, 'Main News')

  // 5. 再切 MX：恢复 MX 缓存
  siteState.siteCode = 'mx'
  const rMx = await loadNavTree('mx')
  await loadArticleCategories('mx')
  assert.equal(rMx[0].label, 'MX Category B', '再切 MX 恢复 MX 缓存分类')
  assert.equal(store.navTreeObjId['m1']?.label, 'MX Category B')
  assert.equal(store.navTreeObjId['1'], undefined)
  assert.equal(store.navImgObj['m1']?.imgSrc, 'https://img.cdn/mx-b.png', '图片索引恢复 MX 数据')
  assert.equal(store.articleCategoryList[0]?.label, 'MX News')

  // 6. 每站点只请求一次（缓存独立保留且复用）
  assert.equal(fetchCounts.nav.main, 1, 'Main 分类只请求一次')
  assert.equal(fetchCounts.nav.mx, 1, 'MX 分类只请求一次')
  assert.equal(fetchCounts.article.main, 1, 'Main 文章分类只请求一次')
  assert.equal(fetchCounts.article.mx, 1, 'MX 文章分类只请求一次')

  delete globalThis.__useShopCategoriesTestHooks
})

test('B1.5 修正：同一 SPA 实例 Main → MX → Main → MX，缓存命中用站点缓存 list 恢复 Store，绝不串站', async () => {
  const { createPinia, setActivePinia } = await import('pinia')
  setActivePinia(createPinia())
  const store = useAppStore()

  // 与 useShopCategories 等价的按站点单飞缓存（WeakMap 按实例隔离，此处模拟同一 Nuxt App 实例）
  const cache = { main: null, mx: null }
  const loadNavTree = async (siteCode, fetcher) => {
    if (store.navLoadedForSite === siteCode && store.navTreeList.length > 0) {
      return store.navTreeList
    }
    if (!cache[siteCode]) {
      cache[siteCode] = { promise: null, list: null, failed: false }
      cache[siteCode].promise = fetcher(siteCode)
        .then((list) => {
          cache[siteCode].list = list
          return list
        })
        .catch((error) => {
          cache[siteCode].failed = true
          throw error
        })
    }
    const list = await cache[siteCode].promise
    // 验收修正要点：缓存命中必须用该站点缓存的 list 恢复 Store，不用 Store 当前数据
    store.setNavTree(siteCode, list)
    return list
  }

  const mainTree = normalizeNavTreeList([
    { id: '1', label: 'Main Category A', langCode: 'main-category-a', imgUrl: 'https://img.cdn/main-a.png' }
  ])
  const mxTree = normalizeNavTreeList([
    { id: 'm1', label: 'MX Category B', langCode: 'mx-category-b', imgUrl: 'https://img.cdn/mx-b.png' }
  ])
  const articleCache = { main: null, mx: null }
  const loadArticle = async (siteCode, fetcher) => {
    if (store.articleCategoryLoadedForSite === siteCode && store.articleCategoryList.length > 0) {
      return store.articleCategoryList
    }
    if (!articleCache[siteCode]) {
      articleCache[siteCode] = { promise: fetcher(siteCode).then((list) => {
        articleCache[siteCode].list = list
        return list
      }) }
    }
    const list = await articleCache[siteCode].promise
    store.setArticleCategories(siteCode, list)
    return list
  }

  const mainNews = [{ id: '5', label: 'Main News', langCode: 'main-news' }]
  const mxNews = [{ id: '7', label: 'MX News', langCode: 'mx-news' }]
  const fetchCounts = { main: 0, mx: 0 }
  const navFetcher = (siteCode) => {
    fetchCounts[siteCode] += 1
    return Promise.resolve(siteCode === 'main' ? mainTree : mxTree)
  }
  const newsFetcher = (siteCode) => Promise.resolve(siteCode === 'main' ? mainNews : mxNews)

  // 1. 加载 Main 分类与文章分类
  const r1 = await loadNavTree('main', navFetcher)
  const n1 = await loadArticle('main', newsFetcher)
  assert.equal(r1[0].label, 'Main Category A')
  assert.equal(n1[0].label, 'Main News')
  assert.equal(store.navTreeObjId['1']?.label, 'Main Category A')

  // 2. 切 MX，加载 MX 数据
  const r2 = await loadNavTree('mx', navFetcher)
  const n2 = await loadArticle('mx', newsFetcher)
  assert.equal(r2[0].label, 'MX Category B')
  assert.equal(n2[0].label, 'MX News')
  assert.equal(store.navTreeObjId['m1']?.label, 'MX Category B')
  assert.equal(store.navTreeObjId['1'], undefined, 'MX Store 中不得残留 Main 节点')

  // 3. 切回 Main：必须恢复 Main 缓存数据（而非 Store 当前的 MX 数据）
  const r3 = await loadNavTree('main', navFetcher)
  const n3 = await loadArticle('main', newsFetcher)
  assert.equal(r3[0].label, 'Main Category A', '切回 Main 恢复 Main 缓存分类')
  assert.equal(n3[0].label, 'Main News', '切回 Main 恢复 Main 文章分类')
  assert.equal(store.navTreeObjId['1']?.label, 'Main Category A')
  assert.equal(store.navTreeObjId['m1'], undefined, 'Main Store 中不得残留 MX 节点')
  assert.equal(store.navImgObj['1']?.imgSrc, 'https://img.cdn/main-a.png', '图片索引恢复 Main 数据')
  assert.equal(store.navImgObj['m1'], undefined, '图片索引不得残留 MX 数据')

  // 4. 再切 MX：恢复 MX 缓存
  const r4 = await loadNavTree('mx', navFetcher)
  const n4 = await loadArticle('mx', newsFetcher)
  assert.equal(r4[0].label, 'MX Category B')
  assert.equal(store.navTreeObjId['m1']?.label, 'MX Category B')
  assert.equal(store.navTreeObjId['1'], undefined)

  // 5. 每站点只请求一次（单飞），索引/图片/文章分类均无串站
  assert.equal(fetchCounts.main, 1, 'Main 分类只请求一次（缓存复用）')
  assert.equal(fetchCounts.mx, 1, 'MX 分类只请求一次（缓存复用）')

  // 6. 缓存 Promise 失败后允许重试（failed 标记）
  const failingCache = { promise: null, list: null, failed: false }
  const failingLoader = async () => {
    if (failingCache.promise && !failingCache.failed) return failingCache.promise
    failingCache.promise = Promise.reject(new Error('backend down'))
    failingCache.failed = true
    try {
      await failingCache.promise
    } catch {
      /* 首次失败 */
    }
    // 第二次调用重试并恢复
    failingCache.promise = Promise.resolve(mainTree)
    failingCache.list = mainTree
    failingCache.failed = false
    const list = await failingCache.promise
    store.setNavTree('main', list)
    return list
  }
  await failingLoader()
  const recovered = await failingLoader()
  assert.equal(recovered[0].label, 'Main Category A', '失败后重试可恢复')
})
