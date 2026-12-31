<script setup lang="ts">
withDefaults(
  defineProps<{
    title: string
    showLeft?: boolean
  }>(),
  {
    showLeft: true,
  }
)

const { goBack } = useShopNavigation()
const { notifyDeferred } = useShopDeferred()
const config = useRuntimeConfig()
</script>

<template>
  <div class="mobile-nav-bar-wrap">
    <div class="mobile-nav-bar">
      <button
        v-if="showLeft"
        type="button"
        class="nav-left"
        aria-label="Back"
        @click="goBack()"
      >
        <span aria-hidden="true">‹</span>
      </button>
      <div class="nav-title">{{ title }}</div>
      <button
        type="button"
        class="nav-right"
        aria-label="Search"
        @click="notifyDeferred('search', config.public.hybridHandoffEnabled ? { path: '/search' } : undefined)"
      >
        <img src="~/assets/images/layout/wrap/icon_search@2x.png" alt="" />
      </button>
    </div>
    <div class="nav-bar-placeholder" aria-hidden="true" />
  </div>
</template>

<style scoped>
.mobile-nav-bar {
  position: fixed;
  z-index: 1999;
  top: env(safe-area-inset-top, 0px);
  left: 0;
  display: flex;
  align-items: center;
  width: 100%;
  height: 46px;
  background: var(--theme-green);
  color: #ffffff;
}

.nav-left {
  width: 40px;
  height: 46px;
  border: 0;
  background: transparent;
  color: #ffffff;
  font-size: 28px;
  line-height: 1;
}

.nav-title {
  flex: 1;
  padding: 0 8px;
  overflow: hidden;
  font-size: 16px;
  font-weight: 600;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nav-right {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 46px;
  border: 0;
  background: transparent;
}

.nav-right img {
  width: 20px;
  height: 20px;
  object-fit: contain;
}

.nav-bar-placeholder {
  height: calc(env(safe-area-inset-top, 0px) + 46px);
}
</style>
