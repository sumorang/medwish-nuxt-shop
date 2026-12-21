<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { SHOP_LINKS } from '~/config/shop-links'
import { trackWhatsAppClick } from '~/utils/track'

const { navigateOrDefer, openExternal, openSiteEntry } = useShopNavigation()
const { notifyDeferred } = useShopDeferred()

const pcTopShow = ref(true)
const downloading = ref(false)

function scrollToTop() {
  if (import.meta.server) return
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function openContactUs() {
  // 未迁移时仅触发统一 shop:deferred，不打开新窗口；迁移进入白名单后恢复新窗口打开
  void openSiteEntry({ path: '/contact-us' }, 'article', { newWindow: true })
}

function openWhatsApp() {
  trackWhatsAppClick('pc_float_toolbar')
  openExternal(SHOP_LINKS.whatsapp)
}

async function downloadDocument() {
  if (downloading.value || import.meta.server) return
  downloading.value = true
  try {
    const response = await fetch(SHOP_LINKS.operationManualPdf)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const blob = await response.blob()
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'Medwish-operation-manual.pdf'
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
  } catch {
    openExternal(SHOP_LINKS.operationManualPdf)
  } finally {
    downloading.value = false
  }
}

const items = [
  { key: 'subscribe', label: 'Subscribe', icon: '✉' },
  { key: 'contact', label: 'Contact Us', icon: '☎' },
  { key: 'whatsapp', label: 'WhatsApp', icon: '💬' },
  { key: 'supplier', label: 'Supplier', icon: '🏢' },
  { key: 'document', label: 'Document', icon: '📄' },
] as const

function handleItem(key: (typeof items)[number]['key']) {
  switch (key) {
    case 'subscribe':
      void notifyDeferred('subscription')
      break
    case 'contact':
      openContactUs()
      break
    case 'whatsapp':
      openWhatsApp()
      break
    case 'supplier':
      openExternal(SHOP_LINKS.supplierLogin)
      break
    case 'document':
      void downloadDocument()
      break
  }
}
</script>

<template>
  <div class="top-fixed-cont" :class="{ 'show-none': !pcTopShow }">
    <button
      type="button"
      class="show-box"
      :class="{ 'btn-none': !pcTopShow }"
      :aria-label="pcTopShow ? 'Collapse toolbar' : 'Expand toolbar'"
      @click="pcTopShow = !pcTopShow"
    >
      {{ pcTopShow ? '›' : '‹' }}
    </button>
    <div class="top-fixed-box">
      <button
        v-for="item in items"
        :key="item.key"
        type="button"
        class="top-fixed-item"
        :data-testid="`toolbar-${item.key}`"
        :disabled="item.key === 'document' && downloading"
        @click="handleItem(item.key)"
      >
        <span class="icon" aria-hidden="true">{{ item.icon }}</span>
        <span>{{ item.label }}</span>
      </button>
    </div>
    <button
      v-show="pcTopShow"
      type="button"
      class="top-fixed-item back-top"
      title="Back to top"
      @click="scrollToTop"
    >
      <span class="icon" aria-hidden="true">↑</span>
      <span>Top</span>
    </button>
  </div>
</template>

<style scoped>
.top-fixed-cont {
  position: fixed;
  z-index: 1998;
  top: 50%;
  right: 0;
  display: flex;
  align-items: center;
  margin-top: -190px;
  transition: transform 0.25s ease;
}

.top-fixed-cont.show-none {
  transform: translateX(83px);
}

.show-box {
  width: 24px;
  height: 32px;
  padding: 0;
  border: 0;
  border-radius: 6px 0 0 6px;
  background: rgba(0, 0, 0, 0.12);
  color: #374151;
  font-size: 18px;
}

.top-fixed-box {
  width: 78px;
  border-radius: 8px 0 0 8px;
  background: #ffffff;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.16);
  overflow: hidden;
}

.top-fixed-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 5px;
  width: 78px;
  height: 68px;
  padding: 4px;
  border: 0;
  border-bottom: 1px solid #f3f4f6;
  background: #ffffff;
  color: #111827;
  font-size: 12px;
  line-height: 1.1;
  text-align: center;
}

.top-fixed-item:hover {
  color: var(--theme-green);
}

.top-fixed-item .icon {
  font-size: 18px;
}

.back-top {
  position: absolute;
  right: 0;
  bottom: -72px;
  border-radius: 0 0 0 8px;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.16);
}
</style>
