import type { DeviceInfo } from '~/types'

/**
 * 设备识别中间件（服务端）
 * 按 User-Agent 做初始设备估算，写入 event.context.device。
 *
 * 与旧项目逻辑保持一致：
 * - 旧项目 App.vue 用 /iphone|ipad|ipod|android/ 判移动（isPc）
 * - 旧项目实际组件切换用 winW > 750（宽度）
 * 本中间件输出 estimatedWidth，使 SSR 的 winW>750 判定与水合后一致。
 */
export default defineEventHandler((event) => {
  const ua = (event.node.req.headers['user-agent'] || '').toLowerCase()

  let device: DeviceInfo
  if (!ua) {
    // UA 缺失：默认 PC
    device = { type: 'pc', estimatedWidth: 1920, source: 'default' }
  } else {
    // 手机：iphone / ipod / android mobile
    const isPhone = /iphone|ipod|android.*mobile|windows phone/.test(ua)
    // 平板：ipad / android（非 mobile）
    const isTablet = /ipad|android(?!.*mobile)|tablet/.test(ua)

    if (isPhone) {
      device = { type: 'mobile', estimatedWidth: 375, source: 'ua' }
    } else if (isTablet) {
      // 平板按宽度归 PC（旧项目 winW>750 → PC）
      device = { type: 'pc', estimatedWidth: 768, source: 'ua' }
    } else {
      device = { type: 'pc', estimatedWidth: 1920, source: 'ua' }
    }
  }

  event.context.device = device
})
