<script setup lang="ts">
import Hls from 'hls.js';
import { Volume2, VolumeX } from 'lucide-vue-next';
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { syncTokenToServiceWorker } from '@/stores/session';

const props = withDefaults(
  defineProps<{
    src: string;
    token: string;
    poster?: string | null;
    enabled?: boolean;
  }>(),
  {
    poster: null,
    enabled: true,
  },
);

const emit = defineEmits<{
  stateChange: [state: 'loading' | 'playing' | 'error'];
}>();

const videoRef = ref<HTMLVideoElement | null>(null);
const muted = ref(false);
const showUnmuteHint = ref(false);
const statusText = ref<string | null>('正在连接直播流…');

let hlsInstance: Hls | null = null;
let retryTimer: number | null = null;
let stallTimer: number | null = null;
let mediaErrorRecoveries = 0;
let networkRetries = 0;
let activeKey = '';

function clearTimers() {
  if (retryTimer !== null) {
    window.clearTimeout(retryTimer);
    retryTimer = null;
  }
  if (stallTimer !== null) {
    window.clearTimeout(stallTimer);
    stallTimer = null;
  }
}

function destroyPlayer() {
  clearTimers();
  mediaErrorRecoveries = 0;
  networkRetries = 0;
  activeKey = '';
  if (hlsInstance) {
    hlsInstance.destroy();
    hlsInstance = null;
  }
  const el = videoRef.value;
  if (el) {
    el.onplaying = null;
    el.onwaiting = null;
    el.onloadedmetadata = null;
    el.onerror = null;
    el.pause();
    el.removeAttribute('src');
    el.load();
  }
}

async function attemptPlay(video: HTMLVideoElement) {
  try {
    await video.play();
    showUnmuteHint.value = video.muted;
    statusText.value = null;
    emit('stateChange', 'playing');
  } catch (err) {
    // iOS Safari / WebClip 首次自动播放有声视频会触发 NotAllowedError，先静音起播再提示轻点开声
    if (err instanceof DOMException && err.name === 'NotAllowedError') {
      video.muted = true;
      muted.value = true;
      showUnmuteHint.value = true;
      try {
        await video.play();
        statusText.value = null;
        emit('stateChange', 'playing');
      } catch {
        statusText.value = '点击画面开始观看';
      }
    }
  }
}

function attachStream() {
  const video = videoRef.value;
  if (!video || !props.enabled || !props.src) {
    destroyPlayer();
    return;
  }
  const nextKey = `${props.src}|${props.token}`;
  if (nextKey === activeKey && (hlsInstance || video.src)) {
    return;
  }
  destroyPlayer();
  activeKey = nextKey;

  emit('stateChange', 'loading');
  statusText.value = '正在连接直播流…';
  syncTokenToServiceWorker(props.token);

  // 监听缓冲停顿：短抖动不闪烁遮罩，持续卡顿超 6 秒时主动拉回直播最新边缘
  video.onplaying = () => {
    networkRetries = 0;
    mediaErrorRecoveries = 0;
    if (stallTimer !== null) {
      window.clearTimeout(stallTimer);
      stallTimer = null;
    }
    statusText.value = null;
    emit('stateChange', 'playing');
  };
  video.onwaiting = () => {
    if (stallTimer !== null) window.clearTimeout(stallTimer);
    stallTimer = window.setTimeout(() => {
      if (video.paused || video.readyState >= 3) return;
      statusText.value = '正在缓冲直播画面…';
      if (hlsInstance) {
        hlsInstance.startLoad(-1);
      }
    }, 3500);
  };

  if (Hls.isSupported()) {
    // SRS 输出标准 2 秒切片 HLS（非 LL-HLS），必须关闭 lowLatencyMode，避免紧贴边缘反复卡顿
    const hls = new Hls({
      enableWorker: true,
      lowLatencyMode: false,
      liveSyncDurationCount: 2,
      liveMaxLatencyDurationCount: 5,
      liveDurationInfinity: true,
      maxBufferLength: 12,
      maxMaxBufferLength: 24,
      backBufferLength: 10,
      maxBufferHole: 0.5,
      fragLoadingTimeOut: 10000,
      manifestLoadingTimeOut: 8000,
      levelLoadingTimeOut: 8000,
      fragLoadingMaxRetry: 4,
      fragLoadingRetryDelay: 800,
      levelLoadingMaxRetry: 4,
      levelLoadingRetryDelay: 800,
      xhrSetup(xhr) {
        if (props.token) {
          xhr.setRequestHeader('Authorization', `Bearer ${props.token}`);
        }
      },
      fetchSetup(context, initParams) {
        const headers = new Headers(initParams?.headers || {});
        if (props.token) {
          headers.set('Authorization', `Bearer ${props.token}`);
        }
        return new Request(context.url, { ...initParams, headers });
      },
    });
    hlsInstance = hls;

    hls.on(Hls.Events.MANIFEST_PARSED, () => {
      void attemptPlay(video);
    });

    hls.on(Hls.Events.ERROR, (_event, data) => {
      // 非致命缓冲停顿若发生轻微空洞，尽快恢复拉流而不等待超时
      if (!data.fatal) {
        if (data.details === Hls.ErrorDetails.BUFFER_STALLED_ERROR && video.readyState < 3) {
          hls.startLoad();
        }
        return;
      }
      const httpStatus = data.response?.code;
      // 401/403 属于鉴权或试看受限，直接停止重试
      if (httpStatus === 401 || httpStatus === 403) {
        statusText.value = '观看权限已受限，请刷新或解锁';
        emit('stateChange', 'error');
        hls.destroy();
        hlsInstance = null;
        return;
      }
      if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
        networkRetries += 1;
        const waitMs = Math.min(2500, 700 * networkRetries);
        statusText.value = httpStatus === 404 ? '等待主播推送画面…' : '网络波动，正在恢复直播…';
        if (retryTimer !== null) window.clearTimeout(retryTimer);
        retryTimer = window.setTimeout(() => {
          retryTimer = null;
          // 传 -1 跳回最新直播切片，避免掉出滑动窗口后反复 404
          if (hlsInstance === hls) hls.startLoad(-1);
        }, waitMs);
      } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
        mediaErrorRecoveries += 1;
        if (mediaErrorRecoveries <= 2) {
          hls.recoverMediaError();
        } else {
          hls.swapAudioCodec();
          hls.recoverMediaError();
        }
      } else {
        statusText.value = '直播流暂不可用';
        emit('stateChange', 'error');
      }
    });

    hls.loadSource(props.src);
    hls.attachMedia(video);
    return;
  }

  // 老版 iOS Safari (<17.1) 原生 HLS 路径：依赖同源 Service Worker 注入 Authorization 头
  if (video.canPlayType('application/vnd.apple.mpegurl')) {
    video.src = props.src;
    video.onloadedmetadata = () => {
      void attemptPlay(video);
    };
    video.onerror = () => {
      statusText.value = '等待主播推流画面…';
      emit('stateChange', 'error');
    };
  } else {
    statusText.value = '当前浏览器不支持 HLS 直播播放';
    emit('stateChange', 'error');
  }
}

function unmuteOrToggle() {
  const video = videoRef.value;
  if (!video) return;
  if (video.paused) {
    video.muted = false;
    muted.value = false;
    showUnmuteHint.value = false;
    void video.play().catch(() => {});
    return;
  }
  video.muted = !video.muted;
  muted.value = video.muted;
  showUnmuteHint.value = video.muted;
}

watch(
  () => [props.src, props.enabled, props.token] as const,
  () => attachStream(),
);

onMounted(() => attachStream());
onBeforeUnmount(destroyPlayer);
</script>

<template>
  <div class="hls-player-box">
    <img v-if="poster" :src="poster" alt="" class="poster-bg" />
    <video
      ref="videoRef"
      class="hls-video"
      playsinline
      webkit-playsinline
      x5-playsinline
      autoplay
    />
    <div v-if="statusText" class="player-status">
      <span class="status-pill">{{ statusText }}</span>
    </div>
    <button
      v-if="enabled && (showUnmuteHint || muted)"
      type="button"
      class="unmute-pill qumi-press"
      @click.stop="unmuteOrToggle"
    >
      <VolumeX v-if="muted" :size="16" />
      <Volume2 v-else :size="16" />
      <span>{{ muted ? '点击开启声音' : '已静音，点击取消静音' }}</span>
    </button>
  </div>
</template>

<style scoped>
.hls-player-box {
  position: relative;
  width: 100%;
  height: 100%;
  background: transparent;
  overflow: hidden;
}

.poster-bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: blur(18px) brightness(0.65);
  transform: scale(1.08);
}

.hls-video {
  position: relative;
  z-index: 1;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.player-status {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}

/* 对齐 Android 直播间深色磨砂胶囊提示 */
.status-pill {
  padding: 8px 14px;
  border-radius: 999px;
  background: rgba(19, 17, 36, 0.72);
  border: 0.7px solid rgba(255, 255, 255, 0.14);
  color: #f6f5fc;
  font-size: 13px;
  font-weight: 500;
  backdrop-filter: blur(10px);
}

.unmute-pill {
  position: absolute;
  top: calc(108px + var(--safe-top));
  right: 14px;
  z-index: 15;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border-radius: 999px;
  background: rgba(25, 19, 47, 0.78);
  border: 0.8px solid rgba(255, 255, 255, 0.24);
  color: #ffffff;
  font-size: 12px;
  font-weight: 600;
  backdrop-filter: blur(10px);
  cursor: pointer;
}
</style>
