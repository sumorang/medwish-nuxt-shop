<script setup lang="ts">
import { ref } from 'vue'
import cameraIcon from '~/assets/images/layout/wrap/icon_search@2x.png'

const keyword = ref('')
const { goSearch } = useShopNavigation()
const { notifyDeferred } = useShopDeferred()

async function submit() {
  await goSearch(keyword.value)
}
</script>

<template>
  <form class="layout-search-box" role="search" @submit.prevent="submit">
    <input
      v-model="keyword"
      type="text"
      autocomplete="off"
      placeholder="What can I do for you…"
      aria-label="Search products"
    />
    <button
      type="button"
      class="pic-btn notranslate"
      title="Search by image"
      aria-label="Search by image"
      @click="notifyDeferred('search')"
    >
      <img :src="cameraIcon" alt="" />
    </button>
    <button type="submit" class="search-btn">Search</button>
  </form>
</template>

<style scoped>
.layout-search-box {
  position: relative;
  display: flex;
  flex: 0 1 566px;
  width: 566px;
  max-width: 42vw;
  height: 42px;
  border-radius: 8px;
  background: #ffffff;
  overflow: hidden;
}

.layout-search-box input {
  flex: 1;
  min-width: 0;
  padding: 0 74px 0 14px;
  border: 0;
  outline: none;
  font-size: 14px;
  color: #1f2937;
  background: #ffffff;
}

.pic-btn {
  position: absolute;
  right: 84px;
  top: 50%;
  transform: translateY(-50%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 4px;
  border: 0;
  background: transparent;
}

.pic-btn img {
  width: 18px;
  height: 18px;
  object-fit: contain;
}

.search-btn {
  width: 82px;
  border: 0;
  background: #f3f4f6;
  color: var(--theme-green);
  font-size: 14px;
  font-weight: 600;
}

.search-btn:hover {
  background: #e5e7eb;
}

@media (max-width: 1200px) {
  .layout-search-box {
    max-width: 36vw;
  }
}
</style>
