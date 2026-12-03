<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';
import { fetchAuthedMediaUrl } from '@/api/client';
import { useSessionStore } from '@/stores/session';

const props = withDefaults(
  defineProps<{
    src: string | null | undefined;
    kind?: 'image' | 'video';
    alt?: string;
    controls?: boolean;
    controlsMuted?: boolean;
    autoplay?: boolean;
    loop?: boolean;
    muted?: boolean;
    playsinline?: boolean;
    objectFit?: 'cover' | 'contain';
  }>(),
  {
    kind: 'image',
    alt: '',
    controls: true,
    controlsMuted: false,
    autoplay: false,
    loop: false,
    muted: false,
    playsinline: true,
    objectFit: 'cover',
  },
);

const emit = defineEmits<{
  loaded: [];
  error: [message: string];
}>();

const session = useSessionStore();
const objectUrl = ref<string | null>(null);
const loading = ref(false);
const errorText = ref<string | null>(null);
let seq = 0;

async function loadMedia() {
  const mySeq = ++seq;
  const path = (props.src || '').trim();
  if (!path) {
    objectUrl.value = null;
    loading.value = false;
    errorText.value = null;
    return;
  }

  // 非受保护静态资源直接加载（如 /assets/...），私有接口走 Bearer 拉取 Blob
  if (path.startsWith('/assets/') || path.startsWith('data:') || path.startsWith('blob:')) {
    objectUrl.value = path;
    loading.value = false;
    errorText.value = null;
    return;
  }

  loading.value = true;
  errorText.value = null;
  try {
    const url = await fetchAuthedMediaUrl(path, session.token);
    if (mySeq !== seq) return;
    objectUrl.value = url;
    emit('loaded');
  } catch (err) {
    if (mySeq !== seq) return;
    const msg = err instanceof Error ? err.message : '媒体加载失败';
    errorText.value = msg;
    emit('error', msg);
  } finally {
    if (mySeq === seq) {
      loading.value = false;
    }
  }
}

watch(
  () => [props.src, session.token],
  () => {
    void loadMedia();
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  seq++;
});
</script>

<template>
  <div class="authed-media-box">
    <div v-if="loading && !objectUrl" class="media-placeholder qumi-skeleton" />
    <div v-else-if="errorText" class="media-error" @click.stop="loadMedia">
      <span>{{ errorText }}</span>
      <span class="retry-tip">轻点重试</span>
    </div>
    <template v-else-if="objectUrl">
      <img
        v-if="kind === 'image'"
        :src="objectUrl"
        :alt="alt"
        class="media-el"
        :style="{ objectFit }"
        loading="lazy"
      />
      <video
        v-else
        :src="objectUrl"
        class="media-el"
        :style="{ objectFit }"
        :controls="controls || controlsMuted"
        :autoplay="autoplay"
        :loop="loop"
        :muted="muted || controlsMuted"
        :playsinline="playsinline"
        webkit-playsinline
        preload="metadata"
      />
    </template>
  </div>
</template>

<style scoped>
.authed-media-box {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 80px;
  overflow: hidden;
  background: rgba(20, 25, 29, 0.08);
  display: flex;
  align-items: center;
  justify-content: center;
}

.media-placeholder {
  width: 100%;
  height: 100%;
  min-height: 120px;
}

.media-el {
  width: 100%;
  height: 100%;
  display: block;
}

.media-error {
  padding: 16px;
  text-align: center;
  font-size: 12px;
  color: var(--muted);
  display: flex;
  flex-direction: column;
  gap: 4px;
  cursor: pointer;
}

.retry-tip {
  color: var(--accent);
  font-weight: 500;
}
</style>
