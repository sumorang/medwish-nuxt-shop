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
    'mailto:support@medwish.com',
    'tel:+5215500000000',
    'javascript:void(0)'
  ]) {
    assert.equal(resolveSitePath('', url), url)
    assert.equal(resolveSitePath('/mx', url), url)
  }
})
