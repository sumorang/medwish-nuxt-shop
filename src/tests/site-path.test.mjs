import test from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { buildTsModules } from './helpers/build-ts.mjs'

const cacheDir = await buildTsModules()
const { resolveSitePath } = await import(pathToFileURL(join(cacheDir, 'site-path.mjs')).href)

test('resolveSitePath: 根路径与空路径', () => {
  for (const input of ['', '/', '   ']) {
    assert.equal(resolveSitePath('', input), '/')
    assert.equal(resolveSitePath('/mx', input), '/mx/')
  }
})

test('resolveSitePath: 内页自动补 /mx、去尾斜杠、保留 query 与 hash', () => {
  assert.equal(resolveSitePath('', '/product/123?spec=1#detail'), '/product/123?spec=1#detail')
  assert.equal(resolveSitePath('/mx', '/product/123?spec=1#detail'), '/mx/product/123?spec=1#detail')
  assert.equal(resolveSitePath('/mx', '/product/123/'), '/mx/product/123')
  assert.equal(resolveSitePath('', '/product/123/'), '/product/123')
  assert.equal(resolveSitePath('/mx', 'product/123'), '/mx/product/123')
})

test('resolveSitePath: 防重复添加 /mx，MX 子路径根地址统一为 /mx/，且 /mxshop 相似前缀不误判', () => {
  assert.equal(resolveSitePath('/mx', '/mx'), '/mx/')
  assert.equal(resolveSitePath('/mx', '/mx/'), '/mx/')
  assert.equal(resolveSitePath('/mx', '/mx?utm_source=a'), '/mx/?utm_source=a')
  assert.equal(resolveSitePath('/mx', '/mx/product/1?a=2'), '/mx/product/1?a=2')
  assert.equal(resolveSitePath('/mx', '/mxshop'), '/mx/mxshop')
  assert.equal(resolveSitePath('', '/mxshop'), '/mxshop')
})

test('resolveSitePath: query-only 定位到站点根路径（不保留当前页面路径）', () => {
  assert.equal(resolveSitePath('', '?id=8'), '/?id=8')
  assert.equal(resolveSitePath('/mx', '?id=8'), '/mx/?id=8')
  assert.equal(resolveSitePath('/mx', '?id=8#spec'), '/mx/?id=8#spec')
})

test('resolveSitePath: 纯 hash 原样保留当前页锚点', () => {
  assert.equal(resolveSitePath('', '#spec'), '#spec')
  assert.equal(resolveSitePath('/mx', '#spec'), '#spec')
})

test('resolveSitePath: 外部 URL 与协议链接不添加 /mx', () => {
  for (const url of [
    'https://example.com/product/1?x=1#top',
    'http://example.com/',
    '//cdn.example.com/a.js',
    '//www.medwish.com/a',
    'mailto:support@medwish.com',
    'tel:+5215500000000',
    'javascript:void(0)'
  ]) {
    assert.equal(resolveSitePath('', url), url)
    assert.equal(resolveSitePath('/mx', url), url)
  }
})

test('resolveSitePath: F3 //mx 歧义输入归一化为站内 MX 路径，且输出不得以 // 开头', () => {
  const cases = [
    ['//mx/', '/mx/'],
    ['//mx', '/mx/'],
    ['//mx/product', '/mx/product'],
    ['//mx/?a=1', '/mx/?a=1']
  ]
  for (const basePath of ['', '/mx']) {
    for (const [input, expected] of cases) {
      const result = resolveSitePath(basePath, input)
      assert.equal(result, expected, `base=${basePath || '(main)'} input=${input}`)
      assert.ok(!result.startsWith('//'), `base=${basePath || '(main)'} input=${input} must not return protocol-relative URL`)
    }
  }
})

test('resolveSitePath: F3 双斜杠相似前缀与显式协议边界不误判', () => {
  assert.equal(resolveSitePath('', '//mxshop'), '//mxshop')
  assert.equal(resolveSitePath('/mx', '//mxshop'), '//mxshop')
  assert.equal(resolveSitePath('', '//mxshop/product'), '//mxshop/product')
  assert.equal(resolveSitePath('/mx', '//mxshop/product'), '//mxshop/product')
  assert.equal(resolveSitePath('', '//MX/product'), '//MX/product')
  assert.equal(resolveSitePath('/mx', '//MX/product'), '//MX/product')
  assert.equal(resolveSitePath('', 'https://mx/product'), 'https://mx/product')
  assert.equal(resolveSitePath('/mx', 'https://mx/product'), 'https://mx/product')
  assert.equal(resolveSitePath('', '//mx/product#spec'), '/mx/product#spec')
  assert.equal(resolveSitePath('/mx', '//mx?utm_source=a'), '/mx/?utm_source=a')
})

test('resolveSitePath: 主站与 MX 子路径下 /mx、/mx/、/mx/product、/product、product 输出幂等', () => {
  for (const input of ['/mx', '/mx/', '//mx', '//mx/']) {
    assert.equal(resolveSitePath('', input), '/mx/')
    assert.equal(resolveSitePath('/mx', input), '/mx/')
  }
  for (const input of ['/mx/product', '//mx/product']) {
    assert.equal(resolveSitePath('', input), '/mx/product')
    assert.equal(resolveSitePath('/mx', input), '/mx/product')
  }
  assert.equal(resolveSitePath('', '/product'), '/product')
  assert.equal(resolveSitePath('', 'product'), '/product')
  assert.equal(resolveSitePath('/mx', '/product'), '/mx/product')
  assert.equal(resolveSitePath('/mx', 'product'), '/mx/product')
})
