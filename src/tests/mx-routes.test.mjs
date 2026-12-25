import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { buildTsModules } from './helpers/build-ts.mjs'

const cacheDir = await buildTsModules()
const { cloneMxRoutes, assertResolvedMxRoutes, assertLegacyMxPagesRemoved } = await import(
  pathToFileURL(join(cacheDir, 'mx-routes.mjs')).href
)

const createMainRoutes = () => [
  { name: 'index', path: '/', file: '/repo/pages/index.vue', alias: ['/index'], children: [] },
  { name: 'about', path: '/about', file: '/repo/pages/about.vue', children: [] },
  {
    name: 'product',
    path: '/product',
    file: '/repo/pages/product.vue',
    children: [
      { name: 'product-id', path: ':id()', file: '/repo/pages/product/[id].vue', children: [] },
      {
        name: 'product-solutions',
        path: 'solutions',
        file: '/repo/pages/product/solutions.vue',
        children: [
          { name: 'product-solutions-slug', path: ':slug()', file: '/repo/pages/product/solutions/[slug].vue', children: [] }
        ]
      }
    ]
  },
  { name: 'catch-all', path: '/:pathMatch(.*)*', file: '/repo/pages/[...slug].vue', children: [] },
  { name: 'ssr-test', path: '/ssr-test', file: '/repo/pages/ssr-test.vue', children: [] }
]

const flatten = (routes, parent = '') => routes.flatMap((route) => {
  const fullPath = parent ? `${parent.replace(/\/+$/, '')}/${route.path.replace(/^\/+/, '')}` : route.path
  return [{ fullPath, route }, ...flatten(route.children || [], fullPath)]
})

test('路由克隆：静态页、动态参数、多级嵌套、catch-all 复用同一 file，name 加 mx- 前缀，子路由保持相对 path', () => {
  const main = createMainRoutes()
  const cloned = cloneMxRoutes(main)
  const entries = flatten(cloned)
  const byPath = new Map(entries.map((entry) => [entry.fullPath, entry.route]))

  assert.equal(cloned.length, main.length - 1, 'ssr-test must be excluded from MX cloning')
  assert.equal(byPath.get('/mx').name, 'mx-index')
  assert.deepEqual(byPath.get('/mx').alias, ['/mx/index'])
  assert.equal(byPath.get('/mx').file, '/repo/pages/index.vue')

  assert.equal(byPath.get('/mx/about').name, 'mx-about')
  assert.equal(byPath.get('/mx/about').file, '/repo/pages/about.vue')
  assert.equal('alias' in byPath.get('/mx/about'), false)

  assert.equal(byPath.get('/mx/product').name, 'mx-product')
  assert.equal(byPath.get('/mx/product/:id()').name, 'mx-product-id')
  assert.equal(byPath.get('/mx/product/:id()').file, '/repo/pages/product/[id].vue')
  assert.equal(byPath.get('/mx/product/:id()').path, ':id()')
  assert.equal(byPath.get('/mx/product/solutions/:slug()').name, 'mx-product-solutions-slug')
  assert.equal(byPath.get('/mx/product/solutions/:slug()').path, ':slug()')
  assert.equal(byPath.get('/mx/:pathMatch(.*)*').name, 'mx-catch-all')

  assertResolvedMxRoutes([...main, ...cloned])
})

test('pages:resolved 断言：缺少 MX 首页、重复 name/path、主站继承 MX alias、mx-mx- 双重前缀均抛错', () => {
  const main = createMainRoutes()
  const cloned = cloneMxRoutes(main)

  assert.throws(() => assertResolvedMxRoutes(main), /Missing main "\/" \(index\) or MX "\/mx"/)

  const duplicatedName = cloneMxRoutes(main)
  duplicatedName[1].name = 'mx-index'
  assert.throws(() => assertResolvedMxRoutes([...main, ...duplicatedName]), /Duplicate route name "mx-index"/)

  const duplicatedPath = cloneMxRoutes(main)
  duplicatedPath.push({ name: 'mx-dup', path: '/mx', file: '/repo/pages/other.vue' })
  assert.throws(() => assertResolvedMxRoutes([...main, ...duplicatedPath]), /Duplicate route path "\/mx"/)

  const leakedAlias = structuredClone(main)
  leakedAlias[1].alias = ['/mx/about']
  assert.throws(() => assertResolvedMxRoutes([...leakedAlias, ...cloneMxRoutes(main)]), /must not inherit MX alias "\/mx\/about"/)

  const mxHomeAliasLeak = structuredClone(main)
  mxHomeAliasLeak[0].alias = ['/index', '/mx/index']
  assert.throws(() => assertResolvedMxRoutes([...mxHomeAliasLeak, ...cloneMxRoutes(main)]), /Only mx-index may declare alias "\/mx\/index"/)

  const doublePrefix = structuredClone(main)
  doublePrefix[0].name = 'mx-index'
  assert.throws(() => cloneMxRoutes(doublePrefix), /must not start with reserved prefix "mx-"/)
})

test('pages/mx/ 目录强校验：残留 index.vue 或任意其他页面文件均列出清单并抛错', () => {
  const dir = mkdtempSync(join(tmpdir(), 'medwish-mx-pages-'))
  try {
    assertLegacyMxPagesRemoved(dir)
    mkdirSync(join(dir, 'pages', 'mx', 'product'), { recursive: true })
    writeFileSync(join(dir, 'pages', 'mx', 'index.vue'), '<template />')
    writeFileSync(join(dir, 'pages', 'mx', 'product', '[id].vue'), '<template />')
    assert.throws(
      () => assertLegacyMxPagesRemoved(dir),
      (err) => err.message.includes('pages/mx/index.vue') && err.message.includes('pages/mx/product/[id].vue')
    )
    rmSync(join(dir, 'pages', 'mx'), { recursive: true, force: true })
    mkdirSync(join(dir, 'pages'), { recursive: true })
    assert.doesNotThrow(() => assertLegacyMxPagesRemoved(dir))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
