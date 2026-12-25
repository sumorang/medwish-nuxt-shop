import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { extractSiteState, httpRequest } from './helpers/http.mjs'
import { assertHeadContract, parseHeadFromHtml } from './helpers/head-contract.mjs'
import { buildExpectedHead } from './helpers/head-fixtures.mjs'

const outputDir = resolve(process.cwd(), '.output')
const serverDir = join(outputDir, 'server')

const BUILD_PATH_RE = /file:\/\/[A-Za-z]:\/|[A-Za-z]:[\\/](?:git|Users|workspaces|projects)[\\/]/i
const stripComments = (code) => code
  .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
  .replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1')

const collectServerCode = (dir) => {
  const out = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) out.push(...collectServerCode(full))
    else if (/\.(mjs|js|cjs)$/.test(entry)) out.push(full)
  }
  return out
}

const findUnbundledImports = (code) => {
  const clean = stripComments(code)
  const specs = [
    ...[...clean.matchAll(/(?:^|[;\n}])\s*(?:import|export)\s+(?:[^'";]*?\s+from\s+)?['"]([^'"]+)['"]/g)].map((m) => m[1]),
    ...[...clean.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1])
  ]
  return specs.filter((s) => !s.startsWith('node:') && !s.startsWith('./') && !s.startsWith('../'))
}

test('M2.5.3 产物自包含：静态扫描无构建机绝对路径与未内联裸包，干净临时目录启动 SSR 正常', { timeout: 60000 }, async (t) => {
  assert.ok(existsSync(join(serverDir, 'index.mjs')), '.output/server/index.mjs must exist. Run `pnpm build` first.')

  await t.test('静态扫描器对负向样本（绝对路径 / 裸包 / 动态 import）能准确拦截，且不误报 JSDoc 示例', () => {
    assert.equal(BUILD_PATH_RE.test('import x from "file://D:/git/proj/node_modules/a/index.mjs"'), true)
    assert.equal(BUILD_PATH_RE.test(String.raw`const p = "C:\Users\18352\app"`), true)
    assert.equal(BUILD_PATH_RE.test(String.raw`import x from "D:\git\proj\node_modules\a\index.mjs"`), true)
    assert.equal(BUILD_PATH_RE.test('import { debounce } from "perfect-debounce"'), false)
    assert.deepEqual(findUnbundledImports('import { render } from "vue-bundle-renderer/runtime"; export * from "devalue"'), [
      'vue-bundle-renderer/runtime',
      'devalue'
    ])
    assert.deepEqual(findUnbundledImports('const m = await import("ohash")'), ['ohash'])
    assert.deepEqual(findUnbundledImports('/**\n * @example import { debounce } from "perfect-debounce"\n */\nimport http from "node:http"'), [])
  })

  await t.test('扫描真实 .output/server 产物：0 构建机路径、0 未内联外部导入', () => {
    const files = collectServerCode(serverDir)
    assert.ok(files.length >= 10, 'expected server chunks to exist')
    for (const file of files) {
      const code = readFileSync(file, 'utf8')
      assert.equal(BUILD_PATH_RE.test(code), false, `unexpected build-machine path in ${file}`)
      assert.deepEqual(findUnbundledImports(code), [], `unbundled external imports in ${file}`)
    }
  })

  await t.test('仅复制 .output 到系统临时目录（无 node_modules）启动，主站/MX/SSR 测试页/404/health 全部正常', async (st) => {
    const isoDir = mkdtempSync(join(tmpdir(), 'medwish-iso-test-'))
    const isoOutput = join(isoDir, '.output')
    cpSync(outputDir, isoOutput, { recursive: true })
    assert.equal(existsSync(join(isoDir, 'node_modules')), false)

    const env = { ...process.env }
    for (const key of Object.keys(env)) {
      if (key.startsWith('NUXT_')) delete env[key]
    }
    Object.assign(env, {
      PORT: '0',
      HOST: '127.0.0.1',
      NODE_ENV: 'production',
      NUXT_PUBLIC_SITE_ENV: 'prod',
      NUXT_MX_HOSTS: 'mx.medwish.test'
    })
    // PORT=0 时从 stdout 解析实际监听端口
    const child = spawn(process.execPath, ['server/index.mjs'], {
      cwd: isoOutput,
      env,
      stdio: ['ignore', 'pipe', 'pipe']
    })
    let logs = ''
    child.stdout.on('data', (c) => { logs += c.toString() })
    child.stderr.on('data', (c) => { logs += c.toString() })

    st.after(async () => {
      if (child.exitCode === null) {
        child.kill('SIGKILL')
        await new Promise((r) => child.once('exit', r))
      }
      rmSync(isoDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 })
    })

    const port = await (async () => {
      const deadline = Date.now() + 10000
      while (Date.now() < deadline) {
        const m = logs.match(/Listening on http:\/\/127\.0\.0\.1:(\d+)/)
        if (m) return Number(m[1])
        if (child.exitCode !== null) throw new Error(`Nitro exited early:\n${logs}`)
        await new Promise((r) => setTimeout(r, 50))
      }
      throw new Error(`Nitro listen timeout:\n${logs}`)
    })()

    const main = await httpRequest(port, '/', { host: 'www.medwish.com' })
    assert.equal(main.status, 200)
    assert.equal(extractSiteState(main.body).siteCode, 'main')
    assertHeadContract(parseHeadFromHtml(main.body), buildExpectedHead({ host: 'www.medwish.com', path: '/', siteCode: 'main', routeKind: 'home' }), 'iso-main-/')

    const mxPath = await httpRequest(port, '/mx/', { host: 'www.medwish.com' })
    assert.equal(mxPath.status, 200)
    assert.equal(extractSiteState(mxPath.body).siteCode, 'mx')
    assertHeadContract(parseHeadFromHtml(mxPath.body), buildExpectedHead({ host: 'www.medwish.com', path: '/mx/', siteCode: 'mx', routeKind: 'home' }), 'iso-main-/mx/')

    const mxHost = await httpRequest(port, '/', { host: 'mx.medwish.test' })
    assert.equal(mxHost.status, 200)
    assert.equal(extractSiteState(mxHost.body).matchedBy, 'mx-host')
    assertHeadContract(parseHeadFromHtml(mxHost.body), buildExpectedHead({ host: 'mx.medwish.test', path: '/', siteCode: 'mx', routeKind: 'home' }), 'iso-mx-host-/')

    const mxHostMxPath = await httpRequest(port, '/mx/', { host: 'mx.medwish.test' })
    assert.equal(mxHostMxPath.status, 200)
    assert.equal(extractSiteState(mxHostMxPath.body).siteCode, 'mx')
    assert.equal(extractSiteState(mxHostMxPath.body).requestBasePath, '')
    assert.equal(extractSiteState(mxHostMxPath.body).logicalPath, '/')
    assertHeadContract(parseHeadFromHtml(mxHostMxPath.body), buildExpectedHead({ host: 'mx.medwish.test', path: '/mx/', siteCode: 'mx', routeKind: 'home' }), 'iso-mx-host-/mx/')

    const mxPrefixedNotFound = await httpRequest(port, '/mx/non-exist', { host: 'mx.medwish.test' })
    assert.equal(mxPrefixedNotFound.status, 404)
    assert.equal(extractSiteState(mxPrefixedNotFound.body).requestBasePath, '')
    assert.equal(extractSiteState(mxPrefixedNotFound.body).logicalPath, '/non-exist')
    assertHeadContract(parseHeadFromHtml(mxPrefixedNotFound.body), buildExpectedHead({ host: 'mx.medwish.test', path: '/mx/non-exist', siteCode: 'mx', routeKind: '404', statusCode: 404 }), 'iso-mx-host-/mx/non-exist')

    const ssrTest = await httpRequest(port, '/ssr-test', { host: 'www.medwish.com' })
    assert.equal(ssrTest.status, 200)
    assert.ok(ssrTest.body.includes('data-testid="site-context"'))
    assertHeadContract(parseHeadFromHtml(ssrTest.body), buildExpectedHead({ host: 'www.medwish.com', path: '/ssr-test', siteCode: 'main', routeKind: 'ssr-test' }), 'iso-main-/ssr-test')

    const mxSiteOnly = await httpRequest(port, '/site-only', { host: 'mx.medwish.test' })
    assert.equal(mxSiteOnly.status, 200)
    assertHeadContract(parseHeadFromHtml(mxSiteOnly.body), buildExpectedHead({ host: 'mx.medwish.test', path: '/site-only', siteCode: 'mx', routeKind: 'site-only' }), 'iso-mx-host-/site-only')

    const notFound = await httpRequest(port, '/non-exist-page-test', { host: 'www.medwish.com' })
    assert.equal(notFound.status, 404)
    assert.ok(!notFound.body.includes('Cannot find package'))
    assertHeadContract(parseHeadFromHtml(notFound.body), buildExpectedHead({ host: 'www.medwish.com', path: '/non-exist-page-test', siteCode: 'main', routeKind: '404', statusCode: 404 }), 'iso-main-404')

    const robots = await httpRequest(port, '/robots.txt', { host: 'www.medwish.com' })
    assert.equal(robots.status, 200)
    assert.match(String(robots.headers['content-type']), /^text\/plain/)
    assert.doesNotMatch(robots.body, /Sitemap:|Disallow: \/_nuxt\//)

    const health = await httpRequest(port, '/api/health')
    assert.equal(health.status, 200)
    assert.equal(JSON.parse(health.body).status, 'ok')
    assert.equal(/ERR_MODULE_NOT_FOUND|Cannot find package|Cannot find module/.test(logs), false, logs)
  })
})
