import type { DeviceInfo } from '~/types'

const DEFAULT_DEVICE: DeviceInfo = { type: 'pc', estimatedWidth: 1920, source: 'default' }

/** 旧项目 PC/H5 切换阈值：winW > 750 为 PC */
export const WIN_W_THRESHOLD = 750

/**
 * 设备识别 composable
 * - SSR：从请求上下文读取 UA 估算结果
 * - CSR 水合：读取 payload 中同一值，保证一致（避免 hydration mismatch）
 * - mounted 后：读取真实窗口宽度，按 winW>750 更新
 */
export const useDevice = () => {
  const device = useState<DeviceInfo>('device', () => {
    if (import.meta.server) {
      const event = useRequestEvent()
      return event?.context?.device ?? DEFAULT_DEVICE
    }
    return DEFAULT_DEVICE
  })

  // 真实窗口宽度（mounted 后才有值；SSR/水合期间用 estimatedWidth）
  const realWidth = useState<number>('device-real-width', () => 0)

  // 当前用于判断的宽度：mounted 前用 estimatedWidth，mounted 后用真实宽度
  const currentWidth = computed(() => realWidth.value > 0 ? realWidth.value : device.value.estimatedWidth)

  // 是否 PC：winW > 750（与旧项目一致）
  const isPc = computed(() => currentWidth.value > WIN_W_THRESHOLD)
  const isMobile = computed(() => !isPc.value)

  // 记录水合时的初始设备类型（用于测试对比）
  const initialType = useState<string>('device-initial-type', () => device.value.type)

  // mounted 后是否发生设备状态变化
  const changedAfterMount = useState<boolean>('device-changed', () => false)

  return { device, realWidth, currentWidth, isPc, isMobile, initialType, changedAfterMount }
}
