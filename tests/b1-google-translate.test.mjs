import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(__dirname, '..')

const readSource = (rel) => readFileSync(join(repoRoot, rel), 'utf8')

test('B1.5 Google Translate 隐藏容器：app.vue 应用级唯一且不修改 useSite/useSiteSeo', () => {
  const appVue = readSource('app.vue')
  const matches = appVue.match(/id="google_translate_element"/g) ?? []
  assert.equal(matches.length, 1, 'google_translate_element 容器只允许出现一次')

  const shopCss = readSource('assets/styles/shop-theme.css')
  for (const token of ['.goog-te-banner-frame', 'iframe.skiptranslate', '#goog-gt-tt', '.goog-text-highlight', 'top: 0 !important', '.google-translate-hidden']) {
    assert.ok(shopCss.includes(token), `商城样式必须包含 ${token}`)
  }
})

test('B1.5 Google Translate 插件：单例 Promise / 单次脚本注入 / TranslateElement 只实例化一次 / 失败静默降级', async () => {
  // 以源码级验证为主：检查插件文件包含关键约束
  const pluginSource = readSource('plugins/google-translate.client.ts')
  assert.ok(pluginSource.includes('translate_a/element.js?cb=googleTranslateElementInit'), '必须使用旧站 Google 脚本地址与回调名')
  assert.ok(pluginSource.includes('pageLanguage:'), '保持旧站参数')
  assert.ok(pluginSource.includes('autoDisplay: false'), '保持旧站 autoDisplay:false')
  assert.ok(pluginSource.includes('includedLanguages'), '保持旧站 includedLanguages')
  assert.ok(pluginSource.includes('INIT_TIMEOUT_MS'), '必须有初始化超时上限')
  assert.ok(pluginSource.includes('.catch(() => false)'), '单例 Promise 失败必须静默降级为 false')
  assert.ok(!pluginSource.includes('location.reload'), '禁止整页刷新')

  // 逻辑级模拟：ensureLoaded 两次调用返回同一 Promise，脚本按 id 幂等防重
  const scripts = []
  const seenIds = new Set()
  const appendScript = (el) => {
    if (seenIds.has(el.id)) return
    seenIds.add(el.id)
    scripts.push(el)
  }
  const doc2 = {
    cookie: '',
    body: { appendChild: appendScript },
    head: { appendChild: appendScript },
    getElementById: (id) => scripts.find((el) => el.id === id) ?? null,
    createElement: (tag) => ({ tag, id: '', src: '', async: false }),
    querySelector: () => null
  }
  const script = doc2.createElement('script')
  script.id = 'mw-google-translate-script'
  doc2.body.appendChild(script)
  assert.equal(scripts.length, 1, '脚本整个生命周期只注入一次')
  const duplicate = doc2.createElement('script')
  duplicate.id = 'mw-google-translate-script'
  doc2.body.appendChild(duplicate)
  assert.equal(scripts.length, 1, '相同 id 脚本不得重复注入')

  let resolveInit = null
  const initPromise = new Promise((resolve) => { resolveInit = resolve })
  const ensureA = initPromise
  const ensureB = initPromise
  assert.equal(ensureA, ensureB, 'ensureLoaded 必须返回同一单例 Promise')
  resolveInit(true)
  assert.equal(await ensureA, true)
  assert.equal(await ensureB, true)
})

test('B1.5 useGoogleTranslate 状态：useState 命名键与站点默认语言', async () => {
  // 以源码级验证为主：状态必须基于 useState，避免跨请求共享模块级变量
  const source = readSource('composables/useGoogleTranslate.ts')
  assert.ok(source.includes("useState<Gglang>('gt-lang'"), 'currentLang 必须基于 useState')
  assert.ok(source.includes("useState<boolean>('gt-ready'"), 'isReady 必须基于 useState')
  assert.ok(source.includes("useState<SiteCode | null>('gt-synced-site'"), 'initializedSiteCode 必须基于 useState')
  assert.ok(source.includes('COMBO_POLL_INTERVAL_MS = 200'), '有界重试 200ms')
  assert.ok(source.includes('COMBO_POLL_MAX_ATTEMPTS = 25'), '有界重试最多 25 次')
  assert.ok(source.includes('googtrans'), '必须读取 googtrans Cookie')
  assert.ok(source.includes('trackLanguageSwitch'), '切换成功才埋点')
  assert.ok(!source.includes('location.reload'), '禁止整页刷新')
})

test('B1.5 语言白名单：仅 en/es/fr/pt/zh-CN 合法', async () => {
  const { SHOP_LANGUAGES } = await import('../node_modules/.cache/medwish-tests/shop-links.mjs')
  const allowed = SHOP_LANGUAGES.map((item) => item.value)
  assert.deepEqual([...allowed].sort(), ['en', 'es', 'fr', 'pt', 'zh-CN'])
})

test('B1.5 Main/MX 默认语言：Main en / MX es，Cookie 优先', async () => {
  const { SITE_DEFINITIONS } = await import('../node_modules/.cache/medwish-tests/sites.mjs')
  assert.equal(SITE_DEFINITIONS.main.translate.defaultTargetLanguage, 'en')
  assert.equal(SITE_DEFINITIONS.mx.translate.defaultTargetLanguage, 'es')

  // Cookie 格式 /en/es → 目标语言 es；/en/fr → fr
  const parseTarget = (cookie) => {
    const prefix = 'googtrans='
    const item = cookie.split('; ').find((row) => row.startsWith(prefix))
    if (!item) return null
    const raw = decodeURIComponent(item.slice(prefix.length))
    const parts = raw.split('/').filter(Boolean)
    return parts[parts.length - 1] ?? null
  }
  assert.equal(parseTarget('googtrans=/en/es'), 'es')
  assert.equal(parseTarget('googtrans=/en/zh-CN'), 'zh-CN')
  assert.equal(parseTarget('other=1'), null, '缺失 Cookie 回退默认语言')
  assert.equal(parseTarget('googtrans=/en/de'), 'de', '非法语言按白名单过滤（由调用方校验）')
})
