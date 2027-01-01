import { computed, toValue } from 'vue'
import type { MaybeRefOrGetter } from 'vue'
import { useHead } from '#app'
import { SITE_DEFINITIONS } from '~/config/sites'
import { STATIC_PAGE_ORGANIZATION_SCHEMA } from '~/composables/useStaticPageJsonLd'
import type { BlogDetailData, BlogFaqItem, BlogListItem } from '~/types/blog'
import type { SiteCode } from '~/types'

export interface BlogBreadcrumbNode {
  name: string
  path: string
}

export interface BuildBlogListJsonLdInput {
  canonicalUrl: string
  siteCode: SiteCode
  title: string
  description: string
  breadcrumbs: readonly BlogBreadcrumbNode[]
  items: readonly BlogListItem[]
  faq?: readonly BlogFaqItem[]
}

export interface BuildBlogDetailJsonLdInput {
  article: BlogDetailData
  canonicalUrl: string
  siteCode: SiteCode
  breadcrumbs: readonly BlogBreadcrumbNode[]
}

function toAbsUrl(siteCode: SiteCode, path: string, fallbackUrl: string): string {
  if (!path) return fallbackUrl
  if (/^https?:\/\//i.test(path)) return path
  const origin = SITE_DEFINITIONS[siteCode].canonicalOrigin.replace(/\/+$/, '')
  const basePrefix = siteCode === 'mx' ? '/mx' : ''
  if (path === '/' || path === '/index') return `${origin}${basePrefix || '/'}${basePrefix ? '/' : ''}`
  return `${origin}${path.startsWith('/mx') ? path : `${basePrefix}${path}`}`
}

function toIsoDate(raw: string): string {
  const value = raw.trim()
  if (!value) return ''
  // Normalize "YYYY-MM-DD HH:mm:ss" -> "YYYY-MM-DDTHH:mm:ssZ"
  const spaceDate = /^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})$/.exec(value)
  const normalized = spaceDate ? `${spaceDate[1]}T${spaceDate[2]}Z` : value
  const parsed = new Date(normalized)
  return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString()
}

function buildBreadcrumbNode(
  siteCode: SiteCode,
  canonicalUrl: string,
  breadcrumbs: readonly BlogBreadcrumbNode[]
): Record<string, unknown> | null {
  if (!breadcrumbs.length) return null
  return {
    '@type': 'BreadcrumbList',
    itemListElement: breadcrumbs.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: toAbsUrl(siteCode, item.path, canonicalUrl)
    }))
  }
}

function buildFaqNode(faq: readonly BlogFaqItem[] | undefined): Record<string, unknown> | null {
  if (!faq?.length) return null
  return {
    '@type': 'FAQPage',
    mainEntity: faq.map(item => ({
      '@type': 'Question',
      name: item.name,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.text
      }
    }))
  }
}

/**
 * Build real-data-only Blog/News List JSON-LD (@graph):
 * - BreadcrumbList
 * - CollectionPage
 * - ItemList (ONLY when real visible items exist)
 * - FAQPage (ONLY when category has real FAQ entries)
 * - Organization
 */
export function buildBlogListJsonLd(input: BuildBlogListJsonLdInput) {
  const { canonicalUrl, siteCode, title, description, breadcrumbs, items, faq } = input
  const graph: Record<string, unknown>[] = []

  const crumb = buildBreadcrumbNode(siteCode, canonicalUrl, breadcrumbs)
  if (crumb) graph.push(crumb)

  graph.push({
    '@type': 'CollectionPage',
    name: title,
    url: canonicalUrl,
    description: description || SITE_DEFINITIONS[siteCode].seo.defaultDescription
  })

  if (items.length > 0) {
    graph.push({
      '@type': 'ItemList',
      itemListElement: items.map((item, idx) => {
        const itemPath = item.webUrl
          || (item.langCode ? `/blog/${item.langCode}` : (item.id ? `/blog-detail?id=${encodeURIComponent(item.id)}` : ''))
        return {
          '@type': 'ListItem',
          position: idx + 1,
          name: item.title,
          url: toAbsUrl(siteCode, itemPath, canonicalUrl)
        }
      })
    })
  }

  const faqNode = buildFaqNode(faq)
  if (faqNode) graph.push(faqNode)

  graph.push(STATIC_PAGE_ORGANIZATION_SCHEMA)

  return {
    '@context': 'https://schema.org',
    '@graph': graph
  }
}

/**
 * Build real-data-only Blog/News Detail JSON-LD (@graph):
 * - BreadcrumbList
 * - BlogPosting (real fields only; never fabricates ratings, author persons, or dates)
 * - FAQPage (ONLY when article has real FAQ entries)
 * - Organization
 */
export function buildBlogDetailJsonLd(input: BuildBlogDetailJsonLdInput) {
  const { article, canonicalUrl, siteCode, breadcrumbs } = input
  const graph: Record<string, unknown>[] = []

  const crumb = buildBreadcrumbNode(siteCode, canonicalUrl, breadcrumbs)
  if (crumb) graph.push(crumb)

  const datePublished = toIsoDate(article.publicationTime)
  const dateModified = toIsoDate(article.updateTime)
  const hasImage = /^https?:\/\//i.test(article.mainImage)

  const posting: Record<string, unknown> = {
    '@type': 'BlogPosting',
    headline: article.pageTitle || article.title,
    description: article.metaDescription || article.excerpt || SITE_DEFINITIONS[siteCode].seo.defaultDescription,
    url: canonicalUrl,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': canonicalUrl
    },
    author: {
      '@type': 'Organization',
      name: 'MedWish'
    },
    publisher: {
      '@type': 'Organization',
      name: 'MedWish',
      logo: {
        '@type': 'ImageObject',
        url: 'https://www.medwish.com/favicon.ico'
      }
    },
    ...(hasImage ? { image: article.mainImage, thumbnailUrl: article.mainImage } : {}),
    ...(datePublished ? { datePublished } : {}),
    ...(dateModified ? { dateModified } : {}),
    ...(article.metaKeywords ? { keywords: article.metaKeywords } : {})
  }

  graph.push(posting)

  const faqNode = buildFaqNode(article.faq)
  if (faqNode) graph.push(faqNode)

  graph.push(STATIC_PAGE_ORGANIZATION_SCHEMA)

  return {
    '@context': 'https://schema.org',
    '@graph': graph
  }
}

export type BlogJsonLdSource =
  | { enabled: false }
  | ({ enabled: true; mode: 'list' } & BuildBlogListJsonLdInput)
  | ({ enabled: true; mode: 'detail' } & BuildBlogDetailJsonLdInput)

export function useBlogJsonLd(source: MaybeRefOrGetter<BlogJsonLdSource>) {
  const scripts = computed(() => {
    const val = toValue(source)
    if (!val.enabled || !val.canonicalUrl) return []
    const schema = val.mode === 'detail'
      ? buildBlogDetailJsonLd(val)
      : buildBlogListJsonLd(val)
    return [
      {
        key: 'jsonld-blog',
        type: 'application/ld+json',
        innerHTML: JSON.stringify(schema).replace(/</g, '\\u003c')
      }
    ]
  })

  useHead({ script: scripts })
}
