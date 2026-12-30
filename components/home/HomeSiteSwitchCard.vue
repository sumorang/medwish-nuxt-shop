<script setup lang="ts">
import { computed } from 'vue'
import countryBg from '~/assets/images/home/countryBg.png'
import mxgIcon from '~/assets/images/home/mxgIcon.png'
import mobileMexico from '~/assets/images/home/mxgW-en.png'
import mobileMain from '~/assets/images/home/mxgW-es.png'
import { navigateTo } from '#app'
import { useSite } from '~/composables/useSite'

const props = defineProps<{
  isPc: boolean
}>()

const { site, requestContext } = useSite()

const isMx = computed(() => site.value.siteCode === 'mx' || site.value.siteId === 1)
const isMxStandaloneHost = computed(() => requestContext.value?.matchedBy === 'mx-host')

/**
 * 切站目标规则（对照旧站 fnJumpCountry 与新站多站点架构）：
 * - 主站 -> MX 子路径：/mx/index（同域 SPA 切换）
 * - 主站下 MX 子路径 (/mx/) -> 主站：/（同域 SPA 切换，避免硬跳生产域名破坏隔离）
 * - MX 独立域名 (mx-host) -> 主站：https://www.medwish.com/index?cityflag=main（跨域名返回主站）
 */
const targetHref = computed(() => {
  if (!isMx.value) return '/mx/index'
  if (isMxStandaloneHost.value) return 'https://www.medwish.com/index?cityflag=main'
  return '/'
})

const isCrossOriginSwitch = computed(() => isMx.value && isMxStandaloneHost.value)

const handleSwitchSite = () => {
  if (isCrossOriginSwitch.value) {
    if (import.meta.client) {
      window.location.href = targetHref.value
    }
    return
  }
  void navigateTo(targetHref.value)
}
</script>

<template>
  <a
    :href="targetHref"
    class="home-site-switch-card"
    :class="{ 'is-mx': isMx, 'is-mobile': !props.isPc }"
    data-testid="home-site-switch-card"
    :aria-label="isMx ? 'Visit Main Site' : 'Country Zone Visit Now: Mexico'"
    @click.prevent="handleSwitchSite"
  >
    <template v-if="props.isPc">
      <img v-if="!isMx" class="country-bg" :src="countryBg" alt="" width="103" height="103" />
      <span v-else class="globe globe-bg" aria-hidden="true"></span>
      <span class="switch-cta" data-testid="home-site-switch-cta">
        {{ isMx ? 'Visit Now' : 'Country Zone Visit Now' }} <span aria-hidden="true">›</span>
      </span>
      <div class="switch-content">
        <div class="switch-title">
          <span v-if="isMx" class="globe" aria-hidden="true"></span>
          <img v-else :src="mxgIcon" alt="" width="40" height="27" />
          <span>{{ isMx ? 'Main Site' : 'Mexico' }}</span>
        </div>
        <ul class="switch-bullets">
          <template v-if="isMx">
            <li>Access All Products</li>
            <li>One-Stop Solution</li>
            <li>Local Technical Support</li>
          </template>
          <template v-else>
            <li>Free Shipping</li>
            <li>Mexican Spot Inventory</li>
            <li>Payment In Local Currency</li>
          </template>
        </ul>
      </div>
    </template>
    <img v-else class="mobile-country" :src="isMx ? mobileMain : mobileMexico"
      :alt="isMx ? 'Visit Main Site' : 'Country Zone Visit Now: Mexico'"
      width="860" height="108" data-testid="home-site-switch-cta" />
  </a>
</template>

<style scoped>
.home-site-switch-card {
  position: relative;
  display: block;
  width: 100%;
  height: 161px;
  border-radius: 8px;
  overflow: hidden;
  text-align: right;
  text-decoration: none;
  background: linear-gradient(90deg, #e7f9e8 0%, #a3fbec 100%);
  box-sizing: border-box;
}
.country-bg { position: absolute; bottom: 0; right: 0; width: 103px; height: auto; }
.switch-cta {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 22px;
  padding: 0 18px;
  background: #6edeb0;
  border-bottom-left-radius: 20px;
  color: #008016;
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
}
.switch-content {
  position: relative;
  padding: 22px 0 0 18px;
  text-align: left;
  color: #00a55d;
  font-size: 12px;
  line-height: 1.5;
}
.switch-title {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-left: 13px;
  margin-bottom: 8px;
  font-size: 24px;
  font-weight: 600;
  color: #008016;
  line-height: 28px;
}
.switch-title img { flex-shrink: 0; }
.switch-bullets { margin: 0; padding: 0 0 0 16px; list-style: none; }
.switch-bullets li { position: relative; padding-left: 12px; }
.switch-bullets li::before {
  content: '';
  position: absolute;
  top: 4.5px;
  left: 0;
  width: 6px;
  height: 6px;
  border: 1px solid currentColor;
  border-radius: 100%;
}
.is-mx .switch-content { padding-top: 12px; }
.is-mx .switch-title { font-size: 20px; line-height: 24px; margin-bottom: 16px; padding-left: 0; gap: 5px; }
.globe { display: inline-block; position: relative; width: 22px; height: 22px; border: 1px solid currentColor; border-radius: 50%; flex-shrink: 0; }
.globe::before { content: ''; position: absolute; inset: 0 5px; border: 1px solid currentColor; border-radius: 50%; }
.globe::after { content: ''; position: absolute; inset: 45% 0 auto; border-top: 1px solid currentColor; }
.globe-bg { position: absolute; width: 100px; height: 100px; right: -12px; bottom: -20px; color: #adf1dd; }
.globe-bg::before { inset: 0 30px; }
.home-site-switch-card.is-mobile { width: 96%; height: auto; margin: 0 auto 8px; background: transparent; border-radius: 0; }
.mobile-country { display: block; width: 100%; height: auto; }
</style>
