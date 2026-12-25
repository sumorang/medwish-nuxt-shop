<template>
  <!-- 文章表单 -->
  <HospitalFormPC v-if="appStore.winW > $winW"></HospitalFormPC>
  <HospitalFormWrap v-else></HospitalFormWrap>
</template>

<script setup lang="ts">
import HospitalFormPC from './components/hospitalForm.vue';
import HospitalFormWrap from './components/hospitalFormWrap.vue'
import useAppStore from '@/store/modules/app';
const appStore = useAppStore();
</script>
