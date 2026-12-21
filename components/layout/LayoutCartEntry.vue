<script setup lang="ts">
const { notifyDeferred } = useShopDeferred()
</script>

<template>
  <button
    type="button"
    class="badge-icon-box"
    data-testid="cart-entry"
    title="my shopping cart"
    aria-label="Shopping cart"
    @click="notifyDeferred('cart')"
  >
    <span class="badge-img">
      <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
        <path d="M2.5 3.5h2.3l2.2 11.2a1.5 1.5 0 0 0 1.5 1.2h8.4a1.5 1.5 0 0 0 1.4-1l1.8-7.4H6" />
        <circle cx="9.5" cy="19.5" r="1.3" />
        <circle cx="17.5" cy="19.5" r="1.3" />
      </svg>
    </span>
    <span class="badge-info">cart</span>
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

.badge-info {
  margin-top: 2px;
  font-size: 12px;
  line-height: 1.2;
}
</style>
