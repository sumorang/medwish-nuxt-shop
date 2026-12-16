import test from 'node:test'
import assert from 'node:assert/strict'
import { httpRequest, startNitroServer } from './helpers/http.mjs'

const MAIN_HOME_TITLE = 'One-Stop Hospital Project Solutions Provider | Buy Medical Equipment List Online & Buy Hospital Furniture Platform'
const MX_HOME_TITLE = 'Medwish Mexico: One-Stop Hospital Project Solutions Provider | Buy Medical Equipment & Hospital Furniture'
const HOME_DESCRIPTION = 'Medwish is a one-stop hospital project solutions provider connecting international healthcare buyers with medical equipment manufacturers and suppliers in China. Explore medical equipment, buy hospital furniture online, and source complete department packages through one platform. From equipment selection and procurement to international logistics, installation and after-sales support, Medwish helps simplify hospital projects worldwide. Submit your equipment list and request a quotation.'

const decodeHtml = (text) => text
  .replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'")
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&amp;/g, '&')

const extractHead = (html) => {
  const match = html.match(/<head>([\s\S]*?)<\/head>/)
  assert.ok(match, 'response HTML must contain <head>')
  return match[1]
}

const extractHtmlAttrs = (html) => {
  const match = html.match(/<html([^>]*)>/)
  assert.ok(match, 'response HTML must contain <html>')
  return match[1]
}

const extractTitle = (head) => {
  const titles = [...head.matchAll(/<title[^>]*>([\s\S]*?)<\/title>/g)]
  assert.equal(titles.length, 1, `expected exactly one <title>, got ${titles.length}`)
  return decodeHtml(titles[0][1].trim())
}

const extractMeta = (head, attr, value) => {
  const tags = [...head.matchAll(/<meta\b[^>]*>/g)].map((m) => m[0])
    .filter((tag) => new RegExp(`${attr}="${value}"`).test(tag))
  assert.equal(tags.length, 1, `expected exactly one <meta ${attr}="${value}">, got ${tags.length}`)
  const content = tags[0].match(/content="([^"]*)"/)
  assert.ok(content, `<meta ${attr}="${value}"> must have content`)
  return decodeHtml(content[1])
}

const findMetaContent = (head, attr, value) => {
  const tag = [...head.matchAll(/<meta\b[^>]*>/g)].map((m) => m[0])
    .find((item) => new RegExp(`${attr}="${value}"`).test(item))
  if (!tag) return undefined
  const content = tag.match(/content="([^"]*)"/)
  return content ? decodeHtml(content[1]) : undefined
}

const extractCanonicals = (head) => [...head.matchAll(/<link\b[^>]*rel="canonical"[^>]*>/g)]
  .map((m) => m[0].match(/href="([^"]*)"/)?.[1])
  .filter(Boolean)

const assertTripletTitle = (head, expected) => {
  const title = extractTitle(head)
  const ogTitle = extractMeta(head, 'property', 'og:title')
  const twitterTitle = extractMeta(head, 'name', 'twitter:title')
  assert.equal(title, expected)
  assert.equal(ogTitle, expected, 'og:title must equal final <title>')
  assert.equal(twitterTitle, expected, 'twitter:title must equal final <title>')
}

const assertCommonMeta = (head, expectedTitle, { noindex = false } = {}) => {
  assert.equal(extractMeta(head, 'name', 'description'), HOME_DESCRIPTION)
  assert.equal(extractMeta(head, 'property', 'og:description'), HOME_DESCRIPTION)
  assert.equal(extractMeta(head, 'name', 'twitter:description'), HOME_DESCRIPTION)
  assert.equal(extractMeta(head, 'property', 'og:locale'), 'en_US')
  assert.equal(extractMeta(head, 'name', 'twitter:card'), 'summary')
  assert.equal(findMetaContent(head, 'property', 'og:image'), undefined, 'must not fabricate og:image')
  if (noindex) {
    assert.equal(extractMeta(head, 'name', 'robots'), 'noindex, nofollow')
  } else {
    assert.equal(findMetaContent(head, 'name', 'robots'), undefined, 'public pages must not output robots noindex')
  }
  assert.ok(expectedTitle.length > 0)
}

test('M3.1 SSR 首页与内页：Canonical、语言、固定标题与三处标题一致', async (t) => {
  const server = await startNitroServer({
    NUXT_PUBLIC_SITE_ENV: 'prod',
    NUXT_MX_HOSTS: 'mx.medwish.test'
  })
  t.after(() => server.stop())
  const { port } = server
  const mainHost = { host: 'www.medwish.com' }
  const mxHost = { host: 'mx.medwish.test' }

  const cases = [
    {
      path: '/',
      headers: mainHost,
      title: MAIN_HOME_TITLE,
      canonical: 'https://www.medwish.com/',
      ogSiteName: 'Medwish',
      ogType: 'website'
    },
    {
      path: '/index',
      headers: mainHost,
      title: MAIN_HOME_TITLE,
      canonical: 'https://www.medwish.com/',
      ogSiteName: 'Medwish',
      ogType: 'website'
    },
    {
      path: '/mx/',
      headers: mainHost,
      title: MX_HOME_TITLE,
      canonical: 'https://www.medwish.com/mx/',
      ogSiteName: 'Medwish Mexico',
      ogType: 'website'
    },
    {
      path: '/',
      headers: mxHost,
      title: MX_HOME_TITLE,
      canonical: 'https://www.medwish.com/mx/',
      ogSiteName: 'Medwish Mexico',
      ogType: 'website'
    },
    {
      path: '/ssr-test',
      headers: mainHost,
      title: 'SSR 测试页 | Medwish',
      canonical: 'https://www.medwish.com/ssr-test',
      ogSiteName: 'Medwish',
      ogType: 'website',
      noindex: true
    },
    {
      path: '/ssr-test',
      headers: mxHost,
      title: 'SSR 测试页 | Medwish Mexico',
      canonical: 'https://www.medwish.com/mx/ssr-test',
      ogSiteName: 'Medwish Mexico',
      ogType: 'website',
      noindex: true
    },
    {
      path: '/site-only',
      headers: mainHost,
      title: '仅 useSite 测试页 | Medwish',
      canonical: 'https://www.medwish.com/site-only',
      ogSiteName: 'Medwish',
      ogType: 'website',
      noindex: true
    },
    {
      path: '/site-only',
      headers: mxHost,
      title: '仅 useSite 测试页 | Medwish Mexico',
      canonical: 'https://www.medwish.com/mx/site-only',
      ogSiteName: 'Medwish Mexico',
      ogType: 'website',
      noindex: true
    }
  ]

  for (const item of cases) {
    const res = await httpRequest(port, item.path, item.headers)
    assert.equal(res.status, 200, `${item.headers.host}${item.path} must return HTTP 200`)
    assert.match(extractHtmlAttrs(res.body), /lang="en"/)
    const head = extractHead(res.body)
    assertTripletTitle(head, item.title)
    assertCommonMeta(head, item.title, { noindex: item.noindex === true })
    assert.deepEqual(extractCanonicals(head), item.noindex ? [] : [item.canonical])
    if (item.noindex) {
      assert.equal(findMetaContent(head, 'property', 'og:url'), undefined)
    } else {
      assert.equal(extractMeta(head, 'property', 'og:url'), item.canonical)
    }
    assert.equal(extractMeta(head, 'property', 'og:site_name'), item.ogSiteName)
    assert.equal(extractMeta(head, 'property', 'og:type'), item.ogType)
  }
})

test('M3.1 伪造 X-Forwarded-Host 不影响站点识别与 Canonical', async (t) => {
  const server = await startNitroServer({
    NUXT_PUBLIC_SITE_ENV: 'prod',
    NUXT_MX_HOSTS: 'mx.medwish.test'
  })
  t.after(() => server.stop())

  const res = await httpRequest(server.port, '/', {
    host: 'www.medwish.com',
    'x-forwarded-host': 'mx.medwish.test'
  })
  assert.equal(res.status, 200)
  const head = extractHead(res.body)
  assertTripletTitle(head, MAIN_HOME_TITLE)
  assert.deepEqual(extractCanonicals(head), ['https://www.medwish.com/'])
  assert.equal(extractMeta(head, 'property', 'og:url'), 'https://www.medwish.com/')
})

test('M3.1 未知 Host 与 staging 不输出 Canonical / og:url，并同步输出 Robots Meta 与 X-Robots-Tag', async (t) => {
  const prodServer = await startNitroServer({
    NUXT_PUBLIC_SITE_ENV: 'prod',
    NUXT_MX_HOSTS: 'mx.medwish.test'
  })
  t.after(() => prodServer.stop())

  const unknownRes = await httpRequest(prodServer.port, '/', { host: 'unknown.example.com' })
  assert.equal(unknownRes.status, 200)
  assert.equal(unknownRes.headers['x-robots-tag'], 'noindex, nofollow')
  const unknownHead = extractHead(unknownRes.body)
  assert.deepEqual(extractCanonicals(unknownHead), [])
  assert.equal(findMetaContent(unknownHead, 'property', 'og:url'), undefined)
  assert.equal(extractMeta(unknownHead, 'name', 'robots'), 'noindex, nofollow')

  const stagingServer = await startNitroServer({
    NUXT_PUBLIC_SITE_ENV: 'staging',
    NUXT_MX_HOSTS: 'mx.medwish.test'
  })
  t.after(() => stagingServer.stop())

  const stagingRes = await httpRequest(stagingServer.port, '/', { host: 'staging.medwish.com' })
  assert.equal(stagingRes.status, 200)
  assert.equal(stagingRes.headers['x-robots-tag'], 'noindex, nofollow')
  const stagingHead = extractHead(stagingRes.body)
  assert.deepEqual(extractCanonicals(stagingHead), [])
  assert.equal(findMetaContent(stagingHead, 'property', 'og:url'), undefined)
  assert.equal(extractMeta(stagingHead, 'name', 'robots'), 'noindex, nofollow')
})

test('M3.2 404 错误页：真实 HTTP 404，主站与 MX 独立输出唯一 SEO 且不输出 Canonical', async (t) => {
  const server = await startNitroServer({
    NUXT_PUBLIC_SITE_ENV: 'prod',
    NUXT_MX_HOSTS: 'mx.medwish.test'
  })
  t.after(() => server.stop())

  const cases = [
    { path: '/non-exist-page-test', host: 'www.medwish.com', title: '404 - Page Not Found | Medwish', siteName: 'Medwish' },
    { path: '/non-exist-page-test', host: 'mx.medwish.test', title: '404 - Page Not Found | Medwish Mexico', siteName: 'Medwish Mexico' },
    { path: '/mx/non-exist-page-test', host: 'www.medwish.com', title: '404 - Page Not Found | Medwish Mexico', siteName: 'Medwish Mexico' }
  ]

  for (const item of cases) {
    const res = await httpRequest(server.port, item.path, { host: item.host })
    assert.equal(res.status, 404, `${item.host}${item.path} must return HTTP 404`)
    const head = extractHead(res.body)
    assertTripletTitle(head, item.title)
    assert.equal(extractMeta(head, 'name', 'description'), 'The page you requested could not be found.')
    assert.equal(extractMeta(head, 'name', 'robots'), 'noindex, nofollow')
    assert.deepEqual(extractCanonicals(head), [])
    assert.equal(findMetaContent(head, 'property', 'og:url'), undefined)
    assert.equal(extractMeta(head, 'property', 'og:site_name'), item.siteName)
    assert.equal(extractMeta(head, 'property', 'og:locale'), 'en_US')
  }
})

test('M3.2 可控 SSR 500 测试路由：开关默认关闭返回 404，显式开启后可触发真实 500 且不泄露敏感信息', async (t) => {
  const disabledServer = await startNitroServer({
    NUXT_PUBLIC_SITE_ENV: 'prod',
    NUXT_MX_HOSTS: 'mx.medwish.test'
  })
  t.after(() => disabledServer.stop())

  const disabledRes = await httpRequest(disabledServer.port, '/ssr-error-test?boom=1', { host: 'www.medwish.com' })
  assert.equal(disabledRes.status, 404, 'NUXT_SEO_TEST_ROUTES_ENABLED 未开启时必须返回 404，不得触发故意 500')
  assertTripletTitle(extractHead(disabledRes.body), '404 - Page Not Found | Medwish')
  assert.equal((await httpRequest(disabledServer.port, '/mx/ssr-error-test?boom=1', { host: 'www.medwish.com' })).status, 404)

  const enabledServer = await startNitroServer({
    NUXT_PUBLIC_SITE_ENV: 'prod',
    NUXT_MX_HOSTS: 'mx.medwish.test',
    NUXT_SEO_TEST_ROUTES_ENABLED: 'true'
  })
  t.after(() => enabledServer.stop())

  const normalRes = await httpRequest(enabledServer.port, '/ssr-error-test', { host: 'www.medwish.com' })
  assert.equal(normalRes.status, 200, '开关开启但不带 boom=1 时返回 200')
  assert.equal(extractMeta(extractHead(normalRes.body), 'name', 'robots'), 'noindex, nofollow')

  const boomRes = await httpRequest(enabledServer.port, '/ssr-error-test?boom=1', { host: 'www.medwish.com' })
  assert.equal(boomRes.status, 500, '开关开启且 boom=1 时必须返回真实 HTTP 500')
  const boomHead = extractHead(boomRes.body)
  assertTripletTitle(boomHead, '500 - Server Error | Medwish')
  assert.equal(extractMeta(boomHead, 'name', 'description'), 'The server encountered an error. Please try again later.')
  assert.equal(extractMeta(boomHead, 'name', 'robots'), 'noindex, nofollow')
  assert.deepEqual(extractCanonicals(boomHead), [])
  assert.equal(findMetaContent(boomHead, 'property', 'og:url'), undefined)
  assert.doesNotMatch(boomHead, /Controlled SSR test failure/)
  assert.doesNotMatch(boomRes.body, /D:\/|D:\\|node_modules|ssr-error-test\.vue|\s+at\s+.*\(.*:\d+:\d+\)/)
})

test('M3.2 /robots.txt：prod 主站与 MX 规则一致，允许 /_nuxt/ 与私人页面抓取，staging/未知 Host 禁止全部抓取', async (t) => {
  const prodServer = await startNitroServer({
    NUXT_PUBLIC_SITE_ENV: 'prod',
    NUXT_MX_HOSTS: 'mx.medwish.test'
  })
  t.after(() => prodServer.stop())

  const expectedProdRules = 'User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /dev-api/\n'
  for (const headers of [
    { host: 'www.medwish.com' },
    { host: 'mx.medwish.test' }
  ]) {
    const res = await httpRequest(prodServer.port, '/robots.txt', headers)
    assert.equal(res.status, 200)
    assert.match(String(res.headers['content-type']), /^text\/plain/)
    assert.equal(res.body, expectedProdRules)
    assert.doesNotMatch(res.body, /_nuxt|cart|login|order|Sitemap/i)
  }

  const spoofedRes = await httpRequest(prodServer.port, '/robots.txt', {
    host: 'www.medwish.com',
    'x-forwarded-host': 'mx.medwish.test'
  })
  assert.equal(spoofedRes.status, 200)
  assert.equal(spoofedRes.body, expectedProdRules)

  const unknownRes = await httpRequest(prodServer.port, '/robots.txt', { host: 'unknown.example.com' })
  assert.equal(unknownRes.status, 200)
  assert.equal(unknownRes.body, 'User-agent: *\nDisallow: /\n')

  const stagingServer = await startNitroServer({
    NUXT_PUBLIC_SITE_ENV: 'staging',
    NUXT_MX_HOSTS: 'mx.medwish.test'
  })
  t.after(() => stagingServer.stop())

  for (const headers of [{ host: 'staging.medwish.com' }, { host: 'unknown.example.com' }]) {
    const res = await httpRequest(stagingServer.port, '/robots.txt', headers)
    assert.equal(res.status, 200)
    assert.match(String(res.headers['content-type']), /^text\/plain/)
    assert.equal(res.body, 'User-agent: *\nDisallow: /\n')
  }
})
