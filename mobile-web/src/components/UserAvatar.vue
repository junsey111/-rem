<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { resolveApiMediaUrl } from '@/api/client';

// 1:1 对齐 Android QumiUserAvatar.kt，同时兼容 avatar 与 src 两种传入属性
const props = withDefaults(
  defineProps<{
    avatar?: string | null;
    src?: string | null;
    name?: string;
    size?: number;
  }>(),
  {
    avatar: null,
    src: null,
    name: '用户',
    size: 40,
  },
);

const failed = ref(false);
watch(
  () => [props.avatar, props.src],
  () => {
    failed.value = false;
  },
);

const imgSrc = computed(() => {
  if (failed.value) return '/assets/qumi_mine_avatar.png';
  const raw = props.avatar ?? props.src;
  return resolveApiMediaUrl(raw) || '/assets/qumi_mine_avatar.png';
});
</script>

<template>
  <div
    class="qumi-avatar"
    :style="{ width: `${size}px`, height: `${size}px` }"
  >
    <img :src="imgSrc" :alt="`${name}的头像`" @error="failed = true" />
  </div>
</template>

<style scoped>
.qumi-avatar {
  border-radius: 50%;
  overflow: hidden;
  background: #e9e2ff;
  flex-shrink: 0;
}

.qumi-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
