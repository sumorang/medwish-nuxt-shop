<script setup lang="ts">
import { ref } from 'vue'
import { SHOP_LINKS } from '~/config/shop-links'
import { trackWhatsAppClick } from '~/utils/track'

const { openExternal, openSiteEntry } = useShopNavigation()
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
  { key: 'subscribe', label: 'Subscribe', icon: 'subscribe' },
  { key: 'contact', label: 'Contact Us', icon: 'contact' },
  { key: 'whatsapp', label: 'WhatsApp', icon: 'whatsapp' },
  { key: 'supplier', label: 'Supplier', icon: 'supplier' },
  { key: 'document', label: 'Document', icon: 'document' },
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
      :class="{ 'btn-none': pcTopShow }"
      :aria-label="pcTopShow ? 'Collapse toolbar' : 'Expand toolbar'"
      :aria-expanded="pcTopShow"
      aria-controls="pc-float-tools"
      @click="pcTopShow = !pcTopShow"
    >
      <span class="toolbar-chevron" :class="{ expanded: pcTopShow }" aria-hidden="true" />
    </button>
    <div id="pc-float-tools" class="top-fixed-box" :inert="!pcTopShow">
      <button
        v-for="item in items"
        :key="item.key"
        type="button"
        class="top-fixed-item"
        :data-testid="`toolbar-${item.key}`"
        :disabled="item.key === 'document' && downloading"
        @click="handleItem(item.key)"
      >
        <span class="icon" :class="`icon-${item.icon}`" aria-hidden="true" />
        <span class="text-cont">{{ item.label }}</span>
      </button>
      <button
        type="button"
        class="top-fixed-item back-top"
        title="Back to top"
        aria-label="Back to top"
        @click="scrollToTop"
      >
        <span class="icon icon-top" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>

<style scoped>
@font-face {
  font-family: 'Legacy Shop Icons';
  font-style: normal;
  font-weight: normal;
  font-display: block;
  src: url('~/assets/fonts/icon-shop-diadema.woff2') format('woff2');
}

.top-fixed-cont {
  position: fixed;
  z-index: 999;
  font-family: "Helvetica Neue", Helvetica, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", Arial, sans-serif;
  top: 50%;
  right: 0;
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 332px;
  margin-top: -208px;
  transition: transform 0.3s ease;
}

.top-fixed-cont.show-none {
  transform: translateX(78px);
}

.show-box {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border: 0;
  border-radius: 8px 0 0 8px;
  background: rgba(0, 0, 0, 0.1);
  color: #333;
  transition: width 0.3s ease, opacity 0.3s ease;
}

.show-box.btn-none {
  opacity: 0;
  width: 0;
}

.top-fixed-cont:hover .show-box.btn-none,
.top-fixed-cont:focus-within .show-box.btn-none {
  opacity: 1;
  width: 30px;
}

.toolbar-chevron {
  position: relative;
  width: 12px;
  height: 12px;
}

.toolbar-chevron::before,
.toolbar-chevron::after {
  content: '';
  position: absolute;
  width: 7px;
  height: 7px;
  top: 2px;
  left: 1px;
  border: solid currentColor;
  border-width: 0 0 1px 1px;
  transform: rotate(45deg);
}

.toolbar-chevron::after {
  left: 5px;
}

.show-none .toolbar-chevron {
  animation: legacy-toolbar-nudge 0.8s linear infinite;
}

@keyframes legacy-toolbar-nudge {
  0%, 50%, 100% { margin-left: 0; }
  25% { margin-left: -8px; }
  75% { margin-left: 8px; }
}

@media (prefers-reduced-motion: reduce) {
  .show-none .toolbar-chevron {
    animation: none;
  }
}

.toolbar-chevron.expanded {
  transform: rotate(180deg);
}

.top-fixed-box {
  width: 83px;
  border-radius: 8px 0 0 8px;
  background: #fff;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.2);
  overflow: hidden;
}

.top-fixed-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 83px;
  height: 83px;
  padding: 0;
  border: 0;
  background: #fff;
  color: #000;
  font-weight: 500;
  font-size: 12px;
  line-height: 1.1;
  text-align: center;
  transition: background-color 0.3s, color 0.3s;
}

.top-fixed-item:hover {
  background: #f4f7fb;
  color: var(--theme-green);
}

.top-fixed-item .icon {
  display: inline-grid;
  width: 24px;
  height: 24px;
  place-items: center;
  font-family: 'Legacy Shop Icons';
  font-weight: normal;
  font-size: 24px;
  line-height: 1;
}

.text-cont {
  margin-top: 5px;
}

/* Glyph mappings from the original font_4563088 local woff2 cmap/post tables. */
.icon-subscribe::before { content: '\e63c'; }
.icon-contact::before { content: '\e63b'; }
.icon-whatsapp::before { content: '\e63e'; }
.icon-supplier::before { content: '\e609'; }
.icon-document::before { content: '\e7c1'; }
.icon-top::before { content: '\e63d'; }

@media (max-height: 600px) {
  .top-fixed-cont {
    top: 50%;
    min-height: 0;
    margin-top: 0;
    transform: translateY(-50%);
  }

  .top-fixed-cont.show-none {
    transform: translate(78px, -50%);
  }

  .top-fixed-item {
    height: min(83px, 11vh);
  }
}
</style>
