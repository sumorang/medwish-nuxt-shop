// 独立抽查脚本（证据用，仓库外）：启动候选构建产物，核查 About/Contact × 3 站点形态 × PC/手机 UA 的原始 SSR HTML
// 期望值来自 evidence/expectations.md（旧站 10733e0 + B1 计划 600d78a），不引用仓库内测试断言
import { spawn } from 'node:child_process'
import http from 'node:http'

const ROOT = 'd:/git/1medwish/qa-b16-2c2e7ae/src'
const PORT = 3117

const EXPECT = {
  '/about-medwish': {
    desc: 'Learn about Medwish.com, a leading global B2B medical equipment marketplace. Discover our mission to simplify medical sourcing, integrate global logistics, and provide turnkey solutions for hospitals worldwide.',
    keywords: 'About Medwish.com',
    titleMain: 'About Medwish.com | Medwish',
    titleMx: 'About Medwish.com | Medwish Mexico',
    jsonldPageType: 'AboutPage'
  },
  '/contact-us': {
    desc: 'Contact Medwish.com for professional B2B medical equipment sourcing, wholesale hospital furniture, global logistics, and customized hospital turnkey project solutions.',
    keywords: 'Contact Us',
    titleMain: 'Contact Us | Medwish',
    titleMx: 'Contact Us | Medwish Mexico',
    jsonldPageType: 'ContactPage'
  }
}

const UAS = {
  PC: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  Mobile: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
}

const SITES = [
  { label: 'Main', host: 'www.medwish.com', prefix: '', site: 'main' },
  { label: 'Main/mx', host: 'www.medwish.com', prefix: '/mx', site: 'mx' },
  { label: 'MX-Host', host: 'mx.medwish.test', prefix: '', site: 'mx' }
]

const get = (path, host, ua) => new Promise((resolve, reject) => {
  const req = http.request({ host: '127.0.0.1', port: PORT, path, headers: { Host: host, 'User-Agent': ua } }, (res) => {
    let body = ''
    res.setEncoding('utf8')
    res.on('data', (c) => (body += c))
    res.on('end', () => resolve({ status: res.statusCode, body }))
  })
  req.on('error', reject)
  req.end()
})

const pick = (re, html) => html.match(re)?.[1] ?? null
const count = (re, html) => (html.match(re) || []).length

const analyze = (html) => {
  const title = pick(/<title>([^<]*)<\/title>/, html)
  const desc = pick(/<meta\s+name="description"\s+content="([^"]*)"/, html)
  const keywords = pick(/<meta\s+name="keywords"\s+content="([^"]*)"/, html)
  const canonical = pick(/<link\s+rel="canonical"\s+href="([^"]*)"/, html)
  const ogUrl = pick(/<meta\s+property="og:url"\s+content="([^"]*)"/, html)
  const ogTitle = pick(/<meta\s+property="og:title"\s+content="([^"]*)"/, html)
  const twCard = pick(/<meta\s+name="twitter:card"\s+content="([^"]*)"/, html)
  const jsonldTypes = []
  for (const m of html.matchAll(/<script\s+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      const data = JSON.parse(m[1])
      const graph = data['@graph'] ?? [data]
      for (const node of graph) jsonldTypes.push(node['@type'])
    } catch { jsonldTypes.push('INVALID_JSON') }
  }
  return {
    title, desc, keywords, canonical, ogUrl, ogTitle, twCard, jsonldTypes,
    counts: {
      title: count(/<title>/g, html),
      description: count(/name="description"/g, html),
      canonical: count(/rel="canonical"/g, html),
      jsonld: count(/type="application\/ld\+json"/g, html)
    }
  }
}

const child = spawn(process.execPath, ['.output/server/index.mjs'], {
  cwd: ROOT,
  env: {
    ...process.env, PORT: String(PORT), NUXT_API_INTERNAL_BASE: 'http://127.0.0.1:1',
    NUXT_PUBLIC_SITE_ENV: 'prod', NUXT_MX_HOSTS: 'mx.medwish.test'
  },
  stdio: ['ignore', 'pipe', 'pipe']
})
child.stderr.on('data', (d) => process.stderr.write(`[server] ${d}`))

try {
  // 等待服务就绪
  let up = false
  for (let i = 0; i < 60 && !up; i++) {
    try { const r = await get('/api/health', 'www.medwish.com', UAS.PC); up = r.status === 200 } catch { await new Promise((r) => setTimeout(r, 500)) }
  }
  if (!up) throw new Error('server did not start')

  let failures = 0
  for (const page of Object.keys(EXPECT)) {
    const exp = EXPECT[page]
    for (const site of SITES) {
      for (const [uaLabel, ua] of Object.entries(UAS)) {
        const path = site.prefix + page
        const { status, body } = await get(path, site.host, ua)
        const a = analyze(body)
        const expTitle = site.site === 'mx' ? exp.titleMx : exp.titleMain
        const checks = {
          'status==200': status === 200,
          'title==期望': a.title === expTitle,
          'desc==期望': a.desc === exp.desc,
          'keywords==期望': a.keywords === exp.keywords,
          'canonical存在且唯一': a.counts.canonical === 1 && !!a.canonical,
          // 底座已批准规则：canonical 由静态 canonicalOrigin(恒 https://www.medwish.com) + canonicalBasePath(MX=/mx) 计算，不读请求 Host
          'canonical符合底座规则': site.site === 'mx'
            ? a.canonical === `https://www.medwish.com/mx${page}`
            : a.canonical === `https://www.medwish.com${page}`,
          'title唯一': a.counts.title === 1,
          'desc唯一': a.counts.description === 1,
          'jsonld含页面类型': a.jsonldTypes.includes(exp.jsonldPageType),
          'jsonld含Organization': a.jsonldTypes.includes('Organization'),
          'og:url==canonical域': (a.ogUrl ?? '') !== '' && (a.ogUrl === a.canonical),
          'og:title存在': !!a.ogTitle,
          'twitter:card存在': !!a.twCard
        }
        const bad = Object.entries(checks).filter(([, v]) => !v).map(([k]) => k)
        if (bad.length) failures++
        console.log(`${bad.length ? 'FAIL' : 'PASS'} ${page} ${site.label} ${uaLabel} status=${status}`)
        console.log(`     title=${JSON.stringify(a.title)}`)
        console.log(`     canonical=${a.canonical} og:url=${a.ogUrl} twitter:card=${a.twCard} jsonld=${a.jsonldTypes.join('+')}`)
        if (bad.length) console.log(`     FAILED CHECKS: ${bad.join(', ')}; desc=${JSON.stringify(a.desc)}; keywords=${JSON.stringify(a.keywords)}`)
      }
    }
  }
  console.log(failures === 0 ? 'ALL 12 COMBOS PASS' : `${failures} COMBO(S) FAILED`)
  process.exitCode = failures === 0 ? 0 : 1
} finally {
  child.kill('SIGKILL')
}
