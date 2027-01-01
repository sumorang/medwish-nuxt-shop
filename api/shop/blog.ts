import type { ApiClient } from '~/types/api'
import { ApiError } from '~/types/api'
import { createApiDeadline } from '~/config/api'
import { isValidBlogId } from '~/config/blog-routing.mjs'
import { extractPlainTextExcerpt, sanitizeRichHtml, sanitizeRichUrl } from '~/utils/html-sanitize'
import { slugifyCategoryLabel } from '~/utils/shop-navigation'
import type { SiteId } from '~/types'
import type {
  BlogCategoryNode,
  BlogDetailData,
  BlogDetailResult,
  BlogFaqItem,
  BlogListItem
} from '~/types/blog'

export const BLOG_SSR_TIMEOUT_MS = 8_000
export const BLOG_PC_PAGE_SIZE = 10
export const BLOG_H5_PAGE_SIZE = 20
export const BLOG_PAGE_SIZE = BLOG_PC_PAGE_SIZE

function isHttpNotFound(err: unknown): boolean {
  if (err instanceof ApiError) {
    return err.kind === 'http' && err.status === 404
  }
  if (typeof err === 'object' && err !== null) {
    const candidate = err as { kind?: unknown; status?: unknown; statusCode?: unknown; response?: { status?: unknown } }
    if (candidate.kind === 'timeout' || candidate.kind === 'network' || candidate.kind === 'abort') return false
    const status = candidate.response?.status ?? candidate.status ?? candidate.statusCode
    return status === 404
  }
  return false
}

type RawRecord = Record<string, unknown>

const isRecord = (value: unknown): value is RawRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const asText = (value: unknown): string => {
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return ''
}

const asSafeHttpUrl = (value: unknown, kind: 'href' | 'src'): string => {
  const raw = asText(value)
  if (!raw) return ''
  const safe = sanitizeRichUrl(raw, kind)
  return /^https?:\/\//i.test(safe) ? safe : ''
}

const unwrapData = (response: unknown): unknown =>
  isRecord(response) && 'data' in response ? response.data : response

function parseFaqJson(raw: unknown): BlogFaqItem[] {
  if (typeof raw !== 'string' || !raw.trim()) return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const items: BlogFaqItem[] = []
    for (const row of parsed) {
      if (!isRecord(row)) continue
      const name = asText(row.attrKey ?? row.name ?? row.question)
      const text = asText(row.attrValue ?? row.text ?? row.answer)
      if (name && text) items.push({ name, text })
    }
    return items
  } catch {
    return []
  }
}

function normalizeCategoryNode(raw: unknown): BlogCategoryNode | null {
  if (!isRecord(raw)) return null
  const id = asText(raw.id ?? raw.articleCategoryId)
  if (!id) return null
  const rawChildren = Array.isArray(raw.children)
    ? raw.children
    : (Array.isArray(raw.childList) ? raw.childList : [])
  const children: BlogCategoryNode[] = []
  for (const child of rawChildren) {
    const node = normalizeCategoryNode(child)
    if (node) children.push(node)
  }
  return {
    id,
    parentId: asText(raw.parentId) || '0',
    label: asText(raw.label ?? raw.name) || 'News',
    langCode: asText(raw.langCode),
    bannerImg: asSafeHttpUrl(raw.remark ?? raw.pic, 'src'),
    pageTitle: asText(raw.pageTitle ?? raw.pageTittle),
    metaDescription: asText(raw.metaDescription),
    metaKeywords: asText(raw.metaKeywords ?? raw.keyWords),
    faq: parseFaqJson(raw.faq),
    children
  }
}

export function normalizeBlogCategoryTree(raw: unknown): BlogCategoryNode[] {
  if (!Array.isArray(raw)) return []
  const out: BlogCategoryNode[] = []
  for (const item of raw) {
    const node = normalizeCategoryNode(item)
    if (node) out.push(node)
  }
  return out
}

export function findBlogCategoryById(
  categories: readonly BlogCategoryNode[],
  id: string
): BlogCategoryNode | null {
  if (!id) return null
  for (const cat of categories) {
    if (cat.id === id) return cat
    const child = findBlogCategoryById(cat.children, id)
    if (child) return child
  }
  return null
}

export function findBlogCategoryBySlug(
  categories: readonly BlogCategoryNode[],
  slug: string
): BlogCategoryNode | null {
  const target = slugifyCategoryLabel(slug)
  if (!target) return null
  for (const cat of categories) {
    if (cat.langCode && slugifyCategoryLabel(cat.langCode) === target) return cat
    const child = findBlogCategoryBySlug(cat.children, target)
    if (child) return child
  }
  return null
}

function normalizeBlogListItem(raw: unknown): BlogListItem | null {
  if (!isRecord(raw)) return null
  const id = asText(raw.articleId ?? raw.id)
  const title = asText(raw.title)
  if (!id && !title) return null
  const rawLang = asText(raw.langCode)
  return {
    id,
    title: title || 'Untitled Article',
    langCode: rawLang ? slugifyCategoryLabel(rawLang) : '',
    mainImage: asSafeHttpUrl(raw.mainImgUrl, 'src'),
    publicationTime: asText(raw.publicationTime ?? raw.createTime),
    webUrl: asSafeHttpUrl(raw.webUrl, 'href'),
    articleType: asText(raw.articleType),
    excerpt: asText(raw.metaDescription) || extractPlainTextExcerpt(raw.articleBody ?? raw.content, 180)
  }
}

export function normalizeBlogDetail(raw: unknown, fallbackId = ''): BlogDetailData | null {
  if (!isRecord(raw)) return null
  const id = asText(raw.articleId ?? raw.id) || fallbackId
  const title = asText(raw.title)
  if (!id || !title) return null
  const rawLang = asText(raw.langCode)
  const contentHtml = sanitizeRichHtml(raw.content)
  const metaDescription = asText(raw.metaDescription)
  const excerpt = metaDescription || extractPlainTextExcerpt(raw.articleBody ?? raw.content, 240)
  return {
    id,
    title,
    langCode: rawLang ? slugifyCategoryLabel(rawLang) : '',
    articleType: asText(raw.articleType),
    mainImage: asSafeHttpUrl(raw.mainImgUrl, 'src'),
    publicationTime: asText(raw.publicationTime ?? raw.createTime),
    updateTime: asText(raw.updateTime),
    contentHtml,
    excerpt,
    isAiBody: asText(raw.aiBody) === '1',
    pageTitle: asText(raw.pageTitle ?? raw.pageTittle) || title,
    metaDescription,
    metaKeywords: asText(raw.metaKeywords ?? raw.keyWords),
    faq: parseFaqJson(raw.faq)
  }
}

export function formatBlogDateParts(raw: string): { year: string; monthDay: string; full: string } | null {
  const value = raw.trim()
  if (!value) return null
  // Handle ISO or "YYYY-MM-DD HH:mm:ss" deterministically (no timezone drift between SSR and client)
  const direct = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}:\d{2}:\d{2}))?/.exec(value)
  if (direct) {
    const [, year, month, day, time] = direct
    return {
      year: year!,
      monthDay: `${month}-${day}`,
      full: time ? `${year}-${month}-${day} ${time}` : `${year}-${month}-${day}`
    }
  }
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return null
  const year = String(parsed.getUTCFullYear())
  const month = String(parsed.getUTCMonth() + 1).padStart(2, '0')
  const day = String(parsed.getUTCDate()).padStart(2, '0')
  return { year, monthDay: `${month}-${day}`, full: `${year}-${month}-${day}` }
}

export async function fetchBlogCategoryTree(
  api: ApiClient,
  options: { signal?: AbortSignal; timeout?: number } = {}
): Promise<{ status: 'ok' | 'missing' | 'error'; categories: BlogCategoryNode[] }> {
  const timeout = options.timeout ?? BLOG_SSR_TIMEOUT_MS
  const signal = createApiDeadline(timeout, options.signal)
  try {
    const res = await api.get<unknown>('/shop/pm/articleCategory/listTree', {
      withToken: false,
      timeout,
      fetchOptions: { signal, retry: 0 }
    })
    return {
      status: 'ok',
      categories: normalizeBlogCategoryTree(unwrapData(res))
    }
  } catch (err: unknown) {
    return { status: isHttpNotFound(err) ? 'missing' : 'error', categories: [] }
  }
}

export async function fetchBlogList(
  api: ApiClient,
  options: {
    categoryId?: string
    title?: string
    page?: number
    pageSize?: number
    signal?: AbortSignal
    timeout?: number
  }
): Promise<{ status: 'ok' | 'missing' | 'error'; items: BlogListItem[]; total: number; page: number; pageSize: number }> {
  const page = Math.max(1, Math.floor(options.page || 1))
  const pageSize = Math.min(50, Math.max(1, Math.floor(options.pageSize || BLOG_PC_PAGE_SIZE)))
  const timeout = options.timeout ?? BLOG_SSR_TIMEOUT_MS
  const signal = createApiDeadline(timeout, options.signal)
  try {
    const res = await api.post<unknown>(
      '/shop/pm/article/list',
      {
        pageNum: page,
        pageSize,
        articleType: options.categoryId || '',
        ...(options.title ? { title: options.title } : {})
      },
      {
        withToken: false,
        timeout,
        fetchOptions: { signal, retry: 0 }
      }
    )
    const rows = isRecord(res) && Array.isArray(res.rows)
      ? res.rows
      : (Array.isArray(unwrapData(res)) ? (unwrapData(res) as unknown[]) : [])
    const items = rows.map(normalizeBlogListItem).filter((x): x is BlogListItem => Boolean(x))
    const rawTotal = isRecord(res) ? Number(res.total) : items.length
    const total = Number.isFinite(rawTotal) && rawTotal >= 0 ? Math.floor(rawTotal) : items.length
    return { status: 'ok', items, total, page, pageSize }
  } catch (err: unknown) {
    return { status: isHttpNotFound(err) ? 'missing' : 'error', items: [], total: 0, page, pageSize }
  }
}

export async function fetchBlogDetail(
  api: ApiClient,
  options: {
    id?: string
    langCode?: string
    idHint?: string
    siteId: SiteId
    signal?: AbortSignal
    timeout?: number
  }
): Promise<BlogDetailResult> {
  const budget = options.timeout ?? BLOG_SSR_TIMEOUT_MS
  const deadline = Date.now() + budget
  const remaining = () => Math.max(250, deadline - Date.now())
  const signal = createApiDeadline(budget, options.signal)

  let resolvedId = isValidBlogId(options.id)
    ? options.id
    : (isValidBlogId(options.idHint) ? options.idHint : '')

  if (!resolvedId) {
    const slug = (options.langCode || '').trim()
    if (!slug) return { status: 'missing', article: null }
    try {
      const lookup = await api.get<unknown>('/shop/pm/article/getDetailByModel', {
        withToken: false,
        timeout: remaining(),
        query: {
          langCode: slug,
          exNation: String(options.siteId)
        },
        fetchOptions: { signal, retry: 0 }
      })
      const data = unwrapData(lookup)
      if (!isRecord(data)) return { status: 'missing', article: null }
      const foundId = asText(data.articleId ?? data.id)
      if (!isValidBlogId(foundId)) return { status: 'missing', article: null }
      resolvedId = foundId
    } catch (err: unknown) {
      return { status: isHttpNotFound(err) ? 'missing' : 'error', article: null }
    }
  }

  try {
    const detailRes = await api.get<unknown>(`/shop/pm/article/${encodeURIComponent(resolvedId)}`, {
      withToken: false,
      timeout: remaining(),
      fetchOptions: { signal, retry: 0 }
    })
    const rawDetail = unwrapData(detailRes)
    if (!rawDetail || !isRecord(rawDetail) || Object.keys(rawDetail).length === 0) {
      return { status: 'missing', article: null }
    }
    const article = normalizeBlogDetail(rawDetail, resolvedId)
    if (!article) return { status: 'missing', article: null }
    return { status: 'ok', article }
  } catch (err: unknown) {
    return { status: isHttpNotFound(err) ? 'missing' : 'error', article: null }
  }
}
