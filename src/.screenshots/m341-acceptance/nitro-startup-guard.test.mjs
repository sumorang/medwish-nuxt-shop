/**
 * M3.4.1 独立验收 - A. Nitro 启动期 MX Host 冲突 fail-fast 实测
 * 直接启动 .output/server/index.mjs（生产产物），注入不同 NUXT_* 环境变量：
 * - 冲突/非法配置：进程必须在监听端口前退出且 stderr 含清晰错误
 * - 合法配置：进程必须成功监听 /api/health
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import http from 'node:http'
import { resolve } from 'node:path'

const rootDir = resolve(import.meta.dirname, '..', '..')
const serverEntry = resolve(rootDir, '.output', 'server', 'index.mjs')

const findFreePort = () => new Promise((res, rej) => {
  const srv = http.createServer()
  srv.once('error', rej)
  srv.listen(0, '127.0.0.1', () => {
    const port = srv.address().port
    srv.close(() => res(port))
  })
})

const tryHealth = (port) => new Promise((res) => {
  const req = http.request({ host: '127.0.0.1', port, path: '/api/health', timeout: 1000 }, (r) => {
    r.resume()
    res(r.statusCode === 200)
  })
  req.on('error', () => res(false))
  req.on('timeout', () => { req.destroy(); res(false) })
  req.end()
})

/**
 * 启动产物并观察 8 秒：
 * 返回 { exited, code, logs, listening }
 */
const launchCase = async (extraEnv) => {
  const port = await findFreePort()
  const env = { ...process.env, PORT: String(port), HOST: '127.0.0.1', NODE_ENV: 'production' }
  for (const key of Object.keys(env)) if (key.startsWith('NUXT_')) delete env[key]
  Object.assign(env, extraEnv)

  const child = spawn(process.execPath, [serverEntry], { env, stdio: ['ignore', 'pipe', 'pipe'] })
  let logs = ''
  child.stdout.on('data', (c) => { logs += c.toString() })
  child.stderr.on('data', (c) => { logs += c.toString() })

  const deadline = Date.now() + 8000
  let exited = false
  let code = null
  let listening = false
  const exitPromise = new Promise((r) => child.once('exit', (c) => { exited = true; code = c; r() }))

  while (Date.now() < deadline) {
    if (exited) break
    if (await tryHealth(port)) { listening = true; break }
    await new Promise((r) => setTimeout(r, 150))
  }
  if (!exited) child.kill('SIGKILL')
  await Promise.race([exitPromise, new Promise((r) => setTimeout(r, 3000))])
  return { exited, code, logs, listening }
}

const expectFailFast = async (name, env, messagePattern) => {
  const r = await launchCase(env)
  assert.equal(r.listening, false, `${name}: 冲突配置下进程不应成功监听`)
  assert.equal(r.exited, true, `${name}: 冲突配置下进程应退出（非挂起）`)
  assert.match(r.logs, messagePattern, `${name}: 错误日志应包含清晰信息，实际日志：\n${r.logs.slice(0, 800)}`)
  console.log(`  [fail-fast OK] ${name} exitCode=${r.code}`)
}

const expectStart = async (name, env) => {
  const r = await launchCase(env)
  assert.equal(r.listening, true, `${name}: 合法配置应成功启动，日志：\n${r.logs.slice(0, 800)}`)
  console.log(`  [start OK] ${name}`)
}

test('B1 prod + MX=www.medwish.com（精确冲突）启动失败', async () => {
  await expectFailFast('prod-exact-conflict',
    { NUXT_PUBLIC_SITE_ENV: 'prod', NUXT_MX_HOSTS: 'www.medwish.com' },
    /conflicts with main site allowed hosts/)
})

test('B2 prod + MX=WWW.MEDWISH.COM:443.（大小写+端口+尾点规范化冲突）启动失败', async () => {
  await expectFailFast('prod-normalized-conflict',
    { NUXT_PUBLIC_SITE_ENV: 'prod', NUXT_MX_HOSTS: 'WWW.MEDWISH.COM:443.' },
    /conflicts/)
})

test('B3 prod + MX=*.medwish.com（通配符覆盖主站）启动失败', async () => {
  await expectFailFast('prod-wildcard-conflict',
    { NUXT_PUBLIC_SITE_ENV: 'prod', NUXT_MX_HOSTS: '*.medwish.com' },
    /conflicts/)
})

test('B4 prod + MX=http://mx.example.com（非法 URL）启动失败', async () => {
  await expectFailFast('prod-invalid-url',
    { NUXT_PUBLIC_SITE_ENV: 'prod', NUXT_MX_HOSTS: 'http://mx.example.com' },
    /must be a hostname, not a URL|Invalid NUXT_MX_HOSTS/)
})

test('B5 prod + MX=mx.example.com/path（非法路径）启动失败', async () => {
  await expectFailFast('prod-invalid-path',
    { NUXT_PUBLIC_SITE_ENV: 'prod', NUXT_MX_HOSTS: 'mx.example.com/path' },
    /must be a hostname, not a URL|Invalid NUXT_MX_HOSTS/)
})

test('B6 staging + MX=staging.medwish.com（staging 冲突）启动失败', async () => {
  await expectFailFast('staging-conflict',
    { NUXT_PUBLIC_SITE_ENV: 'staging', NUXT_MX_HOSTS: 'staging.medwish.com' },
    /conflicts/)
})

test('B7 dev + MX=mx.medwish.com（dev 注入正式域名）启动失败', async () => {
  await expectFailFast('dev-foreign-host',
    { NUXT_PUBLIC_SITE_ENV: 'dev', NUXT_MX_HOSTS: 'mx.medwish.com' },
    /only allows localhost/)
})

test('B8 prod + MX=mx.medwish.com（合法独立域名）启动成功', async () => {
  await expectStart('prod-valid-mx',
    { NUXT_PUBLIC_SITE_ENV: 'prod', NUXT_MX_HOSTS: 'mx.medwish.com' })
})

test('B9 prod + MX 为空（仅 /mx 子路径模式）启动成功', async () => {
  await expectStart('prod-empty-mx', { NUXT_PUBLIC_SITE_ENV: 'prod' })
})

test('B10 staging + MX=mx-staging.medwish.com（合法）启动成功', async () => {
  await expectStart('staging-valid-mx',
    { NUXT_PUBLIC_SITE_ENV: 'staging', NUXT_MX_HOSTS: 'mx-staging.medwish.com' })
})

test('B11 非法 NUXT_PUBLIC_SITE_ENV 启动失败', async () => {
  await expectFailFast('invalid-env',
    { NUXT_PUBLIC_SITE_ENV: 'production' },
    /must be "prod", "staging" or "dev"/)
})
