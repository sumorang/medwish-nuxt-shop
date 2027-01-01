import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import type { ProxyOptions } from 'vite'
import type { SiteEnvironment } from './types'
import { DEFAULT_CANONICAL_ORIGIN } from './config/sites'
import { DEFAULT_API_TIMEOUT_MS } from './config/api'
import { assertMxHostConfig, normalizeSiteEnvironment, parseMxHosts } from './utils/site'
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
assertMxHostConfig({ environment: siteEnv, mxAllowedHosts })

if (publicApiBase !== API_PROXY_PREFIX) {
  throw new Error(`[nuxt.config] public.apiBase must be "${API_PROXY_PREFIX}", got "${publicApiBase}"`)
}
if (!/^https?:\/\//.test(javaApiOrigin)) {
  throw new Error(`[nuxt.config] apiInternalBase must be an http(s) origin, got "${javaApiOrigin}"`)
}

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-01-01',

  // `nuxt dev` is a local preview of the migrated catalogue, product detail & blog.
  // Keep the base production defaults opt-in; explicit environment overrides still win.
  $development: {
    runtimeConfig: {
      productDetailAllowDynamicLookup: (process.env.NUXT_PRODUCT_DETAIL_ALLOW_DYNAMIC_LOOKUP ?? 'true') === 'true',
      blogAllowDynamicLookup: (process.env.NUXT_BLOG_ALLOW_DYNAMIC_LOOKUP ?? 'true') === 'true',
      public: {
        hybridHandoffEnabled: (process.env.NUXT_PUBLIC_HYBRID_HANDOFF_ENABLED ?? 'true') === 'true',
        catalogEnabled: (process.env.NUXT_PUBLIC_CATALOG_ENABLED ?? 'true') === 'true',
        productDetailEnabled: (process.env.NUXT_PUBLIC_PRODUCT_DETAIL_ENABLED ?? 'true') === 'true',
        blogEnabled: (process.env.NUXT_PUBLIC_BLOG_ENABLED ?? 'true') === 'true',
      }
    }
  },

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
    // 服务端私有：可控 SSR 500 测试路由开关（默认关闭，仅测试启动 Nitro 时通过 NUXT_SEO_TEST_ROUTES_ENABLED=true 开启）
    seoTestRoutesEnabled: process.env.NUXT_SEO_TEST_ROUTES_ENABLED === 'true',
    // 服务端私有：HYBRID-04B 商品详情 slug 清单 JSON 文件路径（不放入 public/HTML payload）
    productDetailSlugFile: process.env.NUXT_PRODUCT_DETAIL_SLUG_FILE || '',
    // 服务端私有：仅本地开发默认允许在未配清单文件时按 model 动态预览商品 slug；生产默认关闭
    productDetailAllowDynamicLookup: process.env.NUXT_PRODUCT_DETAIL_ALLOW_DYNAMIC_LOOKUP === 'true',
    // 服务端私有：HYBRID-05 资讯/博客 slug 清单 JSON 文件路径（不放入 public/HTML payload）
    blogSlugFile: process.env.NUXT_BLOG_SLUG_FILE || '',
    // 服务端私有：仅本地开发默认允许在未配清单文件时动态预览 /blog/<slug>；生产默认关闭
    blogAllowDynamicLookup: process.env.NUXT_BLOG_ALLOW_DYNAMIC_LOOKUP === 'true',
    public: {
      // 客户端公开：API 代理前缀（固定 /dev-api，开发由 devProxy、测试/生产由 Nginx 转发并剥离前缀）
      apiBase: publicApiBase,
      // 客户端请求默认超时时间（毫秒）
      apiTimeout: DEFAULT_API_TIMEOUT_MS,
      hybridHandoffEnabled: process.env.NUXT_PUBLIC_HYBRID_HANDOFF_ENABLED === 'true',
      catalogEnabled: process.env.NUXT_PUBLIC_CATALOG_ENABLED === 'true',
      catalogCategoryPaths: '[]',
      productDetailEnabled: process.env.NUXT_PUBLIC_PRODUCT_DETAIL_ENABLED === 'true',
      blogEnabled: process.env.NUXT_PUBLIC_BLOG_ENABLED === 'true',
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
    'vite:extendConfig': (config, { isServer }) => {
      // Vite 7 SSR 读取 environments.ssr.resolve.noExternal 控制外部化（优先于顶层 resolve.noExternal）：
      // 全部内联第三方依赖（含 pnpm 软链接路径），避免异步页面 chunk 残留 file://D:/... 绝对路径导入
      if (isServer) {
        const vite7Config = config as unknown as {
          ssr?: { noExternal?: boolean | (string | RegExp)[] }
          environments?: { ssr?: { resolve?: { noExternal?: boolean | (string | RegExp)[] } } }
        }
        if (vite7Config.ssr) vite7Config.ssr.noExternal = true
        if (vite7Config.environments?.ssr) {
          vite7Config.environments.ssr.resolve = {
            ...vite7Config.environments.ssr.resolve,
            noExternal: true
          }
        }
      }
      // 仅开发环境生效：/dev-api/xxx -> http://<java>/xxx（去掉 /dev-api 前缀，与 Nginx 一致）
      // 生产模式不注册该代理，由部署环境 Nginx 的 location /dev-api/ 承担同样的转发规则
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
    // 关闭 @vercel/nft 外部依赖追踪，内联所有 JS 依赖（含 file:// 绝对路径与 # 别名），
    // 避免 Windows + pnpm 下生成指向缓存/旧项目的 junction / 绝对路径，确保 .output 完全自包含。
    externals: {
      trace: false,
      // 函数 matcher 在 Nitro externals 中优先级（score=10000）高于默认 nodeModulesDirs 外部规则（score<=1100）
      inline: [(id: string) => !id.startsWith('node:')]
    }
  },

  // 构建
  build: {
    transpile: []
  }
})
