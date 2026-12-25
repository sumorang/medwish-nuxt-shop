import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const outDir = join(rootDir, 'node_modules', '.cache', 'medwish-tests')

/**
 * 使用项目已有 esbuild 将纯 TS 模块（site / sites / mx-routes / resolveSitePath）打包到 node_modules/.cache，
 * 供 node --test 直接 import 执行真实源码单测，无需新增任何测试依赖。
 */
export const buildTsModules = async () => {
  mkdirSync(outDir, { recursive: true })
  const shared = {
    bundle: true,
    write: false,
    platform: 'node',
    format: 'esm',
    target: 'node20',
    logLevel: 'silent'
  }

  for (const [entry, outName] of [
    ['stores/app.ts', 'stores/app.mjs'],
    ['utils/site.ts', 'site.mjs'],
    ['config/sites.ts', 'sites.mjs'],
    ['config/mx-routes.ts', 'mx-routes.mjs'],
    ['config/shop-links.ts', 'shop-links.mjs'],
    ['utils/rem.ts', 'rem.mjs'],
    ['utils/shop-navigation.ts', 'shop-navigation.mjs'],
    ['utils/shop-deferred.ts', 'shop-deferred.mjs'],
    ['config/static-pages-seo.ts', 'static-pages-seo.mjs']
  ]) {
    const result = await build({
      ...shared,
      entryPoints: [resolve(rootDir, entry)],
      plugins: [{
        name: 'stub-nuxt-app',
        setup(builder) {
          builder.onResolve({ filter: /^#app$/ }, () => ({ path: 'nuxt-app-stub', namespace: 'stub' }))
          builder.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
            contents: 'export const useRequestEvent = () => undefined; export const useState = () => ({ value: null });',
            loader: 'js'
          }))
        }
      }]
    })
    mkdirSync(dirname(join(outDir, outName)), { recursive: true })
    writeFileSync(join(outDir, outName), result.outputFiles[0].text, 'utf8')
  }

  // B1.5 分类 / 文章 / 汇率 API：桩掉 #app，~ 别名走 sites.mjs（避免 pinia 二次打包）
  for (const [entry, outName] of [
    ['api/shop/category.ts', 'api/shop/category.mjs'],
    ['api/shop/article.ts', 'api/shop/article.mjs'],
    ['api/shop/exchange.ts', 'api/shop/exchange.mjs'],
    ['utils/price.ts', 'utils/price.mjs']
  ]) {
    const result = await build({
      ...shared,
      entryPoints: [resolve(rootDir, entry)],
      external: ['pinia'],
      plugins: [{
        name: 'resolve-tilde-alias',
        setup(builder) {
          builder.onResolve({ filter: /^#app$/ }, () => ({ path: 'nuxt-app-stub', namespace: 'stub' }))
          builder.onResolve({ filter: /^~\/config\/sites$/ }, () => ({ path: join(outDir, 'sites.mjs') }))
          builder.onResolve({ filter: /^~\// }, async (args) => {
            const resolved = await builder.resolve(args.path.slice(2), { kind: 'import-statement', resolveDir: rootDir })
            return { path: resolved.path }
          })
        }
      }]
    })
    mkdirSync(dirname(join(outDir, outName)), { recursive: true })
    writeFileSync(join(outDir, outName), result.outputFiles[0].text, 'utf8')
  }

  // Pinia store：先于 shop-categories 打包（shop-categories 依赖 app-store.mjs，避免冷缓存首次构失败）
  const storeResult = await build({
    ...shared,
    entryPoints: [resolve(rootDir, 'stores/app.ts')],
    external: ['pinia'],
    plugins: [{
      name: 'resolve-tilde-alias',
      setup(builder) {
        builder.onResolve({ filter: /^~\/config\/sites$/ }, () => ({ path: join(outDir, 'sites.mjs') }))
        builder.onResolve({ filter: /^~\// }, async (args) => {
          const resolved = await builder.resolve(args.path.slice(2), { kind: 'import-statement', resolveDir: rootDir })
          return { path: resolved.path }
        })
      }
    }]
  })
  writeFileSync(join(outDir, 'app-store.mjs'), storeResult.outputFiles[0].text, 'utf8')

  // B1.5 分类/文章 Composable（第二轮修正：异步竞争测试直接驱动生产缓存与竞争防护逻辑）。
  // 生产代码依赖 Nuxt 自动导入（#app 的 useNuxtApp/useSite、vue 的 computed）；
  // 测试构建将 ~/stores/app 解析到真实 pinia store（useAppStore 保持生产路径），
  // #app/vue/api 桩为占位（不声明任何符号，避免与真实导入冲突/被 tree-shake），
  // 并通过 onLoad 把生产源码中的 hook 调用重写为 globalThis.__useShopCategoriesTestHooks
  // 上的可注入实现，从根本上避免 esbuild tree-shaking 丢失桩符号。
  const EMPTY_STUB = 'export {};'
  const rewriteHookCalls = (code) => code
    .replace(/__mc_site\b/g, 'globalThis.__useShopCategoriesTestHooks.site')
    .replace(/__mc_nuxt\b/g, 'globalThis.__useShopCategoriesTestHooks.nuxtApp')
    .replace(/__mc_app\b/g, 'globalThis.__useShopCategoriesTestHooks.appStore')
    .replace(/__mc_fetch_nav\b/g, 'globalThis.__useShopCategoriesTestHooks.fetchCategoryTree')
    .replace(/__mc_fetch_art\b/g, 'globalThis.__useShopCategoriesTestHooks.fetchArticleCategoryTree')
    .replace(/__mc_computed\b/g, 'globalThis.__useShopCategoriesTestHooks.computed')
  const shopCategoriesResult = await build({
    ...shared,
    entryPoints: [resolve(rootDir, 'composables/useShopCategories.ts')],
    external: ['pinia'],
    plugins: [{
      name: 'stub-nuxt-shop-categories',
      setup(builder) {
        builder.onResolve({ filter: /^#app$/ }, () => ({ path: 'shop-categories-stub', namespace: 'stub' }))
        builder.onResolve({ filter: /^vue$/ }, () => ({ path: 'shop-categories-stub', namespace: 'stub' }))
        builder.onResolve({ filter: /^~\/stores\/app$/ }, () => ({ path: join(outDir, 'app-store.mjs') }))
        builder.onResolve({ filter: /^~\/api\/shop\/(category|article)$/ }, () => ({ path: 'shop-categories-stub', namespace: 'stub' }))
        builder.onResolve({ filter: /^(~\/types)/ }, () => ({ path: 'shop-categories-stub', namespace: 'stub' }))
        builder.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
          contents: EMPTY_STUB,
          loader: 'js'
        }))
        builder.onLoad({ filter: /useShopCategories\.ts$/ }, (args) => {
          let code = readFileSync(args.path, 'utf8')
          // 把 hook 调用替换为全局注入点（测试通过 globalThis.__useShopCategoriesTestHooks 提供实现）
          code = code
            .replace(/useSite\(\)/g, '__mc_site')
            .replace(/useNuxtApp\(\)/g, '__mc_nuxt')
            .replace(/useAppStore\(\)/g, '__mc_app')
            .replace(/fetchCategoryTree\(/g, '__mc_fetch_nav(')
            .replace(/fetchArticleCategoryTree\(/g, '__mc_fetch_art(')
            .replace(/\bcomputed\(/g, '__mc_computed(')
          return { contents: rewriteHookCalls(code), loader: 'ts' }
        })
      }
    }]
  })
  writeFileSync(join(outDir, 'shop-categories.mjs'), shopCategoriesResult.outputFiles[0].text, 'utf8')

  // B1.5 Google Translate 核心（可注入 DOM/时钟）：桩掉 #app 与 ~/types 导入即可单测真实实现
  const gtCoreResult = await build({
    ...shared,
    entryPoints: [resolve(rootDir, 'utils/google-translate-core.ts')],
    plugins: [{
      name: 'stub-nuxt-gt-core',
      setup(builder) {
        builder.onResolve({ filter: /^#app$/ }, () => ({ path: 'nuxt-app-stub', namespace: 'stub' }))
        builder.onResolve({ filter: /^~\// }, async (args) => {
          if (args.path === '~/types/shop') return { path: 'shop-types-stub', namespace: 'stub' }
          const resolved = await builder.resolve(args.path.slice(2), { kind: 'import-statement', resolveDir: rootDir })
          return { path: resolved.path }
        })
        builder.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
          contents: 'export const useRequestEvent = () => undefined; export const useState = () => ({ value: null }); export type Gglang = string;',
          loader: 'js'
        }))
      }
    }]
  })
  writeFileSync(join(outDir, 'google-translate-core.mjs'), gtCoreResult.outputFiles[0].text, 'utf8')

  // Contact Us 表单校验/载荷构造函数（纯函数，桩掉 Nuxt/Vue 自动导入即可直接单测）
  const contactResult = await build({
    ...shared,
    entryPoints: [resolve(rootDir, 'composables/useStaticContact.ts')],
    plugins: [{
      name: 'stub-nuxt-contact',
      setup(builder) {
        builder.onResolve({ filter: /^#app$/ }, () => ({ path: 'nuxt-app-stub', namespace: 'stub' }))
        builder.onResolve({ filter: /^vue$/ }, () => ({ path: 'vue-stub', namespace: 'stub' }))
        builder.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
          contents: 'export const useNuxtApp = () => ({}); export const ref = (v) => ({ value: v });',
          loader: 'js'
        }))
      }
    }]
  })
  writeFileSync(join(outDir, 'static-contact.mjs'), contactResult.outputFiles[0].text, 'utf8')

  // resolveSitePath 在 composables/useSitePath.ts 中：将 #app 替换为轻量桩，避免测试环境加载完整 Nuxt 运行时
  const sitePathResult = await build({
    ...shared,
    stdin: {
      contents: `export { resolveSitePath } from ${JSON.stringify(resolve(rootDir, 'composables/useSitePath.ts').replace(/\\/g, '/'))}`,
      resolveDir: rootDir,
      loader: 'ts'
    },
    plugins: [{
      name: 'stub-nuxt-app',
      setup(builder) {
        builder.onResolve({ filter: /^#app$/ }, () => ({ path: 'nuxt-app-stub', namespace: 'stub' }))
        builder.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
          contents: 'export const useRequestEvent = () => undefined; export const useState = () => ({ value: null });',
          loader: 'js'
        }))
      }
    }]
  })
  writeFileSync(join(outDir, 'site-path.mjs'), sitePathResult.outputFiles[0].text, 'utf8')

  const dialogStoreResult = await build({
    ...shared,
    entryPoints: [resolve(rootDir, 'stores/dialog.ts')],
    external: ['pinia'],
    plugins: [{
      name: 'resolve-tilde-alias',
      setup(builder) {
        builder.onResolve({ filter: /^~\// }, async (args) => {
          const resolved = await builder.resolve(args.path.slice(2), { kind: 'import-statement', resolveDir: rootDir })
          return { path: resolved.path }
        })
      }
    }]
  })
  writeFileSync(join(outDir, 'dialog-store.mjs'), dialogStoreResult.outputFiles[0].text, 'utf8')
  return outDir
}
