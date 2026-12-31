import assert from 'node:assert/strict'
import test from 'node:test'
import {
  EXCHANGE_RATE_URL,
  fetchLatestExchangeRate
} from '../node_modules/.cache/medwish-tests/api/shop/exchange.mjs'
import { useAppStore } from '../node_modules/.cache/medwish-tests/app-store.mjs'
import {
  CURRENCY_COOKIE_PATH,
  CURRENCY_SIGN,
  FALLBACK_CURRENCY_RATES,
  SITE_CURRENCY_COOKIE,
  SITE_CURRENCY_DEFAULT,
  convertPrice,
  formatPrice,
  formatThousandSeparator,
  readCookieValueSafely,
  resolveSiteCurrency
} from '../node_modules/.cache/medwish-tests/utils/price.mjs'

const freshPinia = async () => {
  const { createPinia, setActivePinia } = await import('pinia')
  setActivePinia(createPinia())
  return useAppStore()
}

test('B1.5 站点币种 Cookie 规则：名称独立且 path 为 /', () => {
  assert.equal(SITE_CURRENCY_COOKIE.main, 'mw_currency_main')
  assert.equal(SITE_CURRENCY_COOKIE.mx, 'mw_currency_mx')
  assert.equal(CURRENCY_COOKIE_PATH, '/')
  assert.equal(SITE_CURRENCY_DEFAULT.main, 'USD')
  assert.equal(SITE_CURRENCY_DEFAULT.mx, 'MXN')
  assert.deepEqual(FALLBACK_CURRENCY_RATES, { USD: 1, MXN: 20 })
})

test('B1.5 resolveSiteCurrency：合法 Cookie 优先，非法/缺失回退站点默认', () => {
  assert.equal(resolveSiteCurrency('main', 'MXN'), 'MXN')
  assert.equal(resolveSiteCurrency('main', 'USD'), 'USD')
  assert.equal(resolveSiteCurrency('main', undefined), 'USD')
  assert.equal(resolveSiteCurrency('main', ''), 'USD')
  assert.equal(resolveSiteCurrency('main', 'EUR'), 'USD')
  assert.equal(resolveSiteCurrency('mx', 'MXN'), 'MXN')
  assert.equal(resolveSiteCurrency('mx', undefined), 'MXN')
  assert.equal(resolveSiteCurrency('mx', 'EUR'), 'MXN')
})

test('B1.5 修正：Cookie 非法编码安全解码（不完整百分号等），绝不抛异常，回退站点默认', () => {
  // 合法编码
  assert.equal(readCookieValueSafely('mw_currency_main=MXN', 'mw_currency_main'), 'MXN')
  assert.equal(readCookieValueSafely('other=1; mw_currency_mx=USD; x=2', 'mw_currency_mx'), 'USD')
  assert.equal(readCookieValueSafely('mw_currency_main=%4D%58%4E', 'mw_currency_main'), 'MXN')
  // 缺失
  assert.equal(readCookieValueSafely('other=1', 'mw_currency_main'), null)
  assert.equal(readCookieValueSafely('', 'mw_currency_main'), null)
  assert.equal(readCookieValueSafely(undefined, 'mw_currency_main'), null)
  assert.equal(readCookieValueSafely(null, 'mw_currency_main'), null)
  // 非法百分号编码：绝不 throw，一律回退 null → 站点默认币种
  for (const bad of ['%', '%2', '%ZZ', '%E4%B8%AD%', 'MXN%', 'm%']) {
    const header = `mw_currency_main=${bad}`
    let value = 'UNSET'
    assert.doesNotThrow(() => {
      value = readCookieValueSafely(header, 'mw_currency_main')
    }, `非法编码 ${bad} 不得抛异常`)
    assert.equal(value, null, `非法编码 ${bad} 回退 null`)
    assert.equal(resolveSiteCurrency('main', value), 'USD', `非法编码 ${bad} 回退 Main 默认 USD`)
    assert.equal(resolveSiteCurrency('mx', value), 'MXN', `非法编码回退 MX 默认 MXN`)
  }
  // 相邻 Cookie 的非法编码不影响目标 Cookie 读取
  assert.equal(
    readCookieValueSafely('googtrans=%; mw_currency_main=MXN', 'mw_currency_main'),
    'MXN',
    '其他 Cookie 非法编码不影响目标 Cookie'
  )
})

test('B1.5 Store 币种内存语义：站点默认 USD/MXN，切换与站点重置', async () => {
  const store = await freshPinia()

  store.ensureCurrencyForSite('main')
  assert.equal(store.currency, 'USD')
  assert.equal(store.currencyInitializedForSite, 'main')

  // 用户切换币种：更新内存（Cookie 写入由 useSiteCurrency 协调，Store 保持 SSR 安全）
  store.changeCurrency('MXN')
  assert.equal(store.currency, 'MXN')

  // 切换站点：重置为新站点币种
  store.ensureCurrencyForSite('mx')
  assert.equal(store.currency, 'MXN')

  store.changeCurrency('USD')
  store.ensureCurrencyForSite('main')
  assert.equal(store.currency, 'USD')
})

test('B1.5 Store 币种 SSR 隔离：并发双实例互不读取对方币种', async () => {
  const { createPinia, setActivePinia } = await import('pinia')

  const piniaMain = createPinia()
  setActivePinia(piniaMain)
  const storeMain = useAppStore()
  storeMain.ensureCurrencyForSite('main', 'MXN')

  const piniaMx = createPinia()
  setActivePinia(piniaMx)
  const storeMx = useAppStore()
  storeMx.ensureCurrencyForSite('mx', 'USD')

  setActivePinia(piniaMain)
  assert.equal(useAppStore().currency, 'MXN')
  setActivePinia(piniaMx)
  assert.equal(useAppStore().currency, 'USD')
})

test('B1.5 汇率接口：路径 / 参数 / 非数字与失败返回 null', async () => {
  assert.equal(EXCHANGE_RATE_URL, '/shop/pm/rates/getLatest')

  const calls = []
  const rate = await fetchLatestExchangeRate(
    {
      async get(url, config) {
        calls.push({ url, config })
        return { data: { exchangeRate: '20.5' } }
      }
    },
    'USD',
    'MXN'
  )
  assert.equal(rate, 20.5)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, '/shop/pm/rates/getLatest')
  assert.deepEqual(calls[0].config.query, { baseCurrency: 'USD', targetCurrency: 'MXN' })
  assert.equal(calls[0].config.withToken, false, '汇率接口显式 withToken:false（旧站无 Token 头 + 已批准方案）')
  assert.equal('exNation' in calls[0].config, false)

  for (const bad of [{ exchangeRate: 'abc' }, { exchangeRate: 0 }, { exchangeRate: -1 }, { exchangeRate: '' }, {}, null]) {
    const result = await fetchLatestExchangeRate({
      async get() {
        return { data: bad }
      }
    })
    assert.equal(result, null, `非法汇率 ${JSON.stringify(bad)} 必须返回 null`)
  }

  const failing = await fetchLatestExchangeRate({
    async get() {
      throw new Error('timeout')
    }
  })
  assert.equal(failing, null)
})

test('B1.5 Store 汇率：正数生效，零/负/非数字保留兜底 20', async () => {
  const store = await freshPinia()
  assert.deepEqual(store.currencyRateObj, { USD: 1, MXN: 20 })

  assert.equal(store.applyExchangeRate('MXN', 20.75), true)
  assert.equal(store.currencyRateObj.MXN, 20.75)

  for (const bad of [0, -5, 'abc', NaN, Infinity, undefined]) {
    assert.equal(store.applyExchangeRate('MXN', bad), false, `非法汇率 ${String(bad)} 不得生效`)
    assert.equal(store.currencyRateObj.MXN, 20.75, `非法汇率 ${String(bad)} 不得污染当前汇率`)
  }

  const reset = await freshPinia()
  assert.equal(reset.applyExchangeRate('MXN', 0), false)
  assert.equal(reset.currencyRateObj.MXN, 20, '初始兜底必须保持 20')
  assert.equal(reset.applyExchangeRate('EUR', 30), false, '非 MXN 目标不生效')
})

test('B1.5 价格换算与格式化纯函数：旧站 fnComExchange / fnComPrice 语义', () => {
  assert.equal(CURRENCY_SIGN.USD, '$')
  assert.equal(CURRENCY_SIGN.MXN, 'Mex$')

  // 美元金额 × 目标币种相对美元汇率
  assert.equal(convertPrice(10, 'USD'), 10)
  assert.equal(convertPrice(10, 'MXN'), 200)
  assert.equal(convertPrice(10, 'MXN', { MXN: 20.5 }), 205)

  // 分转元（÷100）再换算，两位小数
  assert.equal(formatPrice(1234, 'USD'), '$12.34')
  assert.equal(formatPrice(120000000, 'USD'), '$1,200,000.00')
  assert.equal(formatPrice(120000000, 'MXN', { MXN: 18.5 }), 'Mex$22,200,000.00')
  assert.equal(formatPrice(99999, 'USD'), '$999.99')
  assert.equal(formatPrice(100000, 'USD'), '$1,000.00')
  assert.equal(formatPrice(1234, 'MXN'), 'Mex$246.80')
  assert.equal(formatPrice(1234, 'MXN', { MXN: 20.5 }), 'Mex$252.97') // 12.34 × 20.5 = 252.97
})

test('B1.5 非法价格输入不得产生 NaN / Infinity', () => {
  for (const input of [NaN, Infinity, -Infinity, 'abc', null, undefined]) {
    const converted = convertPrice(input, 'MXN')
    assert.equal(Number.isFinite(converted), true, `convertPrice(${String(input)}) 必须有限`)
    const formatted = formatPrice(input, 'MXN')
    assert.equal(typeof formatted, 'string')
    assert.match(formatted, /Mex\$0\.00/)
  }
  assert.equal(formatPrice(0, 'USD'), '$0.00')
  assert.equal(convertPrice(0, 'MXN'), 0)
  assert.equal(formatThousandSeparator(1234567), '1,234,567')
  assert.equal(formatThousandSeparator('abc'), '0')
})
