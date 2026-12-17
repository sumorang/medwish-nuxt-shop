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
 * - 本脚本不读取业务源码、不加载 node_modules（包括 tests/helpers/http.mjs 中的 @nuxt/devalue）。
 * - 复用纯函数辅助模块 head-fixtures / head-contract / concurrency-barrier（仅依赖 Node 标准库）。
 * - Nginx 测试直接读取 M332_STAGING_CONF（默认 ../nginx/staging.conf）生成隔离运行配置，避免手写副本漂移。
 * - Java 后端一律使用本地可观测 Mock（127.0.0.1 动态端口），绝不访问真实后端。
 */
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import {
  cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync,
  rmSync, statSync, writeFileSync, lstatSync
} from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { assertHeadContract, assertNoStackOrServerPathLeak, parseHeadFromHtml } from './helpers/head-contract.mjs'
import {
  buildExpectedHead, MAIN_HOST, MX_HOST, STAGING_HOST, UNKNOWN_HOST
} from './helpers/head-fixtures.mjs'
import { runBoundBatch } from './helpers/concurrency-barrier.mjs'

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))
const NODE_BIN = resolve(process.env.M332_NODE_BIN || process.execPath)
const NGINX_BIN = process.env.M332_NGINX_BIN || '/usr/sbin/nginx'
const OPENSSL_BIN = process.env.M332_OPENSSL_BIN || '/usr/bin/openssl'
const OUTPUT_DIR = resolve(process.env.M332_OUTPUT_DIR || join(process.cwd(), '.output'))
const STAGING_CONF = resolve(process.env.M332_STAGING_CONF || join(SCRIPT_DIR, '..', 'nginx', 'staging.conf'))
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
    stagingConf: STAGING_CONF,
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

// node:test 中 await t.test() 失败时不会 reject，而是记录到 runner；
// 用 runSubtest 显式统计失败数，供收尾用例与 ALL_M332_ASSERTIONS_PASSED 精确核对。
const subtestStats = { total: 0, failed: 0 }
const runSubtest = async (parent, name, options, fn) => {
  if (typeof options === 'function') { fn = options; options = {} }
  subtestStats.total++
  return parent.test(name, options, async (ctx) => {
    try {
      await fn(ctx)
    } catch (err) {
      subtestStats.failed++
      throw err
    }
  })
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

const request = (port, path, headers = {}, { method = 'GET', body = null, follow = false, secure = false } = {}) => {
  return new Promise((resolve, reject) => {
    const payload = body === null ? null : Buffer.from(body)
    const reqHeaders = { connection: 'close', host: headers.host || MAIN_HOST, ...headers }
    if (payload && !reqHeaders['content-length']) reqHeaders['content-length'] = payload.length
    let socketHadError = null
    let tlsAuthorizedOrHandshaken = false
    const transport = secure ? https : http
    const req = transport.request({
      host: '127.0.0.1', port, path, method, headers: reqHeaders, timeout: 15000,
      ...(secure ? { rejectUnauthorized: false, servername: headers.host || MAIN_HOST } : {})
    }, (res) => {
      const chunks = []
      res.on('data', (c) => chunks.push(c))
      res.on('end', async () => {
        const text = Buffer.concat(chunks).toString('utf8')
        const location = res.headers.location
        if (follow && location && res.statusCode >= 300 && res.statusCode < 400) {
          const nextUrl = new URL(location, `${secure ? 'https' : 'http'}://127.0.0.1:${port}${path}`)
          // 按 RFC 7231 / Fetch 规范：301/302 将 POST 转为 GET 并丢弃 body；307/308 保留方法和 body
          const switchToGet = (res.statusCode === 301 || res.statusCode === 302) && method === 'POST'
          const nextMethod = switchToGet ? 'GET' : method
          const nextBody = switchToGet || res.statusCode === 303 ? null : payload
          const nextHeaders = { ...headers }
          if (nextUrl.host !== headers.host && !headers.host?.includes(':')) {
            nextHeaders.host = nextUrl.host
          }
          try {
            const next = await request(Number(nextUrl.port) || (nextUrl.protocol === 'https:' ? 443 : port), nextUrl.pathname + nextUrl.search, nextHeaders, {
              method: nextMethod, body: nextBody, follow: true, secure: nextUrl.protocol === 'https:'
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
    req.on('socket', (sock) => {
      if (secure) sock.once('secureConnect', () => { tlsAuthorizedOrHandshaken = true })
      sock.on('error', (err) => { socketHadError = err })
    })
    req.on('timeout', () => req.destroy(new Error(`Timeout: ${method} ${path}`)))
    req.on('error', (err) => {
      // 仅当连接已建立（HTTP socket 收到对端 RST，或 HTTPS 已完成 TLS 握手后被对端直接关闭/RST）
      // 才归类为疑似 Nginx `return 444`；调用方必须再核对 Nginx 存活状态、对照请求与 error_log，
      // 不得仅凭 ECONNRESET 判定 444。
      const isTcpReset = err.code === 'ECONNRESET' && method === 'GET'
        && (socketHadError?.code === 'ECONNRESET' || (secure && tlsAuthorizedOrHandshaken))
      if (isTcpReset) {
        resolve({
          status: 444,
          headers: {},
          body: '',
          redirectChain: [],
          finalMethod: method,
          bodyPreserved: false,
          connectionReset: true,
          socketErrorCode: socketHadError?.code || err.code
        })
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
  // staging.conf 的 location / 与 /mx/ 均显式定义 add_header X-Robots-Tag "noindex, nofollow" always，
  // 覆盖 server 级 add_header；仅 location /_nuxt/ 只定义 Cache-Control 而不含 X-Robots-Tag。
  const expectedRobotsTag = opts.nginxLocationOverridesAddHeader
    ? undefined
    : opts.nginxNoindex || expected.pageType === 'global-noindex'
      ? 'noindex, nofollow'
      : undefined
  assert.equal(res.headers['x-robots-tag'], expectedRobotsTag, `${label} X-Robots-Tag`)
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

const extractBalancedBlock = (source, startIdx) => {
  const openIdx = source.indexOf('{', startIdx)
  assert.ok(openIdx >= 0, 'Expected "{" in block')
  let depth = 0
  for (let i = openIdx; i < source.length; i++) {
    if (source[i] === '{') depth++
    else if (source[i] === '}') {
      depth--
      if (depth === 0) return source.slice(startIdx, i + 1)
    }
  }
  throw new Error('Unbalanced braces in staging.conf block')
}

/**
 * 直接从真实 nginx/staging.conf 提取 upstream 与 443 server 模板生成隔离配置，
 * 仅替换端口、upstream 目标、证书、临时目录及 /system/ 本地保护，不手抄 location 头部指令。
 */
const buildIsolatedNginxConf = ({ source: rawSource, nginxPort, mxNginxPort, nitroPort, mockPort, certPath, keyPath }) => {
  const source = rawSource.replace(/\r\n/g, '\n')
  const mainServerStart = source.indexOf('server {\n    listen 443 ssl http2;')
  assert.ok(mainServerStart >= 0, 'Must find staging 443 server block in staging.conf')
  const mainServer = extractBalancedBlock(source, mainServerStart)

  const requiredHeaders = [
    'proxy_set_header Host              $host;',
    'proxy_set_header X-Real-IP         $remote_addr;',
    'proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;',
    'proxy_set_header X-Forwarded-Proto $scheme;',
    'proxy_set_header User-Agent        $http_user_agent;'
  ]
  const locationChecks = {}
  for (const locHeader of ['location /mx/ {', 'location / {']) {
    const locIdx = mainServer.indexOf(locHeader)
    assert.ok(locIdx >= 0, `staging.conf must contain ${locHeader}`)
    const locBlock = extractBalancedBlock(mainServer, locIdx)
    for (const directive of requiredHeaders) {
      assert.ok(locBlock.includes(directive), `${locHeader} must explicitly declare "${directive}" to preserve server-level inheritance`)
    }
    locationChecks[locHeader.replace(/\s*\{$/, '')] = {
      declaresAllProxyHeaders: true,
      directives: requiredHeaders
    }
  }

  const adaptServer = (rawBlock, listenLines, serverNames) => rawBlock
    .replace(/location \^~ \/system\/ \{[\s\S]*?\n    \}/, 'location ^~ /system/ {\n        return 403;\n    }')
    .replace(/listen 443 ssl http2;/, listenLines)
    .replace(/server_name staging\.medwish\.com;/, `server_name ${serverNames};`)
    .replace(/ssl_certificate\s+[^;]+;/, `ssl_certificate ${certPath};`)
    .replace(/ssl_certificate_key\s+[^;]+;/, `ssl_certificate_key ${keyPath};`)
    .replace(/allow 203\.0\.113\.0\/24;/, 'allow 127.0.0.1;')
    .replace(/auth_basic "Staging Restricted";/, 'auth_basic off;')
    .replace(/upstream nuxt_ssr_staging/g, 'upstream nuxt_ssr_m332')
    .replace(/http:\/\/nuxt_ssr_staging/g, 'http://nuxt_ssr_m332')
    .replace(/http:\/\/java_api_staging/g, 'http://java_api_m332')
    .replace(/server 43\.130\.53\.83:8080;/, `server 127.0.0.1:${mockPort};`)
    .replace(/alias \/var\/www\/admin-system-staging\/;/, `alias ${nginxPrefix}system-stub/;`)
    .replace('    access_log off;', '')

  const mainAdapted = adaptServer(
    mainServer,
    `listen 127.0.0.1:${nginxPort} ssl;`,
    'staging.medwish.com www.medwish.com'
  )
  const mxAdapted = adaptServer(
    mainServer,
    `listen 127.0.0.1:${mxNginxPort} ssl;`,
    'mx.medwish.test'
  )

  return `worker_processes 1;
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
    listen 127.0.0.1:${nginxPort} ssl default_server;
    listen 127.0.0.1:${mxNginxPort} ssl default_server;
    ssl_certificate ${certPath};
    ssl_certificate_key ${keyPath};
    server_name _;
    return 444;
  }

${mainAdapted}

${mxAdapted}
}
`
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

  await runSubtest(t, 'M332-N01 + M332-L01：运行时版本/进程路径核验与干净目录自包含检查', async () => {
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

  await runSubtest(t, 'M332-S01～S05：主站、MX 子路径、MX 独立 Host、404/500、Staging noindex、静态资源与公共路由', async () => {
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

  await runSubtest(t, 'M332-S06：40 路真实重叠混合并发与站点隔离（连续 3 轮）', async (st) => {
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

  await runSubtest(t, 'M332-P01：产物外部依赖扫描（无构建机路径、无非 node: 裸包导入）', async () => {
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

  await runSubtest(t, 'M332-P02 + M332-P03：SIGTERM 优雅退出、端口释放、同端口重启与运行时环境切换', async () => {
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

  await runSubtest(t, 'M332-X01～X04：隔离 Nginx 反向代理、/dev-api 301 矩阵、X-Forwarded-Host 观测与 502 故障演练', async (st) => {
    nginxPrefix = mkdtempSync(join(VERIFY_ROOT, 'nginx-'))
    for (const sub of ['conf', 'logs', 'temp/client_body', 'temp/proxy', 'temp/fastcgi', 'temp/uwsgi', 'temp/scgi', 'run']) {
      mkdirSync(join(nginxPrefix, sub), { recursive: true })
    }
    const certDir = join(nginxPrefix, 'certs')
    const systemStub = join(nginxPrefix, 'system-stub')
    mkdirSync(certDir, { recursive: true })
    mkdirSync(systemStub, { recursive: true })
    writeFileSync(join(systemStub, 'index.html'), '<html>admin-stub</html>')
    const certPath = join(certDir, 'staging.pem')
    const keyPath = join(certDir, 'staging.key')
    const certRes = spawnSync(OPENSSL_BIN, [
      'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
      '-keyout', keyPath, '-out', certPath, '-subj', '/CN=staging.medwish.com'
    ], { encoding: 'utf8' })
    assert.equal(certRes.status, 0, `openssl self-signed cert failed: ${certRes.stderr}`)

    nginxPort = await findFreePort()
    mxNginxPort = await findFreePort()
    const nitroPort = await findFreePort()
    prod = await startNitro({ port: nitroPort, siteEnv: 'prod', extraEnv: { NUXT_SEO_TEST_ROUTES_ENABLED: 'true' } })
    await startMockApi()

    const stagingSource = readFileSync(STAGING_CONF, 'utf8')
    const stagingLine = (needle) => stagingSource.split('\n').findIndex((l) => l.includes(needle)) + 1
    const nginxConf = buildIsolatedNginxConf({
      source: stagingSource, nginxPort, mxNginxPort, nitroPort, mockPort, certPath, keyPath
    })
    writeFileSync(join(nginxPrefix, 'conf', 'nginx.conf'), nginxConf)
    const testRes = spawnSync(NGINX_BIN, ['-t', '-p', nginxPrefix, '-c', 'conf/nginx.conf'], { encoding: 'utf8' })
    assert.equal(testRes.status, 0, `nginx -t failed: ${testRes.stderr}`)
    report.nginx.syntaxCheck = testRes.stderr.trim()
    report.nginx.sourceTemplate = {
      path: STAGING_CONF,
      mxLocationLine: stagingLine('location /mx/ {'),
      mainLocationLine: stagingLine('location / {'),
      mode: 'extracted-from-staging.conf (ports/upstreams/cert/temp paths adapted; local 127.0.0.1 allowed with auth_basic off; MX server block cloned from staging server)'
    }

    const startRes = spawnSync(NGINX_BIN, ['-p', nginxPrefix, '-c', 'conf/nginx.conf'], { encoding: 'utf8' })
    assert.equal(startRes.status, 0, `nginx start failed: ${startRes.stderr}`)
    await sleep(300)
    record('M332-X01', {
      summary: '从真实 nginx/staging.conf 提取 server 模板生成隔离配置，nginx -t 通过并以非 root 前缀启动',
      output: testRes.stderr.trim(),
      sourceTemplate: report.nginx.sourceTemplate
    })

    // NGX-HOST-01 回归防护：负面对照证明若 location / 缺少显式 proxy_set_header，则 server 级头不再继承；
    // 随后恢复真实 staging.conf 模板，验证修复后的 location / 与 /mx/ 完整透传 Host 与 forwarded headers。
    const brokenConf = nginxConf.replace(
      /(location \/ \{\n(?:.*\n)*?)\s*proxy_set_header Host\s+\$host;\n/,
      '$1'
    )
    assert.notEqual(brokenConf, nginxConf, 'Negative control must strip Host $host from location /')
    writeFileSync(join(nginxPrefix, 'conf', 'nginx.conf'), brokenConf)
    const reloadBroken = spawnSync(NGINX_BIN, ['-p', nginxPrefix, '-c', 'conf/nginx.conf', '-s', 'reload'], { encoding: 'utf8' })
    assert.equal(reloadBroken.status, 0, reloadBroken.stderr)
    await sleep(600)
    let brokenMain = await request(nginxPort, '/', { host: MAIN_HOST }, { secure: true })
    for (let i = 0; i < 5 && brokenMain.status !== 200; i++) {
      await sleep(200)
      brokenMain = await request(nginxPort, '/', { host: MAIN_HOST }, { secure: true })
    }
    const brokenCtx = extractContext(brokenMain.body)
    assert.ok(brokenCtx, `Negative control must return SSR HTML, got status=${brokenMain.status} body=${brokenMain.body.slice(0, 200)}`)
    assert.equal(brokenCtx.matchedBy, 'fallback')
    assert.equal(brokenCtx.isTrustedHost, false)
    assert.equal(brokenCtx.requestHost, 'nuxt_ssr_m332')
    assert.equal(parseHeadFromHtml(brokenMain.body).robots, 'noindex, nofollow')
    assert.equal(parseHeadFromHtml(brokenMain.body).canonical, null)
    report.nginx['NGX-HOST-01'] = {
      id: 'NGX-HOST-01',
      status: 'fixed-and-verified',
      severity: 'P1',
      summary: '修复前 staging.conf 的 location / 与 /mx/ 因局部 proxy_set_header Connection "" 阻断 server 级 Host $host 继承；现已在真实 staging.conf 中补齐全部代理头，并经隔离 Nginx 实测验证',
      stagingConfLines: {
        mx: report.nginx.sourceTemplate.mxLocationLine,
        main: report.nginx.sourceTemplate.mainLocationLine
      },
      negativeControlWithoutHostHeader: {
        actualRequestHost: brokenCtx.requestHost,
        matchedBy: brokenCtx.matchedBy,
        isTrustedHost: brokenCtx.isTrustedHost,
        robotsMeta: parseHeadFromHtml(brokenMain.body).robots,
        canonical: parseHeadFromHtml(brokenMain.body).canonical
      }
    }
    writeFileSync(join(nginxPrefix, 'conf', 'nginx.conf'), nginxConf)
    const reloadFixed = spawnSync(NGINX_BIN, ['-p', nginxPrefix, '-c', 'conf/nginx.conf', '-s', 'reload'], { encoding: 'utf8' })
    assert.equal(reloadFixed.status, 0, reloadFixed.stderr)
    await sleep(600)

    // X02：基于真实 staging.conf 模板验证主站、MX 子路径、MX 独立 Host（HTTPS）、静态资源与 API Mock
    const extractDevice = (html) => {
      const m = html.match(/<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)
      return m ? unflattenPayload(JSON.parse(m[1]))?.state?.['$sdevice'] ?? null : null
    }
    const MOBILE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
    const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

    const nxMain = await request(nginxPort, '/', { host: MAIN_HOST }, { secure: true })
    const nxMainInfo = assertIsolated(nxMain, { host: MAIN_HOST, path: '/', siteCode: 'main', routeKind: 'home', nginxNoindex: true })
    assert.equal(nxMain.headers['cache-control'], 'no-cache')
    assert.equal(nxMainInfo.ctx.requestHost, MAIN_HOST)

    const nxMxPath = await request(nginxPort, '/mx/', { host: MAIN_HOST }, { secure: true })
    const nxMxPathInfo = assertIsolated(nxMxPath, { host: MAIN_HOST, path: '/mx/', siteCode: 'mx', routeKind: 'home', nginxNoindex: true })
    assert.equal(nxMxPath.headers['cache-control'], undefined, 'location /mx/ does not define Cache-Control')
    assert.equal(nxMxPathInfo.ctx.requestBasePath, '/mx')
    assert.equal(nxMxPathInfo.ctx.requestHost, MAIN_HOST)

    const nxMxHost = await request(mxNginxPort, '/', { host: MX_HOST, 'user-agent': DESKTOP_UA }, { secure: true })
    const nxMxHostInfo = assertIsolated(nxMxHost, { host: MX_HOST, path: '/', siteCode: 'mx', routeKind: 'home', nginxNoindex: true })
    assert.equal(nxMxHostInfo.ctx.matchedBy, 'mx-host')
    assert.equal(nxMxHostInfo.ctx.requestHost, MX_HOST)
    assert.equal(nxMxHostInfo.ctx.requestBasePath, '')

    // UA 设备识别输入验证：SSR HTML 与序列化 payload 中的 device 必须与客户端 UA 一致
    const uaMobile = await request(nginxPort, '/ssr-test', { host: MAIN_HOST, 'user-agent': MOBILE_UA }, { secure: true })
    assert.equal(uaMobile.status, 200)
    assert.match(uaMobile.body, /badge-mobile badge">mobile</)
    assert.deepEqual(extractDevice(uaMobile.body), { type: 'mobile', estimatedWidth: 375, source: 'ua' })
    const uaDesktop = await request(mxNginxPort, '/ssr-test', { host: MX_HOST, 'user-agent': DESKTOP_UA }, { secure: true })
    assert.equal(uaDesktop.status, 200)
    assert.match(uaDesktop.body, /badge-pc badge">pc</)
    assert.deepEqual(extractDevice(uaDesktop.body), { type: 'pc', estimatedWidth: 1920, source: 'ua' })
    const mxSsrDevice = extractDevice(uaDesktop.body)

    const nxMxRedirect = await request(nginxPort, '/mx?utm_source=ngx', { host: MAIN_HOST }, { secure: true })
    // Nginx location /mx/ 前缀匹配 /mx 时，在反代至 Nitro 前直接返回 301 补尾斜杠（区别于直连 Nitro 的 308）
    assert.equal(nxMxRedirect.status, 301)
    assert.equal(nxMxRedirect.headers.location, `https://${MAIN_HOST}:${nginxPort}/mx/?utm_source=ngx`)

    const nxAsset = await request(nginxPort, findJsAsset(), { host: MAIN_HOST }, { secure: true })
    assert.equal(nxAsset.status, 200)
    assert.match(String(nxAsset.headers['cache-control']), /immutable/)
    assert.equal(nxAsset.headers['x-robots-tag'], undefined, 'location /_nuxt/ add_header overrides server X-Robots-Tag')

    mockRequests = []
    const nxApi = await request(nginxPort, '/dev-api/shop/pm/productType/44?x=1', { host: MAIN_HOST, 'user-agent': 'M332-Agent/1.0' }, { secure: true })
    assert.equal(nxApi.status, 200)
    assert.equal(mockRequests.length, 1)
    assert.equal(mockRequests[0].method, 'GET')
    assert.equal(mockRequests[0].url, '/shop/pm/productType/44?x=1')
    assert.equal(mockRequests[0].headers.host, 'java_api_m332', 'Host $proxy_host -> Nginx upstream name')
    assert.equal(mockRequests[0].headers['user-agent'], 'M332-Agent/1.0')
    assert.equal(mockRequests[0].headers['x-real-ip'], '127.0.0.1')
    assert.equal(mockRequests[0].headers['x-forwarded-proto'], 'https')
    assert.equal(mockRequests[0].headers['x-forwarded-for'], '127.0.0.1')
    const apiUpstreamHttps = {
      method: mockRequests[0].method,
      url: mockRequests[0].url,
      host: mockRequests[0].headers.host,
      'x-real-ip': mockRequests[0].headers['x-real-ip'],
      'x-forwarded-for': mockRequests[0].headers['x-forwarded-for'],
      'x-forwarded-proto': mockRequests[0].headers['x-forwarded-proto'],
      'user-agent': mockRequests[0].headers['user-agent']
    }

    // MX 独立 Host 下 /dev-api/ 同样验证 X-Forwarded-Proto 为 https
    mockRequests = []
    await request(mxNginxPort, '/dev-api/shop/pm/productType/44', { host: MX_HOST, 'user-agent': DESKTOP_UA }, { secure: true })
    assert.equal(mockRequests.length, 1)
    assert.equal(mockRequests[0].headers['x-forwarded-proto'], 'https', 'HTTPS request must forward X-Forwarded-Proto: https')
    assert.equal(mockRequests[0].headers['x-real-ip'], '127.0.0.1')
    const apiUpstreamMxHttps = {
      method: mockRequests[0].method,
      url: mockRequests[0].url,
      host: mockRequests[0].headers.host,
      'x-real-ip': mockRequests[0].headers['x-real-ip'],
      'x-forwarded-for': mockRequests[0].headers['x-forwarded-for'],
      'x-forwarded-proto': mockRequests[0].headers['x-forwarded-proto'],
      'user-agent': mockRequests[0].headers['user-agent']
    }

    record('M332-X02', {
      summary: '基于真实 staging.conf 模板：主站、/mx/、MX 独立 Host（HTTPS）、Host 识别、X-Robots-Tag、Cache-Control、UA 设备识别、/dev-api Mock 与 X-Forwarded-Proto(https) 全部通过',
      mainResponseHeaders: { 'x-robots-tag': nxMain.headers['x-robots-tag'], 'cache-control': nxMain.headers['cache-control'] },
      mxPathResponseHeaders: { 'x-robots-tag': nxMxPath.headers['x-robots-tag'], 'cache-control': nxMxPath.headers['cache-control'] ?? null },
      mxHost: { matchedBy: nxMxHostInfo.ctx.matchedBy, requestHost: nxMxHostInfo.ctx.requestHost, ssrTestDevice: mxSsrDevice },
      deviceCheck: {
        mobileUa: extractDevice(uaMobile.body),
        desktopUa: extractDevice(uaDesktop.body)
      },
      apiUpstreamHttps,
      apiUpstreamMxHttps
    })

    // X03：NGX-API-01～08
    const runApiCase = async (id, path, opts) => {
      mockRequests = []
      const res = await request(nginxPort, path, { host: MAIN_HOST, ...(opts.headers || {}) }, { ...opts, secure: true })
      const entry = {
        id,
        request: { method: opts.method || 'GET', path, follow: !!opts.follow, scheme: 'https' },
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
    assert.equal(c01.res.headers.location, `https://${MAIN_HOST}:${nginxPort}/dev-api/`)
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
    assert.equal(c06.res.headers.location, `https://${MAIN_HOST}:${nginxPort}/dev-api/?x=1`)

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
    const xfhSsr = await request(nginxPort, '/', { host: MAIN_HOST, 'x-forwarded-host': MX_HOST }, { secure: true })
    assert.equal(xfhSsr.status, 200)
    assert.equal(extractContext(xfhSsr.body).siteCode, 'main', 'Nuxt must ignore spoofed X-Forwarded-Host')
    mockRequests = []
    await request(nginxPort, '/dev-api/shop/pm/productType/44', { host: MAIN_HOST, 'x-forwarded-host': MX_HOST }, { secure: true })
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

    // X04：未知 Host 444（多证据核验，避免把异常退出误判为 444）、Nitro 停止 502、恢复 200
    const errorLogPath = join(nginxPrefix, 'logs', 'error.log')
    const errorLogBefore = existsSync(errorLogPath) ? readFileSync(errorLogPath, 'utf8') : ''
    const unknown = await request(nginxPort, '/', { host: UNKNOWN_HOST }, { secure: true })
    assert.equal(unknown.connectionReset, true, 'Unknown host must be closed without HTTP response')
    assert.equal(unknown.socketErrorCode, 'ECONNRESET')
    assert.equal(unknown.status, 444)
    assert.equal(unknown.body, '')

    // 对照证据 1：同一 Nginx worker 仍存活且正常处理已绑定 Host 的请求
    const nginxPid = Number(readFileSync(join(nginxPrefix, 'run', 'nginx.pid'), 'utf8').trim())
    assert.equal(existsSync(`/proc/${nginxPid}`), true, 'Nginx master must still be alive after 444')
    const stillAlive = await request(nginxPort, '/api/health', { host: MAIN_HOST }, { secure: true })
    assert.equal(stillAlive.status, 200, 'Same Nginx listener must keep serving known hosts after 444')
    // 对照证据 2：error.log 未出现 worker 崩溃 / signal / emerg / alert
    const errorLogAfter = existsSync(errorLogPath) ? readFileSync(errorLogPath, 'utf8') : ''
    const newErrorLines = errorLogAfter.slice(errorLogBefore.length)
    assert.doesNotMatch(newErrorLines, /worker process \d+ exited on signal|\[emerg\]|\[alert\]/, 'Nginx worker must not crash on unknown host')

    const sysRes = await request(nginxPort, '/system/index', { host: MAIN_HOST }, { secure: true })
    assert.equal(sysRes.status, 403, '/system/ must not fall through to Nuxt')

    const stopped = await stopNitro(prod)
    prod = null
    const downRes = await request(nginxPort, '/', { host: MAIN_HOST }, { secure: true })
    assert.equal(downRes.status, 502)
    const downMx = await request(nginxPort, '/mx/', { host: MAIN_HOST }, { secure: true })
    assert.equal(downMx.status, 502)

    prod = await startNitro({ port: nitroPort, siteEnv: 'prod', extraEnv: { NUXT_SEO_TEST_ROUTES_ENABLED: 'true' } })
    const recovered = await request(nginxPort, '/', { host: MAIN_HOST }, { secure: true })
    assertIsolated(recovered, { host: MAIN_HOST, path: '/', siteCode: 'main', routeKind: 'home', nginxNoindex: true })
    record('M332-X04', {
      summary: '未知 Host 经 TCP RST + Nginx 存活对照 + error.log 无崩溃核验为 444；/system/ 403 未落入 Nuxt；Nitro 停止返回 502、同端口恢复后返回 200',
      unknownHostEvidence: {
        socketErrorCode: unknown.socketErrorCode,
        nginxMasterAlive: true,
        knownHostControlStatus: stillAlive.status,
        newErrorLogHasCrash: false
      },
      systemPathStatus: sysRes.status,
      nitroStop: stopped,
      downStatuses: { '/': downRes.status, '/mx/': downMx.status },
      recoveredStatus: recovered.status
    })

    const quitRes = spawnSync(NGINX_BIN, ['-p', nginxPrefix, '-c', 'conf/nginx.conf', '-s', 'quit'], { encoding: 'utf8' })
    assert.equal(quitRes.status, 0)
    await sleep(300)
    assert.equal(existsSync(`/proc/${nginxPid}`), false, 'Nginx master process must exit cleanly')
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

test('M3.3.2 阶段 A 收尾：输出结构化实测报告并清理临时目录', () => {
  report.finishedAt = new Date().toISOString()
  report.cleanup.leftoverNitroProcesses = runningNitroPids()
  const expectedCaseIds = [
    'M332-N01', 'M332-L01',
    'M332-S01', 'M332-S02', 'M332-S03', 'M332-S04', 'M332-S05', 'M332-S06',
    'M332-P01', 'M332-P02', 'M332-P03',
    'M332-X01', 'M332-X02', 'M332-X03', 'M332-X04'
  ]
  const missingCaseIds = expectedCaseIds.filter((id) => report.cases[id]?.status !== 'passed')
  const runnerFailed = subtestStats.failed > 0
  const allPassed = !runnerFailed
    && missingCaseIds.length === 0
    && report.cleanup.leftoverNitroProcesses.length === 0

  report.summary = {
    total: expectedCaseIds.length,
    recorded: Object.keys(report.cases).length,
    passed: Object.values(report.cases).filter((c) => c.status === 'passed').length,
    failed: Object.values(report.cases).filter((c) => c.status === 'failed').length,
    missingCaseIds,
    subtests: { ...subtestStats },
    allPassed
  }
  if (REPORT_JSON) writeFileSync(REPORT_JSON, JSON.stringify(report, null, 2))
  console.log(`[M332-SUMMARY] cases=${report.summary.passed}/${report.summary.total} subtests=${subtestStats.total - subtestStats.failed}/${subtestStats.total} failed=${subtestStats.failed} missing=${missingCaseIds.length} leftover=${report.cleanup.leftoverNitroProcesses.length}`)
  if (allPassed) {
    console.log('ALL_M332_ASSERTIONS_PASSED')
  } else {
    process.exitCode = 1
    console.error(`[M332-FAIL] Failed subtests: ${subtestStats.failed}, missing/unpassed cases: ${missingCaseIds.join(',') || 'none'}, leftover PIDs: ${report.cleanup.leftoverNitroProcesses.length}`)
  }
})
