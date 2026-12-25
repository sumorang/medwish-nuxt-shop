<template>
  <!-- 金融表单 -->
  <ServicesFormPC v-if="appStore.winW > $winW"></ServicesFormPC>
  <ServicesFormWrap v-else></ServicesFormWrap>
</template>

<script setup lang="ts">
import ServicesFormPC from './components/servicesForm.vue';
import ServicesFormWrap from './components/servicesFormWrap.vue'
import useAppStore from '@/store/modules/app';
const appStore = useAppStore();
</script>
