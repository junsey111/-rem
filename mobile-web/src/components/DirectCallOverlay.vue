<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  ArrowLeftRight,
  Gift as GiftIcon,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  PictureInPicture2,
  SwitchCamera,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-vue-next';
import { newUuidV4 } from '@/api/client';
import { platformApi } from '@/api/platform';
import GiftCelebration from '@/components/GiftCelebration.vue';
import GiftPickerSheet from '@/components/GiftPickerSheet.vue';
import ModalDialog from '@/components/ModalDialog.vue';
import UserAvatar from '@/components/UserAvatar.vue';
import { DEMO_GIFT_CATALOG } from '@/services/giftAssets';
import { useOpenImStore } from '@/services/openImService';
import { useCallStore } from '@/stores/callStore';
import { useSessionStore } from '@/stores/session';
import type { Gift } from '@/types/platform';
import { formatDuration } from '@/utils/money';

const callStore = useCallStore();
const session = useSessionStore();
const openim = useOpenImStore();

const audioSinkRef = ref<HTMLDivElement | null>(null);
const localVideoRef = ref<HTMLVideoElement | null>(null);
const remoteVideoRef = ref<HTMLVideoElement | null>(null);
const pipMiniVideoRef = ref<HTMLVideoElement | null>(null);

const speakerEnabled = ref(true);
const giftPickerOpen = ref(false);
const gifts = ref<Gift[]>(DEMO_GIFT_CATALOG);
const selectedGiftId = ref<string | null>(DEMO_GIFT_CATALOG[0]?.id || null);
const giftSending = ref(false);
const celebrationGift = ref<Gift | null>(null);
const celebrationNonce = ref(0);

let audioObserver: MutationObserver | null = null;

const remoteIdentity = computed(() => callStore.liveKit.remoteVideoIdentities[0] || '');
const isVideoCall = computed(() => callStore.activeCall?.mode === 'video');
const isConnected = computed(() => callStore.activeCall?.status === 'connected');
const callStatusText = computed(() => {
  if (!callStore.activeCall) return '';
  if (isConnected.value) return `已接通 ${formatDuration(callStore.elapsedSeconds)}`;
  return callStore.activeCall.mode === 'video' ? '正在等待对方接听…' : '正在呼叫…';
});

/** 将扬声器开关同步应用到 LiveKit 挂载的所有音频元素 */
function syncAudioMuteState() {
  const container = audioSinkRef.value;
  if (!container) return;
  container.querySelectorAll('audio').forEach((audioEl) => {
    audioEl.muted = !speakerEnabled.value;
  });
}

onMounted(() => {
  callStore.setAudioSink(audioSinkRef.value);
  if (audioSinkRef.value) {
    audioObserver = new MutationObserver(() => syncAudioMuteState());
    audioObserver.observe(audioSinkRef.value, { childList: true, subtree: true });
    syncAudioMuteState();
  }
});

onBeforeUnmount(() => {
  audioObserver?.disconnect();
  audioObserver = null;
});

watch(speakerEnabled, () => {
  syncAudioMuteState();
});

watch(
  [
    () => callStore.activeCall?.callId,
    () => callStore.activeCall?.status,
    () => callStore.minimized,
    () => callStore.remoteSwapped,
    () => callStore.liveKit.cameraEnabled,
    remoteIdentity,
  ],
  async () => {
    await nextTick();
    if (!callStore.activeCall) return;

    if (callStore.minimized) {
      if (isVideoCall.value && isConnected.value && pipMiniVideoRef.value) {
        if (callStore.remoteSwapped) {
          callStore.liveKit.attachLocalVideo(pipMiniVideoRef.value);
        } else if (remoteIdentity.value) {
          callStore.liveKit.attachRemoteVideo(remoteIdentity.value, pipMiniVideoRef.value);
        }
      }
      return;
    }

    if (localVideoRef.value) {
      callStore.liveKit.attachLocalVideo(localVideoRef.value);
    }
    if (remoteVideoRef.value && remoteIdentity.value) {
      callStore.liveKit.attachRemoteVideo(remoteIdentity.value, remoteVideoRef.value);
    }
  },
);

async function openInCallGift() {
  giftPickerOpen.value = true;
  try {
    const catalog = await platformApi.giftCatalog();
    if (catalog.length > 0) {
      gifts.value = catalog;
      if (!selectedGiftId.value) selectedGiftId.value = catalog[0].id;
    }
  } catch {
    // 使用内置默认目录
  }
  await session.refreshWallet();
}

async function handleSendInCallGift() {
  const call = callStore.activeCall;
  if (!call || !session.token || !selectedGiftId.value || giftSending.value) return;
  const gift = gifts.value.find((g) => g.id === selectedGiftId.value) || null;
  giftSending.value = true;
  try {
    const res = await platformApi.sendDmGift(session.token, newUuidV4(), call.peerId, selectedGiftId.value, 1);
    if (res.newBalance !== null && session.wallet) {
      session.wallet = { balance: res.newBalance };
    } else {
      await session.refreshWallet();
    }
    if (res.imCustom) {
      const conv = await openim.ensureSingleConversation(call.peerId);
      if (conv) {
        await openim.sendCustom(call.peerId, conv.conversationID, res.imCustom, res.imExtension, res.imDescription);
      }
    }
    giftPickerOpen.value = false;
    if (gift) {
      celebrationGift.value = gift;
      celebrationNonce.value++;
    }
    session.showToast('通话礼物已送出');
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '送礼失败');
  } finally {
    giftSending.value = false;
  }
}

function toggleMic() {
  void callStore.liveKit.setMicEnabled(!callStore.liveKit.micEnabled).catch((err) => {
    session.showToast(err instanceof Error ? err.message : '麦克风切换失败');
  });
}

function toggleSpeaker() {
  speakerEnabled.value = !speakerEnabled.value;
}

function toggleCamera() {
  void callStore.liveKit.setCameraEnabled(!callStore.liveKit.cameraEnabled).catch((err) => {
    session.showToast(err instanceof Error ? err.message : '摄像头切换失败');
  });
}
</script>

<template>
  <div>
    <!-- 全局通话音频承载容器 -->
    <div ref="audioSinkRef" class="sr-only" aria-hidden="true" />

    <!-- 有料通话资费二次确认弹窗 -->
    <ModalDialog
      :open="Boolean(callStore.pendingDialConfirm)"
      title="付费通话确认"
      :message="
        callStore.pendingDialConfirm
          ? `对方开启了${callStore.pendingDialConfirm.mode === 'video' ? '视频' : '语音'}通话收费（${callStore.pendingDialConfirm.priceCoins} 金币），是否继续发起呼叫？`
          : ''
      "
      confirm-label="立即呼叫"
      dismiss-label="取消"
      @confirm="callStore.confirmPendingDial()"
      @dismiss="callStore.cancelPendingDial()"
    />

    <Teleport to="body">
      <!-- ==================== 1. 全屏来电邀请页 (1:1 对齐 DmIncomingCallPrompt) ==================== -->
      <div v-if="callStore.incomingCall && !callStore.activeCall" class="incoming-fullscreen">
        <div class="incoming-center">
          <UserAvatar
            :avatar="callStore.incomingCall.callerAvatar"
            :name="callStore.incomingCall.callerName"
            :size="110"
          />
          <strong class="incoming-name">{{ callStore.incomingCall.callerName }}</strong>
          <p class="incoming-subtitle">
            邀请你进行{{ callStore.incomingCall.mode === 'video' ? '视频' : '语音' }}通话…
          </p>
          <span v-if="callStore.incomingCall.priceCoins > 0" class="incoming-price-chip">
            本次通话 {{ callStore.incomingCall.priceCoins }} 金币
          </span>
        </div>

        <div class="incoming-actions">
          <div class="round-action-col">
            <button
              type="button"
              class="round-action-btn reject qumi-press"
              aria-label="拒绝"
              @click="callStore.rejectIncomingCall()"
            >
              <PhoneOff :size="30" />
            </button>
            <span>拒绝</span>
          </div>

          <div class="round-action-col">
            <button
              type="button"
              class="round-action-btn accept qumi-press"
              aria-label="接听"
              :disabled="callStore.busy"
              @click="callStore.acceptIncomingCall()"
            >
              <Video v-if="callStore.incomingCall.mode === 'video'" :size="30" />
              <Phone v-else :size="30" />
            </button>
            <span>{{ callStore.busy ? '处理中' : '接听' }}</span>
          </div>
        </div>
      </div>

      <!-- ==================== 2. 1v1 通话全屏表面 (1:1 对齐 DirectCallSurface) ==================== -->
      <div v-if="callStore.activeCall && !callStore.minimized" class="call-fullscreen">
        <!-- 主/副视频画中画容器 -->
        <div v-if="isVideoCall && isConnected" class="video-stage">
          <div
            :class="callStore.remoteSwapped ? 'pip-video-wrap' : 'main-video-wrap'"
            @click="callStore.remoteSwapped = !callStore.remoteSwapped"
          >
            <video
              v-if="remoteIdentity"
              ref="remoteVideoRef"
              autoplay
              playsinline
              class="stage-video"
            />
            <div v-else class="remote-placeholder">
              <UserAvatar
                :avatar="callStore.activeCall.peerAvatar"
                :name="callStore.activeCall.peerName"
                :size="90"
              />
            </div>
            <span v-if="callStore.remoteSwapped" class="swap-badge">
              <ArrowLeftRight :size="15" />
            </span>
          </div>

          <div
            :class="callStore.remoteSwapped ? 'main-video-wrap' : 'pip-video-wrap'"
            @click="callStore.remoteSwapped = !callStore.remoteSwapped"
          >
            <video
              v-if="callStore.liveKit.cameraEnabled"
              ref="localVideoRef"
              autoplay
              muted
              playsinline
              class="stage-video"
              :class="{ mirrored: callStore.liveKit.facingMode === 'user' }"
            />
            <div v-else class="pip-off-hint">摄像头已关闭</div>
            <span v-if="!callStore.remoteSwapped" class="swap-badge">
              <ArrowLeftRight :size="15" />
            </span>
          </div>
        </div>

        <!-- 非视频通话或未接通时居中的头像与呼出状态 -->
        <div v-if="!isVideoCall || !isConnected" class="voice-or-wait-center">
          <UserAvatar
            :avatar="callStore.activeCall.peerAvatar"
            :name="callStore.activeCall.peerName"
            :size="104"
          />
          <strong class="center-peer-name">{{ callStore.activeCall.peerName }}</strong>
          <span v-if="!isConnected" class="center-wait-status">{{ callStatusText }}</span>
        </div>

        <!-- 顶部状态与最小化按钮 -->
        <header class="call-top-bar">
          <button
            type="button"
            class="top-min-btn qumi-press"
            aria-label="缩小通话"
            @click="callStore.minimized = true"
          >
            <PictureInPicture2 :size="20" />
          </button>

          <span class="top-status-pill">{{ callStatusText }}</span>
        </header>

        <!-- 底部渐变控制坞（对齐 DirectCallSurface 2 行视频 / 1 行语音 60px 按钮） -->
        <footer class="call-bottom-dock">
          <!-- 视频通话第一行：麦克风 / 扬声器 / 摄像头 -->
          <div v-if="isVideoCall" class="dock-row">
            <div class="dock-action-item">
              <button
                type="button"
                class="dock-circle-btn qumi-press"
                :class="{ active: callStore.liveKit.micEnabled }"
                :disabled="!isConnected"
                @click="toggleMic"
              >
                <Mic v-if="callStore.liveKit.micEnabled" :size="28" />
                <MicOff v-else :size="28" />
              </button>
              <span :class="{ dim: !isConnected }">{{ callStore.liveKit.micEnabled ? '麦克风已开' : '麦克风已关' }}</span>
            </div>

            <div class="dock-action-item">
              <button
                type="button"
                class="dock-circle-btn qumi-press"
                :class="{ active: speakerEnabled }"
                :disabled="!isConnected"
                @click="toggleSpeaker"
              >
                <Volume2 v-if="speakerEnabled" :size="28" />
                <VolumeX v-else :size="28" />
              </button>
              <span :class="{ dim: !isConnected }">{{ speakerEnabled ? '扬声器已开' : '扬声器已关' }}</span>
            </div>

            <div class="dock-action-item">
              <button
                type="button"
                class="dock-circle-btn qumi-press"
                :class="{ active: callStore.liveKit.cameraEnabled }"
                :disabled="!isConnected"
                @click="toggleCamera"
              >
                <Video v-if="callStore.liveKit.cameraEnabled" :size="28" />
                <VideoOff v-else :size="28" />
              </button>
              <span :class="{ dim: !isConnected }">{{ callStore.liveKit.cameraEnabled ? '摄像头已开' : '摄像头已关' }}</span>
            </div>
          </div>

          <!-- 主控制行：视频通话（送礼 / 挂断 / 翻转摄像头），语音通话（麦克风 / 挂断 / 扬声器） -->
          <div class="dock-row">
            <div v-if="isVideoCall" class="dock-action-item">
              <button
                type="button"
                class="dock-circle-btn qumi-press"
                :disabled="!isConnected"
                @click="openInCallGift"
              >
                <GiftIcon :size="28" />
              </button>
              <span :class="{ dim: !isConnected }">送礼</span>
            </div>
            <div v-else class="dock-action-item">
              <button
                type="button"
                class="dock-circle-btn qumi-press"
                :class="{ active: callStore.liveKit.micEnabled }"
                :disabled="!isConnected"
                @click="toggleMic"
              >
                <Mic v-if="callStore.liveKit.micEnabled" :size="28" />
                <MicOff v-else :size="28" />
              </button>
              <span :class="{ dim: !isConnected }">{{ callStore.liveKit.micEnabled ? '麦克风已开' : '麦克风已关' }}</span>
            </div>

            <div class="dock-action-item">
              <button
                type="button"
                class="dock-circle-btn hangup qumi-press"
                @click="callStore.endActiveCall()"
              >
                <PhoneOff :size="28" />
              </button>
              <span>{{ isConnected ? '挂断' : '取消' }}</span>
            </div>

            <div v-if="isVideoCall" class="dock-action-item">
              <button
                type="button"
                class="dock-circle-btn qumi-press"
                :disabled="!isConnected || !callStore.liveKit.cameraEnabled"
                @click="callStore.liveKit.switchCamera()"
              >
                <SwitchCamera :size="28" />
              </button>
              <span :class="{ dim: !isConnected || !callStore.liveKit.cameraEnabled }">翻转摄像头</span>
            </div>
            <div v-else class="dock-action-item">
              <button
                type="button"
                class="dock-circle-btn qumi-press"
                :class="{ active: speakerEnabled }"
                :disabled="!isConnected"
                @click="toggleSpeaker"
              >
                <Volume2 v-if="speakerEnabled" :size="28" />
                <VolumeX v-else :size="28" />
              </button>
              <span :class="{ dim: !isConnected }">{{ speakerEnabled ? '扬声器已开' : '扬声器已关' }}</span>
            </div>
          </div>
        </footer>

        <GiftCelebration
          :gift="celebrationGift"
          :nonce="celebrationNonce"
          :sender-name="session.user?.username || '我'"
          :sender-avatar="session.user?.avatar || null"
        />
      </div>

      <!-- ==================== 3. 最小化小窗 (126x174px, 1:1 对齐 DirectCallSurface minimized) ==================== -->
      <button
        v-if="callStore.activeCall && callStore.minimized"
        type="button"
        class="call-pip-card qumi-press"
        aria-label="回到通话"
        @click="callStore.minimized = false"
      >
        <video
          v-if="isVideoCall && isConnected"
          ref="pipMiniVideoRef"
          autoplay
          :muted="callStore.remoteSwapped"
          playsinline
          class="pip-card-video"
        />
        <div v-else class="pip-card-avatar">
          <UserAvatar
            :avatar="callStore.activeCall.peerAvatar"
            :name="callStore.activeCall.peerName"
            :size="64"
          />
        </div>
        <div class="pip-card-time">
          {{ isConnected ? formatDuration(callStore.elapsedSeconds) : '呼叫中' }}
        </div>
      </button>
    </Teleport>

    <GiftPickerSheet
      :open="giftPickerOpen"
      :gifts="gifts"
      :selected-id="selectedGiftId"
      :balance="session.wallet?.balance ?? null"
      :busy="giftSending"
      appearance="dm"
      @select="(id) => (selectedGiftId = id)"
      @send="handleSendInCallGift"
      @dismiss="giftPickerOpen = false"
      @recharge="
        giftPickerOpen = false;
        callStore.minimized = true;
      "
    />
  </div>
</template>

<style scoped>
.sr-only {
  position: absolute;
  width: 0;
  height: 0;
  opacity: 0;
  pointer-events: none;
}

/* 来电邀请全屏遮罩 (#5D378F -> #171024) */
.incoming-fullscreen {
  position: fixed;
  inset: 0;
  z-index: 1200;
  background: linear-gradient(180deg, #5d378f 0%, #171024 100%);
  padding: calc(32px + var(--safe-top)) 32px calc(32px + var(--safe-bottom));
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
}

.incoming-center {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.incoming-name {
  margin-top: 24px;
  color: #ffffff;
  font-size: 25px;
  font-weight: 600;
}

.incoming-subtitle {
  margin: 12px 0 0;
  color: #d9cde9;
  font-size: 15px;
}

.incoming-price-chip {
  margin-top: 12px;
  padding: 4px 12px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.16);
  color: #ffffff;
  font-size: 12px;
}

.incoming-actions {
  width: 100%;
  max-width: 360px;
  padding-bottom: 28px;
  display: flex;
  justify-content: space-around;
}

.round-action-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.round-action-col span {
  color: #ffffff;
  font-size: 13px;
}

.round-action-btn {
  width: 66px;
  height: 66px;
  border-radius: 999px;
  color: #ffffff;
  display: grid;
  place-items: center;
}

.round-action-btn.reject {
  background: #e34d6c;
}

.round-action-btn.accept {
  background: #39be85;
}

/* 通话全屏表面 (#38313F -> #17131F) */
.call-fullscreen {
  position: fixed;
  inset: 0;
  z-index: 1200;
  background: linear-gradient(180deg, #38313f 0%, #17131f 100%);
  overflow: hidden;
}

.video-stage {
  position: absolute;
  inset: 0;
}

.main-video-wrap {
  position: absolute;
  inset: 0;
  background: #17131f;
}

.pip-video-wrap {
  position: absolute;
  top: calc(78px + var(--safe-top));
  right: 18px;
  width: 96px;
  height: 140px;
  border-radius: 12px;
  background: #2e263a;
  overflow: hidden;
  z-index: 5;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.45);
  cursor: pointer;
}

.stage-video {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.stage-video.mirrored {
  transform: scaleX(-1);
}

.remote-placeholder {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
}

.pip-off-hint {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  font-size: 11px;
  color: #d9ceea;
  text-align: center;
  padding: 6px;
}

.swap-badge {
  position: absolute;
  right: 5px;
  bottom: 5px;
  color: #ffffff;
  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.7));
}

.voice-or-wait-center {
  position: absolute;
  inset: 0;
  padding-bottom: 100px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  z-index: 2;
}

.center-peer-name {
  margin-top: 16px;
  color: #ffffff;
  font-size: 25px;
  font-weight: 500;
}

.center-wait-status {
  margin-top: 12px;
  color: #d9ceea;
  font-size: 13px;
}

.call-top-bar {
  position: relative;
  z-index: 6;
  padding: calc(14px + var(--safe-top)) 18px 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.top-min-btn {
  width: 40px;
  height: 40px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.3);
  color: #ffffff;
  display: grid;
  place-items: center;
}

.top-status-pill {
  padding: 7px 12px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.3);
  color: #ffffff;
  font-size: 14px;
}

.call-bottom-dock {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 6;
  background: linear-gradient(180deg, transparent 0%, rgba(0, 0, 0, 0.55) 100%);
  padding: 26px 28px calc(26px + var(--safe-bottom));
  display: flex;
  flex-direction: column;
  gap: 22px;
}

.dock-row {
  width: 100%;
  max-width: 420px;
  margin: 0 auto;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
}

.dock-action-item {
  width: 72px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 9px;
}

.dock-action-item span {
  color: #ffffff;
  font-size: 11px;
  text-align: center;
}

.dock-action-item span.dim {
  opacity: 0.45;
}

.dock-circle-btn {
  width: 60px;
  height: 60px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.23);
  color: #ffffff;
  display: grid;
  place-items: center;
}

.dock-circle-btn.active {
  background: #ffffff;
  color: #211d28;
}

.dock-circle-btn.hangup {
  background: #ff4e59;
  color: #ffffff;
}

.dock-circle-btn:disabled {
  opacity: 0.45;
}

/* 最小化悬浮窗 126x174 */
.call-pip-card {
  position: fixed;
  top: calc(56px + var(--safe-top));
  right: 16px;
  z-index: 1200;
  width: 126px;
  height: 174px;
  border-radius: 16px;
  background: #251d32;
  overflow: hidden;
  padding: 0;
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.42);
  display: flex;
  align-items: center;
  justify-content: center;
}

.pip-card-video {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.pip-card-avatar {
  display: grid;
  place-items: center;
}

.pip-card-time {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  color: #ffffff;
  font-size: 12px;
  padding: 8px;
  text-align: center;
}
</style>
