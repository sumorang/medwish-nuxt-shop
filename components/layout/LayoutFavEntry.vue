<script setup lang="ts">
const { notifyDeferred } = useShopDeferred()
</script>

<template>
  <button
    type="button"
    class="badge-icon-box"
    data-testid="fav-entry"
    title="my collection"
    aria-label="Wishlist"
    @click="notifyDeferred('favourite')"
  >
    <span class="badge-img"><img src="~/assets/images/layout/pc_icon_like.png" alt="" /></span>
    <span class="badge-info">wishlist</span>
  </button>
</template>

<style scoped>
.badge-icon-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: 48px;
  height: 45px;
  padding: 4px 6px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: #ffffff;
}

.badge-icon-box:hover {
  background: rgba(255, 255, 255, 0.12);
}

.badge-img {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
}

.badge-img img {
  width: 20px;
  height: 20px;
  object-fit: contain;
}

.badge-info {
  margin-top: 2px;
  font-size: 12px;
  line-height: 1.2;
}
</style>
