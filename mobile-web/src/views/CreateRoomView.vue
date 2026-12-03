<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import {
  ArrowLeft,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  SwitchCamera,
} from 'lucide-vue-next';
import { PlatformHttpError } from '@/api/client';
import { platformApi } from '@/api/platform';
import AuthedMedia from '@/components/AuthedMedia.vue';
import ModalDialog from '@/components/ModalDialog.vue';
import ScreenHeader from '@/components/ScreenHeader.vue';
import { setHostLiveDraft } from '@/stores/liveDraft';
import { useSessionStore } from '@/stores/session';
import type { BilldRoom } from '@/types/platform';

type BeautySectionKey = 'SKIN' | 'SHAPE' | 'BODY' | 'FILTER';

interface BeautyOption {
  key: string;
  title: string;
}

interface BeautySettingsState {
  enabled: boolean;
  highPerformance: boolean;
  filter: string;
  filterStrength: number;
  amounts: Record<string, number>;
}

const router = useRouter();
const session = useSessionStore();

const roomType = ref<BilldRoom['roomType']>('SINGLE');
const title = ref('');
const welcomeText = ref('欢迎来到直播间');
const announcementText = ref('');
const backgroundId = ref(0);
const paidEnabled = ref(false);
const unlockPriceCoins = ref('10');

const coverPath = ref<string | null>(null);
const localPreviewUrl = ref<string | null>(null);
const coverUploading = ref(false);
const uploadError = ref<string | null>(null);
const starting = ref(false);
const profileGateMessage = ref<string | null>(null);

const fileInputRef = ref<HTMLInputElement | null>(null);

/** 对齐 Android QumiCreateRoomScreen 房间类型选项 */
const roomTypes: Array<{ value: BilldRoom['roomType']; label: string }> = [
  { value: 'SINGLE', label: '单人间' },
  { value: 'MULTI', label: '多人间' },
  { value: 'VOICE', label: '语音房' },
];

const roomTypeHint = computed(() => {
  if (roomType.value === 'MULTI') return '多人视频同台互动，支持观众上麦';
  if (roomType.value === 'VOICE') return '纯音频连麦互动，无需开启摄像头';
  return '个人镜头直播，支持美颜与礼物特效';
});

/** 对齐 Android createRoomBackgrounds 4 套纵向渐变背景 */
const bgPresets = [
  { id: 0, css: 'linear-gradient(180deg, #5A2AA7 0%, #372268 100%)' },
  { id: 1, css: 'linear-gradient(180deg, #162841 0%, #241A37 100%)' },
  { id: 2, css: 'linear-gradient(180deg, #2855A6 0%, #17193E 100%)' },
  { id: 3, css: 'linear-gradient(180deg, #8B5396 0%, #352052 100%)' },
];

const mediaCaptureSupported = computed(
  () => typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia),
);

const priceInvalid = computed(() => {
  if (!paidEnabled.value) return false;
  const num = Number(unlockPriceCoins.value);
  return !Number.isInteger(num) || num < 1 || num > 1_000_000;
});

const canCreate = computed(
  () =>
    title.value.trim().length > 0 &&
    !coverUploading.value &&
    !starting.value &&
    !priceInvalid.value,
);

/** 对齐 Android CameraBeautySettings 四大分区与参数项 */
const beautySections: Array<{ key: BeautySectionKey; title: string }> = [
  { key: 'SKIN', title: '美肤' },
  { key: 'SHAPE', title: '美型' },
  { key: 'BODY', title: '美体' },
  { key: 'FILTER', title: '滤镜' },
];

const beautySkinOptions: BeautyOption[] = [
  { key: 'smooth', title: '磨皮' },
  { key: 'blemish', title: '祛斑痘' },
  { key: 'whiten', title: '美白' },
  { key: 'rosy', title: '红润' },
  { key: 'clarity', title: '清晰' },
  { key: 'sharpen', title: '锐化' },
  { key: 'brightEyes', title: '亮眼' },
  { key: 'whiteTeeth', title: '美牙' },
  { key: 'darkCircles', title: '黑眼圈' },
  { key: 'smileLines', title: '法令纹' },
];

const beautyShapeOptions: BeautyOption[] = [
  { key: 'slim', title: '瘦脸' },
  { key: 'vFace', title: 'V脸' },
  { key: 'narrow', title: '窄脸' },
  { key: 'short', title: '短脸' },
  { key: 'small', title: '小脸' },
  { key: 'cheek', title: '瘦颧骨' },
  { key: 'jaw', title: '瘦下颌' },
  { key: 'bigEyes', title: '大眼' },
  { key: 'roundEyes', title: '圆眼' },
  { key: 'chin', title: '下巴' },
  { key: 'forehead', title: '额头' },
  { key: 'nose', title: '瘦鼻' },
  { key: 'mouth', title: '嘴型' },
  { key: 'lips', title: '丰唇' },
  { key: 'eyeDistance', title: '眼距' },
  { key: 'eyePosition', title: '眼位置' },
  { key: 'noseLength', title: '鼻长' },
  { key: 'philtrum', title: '人中' },
  { key: 'smile', title: '微笑嘴角' },
  { key: 'brows', title: '眉位置' },
];

const beautyBodyOptions: BeautyOption[] = [
  { key: 'bodyWaist', title: '瘦腰' },
  { key: 'bodyShoulders', title: '窄肩' },
  { key: 'bodyHips', title: '收胯' },
  { key: 'bodyLegs', title: '瘦腿' },
];

const beautyFilterOptions: BeautyOption[] = [
  { key: 'original', title: '原图' },
  { key: 'natural', title: '自然' },
  { key: 'gray', title: '质感灰' },
  { key: 'bright', title: '白亮' },
  { key: 'pink', title: '粉嫩' },
  { key: 'cool', title: '冷色调' },
  { key: 'warm', title: '暖阳' },
  { key: 'film', title: '胶片' },
  { key: 'sepia', title: '琥珀' },
  { key: 'mono', title: '黑白' },
  { key: 'vignette', title: '暗角' },
];

const beautyOpen = ref(false);
const beautySection = ref<BeautySectionKey>('SKIN');
const skinKey = ref('smooth');
const shapeKey = ref('slim');
const bodyKey = ref('bodyWaist');
const compareOrigin = ref(false);

const beautyVideoRef = ref<HTMLVideoElement | null>(null);
const beautyStream = ref<MediaStream | null>(null);
const beautyFacing = ref<'user' | 'environment'>('user');
const beautyPreviewError = ref<string | null>(null);

const beautySettings = reactive<BeautySettingsState>({
  enabled: true,
  highPerformance: true,
  filter: 'original',
  filterStrength: 0.65,
  amounts: {
    smooth: 0.35,
    whiten: 0.18,
    rosy: 0.1,
    slim: 0.15,
    bigEyes: 0.1,
  },
});

function beautyStorageKey() {
  return `camera_beauty_${session.user?.id || 0}`;
}

function loadBeautySettings() {
  try {
    const raw = localStorage.getItem(beautyStorageKey());
    if (!raw) return;
    const parsed = JSON.parse(raw) as Partial<BeautySettingsState>;
    if (typeof parsed.enabled === 'boolean') beautySettings.enabled = parsed.enabled;
    if (typeof parsed.highPerformance === 'boolean') {
      beautySettings.highPerformance = parsed.highPerformance;
    }
    if (typeof parsed.filter === 'string') beautySettings.filter = parsed.filter;
    if (typeof parsed.filterStrength === 'number') {
      beautySettings.filterStrength = Math.min(1, Math.max(0, parsed.filterStrength));
    }
    if (parsed.amounts && typeof parsed.amounts === 'object') {
      beautySettings.amounts = { ...parsed.amounts };
    }
  } catch {
    // 忽略损坏的本地缓存
  }
}

function saveBeautySettings() {
  try {
    localStorage.setItem(
      beautyStorageKey(),
      JSON.stringify({
        enabled: beautySettings.enabled,
        highPerformance: beautySettings.highPerformance,
        filter: beautySettings.filter,
        filterStrength: beautySettings.filterStrength,
        amounts: beautySettings.amounts,
      }),
    );
  } catch {
    // 忽略存储配额异常
  }
}

watch(
  beautySettings,
  () => {
    saveBeautySettings();
  },
  { deep: true },
);

const activeBeautyOptions = computed<BeautyOption[]>(() => {
  if (beautySection.value === 'SKIN') return beautySkinOptions;
  if (beautySection.value === 'SHAPE') return beautyShapeOptions;
  if (beautySection.value === 'BODY') return beautyBodyOptions;
  return beautyFilterOptions;
});

const activeBeautyKey = computed(() => {
  if (beautySection.value === 'SKIN') return skinKey.value;
  if (beautySection.value === 'SHAPE') return shapeKey.value;
  if (beautySection.value === 'BODY') return bodyKey.value;
  return beautySettings.filter;
});

const selectedBeautyOption = computed(
  () =>
    activeBeautyOptions.value.find((o) => o.key === activeBeautyKey.value) ||
    activeBeautyOptions.value[0],
);

const currentBeautyValue = computed(() => {
  if (beautySection.value === 'FILTER') return beautySettings.filterStrength;
  return beautySettings.amounts[activeBeautyKey.value] ?? 0;
});

function setCurrentBeautyValue(val: number) {
  const clamped = Math.min(1, Math.max(0, val));
  if (beautySection.value === 'FILTER') {
    beautySettings.filterStrength = clamped;
  } else {
    beautySettings.amounts = {
      ...beautySettings.amounts,
      [activeBeautyKey.value]: clamped,
    };
  }
}

function selectBeautyOption(opt: BeautyOption) {
  if (beautySection.value === 'SKIN') skinKey.value = opt.key;
  else if (beautySection.value === 'SHAPE') shapeKey.value = opt.key;
  else if (beautySection.value === 'BODY') bodyKey.value = opt.key;
  else beautySettings.filter = opt.key;
}

function isOptionModified(opt: BeautyOption): boolean {
  if (beautySection.value === 'FILTER') {
    return opt.key === beautySettings.filter && opt.key !== 'original';
  }
  return (beautySettings.amounts[opt.key] ?? 0) > 0;
}

function resetBeautySection(sec: BeautySectionKey) {
  if (sec === 'FILTER') {
    beautySettings.filter = 'original';
    beautySettings.filterStrength = 0.65;
    return;
  }
  const list =
    sec === 'SKIN'
      ? beautySkinOptions
      : sec === 'SHAPE'
        ? beautyShapeOptions
        : beautyBodyOptions;
  const next = { ...beautySettings.amounts };
  for (const item of list) {
    delete next[item.key];
  }
  beautySettings.amounts = next;
}

function applyNaturalPreset() {
  beautySettings.enabled = true;
  beautySettings.filter = 'natural';
  beautySettings.filterStrength = 0.45;
  beautySettings.amounts = {
    smooth: 0.35,
    whiten: 0.18,
    rosy: 0.1,
    slim: 0.15,
    bigEyes: 0.1,
  };
}

/** 滤镜缩略图与实时预览的 CSS 滤镜映射（对齐 Android beautyThumbnailFilter） */
function filterThumbCss(key: string, strength = 1): string {
  const s = Math.min(1, Math.max(0, strength));
  switch (key) {
    case 'gray':
      return `saturate(${1 - 0.75 * s}) contrast(${1 + 0.06 * s})`;
    case 'mono':
      return `grayscale(${s})`;
    case 'film':
      return `saturate(${1 - 0.22 * s}) contrast(${1 + 0.12 * s})`;
    case 'cool':
      return `hue-rotate(${-10 * s}deg) saturate(${1 + 0.08 * s})`;
    case 'warm':
      return `sepia(${0.22 * s}) saturate(${1 + 0.18 * s}) brightness(${1 + 0.04 * s})`;
    case 'pink':
      return `hue-rotate(${-6 * s}deg) saturate(${1 + 0.2 * s}) brightness(${1 + 0.05 * s})`;
    case 'bright':
      return `brightness(${1 + 0.14 * s}) contrast(${1 + 0.05 * s})`;
    case 'sepia':
      return `sepia(${0.55 * s}) brightness(${1 + 0.04 * s})`;
    case 'vignette':
      return `brightness(${1 - 0.12 * s}) contrast(${1 + 0.12 * s})`;
    case 'natural':
      return `brightness(${1 + 0.06 * s}) saturate(${1 + 0.08 * s})`;
    default:
      return 'none';
  }
}

const previewFilterCss = computed(() => {
  if (!beautySettings.enabled || compareOrigin.value) return 'none';
  const whiten = beautySettings.amounts.whiten ?? 0;
  const smooth = beautySettings.amounts.smooth ?? 0;
  const rosy = beautySettings.amounts.rosy ?? 0;
  const clarity = beautySettings.amounts.clarity ?? 0;
  const baseBrightness = 1 + whiten * 0.16 + smooth * 0.05;
  const baseContrast = 1 + clarity * 0.12 - smooth * 0.04;
  const baseSaturate = 1 + rosy * 0.22;
  const filterPart =
    beautySettings.filter !== 'original'
      ? filterThumbCss(beautySettings.filter, beautySettings.filterStrength)
      : '';
  return `brightness(${baseBrightness.toFixed(2)}) contrast(${baseContrast.toFixed(2)}) saturate(${baseSaturate.toFixed(2)}) ${filterPart}`.trim();
});

async function startBeautyPreview() {
  stopBeautyPreview();
  beautyPreviewError.value = null;
  if (!mediaCaptureSupported.value) {
    beautyPreviewError.value = '开启摄像头，实时查看美颜效果';
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: beautyFacing.value, width: { ideal: 720 }, height: { ideal: 1280 } },
      audio: false,
    });
    beautyStream.value = stream;
    if (beautyVideoRef.value) {
      beautyVideoRef.value.srcObject = stream;
      await beautyVideoRef.value.play().catch(() => undefined);
    }
  } catch {
    beautyPreviewError.value = '开启摄像头，实时查看美颜效果';
  }
}

function stopBeautyPreview() {
  if (beautyStream.value) {
    beautyStream.value.getTracks().forEach((t) => t.stop());
    beautyStream.value = null;
  }
  if (beautyVideoRef.value) {
    beautyVideoRef.value.srcObject = null;
  }
}

async function openBeautyScreen() {
  if (starting.value) return;
  beautyOpen.value = true;
  await startBeautyPreview();
}

function closeBeautyScreen() {
  stopBeautyPreview();
  beautyOpen.value = false;
}

async function flipBeautyCamera() {
  beautyFacing.value = beautyFacing.value === 'user' ? 'environment' : 'user';
  await startBeautyPreview();
}

function onWatchPriceInput(event: Event) {
  const target = event.target as HTMLInputElement;
  const digits = target.value.replace(/\D+/g, '').slice(0, 7);
  unlockPriceCoins.value = digits;
  target.value = digits;
}

async function loadExistingCover() {
  if (!session.token) return;
  try {
    coverPath.value = await platformApi.myLiveCover(session.token);
  } catch {
    // 尚未设置封面时忽略
  }
}

function triggerCoverPick() {
  if (coverUploading.value || starting.value) return;
  fileInputRef.value?.click();
}

async function onCoverFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file || !session.token) return;

  uploadError.value = null;
  if (file.size > 3 * 1024 * 1024) {
    uploadError.value = '封面图片不能超过 3MB';
    session.showToast('封面图片不能超过 3MB');
    return;
  }

  if (localPreviewUrl.value) {
    URL.revokeObjectURL(localPreviewUrl.value);
  }
  localPreviewUrl.value = URL.createObjectURL(file);
  coverUploading.value = true;
  try {
    const saved = await platformApi.uploadLiveCover(session.token, file);
    if (saved) coverPath.value = saved;
    session.showToast('直播间封面已更新');
  } catch (err) {
    const msg = err instanceof Error ? err.message : '封面上传失败';
    uploadError.value = msg;
    session.showToast(msg);
  } finally {
    coverUploading.value = false;
  }
}

async function handleStartLive() {
  if (!session.token || starting.value) return;

  const finalTitle = (title.value.trim() || `${session.user?.username || '我'} 的直播间`).slice(
    0,
    80,
  );
  const priceCoins = paidEnabled.value ? Math.trunc(Number(unlockPriceCoins.value) || 0) : 0;
  if (paidEnabled.value && (priceCoins <= 0 || priceCoins > 1_000_000)) {
    session.showToast('请输入 1～1000000 金币');
    return;
  }

  starting.value = true;
  try {
    const liveSessionId = await platformApi.startLiveSession(session.token);
    if (priceCoins > 0) {
      await platformApi.updateWatchPrice(session.token, String(liveSessionId), priceCoins);
    }

    setHostLiveDraft({
      liveSessionId: String(liveSessionId),
      title: finalTitle,
      roomType: roomType.value,
      welcomeText: welcomeText.value.trim().slice(0, 120) || '欢迎来到直播间',
      announcementText: announcementText.value.trim().slice(0, 300),
      backgroundId: backgroundId.value,
      unlockPriceCoins: priceCoins,
      coverPath: coverPath.value,
      beautyEnabled: beautySettings.enabled,
    });

    await router.replace({
      path: `/room/${liveSessionId}`,
      query: { host: '1' },
    });
  } catch (err) {
    if (err instanceof PlatformHttpError && err.statusCode === 403) {
      profileGateMessage.value =
        err.message || '请先在个人资料填写成年年龄与地区，并确认账号具备开播权限';
    } else {
      session.showToast(err instanceof Error ? err.message : '开播失败，请确认账号权限后重试');
    }
  } finally {
    starting.value = false;
  }
}

onMounted(() => {
  loadBeautySettings();
  if (!title.value && session.user?.username) {
    title.value = `${session.user.username} 的直播间`;
  }
  void loadExistingCover();
});

onBeforeUnmount(() => {
  stopBeautyPreview();
  if (localPreviewUrl.value) {
    URL.revokeObjectURL(localPreviewUrl.value);
  }
});
</script>

<template>
  <div class="create-room-screen">
    <!-- 夜间统一顶栏（对齐 Android QumiScreenHeader(title="创建房间", dark=true)） -->
    <ScreenHeader title="创建房间" dark @back="!starting && router.back()" />

    <!-- 主体滚动表单（对齐 Android QumiCreateRoomScreen） -->
    <div class="create-scroll">
      <div class="form-container">
        <!-- 非 HTTPS 摄像头采集提示横幅 -->
        <div v-if="!mediaCaptureSupported" class="https-banner">
          <ShieldAlert :size="18" />
          <div class="banner-copy">
            <strong>当前浏览环境未开启音视频采集权限</strong>
            <span>通过 HTTPS 或 localhost 访问可启用摄像头与麦克风，当前仍可创建房间并测试控场流程。</span>
          </div>
        </div>

        <!-- 1. 房间类型切换胶囊：单人间 / 多人间 / 语音房 -->
        <section class="field-group">
          <div class="type-row">
            <button
              v-for="item in roomTypes"
              :key="item.value"
              type="button"
              class="type-pill qumi-press"
              :class="{ selected: roomType === item.value }"
              :disabled="starting"
              @click="roomType = item.value"
            >
              {{ item.label }}
            </button>
          </div>
          <p class="type-hint">{{ roomTypeHint }}</p>
        </section>

        <!-- 2. 房间名称磨砂输入区 -->
        <section class="glass-title-card">
          <span class="card-caption">房间名称</span>
          <input
            v-model="title"
            type="text"
            maxlength="80"
            :disabled="starting"
            placeholder="给房间起个名字"
            class="title-input"
          />
        </section>

        <!-- 3. 房间封面 112x112 圆角方块 -->
        <section class="field-group">
          <span class="section-label">房间封面</span>
          <button
            type="button"
            class="cover-tile qumi-press"
            :disabled="coverUploading || starting"
            @click="triggerCoverPick"
          >
            <img src="/assets/live_placeholder_1.jpg" alt="" class="cover-base" />
            <img
              v-if="localPreviewUrl"
              :src="localPreviewUrl"
              alt="封面预览"
              class="cover-base overlay"
            />
            <div v-else-if="coverPath" class="cover-base overlay">
              <AuthedMedia :src="coverPath" kind="image" alt="当前封面" />
            </div>
            <span class="cover-strip">{{ coverUploading ? '上传中…' : '更换封面' }}</span>
          </button>
          <input
            ref="fileInputRef"
            type="file"
            accept="image/*"
            class="hidden-file"
            @change="onCoverFileChange"
          />
          <p v-if="uploadError" class="error-hint">{{ uploadError }}</p>
        </section>

        <!-- 4. 欢迎语磨砂输入 -->
        <section class="field-group">
          <span class="section-label">欢迎语</span>
          <input
            v-model="welcomeText"
            type="text"
            maxlength="120"
            :disabled="starting"
            placeholder="进入直播间时显示的欢迎语"
            class="glass-input"
          />
        </section>

        <!-- 5. 房间公告磨砂输入 -->
        <section class="field-group">
          <span class="section-label">房间公告</span>
          <textarea
            v-model="announcementText"
            rows="3"
            maxlength="300"
            :disabled="starting"
            placeholder="填写本场公告，观众进入直播间时展示"
            class="glass-textarea"
          />
          <span class="counter-hint">{{ announcementText.length }}/300 · 可不填</span>
        </section>

        <!-- 6. 房间背景横向 4 卡（96x120） -->
        <section class="field-group">
          <span class="section-label">房间背景</span>
          <div class="bg-scroll">
            <button
              v-for="bg in bgPresets"
              :key="bg.id"
              type="button"
              class="bg-card qumi-press"
              :class="{ selected: backgroundId === bg.id }"
              :style="{ background: bg.css }"
              @click="backgroundId = bg.id"
            >
              <span class="bg-badge" :class="{ selected: backgroundId === bg.id }">
                {{ backgroundId === bg.id ? '已使用' : '使用背景' }}
              </span>
            </button>
          </div>
        </section>

        <!-- 7. 观看方式（免费观看 / 付费观看） -->
        <section class="watch-mode-card">
          <strong class="watch-mode-title">观看方式</strong>
          <div class="watch-mode-tabs">
            <button
              type="button"
              class="watch-tab qumi-press"
              :class="{ active: !paidEnabled }"
              :disabled="starting"
              @click="paidEnabled = false"
            >
              免费观看
            </button>
            <button
              type="button"
              class="watch-tab qumi-press"
              :class="{ active: paidEnabled }"
              :disabled="starting"
              @click="paidEnabled = true"
            >
              付费观看
            </button>
          </div>

          <template v-if="paidEnabled">
            <div class="price-input-row">
              <span class="price-row-label">本场价格</span>
              <input
                :value="unlockPriceCoins"
                type="text"
                inputmode="numeric"
                maxlength="7"
                :disabled="starting"
                class="watch-price-input"
                @input="onWatchPriceInput"
              />
              <span class="price-unit">金币</span>
            </div>
            <p class="watch-note">
              观众可免费试看 60 秒，支付后可观看本场直播。价格在开播前确定。
            </p>
            <p v-if="priceInvalid" class="error-hint">请输入 1～1000000 金币</p>
          </template>
        </section>
      </div>
    </div>

    <!-- 底部固定操作栏（对齐 Android #171330@.92 + 创建房间 + 美颜设置） -->
    <footer class="create-footer">
      <div class="form-container footer-inner">
        <button
          type="button"
          class="create-submit-btn qumi-press"
          :disabled="!canCreate"
          @click="handleStartLive"
        >
          {{ starting ? '正在开播…' : '创建房间' }}
        </button>

        <button
          v-if="roomType !== 'VOICE'"
          type="button"
          class="beauty-entry-btn qumi-press"
          :disabled="starting"
          @click="openBeautyScreen"
        >
          <Sparkles :size="18" />
          <span>美颜设置</span>
        </button>
      </div>
    </footer>

    <!-- 全屏美颜设置页（1:1 对齐 Android QumiBeautyScreen.kt） -->
    <Teleport to="body">
      <div v-if="beautyOpen" class="beauty-screen">
        <!-- 底层实时预览或占位背景 -->
        <img
          src="/assets/live_placeholder_1.jpg"
          alt=""
          class="beauty-bg-fallback"
          :style="{ filter: previewFilterCss }"
        />
        <video
          ref="beautyVideoRef"
          class="beauty-video"
          :style="{ filter: previewFilterCss }"
          playsinline
          webkit-playsinline
          muted
          autoplay
        />

        <!-- 摄像头未授权/不可用提示 -->
        <div v-if="beautyPreviewError" class="beauty-center-tip">
          <p>{{ beautyPreviewError }}</p>
          <button
            v-if="mediaCaptureSupported"
            type="button"
            class="allow-cam-btn qumi-press"
            @click="startBeautyPreview"
          >
            允许使用摄像头
          </button>
        </div>

        <!-- 顶部渐变遮罩与导航栏 -->
        <div class="beauty-top-scrim" />
        <header class="beauty-header">
          <button type="button" class="beauty-icon-btn qumi-press" aria-label="返回" @click="closeBeautyScreen">
            <ArrowLeft :size="22" />
          </button>
          <strong>美颜设置</strong>
          <button
            type="button"
            class="beauty-icon-btn qumi-press"
            aria-label="翻转摄像头"
            :disabled="!beautyStream"
            @click="flipBeautyCamera"
          >
            <SwitchCamera :size="20" />
          </button>
        </header>

        <!-- 底部美颜控制面板 -->
        <div class="beauty-bottom">
          <!-- 按住对比 & 自然预设 -->
          <div class="beauty-float-row">
            <button
              type="button"
              class="float-pill"
              @pointerdown="compareOrigin = true"
              @pointerup="compareOrigin = false"
              @pointerleave="compareOrigin = false"
              @pointercancel="compareOrigin = false"
            >
              {{ compareOrigin ? '原始画面' : '按住对比' }}
            </button>
            <button type="button" class="float-pill qumi-press" @click="applyNaturalPreset">
              自然预设
            </button>
          </div>

          <!-- 开启美颜 & 高性能模式开关条 -->
          <div class="beauty-switch-bar">
            <label class="switch-item">
              <span>开启美颜</span>
              <input v-model="beautySettings.enabled" type="checkbox" class="qumi-switch" />
            </label>
            <label class="switch-item">
              <span>高性能模式</span>
              <input v-model="beautySettings.highPerformance" type="checkbox" class="qumi-switch" />
            </label>
          </div>

          <!-- 磨砂渐变调节抽屉 -->
          <div class="beauty-drawer">
            <div class="slider-header">
              <span class="slider-title">
                {{ selectedBeautyOption.title }}{{ beautySection === 'FILTER' ? ' · 强度' : '' }}
              </span>
              <span class="slider-badge">
                {{
                  beautySection === 'FILTER' && activeBeautyKey === 'original'
                    ? '原图'
                    : Math.round(currentBeautyValue * 100)
                }}
              </span>
            </div>

            <div class="slider-wrap">
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                :value="currentBeautyValue"
                :disabled="
                  !beautySettings.enabled ||
                  (beautySection === 'FILTER' && activeBeautyKey === 'original')
                "
                class="beauty-range"
                @input="setCurrentBeautyValue(Number(($event.target as HTMLInputElement).value))"
              />
            </div>

            <!-- 横向美颜/滤镜选项卡片列表 -->
            <div class="option-scroll">
              <!-- 恢复按钮 -->
              <button
                type="button"
                class="option-tile qumi-press"
                @click="resetBeautySection(beautySection)"
              >
                <span class="option-box">
                  <RotateCcw :size="22" color="#b9b1cc" />
                </span>
                <span class="option-label">恢复</span>
              </button>

              <!-- 各项参数卡片 -->
              <button
                v-for="opt in activeBeautyOptions"
                :key="opt.key"
                type="button"
                class="option-tile qumi-press"
                :class="{ active: activeBeautyKey === opt.key }"
                @click="selectBeautyOption(opt)"
              >
                <span class="option-box" :class="{ active: activeBeautyKey === opt.key }">
                  <img
                    v-if="beautySection === 'FILTER'"
                    src="/assets/live_placeholder_1.jpg"
                    alt=""
                    class="filter-thumb"
                    :style="{ filter: filterThumbCss(opt.key, 1) }"
                  />
                  <Sparkles
                    v-else
                    :size="20"
                    :color="activeBeautyKey === opt.key ? '#ffffff' : '#cdb9ff'"
                  />
                  <span v-if="isOptionModified(opt)" class="modified-dot" />
                </span>
                <span class="option-label">{{ opt.title }}</span>
              </button>
            </div>

            <p v-if="beautySection === 'SHAPE'" class="section-tip">正对镜头，美型随人脸生效</p>
            <p v-if="beautySection === 'BODY'" class="section-tip body">
              露出肩部和胯部，瘦腿需腿部入镜
            </p>

            <!-- 底部分区 Tab：美肤 / 美型 / 美体 / 滤镜 -->
            <div class="beauty-tabs">
              <button
                v-for="tab in beautySections"
                :key="tab.key"
                type="button"
                class="beauty-tab"
                :class="{ active: beautySection === tab.key }"
                @click="beautySection = tab.key"
              >
                <span>{{ tab.title }}</span>
                <i class="tab-bar" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- 403 开播年龄/资料未完成拦截弹窗（保留跳转 /mine/profile） -->
    <ModalDialog
      :open="Boolean(profileGateMessage)"
      title="需完善开播资料"
      :message="profileGateMessage || ''"
      confirm-label="前往个人资料"
      dismiss-label="稍后再说"
      @confirm="
        profileGateMessage = null;
        router.push('/mine/profile');
      "
      @dismiss="profileGateMessage = null"
    />
  </div>
</template>

<style scoped>
/* 对齐 Android LiveStyle.nightStageBrush 全屏暗夜渐变 */
.create-room-screen {
  min-height: 100dvh;
  background: var(--night-stage);
  color: #ffffff;
  display: flex;
  flex-direction: column;
}

.create-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 14px 16px 24px;
}

.form-container {
  width: 100%;
  max-width: 540px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.https-banner {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 14px;
  background: rgba(255, 196, 107, 0.14);
  border: 1px solid rgba(255, 196, 107, 0.32);
  color: #ffe2b3;
}

.banner-copy {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 12px;
  line-height: 1.45;
}

.banner-copy strong {
  font-size: 13px;
  color: #fff;
}

.field-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.type-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
}

.type-pill {
  height: 46px;
  border-radius: 12px;
  background: var(--glass-fill);
  border: 1px solid var(--glass-border);
  color: #ffffff;
  font-size: 15px;
  font-weight: 500;
  cursor: pointer;
}

.type-pill.selected {
  background: var(--accent-gradient);
  border-color: transparent;
  font-weight: 600;
}

.type-hint {
  margin: 0;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.66);
}

/* 房间名称磨砂输入区 */
.glass-title-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px 16px;
  border-radius: 16px;
  background: var(--glass-fill);
  border: 1px solid var(--glass-border);
}

.card-caption {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.68);
}

.title-input {
  width: 100%;
  border: 0;
  background: transparent;
  color: #ffffff;
  font-size: 21px;
  font-weight: 700;
  outline: none;
  padding: 0;
}

.title-input::placeholder {
  color: rgba(255, 255, 255, 0.45);
  font-size: 20px;
  font-weight: 500;
}

.section-label {
  font-size: 13px;
  color: rgba(255, 255, 255, 0.72);
}

/* 112x112 房间封面方块 */
.cover-tile {
  position: relative;
  width: 112px;
  height: 112px;
  padding: 0;
  border-radius: 14px;
  overflow: hidden;
  background: var(--glass-fill);
  border: 1px solid var(--glass-border);
  cursor: pointer;
}

.cover-base {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.cover-base.overlay {
  position: absolute;
  inset: 0;
}

.cover-strip {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 5px 0;
  background: rgba(0, 0, 0, 0.58);
  color: #ffffff;
  font-size: 12px;
  text-align: center;
}

.hidden-file {
  display: none;
}

.error-hint {
  margin: 0;
  font-size: 12px;
  color: #ffc7d0;
}

.glass-input {
  width: 100%;
  padding: 15px 14px;
  border-radius: 14px;
  background: var(--glass-fill);
  border: 1px solid var(--glass-border);
  color: #ffffff;
  font-size: 15px;
  outline: none;
}

.glass-input::placeholder,
.glass-textarea::placeholder {
  color: rgba(255, 255, 255, 0.45);
}

.glass-textarea {
  width: 100%;
  padding: 14px;
  border-radius: 14px;
  background: var(--glass-fill);
  border: 1px solid var(--glass-border);
  color: #ffffff;
  font-size: 15px;
  line-height: 22px;
  resize: none;
  outline: none;
  font-family: inherit;
}

.counter-hint {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.5);
}

/* 房间背景 96x120 卡片列表 */
.bg-scroll {
  display: flex;
  gap: 10px;
  overflow-x: auto;
  padding-bottom: 2px;
}

.bg-card {
  width: 96px;
  height: 120px;
  flex-shrink: 0;
  border-radius: 14px;
  border: 1px solid var(--glass-border);
  padding: 10px 6px;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  cursor: pointer;
}

.bg-card.selected {
  border: 2px solid #ffffff;
}

.bg-badge {
  padding: 3px 8px;
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.42);
  color: #ffffff;
  font-size: 11px;
}

.bg-badge.selected {
  background: var(--accent);
  font-weight: 600;
}

/* 观看方式卡片 */
.watch-mode-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 15px;
  border-radius: 16px;
  background: var(--glass-fill);
  border: 1px solid var(--glass-border);
}

.watch-mode-title {
  font-size: 15px;
  font-weight: 600;
  color: #ffffff;
}

.watch-mode-tabs {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}

.watch-tab {
  padding: 11px 0;
  border-radius: 10px;
  border: 0;
  background: rgba(255, 255, 255, 0.1);
  color: #ffffff;
  font-size: 14px;
  font-weight: 400;
  cursor: pointer;
}

.watch-tab.active {
  background: #7951ed;
  font-weight: 600;
}

.price-input-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.price-row-label {
  font-size: 14px;
  color: rgba(255, 255, 255, 0.82);
  flex-shrink: 0;
}

.watch-price-input {
  flex: 1;
  min-width: 0;
  padding: 12px;
  border-radius: 10px;
  border: 0;
  background: rgba(255, 255, 255, 0.12);
  color: #ffffff;
  font-size: 17px;
  outline: none;
}

.price-unit {
  font-size: 14px;
  color: #ffffff;
  flex-shrink: 0;
}

.watch-note {
  margin: 0;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.65);
  line-height: 1.45;
}

/* 底部开播与美颜操作栏 */
.create-footer {
  background: rgba(23, 19, 48, 0.92);
  padding: 12px 16px calc(12px + var(--safe-bottom));
}

.footer-inner {
  gap: 4px;
  align-items: center;
}

.create-submit-btn {
  width: 100%;
  height: 50px;
  border-radius: 14px;
  border: 0;
  background: #7951ed;
  color: #ffffff;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
}

.create-submit-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.beauty-entry-btn {
  margin-top: 2px;
  padding: 8px 16px;
  border: 0;
  background: transparent;
  color: #ffffff;
  font-size: 14px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}

/* 全屏美颜页样式（对齐 QumiBeautyScreen.kt） */
.beauty-screen {
  position: fixed;
  inset: 0;
  z-index: 90;
  background: #171522;
  color: #ffffff;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  overflow: hidden;
}

.beauty-bg-fallback,
.beauty-video {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.beauty-bg-fallback {
  opacity: 0.42;
}

.beauty-center-tip {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 32px;
  text-align: center;
  pointer-events: none;
}

.beauty-center-tip p {
  margin: 0;
  font-size: 16px;
  color: #ffffff;
  text-shadow: 0 2px 8px rgba(0, 0, 0, 0.55);
}

.allow-cam-btn {
  pointer-events: auto;
  padding: 10px 18px;
  border-radius: 999px;
  border: 0;
  background: var(--accent);
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.beauty-top-scrim {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 175px;
  background: linear-gradient(180deg, rgba(0, 0, 0, 0.5) 0%, transparent 100%);
  pointer-events: none;
  z-index: 2;
}

.beauty-header {
  position: relative;
  z-index: 3;
  height: calc(58px + var(--safe-top));
  padding: var(--safe-top) 8px 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.beauty-header strong {
  font-size: 18px;
  font-weight: 600;
}

.beauty-icon-btn {
  width: 42px;
  height: 42px;
  border-radius: 50%;
  border: 0;
  background: transparent;
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.beauty-icon-btn:disabled {
  opacity: 0.4;
}

.beauty-bottom {
  position: relative;
  z-index: 3;
  display: flex;
  flex-direction: column;
}

.beauty-float-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
}

.float-pill {
  padding: 9px 14px;
  border-radius: 20px;
  border: 0;
  background: rgba(0, 0, 0, 0.34);
  color: #ffffff;
  font-size: 12px;
  cursor: pointer;
  user-select: none;
}

.beauty-switch-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 16px;
  background: rgba(0, 0, 0, 0.26);
}

.switch-item {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: #ffffff;
  cursor: pointer;
}

.qumi-switch {
  accent-color: #9874ff;
  width: 18px;
  height: 18px;
}

.beauty-drawer {
  border-radius: 22px 22px 0 0;
  background: linear-gradient(180deg, rgba(38, 32, 52, 0.96) 0%, rgba(24, 21, 31, 0.96) 100%);
  padding-top: 10px;
}

.slider-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 22px;
}

.slider-title {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.85);
}

.slider-badge {
  padding: 3px 9px;
  border-radius: 8px;
  background: rgba(152, 116, 255, 0.13);
  color: #cdb9ff;
  font-size: 12px;
}

.slider-wrap {
  padding: 8px 20px 2px;
}

.beauty-range {
  width: 100%;
  accent-color: #9874ff;
}

.option-scroll {
  display: flex;
  gap: 10px;
  overflow-x: auto;
  padding: 10px 14px 16px;
}

.option-tile {
  width: 62px;
  flex-shrink: 0;
  border: 0;
  background: transparent;
  padding: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  cursor: pointer;
}

.option-box {
  position: relative;
  width: 54px;
  height: 54px;
  border-radius: 15px;
  background: linear-gradient(135deg, #393342 0%, #2c2735 100%);
  border: 0.8px solid rgba(255, 255, 255, 0.12);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.option-box.active {
  background: linear-gradient(135deg, #6945b0 0%, #3c2b60 100%);
  border: 1.5px solid #b998ff;
}

.filter-thumb {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.modified-dot {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #9874ff;
}

.option-box.active .modified-dot {
  background: #e7daff;
}

.option-label {
  margin-top: 7px;
  font-size: 11px;
  line-height: 14px;
  color: rgba(255, 255, 255, 0.76);
  white-space: nowrap;
}

.option-tile.active .option-label {
  color: #cdb9ff;
  font-weight: 500;
}

.section-tip {
  margin: 0 0 8px;
  text-align: center;
  font-size: 10px;
  color: rgba(255, 255, 255, 0.42);
}

.section-tip.body {
  color: rgba(255, 255, 255, 0.6);
}

.beauty-tabs {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  height: calc(55px + var(--safe-bottom));
  padding-bottom: var(--safe-bottom);
  border-top: 1px solid rgba(255, 255, 255, 0.1);
}

.beauty-tab {
  border: 0;
  background: transparent;
  color: #ffffff;
  font-size: 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
}

.beauty-tab.active {
  color: #9874ff;
  font-weight: 600;
}

.tab-bar {
  width: 18px;
  height: 3px;
  border-radius: 999px;
  background: transparent;
}

.beauty-tab.active .tab-bar {
  background: #9874ff;
}
</style>
