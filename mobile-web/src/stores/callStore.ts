import { computed, ref, watch } from 'vue';
import { defineStore } from 'pinia';
import { platformApi } from '@/api/platform';
import { useLiveKitRoom } from '@/services/liveKitRoom';
import { useSessionStore } from '@/stores/session';
import type { DmCallMode, DmCallSession } from '@/types/platform';

export interface DialTargetPeer {
  peerId: string;
  peerName: string;
  peerAvatar?: string | null;
}

export interface IncomingDmCallBanner {
  callId: string;
  callerId: string;
  callerName: string;
  callerAvatar: string | null;
  mode: DmCallMode;
  priceCoins: number;
}

export interface PendingDialConfirm {
  peer: DialTargetPeer;
  mode: DmCallMode;
  priceCoins: number;
}

/**
 * 全局 1v1 LiveKit 音视频通话管家：来电轮询、收费确认、全屏/小窗切换、通话计时与状态同步。
 */
export const useCallStore = defineStore('dmCall', () => {
  const session = useSessionStore();
  const liveKit = useLiveKitRoom();

  const activeCall = ref<DmCallSession | null>(null);
  const incomingCall = ref<IncomingDmCallBanner | null>(null);
  const pendingDialConfirm = ref<PendingDialConfirm | null>(null);
  const minimized = ref(false);
  const elapsedSeconds = ref(0);
  const busy = ref(false);
  const errorText = ref<string | null>(null);
  const remoteSwapped = ref(false);

  let incomingTimer: number | null = null;
  let callStateTimer: number | null = null;
  let elapsedTimer: number | null = null;
  let connectedReported = false;
  let audioSinkEl: HTMLElement | null = null;

  const isInCall = computed(() => Boolean(activeCall.value));

  function setAudioSink(el: HTMLElement | null) {
    audioSinkEl = el;
    liveKit.setAudioSinkContainer(el);
  }

  function startIncomingPolling() {
    stopIncomingPolling();
    if (!session.token) return;
    const poll = async () => {
      if (!session.token || activeCall.value) return;
      try {
        const call = await platformApi.incomingDmCall(session.token);
        if (!activeCall.value) {
          incomingCall.value = call;
        }
      } catch {
        // 静默等待下一轮轮询
      }
    };
    void poll();
    incomingTimer = window.setInterval(() => {
      void poll();
    }, 3500);
  }

  function stopIncomingPolling() {
    if (incomingTimer !== null) {
      window.clearInterval(incomingTimer);
      incomingTimer = null;
    }
  }

  function clearCallTimers() {
    if (callStateTimer !== null) {
      window.clearInterval(callStateTimer);
      callStateTimer = null;
    }
    if (elapsedTimer !== null) {
      window.clearInterval(elapsedTimer);
      elapsedTimer = null;
    }
  }

  function ensureElapsedTicking() {
    if (elapsedTimer !== null) return;
    elapsedTimer = window.setInterval(() => {
      elapsedSeconds.value += 1;
    }, 1000);
  }

  async function reportConnectedIfReady() {
    if (!activeCall.value || !session.token || connectedReported) return;
    connectedReported = true;
    activeCall.value = { ...activeCall.value, status: 'connected' };
    ensureElapsedTicking();
    try {
      await platformApi.markDmCallConnected(session.token, activeCall.value.callId);
    } catch {
      // 忽略幂等回传失败
    }
  }

  watch(
    () => liveKit.remoteIdentities.value.length,
    (count) => {
      if (count > 0 && activeCall.value) {
        void reportConnectedIfReady();
      }
    },
  );

  function startActiveCallWatchers() {
    clearCallTimers();
    callStateTimer = window.setInterval(() => {
      void pollActiveCallDetail();
    }, 2500);
  }

  async function pollActiveCallDetail() {
    const call = activeCall.value;
    if (!call || !session.token) return;
    try {
      const detail = await platformApi.dmCallDetail(session.token, call.callId);
      const st = String(detail.status || '').toLowerCase();
      if (st === 'ended' || st === 'rejected' || st === 'missed' || st === 'cancelled') {
        session.showToast(st === 'rejected' ? '对方已拒绝通话' : '通话已结束');
        await cleanupCall();
      } else if (st === 'connected' || st === 'active') {
        void reportConnectedIfReady();
      }
    } catch {
      // 忽略短暂网络错误
    }
  }

  async function cleanupCall() {
    clearCallTimers();
    connectedReported = false;
    activeCall.value = null;
    minimized.value = false;
    elapsedSeconds.value = 0;
    remoteSwapped.value = false;
    await liveKit.disconnect();
    void session.refreshWallet();
  }

  /** 请求发起 1v1 通话（开启视频收费传出价时跳过对方价格查询与二次确认，否则按对方收费设置弹出确认框） */
  async function requestDial(peer: DialTargetPeer, mode: DmCallMode, offeredPriceCoins?: number) {
    if (!session.token || busy.value || activeCall.value) return;
    errorText.value = null;
    if (mode === 'video' && offeredPriceCoins !== undefined && offeredPriceCoins > 0) {
      await dialNow(peer, mode, offeredPriceCoins, offeredPriceCoins);
      return;
    }
    busy.value = true;
    try {
      const priceCoins = await platformApi.peerCallPrice(session.token, peer.peerId);
      if (priceCoins > 0) {
        pendingDialConfirm.value = { peer, mode, priceCoins };
      } else {
        await dialNow(peer, mode, 0);
      }
    } catch (err) {
      session.showToast(err instanceof Error ? err.message : '无法查询对方通话设置');
    } finally {
      busy.value = false;
    }
  }

  async function confirmPendingDial() {
    const pending = pendingDialConfirm.value;
    if (!pending) return;
    pendingDialConfirm.value = null;
    await dialNow(pending.peer, pending.mode, pending.priceCoins);
  }

  function cancelPendingDial() {
    pendingDialConfirm.value = null;
  }

  async function dialNow(
    peer: DialTargetPeer,
    mode: DmCallMode,
    acceptedPriceCoins: number,
    offeredPriceCoins?: number,
  ) {
    if (!session.token) return;
    busy.value = true;
    errorText.value = null;
    connectedReported = false;
    elapsedSeconds.value = 0;
    minimized.value = false;

    const canCapture = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
    if (!canCapture) {
      session.showToast('当前非 HTTPS 环境，无法采集本地音视频，将以静音接收状态接入');
    }

    try {
      const res = await platformApi.startDmCall(session.token, {
        peerId: peer.peerId,
        mode,
        acceptedPriceCoins,
        offeredPriceCoins,
      });
      activeCall.value = {
        callId: res.callId,
        peerId: peer.peerId,
        peerName: peer.peerName,
        peerAvatar: peer.peerAvatar ?? null,
        mode: res.mode,
        direction: 'outgoing',
        status: 'ringing',
        priceCoins: res.priceCoins,
        livekitUrl: res.url,
        livekitToken: res.token,
        roomName: res.room,
      };
      liveKit.setAudioSinkContainer(audioSinkEl);
      await liveKit.connect(res.url, res.token, {
        publishAudio: canCapture,
        publishVideo: canCapture && res.mode === 'video',
        facing: 'user',
      });
      startActiveCallWatchers();
    } catch (err) {
      session.showToast(err instanceof Error ? err.message : '发起通话失败');
      await cleanupCall();
    } finally {
      busy.value = false;
    }
  }

  async function acceptIncomingCall() {
    const call = incomingCall.value;
    if (!call || !session.token || busy.value) return;
    busy.value = true;
    connectedReported = false;
    elapsedSeconds.value = 0;
    minimized.value = false;
    const canCapture = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
    if (!canCapture) {
      session.showToast('当前非 HTTPS 环境，无法开启本地麦克风/摄像头');
    }
    try {
      const res = await platformApi.joinDmCall(session.token, call.callId, call.priceCoins);
      incomingCall.value = null;
      activeCall.value = {
        callId: res.callId,
        peerId: call.callerId,
        peerName: call.callerName,
        peerAvatar: call.callerAvatar,
        mode: res.mode,
        direction: 'incoming',
        status: 'connected',
        priceCoins: res.priceCoins,
        livekitUrl: res.url,
        livekitToken: res.token,
        roomName: res.room,
      };
      liveKit.setAudioSinkContainer(audioSinkEl);
      await liveKit.connect(res.url, res.token, {
        publishAudio: canCapture,
        publishVideo: canCapture && res.mode === 'video',
        facing: 'user',
      });
      ensureElapsedTicking();
      void reportConnectedIfReady();
      startActiveCallWatchers();
    } catch (err) {
      session.showToast(err instanceof Error ? err.message : '接听失败');
      await cleanupCall();
    } finally {
      busy.value = false;
    }
  }

  async function rejectIncomingCall() {
    const call = incomingCall.value;
    incomingCall.value = null;
    if (!call || !session.token) return;
    try {
      await platformApi.endDmCall(session.token, call.callId, 'rejected');
    } catch {
      // 忽略拒绝请求失败
    }
  }

  async function endActiveCall() {
    const call = activeCall.value;
    if (call && session.token) {
      try {
        await platformApi.endDmCall(session.token, call.callId, 'ended');
      } catch {
        // 忽略挂断请求失败
      }
    }
    await cleanupCall();
  }

  return {
    liveKit,
    activeCall,
    incomingCall,
    pendingDialConfirm,
    minimized,
    elapsedSeconds,
    busy,
    errorText,
    remoteSwapped,
    isInCall,
    setAudioSink,
    startIncomingPolling,
    stopIncomingPolling,
    requestDial,
    confirmPendingDial,
    cancelPendingDial,
    acceptIncomingCall,
    rejectIncomingCall,
    endActiveCall,
  };
});
