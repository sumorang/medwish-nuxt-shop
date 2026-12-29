import type { SiteCode } from '~/types'
import type { DeferredFeatureKey } from '~/types/shop'

export type HomeBannerDevice = 'pc' | 'mobile'
export type HomeBannerType = 1 | 2
export type HomeSectionFetchStatus = 'ok' | 'empty' | 'error'

export interface HomeBannerItem {
  id: string | number
  imgUrl: string
  url: string
  pagePlusImage?: string
  title?: string
  alt?: string
}

export interface HomeQuickEntry {
  key: 'financial' | 'city-partner' | 'ar-showroom' | 'live'
  label: string
  path: string
  feature: DeferredFeatureKey
}

export interface HomeAboveFoldData {
  siteCode: SiteCode
  siteId: 0 | 1
  device: HomeBannerDevice
  banners: HomeBannerItem[]
  advertisement: HomeBannerItem | null
  bannersStatus: HomeSectionFetchStatus
  adStatus: HomeSectionFetchStatus
}
