export interface ProductDetailPageSeo {
  scope: string
  title: string
  description: string
  keywords: string
  ogImage: string
  noindex: boolean
  search: string
}

export interface ProductMediaItem {
  id: string
  url: string
  type: 'image' | 'video'
  alt: string
}

export interface ProductTierPrice {
  id: string
  quantity: number
  unitPrice: number
}

export interface ProductDocItem {
  name: string
  url: string
}

export interface ProductAttributeItem {
  label: string
  value: string
}

export interface ProductOptionGroup {
  key: string
  values: string[]
}

export interface ProductFaqItem {
  name: string
  text: string
}

export interface ProductRecommendationItem {
  id: string
  name: string
  model: string
  image: string
  langCode: string
  productTypes: string
  productPrice: number | null
  activityPrice: number | null
  activityId: string
  solutionId: string
  solutionName: string
  isPrivate: boolean
}

export interface ProductDetailData {
  id: string
  name: string
  model: string
  brand: string
  isForeignBrand: boolean
  isPrivate: boolean
  langCode: string
  productTypes: string
  mainImage: string
  media: ProductMediaItem[]
  productPrice: number | null
  activityPrice: number | null
  savePrice: number | null
  activityId: string
  activityAttr: string
  tierPrices: ProductTierPrice[]
  warrantyPeriod: string
  warrantyPeriodRemark: string
  certifications: string[]
  leastNum: number
  leadTime: string
  packingSize: string
  size: string
  netWeight: string
  grossWeight: string
  material: string
  packingWay: string
  countryOfOrigin: string
  port: string
  boxItems: string
  samplePolicy: string
  deliveryWays: string[]
  docs: {
    colorPages: ProductDocItem[]
    brochure: ProductDocItem[]
    certificate: ProductDocItem[]
  }
  optionGroups: ProductOptionGroup[]
  descriptionHtml: string
  descriptionExcerpt: string
  coreAdvantages: ProductAttributeItem[]
  specRows: ProductAttributeItem[][]
  faq: ProductFaqItem[]
  seoTitle: string
  seoDescription: string
  seoKeywords: string
}

export interface ProductDetailResult {
  status: 'ok' | 'missing' | 'restricted' | 'error'
  product: ProductDetailData | null
  canonicalSlugPath: string
}

export interface ProductSlugContextMatch {
  approved: boolean
  slugPath: string
  idHint: string
  mode: 'inventory' | 'dev-dynamic' | 'disabled'
}
