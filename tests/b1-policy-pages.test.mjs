import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { isAbsolute, resolve } from 'node:path'
import { createPinia, setActivePinia } from 'pinia'
import { buildTsModules } from './helpers/build-ts.mjs'
import { startNitroServer, httpRequest } from './helpers/http.mjs'
import {
  launchBrowserSession,
  withHostProxy,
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
  readBundledLegacyStatic,
  readExternalLegacyStatic,
} from './helpers/legacy-static-fingerprints.mjs'
import { STATIC_PAGE_DESCRIPTIONS } from '../node_modules/.cache/medwish-tests/static-pages-seo.mjs'
import { useDialogStore } from '../node_modules/.cache/medwish-tests/dialog-store.mjs'

const chromePath = findChrome()

const rootDir = resolve(import.meta.dirname, '..')
const getNuxtAppExpr = `(() => {
  const nuxtApp = window.useNuxtApp?.() ?? document.querySelector('#__nuxt')?.__vue_app__?.$nuxt;
  if (!nuxtApp) throw new Error('Nuxt app instance is not accessible');
  const router = nuxtApp.$router ?? nuxtApp.vueApp?.config?.globalProperties?.$router ?? window.$nuxt?.$router;
  const pinia = nuxtApp.$pinia ?? nuxtApp.vueApp?.config?.globalProperties?.$pinia ?? window.$nuxt?.$pinia;
  return { hooks: nuxtApp.hooks, router, pinia };
})()`

const BUNDLED_LEGACY_DIR = resolve(rootDir, 'tests/fixtures/legacy-shop-static')
// 仅测试负向验证用：覆盖内置样本目录路径，默认未设置时无行为变化
const EFFECTIVE_BUNDLED_LEGACY_DIR = process.env.LEGACY_BUNDLED_DIR_OVERRIDE?.trim()
  ? resolve(rootDir, process.env.LEGACY_BUNDLED_DIR_OVERRIDE.trim())
  : BUNDLED_LEGACY_DIR

function resolveLegacyStaticDir() {
  const override = process.env.LEGACY_SHOP_DIR?.trim()
  if (!override) return EFFECTIVE_BUNDLED_LEGACY_DIR
  const candidate = isAbsolute(override) ? override : resolve(rootDir, override)
  if (existsSync(resolve(candidate, 'privacyPolicy.vue'))) return candidate
  const nested = resolve(candidate, 'src/views/shop/static')
  if (existsSync(resolve(nested, 'privacyPolicy.vue'))) return nested
  // 显式指定的来源缺失必须报错，不得退回内置样本
  throw new Error(`LEGACY_SHOP_DIR 指定的旧站静态目录不存在: ${candidate}`)
}

// 按来源读取旧站静态源码：内置目录严格按原始字节校验；外部目录允许纯 LF/CRLF 并统一为 CRLF 计量
function readLegacyStatic(legacyDir, file) {
  if (legacyDir === EFFECTIVE_BUNDLED_LEGACY_DIR) {
    return readBundledLegacyStatic(legacyDir, file)
  }
  return readExternalLegacyStatic(legacyDir, file, LEGACY_SOURCE_LABEL)
}

const LEGACY_DIR = resolveLegacyStaticDir()
const LEGACY_SOURCE_LABEL = LEGACY_DIR === EFFECTIVE_BUNDLED_LEGACY_DIR
  ? 'bundled-fixture'
  : `LEGACY_SHOP_DIR (${LEGACY_DIR})`

const POLICY_PAGES = [
  {
    slug: 'privacy-policy',
    legacyFile: 'privacyPolicy.vue',
    legacyLines: 359,
    legacyBytes: 15050,
    testId: 'static-page-privacy-policy',
    h1: 'Privacy Policy',
    metaTitle: 'Privacy Policy',
    keywords: 'Privacy Policy',
    navBarTitle: 'Privacy Policy',
    sections: 9,
    ul: 7,
    ol: 0,
    tableRows: 5,
    noteBox: 1,
    keyPhrases: [
      'MedWish respects your privacy.',
      'Account & business information',
      'We do not sell your information.',
      'If you are located in the EU/EEA',
      'For privacy requests (access, correction, deletion), please include "Privacy Request" in the subject line.',
    ],
    jsonLdName: 'Privacy Policy',
    hasLegacyJsonLd: true,
    embedded: true,
  },
  {
    slug: 'terms-and-conditions',
    legacyFile: 'termsConditions.vue',
    legacyLines: 322,
    legacyBytes: 14466,
    testId: 'static-page-terms-and-conditions',
    h1: 'Terms of Service',
    metaTitle: 'Terms And Conditions',
    keywords: 'Terms And Conditions',
    navBarTitle: 'Terms & Conditions',
    sections: 10,
    ul: 7,
    ol: 0,
    tableRows: 0,
    noteBox: 1,
    keyPhrases: [
      'Welcome to MedWish.',
      'Medical device regulations vary by country.',
      'MedWish\'s aggregate liability arising from or related to these terms shall not exceed',
      'Changes to These Terms & Contact',
    ],
    jsonLdName: 'Terms And Conditions',
    hasLegacyJsonLd: true,
    embedded: true,
  },
  {
    slug: 'shipping-policy',
    legacyFile: 'shippingPolicy.vue',
    legacyLines: 362,
    legacyBytes: 15243,
    testId: 'static-page-shipping-policy',
    h1: 'Shipping & Delivery Policy',
    metaTitle: 'Shipping Policy',
    keywords: 'Shipping Policy',
    navBarTitle: 'Shipping Policy',
    sections: 9,
    ul: 6,
    ol: 0,
    tableRows: 4,
    noteBox: 2,
    keyPhrases: [
      'MedWish is committed to delivering medical equipment and consumables',
      'dispatched within 3–7 business days',
      'Sea freight (FCL/LCL)',
      '25–45 days, varies by destination port',
      'International express (DHL / UPS / FedEx)',
      'we handle freight, import duties and taxes for a door-to-door experience',
    ],
    jsonLdName: 'Shipping Policy',
    hasLegacyJsonLd: true,
    embedded: false,
  },
  {
    slug: 'return-and-refund-policy',
    legacyFile: 'returnAndRefundPolicy.vue',
    legacyLines: 358,
    legacyBytes: 15791,
    testId: 'static-page-return-and-refund-policy',
    h1: 'Return & Refund Policy',
    metaTitle: 'Return And Refund Policy',
    keywords: 'Return And Refund Policy',
    navBarTitle: 'Return and Refund Policy',
    sections: 8,
    ul: 5,
    ol: 1,
    tableRows: 5,
    noteBox: 1,
    keyPhrases: [
      'We stand behind the quality of every product we ship.',
      'Do not return any item before receiving approval',
      'Credit toward a future order',
      'typically 5–10 business days',
    ],
    jsonLdName: 'Return And Refund Policy',
    hasLegacyJsonLd: true,
    embedded: false,
  },
  {
    slug: 'transaction-rules',
    legacyFile: 'transactionRules.vue',
    legacyLines: 369,
    legacyBytes: 16162,
    testId: 'static-page-transaction-rules',
    h1: 'Transaction Rules',
    metaTitle: 'Transaction Rules',
    keywords: 'Transaction Rules',
    navBarTitle: 'Transaction Rules',
    sections: 8,
    ul: 6,
    ol: 0,
    tableRows: 0,
    noteBox: 2,
    steps: 5,
    keyPhrases: [
      'These Transaction Rules govern how orders are placed, confirmed, paid, and completed on medwish.com.',
      'Inquiry / Order',
      'Anti-fraud notice:',
      'MedWish will never ask you to change the beneficiary bank account via informal channels',
    ],
    jsonLdName: 'Transaction Rules',
    hasLegacyJsonLd: true,
    embedded: false,
  },
  {
    slug: 'pntellectual-property-policy',
    legacyFile: 'pntellectualPropertyPolicy.vue',
    legacyLines: 203,
    legacyBytes: 9642,
    testId: 'static-page-pntellectual-property-policy',
    h1: 'Intellectual Property Policy',
    metaTitle: 'Intellectual Property Policy',
    keywords: null,
    navBarTitle: 'Pntellectual Property Policy',
    sections: 8,
    ul: 6,
    ol: 1,
    tableRows: 0,
    noteBox: 1,
    keyPhrases: [
      'MedWish respects intellectual property rights — ours, our partners\', and yours.',
      'Distributors and partners:',
      '"IP Infringement Notice"',
      'We review complete notices within 5 business days',
    ],
    jsonLdName: 'Intellectual Property Policy',
    hasLegacyJsonLd: false,
    embedded: false,
  },
  {
    slug: 'logistics-terms',
    legacyFile: 'logisticsTerms.vue',
    legacyLines: 259,
    legacyBytes: 12066,
    testId: 'static-page-logistics-terms',
    h1: 'Logistics Terms',
    metaTitle: 'Logistics Terms',
    keywords: null,
    navBarTitle: 'Logistics Terms',
    sections: 9,
    ul: 7,
    ol: 0,
    tableRows: 5,
    noteBox: 1,
    keyPhrases: [
      'MedWish supports the following Incoterms® (ICC 2020).',
      'EXW (Ex Works)',
      'DDP (Delivered Duty Paid)',
      'Demurrage, detention, storage, or re-delivery charges',
    ],
    jsonLdName: 'Logistics Terms',
    hasLegacyJsonLd: false,
    embedded: false,
  },
]

function decodeEntities(text) {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&reg;/g, '®')
    .replace(/&copy;/g, '©')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
}

function stripTags(html) {
  return decodeEntities(html.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
}

function extractBodyInner(html) {
  const start = html.indexOf('<div class="body-div">')
  assert.ok(start >= 0, '存在 .body-div')
  const tplEnd = html.indexOf('</template>')
  return html.slice(start, tplEnd)
}

function countMatches(html, regex) {
  return (html.match(regex) || []).length
}

function assertPolicyJsonLd(html, expected, label) {
  const scripts = [...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
  assert.equal(scripts.length, 1, `[${label}] 必须有且仅有 1 个 JSON-LD script`)
  assert.equal(
    countMatches(html, /data-hid="jsonld-static-page"/g),
    1,
    `[${label}] JSON-LD key 必须唯一`
  )
  let data
  assert.doesNotThrow(() => {
    data = JSON.parse(scripts[0][1])
  }, `[${label}] JSON-LD 必须是合法 JSON`)
  assert.equal(data['@context'], 'https://schema.org', `[${label}] @context`)
  assert.ok(Array.isArray(data['@graph']) && data['@graph'].length === 2, `[${label}] @graph 含 WebPage 与 Organization`)
  const [webPage, org] = data['@graph']
  assert.equal(webPage['@type'], 'WebPage', `[${label}] WebPage @type`)
  assert.equal(webPage.url, expected.canonicalUrl, `[${label}] WebPage.url 与 Canonical 一致`)
  assert.equal(webPage.name, expected.name, `[${label}] WebPage.name 与旧站 metaName 一致`)
  assert.equal(webPage.description, expected.description, `[${label}] WebPage.description 与页面 Description 一致`)
  assert.deepEqual(webPage.isPartOf, { '@type': 'WebSite', name: 'Medwish.com', url: 'https://www.medwish.com' })
  assert.equal(org['@type'], 'Organization', `[${label}] Organization @type`)
  assert.equal(org.name, 'MedWish')
  assert.equal(org.contactPoint?.telephone, '+86-13073336659')
  assert.equal(org.contactPoint?.email, 'info@medwish.com')
  assert.deepEqual(org.certification, ['CE', 'ISO 13485', 'FDA'])
  assert.deepEqual(org.address?.postalCode, '215600')
  // 不编造评分、价格、库存等无依据业务字段
  assert.equal(webPage.aggregateRating, undefined, `[${label}] 不得编造评分`)
  assert.equal(webPage.offers, undefined, `[${label}] 政策页不得编造 offers`)
}

function expectedIndexableHead(site, path, title, description) {
  const canonical = `https://www.medwish.com${path}`
  return {
    siteCode: site,
    pageType: 'indexable',
    statusCode: 200,
    path,
    host: 'www.medwish.com',
    canonical,
    title,
    description,
    robots: null,
    counts: PAGE_TYPE_COUNTS.indexable,
    htmlLang: 'en',
    og: {
      title,
      description,
      url: canonical,
      type: 'website',
      site_name: site === 'main' ? 'Medwish' : 'Medwish Mexico',
      locale: 'en_US',
    },
    twitter: { card: 'summary', title, description },
  }
}

test('B1.2 静态页内容对照：7 个 Nuxt 页面正文/标题/列表/表格与旧站逐字一致', async (t) => {
  const outDir = await buildTsModules()
  assert.ok(outDir.includes('medwish-tests'))
  t.diagnostic(`Legacy source: ${LEGACY_SOURCE_LABEL}`)

  for (const p of POLICY_PAGES) {
    const legacyRaw = readLegacyStatic(LEGACY_DIR, p.legacyFile).toString('utf8')
    const nuxtRaw = readFileSync(resolve(rootDir, 'pages', `${p.slug}.vue`), 'utf8')

    // 行数与 UTF-8 字节数指纹断言：源文件或基准快照发生任何非预期改动时立即失败
    const actualLines = legacyRaw.split(/\r?\n/).length
    const actualBytes = Buffer.byteLength(legacyRaw, 'utf8')
    assert.equal(
      actualLines,
      p.legacyLines,
      `${p.slug} (${p.legacyFile}) 行数指纹不一致（实际 ${actualLines}，期望 ${p.legacyLines}）`
    )
    assert.equal(
      actualBytes,
      p.legacyBytes,
      `${p.slug} (${p.legacyFile}) UTF-8 字节数指纹不一致（实际 ${actualBytes}，期望 ${p.legacyBytes}）`
    )

    const legacyTpl = extractBodyInner(legacyRaw)
    const nuxtTpl = extractBodyInner(nuxtRaw)

    // 1. 正文逐字对照（忽略旧站遗留 HTML 注释与纯排版空白，其余文案/标签/行/列完全一致）
    assert.equal(stripTags(nuxtTpl), stripTags(legacyTpl), `${p.slug} 正文纯文本与旧站逐字一致`)
    const normalizeMarkup = (s) => s.replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ').replace(/>\s+</g, '><').trim()
    assert.equal(normalizeMarkup(nuxtTpl), normalizeMarkup(legacyTpl), `${p.slug} HTML 标签结构（含表格行列）与旧站一致`)

    // 2. 标题、段落、列表、表格逐项计数核对
    assert.equal(stripTags(nuxtTpl.match(/<h1>([\s\S]*?)<\/h1>/)?.[1] ?? ''), p.h1, `${p.slug} H1`)
    assert.equal(countMatches(nuxtTpl, /<section class="policy">/g), p.sections, `${p.slug} section.policy 数`)
    assert.equal(countMatches(nuxtTpl, /<ul>/g), p.ul, `${p.slug} <ul> 数`)
    assert.equal(countMatches(nuxtTpl, /<ol>/g), p.ol, `${p.slug} <ol> 数`)
    assert.equal(countMatches(nuxtTpl, /<tr>/g), p.tableRows, `${p.slug} 表格行数（含表头）`)
    assert.equal(countMatches(nuxtTpl, /class="note-box"/g), p.noteBox, `${p.slug} note-box 数`)
    if (p.steps) {
      assert.equal(countMatches(nuxtTpl, /class="step-badge"/g), p.steps, `${p.slug} 交易步骤数`)
    }
    for (const phrase of p.keyPhrases) {
      assert.ok(stripTags(nuxtTpl).includes(phrase), `${p.slug} 包含关键正文: ${phrase}`)
    }
    assert.ok(nuxtTpl.includes('&copy; MedWish. All rights reserved.'), `${p.slug} 保留页脚版权`)

    // 3. 样式与旧站 scoped CSS 逐字一致（仅归一化 CRLF/LF 换行符，其余字符逐字比对）
    const legacyCss = legacyRaw.slice(legacyRaw.indexOf('<style'), legacyRaw.lastIndexOf('</style>'))
      .replace(/^<style[^>]*>/, '').replace(/\s+$/, '').replace(/\r\n/g, '\n')
    const nuxtCss = nuxtRaw.slice(nuxtRaw.indexOf('<style scoped>') + '<style scoped>'.length, nuxtRaw.lastIndexOf('</style>'))
      .replace(/\s+$/, '').replace(/\r\n/g, '\n')
    assert.equal(nuxtCss, legacyCss, `${p.slug} scoped 样式与旧站完全一致`)
  }
})

test('B1.2 路由白名单与公共弹窗 Store：仅追加 7 个政策页，dialog Store 支持 privacy/terms 开关', async () => {
  setActivePinia(createPinia())
  const dialogStore = useDialogStore()
  assert.deepEqual({ ...dialogStore.commonDialog }, { visible: false, type: null, title: '' })
  dialogStore.openCommonDialog('privacy')
  assert.deepEqual({ ...dialogStore.commonDialog }, { visible: true, type: 'privacy', title: 'privacy policy' })
  dialogStore.openCommonDialog('terms')
  assert.deepEqual({ ...dialogStore.commonDialog }, { visible: true, type: 'terms', title: 'terms conditions' })
  dialogStore.closeCommonDialog()
  assert.deepEqual({ ...dialogStore.commonDialog }, { visible: false, type: null, title: '' })
})

test('B1.2 生产 SSR：Main/MX 共 14 个 URL 返回 200，正文直出，SEO/Canonical/OG/JSON-LD 唯一且准确', async (t) => {
  await buildTsModules()
  const server = await startNitroServer({ NUXT_MX_HOSTS: 'mx.medwish.test' })
  t.after(() => server.stop())

  for (const p of POLICY_PAGES) {
    for (const site of ['main', 'mx']) {
      const host = site === 'main' ? 'www.medwish.com' : 'www.medwish.com'
      const path = site === 'main' ? `/${p.slug}` : `/mx/${p.slug}`
      const canonicalUrl = `https://www.medwish.com${path}`
      const suffix = site === 'main' ? 'Medwish' : 'Medwish Mexico'
      const expectedTitle = `${p.metaTitle} | ${suffix}`
      const expectedDescription = STATIC_PAGE_DESCRIPTIONS[`/${p.slug}`]
      const label = `${site.toUpperCase()} ${path}`

      const res = await httpRequest(server.port, `${path}?utm_source=b12`, {
        host,
        'x-forwarded-host': host,
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/122.0.0.0 Safari/537.36',
      })
      assert.equal(res.status, 200, `${label} 返回 HTTP 200`)
      assertNoStackOrServerPathLeak(res.body, label)

      // 1. SEO 契约（Title / Description / Canonical / OG / Twitter 三处一致，无重复标签）
      assertHeadContract(
        parseHeadFromHtml(res.body),
        {
          siteCode: site,
          pageType: 'indexable',
          statusCode: 200,
          path,
          host,
          canonical: canonicalUrl,
          title: expectedTitle,
          description: expectedDescription,
          robots: null,
          counts: PAGE_TYPE_COUNTS.indexable,
          htmlLang: 'en',
          og: {
            title: expectedTitle,
            description: expectedDescription,
            url: canonicalUrl,
            type: 'website',
            site_name: site === 'main' ? 'Medwish' : 'Medwish Mexico',
            locale: 'en_US',
          },
          twitter: { card: 'summary', title: expectedTitle, description: expectedDescription },
        },
        label
      )

      // 2. 旧站 keywords 单条保留；未定义 keywords 的页面不输出 keywords meta
      const keywords = [...res.body.matchAll(/<meta\b[^>]*name="keywords"[^>]*>/g)]
      if (p.keywords) {
        assert.equal(keywords.length, 1, `${label} 单条 keywords`)
        assert.equal(keywords[0][0].includes(`content="${p.keywords}"`), true, `${label} keywords 值与旧站一致`)
      } else {
        assert.equal(keywords.length, 0, `${label} 不输出虚构 keywords`)
      }
      assert.equal(res.body.includes('googtrans='), false, `${label} 不写 googtrans Cookie`)
      assert.equal(/set-cookie:[^\r\n]*(?:currency|googtrans)/i.test(JSON.stringify(res.headers)), false, `${label} 不写币种/GT Cookie`)

      // 3. SSR 正文直出（不依赖客户端 JS）
      assert.ok(res.body.includes(`data-testid="${p.testId}"`), `${label} SSR 直出页面根节点`)
      assert.ok(res.body.includes(`data-embedded="false"`) || !p.embedded, `${label} 独立页面 data-embedded=false`)
      assert.ok(decodeEntities(res.body).includes(p.h1), `${label} SSR 直出 H1`)
      assert.equal(countMatches(res.body, /<section\b[^>]*class="policy"/g), p.sections, `${label} SSR 直出全部 ${p.sections} 个章节`)
      assert.ok(res.body.includes('info@medwish.com'), `${label} SSR 直出联系邮箱`)

      // 4. JSON-LD 合法且 URL/名称/描述准确
      assertPolicyJsonLd(
        res.body,
        { canonicalUrl, name: p.jsonLdName, description: expectedDescription },
        label
      )
    }

    // 额外验证 MX 独立域名 Host 直接访问逻辑路径 `/` 前缀根路径（`/` 挂在 MX 域名下对应 `/mx` canonical）
    const mxDomainPath = p.slug
    const mxDomainRes = await httpRequest(server.port, `/${mxDomainPath}`, {
      host: 'mx.medwish.test',
      'x-forwarded-host': 'mx.medwish.test',
    })
    assert.equal(mxDomainRes.status, 200, `MX 独立域名 /${mxDomainPath} 返回 200`)
    assertHeadContract(
      parseHeadFromHtml(mxDomainRes.body),
      {
        siteCode: 'mx',
        pageType: 'indexable',
        statusCode: 200,
        path: `/${mxDomainPath}`,
        host: 'mx.medwish.test',
        canonical: `https://www.medwish.com/mx/${mxDomainPath}`,
        title: `${p.metaTitle} | Medwish Mexico`,
        description: STATIC_PAGE_DESCRIPTIONS[`/${p.slug}`],
        robots: null,
        counts: PAGE_TYPE_COUNTS.indexable,
        htmlLang: 'en',
        og: {
          title: `${p.metaTitle} | Medwish Mexico`,
          description: STATIC_PAGE_DESCRIPTIONS[`/${p.slug}`],
          url: `https://www.medwish.com/mx/${mxDomainPath}`,
          type: 'website',
          site_name: 'Medwish Mexico',
          locale: 'en_US',
        },
        twitter: {
          card: 'summary',
          title: `${p.metaTitle} | Medwish Mexico`,
          description: STATIC_PAGE_DESCRIPTIONS[`/${p.slug}`],
        },
      },
      `MX-DOMAIN /${mxDomainPath}`
    )
  }
})

test('B1.2 真实浏览器 PC/H5：独立页与 embedded 弹窗双模式、SPA 导航、Footer/Contact Us 与零 Hydration 告警', async (t) => {
  assert.ok(chromePath, 'B1.2 requires local Chrome or Edge for real-browser verification')
  t.diagnostic(`Browser: ${await getBrowserVersion(chromePath)}`)
  const server = await startNitroServer({ NUXT_MX_HOSTS: 'mx.medwish.test' })
  t.after(() => server.stop())

  await withHostProxy(server.port, async () => {
    const browser = await launchBrowserSession(chromePath)
    t.after(() => browser.close())

    const newWindows = []
    browser.onEvent((event) => {
      if (event.method === 'Target.targetCreated') newWindows.push(event.params.targetInfo)
    })
    await browser.send('Target.setDiscoverTargets', { discover: true })
    await browser.evalInPage(`(() => {
      window.__openCalls = [];
      const orig = window.open.bind(window);
      window.open = (...args) => { window.__openCalls.push(args); return orig(...args); };
    })()`)

    const assertNoVueErrors = async (label) => {
      await browser.waitTwoFrames()
      const state = await browser.evalInPage(`({
        warnings: window.__vueWarnings || [],
        errors: window.__consoleErrors || [],
      })`)
      assert.deepEqual(state.warnings, [], `${label} Vue Hydration/渲染告警必须为 0`)
      assert.deepEqual(browser.consoleErrors, [], `${label} console.error 必须为 0`)
    }

    const assertDialogMode = async ({ type, label, mobile }) => {
      const triggerExpr = `(() => {
        const app = ${getNuxtAppExpr};
        const pinia = app?.pinia;
        if (!pinia) return false;
        pinia.__b1TestInstanceId = pinia.__b1TestInstanceId || 'b12-same-pinia';
        const store = pinia._s.get('dialog');
        if (!store) return false;
        store.openCommonDialog(${JSON.stringify(type)});
        return true;
      })()`
      assert.equal(await browser.evalInPage(triggerExpr), true, `${label} 打开公共弹窗`)

      const snapshot = await browser.waitOrThrow(async () => {
        return await browser.evalInPage(`(() => {
          const overlay = document.querySelector('[data-testid="common-dialog-overlay"]');
          const dialog = document.querySelector('[data-testid="common-dialog"]');
          const body = document.querySelector('.common-dialog-body');
          const embedded = body?.querySelector('[data-testid="static-page-${type === 'privacy' ? 'privacy-policy' : 'terms-and-conditions'}"]');
          if (!overlay || !dialog || !embedded) return null;
          const rect = dialog.getBoundingClientRect();
          return {
            title: dialog.querySelector('.common-dialog-title')?.textContent?.trim(),
            embeddedFlag: embedded.getAttribute('data-embedded'),
            innerNavBarCount: embedded.querySelectorAll('.mobile-nav-bar').length,
            sections: embedded.querySelectorAll('section.policy').length,
            rectWidth: Math.round(rect.width),
            rectHeight: Math.round(rect.height),
            viewportWidth: window.innerWidth,
            viewportHeight: window.innerHeight,
            url: location.href,
            piniaId: ${getNuxtAppExpr}.pinia.__b1TestInstanceId,
            schemaCount: document.querySelectorAll('script[type="application/ld+json"]').length,
          };
        })()`)
      }, `${label} 弹窗渲染`)

      assert.equal(snapshot.embeddedFlag, 'true', `${label} 弹窗内为 embedded 模式`)
      assert.equal(snapshot.title, type === 'privacy' ? 'privacy policy' : 'terms conditions', `${label} 弹窗标题与旧站一致`)
      assert.equal(snapshot.innerNavBarCount, 0, `${label} embedded 模式不重复渲染内部 NavBar`)
      assert.equal(snapshot.sections, type === 'privacy' ? 9 : 10, `${label} 弹窗内完整渲染全部章节`)
      assert.equal(snapshot.piniaId, 'b12-same-pinia', `${label} 同一 Pinia 实例`)
      assert.equal(snapshot.schemaCount, 1, `${label} embedded 模式不重复注入 JSON-LD`)

      if (mobile) {
        assert.ok(snapshot.rectWidth >= snapshot.viewportWidth - 1, `${label} H5 弹窗全屏宽度`)
        assert.ok(snapshot.rectHeight >= snapshot.viewportHeight - 1, `${label} H5 弹窗全屏高度`)
      } else {
        assert.ok(snapshot.rectWidth < snapshot.viewportWidth, `${label} PC 弹窗非全屏`)
        assert.ok(snapshot.rectWidth >= snapshot.viewportWidth * 0.75, `${label} PC 弹窗宽度约 80%`)
      }

      // 遮罩点击不关闭（与旧站 close-on-click-modal=false 一致），点击关闭按钮才关闭
      await browser.evalInPage(`document.querySelector('[data-testid="common-dialog-overlay"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))`)
      assert.equal(await browser.evalInPage(`Boolean(document.querySelector('[data-testid="common-dialog"]'))`), true, `${label} 点击遮罩不关闭弹窗`)
      await browser.evalInPage(`document.querySelector('[data-testid="common-dialog-close"]').click()`)
      await browser.waitOrThrow(
        () => browser.evalInPage(`!document.querySelector('[data-testid="common-dialog"]')`),
        `${label} 点击关闭按钮关闭弹窗`
      )
    }

    // 1. PC 端 Main：独立页面 + SPA 跳转 + Footer 7 个已迁移链接 + embedded 弹窗
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
    await browser.navigate('http://www.medwish.com/privacy-policy')
    await browser.waitOrThrow(() => browser.evalInPage(`Boolean(${getNuxtAppExpr} && document.querySelector('[data-testid="static-page-privacy-policy"]'))`), 'PC Main privacy 独立页加载')
    assert.equal(await browser.evalInPage(`document.querySelector('[data-testid="static-page-privacy-policy"]').getAttribute('data-embedded')`), 'false')
    assertHeadTimeline(await browser.evalInPage('window.__headTimeline'), expectedIndexableHead('main', '/privacy-policy', 'Privacy Policy | Medwish', STATIC_PAGE_DESCRIPTIONS['/privacy-policy']), 'PC Main /privacy-policy')
    await assertDialogMode({ type: 'privacy', label: 'PC Privacy embedded', mobile: false })
    await assertDialogMode({ type: 'terms', label: 'PC Terms embedded', mobile: false })

    // SPA 跳转 Terms & Conditions，Footer 链接验证
    await browser.evalInPage(`document.querySelector('[data-testid="footer-terms-and-conditions"]').click()`)
    await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/terms-and-conditions' && Boolean(document.querySelector('[data-testid="static-page-terms-and-conditions"]'))`), 'SPA 跳转到 /terms-and-conditions')
    assertHeadContract(normalizeBrowserSnapshot(await getSettledHeadSnapshot(browser)), expectedIndexableHead('main', '/terms-and-conditions', 'Terms And Conditions | Medwish', STATIC_PAGE_DESCRIPTIONS['/terms-and-conditions']), 'PC SPA /terms-and-conditions')

    // Footer 其余政策链接为 <a href>，未迁移 About / Contact Us 仍为 button
    const footerStates = await browser.evalInPage(`Object.fromEntries(
      ['privacy-policy', 'terms-and-conditions', 'shipping-policy', 'return-and-refund-policy', 'transaction-rules', 'pntellectual-property-policy', 'logistics-terms', 'about-medwish', 'contact-us']
        .map((slug) => {
          const el = document.querySelector('[data-testid="footer-' + slug + '"]');
          return [slug, { tag: el?.tagName, href: el?.getAttribute('href') }];
        })
    )`)
    for (const p of POLICY_PAGES) {
      assert.equal(footerStates[p.slug]?.tag, 'A', `Footer ${p.slug} 已迁移输出 <a>`)
      assert.equal(footerStates[p.slug]?.href, `/${p.slug}`, `Footer ${p.slug} href 正确`)
    }
    assert.equal(footerStates['about-medwish']?.tag, 'A', 'About 已在 B1.4 迁移为 <a>')
    assert.equal(footerStates['about-medwish']?.href, '/about-medwish')
    assert.equal(footerStates['contact-us']?.tag, 'A', 'Contact Us 已在 B1.4 迁移为 <a>')
    assert.equal(footerStates['contact-us']?.href, '/contact-us')

    // Contact Us 悬浮工具栏已迁移：仍是 <button> 调用 openSiteEntry({ newWindow: true })，不再派发 shop:deferred、不显示轻提示
    const toolbarTag = await browser.evalInPage(`document.querySelector('[data-testid="toolbar-contact"]').tagName`)
    assert.equal(toolbarTag, 'BUTTON', 'Contact Us 悬浮工具栏保持 button 触发新窗口打开')
    await browser.evalInPage(`window.__openCalls = []`)
    const toolbarResult = await browser.evalInPage(`(async () => {
      const before = location.pathname + location.search;
      const app = ${getNuxtAppExpr};
      const payloads = [];
      const fn = (p) => payloads.push(p);
      app.hooks.hook('shop:deferred', fn);
      window.__openCalls = [];
      const origOpen = window.open;
      window.open = (...args) => { window.__openCalls.push(args); return null; };
      document.querySelector('[data-testid="toolbar-contact"]').click();
      await new Promise((r) => setTimeout(r, 150));
      window.open = origOpen;
      app.hooks.removeHook('shop:deferred', fn);
      return {
        before,
        after: location.pathname + location.search,
        payloads,
        openCalls: window.__openCalls,
        toasts: document.querySelectorAll('[data-testid="shop-deferred-toast"]').length,
      };
    })()`)
    assert.equal(toolbarResult.after, toolbarResult.before, 'Contact Us 工具栏不改变当前路由')
    assert.ok(Array.isArray(toolbarResult.openCalls), `Contact Us 工具栏 openCalls 结构: ${JSON.stringify(toolbarResult.openCalls)}`)
    assert.equal(toolbarResult.openCalls.length, 1, 'Contact Us 工具栏打开已迁移新窗口')
    assert.deepEqual(toolbarResult.openCalls[0], ['/contact-us', '_blank', 'noopener,noreferrer'])
    assert.equal(toolbarResult.payloads.length, 0, 'Contact Us 已迁移不再派发 shop:deferred')
    assert.equal(toolbarResult.toasts, 0, 'Contact Us 已迁移不再显示轻提示')

    // 桌面端逐页浏览器访问 7 个页面，验证正文、样式与零 Hydration 告警
    for (const p of POLICY_PAGES) {
      await browser.navigate(`http://www.medwish.com/${p.slug}`)
      await browser.waitOrThrow(() => browser.evalInPage(`Boolean(document.querySelector('[data-testid="${p.testId}"]'))`), `PC 浏览器加载 ${p.slug}`)
      const info = await browser.evalInPage(`({
        h1: document.querySelector('[data-testid="${p.testId}"] h1')?.textContent?.trim(),
        sections: document.querySelectorAll('[data-testid="${p.testId}"] section.policy').length,
        headerBg: getComputedStyle(document.querySelector('[data-testid="${p.testId}"] .page-header')).backgroundImage,
        innerWidth: window.innerWidth,
      })`)
      assert.equal(info.sections, p.sections, `PC ${p.slug} 章节数`)
      assert.ok(info.headerBg.includes('linear-gradient'), `PC ${p.slug} 绿色渐变页头样式生效`)
      assert.equal(info.innerWidth, 1440, `PC ${p.slug} 无横向溢出`)
    }
    await assertNoVueErrors('PC 全量政策页')

    // 2. H5 端（375×812）：NavBar、返回、MX 路径与全屏 embedded 弹窗
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true })
    await browser.navigate('http://www.medwish.com/mx/pntellectual-property-policy')
    await browser.waitOrThrow(() => browser.evalInPage(`Boolean(document.querySelector('[data-testid="static-page-pntellectual-property-policy"]') && document.querySelector('.mobile-nav-bar'))`), 'H5 MX 知识产权页加载')
    const h5State = await browser.evalInPage(`({
      navTitle: document.querySelector('.mobile-nav-bar .nav-title')?.textContent?.trim(),
      sections: document.querySelectorAll('[data-testid="static-page-pntellectual-property-policy"] section.policy').length,
      innerWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      currency: ${getNuxtAppExpr}.pinia._s.get('app')?.currency,
      currencyTrigger: document.querySelector('[data-testid="currency-trigger"]')?.outerHTML?.slice(0, 80),
      canonical: document.querySelector('link[rel="canonical"]')?.href,
      ogSiteName: document.querySelector('meta[property="og:site_name"]')?.content,
    })`)
    assert.equal(h5State.navTitle, 'Pntellectual Property Policy', 'H5 NavBar 保留旧站 Pntellectual 拼写')
    assert.equal(h5State.sections, 8)
    assert.equal(h5State.innerWidth, 375)
    assert.ok(h5State.scrollWidth <= 375, `H5 无横向滚动条 (scrollWidth=${h5State.scrollWidth})`)
    assert.equal(h5State.currency, 'MXN', 'SPA/直连进入 MX 政策页默认 MXN')
    assert.equal(h5State.canonical, 'https://www.medwish.com/mx/pntellectual-property-policy')
    assert.equal(h5State.ogSiteName, 'Medwish Mexico')

    // H5 打开全屏 Privacy embedded 弹窗，再 SPA 跳回 Main 政策页验证币种重置
    await browser.navigate('http://www.medwish.com/mx/shipping-policy')
    await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/mx/shipping-policy' && Boolean(document.querySelector('.mobile-nav-bar'))`), 'H5 MX 运输政策页加载')
    assert.equal(await browser.evalInPage(`document.querySelector('.mobile-nav-bar .nav-title')?.textContent?.trim()`), 'Shipping Policy')
    await assertDialogMode({ type: 'privacy', label: 'H5 MX Privacy embedded', mobile: true })

    await browser.evalInPage(`${getNuxtAppExpr}.router.push('/terms-and-conditions')`)
    await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/terms-and-conditions' && Boolean(document.querySelector('[data-testid="static-page-terms-and-conditions"]'))`), 'H5 SPA 从 MX 跳回 Main 条款页')
    assert.equal(await browser.evalInPage(`${getNuxtAppExpr}.pinia._s.get('app')?.currency`), 'USD', 'H5 SPA MX -> Main 政策页币种重置 USD')
    assertHeadContract(normalizeBrowserSnapshot(await getSettledHeadSnapshot(browser)), expectedIndexableHead('main', '/terms-and-conditions', 'Terms And Conditions | Medwish', STATIC_PAGE_DESCRIPTIONS['/terms-and-conditions']), 'H5 SPA Main /terms-and-conditions')

    for (const p of POLICY_PAGES) {
      await browser.navigate(`http://www.medwish.com/${p.slug}`)
      await browser.waitOrThrow(() => browser.evalInPage(`Boolean(document.querySelector('[data-testid="${p.testId}"]'))`), `H5 浏览器加载 ${p.slug}`)
      const m = await browser.evalInPage(`({
        navTitle: document.querySelector('.mobile-nav-bar .nav-title')?.textContent?.trim(),
        innerWidth: window.innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
      })`)
      assert.equal(m.navTitle, p.navBarTitle, `H5 ${p.slug} NavBar 标题与旧站一致`)
      assert.ok(m.scrollWidth <= 375, `H5 ${p.slug} 无横向滚动条`)
    }
    await assertNoVueErrors('H5 全量政策页')

    assert.equal(newWindows.length, 0, '政策页测试全程无新窗口/新标签创建')
  })
})
