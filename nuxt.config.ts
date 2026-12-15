import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import type { ProxyOptions } from 'vite'
import type { SiteEnvironment } from './types'
import { DEFAULT_CANONICAL_ORIGIN } from './config/sites'
import { assertDevMxHosts, normalizeSiteEnvironment, parseMxHosts } from './utils/site'
import { assertLegacyMxPagesRemoved, assertResolvedMxRoutes, cloneMxRoutes } from './config/mx-routes'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)))

const DEFAULT_JAVA_API_ORIGIN = 'http://43.130.53.83:8080'
const API_PROXY_PREFIX = '/dev-api'

const stripTrailingSlashes = (value: string) => value.replace(/\/+$/, '')

const javaApiOrigin = stripTrailingSlashes(
  process.env.NUXT_API_INTERNAL_BASE || DEFAULT_JAVA_API_ORIGIN
)
const publicApiBase = process.env.NUXT_PUBLIC_API_BASE || API_PROXY_PREFIX
const siteOrigin = stripTrailingSlashes(
  process.env.NUXT_PUBLIC_SITE_ORIGIN || DEFAULT_CANONICAL_ORIGIN
)
// 首选 NUXT_PUBLIC_SITE_ENV；兼容别名 NUXT_SITE_ENV（Nitro 启动时亦由 server/middleware/site.ts 读取并同步客户端）
const siteEnv = normalizeSiteEnvironment(
  process.env.NUXT_PUBLIC_SITE_ENV || process.env.NUXT_SITE_ENV
)
const mxAllowedHosts = parseMxHosts(
  process.env.NUXT_PUBLIC_MX_ALLOWED_HOSTS
  || process.env.NUXT_MX_HOSTS
  || process.env.NUXT_MX_ALLOWED_HOSTS
)
assertDevMxHosts(mxAllowedHosts, siteEnv)

if (publicApiBase !== API_PROXY_PREFIX) {
  throw new Error(`[nuxt.config] public.apiBase must be "${API_PROXY_PREFIX}", got "${publicApiBase}"`)
}
if (!/^https?:\/\//.test(javaApiOrigin)) {
  throw new Error(`[nuxt.config] apiInternalBase must be an http(s) origin, got "${javaApiOrigin}"`)
}

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-01-01',

  // 真正的 SSR
  ssr: true,

  devtools: { enabled: false },

  modules: ['@pinia/nuxt'],

  // TypeScript
  typescript: {
    strict: true,
    typeCheck: false
  },

  // 运行时配置（运行时可被同名环境变量覆盖，无需重新构建）
  runtimeConfig: {
    // 服务端私有：Java 后端地址（SSR 直连 & 开发代理目标，不暴露到浏览器）
    apiInternalBase: javaApiOrigin,
    public: {
      // 客户端公开：API 代理前缀（固定 /dev-api，开发由 devProxy、测试/生产由 Nginx 转发并剥离前缀）
      apiBase: publicApiBase,
      // 客户端请求默认超时时间（毫秒）
      apiTimeout: 30000,
      // 站点正式域名（Canonical 唯一 Origin 来源，不信任请求 Host）
      siteOrigin,
      // Host 白名单环境（prod / staging / dev，SSR 与客户端 SPA 路由切换共用同一来源）
      siteEnv,
      // MX 独立域名 Host 白名单（SSR 与客户端 SPA 路由切换共用同一来源）
      mxAllowedHosts,
      // 版本号（健康检查用）
      appVersion: '1.0.0'
    }
  },

  // 全局 CSS
  css: ['~/assets/styles/main.css'],

  // 应用 head
  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' }
      ]
    }
  },

  // 路由规则：本阶段不做整页缓存，HTML 不缓存
  routeRules: {
    '/api/health': { cache: false }
  },

  // M2.5：构建期克隆 MX 路由（主站与 MX 复用同一页面组件），并在 pages:resolved 做强断言
  hooks: {
    'pages:extend': (routes) => {
      assertLegacyMxPagesRemoved(projectRoot)
      routes.push(...cloneMxRoutes(routes))
    },
    'pages:resolved': (routes) => {
      assertResolvedMxRoutes(routes)
    },
    // 仅开发环境生效：/dev-api/xxx -> http://<java>/xxx（去掉 /dev-api 前缀，与 Nginx 一致）
    // 生产模式不注册该代理，由部署环境 Nginx 的 location /dev-api/ 承担同样的转发规则
    'vite:extendConfig': (config) => {
      // Nuxt 3.21 的 hook 将 ViteConfig 标为 Readonly，但开发服务器启动前需要写入 server.proxy
      const server: { proxy?: Record<string, string | ProxyOptions> } =
        config.server ?? (Object.assign(config, { server: {} }) as { server: Record<string, string | ProxyOptions> }).server
      const proxy = (server.proxy ??= {})
      proxy[`^${API_PROXY_PREFIX}(?=/|$)`] = {
        target: javaApiOrigin,
        changeOrigin: true,
        rewrite: (path: string) => path.replace(new RegExp(`^${API_PROXY_PREFIX}(?=/|$)`), '')
      }
    }
  },

  // Nitro 配置
  nitro: {
    // 生产 Node 服务
    preset: 'node-server',
    // Windows + pnpm 环境下，Nitro 追踪依赖会生成指向缓存/旧项目的 junction，
    // 部署后失效导致 SSR 500。本项目服务端无原生模块（Nuxt/Vue/Pinia 纯 JS），
    // 关闭依赖外部化追踪，将服务端依赖全部内联打包进 chunks，产物自包含、可移植。
    externals: {
      trace: false,
      inline: [/./]
    }
  },

  // 构建
  build: {
    transpile: []
  }
})
