import type { CurrencyRateState } from '~/stores/app'
import type { CurrencyCode, SiteCode } from '~/types'

/** 币种符号（旧站 main.ts $currencySignObj） */
export const CURRENCY_SIGN: Record<CurrencyCode, string> = {
  USD: '$',
  MXN: 'Mex$',
}

/** 兜底汇率（旧站 store 初始值）：USD=1，MXN=20 */
export const FALLBACK_CURRENCY_RATES: CurrencyRateState = { USD: 1, MXN: 20 }

export const SITE_CURRENCY_COOKIE: Record<SiteCode, string> = {
  main: 'mw_currency_main',
  mx: 'mw_currency_mx',
}

export const SITE_CURRENCY_DEFAULT: Record<SiteCode, CurrencyCode> = {
  main: 'USD',
  mx: 'MXN',
}

/** 站点币种 Cookie 统一 path：MX 子路径部署下也必须读写 '/' 作用域 */
export const CURRENCY_COOKIE_PATH = '/'

const isCurrencyCode = (value: unknown): value is CurrencyCode => value === 'USD' || value === 'MXN'

/**
 * 从 Cookie 头安全读取指定 Cookie 值：百分号编码非法（如不完整 % 序列）时返回 null，绝不抛异常。
 * SSR（Node）与客户端行为一致，非法编码一律视为非法 Cookie。
 */
export const readCookieValueSafely = (cookieHeader: string | undefined | null, name: string): string | null => {
  if (!cookieHeader) return null
  const prefix = `${name}=`
  for (const row of cookieHeader.split(';')) {
    const trimmed = row.trim()
    if (!trimmed.startsWith(prefix)) continue
    const rawValue = trimmed.slice(prefix.length)
    try {
      return decodeURIComponent(rawValue)
    } catch {
      return null
    }
  }
  return null
}

export const resolveSiteCurrency = (siteCode: SiteCode, cookieValue: string | undefined | null): CurrencyCode =>
  isCurrencyCode(cookieValue) ? cookieValue : SITE_CURRENCY_DEFAULT[siteCode]

const resolveRate = (rates: Partial<CurrencyRateState> | undefined, currency: CurrencyCode): number => {
  const raw = rates?.[currency]
  const rate = typeof raw === 'number' ? raw : Number(raw)
  return Number.isFinite(rate) && rate > 0 ? rate : FALLBACK_CURRENCY_RATES[currency]
}

/**
 * 旧站 main.ts fnComExchange 语义：美元金额 × 目标币种相对美元汇率。
 * 原始金额非有限数时返回 0，绝不产生 NaN / Infinity。
 */
export const convertPrice = (
  usdPrice: number,
  currency: CurrencyCode,
  rates?: Partial<CurrencyRateState>
): number => {
  const price = Number(usdPrice)
  const safePrice = Number.isFinite(price) && price > 0 ? price : 0
  const converted = safePrice * resolveRate(rates, currency)
  return Number.isFinite(converted) ? converted : 0
}

const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100

/**
 * 旧站 main.ts fnComPrice 语义：分转元（÷100）后保留两位小数并附加币种符号。
 * 输出形如 "$12.34" / "Mex$246.80"，非法输入回退 "$0.00"。
 */
export const formatPrice = (
  cents: number,
  currency: CurrencyCode,
  rates?: Partial<CurrencyRateState>
): string => {
  const safeCents = Number(cents)
  const amount = Number.isFinite(safeCents) && safeCents > 0 ? safeCents / 100 : 0
  const converted = convertPrice(amount, currency, rates)
  const sign = CURRENCY_SIGN[currency] ?? CURRENCY_SIGN.USD
  return `${sign}${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(round2(converted))}`
}

/** 旧站 main.ts fnComThousandbitDivision：千分位格式化 */
export const formatThousandSeparator = (value: unknown): string => {
  const num = Number(value)
  return new Intl.NumberFormat().format(Number.isFinite(num) ? num : 0)
}
