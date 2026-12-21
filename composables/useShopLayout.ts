import { computed } from 'vue'
import { useRoute } from 'vue-router'
import type { ShopLayoutMeta, ShopPageMeta } from '~/types/shop'

const DEFAULT_SHOP_META: ShopLayoutMeta = {
  headWrap: false,
  headWrapPerch: true,
  homeFlag: false,
  backBtnShow: false,
  navStairShow: false,
  wathsappBtnShow: false,
  navBtnShow: false,
  moreMenuShow: false,
  navBarTitle: '',
  crumbsTitle: '',
  layoutBg: '',
  bgColor: '',
  scrollTopOffset: false,
  bubbleFlag: false,
}

/**
 * 读取并归一化当前路由 definePageMeta().shopLayout 配置。
 * 不访问 window/document，SSR 与水合输出一致。
 */
export function useShopLayout() {
  const route = useRoute()

  const shopMeta = computed<ShopLayoutMeta>(() => {
    const raw = (route.meta?.shopLayout as ShopPageMeta | undefined) ?? {}
    const {
      headWrapObj,
      navBarTitle,
      crumbsTitle,
      layoutBg,
      bgColor,
      ...rest
    } = raw
    return {
      ...DEFAULT_SHOP_META,
      ...rest,
      ...(headWrapObj ?? {}),
      navBarTitle: navBarTitle ?? '',
      crumbsTitle: crumbsTitle ?? headWrapObj?.crumbsTitle ?? '',
      layoutBg: layoutBg ?? '',
      bgColor: bgColor ?? '',
    }
  })

  const showMobileHeader = computed(() => shopMeta.value.headWrap)
  const showMobileNavBar = computed(
    () => !shopMeta.value.headWrap && Boolean(shopMeta.value.navBarTitle)
  )
  const layoutBgClass = computed(() => shopMeta.value.layoutBg)
  const contentStyle = computed(() =>
    shopMeta.value.bgColor ? { backgroundColor: shopMeta.value.bgColor } : undefined
  )

  return {
    shopMeta,
    showMobileHeader,
    showMobileNavBar,
    layoutBgClass,
    contentStyle,
  }
}
