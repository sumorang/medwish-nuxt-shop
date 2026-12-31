<script setup lang="ts">
import { setResponseStatus, setHeader } from 'h3'
import { catalogOwns } from '~/config/catalog-routing.mjs'
import { readLegacyToken } from '~/config/hybrid-handoff.mjs'
import { DEFAULT_API_TIMEOUT_MS } from '~/config/api'
import { catalogSpec, fetchCatalog, catalogFailure, catalogUserId, CATALOG_SSR_TIMEOUT_MS, CATALOG_PC_SIZES, CATALOG_SORTS, type CatalogNav, type CatalogResult } from '~/api/shop/catalog'
import { fetchCategoryTree } from '~/api/shop/category'
import type { HomeProduct } from '~/api/shop/home-content'
import { buildCategoryTarget, slugifyCategoryLabel } from '~/utils/shop-navigation'
import { formatPrice } from '~/utils/price'
import { useAppStore } from '~/stores/app'
import type { ShopRouteTarget } from '~/types/shop'
import type { CatalogPageSeo } from '~/types/catalog'
import CatalogProductImage from '~/components/catalog/CatalogProductImage.vue'

definePageMeta({
  validate: (route) => {
    const config = useRuntimeConfig()
    const path = route.path.startsWith('/mx/') ? route.path.slice(3) : route.path
    return config.public.catalogEnabled === true && config.public.hybridHandoffEnabled === true
      && !Object.hasOwn(route.query, 'picSearchVal')
      && catalogOwns(path + route.fullPath.slice(route.path.length), { catalogEnabled: true, catalogCategoryPaths: config.public.catalogCategoryPaths })
  },
  seo: { title: 'Products' },
  shopLayout: { headWrap: true, headWrapObj: { headWrapPerch: true, backBtnShow: true, navStairShow: true } },
})

const route = useRoute()
const api = useNuxtApp().$api
const { requestContext } = useSite()
const { isPc } = useDevice()
const store = useAppStore()
const navigation = useShopNavigation()
const event = import.meta.server ? useRequestEvent() : undefined
const budget = import.meta.server ? CATALOG_SSR_TIMEOUT_MS : DEFAULT_API_TIMEOUT_MS
const logicalPath = computed(() => route.path.startsWith('/mx/') ? route.path.slice(3) : route.path)
const mx = computed(() => route.path.startsWith('/mx/') || requestContext.value?.matchedBy === 'mx-host')
const code = computed(() => mx.value ? 'mx' as const : 'main' as const)
const searchParams = () => new URLSearchParams(route.fullPath.split('#', 1)[0]?.split('?').slice(1).join('?') || '')
const spec = computed(() => catalogSpec(logicalPath.value, searchParams(), mx.value ? 1 : 0, isPc.value))
const scope = computed(() => JSON.stringify(spec.value))
const dataKey = computed(() => 'catalog-list:' + scope.value)
let publicController: AbortController | undefined

async function getTree(s: typeof spec.value, signal: AbortSignal) {
  const targetSite = s.siteId === 1 ? 'mx' : 'main'
  if (store.navLoadedForSite === targetSite && store.navTreeList.length) return store.navTreeList
  if (s.mode !== 'regular' || (s.path === '/product' && !s.categoryIds)) return []
  return fetchCategoryTree(api, { timeout: budget, fetchOptions: { retry: 0, signal } })
}

const request = useAsyncData(dataKey, async () => {
  publicController?.abort()
  const controller = new AbortController()
  publicController = controller
  const target = spec.value, key = scope.value
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(budget)])
  const tree = await getTree(target, signal)
  const value = await fetchCatalog(api, target, tree, signal, budget)
  return { key, result: value }
}, {
  getCachedData: (key, app) => app.isHydrating ? app.payload.data[key] : undefined,
})
const publicResult = computed(() => request.data.value?.key === scope.value ? request.data.value.result : undefined)

// Authorized results live only in this mounted component, never in Nuxt payload
// or server-side shared state. A different token/scope immediately hides them.
const member = shallowRef<{key:string; token:string; result:CatalogResult; userId:string}>()
const token = ref('')
const mounted = ref(false)
let memberController: AbortController | undefined
let moreController: AbortController | undefined
const extra = shallowRef<{key:string; token:string; page:number; items: HomeProduct[]}>()
const loadingMore = ref(false)
const moreError = ref(false)
function readToken() { try { return readLegacyToken(window.localStorage) } catch { return '' } }
function updateToken() { token.value = readToken() }
async function refreshMember() {
  memberController?.abort()
  member.value = undefined
  if (!mounted.value || !token.value) return
  const controller = new AbortController()
  memberController = controller
  const target = spec.value, key = scope.value, auth = token.value
  const userId = await catalogUserId(api, controller.signal, DEFAULT_API_TIMEOUT_MS)
  if (!userId || controller.signal.aborted || scope.value !== key || readToken() !== auth) return
  const tree = await getTree(target, controller.signal)
  const result = await fetchCatalog(api, target, tree, controller.signal, DEFAULT_API_TIMEOUT_MS, userId)
  if (!controller.signal.aborted && key === scope.value && readToken() === auth && result.status === 'ok') member.value = {key, token: auth, result, userId}
}
const activeMember = computed(() => member.value?.key === scope.value && member.value.token === token.value ? member.value : undefined)
const result = computed(() => activeMember.value?.result ?? publicResult.value ?? catalogFailure(spec.value))
const pending = computed(() => !publicResult.value || request.pending.value)
const shown = computed(() => [...result.value.items, ...(extra.value?.key === scope.value && extra.value.token === token.value ? extra.value.items : [])])
const lastPage = computed(() => Math.max(1, Math.ceil(result.value.total / spec.value.pageSize)))
const pageNumbers = computed(() => {
  const from = Math.max(1, Math.min(spec.value.pageNum - 2, lastPage.value - 4))
  return Array.from({length: Math.min(5,lastPage.value)}, (_,i)=>from+i)
})
const jump = ref(String(spec.value.pageNum))
function resetMore() {
  moreController?.abort(); extra.value = undefined; loadingMore.value = false; moreError.value = false
}
watch([scope, token], () => { resetMore(); void refreshMember(); jump.value = String(spec.value.pageNum) }, {flush:'sync'})
watch(activeMember, resetMore)
onMounted(() => {
  mounted.value = true
  updateToken()
  window.addEventListener('storage',updateToken)
  window.addEventListener('focus',updateToken)
  window.addEventListener('pageshow',updateToken)
})
onBeforeUnmount(() => {
  publicController?.abort(); memberController?.abort(); moreController?.abort()
  if (import.meta.client) {
    window.removeEventListener('storage',updateToken);window.removeEventListener('focus',updateToken);window.removeEventListener('pageshow',updateToken)
  }
})
await request
if (event && publicResult.value?.status !== 'ok') {
  setResponseStatus(event, publicResult.value?.status === 'missing' ? 404 : 503)
  if (publicResult.value?.status !== 'missing') setHeader(event, 'Retry-After', 30)
}
if (event) setHeader(event, 'Cache-Control', 'private, no-store')

const seo = useState<CatalogPageSeo | null>('catalog-page-seo', () => null)
const seoScope = computed(() => code.value + ':' + route.fullPath.split('#',1)[0])
watchEffect(() => {
  const data = publicResult.value
  const s = spec.value
  // Only anonymous content controls metadata. Do not carry arbitrary tracking
  // or credential parameters into the canonical URL.
  const params = new URLSearchParams()
  const q = searchParams()
  if (s.path === '/product') {
    for (const k of ['pageFlag','brandId','searchVal','flag','id','brandSignId','solutionFlag','solutionCategoryId']) {
      const value = q.get(k)
      if (value) params.set(k,value)
    }
  } else if(s.mode==='activity' && s.id) {
    if (q.has('flag')) params.set('flag','index')
    if (q.has('id')) params.set('id',s.id)
  }
  if (s.pageNum>1) params.set('pageNum',String(s.pageNum))
  if (q.has('pageSize')) params.set('pageSize',String(s.pageSize))
  seo.value = { scope: seoScope.value, title: data?.seoTitle || data?.title || s.title,
    description:data?.description || '', keywords:data?.keywords || '', noindex: !data || data.status !== 'ok',
    search: params.size ? '?' + params.toString() : '' }
})

function logicalTarget(target: ShopRouteTarget) {
  const path = target.path.startsWith('/mx/') ? target.path.slice(3) : target.path
  const suffix = target.rawSuffix ?? (target.query ? '?' + new URLSearchParams(target.query).toString() : '')
  return path + suffix
}
function href(target: ShopRouteTarget) {
  const logical = logicalTarget(target)
  if (requestContext.value?.matchedBy === 'mx-host' && !navigation.isMigratedPath('/mx'+logical)) return undefined
  return (requestContext.value?.requestBasePath === '/mx' ? '/mx' : '') + logical
}
function categoryTarget(nav: CatalogNav):ShopRouteTarget {
  if(nav.node) return buildCategoryTarget(nav.node,'',nav.ancestors ?? [])
  return {path:logicalPath.value,query:{...Object.fromEntries(searchParams()), [spec.value.mode==='brand'?'brandSignId':'solutionCategoryId']:nav.id, pageNum:'1'}}
}
const categories = computed<CatalogNav[]>(() => result.value.nav)
const topCategories = computed<CatalogNav[]>(()=>store.navLoadedForSite===code.value ? store.navTreeList.map(node=>({id:String(node.id),label:node.label,node})) : [])
function detailTarget(p:HomeProduct, quotation=false):ShopRouteTarget {
  if (!quotation && p.langCode && store.navLoadedForSite===code.value) {
    const chain=store.navTreeObjId[p.productTypes]?.crumbsArr ?? []
    const parts=[...chain.map(i=>store.navTreeObjId[String(i)]?.langCode || ''),p.langCode].map(slugifyCategoryLabel).filter(Boolean)
    const path='/'+parts.join('/')
    if(parts.length && !navigation.isMigratedPath((mx.value?'/mx':'')+path)) return {path}
  }
  return {path:'/product-detail',query:{id:p.id,...(quotation?{action:'quotation'}:{})}}
}
function open(event:MouseEvent,target:ShopRouteTarget) {
  if(href(target) && (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button!==0))return
  event.preventDefault()
  void navigation.navigateOrDefer(target,'category',true)
}
async function changeQuery(updates:Record<string,string>) {
  await navigateTo({path:route.path,query:{...route.query,...updates},hash:''})
}
function pageHref(page:number) {return href({path:logicalPath.value,query:{...Object.fromEntries(searchParams()),pageNum:String(page),pageSize:String(spec.value.pageSize)}})}
function pageClick(e:MouseEvent,page:number) {
  if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
  e.preventDefault(); if(page>=1&&page<=lastPage.value)void changeQuery({pageNum:String(page),pageSize:String(spec.value.pageSize)})
}
function goPage(){const n=Number(jump.value);if(!Number.isInteger(n)||n<1||n>lastPage.value){jump.value=String(spec.value.pageNum);return}void changeQuery({pageNum:String(n),pageSize:String(spec.value.pageSize)})}
async function loadMore() {
  if (loadingMore.value) return
  const next = (extra.value?.page ?? spec.value.pageNum) + 1
  if (next>lastPage.value) return
  const controller = new AbortController(), key=scope.value, auth=token.value
  moreController=controller;loadingMore.value=true;moreError.value=false
  const target={...spec.value,pageNum:next}
  try {
    const tree=await getTree(target,controller.signal)
    const value=await fetchCatalog(api,target,tree,controller.signal,DEFAULT_API_TIMEOUT_MS,activeMember.value?.userId || '')
    if(controller.signal.aborted||scope.value!==key||token.value!==auth)return
    if(value.status!=='ok'){moreError.value=true;return}
    extra.value={key,token:auth,page:next,items:[...(extra.value?.items??[]),...value.items]}
  } finally {if(moreController===controller)loadingMore.value=false}
}
const hasMore = computed(()=>(extra.value?.page??spec.value.pageNum)<lastPage.value)
const money=(value:number)=>formatPrice(value,store.currency,store.currencyRateObj)
</script>

<template>
  <section class="catalog" :class="isPc?'catalog-pc':'catalog-h5'" data-testid="catalog-list" :data-site-code="code" :data-status="pending?'pending':result.status">
    <nav class="crumbs" aria-label="Breadcrumb"><a :href="href({path:'/index'})" @click="open($event,{path:'/index'})">Home</a> / <a :href="href({path:'/product'})" @click="open($event,{path:'/product'})">Products</a> / {{ result.title }}</nav>
    <nav v-if="!isPc && spec.mode!=='brand' && topCategories.length" class="category-strip" aria-label="Product categories">
      <a v-for="item in topCategories" :key="item.id" :href="href(categoryTarget(item))" @click="open($event,categoryTarget(item))"><CatalogProductImage :src="item.node?.imgUrl || item.node?.pic || ''" :alt="item.label" /><span>{{item.label}}</span></a>
    </nav>
    <div v-if="!categories.length" class="heading">
      <img v-if="result.brandImage" class="brand-logo" :src="result.brandImage" :alt="result.title">
      <h1>{{ result.title }}</h1>
      <p v-if="result.description" class="description">{{ result.description }}</p>
    </div>
    <div class="catalog-body" :class="{ 'with-nav': categories.length }">
      <aside v-if="categories.length" class="catalog-nav" aria-label="Categories">
        <h2 v-if="isPc">{{ spec.mode==='brand'?'Brands':'Categories' }}</h2>
        <a v-for="item in categories" :key="item.id" :href="href(categoryTarget(item))" :class="{selected:result.selectedId===item.id}" @click="open($event,categoryTarget(item))">{{ item.label }}</a>
      </aside>
      <div class="results">
        <div v-if="categories.length" class="heading"><img v-if="result.brandImage" class="brand-logo" :src="result.brandImage" :alt="result.title"><h1>{{ result.title }}</h1><p v-if="result.description" class="description">{{ result.description }}</p></div>
        <details v-if="publicResult?.faq.length" class="faq"><summary>FAQ</summary><details v-for="(item,i) in publicResult.faq" :key="i"><summary>{{item.name}}</summary><p>{{item.text}}</p></details></details>
        <div class="toolbar">
          <label class="sort">Sort by <select :value="spec.sort" @change="changeQuery({sort:($event.target as HTMLSelectElement).value,pageNum:'1'})"><option v-for="(item,i) in CATALOG_SORTS" :key="i" :value="i">{{ item[0] }}</option></select></label>
        </div>
        <p v-if="pending" role="status">Loading products…</p>
        <div v-else-if="result.status!=='ok'" class="empty" role="status"><p>{{ result.status==='missing'?'Category not found.':'Products are temporarily unavailable.' }}</p><button v-if="result.status==='error'" @click="request.refresh()">Try again</button></div>
        <p v-else-if="!shown.length" class="empty" data-testid="catalog-empty">No products found.</p>
        <template v-else>
          <p class="count">{{ result.total }} products</p>
          <div class="product-grid" data-testid="catalog-products">
            <article v-for="(product,i) in shown" :key="product.id+':'+i" class="product-card">
              <a :href="href(detailTarget(product))" @click="open($event,detailTarget(product))" class="product-link">
                <div class="product-image"><CatalogProductImage :src="product.image" :alt="product.name" /></div>
                <h2>{{ product.name }} {{ product.model }}</h2><span v-if="product.isPrivate" class="private-label">private</span>
              </a>
              <p v-if="product.activityPrice || product.productPrice" class="price">{{ money((product.activityPrice || product.productPrice)!) }} <del v-if="product.activityPrice && product.productPrice && product.activityPrice!==product.productPrice && !['17','18'].includes(product.activityId)">{{money(product.productPrice)}}</del></p>
              <a v-else class="quotation" :href="href(detailTarget(product,true))" @click="open($event,detailTarget(product,true))">Get Quote</a>
            </article>
          </div>
          <nav v-if="isPc" class="pagination" aria-label="Pagination">
            <span>Total {{ result.total }}</span>
            <select :value="spec.pageSize" aria-label="Items per page" @change="changeQuery({pageSize:($event.target as HTMLSelectElement).value,pageNum:'1'})"><option v-for="n in CATALOG_PC_SIZES" :key="n" :value="n">{{ n }}/page</option></select>
            <a v-if="spec.pageNum>1" :href="pageHref(spec.pageNum-1)" @click="pageClick($event,spec.pageNum-1)" aria-label="Previous page">‹</a>
            <a v-for="n in pageNumbers" :key="n" :href="pageHref(n)" :aria-current="n===spec.pageNum?'page':undefined" @click="pageClick($event,n)">{{ n }}</a>
            <a v-if="spec.pageNum<lastPage" :href="pageHref(spec.pageNum+1)" @click="pageClick($event,spec.pageNum+1)" aria-label="Next page">›</a>
            <form @submit.prevent="goPage"><label>Go to <input v-model="jump" aria-label="Page number" inputmode="numeric"></label></form>
          </nav>
          <div v-else-if="hasMore" class="mobile-more">
            <a v-if="!loadingMore" :href="pageHref((extra?.page??spec.pageNum)+1)" @click.prevent="loadMore">{{moreError?'Try again':'Load more'}}</a><span v-else>Loading…</span>
          </div>
        </template>
      </div>
    </div>
  </section>
</template>

<style scoped>
.catalog{max-width:1200px;width:96%;margin:0 auto;padding:18px 0 36px;color:#333;box-sizing:border-box}
.crumbs{font-size:13px;color:#666;margin-bottom:16px}.crumbs a{color:#008016}.heading{padding:16px 0}.heading h1{margin:0;font-size:26px;font-weight:500;color:#008016}.description{white-space:pre-line;color:#666;line-height:1.55;margin:8px 0}
.catalog-body{display:flex;gap:16px;align-items:flex-start}.catalog-nav{width:210px;flex:none;background:white;padding:12px;box-sizing:border-box;border:1px solid #eee}.catalog-nav h2{margin:0 0 10px;font-size:18px}.catalog-nav a{display:block;padding:10px 8px;color:#333;cursor:pointer;border-bottom:1px solid #eee}.catalog-nav a:hover,.catalog-nav a.selected{color:#008016}
.results{flex:1;min-width:0}.toolbar{display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap;padding:12px;background:#f5f7f5}.catalog-search{display:flex;gap:6px;flex:1;max-width:440px}.catalog-search input{min-width:0;flex:1;padding:8px 10px;border:1px solid #ccc;background:#fff}.catalog button,.mobile-more a{background:#008016;border:1px solid #008016;color:white;padding:8px 16px;cursor:pointer}.sort select,.pagination select,.pagination input{border:1px solid #ddd;background:#fff;padding:8px;font:inherit}.count{font-size:13px;color:#666;margin:12px 0}
.product-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.with-nav .product-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
.product-card{min-width:0;border:1px solid #eee;padding:10px;background:white;display:flex;flex-direction:column}.product-link{color:#333;display:block;flex:1;cursor:pointer}.product-image{aspect-ratio:1;background:white;overflow:hidden}.product-card h2{font-size:15px;line-height:1.4;margin:10px 0 4px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.model{color:#888;font-size:12px;margin:0}.price{font-size:20px;color:#f86339;font-weight:700;margin:10px 0 0}.quotation{color:#008016;margin-top:10px;cursor:pointer}
.pagination{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:8px;margin-top:24px}.pagination a{height:40px;min-width:40px;display:grid;place-items:center;border-radius:8px;background:#f5f7fa;color:#333;cursor:pointer}.pagination a[aria-current]{background:#ddd}.pagination input{width:84px;box-sizing:border-box;height:40px}.empty{padding:56px 10px;text-align:center;color:#666}.faq{margin-top:24px;border-top:1px solid #ddd;padding-top:15px}.faq details{padding:10px 0;border-bottom:1px solid #eee}.faq summary{cursor:pointer}
.catalog-h5{width:100%;padding:10px 8px 24px}.catalog-h5 .heading{padding:7px 0}.catalog-h5 .heading h1{font-size:19px}.catalog-h5 .catalog-body{display:block}.catalog-h5 .catalog-nav{width:100%;display:flex;overflow-x:auto;white-space:nowrap;padding:3px 0;margin-bottom:8px}.catalog-h5 .catalog-nav a{padding:8px;border:0}.catalog-h5 .toolbar{padding:6px;gap:6px}.catalog-h5 .catalog-search{flex-basis:100%;max-width:none}.catalog-h5 .sort{font-size:13px}.catalog-h5 .product-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.catalog-h5 .product-card{padding:6px}.catalog-h5 .product-card h2{font-size:13px}.catalog-h5 .price{font-size:15px}.mobile-more{text-align:center;margin-top:16px}
.catalog-pc .heading h1{font-size:24px;font-weight:700;color:#000;line-height:28px}.catalog-pc .catalog-nav{width:calc((100% - 60px)/4);max-width:285px}.catalog-pc .product-grid{gap:20px}.catalog-pc .product-image{height:310px;aspect-ratio:auto}.catalog-pc .product-card{padding:0;border:0}.catalog-pc .product-card h2{padding:0 8px}.catalog-pc .price{padding:0 8px}.catalog-pc .toolbar{justify-content:flex-end;background:transparent}.brand-logo{float:left;width:100px;height:70px;object-fit:contain;margin-right:12px}.heading{display:flow-root}.category-strip{display:flex;overflow-x:auto;gap:4px;margin-bottom:10px}.category-strip a{flex:0 0 72px;text-align:center;font-size:11px;color:#333;cursor:pointer}.category-strip img{height:52px;width:52px;margin:0 auto;object-fit:contain}.category-strip span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.price del{color:#999;font-size:12px;font-weight:400}.private-label{font-size:11px;color:#008016}.faq{margin:8px 0;padding:8px 0;border-bottom:1px solid #ddd}.faq>summary{font-weight:600}.catalog-h5 .toolbar{justify-content:flex-end;background:transparent}
@media (max-width:1200px){.catalog-pc .product-image{height:4.9rem}}
</style>
