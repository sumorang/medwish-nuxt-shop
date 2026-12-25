import http from 'node:http'
import { spawn } from 'node:child_process'
import { once } from 'node:events'

/**
 * 使用 node:http 发送请求（Node 20 全局 fetch/undici 会忽略自定义 Host 头，这里显式透传 Host / X-Forwarded-Host）
 */
export const httpRequest = (port, path, headers = {}, method = 'GET') => {
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: '127.0.0.1',
      port,
      path,
      method,
      headers: { connection: 'close', ...headers },
      timeout: 15000
    }, (res) => {
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => {
        resolve({
          status: res.statusCode ?? 0,
          headers: res.headers,
          body: Buffer.concat(chunks).toString('utf8')
        })
      })
    })
    req.on('timeout', () => req.destroy(new Error(`Request timeout: ${method} ${path}`)))
    req.on('error', reject)
    req.end()
  })
}

import { createRequire } from 'node:module'
import { dirname } from 'node:path'
import { pathToFileURL } from 'node:url'

const require = createRequire(import.meta.url)
// 复用 Nuxt 自带的 @nuxt/devalue 的同级 devalue 解析器精确还原 __NUXT_DATA__，不新增任何依赖
const devalueEntry = require.resolve('devalue', { paths: [dirname(require.resolve('@nuxt/devalue'))] })
const { unflatten } = await import(pathToFileURL(devalueEntry).href)

/** 从 SSR HTML 的 __NUXT_DATA__ 中精确读取 Nuxt useState 序列化的站点上下文 */
const parseNuxtPayload = (html) => {
  const match = html.match(/<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)
  if (!match) return null
  return unflatten(JSON.parse(match[1]), {
    ShallowReactive: (value) => value,
    Reactive: (value) => value,
    Ref: (value) => value,
    Set: (value) => new Set(value),
    Map: (value) => new Map(value),
    NuxtError: (value) => value
  })
}

export const extractSiteState = (html) => {
  const payload = parseNuxtPayload(html)
  return payload?.state?.['$srequest-site-context']
    ?? payload?.state?.['$ssite']
    ?? null
}

/** 从 SSR HTML 的 __NUXT_DATA__ 中读取序列化到客户端的 useState('site-env') */
export const extractSerializedSiteEnv = (html) => {
  const payload = parseNuxtPayload(html)
  return payload?.state?.['$ssite-env'] ?? null
}

/** 从 SSR HTML 的 __NUXT_DATA__ 中提取 useState('request-site-context') 完整请求上下文 */
export const extractRequestContext = extractSiteState

const decodeHtml = (text) => text
  .replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'")
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&amp;/g, '&')

export const extractTestId = (html, testId) => {
  const match = html.match(new RegExp(`data-testid="${testId}"[^>]*>([\\s\\S]*?)<\\/span>`))
  return match ? decodeHtml(match[1].trim()) : ''
}

const findFreePort = async () => {
  const net = await import('node:net')
  return new Promise((resolve, reject) => {
    const srv = net.createServer()
    srv.on('error', reject)
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port
      srv.close(() => resolve(port))
    })
  })
}

/**
 * 启动已构建的生产 Nitro 服务（.output/server/index.mjs）
 * 环境变量在 spawn 启动时才注入，验证“构建完成后设置 NUXT_MX_HOSTS 即可生效，无需重新 build”
 */
const SITE_ENV_KEYS = [
  'NUXT_PUBLIC_SITE_ENV',
  'NUXT_SITE_ENV',
  'NUXT_PUBLIC_MX_ALLOWED_HOSTS',
  'NUXT_MX_HOSTS',
  'NUXT_MX_ALLOWED_HOSTS'
]

const buildServerEnv = (port, extraEnv) => {
  const env = {
    ...process.env,
    PORT: String(port),
    HOST: '127.0.0.1',
    NODE_ENV: 'production',
    NUXT_API_INTERNAL_BASE: 'http://127.0.0.1:1',
    ...extraEnv
  }
  for (const key of SITE_ENV_KEYS) {
    if (!(key in extraEnv)) delete env[key]
  }
  return env
}

export const startNitroServer = async (extraEnv = {}) => {
  const port = await findFreePort()
  const env = buildServerEnv(port, extraEnv)

  const child = spawn(process.execPath, ['.output/server/index.mjs'], {
    cwd: process.cwd(),
    env,
    stdio: ['ignore', 'pipe', 'pipe']
  })
  let logs = ''
  child.stdout.on('data', (chunk) => { logs += chunk.toString() })
  child.stderr.on('data', (chunk) => { logs += chunk.toString() })

  const deadline = Date.now() + 15000
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Nitro exited early (code=${child.exitCode}):\n${logs}`)
    }
    try {
      const res = await httpRequest(port, '/api/health')
      if (res.status === 200) {
        return {
          port,
          logs: () => logs,
          stop: async () => {
            if (child.exitCode === null) {
              child.kill('SIGTERM')
              await Promise.race([
                once(child, 'exit'),
                new Promise((resolve) => setTimeout(resolve, 3000)).then(() => {
                  if (child.exitCode === null) child.kill('SIGKILL')
                })
              ])
            }
          }
        }
      }
    } catch {
      // server not ready yet
    }
    await new Promise((resolve) => setTimeout(resolve, 150))
  }
  child.kill('SIGKILL')
  throw new Error(`Nitro failed to start within 15s:\n${logs}`)
}

/**
 * 启动生产 Nitro 并断言进程在启动阶段非零退出（fail-fast），返回退出码与日志
 */
export const expectNitroStartupFailure = async (extraEnv = {}, pattern) => {
  const port = await findFreePort()
  const env = buildServerEnv(port, extraEnv)
  const child = spawn(process.execPath, ['.output/server/index.mjs'], {
    cwd: process.cwd(),
    env,
    stdio: ['ignore', 'pipe', 'pipe']
  })
  let logs = ''
  child.stdout.on('data', (chunk) => { logs += chunk.toString() })
  child.stderr.on('data', (chunk) => { logs += chunk.toString() })

  const code = await Promise.race([
    once(child, 'exit').then(([exitCode]) => exitCode),
    new Promise((resolve) => setTimeout(() => resolve('timeout'), 8000))
  ])
  if (code === 'timeout') {
    child.kill('SIGKILL')
    throw new Error(`Expected Nitro to reject startup, but it stayed alive:\n${logs}`)
  }
  if (code === 0) {
    throw new Error(`Expected Nitro to exit non-zero, got 0:\n${logs}`)
  }
  if (pattern && !pattern.test(logs)) {
    throw new Error(`Startup error did not match ${pattern}:\n${logs}`)
  }
  return { code, logs }
}
