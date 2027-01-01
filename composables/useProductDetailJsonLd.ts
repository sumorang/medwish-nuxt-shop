import { computed, toValue } from 'vue'
import type { MaybeRefOrGetter } from 'vue'
import { useHead } from '#app'
import { SITE_DEFINITIONS } from '~/config/sites'
import { STATIC_PAGE_ORGANIZATION_SCHEMA } from '~/composables/useStaticPageJsonLd'
import type { ProductDetailData } from '~/types/product-detail'
import type { SiteCode } from '~/types'

export interface ProductBreadcrumbNode {
  name: string
  path: string
}

export interface BuildProductDetailJsonLdInput {
  product: ProductDetailData
  canonicalUrl: string
  siteCode: SiteCode
  breadcrumbs: readonly ProductBreadcrumbNode[]
}

/**
 * Build real-data-only Product Detail JSON-LD (@graph):
 * - BreadcrumbList
 * - Product (+ Offer ONLY when a real positive price exists; NEVER fabricates
 *   aggregateRating, reviewCount, or stock availability)
 * - FAQPage (ONLY when FAQ entries exist)
 * - Organization
 */
export function buildProductDetailJsonLd(input: BuildProductDetailJsonLdInput) {
  const { product, canonicalUrl, siteCode, breadcrumbs } = input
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
    ...(realPrice !== null
      ? {
          offers: {
            '@type': 'Offer',
            url: canonicalUrl,
            priceCurrency: 'USD',
            price: (realPrice / 100).toFixed(2)
          }
        }
      : {})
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
  }>
) {
  const scripts = computed(() => {
    const val = toValue(source)
    if (!val.enabled || !val.product || !val.canonicalUrl) return []
    const schema = buildProductDetailJsonLd({
      product: val.product,
      canonicalUrl: val.canonicalUrl,
      siteCode: val.siteCode,
      breadcrumbs: val.breadcrumbs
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
