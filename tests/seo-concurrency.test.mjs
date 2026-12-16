import test from 'node:test'
import assert from 'node:assert/strict'
import { extractSiteState, httpRequest, startNitroServer } from './helpers/http.mjs'
import { assertHeadContract, assertNoStackOrServerPathLeak, parseHeadFromHtml } from './helpers/head-contract.mjs'
import { buildExpectedHead } from './helpers/head-fixtures.mjs'
import { runBoundBatch } from './helpers/concurrency-barrier.mjs'

/**
 * 构造 40 路请求矩阵：36 路 prod + 4 路 staging
 * @param {number} round 轮次（1..3）
 * @param {{ prodPort: number, stagingPort: number }} ports
 */
const buildCases40 = (round, { prodPort, stagingPort }) => {
  const cases = []
  const add = (group, server, host, path, expectedOpts, extra = {}) => {
    cases.push({
      id: `${group}-r${round}-${cases.length + 1}`,
      group,
      server,
      port: server === 'prod' ? prodPort : stagingPort,
      host,
      path,
      expected: buildExpectedHead({ host, path, ...expectedOpts }),
      expectedServer: server,
      ...extra
    })
  }

  for (let i = 1; i <= 4; i++) {
    add('G1', 'prod', 'www.medwish.com', `/?utm_source=c${i}`, { path: '/', siteCode: 'main', routeKind: 'home', query: `?utm_source=c${i}` })
  }
  for (let i = 1; i <= 4; i++) {
    add('G2', 'prod', 'www.medwish.com', `/mx/?utm_source=c${i}`, { path: '/mx/', siteCode: 'mx', routeKind: 'home', query: `?utm_source=c${i}` })
  }
  for (let i = 1; i <= 4; i++) {
    add('G3', 'prod', 'mx.medwish.test', `/?utm_source=c${i}`, { path: '/', siteCode: 'mx', routeKind: 'home', query: `?utm_source=c${i}` })
  }
  for (let i = 1; i <= 4; i++) {
    add('G4', 'prod', 'www.medwish.com', `/ssr-test?case=c${i}`, { path: '/ssr-test', siteCode: 'main', routeKind: 'ssr-test', query: `?case=c${i}` })
  }
  for (let i = 1; i <= 4; i++) {
    add('G5', 'prod', 'mx.medwish.test', `/ssr-test?case=c${i}`, { path: '/ssr-test', siteCode: 'mx', routeKind: 'ssr-test', query: `?case=c${i}` })
  }
  for (let i = 1; i <= 4; i++) {
    add('G6', 'prod', 'www.medwish.com', `/site-only?case=c${i}`, { path: '/site-only', siteCode: 'main', routeKind: 'site-only', query: `?case=c${i}` })
  }
  for (let i = 1; i <= 4; i++) {
    add('G7', 'prod', 'mx.medwish.test', `/site-only?case=c${i}`, { path: '/site-only', siteCode: 'mx', routeKind: 'site-only', query: `?case=c${i}` })
  }
  for (let i = 1; i <= 4; i++) {
    const onMain = i % 2 === 1
    const host = onMain ? 'www.medwish.com' : 'mx.medwish.test'
    const siteCode = onMain ? 'mx' : 'mx'
    const path = onMain ? `/mx/non-exist-c${i}` : `/non-exist-c${i}`
    add('G8', 'prod', host, path, { path, siteCode, routeKind: '404', statusCode: 404 })
  }
  for (let i = 1; i <= 4; i++) {
    const siteCode = i % 2 === 1 ? 'main' : 'mx'
    const host = siteCode === 'main' ? 'www.medwish.com' : 'mx.medwish.test'
    add('G9', 'prod', host, `/ssr-error-test?boom=1&case=c${i}`, { path: '/ssr-error-test', siteCode, routeKind: '500', statusCode: 500 })
  }
  add('G10', 'staging', 'staging.medwish.com', '/?case=c1', { path: '/', siteCode: 'main', routeKind: 'home', staging: true })
  add('G10', 'staging', 'staging.medwish.com', '/?case=c2', { path: '/', siteCode: 'main', routeKind: 'home', staging: true })
  add('G10', 'staging', 'staging.medwish.com', '/mx/?case=c3', { path: '/mx/', siteCode: 'mx', routeKind: 'home', staging: true })
  add('G10', 'staging', 'unknown.example.com', '/?case=c4', { path: '/', siteCode: 'main', routeKind: 'home', staging: true })

  assert.equal(cases.length, 40)
  return cases
}

const assertSingleResponse = (c, res) => {
  const label = `${c.id} ${c.host}${c.path}`
  assert.equal(res.status, c.expected.statusCode, `${label} HTTP status`)
  assert.equal(res.boundSocketMatched, true, `${label} must respond on the prebound socket`)

  const expectedGlobalNoindex = c.expected.pageType === 'global-noindex'
  if (expectedGlobalNoindex) {
    assert.equal(res.headers['x-robots-tag'], 'noindex, nofollow', `${label} must emit X-Robots-Tag noindex`)
  } else {
    assert.equal(res.headers['x-robots-tag'], undefined, `${label} must not emit X-Robots-Tag`)
  }

  const snap = parseHeadFromHtml(res.body)
  assertHeadContract(snap, c.expected, label)
  assertNoStackOrServerPathLeak(res.body, label)

  // 站点上下文不得串站：G1 主站、G2/G3/G5/G7/G8/G9-MX 为 MX，G10 staging 主站/MX
  const ctx = extractSiteState(res.body)
  assert.ok(ctx, `${label} must serialize request-site-context`)
  assert.equal(ctx.siteCode, c.expected.siteCode, `${label} serialized siteCode must not cross-contaminate`)
  assert.equal(ctx.isStagingHost, expectedGlobalNoindex, `${label} isStagingHost must match environment`)

  // 不得混入其他请求的 case 标识（本请求 query 中出现的 case=c{i} 除外）
  const ownCase = c.path.match(/case=(c\d+)/)?.[1]
  const foreignCases = [...res.body.matchAll(/case=(c\d+)/g)].map((m) => m[1]).filter((v) => v !== ownCase)
  assert.deepEqual(foreignCases, [], `${label} must not leak other requests' case identifiers`)
}

test('M3.3 40 路并发前置条件：prod 与 staging 双 Nitro 进程可独立启动并完成预热', async (t) => {
  const prod = await startNitroServer({
    NUXT_PUBLIC_SITE_ENV: 'prod',
    NUXT_MX_HOSTS: 'mx.medwish.test',
    NUXT_SEO_TEST_ROUTES_ENABLED: 'true'
  })
  t.after(() => prod.stop())
  const staging = await startNitroServer({
    NUXT_PUBLIC_SITE_ENV: 'staging',
    NUXT_MX_HOSTS: 'mx.medwish.test'
  })
  t.after(() => staging.stop())
  const [p, s] = await Promise.all([
    httpRequest(prod.port, '/api/health'),
    httpRequest(staging.port, '/api/health')
  ])
  assert.equal(p.status, 200)
  assert.equal(s.status, 200)
})

test('M3.3 40 路真实重叠并发 SSR（agent:null + req.socket===socket，连续 3 轮）+ X-Forwarded-Host 伪造', { timeout: 120000 }, async (t) => {
  const prod = await startNitroServer({
    NUXT_PUBLIC_SITE_ENV: 'prod',
    NUXT_MX_HOSTS: 'mx.medwish.test',
    NUXT_SEO_TEST_ROUTES_ENABLED: 'true'
  })
  t.after(() => prod.stop())
  const staging = await startNitroServer({
    NUXT_PUBLIC_SITE_ENV: 'staging',
    NUXT_MX_HOSTS: 'mx.medwish.test'
  })
  t.after(() => staging.stop())
  const ports = { prodPort: prod.port, stagingPort: staging.port }

  // 预热：两进程各请求一次首页与 /ssr-test，完成路由与组件解析预热
  await Promise.all([
    httpRequest(prod.port, '/', { host: 'www.medwish.com' }),
    httpRequest(prod.port, '/ssr-test', { host: 'www.medwish.com' }),
    httpRequest(staging.port, '/', { host: 'staging.medwish.com' })
  ])

  const roundSummaries = []
  for (let round = 1; round <= 3; round++) {
    const cases = buildCases40(round, ports)
    assert.equal(cases.filter((c) => c.server === 'prod').length, 36)
    assert.equal(cases.filter((c) => c.server === 'staging').length, 4)

    const { results, overlap, batchMs, boundCount } = await runBoundBatch(cases)
    assert.equal(boundCount, 40)
    for (let i = 0; i < cases.length; i++) {
      assertSingleResponse(cases[i], results[i])
    }

    const prodStatuses = results.slice(0, 36).map((r) => r.status)
    const stagingStatuses = results.slice(36).map((r) => r.status)
    const summary = {
      round,
      boundCount,
      prodCount: 36,
      stagingCount: 4,
      prodStatuses: prodStatuses.reduce((acc, s) => ({ ...acc, [s]: (acc[s] || 0) + 1 }), {}),
      stagingStatuses: stagingStatuses.reduce((acc, s) => ({ ...acc, [s]: (acc[s] || 0) + 1 }), {}),
      peakConcurrency: overlap.peakConcurrency,
      batchMs: Number(batchMs.toFixed(2)),
      serialSumMs: Number(overlap.sumIndividualMs.toFixed(2)),
      commonOverlapMs: Number(overlap.overlapMs.toFixed(2)),
      firstByteOverlapMs: Number(overlap.firstByteOverlapMs.toFixed(2)),
      dispatchSpreadMs: Number((overlap.maxStart - Math.min(...results.map((r) => r.startTime))).toFixed(2))
    }
    roundSummaries.push(summary)
    t.diagnostic(`Round ${round} concurrency evidence: ${JSON.stringify(summary)}`)
  }

  await t.test('F-XFH-1：Host=www.medwish.com 伪造 X-Forwarded-Host=mx.medwish.test 仍按主站输出', async () => {
    const res = await httpRequest(prod.port, '/', { host: 'www.medwish.com', 'x-forwarded-host': 'mx.medwish.test' })
    assertSingleResponse({
      id: 'F-XFH-1',
      host: 'www.medwish.com',
      path: '/',
      expected: buildExpectedHead({ host: 'www.medwish.com', path: '/', siteCode: 'main', routeKind: 'home' })
    }, { ...res, boundSocketMatched: true })
  })

  await t.test('F-XFH-2：Host=mx.medwish.test 伪造 X-Forwarded-Host=www.medwish.com 仍按 MX 输出', async () => {
    const res = await httpRequest(prod.port, '/', { host: 'mx.medwish.test', 'x-forwarded-host': 'www.medwish.com' })
    assertSingleResponse({
      id: 'F-XFH-2',
      host: 'mx.medwish.test',
      path: '/',
      expected: buildExpectedHead({ host: 'mx.medwish.test', path: '/', siteCode: 'mx', routeKind: 'home' })
    }, { ...res, boundSocketMatched: true })
  })

  t.diagnostic(`Concurrency 3-round summary: ${JSON.stringify(roundSummaries)}`)
})

test('M33-D1 SSR 并发补充复现：MX 独立域名 /mx/ 的 Canonical 与 Title 应符合 MX 首页契约（当前基线预期失败）', async (t) => {
  const prod = await startNitroServer({
    NUXT_PUBLIC_SITE_ENV: 'prod',
    NUXT_MX_HOSTS: 'mx.medwish.test'
  })
  t.after(() => prod.stop())
  const expected = buildExpectedHead({ host: 'mx.medwish.test', path: '/mx/', siteCode: 'mx', routeKind: 'home' })
  const res = await httpRequest(prod.port, '/mx/', { host: 'mx.medwish.test' })
  assert.equal(res.status, 200)
  const snap = parseHeadFromHtml(res.body)
  t.diagnostic(`M33-D1 concurrency probe actual: ${JSON.stringify({ title: snap.title, canonical: snap.canonical, ogUrl: snap.og.url })}`)
  assertHeadContract(snap, expected, 'M33-D1-concurrency-mx-standalone-/mx/')
})
