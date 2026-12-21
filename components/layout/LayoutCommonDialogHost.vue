<script setup lang="ts">
import { useDialogStore } from '~/stores/dialog'
import PrivacyPolicyPage from '~/pages/privacy-policy.vue'
import TermsConditionsPage from '~/pages/terms-and-conditions.vue'

const dialogStore = useDialogStore()
const { commonDialog } = storeToRefs(dialogStore)
const { isPc } = useDevice()
</script>

<template>
  <Teleport to="body">
    <div
      v-if="commonDialog.visible"
      class="common-dialog-overlay"
      data-testid="common-dialog-overlay"
      @keydown.esc="dialogStore.closeCommonDialog()"
    >
      <div
        class="common-dialog"
        :class="{ 'is-mobile': !isPc }"
        role="dialog"
        aria-modal="true"
        :aria-label="commonDialog.title"
        data-testid="common-dialog"
      >
        <div class="common-dialog-header">
          <h2 class="common-dialog-title">{{ commonDialog.title }}</h2>
          <button
            type="button"
            class="common-dialog-close"
            aria-label="Close dialog"
            data-testid="common-dialog-close"
            @click="dialogStore.closeCommonDialog()"
          >
            <span v-if="isPc" aria-hidden="true">&times;</span>
            <span v-else aria-hidden="true">&larr;</span>
          </button>
        </div>
        <div class="common-dialog-body">
          <PrivacyPolicyPage v-if="commonDialog.type === 'privacy'" embedded />
          <TermsConditionsPage v-else-if="commonDialog.type === 'terms'" embedded />
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.common-dialog-overlay {
  position: fixed;
  inset: 0;
  z-index: 4000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 5vh 16px;
  background: rgba(0, 0, 0, 0.5);
}

.common-dialog {
  display: flex;
  flex-direction: column;
  width: 80%;
  max-height: 90vh;
  overflow: hidden;
  border-radius: 8px;
  background: #ffffff;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.2);
}

.common-dialog-header {
  position: relative;
  flex-shrink: 0;
  padding: 14px 48px;
  background: var(--theme-green);
  color: #ffffff;
  text-align: center;
}

.common-dialog-title {
  font-size: 18px;
  font-weight: 600;
  line-height: 1.4;
  text-transform: capitalize;
}

.common-dialog-close {
  position: absolute;
  top: 0;
  right: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: #ffffff;
  font-size: 28px;
  font-weight: 700;
  line-height: 1;
}

.common-dialog-body {
  flex: 1;
  min-height: 0;
  padding: 15px;
  overflow-x: hidden;
  overflow-y: auto;
}

.common-dialog-body :deep(.body-div) {
  min-height: 0;
}

@media (max-width: 750px) {
  .common-dialog-overlay {
    padding: 0;
  }

  .common-dialog {
    width: 100vw;
    height: 100vh;
    height: 100dvh;
    max-height: none;
    border-radius: 0;
  }

  .common-dialog-header {
    padding: 11px 48px;
  }

  .common-dialog-title {
    font-size: 16px;
  }

  .common-dialog-close {
    right: auto;
    left: 0;
    width: 52px;
    height: 46px;
    font-size: 20px;
  }

  .common-dialog-body {
    padding: 0;
  }
}
</style>
