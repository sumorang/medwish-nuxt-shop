<script setup lang="ts">
import fallback from '~/assets/images/layout/productImg.jpg'
const props=defineProps<{src:string;alt:string}>()
const failed=ref('')
function onError(event:Event){const img=event.currentTarget as HTMLImageElement|null;if(img?.dataset.source===props.src)failed.value=props.src}
</script>
<template>
  <img :key="src" :src="src && failed!==src ? src : fallback" :data-source="src" :alt="alt" width="300" height="300" loading="lazy" decoding="async" @error="onError">
</template>
<style scoped>
img{display:block;width:100%;height:100%;object-fit:contain}
</style>
