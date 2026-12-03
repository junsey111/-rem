<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import GiftArtwork from '@/components/GiftArtwork.vue';
import UserAvatar from '@/components/UserAvatar.vue';
import {
  buildThemedGiftParticles,
  computeScreenShake,
  computeStageArtworkPose,
  drawGiftSpecialBackground,
  drawGiftSpecialMidground,
  drawGiftStageAura,
  drawRisingBannerParticles,
  drawThemedParticles,
  getChoreographyTier,
  hashString,
  hexRgba,
  resolveGiftChoreography,
  STAGE_CENTER_Y_FRAC,
  type GiftParticleSpec,
  type GiftThemeSpec,
} from '@/services/giftEffects';
import type { Gift } from '@/types/platform';

const props = withDefaults(
  defineProps<{
    gift: Gift | null;
    nonce: number;
    senderName?: string;
    senderAvatar?: string | null;
    quantity?: number;
  }>(),
  {
    senderName: '我',
    senderAvatar: null,
    quantity: 1,
  },
);

const emit = defineEmits<{
  finished: [];
}>();

const visible = ref(false);
const stageCanvasRef = ref<HTMLCanvasElement | null>(null);
const bannerCanvasRef = ref<HTMLCanvasElement | null>(null);
const shakeBoxRef = ref<HTMLDivElement | null>(null);
const stageArtworkRef = ref<HTMLDivElement | null>(null);
const pedestalRef = ref<HTMLDivElement | null>(null);
const pedestalRingRef = ref<HTMLDivElement | null>(null);
const stageBadgeRef = ref<HTMLDivElement | null>(null);
const bannerAnchorRef = ref<HTMLDivElement | null>(null);
const bannerArtRef = ref<HTMLDivElement | null>(null);
const comboWrapRef = ref<HTMLDivElement | null>(null);

const activeGift = ref<Gift | null>(null);
const activeTheme = ref<GiftThemeSpec | null>(null);
const activeSenderName = ref('我');
const activeSenderAvatar = ref<string | null>(null);
const activeQty = ref(1);
const viewportMinDim = ref(typeof window !== 'undefined' ? Math.min(window.innerWidth, window.innerHeight) : 390);

const artworkSizePx = computed(() => {
  const baseDp = activeTheme.value?.artworkSizeDp ?? 168;
  const scale = Math.min(1.22, Math.max(0.86, viewportMinDim.value / 390));
  return Math.round(baseDp * scale);
});

const badgeSubText = computed(() => {
  const giftName = activeGift.value?.name || '心意礼物';
  const qty = Math.max(1, activeQty.value);
  const who = activeSenderName.value.trim();
  return who ? `🔥 ${who} 豪送 · ${giftName} ×${qty} 🔥` : `✨ ${giftName} ×${qty} · 全屏华彩 ✨`;
});

let rafId = 0;
let activeRunToken = 0;

function stopLoop() {
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
}

function springOvershoot(tSec: number, durationSec: number): number {
  const p = Math.min(1, Math.max(0, tSec / durationSec));
  if (p >= 1) return 1;
  // 阻尼弹簧逼近 1.0，复现 Q 弹入场过冲手感
  return 1 - Math.exp(-7.5 * p) * Math.cos(10.5 * p);
}

function startPlayback(gift: Gift, nonce: number) {
  stopLoop();
  const runToken = ++activeRunToken;
  const theme = resolveGiftChoreography(gift);
  const tier = getChoreographyTier(theme, gift.coinPrice);
  const seed = nonce + hashString(gift.id || '') * 31 + hashString(gift.name || '');
  const particles: GiftParticleSpec[] = buildThemedGiftParticles(seed, theme);

  activeGift.value = gift;
  activeTheme.value = theme;
  activeSenderName.value = props.senderName || '我';
  activeSenderAvatar.value = props.senderAvatar || null;
  activeQty.value = Math.max(1, props.quantity || 1);
  visible.value = true;

  void nextTick().then(() => {
    if (runToken !== activeRunToken) return;
    const totalMs = theme.durationMs;
    const startTs = performance.now();

    const renderFrame = (now: number) => {
      if (runToken !== activeRunToken) return;
      const elapsedMs = Math.max(0, now - startTs);
      const t = elapsedMs / 1000;
      const p = Math.min(1, elapsedMs / totalMs);

      // 主淡入/淡出透明度
      const fadeIn = Math.min(1, elapsedMs / 220);
      const fadeOutStart = Math.max(900, totalMs - 420);
      const fadeOut = elapsedMs >= fadeOutStart ? 1 - Math.min(1, (elapsedMs - fadeOutStart) / 420) : 1;
      const masterAlpha = Math.max(0, Math.min(1, fadeIn * fadeOut));

      const w = window.innerWidth;
      const h = window.innerHeight;
      viewportMinDim.value = Math.min(w, h);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      // 1. 全屏主题背景 + 舞台背光 + 专属演出 + 物理粒子
      const canvas = stageCanvasRef.value;
      if (canvas) {
        const targetW = Math.floor(w * dpr);
        const targetH = Math.floor(h * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, w, h);

          const baseScale =
            0.18 + ((tier >= 2 ? 1.18 : 1.08) - 0.18) * springOvershoot(t, 0.55);
          const pose = computeStageArtworkPose(theme, p, t, baseScale, masterAlpha);
          const stageCx = w * 0.5;
          const stageCy = h * STAGE_CENTER_Y_FRAC;
          const maxRadius = Math.min(w, h) * (tier === 3 ? 0.62 : tier === 2 ? 0.52 : 0.44);

          drawGiftSpecialBackground(ctx, w, h, theme, t, masterAlpha);
          drawGiftStageAura(ctx, w, theme, stageCx, stageCy, maxRadius, pose, p, t, masterAlpha);
          drawGiftSpecialMidground(ctx, w, h, theme, pose, p, t, masterAlpha);
          drawThemedParticles(ctx, w, h, particles, p, t, masterAlpha);

          // 同步舞台抖动位移
          const shake = computeScreenShake(theme, p, t);
          if (shakeBoxRef.value) {
            shakeBoxRef.value.style.transform =
              shake.xPx !== 0 || shake.yPx !== 0
                ? `translate3d(${shake.xPx.toFixed(1)}px, ${shake.yPx.toFixed(1)}px, 0)`
                : '';
          }

          // 同步主礼物图标位姿与旋转底座
          if (pedestalRef.value) {
            pedestalRef.value.style.opacity = pose.showPedestal ? masterAlpha.toFixed(3) : '0';
          }
          if (pedestalRingRef.value) {
            pedestalRingRef.value.style.transform = `rotate(${(t * 18).toFixed(1)}deg)`;
          }
          if (stageArtworkRef.value) {
            const tx = pose.offsetXWidthRatio * w;
            const ty = pose.offsetYDp;
            stageArtworkRef.value.style.opacity = pose.alpha.toFixed(3);
            stageArtworkRef.value.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${pose.scaleX.toFixed(3)}, ${pose.scaleY.toFixed(3)}) rotate(${pose.rotationDeg.toFixed(2)}deg)`;
          }

          // 同步舞台下方铭牌淡入微滑
          if (stageBadgeRef.value) {
            const slideP = Math.min(1, elapsedMs / 340);
            const easedSlide = 1 - Math.pow(1 - slideP, 3);
            const ty = 36 * (1 - easedSlide);
            stageBadgeRef.value.style.opacity = masterAlpha.toFixed(3);
            stageBadgeRef.value.style.transform = `translate(-50%, ${ty.toFixed(1)}px)`;
          }
        }
      }

      // 2. 左下角横幅进场/退场位姿与上方飘升爱心星芒
      if (bannerAnchorRef.value) {
        const bannerInP = Math.min(1, elapsedMs / 320);
        const easedIn = 1 - Math.pow(1 - bannerInP, 3);
        const tx = elapsedMs >= fadeOutStart ? -48 * (1 - fadeOut) : -120 * (1 - easedIn);
        bannerAnchorRef.value.style.opacity = masterAlpha.toFixed(3);
        bannerAnchorRef.value.style.transform = `translate3d(${tx.toFixed(1)}px, 0, 0)`;
      }
      if (bannerArtRef.value) {
        const bob = Math.sin(t * 5.2);
        bannerArtRef.value.style.transform = `scale(${(1 + 0.08 * bob).toFixed(3)}) rotate(${(6 * bob).toFixed(2)}deg)`;
      }
      if (comboWrapRef.value) {
        const countPop = 0.3 + 0.7 * springOvershoot(t, 0.45);
        const pulse = 1 + 0.06 * Math.sin(t * 9);
        const rot = -18 * (1 - Math.min(1, t / 0.35));
        comboWrapRef.value.style.transform = `scale(${(countPop * pulse).toFixed(3)}) rotate(${rot.toFixed(2)}deg)`;
      }

      const bannerCanvas = bannerCanvasRef.value;
      if (bannerCanvas) {
        const bw = 320;
        const bh = 110;
        if (bannerCanvas.width !== Math.floor(bw * dpr) || bannerCanvas.height !== Math.floor(bh * dpr)) {
          bannerCanvas.width = Math.floor(bw * dpr);
          bannerCanvas.height = Math.floor(bh * dpr);
        }
        const bctx = bannerCanvas.getContext('2d');
        if (bctx) {
          bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          bctx.clearRect(0, 0, bw, bh);
          drawRisingBannerParticles(bctx, bw, bh, theme, t, masterAlpha);
        }
      }

      if (elapsedMs < totalMs) {
        rafId = requestAnimationFrame(renderFrame);
      } else {
        visible.value = false;
        stopLoop();
        emit('finished');
      }
    };

    rafId = requestAnimationFrame(renderFrame);
  });
}

watch(
  () => [props.nonce, props.gift?.id] as const,
  ([nonce]) => {
    if (!props.gift || nonce <= 0) return;
    startPlayback(props.gift, nonce);
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  activeRunToken++;
  stopLoop();
});

const bannerSurfaceStyle = computed(() => {
  const th = activeTheme.value;
  if (!th) return {};
  return {
    background: `linear-gradient(90deg, rgba(26, 15, 46, 0.90) 0%, ${hexRgba(th.primary, 0.56)} 46%, ${hexRgba(th.secondary, 0.32)} 82%, rgba(26, 15, 46, 0.22) 100%)`,
    borderColor: hexRgba(th.accent, 0.85),
    boxShadow: `0 10px 28px ${hexRgba(th.primary, 0.38)}`,
  };
});

const badgeSurfaceStyle = computed(() => {
  const th = activeTheme.value;
  if (!th) return {};
  return {
    background: `linear-gradient(90deg, rgba(20, 8, 38, 0.92) 0%, ${hexRgba(th.primary, 0.85)} 38%, ${hexRgba(th.secondary, 0.78)} 68%, rgba(20, 8, 38, 0.92) 100%)`,
    borderColor: hexRgba(th.accent, 0.92),
    boxShadow: `0 8px 26px ${hexRgba(th.glow, 0.45)}`,
  };
});

const pedestalOuterStyle = computed(() => {
  const th = activeTheme.value;
  if (!th) return {};
  return {
    background: `radial-gradient(circle, ${hexRgba(th.glow, 0.34)} 0%, ${hexRgba(th.primary, 0.16)} 56%, transparent 76%)`,
  };
});

const pedestalRingStyle = computed(() => {
  const th = activeTheme.value;
  if (!th) return {};
  return {
    background: `conic-gradient(from 0deg, ${th.accent}, #ffffff, ${th.primary}, ${th.secondary}, ${th.accent})`,
    boxShadow: `0 0 24px ${hexRgba(th.glow, 0.48)}`,
  };
});
</script>

<template>
  <Teleport to="body">
    <div v-if="visible && activeGift && activeTheme" class="celebration-layer" aria-hidden="true">
      <div ref="shakeBoxRef" class="shake-frame">
        <!-- 1. 全屏舞台粒子 / 光效 / 烟花 / 闪电 Canvas -->
        <canvas ref="stageCanvasRef" class="stage-canvas" />

        <!-- 2. 上移至 0.305h 黄金视区的礼物主舞台（彻底避开左下横幅与评论流） -->
        <div class="stage-center-slot">
          <div
            ref="pedestalRef"
            class="pedestal-wrap"
            :style="{ width: `${artworkSizePx + 44}px`, height: `${artworkSizePx + 44}px` }"
          >
            <div
              class="pedestal-glow"
              :style="{
                width: `${Math.round(artworkSizePx * 1.04)}px`,
                height: `${Math.round(artworkSizePx * 1.04)}px`,
                ...pedestalOuterStyle,
              }"
            />
            <div
              ref="pedestalRingRef"
              class="pedestal-ring"
              :style="{
                width: `${Math.round(artworkSizePx * 0.88)}px`,
                height: `${Math.round(artworkSizePx * 0.88)}px`,
                ...pedestalRingStyle,
              }"
            >
              <div class="pedestal-ring-core" />
            </div>
          </div>

          <div
            ref="stageArtworkRef"
            class="stage-artwork-mover"
            :style="{
              marginLeft: `${-Math.round(artworkSizePx / 2)}px`,
              marginTop: `${-Math.round(artworkSizePx / 2)}px`,
            }"
          >
            <GiftArtwork :gift="activeGift" :size="artworkSizePx" class="stage-art" />
          </div>

          <!-- 紧贴舞台下方的新年/霓虹流光铭牌（始终居于左下方横幅之上） -->
          <div
            ref="stageBadgeRef"
            class="stage-badge"
            :style="{
              top: `calc(50% + ${Math.round(artworkSizePx * 0.49)}px)`,
              ...badgeSurfaceStyle,
            }"
          >
            <span class="badge-shimmer" />
            <div class="badge-tag" :style="{ color: activeTheme.accent }">{{ activeTheme.badgeLabel }}</div>
            <div class="badge-main">{{ badgeSubText }}</div>
          </div>
        </div>
      </div>

      <!-- 3. 左下角流光礼物横幅与上方飘升爱心星芒 -->
      <div ref="bannerAnchorRef" class="gift-banner-anchor">
        <canvas ref="bannerCanvasRef" class="banner-float-canvas" />
        <div class="gift-banner" :style="bannerSurfaceStyle">
          <span class="banner-shimmer" />
          <div
            class="avatar-sweep-ring"
            :style="{
              background: `conic-gradient(from 0deg, ${activeTheme.accent}, ${activeTheme.primary}, ${activeTheme.secondary}, ${activeTheme.accent})`,
            }"
          >
            <UserAvatar :avatar="activeSenderAvatar" :name="activeSenderName" :size="40" />
          </div>
          <div class="banner-text">
            <div class="banner-sender">{{ activeSenderName }}</div>
            <div class="banner-gift" :style="{ color: activeTheme.accent }">送出 {{ activeGift.name }}</div>
          </div>
          <div ref="bannerArtRef" class="banner-art-wrap">
            <GiftArtwork :gift="activeGift" :size="46" />
          </div>
          <div ref="comboWrapRef" class="combo-wrap">
            <span class="combo-shadow" :style="{ color: hexRgba(activeTheme.primary, 0.55) }">×{{ activeQty }}</span>
            <span class="combo-num">×{{ activeQty }}</span>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.celebration-layer {
  position: fixed;
  inset: 0;
  z-index: 980;
  pointer-events: none;
  overflow: hidden;
}

.shake-frame {
  position: absolute;
  inset: 0;
  will-change: transform;
}

.stage-canvas {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100dvh;
  display: block;
}

.stage-center-slot {
  position: fixed;
  left: 50%;
  top: 30.5%;
  width: 0;
  height: 0;
}

.pedestal-wrap {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
}

.pedestal-glow {
  position: absolute;
  border-radius: 50%;
}

.pedestal-ring {
  position: relative;
  border-radius: 50%;
  padding: 2px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.pedestal-ring-core {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(20, 8, 38, 0.55) 0%, rgba(20, 8, 38, 0.16) 70%, transparent 100%);
}

.stage-artwork-mover {
  position: absolute;
  left: 0;
  top: 0;
  opacity: 0;
  will-change: transform, opacity;
}

.stage-art {
  filter: drop-shadow(0 16px 30px rgba(0, 0, 0, 0.56));
}

.stage-badge {
  position: absolute;
  left: 50%;
  opacity: 0;
  overflow: hidden;
  padding: 6px 16px;
  border-radius: 22px;
  border: 1.6px solid;
  text-align: center;
  white-space: nowrap;
  max-width: min(340px, 88vw);
  will-change: transform, opacity;
}

.badge-shimmer {
  position: absolute;
  inset: 0;
  background: linear-gradient(110deg, transparent 28%, rgba(255, 255, 255, 0.34) 50%, transparent 72%);
  animation: sweep-slide 1.45s linear infinite;
}

.badge-tag {
  position: relative;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.04em;
}

.badge-main {
  position: relative;
  color: #ffffff;
  font-size: 12px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
}

.gift-banner-anchor {
  position: fixed;
  left: 14px;
  bottom: calc(188px + var(--safe-bottom));
  opacity: 0;
  will-change: transform, opacity;
}

.banner-float-canvas {
  position: absolute;
  left: 0;
  top: -42px;
  width: 320px;
  height: 110px;
  pointer-events: none;
}

.gift-banner {
  position: relative;
  max-width: min(332px, calc(100vw - 28px));
  overflow: hidden;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 12px 6px 6px;
  border-radius: 999px;
  border: 1.6px solid;
}

.banner-shimmer {
  position: absolute;
  inset: 0;
  background: linear-gradient(110deg, transparent 25%, rgba(255, 255, 255, 0.28) 50%, transparent 75%);
  animation: sweep-slide 1.5s linear infinite;
}

.avatar-sweep-ring {
  position: relative;
  width: 46px;
  height: 46px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  animation: ring-spin 3.2s linear infinite;
}

.banner-text {
  position: relative;
  min-width: 0;
  flex: 1;
}

.banner-sender {
  color: #ffffff;
  font-size: 14px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.banner-gift {
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.banner-art-wrap {
  position: relative;
  width: 50px;
  height: 50px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.combo-wrap {
  position: relative;
  padding-left: 4px;
  will-change: transform;
}

.combo-shadow {
  position: absolute;
  left: 5.5px;
  top: 1.5px;
  font-size: 29px;
  font-weight: 900;
  font-style: italic;
}

.combo-num {
  position: relative;
  font-size: 28px;
  font-weight: 900;
  font-style: italic;
  color: #fff3b0;
}

@keyframes ring-spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes sweep-slide {
  0% {
    transform: translateX(-110%);
  }
  100% {
    transform: translateX(130%);
  }
}
</style>
