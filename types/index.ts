// 站点配置类型
export interface SiteConfig {
  /** 站点 ID：0 主站 / 1 墨西哥站 */
  siteId: number
  /** 站点代码 */
  siteCode: string
  /** 站点名称 */
  siteName: string
  /** 基础路径：/ 或 /mx */
  basePath: string
  /** 语言 */
  language: string
  /** 币种 */
  currency: string
}

// 设备类型
export interface DeviceInfo {
  /** 设备类型：pc / mobile */
  type: 'pc' | 'mobile'
  /** 服务端预估宽度（用于 winW>750 判断，保证 SSR 与水合一致） */
  estimatedWidth: number
  /** 判断来源：ua / default */
  source: 'ua' | 'default'
}

// 扩展 H3 event context
declare module 'h3' {
  interface H3EventContext {
    site?: SiteConfig
    device?: DeviceInfo
  }
}
