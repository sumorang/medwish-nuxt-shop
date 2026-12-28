import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { isAbsolute, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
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
import {
  STATIC_PAGE_DESCRIPTIONS,
  STATIC_PAGE_JSONLD_NAMES,
} from '../node_modules/.cache/medwish-tests/static-pages-seo.mjs'
import { MIGRATED_SHOP_LOGICAL_PATHS } from '../node_modules/.cache/medwish-tests/shop-navigation.mjs'

const chromePath = findChrome()
const rootDir = resolve(import.meta.dirname, '..')
const getNuxtAppExpr = `(() => {
  const nuxtApp = window.useNuxtApp?.() ?? document.querySelector('#__nuxt')?.__vue_app__?.$nuxt;
  if (!nuxtApp) throw new Error('Nuxt app instance is not accessible');
  const router = nuxtApp.$router ?? nuxtApp.vueApp?.config?.globalProperties?.$router ?? window.$nuxt?.$router;
  return { hooks: nuxtApp.hooks, router };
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
  if (existsSync(resolve(candidate, 'certifications.vue'))) return candidate
  const nested = resolve(candidate, 'src/views/shop/static')
  if (existsSync(resolve(nested, 'certifications.vue'))) return nested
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

const decodeEntities = (text) => text
  .replace(/&amp;/g, '&')
  .replace(/&reg;/g, '®')
  .replace(/&copy;/g, '©')
  .replace(/&#39;/g, "'")
  .replace(/&quot;/g, '"')
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/→/g, '→')
  .replace(/≥/g, '≥')

const stripTags = (html) => decodeEntities(html.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' '))
  .replace(/\s+/g, ' ')
  .trim()

const countMatches = (html, regex) => (html.match(regex) || []).length

const extractTemplate = (raw) => {
  const start = raw.indexOf('<template>')
  const end = raw.lastIndexOf('</template>')
  assert.ok(start >= 0 && end > start, '模板标签存在')
  return raw.slice(start + '<template>'.length, end)
}

function extractCertificationsBody(raw) {
  const tpl = extractTemplate(raw)
  const start = tpl.indexOf('<div class="body-div">')
  const end = tpl.lastIndexOf('</div>')
  assert.ok(start >= 0 && end > start, '.body-div 范围存在')
  return tpl.slice(start, end + '</div>'.length)
}

function extractLevelRulesMain(raw) {
  const tpl = extractTemplate(raw)
  const start = tpl.indexOf('<!-- Hero Section -->')
  const end = tpl.indexOf('</main>')
  assert.ok(start >= 0 && end > start, 'Level Rules 正文范围存在')
  return tpl.slice(start, end + '</main>'.length)
}

function assertWebPageJsonLd(html, expected, label) {
  const scripts = [...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
  assert.equal(scripts.length, 1, `[${label}] 必须有且仅有 1 个 JSON-LD script`)
  assert.equal(countMatches(html, /data-hid="jsonld-static-page"/g), 1, `[${label}] JSON-LD key 必须唯一`)
  let data
  assert.doesNotThrow(() => {
    data = JSON.parse(scripts[0][1])
  }, `[${label}] JSON-LD 必须是合法 JSON`)
  assert.equal(data['@context'], 'https://schema.org')
  assert.ok(Array.isArray(data['@graph']) && data['@graph'].length === 2)
  const [webPage, org] = data['@graph']
  assert.equal(webPage['@type'], 'WebPage')
  assert.equal(webPage.url, expected.canonicalUrl, `[${label}] WebPage.url 与 Canonical 一致`)
  assert.equal(webPage.name, expected.name)
  assert.equal(webPage.keywords, expected.name)
  assert.equal(webPage.description, expected.description)
  assert.deepEqual(webPage.isPartOf, { '@type': 'WebSite', name: 'Medwish.com', url: 'https://www.medwish.com' })
  assert.equal(org['@type'], 'Organization')
  assert.equal(org.name, 'MedWish')
  assert.equal(org.contactPoint?.telephone, '+86-13073336659')
  assert.equal(org.contactPoint?.email, 'info@medwish.com')
  assert.deepEqual(org.certification, ['CE', 'ISO 13485', 'FDA'])
  assert.equal(webPage.aggregateRating, undefined, '不得编造评分')
  assert.equal(webPage.offers, undefined, '不得编造报价')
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

test('B1.3 Certifications 内容对照：正文/标题/4 个认证卡片/联系方式/scoped CSS 与旧站逐项一致', async (t) => {
  const outDir = await buildTsModules()
  assert.ok(outDir.includes('medwish-tests'))
  t.diagnostic(`Legacy source: ${LEGACY_SOURCE_LABEL}`)

  const legacyRaw = readLegacyStatic(LEGACY_DIR, 'certifications.vue').toString('utf8')
  const nuxtRaw = readFileSync(resolve(rootDir, 'pages/certifications.vue'), 'utf8')

  assert.equal(legacyRaw.split(/\r?\n/).length, 343, '旧站 certifications.vue 行数指纹')
  assert.equal(Buffer.byteLength(legacyRaw, 'utf8'), 13895, '旧站 certifications.vue UTF-8 字节数指纹')

  const legacyBody = extractCertificationsBody(legacyRaw)
  const nuxtBody = extractCertificationsBody(nuxtRaw)
  assert.equal(stripTags(nuxtBody), stripTags(legacyBody), '正文纯文本与旧站逐字一致')
  const normalizeMarkup = (s) => s.replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ').replace(/>\s+</g, '><').trim()
  assert.equal(normalizeMarkup(nuxtBody), normalizeMarkup(legacyBody), 'HTML 标签结构（含认证卡片）与旧站一致')

  assert.equal(stripTags(nuxtBody.match(/<h1>([\s\S]*?)<\/h1>/)?.[1] ?? ''), 'Certifications', 'H1')
  assert.equal(countMatches(nuxtBody, /<section class="policy">/g), 6, '6 个章节卡片')
  assert.equal(countMatches(nuxtBody, /class="cert-card"/g), 4, '4 个文字认证卡片')
  assert.equal(countMatches(nuxtBody, /<img\b/g), 0, '无证书图片列表')
  assert.equal(/@click|dialog|preview|zoom|lightbox/i.test(nuxtBody), false, '无点击放大或弹窗交互')
  for (const title of ['CE Marking (MDR)', 'ISO 13485', 'ISO 9001', 'Country-Specific Registrations']) {
    assert.ok(stripTags(nuxtBody).includes(title), `包含认证卡片标题: ${title}`)
  }

  const legacyCss = legacyRaw.slice(legacyRaw.indexOf('<style'), legacyRaw.lastIndexOf('</style>'))
    .replace(/^<style[^>]*>/, '').replace(/\s+$/, '').replace(/\r\n/g, '\n')
  const nuxtCss = nuxtRaw.slice(nuxtRaw.indexOf('<style scoped>') + '<style scoped>'.length, nuxtRaw.lastIndexOf('</style>'))
    .replace(/\s+$/, '').replace(/\r\n/g, '\n')
  assert.equal(nuxtCss, legacyCss, 'scoped 样式与旧站完全一致')

  // 禁止调用 API / 伪造认证数据
  assert.equal(/\$api|\$fetch|\bfetch\(|axios|useAsyncData|useFetch/.test(nuxtRaw), false, '不调用任何 API')
  assert.equal(STATIC_PAGE_DESCRIPTIONS['/certifications'], 'View the international product medical industry certificates and customs clearance certifications supported by Medwish.com, including CE, ISO, FDA, KFDA, PMDA, and ANVISA.')
  assert.equal(STATIC_PAGE_JSONLD_NAMES['/certifications'], 'Certifications')
})

test('B1.3 Level Rules 内容对照：Hero/1~5 星门槛/表格行列/积分获取/兑换/有效期/条款与旧站逐项一致', () => {
  const legacyRaw = readLegacyStatic(LEGACY_DIR, 'levelRules.vue').toString('utf8')
  const nuxtRaw = readFileSync(resolve(rootDir, 'pages/level-rules.vue'), 'utf8')

  assert.equal(legacyRaw.split(/\r?\n/).length, 628, '旧站 levelRules.vue 行数指纹')
  assert.equal(Buffer.byteLength(legacyRaw, 'utf8'), 29841, '旧站 levelRules.vue UTF-8 字节数指纹')

  const legacyMain = extractLevelRulesMain(legacyRaw)
  const nuxtMain = extractLevelRulesMain(nuxtRaw)

  // 1. 正文逐字对照
  assert.equal(stripTags(nuxtMain), stripTags(legacyMain), 'Level Rules 全部正文与旧站逐字一致')

  // 2. Hero 标题与图标语义（正文逐字对照已保证一致，此处单独核对 Hero 主副标题）
  const readHeroHeading = (html) => {
    const heroIdx = html.indexOf('class="level-top"')
    assert.ok(heroIdx >= 0, '存在 .level-top')
    const h3Match = html.slice(heroIdx).match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/)
    const pMatch = html.slice(heroIdx).match(/<p\b[^>]*>([\s\S]*?)<\/p>/)
    return { h3: stripTags(h3Match?.[1] ?? ''), p: stripTags(pMatch?.[1] ?? '') }
  }
  assert.deepEqual(readHeroHeading(nuxtMain), readHeroHeading(legacyMain), 'Hero 主副标题与旧站一致')
  assert.deepEqual(readHeroHeading(legacyMain), {
    h3: 'Membership & Points System',
    p: 'Unlock exclusive benefits and rewards with our tiered membership program',
  })

  // 3. 五个章节 ID 与标题图标语义一一对应
  const sectionIds = ['tier', 'acquisition', 'redemption', 'validity', 'terms']
  const expectedSectionIcons = ['fa-star', 'fa-coins', 'fa-exchange-alt', 'fa-calendar', 'fa-file-text']
  const legacySectionTitles = [...legacyMain.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/g)]
  const nuxtSectionTitles = [...nuxtMain.matchAll(/<h2\b[^>]*class="section-title"[^>]*>([\s\S]*?)<\/h2>/g)]
  assert.equal(legacySectionTitles.length, 5)
  assert.equal(nuxtSectionTitles.length, 5)
  for (let i = 0; i < 5; i++) {
    const id = sectionIds[i]
    const legacyInner = legacySectionTitles[i][1]
    const nuxtInner = nuxtSectionTitles[i][1]
    assert.ok(legacyMain.includes(`id="${id}"`) && nuxtMain.includes(`id="${id}"`), `保留章节 #${id}`)
    assert.ok(legacyInner.includes(expectedSectionIcons[i]), `旧站 #${id} 图标 ${expectedSectionIcons[i]}`)
    assert.ok(nuxtInner.includes(expectedSectionIcons[i]), `Nuxt #${id} 图标 ${expectedSectionIcons[i]}`)
    assert.equal(stripTags(nuxtInner), stripTags(legacyInner), `#${id} 标题文字一致`)
  }

  // 4. 1~5 星表格逐行逐列对照
  const legacyRows = [...legacyMain.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => m[1])
  const nuxtRows = [...nuxtMain.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => m[1])
  assert.equal(legacyRows.length, 6, '表头 + 5 个等级行')
  assert.equal(nuxtRows.length, 6)
  const expectedTiers = [
    ['One-Star Member', 'Auto-assigned upon registration', 2],
    ['Two-Stars Member', 'Accumulated points ≥ 5,000', 3],
    ['Three-Stars Member', 'Accumulated points ≥ 20,000', 5],
    ['Four-Stars Member', 'Accumulated points ≥ 50,000', 8],
    ['Five-Stars Member', 'Accumulated points ≥ 100,000', 9],
  ]
  for (let r = 0; r < 6; r++) {
    const legacyCells = [...legacyRows[r].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/g)].map((m) => m[1])
    const nuxtCells = [...nuxtRows[r].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/g)].map((m) => m[1])
    assert.equal(legacyCells.length, 3)
    assert.equal(nuxtCells.length, 3, `第 ${r} 行 3 列`)
    for (let c = 0; c < 3; c++) {
      assert.equal(stripTags(nuxtCells[c]), stripTags(legacyCells[c]), `第 ${r} 行第 ${c} 列文字一致`)
      assert.equal(
        countMatches(nuxtCells[c], /fa-check/g),
        countMatches(legacyCells[c], /fa-check/g),
        `第 ${r} 行第 ${c} 列 check 图标数一致`
      )
    }
    if (r > 0) {
      const [tier, criteria, benefitCount] = expectedTiers[r - 1]
      assert.equal(stripTags(nuxtCells[0]), tier)
      assert.equal(stripTags(nuxtCells[2]), criteria)
      assert.equal(countMatches(nuxtCells[1], /fa-check/g), benefitCount, `${tier} 权益条目数`)
    }
  }

  // 5. 全部 fa 图标语义序列对照（顺序、种类、数量完全一致）
  const extractFaSequence = (html) => [...html.matchAll(/<i\b[^>]*class="([^"]*\bfa\b[^"]*)"[^>]*>/g)]
    .map((m) => m[1].split(/\s+/).filter((cls) => cls === 'fa' || cls.startsWith('fa-') || cls === 'icon-shop' || cls.startsWith('icon-shop-')).join(' '))
  assert.deepEqual(extractFaSequence(nuxtMain), extractFaSequence(legacyMain), '所有图标语义与顺序与旧站一致')

  // 6. 不残留未展开的 UnoCSS 原子类，且不调用任何会员/积分 API
  assert.equal(/class="[^"]*\b(?:md:|bg-primary\/10|shadow-card|min-w-\[640px\]|section-spacing|transition-custom|scroll-mt-24|mx-auto|px-4|py-12|p-6|rounded-xl|text-neutral-800|text-neutral-700|font-semibold)\b/.test(nuxtMain), false, '模板不残留依赖 UnoCSS 的原子类')
  assert.equal(/\$api|\$fetch|\bfetch\(|axios|useAsyncData|useFetch|userStore|pointsCount/.test(nuxtRaw), false, '不调用会员/积分 API、不伪造用户积分')
  assert.equal(nuxtRaw.includes('@media (max-width: 750px)'), true, '保留 750px 设备断点')
  assert.equal(STATIC_PAGE_JSONLD_NAMES['/level-rules'], 'Membership and Points Rules')
  assert.equal(STATIC_PAGE_DESCRIPTIONS['/level-rules'], 'Join the Medwish.com City Partner (CP) Program. We connect global B2B medical equipment buyers with local agents in over 100 countries to facilitate seamless localized procurement, installation, and after-sales technical support.')
})

test('B1.3 Level Rules 全量旧站类名覆盖核对：每个 UnoCSS 原子类均有 scoped CSS 等价物或源码依据', (t) => {
  const legacyRaw = readLegacyStatic(LEGACY_DIR, 'levelRules.vue').toString('utf8')
  const nuxtRaw = readFileSync(resolve(rootDir, 'pages/level-rules.vue'), 'utf8')
  const nuxtCss = nuxtRaw.slice(nuxtRaw.indexOf('<style scoped>') + '<style scoped>'.length, nuxtRaw.lastIndexOf('</style>'))
  const nuxtMain = extractLevelRulesMain(nuxtRaw)

  // 旧站模板中出现的全部唯一 class
  const legacyTpl = extractTemplate(legacyRaw)
  const allLegacyClasses = new Set()
  for (const m of legacyTpl.matchAll(/class="([^"]+)"/g)) {
    for (const cls of m[1].trim().split(/\s+/)) allLegacyClasses.add(cls)
  }
  assert.ok(allLegacyClasses.size >= 80, `穷举旧站全部类名（实际 ${allLegacyClasses.size} 个）`)

  // 已核实旧站无样式效果的类（附原始源码依据，不添加无意义 CSS）：
  // - font-line-1：font.scss 仅有 .font-line-1-0 { line-height: 1 }，无 .font-line-1；UnoCSS 无 font-line-* 规则
  // - font-line-1.3：font.scss 仅有 .font-line-1-3 { line-height: 1.3 }，无 .font-line-1.3；UnoCSS 不匹配点号类名
  // - icon-bg：仅在 views/index.vue 与 dailyCheckIn/index.vue 的 scoped 样式中局部定义，对 levelRules.vue 无效
  const NO_EFFECT_LEGACY_CLASSES = new Map([
    ['font-line-1', '旧站无 .font-line-1 定义，实际命中 ruoyi.scss h3 { line-height: 1.1 }'],
    ['font-line-1.3', '旧站无 .font-line-1.3 定义，实际继承 body { line-height: 1.5 }'],
    ['icon-bg', '旧站仅其他页面 scoped 局部定义，levelRules.vue 无此类样式'],
  ])

  // 每个旧站类名在 Nuxt 模板或 scoped CSS 中的对应证据（禁止只抽查少数类）
  const SELECTOR_EVIDENCE = {
    'level-rules': '.level-rules',
    'level-top': '.level-top',
    'icon-shop': '.icon-shop-diadema::before',
    'icon-shop-diadema': '.icon-shop-diadema::before',
    'font-size-36': '.level-top h3',
    'font-weight-bold': '.level-top h3',
    'font-size-18': '.level-top p',
    container: '.container',
    'mx-auto': '.container',
    'px-4': '.container',
    'py-12': '.container',
    'section-spacing': '.section-card',
    'scroll-mt-24': '.section-card',
    'bg-white': '.section-card',
    'rounded-xl': '.section-card',
    'shadow-card': '.section-card',
    'p-6': '.section-card',
    'md:p-8': '@media (min-width: 768px)',
    'mb-8': '.mb-8',
    transform: '.section-card',
    'transition-custom': '.section-card',
    'text-2xl': '.section-title',
    'md:text-3xl': '@media (min-width: 768px)',
    'font-bold': '.section-title',
    'text-neutral-800': '.section-title',
    'mb-6': '.section-title',
    flex: '.section-title',
    'items-center': '.section-title',
    'inline-block': '.section-icon-wrap',
    'w-10': '.section-icon-wrap',
    'h-10': '.section-icon-wrap',
    'rounded-full': '.section-icon-wrap',
    'bg-primary/10': '.section-icon-wrap',
    'justify-center': '.section-icon-wrap',
    'mr-3': '.section-icon-wrap',
    fa: '.fa',
    'fa-star': '.fa-star::before',
    'text-primary': '.text-primary',
    'text-xl': '.text-xl',
    'font-semibold': '.sub-title',
    'mb-4': '.mb-4',
    'fa-table': '.fa-table::before',
    'mr-2': '.mr-2',
    'overflow-x-auto': '.table-scroll',
    'w-full': '.tier-table',
    'min-w-[640px]': '.tier-table',
    'bg-neutral-100': '.bg-neutral-100',
    'py-4': '.tier-cell',
    'px-6': '.tier-cell',
    'text-left': '.tier-cell',
    'text-neutral-700': '.level-rules p',
    'border-b': '.tier-head',
    'border-neutral-200': '.tier-head',
    'hover:bg-neutral-50': '.tier-row:hover',
    'transition-colors': '.tier-row',
    'font-medium': '.font-medium',
    'space-y-1': '.benefit-list li + li',
    'items-start': '.benefit-list li',
    'fa-check': '.fa-check::before',
    'fa-coins': '.fa-coins::before',
    'fa-calendar': '.fa-calendar::before',
    'text-secondary': '.text-secondary',
    'mt-1': '.benefit-list .fa-check',
    'mt-8': '.mt-8',
    'fa-exchange': '.fa-exchange::before',
    grid: '.rule-grid',
    'md:grid-cols-3': '.rule-grid-3',
    'gap-4': '.gap-4',
    'bg-blue-50': '.promo-card-blue',
    'p-4': '.promo-card',
    'rounded-lg': '.promo-card',
    'border-l-4': '.promo-card',
    'border-primary': '.promo-card-blue',
    'text-amber-700': '.text-amber-700',
    'bg-yellow-50': '.promo-card-yellow',
    'border-amber-500': '.promo-card-yellow',
    'text-red-700': '.text-red-700',
    'fa-arrow-up': '.fa-arrow-up::before',
    'fa-arrow-down': '.fa-arrow-down::before',
    'fa-refresh': '.fa-refresh::before',
    'bg-red-50': '.promo-card-red',
    'border-red-500': '.promo-card-red',
    'text-lg': '.protection-title',
    'mt-6': '.protection-title',
    'mb-2': '.protection-title',
    'fa-shield': '.fa-shield::before',
    'md:grid-cols-2': '.rule-grid-2',
    'gap-6': '.gap-6',
    'bg-neutral-50': '.info-card',
    'p-5': '.info-card',
    'scale-hover': '.scale-hover',
    'w-12': '.circle-icon',
    'h-12': '.circle-icon',
    'bg-blue-100': '.bg-blue-100',
    'mr-4': '.circle-icon',
    'fa-shopping-cart': '.fa-shopping-cart::before',
    'fa-shopping-bag': '.fa-shopping-bag::before',
    'text-blue-600': '.text-blue-600',
    'text-purple-600': '.text-purple-600',
    'bg-purple-100': '.bg-purple-100',
    'fa-user-plus': '.fa-user-plus::before',
    'text-red-600': '.text-red-600',
    'bg-red-100': '.bg-red-100',
    'fa-birthday-cake': '.fa-birthday-cake::before',
    'text-green-600': '.text-green-600',
    'bg-green-100': '.bg-green-100',
    'fa-calendar-check': '.fa-calendar-check::before',
    'text-amber-600': '.text-amber-600',
    'bg-amber-100': '.bg-amber-100',
    'fa-user-circle': '.fa-user-circle::before',
    'text-teal-600': '.text-teal-600',
    'bg-teal-100': '.bg-teal-100',
    'fa-comment': '.fa-comment::before',
    'fa-exchange-alt': '.fa-exchange-alt::before',
    'border': '.redeem-card',
    'border-blue-100': '.border-blue-100',
    'text-4xl': '.redeem-icon',
    'mb-3': '.redeem-title',
    'mt-4': '.redeem-footer',
    'pt-4': '.redeem-footer',
    'border-t': '.redeem-footer',
    'text-sm': '.text-sm',
    'fa-info-circle': '.fa-info-circle::before',
    'mr-1': '.mr-1',
    'bg-purple-50': '.redeem-card-purple',
    'border-purple-100': '.border-purple-100',
    'fa-gift': '.fa-gift::before',
    'bg-green-50': '.redeem-card-green',
    'border-green-100': '.border-green-100',
    'fa-money-bill-wave': '.fa-money-bill-wave::before',
    'fa-clock': '.fa-clock::before',
    'fa-bell': '.fa-bell::before',
    'fa-hourglass-half': '.fa-hourglass-half::before',
    'flex-shrink-0': '.flex-shrink-0',
    'font-size-22': '.font-size-22',
    'fa-calendar-times': '.fa-calendar-times::before',
    'fa-envelope': '.fa-envelope::before',
    'fa-search': '.fa-search::before',
    'fa-history': '.fa-history::before',
    'space-y-6': '.term-item + .term-item',
    'pl-4': '.term-item',
    'fa-file-text': '.fa-file-text::before',
  }

  const missing = []
  for (const cls of [...allLegacyClasses].sort()) {
    if (NO_EFFECT_LEGACY_CLASSES.has(cls)) continue
    const evidence = SELECTOR_EVIDENCE[cls]
    if (!evidence) {
      missing.push(`${cls}（未登记映射）`)
      continue
    }
    const checkTarget = evidence.startsWith('@media') ? nuxtCss : nuxtCss.includes(evidence) ? nuxtCss : nuxtMain
    if (!checkTarget.includes(evidence)) {
      missing.push(`${cls} -> ${evidence}`)
    }
  }
  assert.deepEqual(missing, [], `全部 ${allLegacyClasses.size} 个旧站类名均有 scoped CSS 对应物或源码依据`)
  t.diagnostic(`已穷举核对 ${allLegacyClasses.size} 个旧站类名（含 ${NO_EFFECT_LEGACY_CLASSES.size} 个经源码核实无效果的类）`)
})

test('B1.3 路由克隆与白名单边界：Main/MX 复用同一页面源码，无 pages/mx 副本，白名单精确追加两项', async () => {
  const outDir = await buildTsModules()
  const { cloneMxRoutes, assertResolvedMxRoutes } = await import(
    pathToFileURL(resolve(outDir, 'mx-routes.mjs')).href
  )
  assert.equal(existsSync(resolve(rootDir, 'pages/mx')), false, '禁止创建 pages/mx/ 目录')

  // 从实际生产构建产物（Nitro server 路由表 + client manifest）读取真实路由与组件 chunk
  const manifestDir = resolve(rootDir, '.output/server/chunks/build')
  const serverText = readFileSync(resolve(manifestDir, 'server.mjs'), 'utf8')
  const routesStart = serverText.indexOf('name: "mx-certifications"')
  assert.ok(routesStart > 0, '生产构建产物中存在 mx-certifications 路由')
  const readCompiledRoute = (name, path) => {
    const idx = serverText.indexOf(`name: "${name}",\n    path: "${path}",`)
    assert.ok(idx >= 0, `生产路由表存在 ${name} -> ${path}`)
    const chunk = serverText.slice(idx, idx + 400)
    const file = chunk.match(/import\('\.\/([^']+\.mjs)'\)/)?.[1]
    assert.ok(file, `${name} 存在懒加载 chunk`)
    return file
  }
  for (const [slug, name] of [['certifications', 'certifications'], ['level-rules', 'level-rules']]) {
    const mainChunk = readCompiledRoute(name, `/${slug}`)
    const mxChunk = readCompiledRoute(`mx-${name}`, `/mx/${slug}`)
    assert.equal(mainChunk, mxChunk, `${slug} Main/MX 指向同一编译 chunk`)
    assert.ok(mainChunk.startsWith(`${slug}-`), `${slug} 复用 pages/${slug}.vue`)
  }
  const clientManifest = readFileSync(resolve(rootDir, '.output/public/_nuxt/builds/latest.json'), 'utf8')
  assert.ok(JSON.parse(clientManifest).id)

  // 纯函数克隆校验：不继承主站 alias、不重复前缀
  const cloned = cloneMxRoutes([
    { path: '/certifications', name: 'certifications', file: 'pages/certifications.vue' },
    { path: '/level-rules', name: 'level-rules', file: 'pages/level-rules.vue' },
  ])
  assert.deepEqual(cloned.map((r) => [r.path, r.name]), [
    ['/mx/certifications', 'mx-certifications'],
    ['/mx/level-rules', 'mx-level-rules'],
  ])
  assertResolvedMxRoutes([
    { path: '/', name: 'index', file: 'pages/index.vue' },
    { path: '/mx', name: 'mx-index', alias: ['/mx/index'], file: 'pages/index.vue' },
    ...cloned,
  ])

  assert.deepEqual([...MIGRATED_SHOP_LOGICAL_PATHS].slice(9, 11), ['/certifications', '/level-rules'])
})

test('B1.3 生产 SSR：Main/MX 子路径与 MX 独立域名返回 200，正文直出，SEO/Canonical/OG/JSON-LD 唯一准确', async (t) => {
  await buildTsModules()
  const server = await startNitroServer({ NUXT_MX_HOSTS: 'mx.medwish.test' })
  t.after(() => server.stop())

  const cases = [
    { slug: 'certifications', testId: 'static-page-certifications', title: 'Certifications', navBar: 'Certifications' },
    { slug: 'level-rules', testId: 'static-page-level-rules', title: 'Membership and Points Rules', navBar: 'Integral rule' },
  ]
  const pcUa = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/122.0.0.0 Safari/537.36'

  for (const item of cases) {
    const description = STATIC_PAGE_DESCRIPTIONS[`/${item.slug}`]
    for (const site of ['main', 'mx']) {
      const path = site === 'main' ? `/${item.slug}` : `/mx/${item.slug}`
      const canonicalUrl = `https://www.medwish.com${path}`
      const expectedTitle = `${item.title} | ${site === 'main' ? 'Medwish' : 'Medwish Mexico'}`
      const label = `${site.toUpperCase()} ${path}`
      const res = await httpRequest(server.port, `${path}?utm_source=b13`, {
        host: 'www.medwish.com',
        'x-forwarded-host': 'www.medwish.com',
        'user-agent': pcUa,
      })
      assert.equal(res.status, 200, `${label} HTTP 200`)
      assertNoStackOrServerPathLeak(res.body, label)
      assertHeadContract(parseHeadFromHtml(res.body), expectedIndexableHead(site, path, expectedTitle, description), label)

      // html-fixation 仅在 level-rules 的 SSR <html> 上出现
      const htmlOpenTag = res.body.match(/<html\b[^>]*>/)?.[0] ?? ''
      assert.equal(/class="[^"]*\bhtml-fixation\b/.test(htmlOpenTag), item.slug === 'level-rules', `${label} html-fixation 作用域正确`)
      assert.equal(res.body.includes('style="font-size:'), false, `${label} SSR 不内联根字号避免水合冲突`)

      // 正文 SSR 直出
      assert.ok(res.body.includes(`data-testid="${item.testId}"`), `${label} SSR 直出根节点`)
      if (item.slug === 'certifications') {
        assert.equal(countMatches(res.body, /class="cert-card/g), 4, `${label} SSR 直出 4 个认证卡片`)
        assert.equal(countMatches(res.body, /<section\b[^>]*class="policy"/g), 6)
      } else {
        assert.equal(countMatches(res.body, /class="tier-row/g), 5, `${label} SSR 直出 5 个等级行`)
        for (const tier of ['One-Star Member', 'Two-Stars Member', 'Three-Stars Member', 'Four-Stars Member', 'Five-Stars Member']) {
          assert.ok(res.body.includes(tier), `${label} SSR 直出 ${tier}`)
        }
      }
      assertWebPageJsonLd(res.body, { canonicalUrl, name: item.title, description }, label)
    }

    // MX 独立域名：访问物理路径 /mx/<slug> 与逻辑根路径 /<slug> 均映射至同一 canonical
    for (const mxPath of [`/mx/${item.slug}`, `/${item.slug}`]) {
      const res = await httpRequest(server.port, mxPath, { host: 'mx.medwish.test', 'x-forwarded-host': 'mx.medwish.test', 'user-agent': pcUa })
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
        `MX-DOMAIN ${mxPath}`
      )
      assertWebPageJsonLd(res.body, { canonicalUrl: canonical, name: item.title, description }, `MX-DOMAIN ${mxPath}`)
    }
  }

  // 白名单边界：未迁移路由不渲染伪造业务页
  for (const path of ['/financing-services', '/product', '/cart', '/login']) {
    const res = await httpRequest(server.port, path, { host: 'www.medwish.com', 'x-forwarded-host': 'www.medwish.com', 'user-agent': pcUa })
    assert.equal(res.status, 404, `未迁移 ${path} 不进入业务页`)
  }
})

test('B1.3 真实浏览器 PC/H5/750px：html-fixation 生命周期、SPA 清理、750px 响应式、零 Hydration 错误与零横向滚动', async (t) => {
  assert.ok(chromePath, 'B1.3 requires local Chrome or Edge for real-browser verification')
  t.diagnostic(`Browser: ${await getBrowserVersion(chromePath)}`)
  const server = await startNitroServer({ NUXT_MX_HOSTS: 'mx.medwish.test' })
  t.after(() => server.stop())

  await withHostProxy(server.port, async () => {
    const browser = await launchBrowserSession(chromePath, [], ['--force-device-scale-factor=1'])
    t.after(() => browser.close())

    const assertNoVueErrors = async (label) => {
      await browser.waitTwoFrames()
      const warnings = await browser.evalInPage('window.__vueWarnings || []')
      assert.deepEqual(warnings, [], `${label} Vue Hydration/渲染告警必须为 0`)
      assert.deepEqual(browser.consoleErrors, [], `${label} console.error / hydration 错误必须为 0`)
    }

    const readLayout = () => browser.evalInPage(`(() => {
      const html = document.documentElement;
      const certGrid = document.querySelector('.cert-grid');
      const ruleGrid2 = document.querySelector('#acquisition .rule-grid-2');
      const container = document.querySelector('.level-rules .container');
      const heroH3 = document.querySelector('.level-top h3');
      const heroP = document.querySelector('.level-top p');
      const heroIcon = document.querySelector('.level-top i');
      const h3Style = heroH3 ? getComputedStyle(heroH3) : null;
      const pStyle = heroP ? getComputedStyle(heroP) : null;
      const iconStyle = heroIcon ? getComputedStyle(heroIcon) : null;
      const certH1 = document.querySelector('.page-header h1');
      return {
        path: location.pathname,
        htmlClass: html.className,
        htmlFontSize: getComputedStyle(html).fontSize,
        bodyFontSize: getComputedStyle(document.querySelector('.level-rules') || document.body).fontSize,
        innerWidth: window.innerWidth,
        scrollWidth: html.scrollWidth,
        clientWidth: html.clientWidth,
        certColumns: certGrid ? getComputedStyle(certGrid).gridTemplateColumns.split(' ').length : null,
        ruleColumns: ruleGrid2 ? getComputedStyle(ruleGrid2).gridTemplateColumns.split(' ').length : null,
        containerMaxWidth: container ? getComputedStyle(container).maxWidth : null,
        containerPaddingTop: container ? getComputedStyle(container).paddingTop : null,
        heroH3FontSize: h3Style ? h3Style.fontSize : null,
        heroH3LineHeight: h3Style ? h3Style.lineHeight : null,
        heroH3MarginTop: h3Style ? h3Style.marginTop : null,
        heroH3MarginBottom: h3Style ? h3Style.marginBottom : null,
        heroPFontSize: pStyle ? pStyle.fontSize : null,
        heroPLineHeight: pStyle ? pStyle.lineHeight : null,
        heroIconFontSize: iconStyle ? iconStyle.fontSize : null,
        heroIconColor: iconStyle ? iconStyle.color : null,
        heroIconRight: iconStyle ? iconStyle.right : null,
        heroIconTransform: iconStyle ? iconStyle.transform : null,
        certH1LineHeight: certH1 ? getComputedStyle(certH1).lineHeight : null,
        fixtureClass: document.querySelector('.html-fixation')?.className ?? null,
      };
    })()`)

    const assertHeroMetrics = (s, expected, label) => {
      assert.equal(s.heroH3FontSize, expected.h3Font, `${label} Hero 标题字号`)
      assert.equal(s.heroH3LineHeight, expected.h3Line, `${label} Hero 标题计算 line-height（旧站 ruoyi.scss h3=1.1）`)
      assert.equal(s.heroH3MarginTop, expected.h3MarginTop, `${label} Hero 标题 margin-top（旧站 vant reset 为 0）`)
      assert.equal(s.heroH3MarginBottom, expected.h3MarginBottom, `${label} Hero 标题 margin-bottom`)
      assert.equal(s.heroPFontSize, expected.pFont, `${label} Hero 副标题字号`)
      assert.equal(s.heroPLineHeight, expected.pLine, `${label} Hero 副标题计算 line-height（旧站 font-line-1.3 无定义，继承 1.5）`)
      assert.equal(s.heroIconFontSize, expected.iconSize, `${label} Hero diadema 水印图标尺寸`)
      assert.equal(s.heroIconColor, 'rgba(255, 255, 255, 0.1)', `${label} Hero diadema 图标透明度（旧站 icon-bg 局部无定义下的实际效果）`)
      assert.equal(s.heroIconRight, expected.iconRight, `${label} Hero diadema 图标 right 偏移`)
      assert.ok(s.heroIconTransform.includes('matrix('), `${label} Hero diadema 图标 translateX(-50%) 生效`)
    }

    const assertNoLevelRulesLeak = (s, label) => {
      assert.equal(s.htmlClass.includes('html-fixation'), false, `${label} 无 html-fixation 残留`)
      assert.equal(s.heroH3LineHeight, null, `${label} 无 .level-top 标题样式残留`)
      assert.equal(s.heroPLineHeight, null, `${label} 无 .level-top 副标题样式残留`)
      assert.equal(s.heroIconFontSize, null, `${label} 无 diadema 图标样式残留`)
      assert.notEqual(s.certH1LineHeight, '39.6px', `${label} Certifications H1 行高不受 Level Rules 污染`)
    }

    const setViewport = async (width, height, mobile) => {
      await browser.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile })
      await browser.waitTwoFrames()
    }

    // 1. PC 1920px Main：Certifications 2 列卡片 -> Footer 点击进入 -> Level Rules 16px 锁定 -> SPA 离开清理
    await setViewport(1920, 1080, false)
    await browser.navigate('http://www.medwish.com/certifications')
    await browser.waitOrThrow(() => browser.evalInPage(`Boolean(${getNuxtAppExpr} && document.querySelector('[data-testid="static-page-certifications"]'))`), 'PC 1920 Certifications 加载')
    let state = await readLayout()
    assert.equal(state.htmlFontSize, '100px', '1920px 下 rem 根字号为 100px')
    assert.equal(state.htmlClass.includes('html-fixation'), false, 'Certifications 不启用 html-fixation')
    assert.equal(state.certColumns, 2, 'PC Certifications 认证卡片为 2 列')
    assertNoLevelRulesLeak(state, 'PC 1920 Certifications')
    assert.ok(state.scrollWidth <= 1920, 'PC Certifications 无横向滚动')
    assertHeadTimeline(await browser.evalInPage('window.__headTimeline'), expectedIndexableHead('main', '/certifications', 'Certifications | Medwish', STATIC_PAGE_DESCRIPTIONS['/certifications']), 'PC /certifications')

    // 通过 Footer Certifications 链接 SPA 导航（验证已迁移入口不再触发 shop:deferred）
    await browser.evalInPage(`(() => {
      const app = ${getNuxtAppExpr};
      window.__b13Deferred = [];
      app.hooks.hook('shop:deferred', (p) => window.__b13Deferred.push(p));
      document.querySelector('[data-testid="footer-certifications"]').click();
    })()`)
    await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/certifications' && Boolean(document.querySelector('[data-testid="static-page-certifications"]'))`), 'Footer Certifications SPA 导航')
    assert.deepEqual(await browser.evalInPage('window.__b13Deferred'), [], 'Footer Certifications 不触发 shop:deferred')

    // SPA 进入 Level Rules：html-fixation 生效，根字号锁定 16px
    await browser.evalInPage(`${getNuxtAppExpr}.router.push('/level-rules')`)
    await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/level-rules' && Boolean(document.querySelector('[data-testid="static-page-level-rules"]') && document.documentElement.classList.contains('html-fixation'))`), 'SPA 进入 Level Rules')
    state = await readLayout()
    assert.equal(state.htmlFontSize, '16px', 'Level Rules 在 1920px 下锁定 html 字号为 16px')
    assert.equal(state.bodyFontSize, '12px', 'Level Rules 保持旧站 body 12px 基准')
    assert.equal(state.ruleColumns, 2, 'PC Level Rules 积分获取卡片 2 列')
    assert.equal(state.containerMaxWidth, '1536px', '1920px 下 UnoCSS container 展开为 1536px')
    assert.equal(state.heroH3FontSize, '36px')
    assertHeroMetrics(state, {
      h3Font: '36px', h3Line: '39.6px', h3MarginTop: '0px', h3MarginBottom: '16px',
      pFont: '18px', pLine: '27px', iconSize: '180px', iconRight: '-120px',
    }, 'PC 1920 Level Rules')
    assert.ok(state.scrollWidth <= 1920, 'PC Level Rules 无横向滚动')
    assertHeadContract(normalizeBrowserSnapshot(await getSettledHeadSnapshot(browser)), expectedIndexableHead('main', '/level-rules', 'Membership and Points Rules | Medwish', STATIC_PAGE_DESCRIPTIONS['/level-rules']), 'SPA Main /level-rules')

    // 在 Level Rules 内 resize 到 375px，html-fixation 保持 16px，750px 移动样式生效
    await setViewport(375, 812, true)
    await browser.waitOrThrow(() => browser.evalInPage(`getComputedStyle(document.querySelector('.level-top h3')).fontSize === '19.2px'`))
    state = await readLayout()
    assert.equal(state.htmlFontSize, '16px', 'resize 到 H5 后 html-fixation 仍锁定 16px，不被 rem 改为 50px')
    assert.equal(state.heroH3FontSize, '19.2px', '750px 以下 h3 = 1.2rem (19.2px)')
    assertHeroMetrics(state, {
      h3Font: '19.2px', h3Line: '21.12px', h3MarginTop: '0px', h3MarginBottom: '12.8px',
      pFont: '9.6px', pLine: '14.4px', iconSize: '100px', iconRight: '-60px',
    }, 'H5 375 Level Rules')
    assert.equal(state.ruleColumns, 1, 'H5 下积分获取卡片单列')
    assert.equal(state.containerPaddingTop, '16px', 'H5 下 container padding-top = 1rem')
    assert.ok(state.scrollWidth <= 375, `H5 Level Rules 无横向滚动 (scrollWidth=${state.scrollWidth})`)

    // SPA 离开 Level Rules 到 Certifications：html-fixation 立即清理，根字号恢复 rem
    await browser.evalInPage(`${getNuxtAppExpr}.router.push('/certifications')`)
    await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/certifications' && Boolean(document.querySelector('[data-testid="static-page-certifications"]'))`))
    await browser.waitOrThrow(() => browser.evalInPage(`!document.documentElement.classList.contains('html-fixation')`))
    state = await readLayout()
    assert.equal(state.htmlFontSize, '50px', '离开 Level Rules 后恢复 375px 对应 rem 根字号 50px')
    assert.equal(state.htmlClass.includes('html-fixation'), false, '离开后无 html-fixation 残留')
    assert.equal(state.certColumns, 1, '600px 以下 Certifications 认证卡片单列')
    assertNoLevelRulesLeak(state, 'H5 375 SPA 离开后 Certifications')
    assert.ok(state.scrollWidth <= 375, 'H5 Certifications 无横向滚动')
    await assertNoVueErrors('PC/H5 SPA 进入与离开 Level Rules')

    // 2. 750px / 751px 精确边界
    await setViewport(751, 900, false)
    await browser.navigate('http://www.medwish.com/level-rules')
    await browser.waitOrThrow(() => browser.evalInPage(`Boolean(document.querySelector('[data-testid="static-page-level-rules"]') && window.innerWidth === 751)`))
    state = await readLayout()
    assert.equal(state.heroH3FontSize, '36px', '751px 使用 PC 字号 36px')
    assertHeroMetrics(state, {
      h3Font: '36px', h3Line: '39.6px', h3MarginTop: '0px', h3MarginBottom: '16px',
      pFont: '18px', pLine: '27px', iconSize: '180px', iconRight: '-120px',
    }, 'PC 751 Level Rules')
    assert.equal(state.containerPaddingTop, '48px', '751px 使用 py-12 (3rem=48px)')
    assert.ok(state.scrollWidth <= 751, '751px 无横向滚动')

    await setViewport(750, 900, true)
    await browser.waitOrThrow(() => browser.evalInPage(`getComputedStyle(document.querySelector('.level-top h3')).fontSize === '19.2px'`))
    state = await readLayout()
    assert.equal(state.heroH3FontSize, '19.2px', '750px 命中 max-width: 750px (1.2rem=19.2px)')
    assertHeroMetrics(state, {
      h3Font: '19.2px', h3Line: '21.12px', h3MarginTop: '0px', h3MarginBottom: '12.8px',
      pFont: '9.6px', pLine: '14.4px', iconSize: '100px', iconRight: '-60px',
    }, 'H5 750 Level Rules')
    assert.equal(state.containerPaddingTop, '16px', '750px container padding-top 1rem')
    assert.equal(state.htmlFontSize, '16px')
    assert.ok(state.scrollWidth <= 750, '750px 无横向滚动')

    // 3. H5 MX 子路径 + 刷新 + SPA 跨站切换（MX -> Main）清理检查
    await setViewport(375, 812, true)
    await browser.navigate('http://www.medwish.com/mx/level-rules')
    await browser.waitOrThrow(() => browser.evalInPage(`Boolean(document.querySelector('[data-testid="static-page-level-rules"]') && document.querySelector('.mobile-nav-bar'))`), 'H5 MX /mx/level-rules 加载')
    state = await readLayout()
    assert.equal(state.htmlFontSize, '16px')
    assertHeroMetrics(state, {
      h3Font: '19.2px', h3Line: '21.12px', h3MarginTop: '0px', h3MarginBottom: '12.8px',
      pFont: '9.6px', pLine: '14.4px', iconSize: '100px', iconRight: '-60px',
    }, 'H5 MX 375 Level Rules')
    assert.ok(state.scrollWidth <= 375, 'H5 MX Level Rules 无横向滚动')
    assertHeadContract(normalizeBrowserSnapshot(await getSettledHeadSnapshot(browser)), expectedIndexableHead('mx', '/mx/level-rules', 'Membership and Points Rules | Medwish Mexico', STATIC_PAGE_DESCRIPTIONS['/level-rules']), 'H5 MX /mx/level-rules')

    // 页面刷新（整页重新加载）后 html-fixation 与水合一致
    await browser.navigate('http://www.medwish.com/mx/certifications')
    await browser.waitOrThrow(() => browser.evalInPage(`Boolean(document.querySelector('[data-testid="static-page-certifications"]'))`))
    await browser.evalInPage(`${getNuxtAppExpr}.router.push('/mx/level-rules')`)
    await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/mx/level-rules' && document.documentElement.classList.contains('html-fixation')`))
    assert.equal(await browser.evalInPage(`${getNuxtAppExpr}.router.currentRoute.value.name`), 'mx-level-rules', 'MX 克隆路由名正确')

    await browser.evalInPage(`${getNuxtAppExpr}.router.push('/certifications')`)
    await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/certifications' && !document.documentElement.classList.contains('html-fixation')`))
    state = await readLayout()
    assert.equal(state.htmlFontSize, '50px', 'H5 MX -> Main SPA 切换后恢复 Main rem 根字号 50px')
    assertNoLevelRulesLeak(state, 'H5 MX -> Main SPA 切换后 Certifications')
    assertHeadContract(normalizeBrowserSnapshot(await getSettledHeadSnapshot(browser)), expectedIndexableHead('main', '/certifications', 'Certifications | Medwish', STATIC_PAGE_DESCRIPTIONS['/certifications']), 'H5 SPA MX -> Main /certifications')
    await assertNoVueErrors('H5 750px 边界与 Main/MX 刷新切换')
  })
})
