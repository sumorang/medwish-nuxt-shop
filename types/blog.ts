export type BlogSlugKind = 'category' | 'article' | 'auto'

export interface BlogSlugContextMatch {
  approved: boolean
  slugPath: string
  kind: BlogSlugKind
  idHint: string
  mode: 'disabled' | 'inventory' | 'dev-dynamic'
}

export interface BlogFaqItem {
  name: string
  text: string
}

export interface BlogCategoryNode {
  id: string
  parentId: string
  label: string
  langCode: string
  bannerImg: string
  pageTitle: string
  metaDescription: string
  metaKeywords: string
  faq: BlogFaqItem[]
  children: BlogCategoryNode[]
}

export interface BlogListItem {
  id: string
  title: string
  langCode: string
  mainImage: string
  publicationTime: string
  webUrl: string
  articleType: string
  excerpt: string
}

export interface BlogListResult {
  status: 'ok' | 'missing' | 'error'
  items: BlogListItem[]
  total: number
  page: number
  pageSize: number
  categories: BlogCategoryNode[]
  activeCategory: BlogCategoryNode | null
  searchTitle: string
}

export interface BlogDetailData {
  id: string
  title: string
  langCode: string
  articleType: string
  mainImage: string
  publicationTime: string
  updateTime: string
  contentHtml: string
  excerpt: string
  isAiBody: boolean
  pageTitle: string
  metaDescription: string
  metaKeywords: string
  faq: BlogFaqItem[]
}

export interface BlogDetailResult {
  status: 'ok' | 'missing' | 'error'
  article: BlogDetailData | null
}

export interface BlogPageSeo {
  scope: string
  title: string
  description: string
  keywords: string
  ogImage: string
  ogType: 'website' | 'article'
  noindex: boolean
  search: string
}
