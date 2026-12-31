// A previously installed legacy root worker may control a Nuxt document.
// Request the normal browser update; never unregister arbitrary workers,
// clear user caches, or force a reload during an active page/transaction.
export default defineNuxtPlugin(() => {
  if (useRuntimeConfig().public.hybridHandoffEnabled !== true || !('serviceWorker' in navigator)) return
  onNuxtReady(() => {
    void navigator.serviceWorker.getRegistration('/').then(reg => {
      const worker = reg?.active ?? reg?.waiting ?? reg?.installing
      if (!reg || !worker || reg.scope !== `${location.origin}/` || worker.scriptURL !== `${location.origin}/sw.js`) return
      return reg.update()
    }).catch(() => { /* Offline or browser denied; no forced reload. */ })
  })
})
