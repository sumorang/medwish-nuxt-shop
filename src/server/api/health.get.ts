export default defineEventHandler(() => {
  const config = useRuntimeConfig()
  return {
    status: 'ok',
    service: 'medwish-nuxt-shop',
    timestamp: Date.now(),
    version: config.public.appVersion
  }
})
