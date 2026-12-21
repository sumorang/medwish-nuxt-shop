<script setup lang="ts">
import { useAppStore } from '~/stores/app'
import { SHOP_CURRENCIES } from '~/config/shop-links'
import type { SiteCode, SupportedCurrency } from '~/types/shop'

const props = withDefaults(
  defineProps<{
    variant?: 'pc' | 'mobile'
    modelValue?: SupportedCurrency
  }>(),
  {
    variant: 'pc',
    modelValue: undefined,
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: SupportedCurrency]
}>()

const appStore = useAppStore()
const { site } = useSite()
const open = ref(false)

appStore.ensureCurrencyForSite(site.value.siteCode as SiteCode)

const activeCurrency = computed(() => props.modelValue ?? appStore.currency)

function selectCurrency(value: SupportedCurrency) {
  if (!props.modelValue) {
    appStore.changeCurrency(value)
  }
  emit('update:modelValue', value)
  open.value = false
}
</script>

<template>
  <!-- PC：悬停/点击下拉 -->
  <LayoutDropdown
    v-if="variant === 'pc'"
    label="currency"
    title="currency"
    :open="open"
    @update:open="open = $event"
  >
    <template #trigger>
      <span class="badge-icon-box" data-testid="currency-trigger">
        <span class="badge-img"><img src="~/assets/images/layout/Slice6@2x.png" alt="" /></span>
        <span class="badge-info">currency</span>
      </span>
    </template>
    <button
      v-for="item in SHOP_CURRENCIES"
      :key="item.value"
      type="button"
      class="dropdown-item"
      :class="{ active: item.value === activeCurrency }"
      :data-currency="item.value"
      @click="selectCurrency(item.value)"
    >
      {{ item.name }}
    </button>
  </LayoutDropdown>

  <!-- H5：底部动作面板 -->
  <div v-else class="mobile-switcher">
    <button
      type="button"
      class="icon-head-item"
      data-testid="currency-trigger"
      title="currency"
      aria-label="Switch currency"
      @click="open = true"
    >
      <img src="~/assets/images/layout/wrap/Slice6@2x.png" alt="" />
    </button>
    <Teleport to="body">
      <div v-if="open" class="action-sheet-mask" @click.self="open = false">
        <div class="action-sheet notranslate" role="dialog" aria-label="Switch currency">
          <button
            v-for="item in SHOP_CURRENCIES"
            :key="item.value"
            type="button"
            class="action-sheet-item"
            :class="{ active: item.value === activeCurrency }"
            :data-currency="item.value"
            @click="selectCurrency(item.value)"
          >
            {{ item.name }}
          </button>
          <button type="button" class="action-sheet-cancel" @click="open = false">Close</button>
        </div>
      </div>
    </Teleport>
  </div>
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
  text-transform: capitalize;
}

.dropdown-item {
  display: block;
  width: 100%;
  padding: 9px 12px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: #374151;
  font-size: 14px;
  text-align: left;
}

.dropdown-item:hover {
  background: #f3f4f6;
}

.dropdown-item.active {
  color: var(--theme-green);
  font-weight: 600;
}

.icon-head-item {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 2px;
  border: 0;
  background: transparent;
}

.icon-head-item img {
  width: 22px;
  height: 22px;
  object-fit: contain;
}

.action-sheet-mask {
  position: fixed;
  inset: 0;
  z-index: 3000;
  display: flex;
  align-items: flex-end;
  background: rgba(0, 0, 0, 0.45);
}

.action-sheet {
  width: 100%;
  padding: 8px 0 calc(env(safe-area-inset-bottom, 0px) + 8px);
  border-radius: 12px 12px 0 0;
  background: #f7f8fa;
}

.action-sheet-item {
  display: block;
  width: 100%;
  padding: 15px 16px;
  border: 0;
  background: #ffffff;
  color: #111827;
  font-size: 15px;
  text-align: center;
}

.action-sheet-item.active {
  color: var(--theme-green);
  font-weight: 600;
}

.action-sheet-cancel {
  display: block;
  width: 100%;
  margin-top: 8px;
  padding: 15px 16px;
  border: 0;
  background: #ffffff;
  color: #4b5563;
  font-size: 15px;
}
</style>
