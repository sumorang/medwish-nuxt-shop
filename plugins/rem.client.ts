import { computeShopRootFontSize } from '~/utils/rem'

export default defineNuxtPlugin((nuxtApp) => {
  let lastWidth = 0
  let frameId = 0
  const applyRootFontSize = () => {
    const layoutWidth = document.documentElement.clientWidth
    // On mobile innerWidth may temporarily expand to fit overflowing content.
    // The root client width reflects the actual CSS layout viewport.
    const isMobileViewport = window.matchMedia('(max-width: 750px)').matches
    const width = isMobileViewport && layoutWidth > 0 ? layoutWidth : window.innerWidth
    if (width === lastWidth) return
    const next = computeShopRootFontSize(width)
    if (next) {
      document.documentElement.style.fontSize = next
      lastWidth = width
    }
  }

  // Mobile layout viewport can settle after the initial resize callback.
  // Re-read the real width on the next rendering frame and on root/visual viewport changes.
  // Do not change the existing breakpoint or font-size formula.
  const syncRootFontSize = () => {
    applyRootFontSize()
    if (frameId) return
    frameId = window.requestAnimationFrame(() => {
      frameId = 0
      applyRootFontSize()
    })
  }

  syncRootFontSize()
  window.addEventListener('resize', syncRootFontSize, { passive: true })
  window.addEventListener('orientationchange', syncRootFontSize, { passive: true })
  window.addEventListener('pageshow', syncRootFontSize, { passive: true })
  window.visualViewport?.addEventListener('resize', syncRootFontSize, { passive: true })
  document.addEventListener('DOMContentLoaded', syncRootFontSize, { passive: true })
  nuxtApp.hook('app:mounted', syncRootFontSize)
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(syncRootFontSize) : null
  observer?.observe(document.documentElement)

  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      observer?.disconnect()
      if (frameId) window.cancelAnimationFrame(frameId)
      window.removeEventListener('resize', syncRootFontSize)
      window.removeEventListener('orientationchange', syncRootFontSize)
      window.removeEventListener('pageshow', syncRootFontSize)
      window.visualViewport?.removeEventListener('resize', syncRootFontSize)
      document.removeEventListener('DOMContentLoaded', syncRootFontSize)
    })
  }
})
