import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { isAbsolute, resolve } from 'node:path'
import { buildTsModules } from './helpers/build-ts.mjs'
import { startNitroServer, httpRequest } from './helpers/http.mjs'
import {
  launchBrowserSession,
  withHostProxy,
  captureSpaBaseline,
  assertSameDocumentSpa,
  getSettledHeadSnapshot,
  findChrome,
  getBrowserVersion,
} from './helpers/cdp-browser.mjs'
import {
  parseHeadFromHtml,
  assertHeadContract,
  assertHeadTimeline,
  assertNoStackOrServerPathLeak,
  normalizeBrowserSnapshot,
} from './helpers/head-contract.mjs'
import { PAGE_TYPE_COUNTS } from './helpers/head-fixtures.mjs'
import {
  LEGACY_STATIC_FINGERPRINTS,
  toLegacyCrlf,
  assertLegacyFingerprint,
} from './helpers/legacy-static-fingerprints.mjs'

const chromePath = findChrome()
const rootDir = resolve(import.meta.dirname, '..')
await buildTsModules()

const {
  STATIC_PAGE_DESCRIPTIONS,
  STATIC_PAGE_JSONLD_NAMES,
} = await import('../node_modules/.cache/medwish-tests/static-pages-seo.mjs')
const { MIGRATED_SHOP_LOGICAL_PATHS } = await import('../node_modules/.cache/medwish-tests/shop-navigation.mjs')
const { SHOP_LINKS, SHOP_SOCIAL_LINKS } = await import('../node_modules/.cache/medwish-tests/shop-links.mjs')
const {
  CONTACT_INPUT_HINT,
  CONTACT_MESSAGE_ENDPOINT,
  CONTACT_SELECT_HINT,
  CONTACT_SUCCESS_HINT,
  COUNTRY_LIST_ENDPOINT,
  SAMPLE_BOOK_DICT_ENDPOINT,
  createEmptyContactMessage,
  validateContactMessage,
} = await import('../node_modules/.cache/medwish-tests/static-contact.mjs')

const getNuxtAppExpr = `(() => {
  const nuxtApp = window.useNuxtApp?.() ?? document.querySelector('#__nuxt')?.__vue_app__?.$nuxt;
  if (!nuxtApp) throw new Error('Nuxt app instance is not accessible');
  const router = nuxtApp.$router ?? nuxtApp.vueApp?.config?.globalProperties?.$router ?? window.$nuxt?.$router;
  const pinia = nuxtApp.$pinia ?? nuxtApp.vueApp?.config?.globalProperties?.$pinia ?? window.$nuxt?.$pinia;
  return { hooks: nuxtApp.hooks, router, pinia };
})()`

const BUNDLED_LEGACY_DIR = resolve(rootDir, 'tests/fixtures/legacy-shop-static')

function resolveLegacyStaticDir() {
  const override = process.env.LEGACY_SHOP_DIR?.trim()
  if (!override) return BUNDLED_LEGACY_DIR
  const candidate = isAbsolute(override) ? override : resolve(rootDir, override)
  if (existsSync(resolve(candidate, 'about.vue'))) return candidate
  const nested = resolve(candidate, 'src/views/shop/static')
  if (existsSync(resolve(nested, 'about.vue'))) return nested
  // 显式指定的来源缺失必须报错，不得退回内置样本
  throw new Error(`LEGACY_SHOP_DIR 指定的旧站静态目录不存在: ${candidate}`)
}

// 读取旧站静态源码：内置样本或外部来源统一为 CRLF 计量形式，
// 并逐份核对固定提交 10733e0af12cd3d5d6d153ae0355d40d6abd74ac 的字节/SHA-256 指纹
function readLegacyStatic(legacyDir, file) {
  const buf = readFileSync(resolve(legacyDir, file))
  const label = `${file} (${LEGACY_SOURCE_LABEL})`
  const crlf = toLegacyCrlf(buf, label)
  assertLegacyFingerprint(crlf, label, LEGACY_STATIC_FINGERPRINTS[file])
  return crlf
}

const LEGACY_DIR = resolveLegacyStaticDir()
const LEGACY_SOURCE_LABEL = LEGACY_DIR === BUNDLED_LEGACY_DIR
  ? 'bundled-fixture'
  : `LEGACY_SHOP_DIR (${LEGACY_DIR})`
const PC_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/122.0.0.0 Safari/537.36'
const H5_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148'

// 经旧站 10733e0af12cd3d5d6d153ae0355d40d6abd74ac（about.vue L215 / contactUs.vue L131）独立核对的预期描述
const EXPECTED_ABOUT_DESCRIPTION =
  'Learn about Medwish.com, a leading global B2B medical equipment marketplace. Discover our mission to simplify medical sourcing, integrate global logistics, and provide turnkey solutions for hospitals worldwide.'
const EXPECTED_CONTACT_DESCRIPTION =
  'Contact Medwish.com for professional B2B medical equipment sourcing, wholesale hospital furniture, global logistics, and customized hospital turnkey project solutions.'

const B14_PAGES = [
  {
    slug: 'about-medwish',
    title: 'About Medwish.com',
    navBar: 'About MedWish.com',
    testId: 'static-page-about-medwish',
    description: EXPECTED_ABOUT_DESCRIPTION,
    jsonLdType: 'AboutPage',
  },
  {
    slug: 'contact-us',
    title: 'Contact Us',
    navBar: 'Contact Us',
    testId: 'static-page-contact-us',
    description: EXPECTED_CONTACT_DESCRIPTION,
    jsonLdType: 'ContactPage',
  },
]

function expectedIndexableHead(site, path, title, description) {
  const canonical = `https://www.medwish.com${path}`
  const siteName = site === 'main' ? 'Medwish' : 'Medwish Mexico'
  return {
    pageType: 'indexable',
    statusCode: 200,
    path,
    host: 'www.medwish.com',
    siteCode: site,
    htmlLang: 'en',
    counts: { ...PAGE_TYPE_COUNTS.indexable },
    title,
    description,
    robots: null,
    canonical,
    og: { title, description, url: canonical, type: 'website', site_name: siteName, locale: 'en_US' },
    twitter: { card: 'summary', title, description },
    query: '',
  }
}

function assertStaticPageJsonLd(html, { expectedType, canonicalUrl, name, description }, label) {
  const matches = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
  assert.equal(matches.length, 1, `${label} 必须且仅有一个 JSON-LD script`)
  const parsed = JSON.parse(matches[0][1])
  const graph = parsed['@graph']
  assert.ok(Array.isArray(graph), `${label} JSON-LD 包含 @graph 数组`)
  assert.equal(graph.length, 2, `${label} JSON-LD @graph 仅包含页面节点与 Organization`)
  const pageNode = graph.find((node) => node['@type'] === expectedType)
  const org = graph.find((node) => node['@type'] === 'Organization')
  assert.ok(pageNode, `${label} 包含 ${expectedType} 节点`)
  assert.equal(pageNode.url, canonicalUrl, `${label} ${expectedType}.url`)
  assert.equal(pageNode.name, name, `${label} ${expectedType}.name`)
  assert.equal(pageNode.keywords, name, `${label} ${expectedType}.keywords`)
  assert.equal(pageNode.description, description, `${label} ${expectedType}.description`)
  assert.deepEqual(pageNode.isPartOf, {
    '@type': 'WebSite',
    name: 'Medwish.com',
    url: 'https://www.medwish.com',
  }, `${label} ${expectedType}.isPartOf`)
  assert.ok(org, `${label} 包含 Organization 节点`)
  assert.equal(org.name, 'MedWish')
}

function decodeEntities(text) {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

function normalizeText(text) {
  return decodeEntities(text).replace(/\s+/g, ' ').trim()
}

test('B1.4 内容与结构：About/Contact 逐字对齐旧站源码指纹、标题、段落、链接、表单字段顺序与纯函数校验', async () => {
  await buildTsModules()
  const aboutLegacy = readLegacyStatic(LEGACY_DIR, 'about.vue')
  const contactLegacy = readLegacyStatic(LEGACY_DIR, 'contactUs.vue')
  const formLegacy = readLegacyStatic(LEGACY_DIR, 'components/messageForm.vue')
  const formWrapLegacy = readLegacyStatic(LEGACY_DIR, 'components/messageFormWrap.vue')

  // 只读旧站源码字节数 + SHA256 指纹（固定提交 10733e0af12cd3d5d6d153ae0355d40d6abd74ac 的 CRLF 计量形式，表单组件指纹保持不变）
  for (const [buf, file] of [
    [aboutLegacy, 'about.vue'],
    [contactLegacy, 'contactUs.vue'],
    [formLegacy, 'components/messageForm.vue'],
    [formWrapLegacy, 'components/messageFormWrap.vue'],
  ]) {
    assertLegacyFingerprint(buf, file, LEGACY_STATIC_FINGERPRINTS[file])
  }
  const aboutText = normalizeText(aboutLegacy.toString('utf8'))
  const nuxtAbout = readFileSync(resolve(rootDir, 'pages/about-medwish.vue'), 'utf8')
  const nuxtAboutText = normalizeText(nuxtAbout)

  for (const snippet of [
    'Our Vision',
    'Be a health ambassador',
    'Our Mission',
    'Make Medical Care Easier',
    'About MedWish.com',
    'Our Values and Behaviors',
  ]) {
    assert.ok(aboutText.includes(normalizeText(snippet)), `旧站 About 包含: ${snippet}`)
    assert.ok(nuxtAboutText.includes(normalizeText(snippet)), `Nuxt About 包含: ${snippet}`)
  }
  for (const stat of ['150+', '4,500+', '10k+']) {
    assert.ok(aboutText.includes(stat), `旧站 About 统计数字: ${stat}`)
    assert.ok(nuxtAboutText.includes(`<h3>${stat}</h3>`), `Nuxt About 统计数字: ${stat}`)
  }
  for (const [first, second] of [
    ['Customer Focus,', 'People Oriented'],
    ['Being Honest', 'and Trust'],
    ['Being Innovative', 'and Agile'],
    ['Mission committed', '& accountable'],
  ]) {
    assert.ok(normalizeText(aboutText).includes(normalizeText(`${first} <br />${second}`)) || normalizeText(aboutText).includes(normalizeText(`${first}<br /> ${second}`)), `旧站 About 价值观标题: ${first} ${second}`)
    assert.ok(nuxtAboutText.includes(`'${first}'`) && nuxtAboutText.includes(`'${second}'`), `Nuxt About 价值观标题: ${first} ${second}`)
  }
  // 旧站正文 <h5> 与四张价值观 <p> 逐段核对（去除 HTML 注释后比较）
  const stripComments = (s) => s.replace(/<!--[\s\S]*?-->/g, '')
  const legacyParagraphs = [...stripComments(aboutLegacy.toString('utf8')).matchAll(/<(?:h5|p)>\s*([\s\S]*?)\s*<\/(?:h5|p)>/g)]
    .map((m) => normalizeText(m[1]))
    .filter((s) => s.length > 40)
  assert.equal(legacyParagraphs.length, 5, '旧站 About 有 1 段公司介绍 + 4 段价值观文案')
  for (const paragraph of legacyParagraphs) {
    assert.ok(nuxtAboutText.includes(paragraph), `Nuxt About 逐字包含旧站段落: ${paragraph.slice(0, 48)}...`)
  }

  // 旧站动态外链逻辑：useDict('cmef_sample_book') -> window.open(cmef_sample_book[0].label)
  assert.ok(aboutLegacy.toString('utf8').includes(`useDict("cmef_sample_book")`))
  assert.ok(aboutLegacy.toString('utf8').includes(`window.open(cmef_sample_book.value[0]?.label)`))
  const contactModuleSrc = readFileSync(resolve(rootDir, 'composables/useStaticContact.ts'), 'utf8')
  assert.ok(contactModuleSrc.includes(`/system/dict/data/type/cmef_sample_book`))
  assert.equal(SAMPLE_BOOK_DICT_ENDPOINT, '/system/dict/data/type/cmef_sample_book')
  assert.equal(COUNTRY_LIST_ENDPOINT, '/resource/country/list')
  assert.equal(CONTACT_MESSAGE_ENDPOINT, '/shop/pm/contactUs')
  assert.equal(CONTACT_INPUT_HINT, 'please enter')
  assert.equal(CONTACT_SELECT_HINT, 'please choose')
  assert.equal(CONTACT_SUCCESS_HINT, 'successfully submitted')

  // Contact 静态内容：电话、邮箱、WhatsApp、Skype、地址纯文本（不恢复错误的 skype: 地址链接）
  const nuxtContact = readFileSync(resolve(rootDir, 'pages/contact-us.vue'), 'utf8')
  const legacyContactAll = normalizeText([contactLegacy, formLegacy, formWrapLegacy].join('\n'))
  const nuxtContactText = normalizeText(`${nuxtContact}\n${JSON.stringify(SHOP_LINKS)}`)
  for (const text of [
    'Contact Information',
    'Say something to start a live chat!',
    '0086 13073336659',
    '0086-512-56382825',
    'info@medwish.com',
    '+8613073336659',
    'Aoyang International Building,Yangshe Town,Zhangjiagang,Jiangsu Province',
    'Reply within 12 hours',
    'Send Message',
  ]) {
    assert.ok(legacyContactAll.includes(text), `旧站 Contact 包含 ${text}`)
    assert.ok(nuxtContactText.includes(text), `Nuxt Contact 包含 ${text}`)
  }
  assert.equal(SHOP_LINKS.whatsapp, 'https://wa.me/+8613073336659')
  assert.equal(SHOP_LINKS.contactSkypeId, 'vivianqian1991')
  assert.equal(SHOP_LINKS.skype, 'skype:vivianqian1991?chat')
  assert.deepEqual(SHOP_SOCIAL_LINKS.slice(0, 3).map((s) => s.url), [
    SHOP_LINKS.facebook,
    SHOP_LINKS.instagram,
    SHOP_LINKS.x,
  ])
  assert.ok(!nuxtContactText.includes('skype:vivianqian1991?chat">Aoyang'), '地址不得恢复为 skype: 链接')
  assert.equal(STATIC_PAGE_DESCRIPTIONS['/about-medwish'], EXPECTED_ABOUT_DESCRIPTION)
  assert.equal(STATIC_PAGE_DESCRIPTIONS['/contact-us'], EXPECTED_CONTACT_DESCRIPTION)
  assert.equal(STATIC_PAGE_JSONLD_NAMES['/about-medwish'], 'About Medwish.com')
  assert.equal(STATIC_PAGE_JSONLD_NAMES['/contact-us'], 'Contact Us')

  // 表单字段、默认值、必填校验与提交参数结构
  assert.deepEqual(Object.keys(createEmptyContactMessage('1')), [
    'firstName', 'lastName', 'jobTitle', 'email', 'nation', 'nationStr',
    'countryPhonenumber', 'countryPhonenumberStr', 'phonenumber', 'organizationName', 'message',
  ])
  assert.equal(createEmptyContactMessage('1').countryPhonenumber, '1')
  assert.equal(createEmptyContactMessage('').countryPhonenumber, '')
  const emptyErrors = validateContactMessage(createEmptyContactMessage(''))
  assert.deepEqual(Object.keys(emptyErrors), ['firstName', 'lastName', 'email', 'phonenumber', 'organizationName', 'message'])
  for (const msg of Object.values(emptyErrors)) assert.equal(msg, 'please enter')
  assert.deepEqual(validateContactMessage({
    ...createEmptyContactMessage('86'),
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    phonenumber: '13800000000',
    organizationName: 'Hospital',
    message: 'Need quote',
  }), {})

  // 白名单精确新增两项，未扩大范围
  assert.deepEqual([...MIGRATED_SHOP_LOGICAL_PATHS].slice(-4), ['/certifications', '/level-rules', '/about-medwish', '/contact-us'])
  assert.equal(MIGRATED_SHOP_LOGICAL_PATHS.length, 13)
})

test('B1.4 生产 SSR 与 SEO：Main、MX /mx/ 子路径、MX 独立 Host 首屏正文直出，Title/Description/Canonical/OG/JSON-LD 唯一准确', async (t) => {
  await buildTsModules()
  const server = await startNitroServer({ NUXT_MX_HOSTS: 'mx.medwish.test' })
  t.after(() => server.stop())

  for (const item of B14_PAGES) {
    const description = item.description
    for (const site of ['main', 'mx']) {
      const path = site === 'main' ? `/${item.slug}` : `/mx/${item.slug}`
      const canonicalUrl = `https://www.medwish.com${path}`
      const expectedTitle = `${item.title} | ${site === 'main' ? 'Medwish' : 'Medwish Mexico'}`
      const label = `${site.toUpperCase()} ${path}`
      const res = await httpRequest(server.port, `${path}?utm_source=b14`, {
        host: 'www.medwish.com',
        'x-forwarded-host': 'www.medwish.com',
        'user-agent': PC_UA,
      })
      assert.equal(res.status, 200, `${label} HTTP 200`)
      assertNoStackOrServerPathLeak(res.body, label)
      assertHeadContract(parseHeadFromHtml(res.body), expectedIndexableHead(site, path, expectedTitle, description), label)
      assert.equal(res.body.includes('style="font-size:'), false, `${label} SSR 不内联根字号`)

      // SSR 首屏正文完整直出，不依赖客户端挂载
      assert.ok(res.body.includes(`data-testid="${item.testId}"`), `${label} SSR 直出根节点`)
      if (item.slug === 'about-medwish') {
        for (const phrase of ['Be a health ambassador', 'Make Medical Care Easier', 'served150+ countries', '4,500+', 'Our Values and Behaviors', 'Customer Focus,', 'Mission committed']) {
          assert.ok(res.body.includes(phrase), `${label} SSR 直出 About 正文: ${phrase}`)
        }
        assert.equal((res.body.match(/class="bottom-box"/g) ?? []).length, 4, `${label} SSR 直出 4 个价值观卡片`)
      } else {
        for (const phrase of ['Contact Information', '0086 13073336659', 'info@medwish.com', 'vivianqian1991', 'Aoyang International Building', 'name="firstName"', 'name="lastName"', 'name="jobTitle"', 'name="email"', 'name="nation"', 'name="organizationName"', 'name="phonenumber"', 'name="message"', 'Reply within 12 hours', 'Send Message']) {
          assert.ok(res.body.includes(phrase), `${label} SSR 直出 Contact 内容: ${phrase}`)
        }
        assert.ok(!res.body.includes('href="skype:vivianqian1991?chat">Aoyang'), `${label} 地址不是 skype 链接`)
      }
      assertStaticPageJsonLd(res.body, { expectedType: item.jsonLdType, canonicalUrl, name: item.title, description }, label)
    }

    // MX 独立域名 Host：物理 /mx/<slug> 与逻辑 /<slug> 均输出 /mx/<slug> canonical
    for (const mxPath of [`/mx/${item.slug}`, `/${item.slug}`]) {
      const res = await httpRequest(server.port, mxPath, { host: 'mx.medwish.test', 'x-forwarded-host': 'mx.medwish.test', 'user-agent': PC_UA })
      assert.equal(res.status, 200, `MX-DOMAIN ${mxPath} HTTP 200`)
      const canonical = `https://www.medwish.com/mx/${item.slug}`
      assertHeadContract(
        parseHeadFromHtml(res.body),
        {
          ...expectedIndexableHead('mx', mxPath, `${item.title} | Medwish Mexico`, description),
          host: 'mx.medwish.test',
          canonical,
          og: { title: `${item.title} | Medwish Mexico`, description, url: canonical, type: 'website', site_name: 'Medwish Mexico', locale: 'en_US' },
          twitter: { card: 'summary', title: `${item.title} | Medwish Mexico`, description },
        },
        `MX-DOMAIN ${mxPath}`,
      )
      assertStaticPageJsonLd(res.body, { expectedType: item.jsonLdType, canonicalUrl: canonical, name: item.title, description }, `MX-DOMAIN ${mxPath}`)
    }
  }

  // 白名单边界：B1.5 及未迁移业务路由仍返回 404
  for (const path of ['/financing-services', '/product', '/search', '/login', '/register', '/cart', '/order']) {
    const res = await httpRequest(server.port, path, { host: 'www.medwish.com', 'x-forwarded-host': 'www.medwish.com', 'user-agent': PC_UA })
    assert.equal(res.status, 404, `未迁移 ${path} 仍被拦截为 404`)
  }
})

test('B1.4 真实 Chrome：1920/751/750/375 四档断点、零 Hydration 告警、SPA 与 Main/MX 切换、Mock 表单校验与提交、零生产写请求、无横向滚动与样式残留', async (t) => {
  assert.ok(chromePath, 'B1.4 requires local Chrome or Edge for real-browser verification')
  t.diagnostic(`Browser: ${await getBrowserVersion(chromePath)}`)

  let realWriteAttempts = []
  const server = await startNitroServer({
    NUXT_MX_HOSTS: 'mx.medwish.test',
    // 默认所有 SSR 内部 API 指向本地封闭端口；Mock 由浏览器 CDP Fetch 拦截精确返回
    NUXT_API_INTERNAL_BASE: 'http://127.0.0.1:1',
  })
  t.after(() => server.stop())

  await withHostProxy(server.port, (proxy) => {
    let proxyInstance = proxy
    return (async () => {
      // 在 Host 代理之外再包一层拦截：记录所有到达 Nitro 的 /dev-api 写请求（正常情况下应被 CDP Mock 完全拦截，0 到达）
      const browser = await launchBrowserSession(chromePath, [], ['--force-device-scale-factor=1'])
      t.after(() => browser.close())

      let mockFulfilledWrites = 0
      let unmockedWrites = 0
      const apiRequests = []
      await browser.send('Fetch.enable', { patterns: [{ urlPattern: '*://www.medwish.com/dev-api/*', requestStage: 'Request' }] })
      const offFetch = browser.onEvent('Fetch.requestPaused', async (params) => {
        const url = params.request.url
        const method = params.request.method
        apiRequests.push({ url, method, postData: params.request.postData ?? null })

        if (method === 'GET' && url.includes('/system/dict/data/type/cmef_sample_book')) {
          await browser.send('Fetch.fulfillRequest', {
            requestId: params.requestId,
            responseCode: 200,
            responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
            body: Buffer.from(JSON.stringify({ code: 200, msg: 'ok', data: [{ dictCode: 1, dictLabel: 'https://mock-example.invalid/cmef-book.pdf', dictValue: 'cmef_book_2026', status: '0' }] })).toString('base64'),
          })
          return
        }
        if (method === 'GET' && url.includes('/resource/country/list')) {
          await browser.send('Fetch.fulfillRequest', {
            requestId: params.requestId,
            responseCode: 200,
            responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
            body: Buffer.from(JSON.stringify({
              code: 200,
              msg: 'ok',
              data: [
                { countryId: 1, countryDomainName: 'us', countryEnglishName: 'United States', countryPhoneNumber: '1' },
                { countryId: 2, countryDomainName: 'mx', countryEnglishName: 'Mexico', countryPhoneNumber: '52' },
                { countryId: 3, countryDomainName: 'cn', countryEnglishName: 'China', countryPhoneNumber: '86' },
              ],
            })).toString('base64'),
          })
          return
        }
        if (method === 'POST' && url.includes('/shop/pm/contactUs')) {
          // 仅本地 Mock，绝不转发到任何真实后端
          mockFulfilledWrites++
          const postData = params.request.postData ?? ''
          const isFailureCase = postData.includes('fail@example.com')
          await browser.send('Fetch.fulfillRequest', {
            requestId: params.requestId,
            responseCode: 200,
            responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
            body: Buffer.from(JSON.stringify(isFailureCase
              ? { code: 500, msg: 'Mock validation failure', data: null }
              : { code: 200, msg: '操作成功', data: true })).toString('base64'),
          })
          return
        }
        // 其他请求直接放行给本地 Nitro（不会出网）；任何未命中 Mock 的写请求单独记录并失败
        if (method !== 'GET') unmockedWrites++
        await browser.send('Fetch.continueRequest', { requestId: params.requestId })
      })
      t.after(() => offFetch?.())

      const assertNoErrors = async (label) => {
        await browser.waitTwoFrames()
        const warnings = await browser.evalInPage('window.__vueWarnings || []')
        assert.deepEqual(warnings, [], `${label} Vue Hydration/渲染告警必须为 0`)
        assert.deepEqual(browser.consoleErrors, [], `${label} console.error 必须为 0`)
      }

      const assertNoHorizontalScroll = async (label) => {
        const dims = await browser.evalInPage(`({
          innerWidth: window.innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
          bodyScrollWidth: document.body.scrollWidth,
        })`)
        assert.ok(dims.scrollWidth <= dims.innerWidth + 1, `${label} 无横向滚动: ${JSON.stringify(dims)}`)
        assert.ok(dims.bodyScrollWidth <= dims.innerWidth + 1, `${label} body 无横向滚动: ${JSON.stringify(dims)}`)
      }

      const setViewport = async (width, height = 900) => {
        await browser.send('Emulation.setDeviceMetricsOverride', {
          width,
          height,
          deviceScaleFactor: 1,
          mobile: width <= 750,
        })
        await browser.waitTwoFrames()
      }

      const assertBrowserJsonLd = async ({ expectedType, canonicalUrl, name, description }, label) => {
        const scripts = await browser.evalInPage(`Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map((el) => el.textContent || '')`)
        assert.equal(scripts.length, 1, `${label} DOM 必须且仅有一个 JSON-LD script`)
        const parsed = JSON.parse(scripts[0])
        const graph = parsed['@graph']
        assert.ok(Array.isArray(graph), `${label} DOM JSON-LD 包含 @graph 数组`)
        assert.equal(graph.length, 2, `${label} DOM JSON-LD @graph 仅包含页面节点与 Organization`)
        const pageNode = graph.find((node) => node['@type'] === expectedType)
        const org = graph.find((node) => node['@type'] === 'Organization')
        assert.ok(pageNode, `${label} DOM 包含 ${expectedType} 节点`)
        assert.equal(pageNode.url, canonicalUrl, `${label} DOM ${expectedType}.url`)
        assert.equal(pageNode.name, name, `${label} DOM ${expectedType}.name`)
        assert.equal(pageNode.keywords, name, `${label} DOM ${expectedType}.keywords`)
        assert.equal(pageNode.description, description, `${label} DOM ${expectedType}.description`)
        assert.ok(org, `${label} DOM 包含 Organization 节点`)
        assert.equal(org.name, 'MedWish')
      }

      // ---------- 1. 四档断点（1920 / 751 / 750 / 375）PC/H5 渲染与 About 动态外链 ----------
      for (const width of [1920, 751, 750, 375]) {
        await setViewport(width, 900)
        await browser.navigate('http://www.medwish.com/about-medwish')
        await browser.waitOrThrow(() => browser.evalInPage(`Boolean(document.querySelector('[data-testid="static-page-about-medwish"]') && window.innerWidth === ${width})`), `About ${width}px 加载`)
        assertHeadTimeline(await browser.evalInPage('window.__headTimeline'), expectedIndexableHead('main', '/about-medwish', 'About Medwish.com | Medwish', EXPECTED_ABOUT_DESCRIPTION), `About ${width}px`)
        assertHeadContract(normalizeBrowserSnapshot(await getSettledHeadSnapshot(browser)), expectedIndexableHead('main', '/about-medwish', 'About Medwish.com | Medwish', EXPECTED_ABOUT_DESCRIPTION), `About ${width}px`)
        await assertBrowserJsonLd({ expectedType: 'AboutPage', canonicalUrl: 'https://www.medwish.com/about-medwish', name: 'About Medwish.com', description: EXPECTED_ABOUT_DESCRIPTION }, `About ${width}px`)

        const aboutLayout = await browser.evalInPage(`(() => {
          const page = document.querySelector('[data-testid="static-page-about-medwish"]');
          return {
            heroVisible: getComputedStyle(document.querySelector('.top-image-cont')).display !== 'none',
            hasPcHeader: Boolean(document.querySelector('header.com-head')),
            hasMobileHeader: Boolean(document.querySelector('.com-head-warp, .mobile-nav-bar-wrap')),
            mobileNavBarTitle: document.querySelector('.mobile-nav-bar .nav-title, .mobile-nav-bar [class*="title"]')?.textContent?.trim() ?? null,
            rootFontSize: getComputedStyle(document.documentElement).fontSize,
            pageFontSize: getComputedStyle(page).fontSize,
            visionText: document.querySelector('[data-testid="about-vision"]').textContent.replace(/\\s+/g, ' ').trim(),
            missionText: document.querySelector('[data-testid="about-mission"]').textContent.replace(/\\s+/g, ' ').trim(),
            valuesCount: document.querySelectorAll('.bottom-box').length,
            isPc: ${getNuxtAppExpr} ? window.innerWidth > 750 : null,
          };
        })()`)
        assert.equal(aboutLayout.heroVisible, width > 750, `About ${width}px 顶部 Banner 显隐符合 750 断点`)
        assert.equal(aboutLayout.hasPcHeader, width > 750, `About ${width}px PC Header 显隐`)
        assert.equal(aboutLayout.hasMobileHeader, width <= 750, `About ${width}px H5 导航栏显隐`)
        if (width <= 750) {
          assert.equal(aboutLayout.mobileNavBarTitle, 'About MedWish.com', 'About H5 NavBar 标题与旧站一致')
        }
        assert.equal(aboutLayout.pageFontSize, '16px', `About ${width}px 固定 px 容器不受 rem 根字号放大`)
        assert.equal(aboutLayout.visionText, 'Our VisionBe a health ambassador')
        assert.equal(aboutLayout.missionText, 'Our MissionMake Medical Care Easier')
        assert.equal(aboutLayout.valuesCount, 4)
        await assertNoHorizontalScroll(`About ${width}px`)
        await assertNoErrors(`About ${width}px`)

        // 动态字典外链：Mock 字典返回首条 dictLabel，点击触发 window.open 对应地址
        const opened = await browser.evalInPage(`(async () => {
          window.__opened = [];
          const orig = window.open;
          window.open = (u) => { window.__opened.push(u); return null; };
          for (let i = 0; i < 30 && !window.__opened.length; i++) {
            document.querySelector('[data-testid="about-sample-book-trigger"]').click();
            await new Promise((r) => setTimeout(r, 50));
          }
          window.open = orig;
          return window.__opened;
        })()`)
        assert.deepEqual(opened, ['https://mock-example.invalid/cmef-book.pdf'], `About ${width}px 点击标题使用字典动态链接`)

        // Contact Us
        await browser.navigate('http://www.medwish.com/contact-us')
        await browser.waitOrThrow(() => browser.evalInPage(`Boolean(document.querySelector('[data-testid="static-page-contact-us"]') && window.innerWidth === ${width})`), `Contact ${width}px 加载`)
        assertHeadContract(normalizeBrowserSnapshot(await getSettledHeadSnapshot(browser)), expectedIndexableHead('main', '/contact-us', 'Contact Us | Medwish', EXPECTED_CONTACT_DESCRIPTION), `Contact ${width}px`)
        await assertBrowserJsonLd({ expectedType: 'ContactPage', canonicalUrl: 'https://www.medwish.com/contact-us', name: 'Contact Us', description: EXPECTED_CONTACT_DESCRIPTION }, `Contact ${width}px`)
        const contactLayout = await browser.evalInPage(`(() => {
          const fields = Array.from(document.querySelectorAll('[data-testid="contact-form"] [data-field]')).map((el) => el.getAttribute('data-field'));
          const address = document.querySelector('[data-testid="contact-address"]');
          const socialLinks = Array.from(document.querySelectorAll('.message-form-cont ~ * .social-btn, .contact-left .social-btn')).map((el) => el.getAttribute('aria-label'));
          const telLinks = Array.from(document.querySelectorAll('.contact-left-item a')).map((el) => el.getAttribute('href'));
          return {
            fields,
            addressTag: address.querySelector('.contact-address').tagName,
            addressText: address.textContent.replace(/\\s+/g, ' ').trim(),
            addressHasSkypeLink: Boolean(address.querySelector('a[href^="skype:"]')),
            socialLinks,
            telLinks,
            pcSubmit: Boolean(document.querySelector('.com-van-btn')),
            leftFloat: getComputedStyle(document.querySelector('.contact-left')).float,
          };
        })()`)
        const expectedFieldOrder = width > 750
          ? ['firstName', 'lastName', 'jobTitle', 'email', 'nation', 'organizationName', 'countryPhonenumber', 'phonenumber', 'message']
          : ['firstName', 'lastName', 'jobTitle', 'email', 'nation', 'countryPhonenumberStr', 'phonenumber', 'organizationName', 'message']
        assert.deepEqual(contactLayout.fields, expectedFieldOrder, `Contact ${width}px 表单字段顺序与旧站 PC/H5 一致`)
        assert.equal(contactLayout.addressTag, 'DIV', `Contact ${width}px 地址为纯文本容器`)
        assert.equal(contactLayout.addressHasSkypeLink, false, `Contact ${width}px 地址不恢复错误的 skype 链接`)
        assert.ok(contactLayout.addressText.includes('Aoyang International Building,Yangshe Town,Zhangjiagang,Jiangsu Province'))
        assert.deepEqual(contactLayout.socialLinks, ['Facebook', 'Instagram', 'X'], `Contact ${width}px 社媒按钮与旧站 comLinkOutObj[2..4] 对应`)
        assert.deepEqual(contactLayout.telLinks.slice(0, 4), [
          'tel:+862013073336659',
          'tel:008651256382825',
          'mailto:info@medwish.com',
          'https://wa.me/+8613073336659',
        ], `Contact ${width}px 电话/邮箱/WhatsApp 链接准确`)
        assert.equal(contactLayout.telLinks[4], 'skype:vivianqian1991?chat')
        assert.equal(contactLayout.leftFloat, width > 850 ? 'left' : 'none', `Contact ${width}px 左侧卡片布局`)
        await assertNoHorizontalScroll(`Contact ${width}px`)
        await assertNoErrors(`Contact ${width}px`)
      }

      // ---------- 2. About <-> Contact Us SPA 跳转 + Main/MX 站点切换 + 样式清理 ----------
      await setViewport(1920, 900)
      await browser.navigate('http://www.medwish.com/about-medwish')
      await browser.waitOrThrow(() => browser.evalInPage(`Boolean(document.querySelector('[data-testid="static-page-about-medwish"]'))`))
      await browser.evalInPage(`document.querySelector('[data-testid="footer-contact-us"]').scrollIntoView()`)
      const spaBaseline1 = await captureSpaBaseline(browser, proxyInstance)
      await browser.evalInPage(`document.querySelector('[data-testid="footer-contact-us"]').click()`)
      await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/contact-us' && Boolean(document.querySelector('[data-testid="static-page-contact-us"]'))`))
      await assertSameDocumentSpa(browser, proxyInstance, spaBaseline1, 'About -> Contact Us SPA')
      assertHeadContract(normalizeBrowserSnapshot(await getSettledHeadSnapshot(browser)), expectedIndexableHead('main', '/contact-us', 'Contact Us | Medwish', EXPECTED_CONTACT_DESCRIPTION), 'SPA /contact-us')
      await assertBrowserJsonLd({ expectedType: 'ContactPage', canonicalUrl: 'https://www.medwish.com/contact-us', name: 'Contact Us', description: EXPECTED_CONTACT_DESCRIPTION }, 'SPA /contact-us')

      await browser.evalInPage(`${getNuxtAppExpr}.router.push('/mx/about-medwish')`)
      await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/mx/about-medwish' && Boolean(document.querySelector('[data-testid="static-page-about-medwish"]'))`))
      assert.equal(await browser.evalInPage(`${getNuxtAppExpr}.router.currentRoute.value.name`), 'mx-about-medwish')
      assert.equal(await browser.evalInPage(`${getNuxtAppExpr}.pinia.state.value.app.currency`), 'MXN', 'Main -> MX 自动切换 MXN')
      assertHeadContract(normalizeBrowserSnapshot(await getSettledHeadSnapshot(browser)), expectedIndexableHead('mx', '/mx/about-medwish', 'About Medwish.com | Medwish Mexico', EXPECTED_ABOUT_DESCRIPTION), 'SPA Main -> MX /mx/about-medwish')
      await assertBrowserJsonLd({ expectedType: 'AboutPage', canonicalUrl: 'https://www.medwish.com/mx/about-medwish', name: 'About Medwish.com', description: EXPECTED_ABOUT_DESCRIPTION }, 'SPA Main -> MX /mx/about-medwish')

      await browser.evalInPage(`${getNuxtAppExpr}.router.push('/contact-us')`)
      await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/contact-us' && !document.querySelector('[data-testid="static-page-about-medwish"]')`))
      assert.equal(await browser.evalInPage(`${getNuxtAppExpr}.pinia.state.value.app.currency`), 'USD', 'MX -> Main 自动恢复 USD')
      assertHeadContract(normalizeBrowserSnapshot(await getSettledHeadSnapshot(browser)), expectedIndexableHead('main', '/contact-us', 'Contact Us | Medwish', EXPECTED_CONTACT_DESCRIPTION), 'SPA MX -> Main /contact-us')
      await assertBrowserJsonLd({ expectedType: 'ContactPage', canonicalUrl: 'https://www.medwish.com/contact-us', name: 'Contact Us', description: EXPECTED_CONTACT_DESCRIPTION }, 'SPA MX -> Main /contact-us')

      // 刷新与返回操作（PC）
      await browser.evalInPage(`history.back()`)
      await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/mx/about-medwish' && Boolean(document.querySelector('[data-testid="static-page-about-medwish"]'))`))
      assertHeadContract(normalizeBrowserSnapshot(await getSettledHeadSnapshot(browser)), expectedIndexableHead('mx', '/mx/about-medwish', 'About Medwish.com | Medwish Mexico', EXPECTED_ABOUT_DESCRIPTION), 'PC history.back -> /mx/about-medwish')
      await assertBrowserJsonLd({ expectedType: 'AboutPage', canonicalUrl: 'https://www.medwish.com/mx/about-medwish', name: 'About Medwish.com', description: EXPECTED_ABOUT_DESCRIPTION }, 'PC history.back -> /mx/about-medwish')
      await browser.navigate('http://www.medwish.com/mx/about-medwish')
      await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/mx/about-medwish' && Boolean(document.querySelector('[data-testid="static-page-about-medwish"]'))`))
      assertHeadContract(normalizeBrowserSnapshot(await getSettledHeadSnapshot(browser)), expectedIndexableHead('mx', '/mx/about-medwish', 'About Medwish.com | Medwish Mexico', EXPECTED_ABOUT_DESCRIPTION), 'PC reload /mx/about-medwish')
      await assertBrowserJsonLd({ expectedType: 'AboutPage', canonicalUrl: 'https://www.medwish.com/mx/about-medwish', name: 'About Medwish.com', description: EXPECTED_ABOUT_DESCRIPTION }, 'PC reload /mx/about-medwish')
      await assertNoErrors('SPA 跨页与跨站切换')

      // H5 375px 两页往返、跨站切换、返回与刷新
      await setViewport(375, 812)
      await browser.navigate('http://www.medwish.com/about-medwish')
      await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/about-medwish' && Boolean(document.querySelector('[data-testid="static-page-about-medwish"]'))`))
      await browser.evalInPage(`${getNuxtAppExpr}.router.push('/contact-us')`)
      await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/contact-us' && Boolean(document.querySelector('[data-testid="static-page-contact-us"]'))`))
      assertHeadContract(normalizeBrowserSnapshot(await getSettledHeadSnapshot(browser)), expectedIndexableHead('main', '/contact-us', 'Contact Us | Medwish', EXPECTED_CONTACT_DESCRIPTION), 'H5 SPA /contact-us')
      await assertBrowserJsonLd({ expectedType: 'ContactPage', canonicalUrl: 'https://www.medwish.com/contact-us', name: 'Contact Us', description: EXPECTED_CONTACT_DESCRIPTION }, 'H5 SPA /contact-us')
      await browser.evalInPage(`${getNuxtAppExpr}.router.push('/mx/contact-us')`)
      await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/mx/contact-us' && Boolean(document.querySelector('[data-testid="static-page-contact-us"]'))`))
      assertHeadContract(normalizeBrowserSnapshot(await getSettledHeadSnapshot(browser)), expectedIndexableHead('mx', '/mx/contact-us', 'Contact Us | Medwish Mexico', EXPECTED_CONTACT_DESCRIPTION), 'H5 SPA Main -> MX /mx/contact-us')
      await assertBrowserJsonLd({ expectedType: 'ContactPage', canonicalUrl: 'https://www.medwish.com/mx/contact-us', name: 'Contact Us', description: EXPECTED_CONTACT_DESCRIPTION }, 'H5 SPA Main -> MX /mx/contact-us')
      await browser.evalInPage(`history.back()`)
      await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/contact-us' && Boolean(document.querySelector('[data-testid="static-page-contact-us"]'))`))
      assertHeadContract(normalizeBrowserSnapshot(await getSettledHeadSnapshot(browser)), expectedIndexableHead('main', '/contact-us', 'Contact Us | Medwish', EXPECTED_CONTACT_DESCRIPTION), 'H5 history.back -> /contact-us')
      await assertBrowserJsonLd({ expectedType: 'ContactPage', canonicalUrl: 'https://www.medwish.com/contact-us', name: 'Contact Us', description: EXPECTED_CONTACT_DESCRIPTION }, 'H5 history.back -> /contact-us')
      await browser.navigate('http://www.medwish.com/contact-us')
      await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/contact-us' && Boolean(document.querySelector('[data-testid="static-page-contact-us"]'))`))
      assertHeadContract(normalizeBrowserSnapshot(await getSettledHeadSnapshot(browser)), expectedIndexableHead('main', '/contact-us', 'Contact Us | Medwish', EXPECTED_CONTACT_DESCRIPTION), 'H5 reload /contact-us')
      await assertBrowserJsonLd({ expectedType: 'ContactPage', canonicalUrl: 'https://www.medwish.com/contact-us', name: 'Contact Us', description: EXPECTED_CONTACT_DESCRIPTION }, 'H5 reload /contact-us')
      await assertNoErrors('H5 SPA 跨页跨站与返回刷新')
      await setViewport(1920, 900)

      // MX 独立 Host 浏览器直开与 SSR Hydration 零告警验证
      await browser.navigate('http://mx.medwish.test/about-medwish')
      await browser.waitOrThrow(() => browser.evalInPage(`location.host === 'mx.medwish.test' && Boolean(document.querySelector('[data-testid="static-page-about-medwish"]'))`))
      await browser.waitTwoFrames()
      assertHeadContract(normalizeBrowserSnapshot(await getSettledHeadSnapshot(browser)), {
        ...expectedIndexableHead('mx', '/about-medwish', 'About Medwish.com | Medwish Mexico', EXPECTED_ABOUT_DESCRIPTION),
        host: 'mx.medwish.test',
        canonical: 'https://www.medwish.com/mx/about-medwish',
        og: { title: 'About Medwish.com | Medwish Mexico', description: EXPECTED_ABOUT_DESCRIPTION, url: 'https://www.medwish.com/mx/about-medwish', type: 'website', site_name: 'Medwish Mexico', locale: 'en_US' },
        twitter: { card: 'summary', title: 'About Medwish.com | Medwish Mexico', description: EXPECTED_ABOUT_DESCRIPTION },
      }, 'MX 独立 Host /about-medwish')
      await assertBrowserJsonLd({ expectedType: 'AboutPage', canonicalUrl: 'https://www.medwish.com/mx/about-medwish', name: 'About Medwish.com', description: EXPECTED_ABOUT_DESCRIPTION }, 'MX 独立 Host /about-medwish')
      await assertNoErrors('MX 独立 Host /about-medwish Hydration')
      await browser.navigate('http://mx.medwish.test/contact-us')
      await browser.waitOrThrow(() => browser.evalInPage(`location.host === 'mx.medwish.test' && Boolean(document.querySelector('[data-testid="static-page-contact-us"]'))`))
      await browser.waitTwoFrames()
      assertHeadContract(normalizeBrowserSnapshot(await getSettledHeadSnapshot(browser)), {
        ...expectedIndexableHead('mx', '/contact-us', 'Contact Us | Medwish Mexico', EXPECTED_CONTACT_DESCRIPTION),
        host: 'mx.medwish.test',
        canonical: 'https://www.medwish.com/mx/contact-us',
        og: { title: 'Contact Us | Medwish Mexico', description: EXPECTED_CONTACT_DESCRIPTION, url: 'https://www.medwish.com/mx/contact-us', type: 'website', site_name: 'Medwish Mexico', locale: 'en_US' },
        twitter: { card: 'summary', title: 'Contact Us | Medwish Mexico', description: EXPECTED_CONTACT_DESCRIPTION },
      }, 'MX 独立 Host /contact-us')
      await assertBrowserJsonLd({ expectedType: 'ContactPage', canonicalUrl: 'https://www.medwish.com/mx/contact-us', name: 'Contact Us', description: EXPECTED_CONTACT_DESCRIPTION }, 'MX 独立 Host /contact-us')
      await assertNoHorizontalScroll('MX 独立 Host /contact-us')
      await assertNoErrors('MX 独立 Host /contact-us Hydration')

      // ---------- 3. Mock 表单：必填校验 -> 联动国家/区号 -> 成功提示与参数结构 -> 失败提示 ----------
      await browser.navigate('http://www.medwish.com/contact-us')
      await browser.waitOrThrow(() => browser.evalInPage(`Boolean(document.querySelector('[data-testid="static-page-contact-us"]'))`))

      // 空表单提交：6 个必填项全部显示 please enter，且不发送 POST
      const beforeEmpty = apiRequests.length
      await browser.evalInPage(`document.querySelector('[data-testid="contact-submit"]').click()`)
      await browser.waitOrThrow(() => browser.evalInPage(`document.querySelectorAll('[data-error-for]').length === 6`))
      const emptyState = await browser.evalInPage(`({
        messages: Array.from(document.querySelectorAll('[data-error-for]')).map((el) => el.textContent.trim()),
        hasStatus: Boolean(document.querySelector('[data-testid="contact-form-status"]')),
      })`)
      assert.deepEqual(emptyState.messages, ['please enter', 'please enter', 'please enter', 'please enter', 'please enter', 'please enter'])
      assert.equal(emptyState.hasStatus, false, '校验失败不显示成功提示')
      assert.equal(apiRequests.slice(beforeEmpty).filter((r) => r.method !== 'GET').length, 0, '校验失败不发起任何写请求')

      // 填写表单（国家与区号联动）
      await browser.evalInPage(`(async () => {
        const setVal = (sel, val) => {
          const el = document.querySelector(sel);
          el.value = val;
          el.dispatchEvent(new Event('input', { bubbles: true }));
        };
        setVal('[data-field="firstName"]', 'Ada');
        setVal('[data-field="lastName"]', 'Lovelace');
        setVal('[data-field="jobTitle"]', 'Procurement Lead');
        setVal('[data-field="email"]', 'buyer@example.com');
        setVal('[data-field="organizationName"]', 'General Hospital');
        setVal('[data-field="phonenumber"]', '5551234567');
        setVal('[data-field="message"]', 'Need ICU equipment quotation');
        const nationSel = document.querySelector('.select-wrap select');
        nationSel.value = 'Mexico';
        nationSel.dispatchEvent(new Event('change', { bubbles: true }));
        await new Promise((r) => setTimeout(r, 50));
      })()`)
      const linkedDial = await browser.evalInPage(`document.querySelector('[data-field="countryPhonenumber"]').value`)
      assert.equal(linkedDial, '52', '选择 Nation=Mexico 自动联动区号 52')

      await browser.evalInPage(`document.querySelector('[data-testid="contact-submit"]').click()`)
      await browser.waitOrThrow(() => browser.evalInPage(`document.querySelector('[data-testid="contact-form-status"]')?.classList.contains('success')`), 'Mock 提交成功提示')
      const postCall = apiRequests.find((r) => r.method === 'POST' && r.url.includes('/shop/pm/contactUs'))
      assert.ok(postCall, '捕获到 Mock POST /shop/pm/contactUs')
      assert.deepEqual(JSON.parse(postCall.postData), {
        firstName: 'Ada',
        lastName: 'Lovelace',
        jobTitle: 'Procurement Lead',
        email: 'buyer@example.com',
        nation: 'Mexico',
        nationStr: 'Mexico',
        countryPhonenumber: '52',
        countryPhonenumberStr: 'Mexico',
        phonenumber: '5551234567',
        organizationName: 'General Hospital',
        message: 'Need ICU equipment quotation',
      }, '提交参数结构与旧站 messageFormSub 完全一致')
      assert.equal(await browser.evalInPage(`document.querySelector('[data-testid="contact-form-status"]').textContent.trim()`), 'successfully submitted')
      assert.equal(await browser.evalInPage(`document.querySelector('[data-field="firstName"]').value`), '', '成功后清空表单')

      // 业务失败：显示后端错误，不伪装成功
      await browser.evalInPage(`(async () => {
        const setVal = (sel, val) => {
          const el = document.querySelector(sel);
          el.value = val;
          el.dispatchEvent(new Event('input', { bubbles: true }));
        };
        setVal('[data-field="firstName"]', 'Grace');
        setVal('[data-field="lastName"]', 'Hopper');
        setVal('[data-field="email"]', 'fail@example.com');
        setVal('[data-field="organizationName"]', 'Navy Lab');
        setVal('[data-field="phonenumber"]', '5550001111');
        setVal('[data-field="message"]', 'Failure path test');
        document.querySelector('[data-testid="contact-submit"]').click();
      })()`)
      await browser.waitOrThrow(() => browser.evalInPage(`document.querySelector('[data-testid="contact-form-status"]')?.classList.contains('error')`), 'Mock 提交失败提示')
      assert.equal(await browser.evalInPage(`document.querySelector('[data-testid="contact-form-status"]').textContent.trim()`), 'Mock validation failure')

      // H5 375px 底部国家/区号 Picker 交互
      await setViewport(375, 812)
      await browser.navigate('http://www.medwish.com/contact-us')
      await browser.waitOrThrow(() => browser.evalInPage(`Boolean(document.querySelector('.h5-picker-trigger'))`))
      await browser.evalInPage(`document.querySelector('[data-field="nation"]').click()`)
      await browser.waitOrThrow(() => browser.evalInPage(`Boolean(document.querySelector('.picker-overlay'))`))
      await browser.evalInPage(`Array.from(document.querySelectorAll('.picker-list li')).find((el) => el.textContent.includes('Mexico')).click()`)
      await browser.waitOrThrow(() => browser.evalInPage(`!document.querySelector('.picker-overlay')`))
      assert.equal(await browser.evalInPage(`document.querySelector('[data-field="nation"]').value`), 'Mexico')
      assert.equal(await browser.evalInPage(`document.querySelector('[data-field="countryPhonenumberStr"]').textContent.trim().replace(/\\s*›$/, '')`), 'Mexico')
      assert.equal(await browser.evalInPage(`document.querySelector('.dial-prefix').textContent.trim()`), '+52')
      await assertNoHorizontalScroll('Contact H5 375px')
      await assertNoErrors('Contact H5 375px')

      assert.equal(mockFulfilledWrites, 2, '成功/失败两条提交路径均由本地 CDP Mock 返回')
      assert.equal(unmockedWrites, 0, '无任何未 Mock 的写请求放行到后端')
      assert.deepEqual(realWriteAttempts, [], '无任何真实生产后端写请求')
      assert.deepEqual(browser.consoleErrors, [], '全流程 console 无错误')
    })()
  })
})
