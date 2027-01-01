<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import fallback from '~/assets/images/layout/productImg.jpg'
const props=defineProps<{src:string;alt:string;eager?:boolean}>()
const failed=ref('')
const image=ref<HTMLImageElement|null>(null)

function markFailed(img:HTMLImageElement|null){
  // The keyed element and source must still be current. Never treat an old
  // image's late error (or the fallback's own error) as a new source failure.
  if(!img || img!==image.value || !props.src || img.dataset.source!==props.src || failed.value===props.src)return
  failed.value=props.src
}
function onError(event:Event){markFailed(event.currentTarget as HTMLImageElement|null)}
function checkCompletedImage(){
  const img=image.value
  // An SSR image can finish with a 404 before Vue attaches its error listener.
  // A pending lazy image is not a failure; a successful image is left alone.
  if(img?.complete && img.naturalWidth===0)markFailed(img)
}
onMounted(checkCompletedImage)
watch(()=>props.src,checkCompletedImage,{flush:'post'})
</script>
<template>
  <img ref="image" :key="src" :src="src && failed!==src ? src : fallback" :data-source="src" :alt="alt" width="300" height="300" :loading="eager ? 'eager' : 'lazy'" :fetchpriority="eager ? 'high' : undefined" decoding="async" @error="onError">
</template>
<style scoped>
img{display:block;width:100%;height:100%;object-fit:contain}
</style>
