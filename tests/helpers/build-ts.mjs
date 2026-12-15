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
    ['utils/site.ts', 'site.mjs'],
    ['config/sites.ts', 'sites.mjs'],
    ['config/mx-routes.ts', 'mx-routes.mjs']
  ]) {
    const result = await build({ ...shared, entryPoints: [resolve(rootDir, entry)] })
    writeFileSync(join(outDir, outName), result.outputFiles[0].text, 'utf8')
  }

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
  return outDir
}
