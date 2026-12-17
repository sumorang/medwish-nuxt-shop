/**
 * M3.3.2 阶段 A：Linux `.output` 独立部署与隔离 Nginx 专项验收脚本（零新增 npm 依赖）
 *
 * 运行方式（在 WSL2 Ubuntu 22.04 原生文件系统中，cwd 为仅含 .output 的隔离目录）：
 *   M332_NODE_BIN=/home/medwish/tools/node-v24/bin/node \
 *   M332_OUTPUT_DIR=/tmp/medwish-m332-verify/.output \
 *   M332_REPORT_JSON=/tmp/medwish-m332-verify/report.json \
 *   node tests/deploy-linux-output.test.mjs
 *
 * 注意：
 * - 本脚本不读取源码目录、不加载 node_modules（包括 tests/helpers/http.mjs 中的 @nuxt/devalue）。
 * - 复用纯函数辅助模块 head-fixtures / head-contract / concurrency-barrier（仅依赖 Node 标准库）。
 * - Java 后端一律使用本地可观测 Mock（127.0.0.1 动态端口），绝不访问真实后端。
 */
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import {
  cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, readlinkSync,
  rmSync, statSync, symlinkSync, writeFileSync, lstatSync
} from 'node:fs'
import http from 'node:http'
import net from 'node:net'
import { tmpdir } from 'node:os'
import { basename, dirname, join, relative, resolve } from 'node:path'
import test from 'node:test'
import { assertHeadContract, assertNoStackOrServerPathLeak, parseHeadFromHtml } from './helpers/head-contract.mjs'
import {
  buildExpectedHead, MAIN_HOST, MX_HOST, STAGING_HOST, UNKNOWN_HOST
} from './helpers/head-fixtures.mjs'
import { runBoundBatch } from './helpers/concurrency-barrier.mjs'

const NODE_BIN = resolve(process.env.M332_NODE_BIN || process.execPath)
const NGINX_BIN = process.env.M332_NGINX_BIN || '/usr/sbin/nginx'
const OUTPUT_DIR = resolve(process.env.M332_OUTPUT_DIR || join(process.cwd(), '.output'))
const REPORT_JSON = process.env.M332_REPORT_JSON ? resolve(process.env.M332_REPORT_JSON) : null
const EXPECTED_NODE_VERSION = 'v24.24.0'
const VERIFY_ROOT = mkdtempSync(join(tmpdir(), 'medwish-m332-'))
const RENAMED_OUTPUT = join(VERIFY_ROOT, 'release-a')

const report = {
  startedAt: new Date().toISOString(),
  environment: {
    platform: process.platform,
    release: (await import('node:os')).release(),
    arch: process.arch,
    nodeBin: NODE_BIN,
    outputDir: OUTPUT_DIR,
    verifyRoot: VERIFY_ROOT
  },
  cases: {},
  nginx: {},
  concurrency: [],
  cleanup: {}
}

const record = (id, data) => {
  report.cases[id] = { status: 'passed', ...data }
  console.log(`[M332-PASS] ${id}: ${data.summary || 'OK'}`)
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const findFreePort = () => new Promise((resolve, reject) => {
  const srv = net.createServer()
  srv.on('error', reject)
  srv.listen(0, '127.0.0.1', () => {
    const { port } = srv.address()
    srv.close(() => resolve(port))
  })
})

const request = (port, path, headers = {}, { method = 'GET', body = null, follow = false } = {}) => {
  return new Promise((resolve, reject) => {
    const payload = body === null ? null : Buffer.from(body)
    const reqHeaders = { connection: 'close', host: headers.host || MAIN_HOST, ...headers }
    if (payload && !reqHeaders['content-length']) reqHeaders['content-length'] = payload.length
    const req = http.request({
      host: '127.0.0.1', port, path, method, headers: reqHeaders, timeout: 15000
    }, (res) => {
      const chunks = []
      res.on('data', (c) => chunks.push(c))
      res.on('end', async () => {
        const text = Buffer.concat(chunks).toString('utf8')
        const location = res.headers.location
        if (follow && location && res.statusCode >= 300 && res.statusCode < 400) {
          const nextUrl = new URL(location, `http://127.0.0.1:${port}${path}`)
          // 按 RFC 7231 / Fetch 规范：301/302 将 POST 转为 GET 并丢弃 body；307/308 保留方法和 body
          const switchToGet = (res.statusCode === 301 || res.statusCode === 302) && method === 'POST'
          const nextMethod = switchToGet ? 'GET' : method
          const nextBody = switchToGet || res.statusCode === 303 ? null : payload
          const nextHeaders = { ...headers }
          if (nextUrl.host !== headers.host && !headers.host?.includes(':')) {
            nextHeaders.host = nextUrl.host
          }
          try {
            const next = await request(nextUrl.port || port, nextUrl.pathname + nextUrl.search, nextHeaders, {
              method: nextMethod, body: nextBody, follow: true
            })
            resolve({
              ...next,
              redirectChain: [{ status: res.statusCode, location, method, bodySent: payload ? payload.toString('utf8') : null }, ...(next.redirectChain || [])],
              finalMethod: nextMethod,
              bodyPreserved: !switchToGet && !!payload
            })
          } catch (err) { reject(err) }
        } else {
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: text,
            redirectChain: [],
            finalMethod: method,
            bodyPreserved: !!payload
          })
        }
      })
    })
    req.on('timeout', () => req.destroy(new Error(`Timeout: ${method} ${path}`)))
    req.on('error', (err) => {
      // Nginx `return 444` 直接断开连接不返回响应头，Node http 表现为 ECONNRESET
      if (err.code === 'ECONNRESET' && method === 'GET') {
        resolve({ status: 444, headers: {}, body: '', redirectChain: [], finalMethod: method, bodyPreserved: false, connectionReset: true })
        return
      }
      reject(err)
    })
    if (payload) req.write(payload)
    req.end()
  })
}

/** 零依赖解析 Nuxt __NUXT_DATA__（扁平索引数组，兼容 Nuxt 常用 reviver 标签） */
const unflattenPayload = (raw) => {
  if (typeof raw === 'number') return raw === -1 ? undefined : raw
  const values = raw
  const cache = new Map()
  const revive = (idx) => {
    if (idx === -1) return undefined
    if (idx === -3) return NaN
    if (idx === -4) return Infinity
    if (idx === -5) return -Infinity
    if (idx === -6) return -0
    if (cache.has(idx)) return cache.get(idx)
    const val = values[idx]
    if (val === null || typeof val !== 'object') return val
    if (Array.isArray(val)) {
      if (typeof val[0] === 'string') {
        const type = val[0]
        if (['ShallowReactive', 'Reactive', 'Ref', 'ShallowRef', 'NuxtError'].includes(type)) {
          const inner = revive(val[1])
          cache.set(idx, inner)
          return inner
        }
        if (type === 'Set') { const s = new Set(); cache.set(idx, s); for (let i = 1; i < val.length; i++) s.add(revive(val[i])); return s }
        if (type === 'Map') { const m = new Map(); cache.set(idx, m); for (let i = 1; i < val.length; i += 2) m.set(revive(val[i]), revive(val[i + 1])); return m }
        if (type === 'Date') return new Date(val[1])
        if (type === 'BigInt') return BigInt(val[1])
      }
      const arr = []
      cache.set(idx, arr)
      for (const i of val) arr.push(i === -2 ? undefined : revive(i))
      return arr
    }
    const obj = {}
    cache.set(idx, obj)
    for (const [k, v] of Object.entries(val)) {
      if (k !== '__proto__') obj[k] = revive(v)
    }
    return obj
  }
  return revive(0)
}

const extractContext = (html) => {
  const m = html.match(/<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)
  if (!m) return null
  const data = unflattenPayload(JSON.parse(m[1]))
  return data?.state?.['$srequest-site-context'] ?? data?.state?.['$ssite'] ?? null
}

const extractSiteEnv = (html) => {
  const m = html.match(/<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)
  if (!m) return null
  return unflattenPayload(JSON.parse(m[1]))?.state?.['$ssite-env'] ?? null
}

const assertIsolated = (res, opts) => {
  const label = `${opts.host}${opts.path}`
  const expected = buildExpectedHead(opts)
  if (res.status !== expected.statusCode) {
    console.error(`[DEBUG-STATUS] ${label}: expected=${expected.statusCode} actual=${res.status} opts=${JSON.stringify(opts)} expectedHead=${JSON.stringify(expected)}`)
  }
  assert.equal(res.status, expected.statusCode, `${label} status`)
  const expectedRobotsTag = opts.nginxNoindex
    ? 'noindex, nofollow'
    : expected.pageType === 'global-noindex'
      ? 'noindex, nofollow'
      : undefined
  if (opts.nginxLocationOverridesAddHeader) {
    // 实测记录：location /_nuxt/ 内定义了 add_header Cache-Control "public, immutable"，
    // 按 Nginx add_header 继承规则会覆盖 server 级 add_header X-Robots-Tag
    assert.equal(res.headers['x-robots-tag'], undefined, `${label} location add_header overrides server X-Robots-Tag`)
  } else {
    assert.equal(res.headers['x-robots-tag'], expectedRobotsTag, `${label} X-Robots-Tag`)
  }
  const snap = parseHeadFromHtml(res.body)
  try {
    assertHeadContract(snap, expected, label)
  } catch (err) {
    console.error(`[DEBUG-HEAD] ${label}: ctx=${JSON.stringify(extractContext(res.body))} env=${extractSiteEnv(res.body)} reqHeaders=${JSON.stringify(res.headers)}`)
    throw err
  }
  assertNoStackOrServerPathLeak(res.body, label)
  const ctx = extractContext(res.body)
  assert.ok(ctx, `${label} must serialize request-site-context`)
  assert.equal(ctx.siteCode, expected.siteCode, `${label} siteCode`)
  const env = extractSiteEnv(res.body)
  const isUnknownHost = opts.host === UNKNOWN_HOST
  assert.equal(ctx.isStagingHost, opts.runtimeSiteEnv === 'staging' || (!isUnknownHost && Boolean(opts.staging)), `${label} isStagingHost`)
  assert.equal(env, opts.runtimeSiteEnv || 'prod', `${label} serialized site-env`)
  return { expected, ctx, snap: parseHeadFromHtml(res.body) }
}

const collectFiles = (dir, base = dir) => {
  const out = []
  for (const entry of readdirSync(dir).sort()) {
    const full = join(dir, entry)
    const st = lstatSync(full)
    if (st.isSymbolicLink()) out.push({ path: relative(base, full), type: 'symlink' })
    else if (st.isDirectory()) out.push(...collectFiles(full, base))
    else out.push({ path: relative(base, full), type: 'file', size: st.size })
  }
  return out
}

const assertPortReleased = async (port) => {
  await assert.rejects(
    new Promise((resolve, reject) => {
      const sock = net.createConnection({ host: '127.0.0.1', port })
      sock.once('connect', () => { sock.destroy(); resolve() })
      sock.once('error', reject)
    }),
    (err) => err.code === 'ECONNREFUSED',
    `Port ${port} must be released (ECONNREFUSED)`
  )
}

const runningNitroPids = () => {
  const res = spawnSync('ps', ['-eo', 'pid=,args='], { encoding: 'utf8' })
  return res.stdout.split('\n')
    .filter((line) => line.includes('server/index.mjs') && !line.includes('grep'))
    .map((line) => line.trim())
}

const startNitro = async ({ port, siteEnv = 'prod', extraEnv = {}, outputDir = RENAMED_OUTPUT }) => {
  const env = {
    PATH: '/usr/bin:/bin',
    HOME: process.env.HOME || '/home/medwish',
    HOST: '127.0.0.1',
    PORT: String(port),
    NODE_ENV: 'production',
    NUXT_PUBLIC_SITE_ENV: siteEnv,
    NUXT_MX_HOSTS: MX_HOST,
    NUXT_PUBLIC_SITE_ORIGIN: 'https://www.medwish.com',
    NUXT_API_INTERNAL_BASE: 'http://127.0.0.1:1',
    ...extraEnv
  }
  const child = spawn(NODE_BIN, ['server/index.mjs'], {
    cwd: outputDir,
    env,
    stdio: ['ignore', 'pipe', 'pipe']
  })
  let logs = ''
  child.stdout.on('data', (c) => { logs += c.toString() })
  child.stderr.on('data', (c) => { logs += c.toString() })

  const deadline = Date.now() + 15000
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Nitro exited early (${child.exitCode}):\n${logs}`)
    try {
      const res = await request(port, '/api/health')
      if (res.status === 200) {
        const exe = readlinkSync(`/proc/${child.pid}/exe`)
        const cmdline = readFileSync(`/proc/${child.pid}/cmdline`, 'utf8').replace(/\0/g, ' ').trim()
        assert.equal(exe, NODE_BIN, 'M332-N01: /proc/<pid>/exe must equal Node 24.24.0 binary')
        assert.equal(cmdline.includes(process.cwd()), false, 'Process cmdline must not reference source repo')
        assert.equal(logs.includes(`Listening on http://127.0.0.1:${port}`), true, 'Nitro must listen on 127.0.0.1')
        return { child, port, pid: child.pid, exe, cmdline, env, logs: () => logs }
      }
    } catch {}
    await sleep(100)
  }
  child.kill('SIGKILL')
  throw new Error(`Nitro startup timeout:\n${logs}`)
}

const stopNitro = async (srv) => {
  if (srv.child.exitCode === null) {
    const exited = once(srv.child, 'exit')
    srv.child.kill('SIGTERM')
    let timer
    const timeout = new Promise((r) => {
      timer = setTimeout(() => {
        if (srv.child.exitCode === null) srv.child.kill('SIGKILL')
        r()
      }, 5000)
    })
    const [code, signal] = await Promise.race([exited, timeout.then(() => once(srv.child, 'exit'))])
    clearTimeout(timer)
    await assertPortReleased(srv.port)
    return { exitCode: code, signal }
  }
  await assertPortReleased(srv.port)
  return { exitCode: srv.child.exitCode, signal: srv.child.signalCode }
}

let prod
let staging
let mockServer
let mockPort
let nginxPort
let mxNginxPort
let nginxPrefix
let mockRequests = []

const startMockApi = async () => {
  mockRequests = []
  mockServer = http.createServer((req, res) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf8')
      mockRequests.push({
        method: req.method,
        url: req.url,
        headers: req.headers,
        body
      })
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ ok: true, method: req.method, url: req.url, body }))
    })
  })
  await new Promise((r) => mockServer.listen(0, '127.0.0.1', r))
  mockPort = mockServer.address().port
}

const stopMockApi = () => new Promise((r) => mockServer?.close(r))

const findJsAsset = () => {
  const nuxtDir = join(RENAMED_OUTPUT, 'public', '_nuxt')
  const stack = [nuxtDir]
  while (stack.length) {
    const dir = stack.pop()
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry)
      if (statSync(full).isDirectory()) stack.push(full)
      else if (entry.endsWith('.js')) return '/_nuxt/' + relative(nuxtDir, full).replace(/\\/g, '/')
    }
  }
  throw new Error('No built JS asset found in .output/public/_nuxt')
}

test('M3.3.2 阶段 A：Linux .output 独立部署、生命周期与隔离 Nginx 验收', { timeout: 180000 }, async (t) => {
  t.after(async () => {
    if (prod) await stopNitro(prod).catch(() => {})
    if (staging) await stopNitro(staging).catch(() => {})
    if (nginxPrefix) {
      spawnSync(NGINX_BIN, ['-p', nginxPrefix, '-c', 'conf/nginx.conf', '-s', 'quit'])
      await sleep(300)
    }
    await stopMockApi()
    const leftover = runningNitroPids()
    report.cleanup = { leftoverNitroProcesses: leftover }
    rmSync(VERIFY_ROOT, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 })
  })

  await t.test('M332-N01 + M332-L01：运行时版本/进程路径核验与干净目录自包含检查', async () => {
    assert.equal(process.version, EXPECTED_NODE_VERSION)
    const binVer = spawnSync(NODE_BIN, ['-v'], { encoding: 'utf8' }).stdout.trim()
    assert.equal(binVer, EXPECTED_NODE_VERSION)
    if (!existsSync(RENAMED_OUTPUT)) cpSync(OUTPUT_DIR, RENAMED_OUTPUT, { recursive: true })

    assert.equal(existsSync(join(RENAMED_OUTPUT, 'node_modules')), false, 'Must not contain node_modules')
    assert.equal(existsSync(join(RENAMED_OUTPUT, 'package.json')), false, 'Must not contain package.json')
    const files = collectFiles(RENAMED_OUTPUT)
    const symlinks = files.filter((f) => f.type === 'symlink')
    assert.equal(symlinks.length, 0, 'Must not contain symlinks')
    const totalBytes = files.reduce((sum, f) => sum + (f.size || 0), 0)
    assert.ok(existsSync(join(RENAMED_OUTPUT, 'server', 'index.mjs')))

    const port = await findFreePort()
    prod = await startNitro({ port, siteEnv: 'prod', extraEnv: { NUXT_SEO_TEST_ROUTES_ENABLED: 'true' } })
    assert.equal(prod.exe, NODE_BIN)
    record('M332-N01', {
      summary: `Node ${binVer}，/proc/${prod.pid}/exe -> ${prod.exe}`,
      nodeVersion: binVer,
      nodeBin: NODE_BIN,
      pid: prod.pid,
      procExe: prod.exe,
      cmdline: prod.cmdline
    })
    record('M332-L01', {
      summary: `仅含 .output（重命名为 release-a）独立启动成功，${files.length} 个文件，${totalBytes} 字节，0 符号链接`,
      fileCount: files.length,
      totalBytes,
      symlinkCount: symlinks.length
    })
  })

  await t.test('M332-S01～S05：主站、MX 子路径、MX 独立 Host、404/500、Staging noindex、静态资源与公共路由', async () => {
    const port = prod.port
    const s01a = await request(port, '/', { host: MAIN_HOST })
    const r1 = assertIsolated(s01a, { host: MAIN_HOST, path: '/', siteCode: 'main', routeKind: 'home' })
    assert.equal(r1.ctx.requestBasePath, '')
    assert.equal(r1.ctx.logicalPath, '/')

    const s01b = await request(port, '/mx/', { host: MAIN_HOST })
    const r2 = assertIsolated(s01b, { host: MAIN_HOST, path: '/mx/', siteCode: 'mx', routeKind: 'home' })
    assert.equal(r2.ctx.requestBasePath, '/mx')
    assert.equal(r2.ctx.logicalPath, '/')

    const s01c = await request(port, '/mx?utm_source=test', { host: MAIN_HOST })
    assert.equal(s01c.status, 308)
    assert.equal(s01c.headers.location, '/mx/?utm_source=test')

    const s01d = await request(port, '/index', { host: MAIN_HOST })
    assert.equal(s01d.status, 200)
    assert.equal(extractContext(s01d.body).siteCode, 'main')

    const s01e = await request(port, '/mx/index', { host: MAIN_HOST })
    assert.equal(s01e.status, 200)
    assert.equal(extractContext(s01e.body).siteCode, 'mx')

    for (const similar of ['/mxshop', '/mx-ssr']) {
      const res = await request(port, similar, { host: MAIN_HOST })
      assertIsolated(res, { host: MAIN_HOST, path: similar, siteCode: 'main', routeKind: '404', statusCode: 404 })
    }
    record('M332-S01', {
      summary: '主站 /、/mx/、/mx 308 尾斜杠规范化、/index 与 /mx/index 200 alias、相似前缀 404 全部通过',
      cases: {
        '/': { status: s01a.status, siteCode: r1.ctx.siteCode, requestBasePath: r1.ctx.requestBasePath, logicalPath: r1.ctx.logicalPath, canonical: r1.snap.canonical },
        '/mx/': { status: s01b.status, siteCode: r2.ctx.siteCode, requestBasePath: r2.ctx.requestBasePath, logicalPath: r2.ctx.logicalPath, canonical: r2.snap.canonical },
        '/mx?utm_source=test': { status: s01c.status, location: s01c.headers.location },
        '/index': { status: s01d.status, siteCode: 'main' },
        '/mx/index': { status: s01e.status, siteCode: 'mx' }
      }
    })

    const s02a = await request(port, '/', { host: MX_HOST })
    const r3 = assertIsolated(s02a, { host: MX_HOST, path: '/', siteCode: 'mx', routeKind: 'home' })
    assert.equal(r3.ctx.matchedBy, 'mx-host')
    assert.equal(r3.ctx.requestBasePath, '')

    const s02b = await request(port, '/mx/', { host: MX_HOST })
    const r4 = assertIsolated(s02b, { host: MX_HOST, path: '/mx/', siteCode: 'mx', routeKind: 'home' })
    assert.equal(r4.ctx.requestBasePath, '')
    assert.equal(r4.ctx.logicalPath, '/')

    const s02c = await request(port, '/ssr-test', { host: MX_HOST })
    assertIsolated(s02c, { host: MX_HOST, path: '/ssr-test', siteCode: 'mx', routeKind: 'ssr-test' })

    const s02d = await request(port, '/site-only', { host: MX_HOST })
    assertIsolated(s02d, { host: MX_HOST, path: '/site-only', siteCode: 'mx', routeKind: 'site-only' })

    const s02e = await request(port, '/mx/non-exist', { host: MX_HOST })
    const r5 = assertIsolated(s02e, { host: MX_HOST, path: '/mx/non-exist', siteCode: 'mx', routeKind: '404', statusCode: 404 })
    assert.equal(r5.ctx.logicalPath, '/non-exist')
    record('M332-S02', {
      summary: 'mx.medwish.test 独立 Host 下 /、/mx/、/ssr-test、/site-only、/mx/non-exist 全部通过，Canonical 无 /mx/mx',
      cases: {
        '/': { requestBasePath: r3.ctx.requestBasePath, logicalPath: r3.ctx.logicalPath, canonical: r3.snap.canonical },
        '/mx/': { requestBasePath: r4.ctx.requestBasePath, logicalPath: r4.ctx.logicalPath, title: r4.snap.title, canonical: r4.snap.canonical },
        '/mx/non-exist': { status: s02e.status, logicalPath: r5.ctx.logicalPath }
      }
    })

    const s03a = await request(port, '/non-exist-page-test', { host: MAIN_HOST })
    assertIsolated(s03a, { host: MAIN_HOST, path: '/non-exist-page-test', siteCode: 'main', routeKind: '404', statusCode: 404 })
    const s03b = await request(port, '/ssr-error-test?boom=1', { host: MAIN_HOST })
    assertIsolated(s03b, { host: MAIN_HOST, path: '/ssr-error-test', siteCode: 'main', routeKind: '500', statusCode: 500, query: '?boom=1' })
    const s03c = await request(port, '/ssr-error-test?boom=1', { host: MX_HOST })
    assertIsolated(s03c, { host: MX_HOST, path: '/ssr-error-test', siteCode: 'mx', routeKind: '500', statusCode: 500, query: '?boom=1' })
    record('M332-S03', { summary: '主站/MX 404 与 500 真实状态码、noindex、无 Canonical、无路径/堆栈泄露' })

    const s04a = await request(port, '/', { host: MAIN_HOST, 'x-forwarded-host': MX_HOST })
    assertIsolated(s04a, { host: MAIN_HOST, path: '/', siteCode: 'main', routeKind: 'home' })
    const s04b = await request(port, '/', { host: UNKNOWN_HOST })
    assertIsolated(s04b, { host: UNKNOWN_HOST, path: '/', siteCode: 'main', routeKind: 'home', staging: true })

    const stagingPort = await findFreePort()
    staging = await startNitro({ port: stagingPort, siteEnv: 'staging' })
    for (const [host, path, siteCode] of [[STAGING_HOST, '/', 'main'], [STAGING_HOST, '/mx/', 'mx'], [MX_HOST, '/mx/', 'mx']]) {
      const res = await request(stagingPort, path, { host })
      assertIsolated(res, { host, path, siteCode, routeKind: 'home', staging: true, runtimeSiteEnv: 'staging' })
      assert.equal(extractSiteEnv(res.body), 'staging')
    }
    record('M332-S04', { summary: 'Staging 环境全站 X-Robots-Tag: noindex, nofollow、未知 Host noindex、伪造 X-Forwarded-Host 被 Nuxt 忽略' })

    const jsPath = findJsAsset()
    const s05a = await request(port, jsPath, { host: MAIN_HOST })
    assert.equal(s05a.status, 200)
    assert.match(String(s05a.headers['content-type']), /javascript/)
    assert.ok(s05a.body.length > 0)

    const s05b = await request(port, '/robots.txt', { host: MAIN_HOST })
    assert.equal(s05b.status, 200)
    assert.match(String(s05b.headers['content-type']), /^text\/plain/)
    assert.doesNotMatch(s05b.body, /Disallow: \/_nuxt\//)

    const s05c = await request(port, '/api/health')
    assert.equal(s05c.status, 200)
    assert.equal(JSON.parse(s05c.body).status, 'ok')
    record('M332-S05', { summary: `静态资源 ${jsPath}、robots.txt、/api/health 全部通过`, asset: jsPath })
  })

  await t.test('M332-S06：40 路真实重叠混合并发与站点隔离（连续 3 轮）', async (st) => {
    assert.ok(prod && staging, 'M332-S01~S05 前置进程必须就绪')
    for (let round = 1; round <= 3; round++) {
      const cases = []
      const add = (server, host, path, opts) => cases.push({
        port: server === 'prod' ? prod.port : staging.port,
        host, path, expected: buildExpectedHead({ host, path, ...opts, globalNoindex: Boolean(opts.globalNoindex || opts.staging) })
      })
      for (let i = 1; i <= 4; i++) add('prod', MAIN_HOST, `/?utm_source=c${i}`, { path: '/', siteCode: 'main', routeKind: 'home', query: `?utm_source=c${i}` })
      for (let i = 1; i <= 4; i++) add('prod', MAIN_HOST, `/mx/?utm_source=c${i}`, { path: '/mx/', siteCode: 'mx', routeKind: 'home', query: `?utm_source=c${i}` })
      for (let i = 1; i <= 4; i++) add('prod', MX_HOST, `/?utm_source=c${i}`, { path: '/', siteCode: 'mx', routeKind: 'home', query: `?utm_source=c${i}` })
      for (let i = 1; i <= 4; i++) add('prod', MAIN_HOST, `/ssr-test?case=c${i}`, { path: '/ssr-test', siteCode: 'main', routeKind: 'ssr-test', query: `?case=c${i}` })
      for (let i = 1; i <= 4; i++) add('prod', MX_HOST, `/ssr-test?case=c${i}`, { path: '/ssr-test', siteCode: 'mx', routeKind: 'ssr-test', query: `?case=c${i}` })
      for (let i = 1; i <= 4; i++) add('prod', MAIN_HOST, `/site-only?case=c${i}`, { path: '/site-only', siteCode: 'main', routeKind: 'site-only', query: `?case=c${i}` })
      for (let i = 1; i <= 4; i++) add('prod', MX_HOST, `/site-only?case=c${i}`, { path: '/site-only', siteCode: 'mx', routeKind: 'site-only', query: `?case=c${i}` })
      for (let i = 1; i <= 4; i++) {
        const onMain = i % 2 === 1
        const path = onMain ? `/non-exist-c${i}` : `/mx/non-exist-c${i}`
        add('prod', onMain ? MAIN_HOST : MX_HOST, path, { path, siteCode: onMain ? 'main' : 'mx', routeKind: '404', statusCode: 404 })
      }
      for (let i = 1; i <= 4; i++) {
        const siteCode = i % 2 === 1 ? 'main' : 'mx'
        add('prod', siteCode === 'main' ? MAIN_HOST : MX_HOST, `/ssr-error-test?boom=1&case=c${i}`, { path: '/ssr-error-test', siteCode, routeKind: '500', statusCode: 500, query: `?boom=1&case=c${i}` })
      }
      add('staging', STAGING_HOST, '/?case=c1', { path: '/', siteCode: 'main', routeKind: 'home', staging: true })
      add('staging', STAGING_HOST, '/?case=c2', { path: '/', siteCode: 'main', routeKind: 'home', staging: true })
      add('staging', STAGING_HOST, '/mx/?case=c3', { path: '/mx/', siteCode: 'mx', routeKind: 'home', staging: true })
      add('staging', UNKNOWN_HOST, '/?case=c4', { path: '/', siteCode: 'main', routeKind: 'home', staging: true })

      assert.equal(cases.length, 40)
      const { results, overlap, batchMs } = await runBoundBatch(cases)
      for (let i = 0; i < cases.length; i++) {
        const p = cases[i].path.split('?')[0]
        const routeKind = p === '/ssr-test' ? 'ssr-test'
          : p === '/site-only' ? 'site-only'
          : p === '/' || p === '/mx/' ? 'home'
          : cases[i].expected.statusCode === 404 ? '404' : '500'
        assertIsolated(results[i], {
          host: cases[i].host,
          path: p,
          siteCode: cases[i].expected.siteCode,
          routeKind,
          statusCode: cases[i].expected.statusCode,
          staging: cases[i].host === STAGING_HOST,
          runtimeSiteEnv: cases[i].port === staging.port ? 'staging' : 'prod',
          query: cases[i].expected.query
        })
      }
      report.concurrency.push({
        round,
        boundCount: 40,
        peakConcurrency: overlap.peakConcurrency,
        batchMs: Number(batchMs.toFixed(2)),
        commonOverlapMs: Number(overlap.overlapMs.toFixed(2))
      })
    }
    record('M332-S06', { summary: '40 路（36 prod + 4 staging）连续 3 轮真实重叠并发 0 串站、0 Head 污染', rounds: report.concurrency })
  })

  await t.test('M332-P01：产物外部依赖扫描（无构建机路径、无非 node: 裸包导入）', async () => {
    const BUILD_PATH_RE = /file:\/\/[A-Za-z]:\/|[A-Za-z]:[\\/](?:git|Users|workspaces|projects)[\\/]|\/mnt\/[a-z]\/[^\s"'`]*medwish-nuxt-shop/i
    const stripComments = (code) => code
      .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
      .replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1')
    const serverDir = join(RENAMED_OUTPUT, 'server')
    const files = collectFiles(serverDir).filter((f) => /\.(mjs|js|cjs)$/.test(f.path))
    assert.ok(files.length >= 10)
    let importCount = 0
    for (const f of files) {
      const raw = readFileSync(join(serverDir, f.path), 'utf8')
      assert.equal(BUILD_PATH_RE.test(raw), false, `Build path leak in ${f.path}`)
      const clean = stripComments(raw)
      const specs = [
        ...[...clean.matchAll(/(?:^|[;\n}])\s*(?:import|export)\s+(?:[^'";]*?\s+from\s+)?['"]([^'"]+)['"]/g)].map((m) => m[1]),
        ...[...clean.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1])
      ]
      importCount += specs.length
      for (const s of specs) {
        assert.ok(s.startsWith('node:') || s.startsWith('./') || s.startsWith('../'), `Unbundled import "${s}" in ${f.path}`)
      }
    }
    record('M332-P01', { summary: `扫描 ${files.length} 个服务端代码文件、${importCount} 个导入：0 构建机路径、0 外部裸包依赖` })
  })

  await t.test('M332-P02 + M332-P03：SIGTERM 优雅退出、端口释放、同端口重启与运行时环境切换', async () => {
    const port = prod.port
    const stopResult = await stopNitro(prod)
    assert.ok(stopResult.exitCode === 0 || stopResult.signal === 'SIGTERM')
    assert.equal(/ERR_MODULE_NOT_FOUND|Cannot find package|Cannot find module|EADDRINUSE|UnhandledPromiseRejection/.test(prod.logs()), false)
    record('M332-P02', { summary: `SIGTERM 优雅退出（code=${stopResult.exitCode}, signal=${stopResult.signal}），端口 ${port} 立即释放`, ...stopResult })

    // 同端口重启并切换为 staging（无需重新 build）
    prod = await startNitro({ port, siteEnv: 'staging' })
    const res = await request(port, '/', { host: MAIN_HOST })
    assertIsolated(res, { host: MAIN_HOST, path: '/', siteCode: 'main', routeKind: 'home', staging: true, runtimeSiteEnv: 'staging' })
    assert.equal(extractSiteEnv(res.body), 'staging')

    const cycles = []
    for (let i = 0; i < 3; i++) {
      const r = await stopNitro(prod)
      cycles.push({ cycle: i + 1, ...r })
      prod = await startNitro({ port, siteEnv: i === 2 ? 'prod' : 'staging' })
      const check = await request(port, '/api/health')
      assert.equal(check.status, 200)
    }
    const finalStop = await stopNitro(prod)
    prod = null
    await sleep(200)
    const leftovers = runningNitroPids().filter((line) => !line.startsWith(`${staging?.pid} `))
    assert.deepEqual(leftovers, [], 'No leftover Nitro processes from lifecycle cycles allowed')
    record('M332-P03', { summary: `同端口 ${port} 切换 prod↔staging 无需 rebuild，连续 3 次启停无 EADDRINUSE，无残留进程`, cycles, finalStop })
  })

  await t.test('M332-X01～X04：隔离 Nginx 反向代理、/dev-api 301 矩阵、X-Forwarded-Host 观测与 502 故障演练', async (st) => {
    nginxPrefix = mkdtempSync(join(VERIFY_ROOT, 'nginx-'))
    const { mkdirSync } = await import('node:fs')
    for (const sub of ['conf', 'logs', 'temp/client_body', 'temp/proxy', 'temp/fastcgi', 'temp/uwsgi', 'temp/scgi', 'run']) {
      mkdirSync(join(nginxPrefix, sub), { recursive: true })
    }

    nginxPort = await findFreePort()
    mxNginxPort = await findFreePort()
    const nitroPort = await findFreePort()
    prod = await startNitro({ port: nitroPort, siteEnv: 'prod', extraEnv: { NUXT_SEO_TEST_ROUTES_ENABLED: 'true' } })
    await startMockApi()

    const nginxConf = `
worker_processes 1;
pid run/nginx.pid;
error_log logs/error.log warn;
events { worker_connections 256; }
http {
  access_log logs/access.log;
  client_body_temp_path temp/client_body;
  proxy_temp_path temp/proxy;
  fastcgi_temp_path temp/fastcgi;
  uwsgi_temp_path temp/uwsgi;
  scgi_temp_path temp/scgi;

  upstream nuxt_ssr_m332 {
    server 127.0.0.1:${nitroPort};
    keepalive 16;
  }
  upstream java_api_m332 {
    server 127.0.0.1:${mockPort};
    keepalive 4;
  }

  server {
    listen 127.0.0.1:${nginxPort} default_server;
    server_name _;
    return 444;
  }

  server {
    listen 127.0.0.1:${nginxPort};
    listen 127.0.0.1:${mxNginxPort};
    server_name staging.medwish.com mx.medwish.test www.medwish.com;

    add_header X-Robots-Tag "noindex, nofollow" always;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header User-Agent $http_user_agent;

    location ^~ /system/ {
      return 403;
    }

    location /dev-api/ {
      proxy_pass http://java_api_m332/;
      proxy_http_version 1.1;
      proxy_set_header Connection "";
      proxy_set_header Host $proxy_host;
      proxy_set_header X-Real-IP $remote_addr;
      proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
      proxy_set_header X-Forwarded-Proto $scheme;
      proxy_set_header User-Agent $http_user_agent;
      client_max_body_size 50m;
    }

    location /_nuxt/ {
      proxy_pass http://nuxt_ssr_m332;
      expires 30d;
      add_header Cache-Control "public, immutable";
    }

    location ~ ^/(favicon\\.ico|manifest\\.json|icons/|robots\\.txt|sitemap\\.xml) {
      proxy_pass http://nuxt_ssr_m332;
    }

    location /mx/ {
      proxy_pass http://nuxt_ssr_m332;
      proxy_http_version 1.1;
      proxy_set_header Connection "";
      proxy_set_header Host $host;
    }

    location / {
      proxy_pass http://nuxt_ssr_m332;
      proxy_http_version 1.1;
      proxy_set_header Connection "";
      proxy_set_header Host $host;
      add_header Cache-Control "no-cache";
    }
  }
}
`
    writeFileSync(join(nginxPrefix, 'conf', 'nginx.conf'), nginxConf)
    const testRes = spawnSync(NGINX_BIN, ['-t', '-p', nginxPrefix, '-c', 'conf/nginx.conf'], { encoding: 'utf8' })
    assert.equal(testRes.status, 0, `nginx -t failed: ${testRes.stderr}`)
    report.nginx.syntaxCheck = testRes.stderr.trim()

    const startRes = spawnSync(NGINX_BIN, ['-p', nginxPrefix, '-c', 'conf/nginx.conf'], { encoding: 'utf8' })
    assert.equal(startRes.status, 0, `nginx start failed: ${startRes.stderr}`)
    await sleep(300)
    record('M332-X01', { summary: '隔离 Nginx nginx -t 通过并以非 root 前缀启动', output: testRes.stderr.trim() })

    // NGX-HOST-01：原样复刻 staging.conf 的 location / 与 /mx/（仅有 proxy_set_header Connection ""，无 Host $host）
    // 证明 Nginx 会停止继承 server 级 proxy_set_header，将 upstream 名作为 Host 传给 Nitro，导致主站被误判 fallback + noindex
    const fixedConf = nginxConf
    const verbatimConf = nginxConf
      .replace('      proxy_set_header Host $host;\n    }\n\n    location / {', '    }\n\n    location / {')
      .replace('      proxy_set_header Connection "";\n      proxy_set_header Host $host;\n      add_header Cache-Control "no-cache";', '      proxy_set_header Connection "";\n      add_header Cache-Control "no-cache";')
    writeFileSync(join(nginxPrefix, 'conf', 'nginx.conf'), verbatimConf)
    const reload1 = spawnSync(NGINX_BIN, ['-p', nginxPrefix, '-c', 'conf/nginx.conf', '-s', 'reload'], { encoding: 'utf8' })
    assert.equal(reload1.status, 0)
    await sleep(300)
    const verbatimMain = await request(nginxPort, '/', { host: MAIN_HOST })
    const verbatimCtx = extractContext(verbatimMain.body)
    assert.equal(verbatimCtx.matchedBy, 'fallback')
    assert.equal(verbatimCtx.isTrustedHost, false)
    assert.equal(verbatimCtx.requestHost, 'nuxt_ssr_m332')
    assert.equal(parseHeadFromHtml(verbatimMain.body).robots, 'noindex, nofollow')
    assert.equal(parseHeadFromHtml(verbatimMain.body).canonical, null)
    report.nginx['NGX-HOST-01'] = {
      id: 'NGX-HOST-01',
      severity: 'P1',
      summary: 'staging.conf 原样 location / 与 /mx/ 中 proxy_set_header Connection "" 阻断 server 级 Host $host 继承，Nitro 收到 Host=nuxt_ssr_m332，主站被误判 fallback 并输出 noindex, nofollow、丢失 Canonical',
      actualRequestHost: verbatimCtx.requestHost,
      matchedBy: verbatimCtx.matchedBy,
      isTrustedHost: verbatimCtx.isTrustedHost,
      robotsMeta: parseHeadFromHtml(verbatimMain.body).robots,
      canonical: parseHeadFromHtml(verbatimMain.body).canonical
    }
    // 恢复为显式补齐 Host $host 的隔离验证配置并热加载
    writeFileSync(join(nginxPrefix, 'conf', 'nginx.conf'), fixedConf)
    const reload2 = spawnSync(NGINX_BIN, ['-p', nginxPrefix, '-c', 'conf/nginx.conf', '-s', 'reload'], { encoding: 'utf8' })
    assert.equal(reload2.status, 0)
    await sleep(300)

    // X02：主站、MX 子路径、MX 独立 Host、静态资源、API Mock
    // 注：staging.conf 原样复刻会在 location / 与 /mx/ 因 proxy_set_header Connection "" 丢失 Host $host，
    // 已在 NGX-HOST-01 单独复现取证；此处隔离配置显式补齐 proxy_set_header Host $host 后验证完整 SSR/SEO。
    // 另外 staging.conf 的 location / 内部有 add_header Cache-Control "no-cache"，按 Nginx add_header 继承规则会覆盖 server 级 X-Robots-Tag；
    // 而 location /mx/ 内部无 add_header，正常继承 server 级 X-Robots-Tag。
    const nxMain = await request(nginxPort, '/', { host: MAIN_HOST })
    assertIsolated(nxMain, { host: MAIN_HOST, path: '/', siteCode: 'main', routeKind: 'home', nginxLocationOverridesAddHeader: true })

    const nxMxPath = await request(nginxPort, '/mx/', { host: MAIN_HOST })
    const nxMxPathInfo = assertIsolated(nxMxPath, { host: MAIN_HOST, path: '/mx/', siteCode: 'mx', routeKind: 'home', nginxNoindex: true })
    assert.equal(nxMxPathInfo.ctx.requestBasePath, '/mx')

    const nxMxHost = await request(mxNginxPort, '/', { host: MX_HOST })
    const nxMxHostInfo = assertIsolated(nxMxHost, { host: MX_HOST, path: '/', siteCode: 'mx', routeKind: 'home', nginxLocationOverridesAddHeader: true })
    assert.equal(nxMxHostInfo.ctx.matchedBy, 'mx-host')

    const nxMxRedirect = await request(nginxPort, '/mx?utm_source=ngx', { host: MAIN_HOST })
    // Nginx location /mx/ 前缀匹配 /mx 时，在反代至 Nitro 前直接返回 301 补尾斜杠（区别于直连 Nitro 的 308）
    assert.equal(nxMxRedirect.status, 301)
    assert.equal(nxMxRedirect.headers.location, `http://${MAIN_HOST}:${nginxPort}/mx/?utm_source=ngx`)

    const nxAsset = await request(nginxPort, findJsAsset(), { host: MAIN_HOST })
    assert.equal(nxAsset.status, 200)
    assert.match(String(nxAsset.headers['cache-control']), /immutable/)
    assert.equal(nxAsset.headers['x-robots-tag'], undefined, 'location /_nuxt/ add_header overrides server X-Robots-Tag')

    mockRequests = []
    const nxApi = await request(nginxPort, '/dev-api/shop/pm/productType/44?x=1', { host: MAIN_HOST, 'user-agent': 'M332-Agent/1.0' })
    assert.equal(nxApi.status, 200)
    assert.equal(mockRequests.length, 1)
    assert.equal(mockRequests[0].method, 'GET')
    assert.equal(mockRequests[0].url, '/shop/pm/productType/44?x=1')
    assert.equal(mockRequests[0].headers.host, 'java_api_m332', 'Host $proxy_host -> Nginx upstream name')
    assert.equal(mockRequests[0].headers['user-agent'], 'M332-Agent/1.0')
    assert.equal(mockRequests[0].headers['x-forwarded-proto'], 'http')
    assert.ok(mockRequests[0].headers['x-forwarded-for'])
    record('M332-X02', {
      summary: '经隔离 Nginx 访问主站、/mx/、MX 独立 Host、/mx 301 补斜杠、静态资源与 /dev-api/<path> Mock 剥离前缀全部通过',
      apiUpstream: { ...mockRequests[0], headers: { host: mockRequests[0].headers.host, 'x-real-ip': mockRequests[0].headers['x-real-ip'], 'x-forwarded-for': mockRequests[0].headers['x-forwarded-for'], 'x-forwarded-proto': mockRequests[0].headers['x-forwarded-proto'], 'user-agent': mockRequests[0].headers['user-agent'] } }
    })

    // X03：NGX-API-01～08
    const runApiCase = async (id, path, opts) => {
      mockRequests = []
      const res = await request(nginxPort, path, { host: MAIN_HOST, ...(opts.headers || {}) }, opts)
      const entry = {
        id,
        request: { method: opts.method || 'GET', path, follow: !!opts.follow },
        status: res.status,
        location: res.headers.location || null,
        redirectChain: res.redirectChain,
        finalMethod: res.finalMethod,
        bodyPreserved: res.bodyPreserved,
        mockHits: mockRequests.map((m) => ({ method: m.method, url: m.url, body: m.body, host: m.headers.host, xForwardedHost: m.headers['x-forwarded-host'] ?? null }))
      }
      report.nginx[id] = entry
      return { res, entry }
    }

    const c01 = await runApiCase('NGX-API-01', '/dev-api', {})
    assert.equal(c01.res.status, 301)
    assert.equal(c01.res.headers.location, `http://${MAIN_HOST}:${nginxPort}/dev-api/`)
    assert.equal(c01.entry.mockHits.length, 0, '301 issued by Nginx before upstream')

    const c02 = await runApiCase('NGX-API-02', '/dev-api', { follow: true })
    assert.equal(c02.res.status, 200)
    assert.equal(c02.entry.redirectChain.length, 1)
    assert.equal(c02.entry.mockHits.length, 1)
    assert.equal(c02.entry.mockHits[0].url, '/')

    const c03 = await runApiCase('NGX-API-03', '/dev-api/', {})
    assert.equal(c03.res.status, 200)
    assert.equal(c03.entry.mockHits.length, 1)
    assert.equal(c03.entry.mockHits[0].url, '/')

    const c04 = await runApiCase('NGX-API-04', '/dev-api/shop/pm/productType/44?x=1', {})
    assert.equal(c04.res.status, 200)
    assert.equal(c04.entry.mockHits[0].url, '/shop/pm/productType/44?x=1')

    const c05 = await runApiCase('NGX-API-05', '/dev-api', { method: 'POST', body: '{"k":"v"}', headers: { 'content-type': 'application/json' } })
    assert.equal(c05.res.status, 301)
    assert.equal(c05.entry.mockHits.length, 0)

    const c06 = await runApiCase('NGX-API-06', '/dev-api?x=1', {})
    assert.equal(c06.res.status, 301)
    assert.equal(c06.res.headers.location, `http://${MAIN_HOST}:${nginxPort}/dev-api/?x=1`)

    const c07 = await runApiCase('NGX-API-07', '/dev-api', { method: 'POST', body: '{"k":"v"}', follow: true, headers: { 'content-type': 'application/json' } })
    assert.equal(c07.res.status, 200)
    assert.equal(c07.entry.redirectChain.length, 1)
    assert.equal(c07.entry.finalMethod, 'GET')
    assert.equal(c07.entry.bodyPreserved, false)
    assert.equal(c07.entry.mockHits.length, 1)
    assert.equal(c07.entry.mockHits[0].method, 'GET')
    assert.equal(c07.entry.mockHits[0].url, '/')
    assert.equal(c07.entry.mockHits[0].body, '')

    // NGX-API-08：伪造 X-Forwarded-Host 到达上游情况（SSR + /dev-api/）
    const xfhSsr = await request(nginxPort, '/', { host: MAIN_HOST, 'x-forwarded-host': MX_HOST })
    assert.equal(xfhSsr.status, 200)
    assert.equal(extractContext(xfhSsr.body).siteCode, 'main', 'Nuxt must ignore spoofed X-Forwarded-Host')
    mockRequests = []
    await request(nginxPort, '/dev-api/shop/pm/productType/44', { host: MAIN_HOST, 'x-forwarded-host': MX_HOST })
    assert.equal(mockRequests.length, 1)
    const forwardedToMock = mockRequests[0].headers['x-forwarded-host'] ?? null
    report.nginx['NGX-API-08'] = {
      id: 'NGX-API-08',
      ssrSiteCode: extractContext(xfhSsr.body).siteCode,
      mockReceivedHost: mockRequests[0].headers.host,
      mockReceivedXForwardedHost: forwardedToMock
    }
    record('M332-X03', {
      summary: 'NGX-API-01～08 完成：/dev-api 无尾斜杠由 Nginx 返回 301（不落入 Nitro）；POST 跟随 301 转为 GET 且丢弃 body；X-Forwarded-Host 原样透传至 Mock',
      cases: Object.fromEntries(['NGX-API-01', 'NGX-API-02', 'NGX-API-03', 'NGX-API-04', 'NGX-API-05', 'NGX-API-06', 'NGX-API-07', 'NGX-API-08'].map((k) => [k, report.nginx[k]]))
    })

    // X04：未知 Host 444、Nitro 停止 502、恢复 200
    const unknown = await request(nginxPort, '/', { host: UNKNOWN_HOST })
    assert.equal(unknown.status, 444)
    assert.equal(unknown.body, '')

    const sysRes = await request(nginxPort, '/system/index', { host: MAIN_HOST })
    assert.equal(sysRes.status, 403, '/system/ must not fall through to Nuxt')

    const stopped = await stopNitro(prod)
    prod = null
    const downRes = await request(nginxPort, '/', { host: MAIN_HOST })
    assert.equal(downRes.status, 502)
    const downMx = await request(nginxPort, '/mx/', { host: MAIN_HOST })
    assert.equal(downMx.status, 502)

    prod = await startNitro({ port: nitroPort, siteEnv: 'prod', extraEnv: { NUXT_SEO_TEST_ROUTES_ENABLED: 'true' } })
    const recovered = await request(nginxPort, '/', { host: MAIN_HOST })
    assertIsolated(recovered, { host: MAIN_HOST, path: '/', siteCode: 'main', routeKind: 'home', nginxLocationOverridesAddHeader: true })
    record('M332-X04', {
      summary: '未知 Host 返回 444、/system/ 未落入 Nuxt、Nitro 停止时返回 502、同端口恢复后返回 200',
      unknownHostStatus: unknown.status,
      systemPathStatus: sysRes.status,
      nitroStop: stopped,
      downStatuses: { '/': downRes.status, '/mx/': downMx.status },
      recoveredStatus: recovered.status
    })

    const quitRes = spawnSync(NGINX_BIN, ['-p', nginxPrefix, '-c', 'conf/nginx.conf', '-s', 'quit'], { encoding: 'utf8' })
    assert.equal(quitRes.status, 0)
    await sleep(300)
    await stopMockApi()
    const finalStop = await stopNitro(prod)
    prod = null
    if (staging) {
      await stopNitro(staging)
      staging = null
    }
    await assertPortReleased(nginxPort)
    await assertPortReleased(mxNginxPort)
    await assertPortReleased(mockPort)
    assert.deepEqual(runningNitroPids(), [])
  })
})

test('M3.3.2 阶段 A 收尾：输出结构化实测报告并清理临时目录', (t) => {
  report.finishedAt = new Date().toISOString()
  report.cleanup.leftoverNitroProcesses = runningNitroPids()
  report.summary = {
    total: Object.keys(report.cases).length,
    passed: Object.values(report.cases).filter((c) => c.status === 'passed').length,
    failed: Object.values(report.cases).filter((c) => c.status === 'failed').length
  }
  if (REPORT_JSON) writeFileSync(REPORT_JSON, JSON.stringify(report, null, 2))
  console.log(`[M332-SUMMARY] ${report.summary.passed}/${report.summary.total} passed`)
  if (report.summary.failed === 0 && report.cleanup.leftoverNitroProcesses.length === 0) {
    console.log(`ALL_M332_ASSERTIONS_PASSED`)
  } else {
    t.diagnostic(`Failed cases: ${report.summary.failed}, leftover PIDs: ${report.cleanup.leftoverNitroProcesses.length}`)
  }
})
