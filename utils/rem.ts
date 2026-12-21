export const SHOP_WIN_W_THRESHOLD = 750

export function computeShopRootFontSize(clientWidth: number): string {
  if (!Number.isFinite(clientWidth) || clientWidth <= 0) return ''
  if (clientWidth > SHOP_WIN_W_THRESHOLD) {
    return `${clientWidth / 19.2}px`
  }
  return `${clientWidth / 7.5}px`
}
