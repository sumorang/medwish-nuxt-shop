import { computeShopRootFontSize } from '~/utils/rem'

export default defineNuxtPlugin(() => {
  const applyRootFontSize = () => {
    const next = computeShopRootFontSize(window.innerWidth)
    if (next) document.documentElement.style.fontSize = next
  }

  applyRootFontSize()
  window.addEventListener('resize', applyRootFontSize, { passive: true })
  window.addEventListener('orientationchange', applyRootFontSize, { passive: true })
  document.addEventListener('DOMContentLoaded', applyRootFontSize, { passive: true })
})
