<script setup lang="ts">
import { computed } from 'vue'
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
    @click.prevent="handleSwitchSite"
  >
    <div class="switch-content">
      <div class="switch-title">
        <span class="switch-badge" aria-hidden="true">{{ isMx ? 'GLOBAL' : 'MX' }}</span>
        <span>{{ isMx ? 'Main Site' : 'Mexico' }}</span>
      </div>
      <ul v-if="props.isPc" class="switch-bullets">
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
      <p v-else class="switch-mobile-desc">
        {{ isMx ? 'Access All Products · One-Stop Solution' : 'Free Shipping · Mexican Spot Inventory · Local Currency' }}
      </p>
    </div>
    <span class="switch-cta" data-testid="home-site-switch-cta">
      {{ isMx ? 'Visit Now ›' : 'Country Zone Visit Now ›' }}
    </span>
  </a>
</template>

<style scoped>
.home-site-switch-card {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  flex: 1;
  min-height: 288px;
  padding: 20px 18px;
  border-radius: 8px;
  text-decoration: none;
  color: #ffffff;
  background: linear-gradient(155deg, #007815 0%, #005810 100%);
  box-sizing: border-box;
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}

.home-site-switch-card.is-mx {
  background: linear-gradient(155deg, #165c36 0%, #0e3d24 100%);
}

.home-site-switch-card:hover {
  box-shadow: 0 8px 20px rgba(0, 120, 21, 0.22);
}

.home-site-switch-card.is-mobile {
  min-height: 0;
  flex-direction: row;
  align-items: center;
  gap: 12px;
  margin: 8px 12px 0;
  padding: 12px 14px;
}

.switch-title {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 22px;
  font-weight: 700;
  line-height: 1.2;
  margin-bottom: 14px;
}

.home-site-switch-card.is-mobile .switch-title {
  font-size: 16px;
  margin-bottom: 4px;
}

.switch-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 3px 8px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.2);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.05em;
}

.switch-bullets {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 13.5px;
  line-height: 1.45;
  color: rgba(255, 255, 255, 0.92);
}

.switch-mobile-desc {
  margin: 0;
  font-size: 12px;
  line-height: 1.4;
  color: rgba(255, 255, 255, 0.9);
}

.switch-cta {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-top: 16px;
  padding: 9px 14px;
  border-radius: 999px;
  background: #ffffff;
  color: #007815;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}

.home-site-switch-card.is-mobile .switch-cta {
  margin-top: 0;
  padding: 7px 12px;
  font-size: 12px;
  flex-shrink: 0;
}
</style>
