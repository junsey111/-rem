<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { localGiftArtUrl, resolveGiftIconUrl } from '@/services/giftAssets';
import type { Gift } from '@/types/platform';

const props = withDefaults(
  defineProps<{
    gift: Gift;
    size?: number;
  }>(),
  {
    size: 56,
  },
);

const useFallback = ref(false);
// 当礼物对象或图标地址切换时，重置回退标记
watch(
  () => [props.gift.id, props.gift.iconUrl],
  () => {
    useFallback.value = false;
  },
);

const src = computed(() =>
  useFallback.value ? localGiftArtUrl(props.gift) : resolveGiftIconUrl(props.gift),
);
</script>

<template>
  <img
    :src="src"
    :alt="gift.name"
    :style="{ width: `${size}px`, height: `${size}px` }"
    class="gift-art"
    @error="useFallback = true"
  />
</template>

<style scoped>
.gift-art {
  object-fit: contain;
  flex-shrink: 0;
  user-select: none;
}
</style>
