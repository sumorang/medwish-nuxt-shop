export function pushShopTrackEvent(event: string, params: Record<string, unknown> = {}): void {
  if (typeof window === 'undefined') return
  const dataLayer = (window as unknown as { dataLayer?: Record<string, unknown>[] }).dataLayer
  if (Array.isArray(dataLayer)) {
    dataLayer.push({ event, ...params })
  }
}

export function trackWhatsAppClick(source = 'unknown'): void {
  pushShopTrackEvent('whatsapp_click', { elementId: 'whatsapp', source })
}

export function trackLanguageSwitch(lang: string): void {
  pushShopTrackEvent('language_switch', { language: lang })
}
