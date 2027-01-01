import type { ApiClient, ApiRequestConfig } from '~/types/api'
import type {
  ProductAttributeItem,
  ProductDetailData,
  ProductDetailResult,
  ProductDocItem,
  ProductFaqItem,
  ProductMediaItem,
  ProductOptionGroup,
  ProductRecommendationItem,
  ProductTierPrice
} from '~/types/product-detail'
import { ApiError } from '~/types/api'
import { createApiDeadline } from '~/config/api'
import { isValidProductId } from '~/config/product-detail-routing.mjs'
import { safeHomeMedia } from '~/api/shop/home-content'
import { extractPlainTextExcerpt, sanitizeProductHtml } from '~/utils/html-sanitize'

export const PRODUCT_DETAIL_SSR_TIMEOUT_MS = 8_000

export const PRODUCT_DETAIL_API = {
  detail: '/shop/pm/product/getDetail',
  seo: '/shop/pm/product/seo/',
  byModel: '/shop/pm/product/getDetailByModel',
  recommendations: '/shop/pm/hospitalSolution/product/recommendations'
} as const

export const DEFAULT_PRODUCT_FAQS: readonly ProductFaqItem[] = Object.freeze([
  {
    name: 'What international quality certifications do the medical devices on this platform hold?',
    text: "The medical equipment we provide meets international medical standards, including CE and ISO certifications. Depending on the specific product, FDA clearance, Mexico's COFEPRIS, and Colombia's INVIMA certifications are also available. Please refer to the 'Specifications' tab to view the exact certification details for this specific model."
  },
  {
    name: 'What is the warranty period and after-sales support policy for this equipment?',
    text: 'Yes, we provide a standard 12-18 month warranty for all main medical devices starting from the date of delivery. During this period, we offer free replacement parts for non-human damage. Lifetime online technical support and video troubleshooting guides are also provided.'
  },
  {
    name: 'Do you offer global shipping and assist with customs clearance for medical equipment?',
    text: 'We support global shipping via sea freight, air freight, and international express (e.g., DHL, FedEx). Delivery times typically range from 7 to 30 days depending on the destination and shipping method. We provide all necessary commercial invoices, packing lists, and origin certificates to assist your local customs clearance process.'
  },
  {
    name: 'Is there a discount for bulk hospital procurement or B2B wholesale orders?',
    text: 'Yes, we offer tiered pricing discounts for bulk hospital procurement and long-term distributor partnerships. For orders exceeding our standard MOQ (Minimum Order Quantity), please contact our sales team directly for a customized quotation and project support.'
  },
  {
    name: 'How do you handle the installation, training, and after-sales service for your medical equipment?',
    text: 'For standard equipment, we provide detailed English user manuals and step-by-step installation videos. For complex systems (e.g., imaging or surgical equipment), we offer free live remote training sessions hosted by our technical engineers. If needed, you can schedule paid on-site services with our local engineers, as we have contracted after-sales professionals in over 150 countries. For specific large-scale hospital and smart operating room projects, we can also arrange for our Chinese engineers to provide on-site installation and training.'
  }
])

const rec = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}

const unwrapData = (value: unknown): unknown => {
  const obj = rec(value)
  return 'data' in obj ? obj.data : value
}

const str = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''

const plain = (value: unknown, limit = 1000): string =>
  str(value).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, limit)

const positiveMoney = (value: unknown): number | null => {
  if (typeof value !== 'number' && typeof value !== 'string') return null
  const num = Number(value)
  return Number.isFinite(num) && num > 0 ? num : null
}

const positiveInt = (value: unknown, fallback = 1): number => {
  const num = Number(value)
  return Number.isInteger(num) && num >= 1 ? num : fallback
}

const isTruthyFlag = (value: unknown): boolean =>
  ['1', 'true', 'y'].includes(str(value).toLowerCase())

export const deliveryWaysForSite = (siteId: 0 | 1): string[] =>
  siteId === 1 ? ['DDU'] : ['EXW', 'FOB', 'CIF', 'DDU']

function parseDocs(raw: unknown, defaultLabel: string): ProductDocItem[] {
  let list: unknown = raw
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (!trimmed) return []
    try {
      list = JSON.parse(trimmed)
    } catch {
      return []
    }
  }
  if (!Array.isArray(list)) return []
  const items: ProductDocItem[] = []
  for (let i = 0; i < Math.min(list.length, 30); i += 1) {
    const entry = rec(list[i])
    const url = safeHomeMedia(entry.fileUrl ?? entry.url)
    if (!url) continue
    const label = plain(entry.fileName ?? entry.name, 120) || (i === 0 ? defaultLabel : `${defaultLabel}-${i}`)
    items.push({ name: label, url })
  }
  return items
}

function parseMedia(rawDetail: Record<string, unknown>, altFallback: string): ProductMediaItem[] {
  const rawList = Array.isArray(rawDetail.productMediumInfoList) ? rawDetail.productMediumInfoList : []
  const items: ProductMediaItem[] = []
  const seen = new Set<string>()
  for (let i = 0; i < Math.min(rawList.length, 30); i += 1) {
    const entry = rec(rawList[i])
    const url = safeHomeMedia(entry.fileUrl ?? entry.url)
    if (!url || seen.has(url)) continue
    seen.add(url)
    const rawType = str(entry.fileType).toLowerCase()
    const type: 'image' | 'video' = rawType === 'video' || rawType === 'iframe' ? 'video' : 'image'
    items.push({
      id: str(entry.id) || `media-${i}`,
      url,
      type,
      alt: plain(entry.alt ?? entry.title, 200) || altFallback
    })
  }
  const mainImg = safeHomeMedia(rawDetail.mainImgUrl)
  if (mainImg && !seen.has(mainImg)) {
    items.unshift({
      id: 'main-image',
      url: mainImg,
      type: 'image',
      alt: altFallback
    })
  }
  return items
}

function parseTierPrices(raw: unknown): ProductTierPrice[] {
  if (!Array.isArray(raw)) return []
  const items: ProductTierPrice[] = []
  for (let i = 0; i < Math.min(raw.length, 20); i += 1) {
    const entry = rec(raw[i])
    const unitPrice = positiveMoney(entry.discountUnitPrice)
    const quantity = positiveInt(entry.quantity, 0)
    if (!unitPrice || quantity < 1) continue
    items.push({
      id: str(entry.id) || `tier-${i}`,
      quantity,
      unitPrice
    })
  }
  return items
}

function parseAttributes(raw: unknown): ProductAttributeItem[] {
  if (!Array.isArray(raw)) return []
  const items: ProductAttributeItem[] = []
  for (const entry of raw.slice(0, 80)) {
    const obj = rec(entry)
    const label = plain(obj.attrKey, 160)
    const value = plain(obj.attrValue, 800)
    if (label && value) items.push({ label, value })
  }
  return items
}

function parseOptionGroups(raw: unknown): ProductOptionGroup[] {
  if (!Array.isArray(raw)) return []
  const groups: ProductOptionGroup[] = []
  for (const entry of raw.slice(0, 30)) {
    const obj = rec(entry)
    const key = plain(obj.selectionKey, 120)
    const values = Array.isArray(obj.productSelectionVoList)
      ? obj.productSelectionVoList
          .slice(0, 40)
          .map(item => plain(rec(item).selectionValue, 140))
          .filter(Boolean)
      : []
    if (key && values.length) groups.push({ key, values })
  }
  return groups
}

function parseFaq(raw: unknown): ProductFaqItem[] {
  let list: unknown = raw
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (!trimmed) return []
    try {
      list = JSON.parse(trimmed)
    } catch {
      return []
    }
  }
  if (!Array.isArray(list)) return []
  const out: ProductFaqItem[] = []
  for (const entry of list.slice(0, 50)) {
    const obj = rec(entry)
    const name = plain(obj.attrKey ?? obj.name, 300)
    const text = plain(obj.attrValue ?? obj.text, 2500)
    if (name && text) out.push({ name, text })
  }
  return out
}

function buildSpecRows(d: Record<string, unknown>, certifications: string[], deliveryWays: string[]): ProductAttributeItem[][] {
  const flat: ProductAttributeItem[] = []
  const push = (label: string, value: string) => {
    const cleanLabel = label.trim()
    const cleanValue = value.trim()
    if (cleanLabel && cleanValue) flat.push({ label: cleanLabel, value: cleanValue })
  }

  const model = plain(d.productModel, 180)
  const brand = plain(d.brand, 180)
  const origin = plain(d.countryOfOrigin, 180)
  if (model) push('Model', model)
  if (brand && str(d.isForeignBrand) !== '1') push('Brand', brand)
  if (origin) push('Country of Origin', origin)
  if (certifications.length) push('Certification', certifications.join(', '))

  for (const attr of parseAttributes(d.productAttrTpInfoList)) {
    push(attr.label, attr.value)
  }

  if (plain(d.size, 180)) push('Product Size', plain(d.size, 180))
  if (plain(d.packingWay, 180)) push('Packaging Method', plain(d.packingWay, 180))
  if (plain(d.jz, 120)) push('Net Weight', plain(d.jz, 120))
  if (plain(d.material, 180)) push('Material', plain(d.material, 180))
  if (plain(d.packingSize, 180)) push('Packing Size', plain(d.packingSize, 180))
  if (plain(d.mz, 120)) push('Gross Weight', plain(d.mz, 120))

  const warranty = plain(d.warrantyPeriod, 60)
  const warrantyRemark = plain(d.warrantyPeriodRemark, 200)
  if (warranty) {
    push('Warranty', warrantyRemark ? `${warranty} months; ${warrantyRemark}` : `${warranty} months`)
  }
  const moq = plain(d.leastNum, 40)
  if (moq) push('MOQ', `${moq} set`)
  const leadTime = plain(d.leadTime, 80)
  if (leadTime) push('Lead Time', `Ships in ${leadTime} days`)
  if (plain(d.port, 160)) push('Loading Port', plain(d.port, 160))
  if (deliveryWays.length) push('Trade Terms', deliveryWays.join(' / '))
  if (plain(d.boxItems, 400)) push("What's in the Box", plain(d.boxItems, 400))

  for (const attr of parseAttributes(d.productAttrPiInfoList)) {
    push(attr.label, attr.value)
  }

  const rows: ProductAttributeItem[][] = []
  for (let i = 0; i < flat.length; i += 2) {
    rows.push(flat.slice(i, i + 2))
  }
  return rows
}

export function normalizeProductDetail(
  rawDetailInput: unknown,
  rawSeoInput: unknown,
  siteId: 0 | 1,
  allowPrivate = false
): ProductDetailResult {
  const d = rec(unwrapData(rawDetailInput))
  const s = rec(unwrapData(rawSeoInput))

  const id = str(d.id ?? d.productId)
  const name = plain(d.productName, 300)
  if (!id || !isValidProductId(id) || !name) {
    return { status: 'missing', product: null, canonicalSlugPath: '' }
  }

  const isPrivate = isTruthyFlag(d.isPrivate)
  if (isPrivate && !allowPrivate) {
    // Never serialize private member product details into anonymous SSR payloads.
    return { status: 'restricted', product: null, canonicalSlugPath: '' }
  }

  const model = plain(d.productModel, 180)
  const altFallback = [name, model].filter(Boolean).join(' ')
  const media = parseMedia(d, altFallback)
  const firstImage = media.find(item => item.type === 'image')?.url ?? safeHomeMedia(d.mainImgUrl)

  const certifications = [
    str(d.certCe).toUpperCase() === 'Y' ? 'CE' : '',
    str(d.certFda).toUpperCase() === 'Y' ? 'FDA' : '',
    str(d.certIso13485).toUpperCase() === 'Y' ? 'ISO13485' : ''
  ].filter(Boolean)

  const deliveryWays = deliveryWaysForSite(siteId)
  const descriptionHtml = sanitizeProductHtml(d.productDescribe)
  const descriptionExcerpt = extractPlainTextExcerpt(d.productDescribe, 260)

  const seoFaq = parseFaq(s.faq)
  const faq = seoFaq.length > 0 ? seoFaq : [...DEFAULT_PRODUCT_FAQS]

  const activityVo = rec(d.activityVo)
  const productPrice = positiveMoney(d.productPrice)
  const activityPrice = positiveMoney(d.activityPrice)
  const savePrice = positiveMoney(d.savePrice)

  const seoTitle = plain(s.pageTittle ?? s.pageTitle, 250)
  const seoDescription = plain(s.metaDescription ?? s.description, 400)
  const seoKeywords = plain(s.keyWords ?? s.metaKeywords, 350)

  const product: ProductDetailData = {
    id,
    name,
    model,
    brand: plain(d.brand, 180),
    isForeignBrand: str(d.isForeignBrand) === '1',
    isPrivate,
    langCode: str(d.langCode),
    productTypes: str(d.productTypes),
    mainImage: firstImage,
    media,
    productPrice,
    activityPrice,
    savePrice,
    activityId: str(activityVo.id),
    activityAttr: str(activityVo.activityAttr),
    tierPrices: parseTierPrices(d.productQuantityPriceVoList),
    warrantyPeriod: plain(d.warrantyPeriod, 60),
    warrantyPeriodRemark: plain(d.warrantyPeriodRemark, 200),
    certifications,
    leastNum: positiveInt(d.leastNum, 1),
    leadTime: plain(d.leadTime, 80),
    packingSize: plain(d.packingSize, 180),
    size: plain(d.size, 180),
    netWeight: plain(d.jz, 120),
    grossWeight: plain(d.mz, 120),
    material: plain(d.material, 180),
    packingWay: plain(d.packingWay, 180),
    countryOfOrigin: plain(d.countryOfOrigin, 180),
    port: plain(d.port, 160),
    boxItems: plain(d.boxItems, 400),
    samplePolicy: plain(d.samplePolicy, 300),
    deliveryWays,
    docs: {
      colorPages: parseDocs(d.colorPages, 'E-catalogue'),
      brochure: parseDocs(d.brochure, 'Operation Manual'),
      certificate: parseDocs(d.certificate, 'Certificate')
    },
    optionGroups: parseOptionGroups(d.productSelectionKeyVOList),
    descriptionHtml,
    descriptionExcerpt,
    coreAdvantages: parseAttributes(d.productAttrGmlyInfoList),
    specRows: buildSpecRows(d, certifications, deliveryWays),
    faq,
    seoTitle,
    seoDescription,
    seoKeywords
  }

  return { status: 'ok', product, canonicalSlugPath: '' }
}

type DetailApi = Pick<ApiClient, 'get' | 'post'>

export interface FetchProductDetailInput {
  id?: string
  modelSlug?: string
  idHint?: string
  siteId: 0 | 1
  signal: AbortSignal
  timeout: number
  allowPrivate?: boolean
}

function isNotFoundError(err: unknown): boolean {
  return err instanceof ApiError && err.status === 404
}

/**
 * Fetch public product detail + auxiliary SEO under one bounded deadline.
 * - Fixed ID (or slug with idHint): getDetail + seo in parallel.
 * - Slug without idHint: resolve model -> ID, then parallel getDetail + seo.
 * - SEO failure never fails a valid product page.
 * - Public SSR never forwards credentials (withToken: false).
 */
export async function fetchProductDetail(
  api: DetailApi,
  input: FetchProductDetailInput
): Promise<ProductDetailResult> {
  const deadline = createApiDeadline(input.timeout, input.signal)
  const withToken = input.allowPrivate === true
  const detailOpt: ApiRequestConfig = {
    withToken,
    timeout: input.timeout,
    fetchOptions: { signal: deadline, retry: 0 }
  }
  const seoOpt: ApiRequestConfig = {
    withToken: false,
    timeout: input.timeout,
    fetchOptions: { signal: deadline, retry: 0 }
  }
  const exNation = String(input.siteId)

  try {
    let resolvedId = input.id && isValidProductId(input.id)
      ? input.id
      : (input.idHint && isValidProductId(input.idHint) ? input.idHint : '')

    if (!resolvedId) {
      const model = plain(input.modelSlug, 240)
      if (!model) return { status: 'missing', product: null, canonicalSlugPath: '' }
      const slugRes = await api.get(PRODUCT_DETAIL_API.byModel, {
        ...detailOpt,
        query: { model, exNation }
      })
      const slugData = rec(unwrapData(slugRes))
      const candidateId = str(slugData.id ?? slugData.productId)
      if (!candidateId || !isValidProductId(candidateId)) {
        return { status: 'missing', product: null, canonicalSlugPath: '' }
      }
      resolvedId = candidateId
    }

    const [detailRes, seoRes] = await Promise.all([
      api.get(PRODUCT_DETAIL_API.detail, {
        ...detailOpt,
        query: { id: resolvedId, exNation }
      }),
      api.get(PRODUCT_DETAIL_API.seo + encodeURIComponent(resolvedId), seoOpt).catch(() => null)
    ])

    return normalizeProductDetail(detailRes, seoRes, input.siteId, input.allowPrivate === true)
  } catch (err: unknown) {
    if (isNotFoundError(err)) {
      return { status: 'missing', product: null, canonicalSlugPath: '' }
    }
    return { status: 'error', product: null, canonicalSlugPath: '' }
  }
}

/**
 * Post-hydration read-only product recommendations (never blocks SSR, never retried).
 */
export async function fetchProductRecommendations(
  api: Pick<ApiClient, 'post'>,
  input: { productId: string; siteId: 0 | 1; signal: AbortSignal; timeout: number; allowPrivate?: boolean }
): Promise<ProductRecommendationItem[]> {
  if (!isValidProductId(input.productId)) return []
  const deadline = createApiDeadline(input.timeout, input.signal)
  try {
    const raw = await api.post(
      PRODUCT_DETAIL_API.recommendations,
      {
        pageNum: 1,
        pageSize: 4,
        productId: input.productId,
        exNation: String(input.siteId)
      },
      {
        withToken: false,
        timeout: input.timeout,
        fetchOptions: { signal: deadline, retry: 0 }
      }
    )
    const obj = rec(raw)
    const data = unwrapData(raw)
    const rows = Array.isArray(obj.rows)
      ? obj.rows
      : Array.isArray(data)
        ? data
        : Array.isArray(rec(data).rows)
          ? (rec(data).rows as unknown[])
          : []

    return rows.slice(0, 8).flatMap((entry) => {
      const p = rec(entry)
      const id = str(p.productId ?? p.id)
      const name = plain(p.productName, 300)
      const isPrivate = isTruthyFlag(p.isPrivate)
      if (!id || !isValidProductId(id) || !name || (isPrivate && !input.allowPrivate)) return []
      return [{
        id,
        name,
        model: plain(p.productModel, 180),
        image: safeHomeMedia(p.mainImgUrl),
        langCode: str(p.langCode),
        productTypes: str(p.productTypes),
        productPrice: positiveMoney(p.productPrice),
        activityPrice: positiveMoney(p.activityPrice),
        activityId: str(rec(p.activityVo).id),
        solutionId: str(p.solutionId),
        solutionName: plain(p.solutionName, 200),
        isPrivate
      }]
    })
  } catch {
    return []
  }
}
