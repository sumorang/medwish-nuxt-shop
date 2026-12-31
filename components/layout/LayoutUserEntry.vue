<script setup lang="ts">
import googleIcon from '~/assets/images/layout/wrap/Login_icon_google@2x.png'
import facebookIcon from '~/assets/images/layout/wrap/Login_icon_facebook@2x.png'

const { notifyDeferred } = useShopDeferred()
const config = useRuntimeConfig()

const socialItems = [
  { key: 'google', label: 'Google', image: googleIcon },
  { key: 'facebook', label: 'Facebook', image: facebookIcon },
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
      <button type="button" class="auth-btn outline" @click="notifyDeferred('auth', config.public.hybridHandoffEnabled ? { path: '/profiles-add' } : undefined)">Register</button>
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
          <img :src="item.image" alt="" />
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
  width: 200px;
  padding: 5px 8px;
}

.auth-btn {
  display: block;
  width: 100%;
  height: 44px;
  margin-bottom: 10px;
  padding: 0 15px;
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
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 5px;
  color: #999;
  font-size: 14px;
  line-height: 1.6;
  text-align: center;
}

.divider::before,
.divider::after {
  flex: 1;
  content: '';
  border-top: 1px solid #ddd;
}

.social-row {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding-bottom: 20px;
}

.social-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 40px;
  padding: 0;
  border: 1px solid #ddd;
  border-radius: 8px;
  background: #fff;
}

.social-btn img {
  height: 24px;
  width: auto;
}
</style>
