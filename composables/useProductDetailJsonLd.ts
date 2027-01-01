import { computed, toValue } from 'vue'
import type { MaybeRefOrGetter } from 'vue'
import { useHead } from '#app'
import { SITE_DEFINITIONS } from '~/config/sites'
import { STATIC_PAGE_ORGANIZATION_SCHEMA } from '~/composables/useStaticPageJsonLd'
import { convertPrice } from '~/utils/price'
import type { CurrencyRateState } from '~/stores/app'
import type { ProductDetailData } from '~/types/product-detail'
import type { CurrencyCode, SiteCode } from '~/types'

export interface ProductBreadcrumbNode {
  name: string
  path: string
}

export interface BuildProductDetailJsonLdInput {
  product: ProductDetailData
  canonicalUrl: string
  siteCode: SiteCode
  breadcrumbs: readonly ProductBreadcrumbNode[]
  currency: CurrencyCode
  currencyRates?: Partial<CurrencyRateState>
  exchangeRateLoaded?: boolean
}

const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100

/**
 * Resolve Product Offer strictly aligned with SSR/page display currency.
 * - USD is base currency (exact rate = 1) -> always reliable when real price > 0.
 * - MXN requires a real loaded exchange rate (exchangeRateLoaded === true and
 *   finite positive rate); never emit USD on an MXN page or compute Offer from
 *   the hardcoded fallback rate (20).
 */
export function buildReliableProductOffer(
  realPriceCents: number | null,
  canonicalUrl: string,
  currency: CurrencyCode,
  currencyRates?: Partial<CurrencyRateState>,
  exchangeRateLoaded = false
): Record<string, unknown> | null {
  if (realPriceCents === null || !Number.isFinite(realPriceCents) || realPriceCents <= 0) {
    return null
  }
  const usdAmount = realPriceCents / 100
  if (currency === 'USD') {
    const rounded = round2(usdAmount)
    if (!Number.isFinite(rounded) || rounded <= 0) return null
    return {
      '@type': 'Offer',
      url: canonicalUrl,
      priceCurrency: 'USD',
      price: rounded.toFixed(2)
    }
  }
  if (currency === 'MXN') {
    if (exchangeRateLoaded !== true) return null
    const rawRate = currencyRates?.MXN
    const rate = typeof rawRate === 'number' ? rawRate : Number(rawRate)
    if (!Number.isFinite(rate) || rate <= 0) return null
    const converted = convertPrice(usdAmount, 'MXN', { USD: 1, MXN: rate })
    const rounded = round2(converted)
    if (!Number.isFinite(rounded) || rounded <= 0) return null
    return {
      '@type': 'Offer',
      url: canonicalUrl,
      priceCurrency: 'MXN',
      price: rounded.toFixed(2)
    }
  }
  return null
}

/**
 * Build real-data-only Product Detail JSON-LD (@graph):
 * - BreadcrumbList
 * - Product (+ Offer ONLY when a real positive price AND reliable display
 *   currency rate exist; NEVER fabricates aggregateRating, reviewCount, or
 *   stock availability)
 * - FAQPage (ONLY when FAQ entries exist)
 * - Organization
 */
export function buildProductDetailJsonLd(input: BuildProductDetailJsonLdInput) {
  const { product, canonicalUrl, siteCode, breadcrumbs, currency, currencyRates, exchangeRateLoaded } = input
  const origin = SITE_DEFINITIONS[siteCode].canonicalOrigin.replace(/\/+$/, '')
  const basePrefix = siteCode === 'mx' ? '/mx' : ''
  const toAbs = (path: string) => {
    if (!path || path === '/' || path === '/index') return `${origin}${basePrefix || '/'}${basePrefix ? '/' : ''}`
    return `${origin}${path.startsWith('/mx') ? path : `${basePrefix}${path}`}`
  }

  const images = product.media
    .filter(m => m.type === 'image' && /^https?:\/\//i.test(m.url))
    .map(m => m.url)
  if (!images.length && product.mainImage && /^https?:\/\//i.test(product.mainImage)) {
    images.push(product.mainImage)
  }

  const displayName = [product.name, product.model].filter(Boolean).join(' ')
  const description = product.seoDescription || product.descriptionExcerpt || SITE_DEFINITIONS[siteCode].seo.defaultDescription
  const realPrice = product.activityPrice ?? product.productPrice
  const reliableOffer = buildReliableProductOffer(realPrice, canonicalUrl, currency, currencyRates, exchangeRateLoaded)

  const productNode: Record<string, unknown> = {
    '@type': 'Product',
    name: displayName,
    url: canonicalUrl,
    description,
    ...(images.length ? { image: images } : {}),
    ...(product.model ? { sku: product.model, mpn: product.model } : {}),
    ...(product.brand && !product.isForeignBrand
      ? { brand: { '@type': 'Brand', name: product.brand } }
      : {}),
    ...(reliableOffer ? { offers: reliableOffer } : {})
  }

  const graph: Record<string, unknown>[] = []

  const crumbItems = breadcrumbs.map((item, idx) => ({
    '@type': 'ListItem',
    position: idx + 1,
    name: item.name,
    item: item.path ? toAbs(item.path) : canonicalUrl
  }))
  if (crumbItems.length > 0) {
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: crumbItems
    })
  }

  graph.push(productNode)

  if (product.faq.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      mainEntity: product.faq.map(item => ({
        '@type': 'Question',
        name: item.name,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.text
        }
      }))
    })
  }

  graph.push(STATIC_PAGE_ORGANIZATION_SCHEMA)

  return {
    '@context': 'https://schema.org',
    '@graph': graph
  }
}

export function useProductDetailJsonLd(
  source: MaybeRefOrGetter<{
    enabled: boolean
    product: ProductDetailData | null
    canonicalUrl: string | null
    siteCode: SiteCode
    breadcrumbs: readonly ProductBreadcrumbNode[]
    currency: CurrencyCode
    currencyRates?: Partial<CurrencyRateState>
    exchangeRateLoaded?: boolean
  }>
) {
  const scripts = computed(() => {
    const val = toValue(source)
    if (!val.enabled || !val.product || !val.canonicalUrl) return []
    const schema = buildProductDetailJsonLd({
      product: val.product,
      canonicalUrl: val.canonicalUrl,
      siteCode: val.siteCode,
      breadcrumbs: val.breadcrumbs,
      currency: val.currency,
      currencyRates: val.currencyRates,
      exchangeRateLoaded: val.exchangeRateLoaded
    })
    return [
      {
        key: 'jsonld-product-detail',
        type: 'application/ld+json',
        innerHTML: JSON.stringify(schema).replace(/</g, '\\u003c')
      }
    ]
  })

  useHead({ script: scripts })
}
