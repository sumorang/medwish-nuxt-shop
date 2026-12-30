<script setup lang="ts">
import { ref } from 'vue'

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
      <span class="camera-icon" aria-hidden="true" />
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
  height: 40px;
  border-radius: 8px;
  border: 1px solid #dcdfe6;
  background: #ffffff;
  overflow: hidden;
}

.layout-search-box input {
  flex: 1;
  min-width: 0;
  padding: 0 55px 0 15px;
  border: 0;
  outline: none;
  font-size: 14px;
  color: #1f2937;
  background: #ffffff;
}

.pic-btn {
  position: absolute;
  right: 85px;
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
  color: var(--theme-green);
}

.camera-icon {
  position: relative;
  display: block;
  width: 15px;
  height: 12px;
  border: 1.5px solid currentColor;
  border-radius: 2px;
}

.camera-icon::before {
  position: absolute;
  content: '';
  top: -4px;
  left: 4px;
  width: 5px;
  height: 3px;
  border: 1px solid currentColor;
  border-bottom: 0;
  border-radius: 1px 1px 0 0;
  background: #fff;
}

.camera-icon::after {
  position: absolute;
  content: '';
  top: 2px;
  left: 4px;
  width: 5px;
  height: 5px;
  border: 1px solid currentColor;
  border-radius: 50%;
}

.search-btn {
  flex: 0 0 82px;
  width: 82px;
  border: 0;
  background: #f5f7fa;
  border-left: 1px solid #dcdfe6;
  color: #909399;
  font-size: 14px;
  font-weight: 400;
}

.search-btn:hover {
  background: #f5f7fa;
  color: #606266;
}

@media (max-width: 1380px) {
  .layout-search-box {
    flex-basis: auto;
    width: calc(94% - 580px);
    max-width: none;
  }
}
</style>
