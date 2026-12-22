import { mkdirSync, writeFileSync } from 'node:fs'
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

  // Pinia store：同样用 esbuild 打包（pinia 标记 external，~ 别名解析到项目根目录）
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
