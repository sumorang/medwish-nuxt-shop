import type { ApiClient, ApiRequestConfig } from '~/types/api'
import type { HomeProduct } from '~/api/shop/home-content'
import type { NavTreeNode } from '~/types/shop'
import { buildCategorySlugPath, collectCategoryIds } from '~/utils/shop-navigation'
import { createApiDeadline } from '~/config/api'
import { safeHomeMedia } from './home-content'

export const CATALOG_SSR_TIMEOUT_MS = 8_000
export const CATALOG_PC_SIZES = [12, 24, 36, 60] as const
export const CATALOG_SORTS = [
  ['Popular First', '', ''], ['Newest Items First', 'create_time', 'desc'],
  ['from A to Z', 'product_name', 'asc'], ['from Z to A', 'product_name', 'desc'],
  ['Price: Low to High', 'product_price', 'asc'], ['Price: High to Low', 'product_price', 'desc'],
] as const
export type CatalogMode = 'regular' | 'activity' | 'brand' | 'solution'
export interface CatalogSpec {
  path: string; mode: CatalogMode; siteId: 0 | 1; pc: boolean; pageNum: number; pageSize: number
  categoryIds: string; search: string; sort: number; title: string; id: string
  brandId: string; brandSignId: string; solutionCategoryId: string
}
export interface CatalogNav { id: string; label: string; node?: NavTreeNode; ancestors?: NavTreeNode[] }
export interface CatalogResult {
  items: HomeProduct[]; total: number; title: string; description: string; seoTitle: string; keywords: string
  faq: { name: string; text: string }[]; nav: CatalogNav[]; brandImage: string
  selectedId: string; categoryId: string; status: 'ok' | 'error' | 'missing'
}
const rec = (x: unknown): Record<string, unknown> => x && typeof x === 'object' && !Array.isArray(x) ? x as Record<string,unknown> : {}
const str = (x: unknown): string => typeof x === 'string' || typeof x === 'number' ? String(x).trim() : ''
const data = (x: unknown): unknown => 'data' in rec(x) ? rec(x).data : x
const plain = (x: unknown, limit = 3000) => str(x).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, limit)
const id = (x: unknown) => /^[a-zA-Z0-9_-]{1,80}$/.test(str(x)) ? str(x) : ''
const ids = (x: unknown) => str(x).split(',').slice(0, 1000).map(id).filter(Boolean).join(',')
const int = (x: unknown, fallback: number, max: number) => /^\d+$/.test(str(x)) && Number(x) >= 1 && Number(x) <= max ? Number(x) : fallback
const money = (x: unknown) => (typeof x === 'number' || typeof x === 'string') && Number.isFinite(Number(x)) && Number(x)>0 ? Number(x) : null

export function catalogSpec(path: string, query: URLSearchParams, siteId: 0|1, pc: boolean): CatalogSpec {
  const flag = query.get('pageFlag')
  const special = path === '/ce-product' ? '2' : path === '/fda-product' ? '3' : ''
  const mode: CatalogMode = path === '/product' && flag === 'brand' ? 'brand' : special || (path === '/product' && query.get('flag') === 'index') ? 'activity' : path === '/product' && query.get('solutionFlag') ? 'solution' : 'regular'
  const raw = int(query.get('pageSize'), pc ? 12 : 20, 60)
  const pageSize = pc && CATALOG_PC_SIZES.some(s => s===raw) ? raw : pc ? 12 : 20
  const sortRaw = query.get('sort') ?? '0'
  const sort = /^[0-5]$/.test(sortRaw) ? Number(sortRaw) : 0
  const search = path === '/product' ? plain(query.get('searchVal'), 200) : ''
  return { path, mode, siteId, pc, pageNum: int(query.get('pageNum'),1,10000), pageSize, sort,
    categoryIds: ids(query.get('id')), search, id: id(query.get('id')?.split(',')[0]) || special,
    brandId: id(query.get('brandId')), brandSignId: id(query.get('brandSignId')),
    solutionCategoryId: id(query.get('solutionCategoryId')),
    title: plain(query.get('titleName') || query.get('brandname'),200) || (special === '2' ? 'CE Products' : special ? 'FDA Products' : search || 'Products'),
  }
}
export function categoryMatch(tree: readonly NavTreeNode[], path: string, categoryId = ''): {node:NavTreeNode, ancestors:NavTreeNode[]} | null {
  const walk = (nodes:readonly NavTreeNode[], ancestors:NavTreeNode[]): {node:NavTreeNode,ancestors:NavTreeNode[]}|null => {
    for (const node of nodes) {
      if (categoryId ? String(node.id) === categoryId : node.langCode && buildCategorySlugPath([...ancestors,node])===path) return {node,ancestors}
      const found = walk(node.children ?? [], [...ancestors,node]); if(found) return found
    }
    return null
  }
  return walk(tree, [])
}
export const catalogFailure = (spec: CatalogSpec, status: 'error'|'missing' = 'error'): CatalogResult => ({
  items:[],total:0,title:spec.title,description:'',seoTitle:'',keywords:'',faq:[],nav:[],brandImage:'',selectedId:'',categoryId:'',status,
})
function faqRows(raw:unknown): CatalogResult['faq'] {
  try { const arr = typeof raw === 'string' ? JSON.parse(raw) : raw
    return Array.isArray(arr) ? arr.slice(0,50).map(x=>({name:plain(rec(x).attrKey,300),text:plain(rec(x).attrValue)})).filter(x=>x.name&&x.text) : []
  } catch { return [] }
}
const rows = (x: unknown): unknown[] => Array.isArray(x) ? x : []
function normalizeProducts(raw: unknown, member: boolean): HomeProduct[] {
  return rows(raw).flatMap(r=>{
    const p=rec(r);const productId=id(p.productId)||id(p.id);const name=plain(p.productName,300); const isPrivate = ['1','true','y'].includes(String(p.isPrivate).toLowerCase())
    if (!productId || !name || (!member && isPrivate)) return []
    return [{id:productId,name,model:plain(p.productModel,180),image:safeHomeMedia(p.mainImgUrl),
      langCode:str(p.langCode),productTypes:id(p.productTypes),productPrice:money(p.productPrice),activityPrice:money(p.activityPrice),
      activityId:id(rec(p.activityVo).id),isPrivate}]
  })
}
type Api=Pick<ApiClient,'get'|'post'>
/** One request budget covers dependencies and list reads; never retry a POST. */
export async function fetchCatalog(api:Api,spec:CatalogSpec,tree:readonly NavTreeNode[],signal:AbortSignal,timeout:number,userId=''):Promise<CatalogResult> {
  const deadline=createApiDeadline(timeout,signal)
  const opt:ApiRequestConfig={withToken:!!userId,timeout,fetchOptions:{signal:deadline,retry:0}}
  const publicOpt={...opt,withToken:false}
  const result:CatalogResult={...catalogFailure(spec),status:'ok'}
  const [,_column,asc]=CATALOG_SORTS[spec.sort]!
  const common={pageNum:spec.pageNum,pageSize:spec.pageSize,exNation:String(spec.siteId),orderByColumn:_column,isAsc:asc}
  const publicMeta = async (promise:Promise<unknown>) => { try {return rec(data(await promise))} catch {return {}} }
  const addMeta=(m:Record<string,unknown>)=>{
    result.description=plain(m.description);result.seoTitle=plain(m.pageTitle,250);result.keywords=plain(m.metaKeywords,350);result.faq=faqRows(m.faq)
  }
  try {
    if(spec.mode==='activity'){
      if(!spec.id) return catalogFailure(spec,'missing')
      const r=rec(data(await api.get('/shop/pm/activity/list/productList',{...opt,query:{...common,id:spec.id,userId}})))
      if(!Array.isArray(r.productVoList)) throw Error('Invalid activity response')
      result.title=plain(r.activityName,200)||spec.title
      result.items=normalizeProducts(r.productVoList,!!userId);result.total=Number(r.productTotal)
    }else if(spec.mode==='brand'){
      if(!spec.brandId) return catalogFailure(spec,'missing')
      const [r,brand,tags]=await Promise.all([
        api.post('/shop/pm/product/list',{...common,newBrandId:spec.brandId,newBrandSignId:spec.brandSignId},opt),
        publicMeta(api.get('/shop/pm/brand/'+encodeURIComponent(spec.brandId),publicOpt)),
        api.post('/shop/pm/sign/signList',{brandId:spec.brandId},publicOpt).then(data).catch(()=>[]),
      ])
      result.title=plain(brand.name,200)||spec.title;result.brandImage=safeHomeMedia(brand.logoUrl); addMeta(brand)
      result.nav=rows(tags).map(x=>({id:id(rec(x).id),label:plain(rec(x).signName,120)})).filter(x=>x.id&&x.label)
      result.selectedId=spec.brandSignId
      const wrap=rec(r); if(!Array.isArray(wrap.rows)) throw Error('Invalid brand list');result.items=normalizeProducts(wrap.rows,!!userId);result.total=Number(wrap.total)
    }else if(spec.mode==='solution'){
      if(!spec.id) return catalogFailure(spec,'missing')
      const solution=rec(data(await api.get('/shop/pm/hospitalSolution/'+encodeURIComponent(spec.id),publicOpt)))
      result.title=plain(solution.solutionName,200)||spec.title;addMeta(solution)
      result.nav=rows(solution.categoryVoList).map(x=>({id:id(rec(x).categoryId),label:plain(rec(x).categoryName,120)})).filter(x=>x.id&&x.label)
      result.selectedId=result.nav.some(x=>x.id===spec.solutionCategoryId)?spec.solutionCategoryId:result.nav[0]?.id||''
      if(!result.selectedId) return catalogFailure(spec,'missing')
      const wrap=rec(await api.post('/shop/pm/hospitalSolution/category/products',{...common,userId,categoryId:result.selectedId},opt))
      if(!Array.isArray(wrap.rows)) throw Error('Invalid solution list');result.items=normalizeProducts(wrap.rows,!!userId);result.total=Number(wrap.total)
    }else{
      const slug=spec.path !== '/product'
      // A slug must resolve against the exact current tree, never against arbitrary query IDs.
      const matched=slug?categoryMatch(tree,spec.path):spec.id?categoryMatch(tree,'',spec.id):null
      if(slug&&!matched) return catalogFailure(spec,tree.length?'missing':'error')
      const categoryIds=matched&&slug?collectCategoryIds(matched.node).map(String).join(','):spec.categoryIds
      result.categoryId=matched?String(matched.node.id):spec.id
      if(matched){result.title=matched.node.label;result.nav=(matched.node.children??[]).map(node=>({id:String(node.id),label:node.label,node,ancestors:[...matched.ancestors,matched.node]}))}
      const metadata=result.categoryId&&!spec.search?publicMeta(api.get('/shop/pm/productType/'+encodeURIComponent(result.categoryId),publicOpt)):Promise.resolve({})
      const [r,m]=await Promise.all([
        api.post('/shop/pm/product/list',{...common,userId,productTypes:spec.search?'':categoryIds,productName:spec.search},opt),metadata,
      ])
      addMeta(m); const wrap=rec(r);if(!Array.isArray(wrap.rows))throw Error('Invalid product list')
      result.items=normalizeProducts(wrap.rows,!!userId);result.total=Number(wrap.total)
    }
    result.items=result.items.slice(0,spec.pageSize)
    result.total=Number.isSafeInteger(result.total)&&result.total>=0?result.total:result.items.length
    return result
  } catch { return catalogFailure(spec) }
}

export async function catalogUserId(api:Api,signal:AbortSignal,timeout:number):Promise<string>{
  try { const info = rec(data(await api.post('/shop/pm/user/getInfo',undefined,{withToken:true,timeout,fetchOptions:{retry:0,signal:createApiDeadline(timeout,signal)}}))); return id(info.userId ?? rec(info.user).userId) }
  catch { return '' }
}
