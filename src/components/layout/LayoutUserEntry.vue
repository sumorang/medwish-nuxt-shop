<script setup lang="ts">
const { notifyDeferred } = useShopDeferred()

const socialItems = [
  { key: 'google', label: 'Google' },
  { key: 'facebook', label: 'Facebook' },
] as const
</script>

<template>
  <LayoutDropdown label="login/register" title="login/register">
    <template #trigger>
      <span class="badge-icon-box" data-testid="user-entry-trigger">
        <span class="badge-img"><img src="~/assets/images/layout/icon_me.png" alt="" /></span>
        <span class="badge-info">login/register</span>
      </span>
    </template>
    <div class="auth-panel">
      <button type="button" class="auth-btn primary" data-testid="user-login-btn" @click="notifyDeferred('auth')">Login</button>
      <button type="button" class="auth-btn outline" @click="notifyDeferred('auth')">Register</button>
      <div class="divider">Or</div>
      <div class="social-row">
        <button
          v-for="item in socialItems"
          :key="item.key"
          type="button"
          class="social-btn"
          :aria-label="`Sign in with ${item.label}`"
          @click="notifyDeferred('auth')"
        >
          {{ item.label }}
        </button>
      </div>
    </div>
  </LayoutDropdown>
</template>

<style scoped>
.badge-icon-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: 52px;
  height: 45px;
  padding: 4px 6px;
  border-radius: 4px;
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
  white-space: nowrap;
}

.auth-panel {
  width: 220px;
  padding: 6px;
}

.auth-btn {
  display: block;
  width: 100%;
  margin-bottom: 8px;
  padding: 9px 12px;
  border-radius: 999px;
  font-size: 14px;
}

.auth-btn.primary {
  border: 1px solid var(--theme-green);
  background: var(--theme-green);
  color: #ffffff;
}

.auth-btn.outline {
  border: 1px solid var(--theme-green);
  background: #ffffff;
  color: var(--theme-green);
}

.divider {
  margin: 8px 0;
  color: #999999;
  font-size: 12px;
  text-align: center;
}

.social-row {
  display: flex;
  gap: 8px;
}

.social-btn {
  flex: 1;
  padding: 7px 4px;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  background: #ffffff;
  color: #4b5563;
  font-size: 12px;
}
</style>
