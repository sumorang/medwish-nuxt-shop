import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { buildTsModules } from './helpers/build-ts.mjs'

const rootDir = resolve(import.meta.dirname, '..')
const serverEntry = resolve(rootDir, '.output', 'server', 'index.mjs')

if (!existsSync(serverEntry)) {
  console.error('[test:site] Missing .output/server/index.mjs. Please run `pnpm build` first.')
  process.exit(1)
}

console.log('[test:site] 1/2 Building pure TS modules with esbuild (no extra dependencies)...')
await buildTsModules()

console.log('[test:site] 2/2 Running persistent unit + production Nitro lifecycle tests...')
const result = spawnSync(process.execPath, [
  '--test',
  // 各生命周期/浏览器测试均需独占 127.0.0.1:80 本地 Host 代理，串行执行避免端口争用
  '--test-concurrency=1',
  'tests/site-utils.test.mjs',
  'tests/site-path.test.mjs',
  'tests/b1-shop-navigation.test.mjs',
  'tests/b1-shop-layout.test.mjs',
  'tests/b1-shop-review-fixes.test.mjs',
  'tests/b1-policy-pages.test.mjs',
  'tests/b1-certifications-level-rules.test.mjs',
  'tests/b1-about-contact.test.mjs',
  'tests/mx-routes.test.mjs',
  'tests/output-isolation.test.mjs',
  'tests/nitro-lifecycle.test.mjs',
  'tests/site-runtime.test.mjs',
  'tests/seo-head.test.mjs',
  'tests/seo-concurrency.test.mjs',
  'tests/seo-spa.test.mjs',
  'tests/b1-category-navigation.test.mjs',
  'tests/b1-category-images.test.mjs',
  'tests/b1-currency.test.mjs',
  'tests/b1-google-translate.test.mjs',
  'tests/b1-category-currency-browser.test.mjs',
  'tests/b1-static-routes.test.mjs',
  'tests/b1-ssr-isolation.test.mjs',
  'tests/b1-unmigrated-entries.test.mjs',
  'tests/b2-home-above-fold.test.mjs',
  'tests/b2-home-content.test.mjs',
  'tests/hybrid-routing.test.mjs',
  'tests/hybrid-handoff.test.mjs',
  'tests/catalog-list.test.mjs',
  'tests/product-detail.test.mjs'
], {
  cwd: rootDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    // 强制测试进程不继承外部已设置的 MX_HOSTS，由 Nitro 生命周期测试自行在启动时注入
    NUXT_MX_HOSTS: '',
    NUXT_MX_ALLOWED_HOSTS: ''
  }
})

process.exit(result.status ?? 1)
