/**
 * M3.4.1 独立验收 - A. MX Host 配置冲突防护（纯函数级独立测试）
 * 不依赖开发方测试用例，直接基于 utils/site.ts 真实源码（esbuild 打包）验证。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildTsModules } from '../../tests/helpers/build-ts.mjs'

const outDir = await buildTsModules()
const site = await import(new URL(`file://${outDir}/site.mjs`).href)
const { assertMxHostConfig, parseMxHosts, normalizeHost } = site

const MAIN_PROD = ['www.medwish.com', 'medwish.com']
const MAIN_STAGING = ['staging.medwish.com']
const MAIN_DEV = ['localhost', '127.0.0.1', '[::1]']

// ---------- parseMxHosts 格式校验 ----------
test('A1 拒绝带协议的 URL（http://）', () => {
  assert.throws(() => parseMxHosts('http://mx.example.com'), /must be a hostname, not a URL/)
})
test('A2 拒绝带协议的 URL（https://）', () => {
  assert.throws(() => parseMxHosts('https://mx.example.com'), /must be a hostname, not a URL/)
})
test('A3 拒绝带路径的字符串', () => {
  assert.throws(() => parseMxHosts('mx.example.com/path'), /must be a hostname, not a URL/)
  assert.throws(() => parseMxHosts('mx.example.com\\path'), /must be a hostname, not a URL/)
})
test('A4 拒绝非字符串 JSON 项', () => {
  assert.throws(() => parseMxHosts('[123]'), /expected string/)
  assert.throws(() => parseMxHosts('[{"host":"mx.example.com"}]'), /expected string/)
})
test('A5 拒绝非法 JSON', () => {
  assert.throws(() => parseMxHosts('{bad json'), /Invalid NUXT_MX_HOSTS JSON/)
  assert.throws(() => parseMxHosts('{"a":1}'), /expected a JSON array/)
})
test('A6 端口与尾部点与大小写被规范化（解析层不报错）', () => {
  assert.deepEqual(parseMxHosts('MX.Example.COM:8443'), ['mx.example.com'])
  assert.deepEqual(parseMxHosts('mx.example.com.'), ['mx.example.com'])
  assert.deepEqual(parseMxHosts(' mx-a.example.com , mx-b.example.com '), ['mx-a.example.com', 'mx-b.example.com'])
})
test('A7 空配置返回空数组（未启用 MX 独立域名）', () => {
  assert.deepEqual(parseMxHosts(''), [])
  assert.deepEqual(parseMxHosts(null), [])
  assert.deepEqual(parseMxHosts(undefined), [])
  assert.deepEqual(parseMxHosts('   '), [])
})
test('A8 空白条目被忽略', () => {
  assert.deepEqual(parseMxHosts(',,'), [])
  assert.deepEqual(parseMxHosts('mx.example.com,,'), ['mx.example.com'])
})

// ---------- normalizeHost 边界 ----------
test('A9 normalizeHost 边界', () => {
  assert.equal(normalizeHost('WWW.Medwish.COM.'), 'www.medwish.com')
  assert.equal(normalizeHost('www.medwish.com:443'), 'www.medwish.com')
  assert.equal(normalizeHost('[::1]:3000'), '[::1]')
  assert.equal(normalizeHost(''), '')
  assert.equal(normalizeHost(undefined), '')
  assert.equal(normalizeHost('   '), '')
})

// ---------- assertMxHostConfig：空配置 ----------
test('A10 空 MX Host 三种环境均通过（/mx 子路径模式）', () => {
  for (const environment of ['dev', 'staging', 'prod']) {
    assert.doesNotThrow(() => assertMxHostConfig({ environment, mxAllowedHosts: [] }))
  }
})

// ---------- 冲突：规范化后等价 ----------
test('A11 精确冲突（prod 主站）被拒绝', () => {
  assert.throws(
    () => assertMxHostConfig({ environment: 'prod', mainAllowedHosts: MAIN_PROD, mxAllowedHosts: ['www.medwish.com'] }),
    /conflicts with main site allowed hosts/
  )
  assert.throws(
    () => assertMxHostConfig({ environment: 'prod', mainAllowedHosts: MAIN_PROD, mxAllowedHosts: ['medwish.com'] }),
    /conflicts/
  )
})
test('A12 大小写差异冲突被拒绝', () => {
  assert.throws(
    () => assertMxHostConfig({ environment: 'prod', mainAllowedHosts: MAIN_PROD, mxAllowedHosts: ['WWW.MEDWISH.COM'] }),
    /conflicts/
  )
})
test('A13 带端口冲突被拒绝', () => {
  assert.throws(
    () => assertMxHostConfig({ environment: 'prod', mainAllowedHosts: MAIN_PROD, mxAllowedHosts: ['www.medwish.com:8080'] }),
    /conflicts/
  )
})
test('A14 尾部点冲突被拒绝', () => {
  assert.throws(
    () => assertMxHostConfig({ environment: 'prod', mainAllowedHosts: MAIN_PROD, mxAllowedHosts: ['www.medwish.com.'] }),
    /conflicts/
  )
})
test('A15 staging 环境冲突被拒绝（对 staging 主站白名单）', () => {
  assert.throws(
    () => assertMxHostConfig({ environment: 'staging', mainAllowedHosts: MAIN_STAGING, mxAllowedHosts: ['staging.medwish.com'] }),
    /conflicts/
  )
})
test('A16 dev 环境冲突被拒绝（localhost）', () => {
  assert.throws(
    () => assertMxHostConfig({ environment: 'dev', mainAllowedHosts: MAIN_DEV, mxAllowedHosts: ['LOCALHOST'] }),
    /conflicts/
  )
  assert.throws(
    () => assertMxHostConfig({ environment: 'dev', mainAllowedHosts: MAIN_DEV, mxAllowedHosts: ['127.0.0.1'] }),
    /conflicts/
  )
  assert.throws(
    () => assertMxHostConfig({ environment: 'dev', mainAllowedHosts: MAIN_DEV, mxAllowedHosts: ['[::1]'] }),
    /conflicts/
  )
})

// ---------- 通配符 ----------
test('A17 通配符 *.medwish.com 覆盖主站 www.medwish.com 被拒绝', () => {
  assert.throws(
    () => assertMxHostConfig({ environment: 'prod', mainAllowedHosts: MAIN_PROD, mxAllowedHosts: ['*.medwish.com'] }),
    /conflicts/
  )
})
test('A18 通配符 * 全域覆盖被拒绝', () => {
  assert.throws(
    () => assertMxHostConfig({ environment: 'prod', mainAllowedHosts: MAIN_PROD, mxAllowedHosts: ['*'] }),
    /conflicts/
  )
})
test('A19 反向通配符：主站白名单为通配符时 MX 精确域命中也被拒绝', () => {
  assert.throws(
    () => assertMxHostConfig({ environment: 'prod', mainAllowedHosts: ['*.medwish.com'], mxAllowedHosts: ['www.medwish.com'] }),
    /conflicts/
  )
})
test('A20 不重叠通配符 *.mx.medwish.com 允许（边界：是否过严）', () => {
  // *.medwish.com 的裸域 medwish.com 不在通配符覆盖内，但 *.mx.medwish.com 不覆盖 www.medwish.com
  assert.doesNotThrow(() =>
    assertMxHostConfig({ environment: 'prod', mainAllowedHosts: MAIN_PROD, mxAllowedHosts: ['*.mx.medwish.com'] })
  )
})
test('A20b 通配符 *medwish.com（无点）边界行为记录', () => {
  // 记录实际行为，不做价值判断
  let threw = false
  try {
    assertMxHostConfig({ environment: 'prod', mainAllowedHosts: MAIN_PROD, mxAllowedHosts: ['*medwish.com'] })
  } catch { threw = true }
  console.log(`  [记录] *medwish.com 对 www.medwish.com 是否判冲突: ${threw}`)
})

// ---------- dev 环境限制 ----------
test('A21 dev 环境仅允许 localhost/*.localhost/*.test', () => {
  assert.doesNotThrow(() => assertMxHostConfig({ environment: 'dev', mainAllowedHosts: MAIN_DEV, mxAllowedHosts: ['mx.localhost'] }))
  assert.doesNotThrow(() => assertMxHostConfig({ environment: 'dev', mainAllowedHosts: MAIN_DEV, mxAllowedHosts: ['mx.test'] }))
  assert.throws(
    () => assertMxHostConfig({ environment: 'dev', mainAllowedHosts: MAIN_DEV, mxAllowedHosts: ['mx.medwish.com'] }),
    /only allows localhost/
  )
})
test('A22 staging/prod 允许合法独立域名', () => {
  assert.doesNotThrow(() => assertMxHostConfig({ environment: 'staging', mainAllowedHosts: MAIN_STAGING, mxAllowedHosts: ['mx-staging.medwish.com'] }))
  assert.doesNotThrow(() => assertMxHostConfig({ environment: 'prod', mainAllowedHosts: MAIN_PROD, mxAllowedHosts: ['mx.medwish.com'] }))
  assert.doesNotThrow(() => assertMxHostConfig({ environment: 'prod', mainAllowedHosts: MAIN_PROD, mxAllowedHosts: ['medwish.mx'] }))
})

// ---------- 默认主站白名单（不传 mainAllowedHosts） ----------
test('A23 省略 mainAllowedHosts 时使用主站全环境默认白名单，dev 注入 www.medwish.com 被判冲突', () => {
  // dev 环境会先触发 dev 限制，这里验证 staging 下默认值生效
  assert.throws(
    () => assertMxHostConfig({ environment: 'staging', mxAllowedHosts: ['www.medwish.com'] }),
    /conflicts/
  )
  assert.throws(
    () => assertMxHostConfig({ environment: 'prod', mxAllowedHosts: ['staging.medwish.com'] }),
    /conflicts/
  )
})

// ---------- 错误信息质量 ----------
test('A24 冲突错误信息包含冲突域名与环境', () => {
  try {
    assertMxHostConfig({ environment: 'prod', mainAllowedHosts: MAIN_PROD, mxAllowedHosts: ['www.medwish.com'] })
    assert.fail('should throw')
  } catch (e) {
    assert.match(e.message, /www\.medwish\.com/)
    assert.match(e.message, /prod/)
  }
})
