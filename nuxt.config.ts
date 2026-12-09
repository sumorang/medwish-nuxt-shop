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

  // 运行时配置
  runtimeConfig: {
    // 服务端私有：Java 后端内网地址（不暴露到浏览器）
    apiInternalBase: process.env.NUXT_API_INTERNAL_BASE || 'http://127.0.0.1:8080',
    public: {
      // 客户端公开：API 代理路径
      apiBase: process.env.NUXT_PUBLIC_API_BASE || '/prod-api',
      // 站点正式域名（Canonical 用，不信任请求 Host）
      siteOrigin: process.env.NUXT_PUBLIC_SITE_ORIGIN || 'https://www.medwish.com',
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
