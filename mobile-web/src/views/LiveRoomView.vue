<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  Gift as GiftIcon,
  Heart,
  History,
  Megaphone,
  Mic,
  MicOff,
  Power,
  Share2,
  Sparkles,
  SwitchCamera,
  Ticket,
  Users,
  Video,
  VideoOff,
  X,
} from 'lucide-vue-next';
import { buildHlsUrl, newUuidV4, PlatformHttpError, resolveApiMediaUrl } from '@/api/client';
import { platformApi } from '@/api/platform';
import BottomSheet from '@/components/BottomSheet.vue';
import CohostDrawer from '@/components/CohostDrawer.vue';
import GiftCelebration from '@/components/GiftCelebration.vue';
import GiftHistorySheet from '@/components/GiftHistorySheet.vue';
import GiftPickerSheet from '@/components/GiftPickerSheet.vue';
import LiveEndedModal from '@/components/LiveEndedModal.vue';
import LiveHlsPlayer from '@/components/LiveHlsPlayer.vue';
import ModalDialog from '@/components/ModalDialog.vue';
import PkSheet from '@/components/PkSheet.vue';
import SupportQrDialog from '@/components/SupportQrDialog.vue';
import UserAvatar from '@/components/UserAvatar.vue';
import WatchPriceModal from '@/components/WatchPriceModal.vue';
import { DEMO_GIFT_CATALOG } from '@/services/giftAssets';
import { createPendingGift, GiftOutbox } from '@/services/giftOutbox';
import { HostRoomRegistration } from '@/services/hostRoomRegistration';
import { useLiveKitRoom } from '@/services/liveKitRoom';
import { RoomGiftChannel } from '@/services/roomGiftChannel';
import { watchPhaseAllowsPlayback, WatchSession, WatchUnlockStore } from '@/services/watchSession';
import { clearHostLiveDraft, getHostLiveDraft } from '@/stores/liveDraft';
import { useSessionStore } from '@/stores/session';
import type {
  BilldRoom,
  CohostMode,
  Gift,
  LiveMatchScore,
  LiveSettlement,
  LiveStats,
  PendingGift,
  PublicUser,
  RoomActivityLine,
  RoomGiftBroadcast,
  RoomRankPerson,
  WatchAccess,
  WatchPhase,
} from '@/types/platform';

/** 对齐 Android LiveRoomChrome.kt 入场安全提示语 */
const LIVE_ENTRY_NOTICE =
  '欢迎来到现场直播。请文明互动，禁止传播违法违规内容；切勿私下交易转账，谨防网络诈骗。';

interface MosaicTile {
  key: string;
  isLocal: boolean;
  identity: string;
  label: string;
}

const route = useRoute();
const router = useRouter();
const session = useSessionStore();

const roomId = computed(() => String(route.params.roomId || '').trim());
const streamUrl = computed(() => (roomId.value ? buildHlsUrl(roomId.value) : ''));

const roomMeta = ref<BilldRoom | null>(null);
const hostDraft = computed(() => getHostLiveDraft(roomId.value));
const isHost = computed(
  () =>
    route.query.host === '1' ||
    Boolean(hostDraft.value) ||
    Boolean(
      session.user?.id &&
        roomMeta.value?.creatorId &&
        session.user.id === roomMeta.value.creatorId,
    ),
);
const effectiveRoomType = computed<BilldRoom['roomType']>(
  () => hostDraft.value?.roomType || roomMeta.value?.roomType || 'SINGLE',
);
const effectiveBackgroundId = computed(
  () => hostDraft.value?.backgroundId ?? roomMeta.value?.backgroundId ?? 0,
);

/** 对齐 Android roomBackgroundBrush 的 4 套纵向渐变背景 */
const stageBgCss = computed(() => {
  const palettes = [
    'linear-gradient(180deg, #5A2AA7 0%, #372268 100%)',
    'linear-gradient(180deg, #162841 0%, #241A37 100%)',
    'linear-gradient(180deg, #2855A6 0%, #17193E 100%)',
    'linear-gradient(180deg, #8B5396 0%, #352052 100%)',
  ];
  return palettes[Math.abs(effectiveBackgroundId.value) % palettes.length];
});

const roomEndedOrMissing = ref(false);
const playerState = ref<'loading' | 'playing' | 'error'>('loading');
const roomStartedAt = ref<number>(Date.now());

// 观看权限 / 试看计时状态机
const watchSession = new WatchSession();
const watchPhase = ref<WatchPhase>('CHECKING');
const watchRemaining = ref(0);
const watchAccessSnapshot = ref<WatchAccess | null>(null);
const watchErrorText = ref<string | null>(null);
const unlockBusy = ref(false);

const playbackAllowed = computed(() => isHost.value || watchPhaseAllowsPlayback(watchPhase.value));
const liveKit = useLiveKitRoom();
const hasLiveKitVideo = computed(
  () =>
    (isHost.value && effectiveRoomType.value !== 'VOICE' && liveKit.cameraEnabled.value) ||
    liveKit.remoteVideoIdentities.value.length > 0,
);
const hlsEnabled = computed(
  () =>
    Boolean(streamUrl.value) &&
    playbackAllowed.value &&
    !isHost.value &&
    !roomEndedOrMissing.value &&
    liveKit.remoteVideoIdentities.value.length === 0,
);

// 主播与连麦 / PK 实时状态
const hostStats = ref<LiveStats>({ giftCoins: 0, rewardDiamonds: 0 });
const currentWatchPrice = ref(0);
const beautyEnabled = ref(true);
const activeMatch = ref<LiveMatchScore | null>(null);
const pendingInviteCount = ref(0);
const cohostOpen = ref(false);
const pkSheetOpen = ref(false);
const priceModalOpen = ref(false);
const endConfirmOpen = ref(false);
const endingLive = ref(false);
const settlementData = ref<LiveSettlement | null>(null);
const settlementOpen = ref(false);
const selfCohostMode = ref<CohostMode | null>(null);
const selfCohostMuted = ref(false);

const localVideoEl = ref<HTMLVideoElement | null>(null);
const audioSinkEl = ref<HTMLDivElement | null>(null);
const remoteVideoEls = new Map<string, HTMLVideoElement>();
let lastConnectedMatchId: number | null | undefined = undefined;
let liveKitRoomConnectedId = '';

function setRemoteVideoRef(identity: string, el: HTMLVideoElement | null) {
  if (el) {
    remoteVideoEls.set(identity, el);
    liveKit.attachRemoteVideo(identity, el);
  } else {
    remoteVideoEls.delete(identity);
    liveKit.attachRemoteVideo(identity, null);
  }
}

/** 对齐 Android LiveMosaic.kt 多人视频分屏矩阵算法 */
function computeMosaicRowSizes(count: number): number[] {
  if (count <= 0) return [];
  if (count <= 2) return [count];
  if (count === 3) return [2, 1];
  if (count === 4) return [2, 2];
  if (count === 5) return [2, 3];
  const rows: number[] = [];
  let rem = count;
  while (rem > 0) {
    const take = Math.min(3, rem);
    rows.push(take);
    rem -= take;
  }
  return rows;
}

const mosaicTiles = computed<MosaicTile[]>(() => {
  const list: MosaicTile[] = [];
  if (liveKit.cameraEnabled.value && (isHost.value || selfCohostMode.value === 'VIDEO')) {
    list.push({
      key: 'local',
      isLocal: true,
      identity: String(session.user?.id || 'local'),
      label: isHost.value ? displayHostName.value : session.user?.username || '我（连麦）',
    });
  }
  for (const ident of liveKit.remoteVideoIdentities.value) {
    list.push({
      key: `remote-${ident}`,
      isLocal: false,
      identity: ident,
      label: ident === String(roomMeta.value?.creatorId) ? displayHostName.value : `连麦 #${ident}`,
    });
  }
  return list;
});

const mosaicRows = computed<MosaicTile[][]>(() => {
  const tiles = mosaicTiles.value;
  const sizes = computeMosaicRowSizes(tiles.length);
  const rows: MosaicTile[][] = [];
  let offset = 0;
  for (const sz of sizes) {
    rows.push(tiles.slice(offset, offset + sz));
    offset += sz;
  }
  return rows;
});

// 实时房间互动状态
const viewers = ref<number | null>(null);
const viewerIds = ref<number[]>([]);
const activityLines = ref<RoomActivityLine[]>([]);
const roomLeaders = ref<RoomRankPerson[]>([]);
const entryNoticeVisible = ref(true);
const commentListEl = ref<HTMLDivElement | null>(null);
const likes = ref(0);
const heartBursts = ref<Array<{ id: number; left: number }>>([]);
let lastTapAt = 0;
let entryNoticeTimer: number | null = null;

// 发言输入（对齐 RoomChatSheet.kt）
const commentOpen = ref(false);
const commentDraft = ref('');
const commentSending = ref(false);
const commentError = ref<string | null>(null);
const commentInputRef = ref<HTMLInputElement | null>(null);

async function openCommentComposer() {
  commentOpen.value = true;
  await nextTick();
  commentInputRef.value?.focus({ preventScroll: true });
}

// 礼物体系与 Outbox 幂等防重
const gifts = ref<Gift[]>(DEMO_GIFT_CATALOG);
const giftPickerOpen = ref(false);
const selectedGiftId = ref<string | null>(DEMO_GIFT_CATALOG[0]?.id || null);
const giftSending = ref(false);
const pendingGiftDraft = ref<PendingGift | null>(null);
const pendingVerifyBusy = ref(false);

// 全屏礼物庆典
const celebrationGift = ref<Gift | null>(null);
const celebrationNonce = ref(0);
const celebrationSenderName = ref('');
const celebrationSenderAvatar = ref<string | null>(null);
const celebrationQuantity = ref(1);

// 榜单 / 观众席 / 公告 / 主播名片 / 客服充值弹窗
const rankSheetOpen = ref(false);
const rankPeriod = ref<'daily' | 'weekly' | 'monthly'>('daily');
const rankLoading = ref(false);
const rankError = ref<string | null>(null);
const rankList = ref<RoomRankPerson[]>([]);

const viewersSheetOpen = ref(false);
const viewersLoading = ref(false);
const viewersError = ref(false);
const viewerProfiles = ref<PublicUser[]>([]);

const hostModalOpen = ref(false);
const hostProfile = ref<PublicUser | null>(null);
const followBusy = ref(false);

const announcementOpen = ref(false);
const historySheetOpen = ref(false);
const qrDialogOpen = ref(false);
const qrKind = ref<'support' | 'recharge'>('recharge');

const displayTitle = computed(
  () => hostDraft.value?.title || roomMeta.value?.title || `直播间 #${roomId.value}`,
);
const displayHostName = computed(() =>
  isHost.value
    ? session.user?.username || roomMeta.value?.host || '我'
    : roomMeta.value?.host || '现场主播',
);
const displayWelcomeText = computed(
  () => hostDraft.value?.welcomeText?.trim() || roomMeta.value?.welcomeText?.trim() || '欢迎来到直播间',
);
const displayAnnouncement = computed(
  () => hostDraft.value?.announcementText?.trim() || roomMeta.value?.announcementText?.trim() || '',
);
const displayCover = computed(
  () =>
    resolveApiMediaUrl(hostDraft.value?.coverPath || roomMeta.value?.coverPath) ||
    '/assets/live_placeholder_1.jpg',
);
const hostAvatar = computed(() =>
  isHost.value
    ? session.user?.avatar || hostProfile.value?.avatar || null
    : hostProfile.value?.avatar || null,
);

const entryNoticeFullText = computed(() => {
  if (displayAnnouncement.value) {
    return `${LIVE_ENTRY_NOTICE}\n房间公告：${displayAnnouncement.value}`;
  }
  return LIVE_ENTRY_NOTICE;
});

const hostElapsedSeconds = computed(() =>
  Math.max(0, Math.floor((Date.now() - roomStartedAt.value) / 1000)),
);

const leaderBorderColors = ['#F4CA72', '#D5DCEC', '#DBAB8F'];

function rankIndexColor(idx: number): string {
  if (idx === 0) return '#F3C667';
  if (idx === 1) return '#C4CFE6';
  if (idx === 2) return '#DF9E74';
  return '#A09DB6';
}

let unlockStore: WatchUnlockStore | null = null;
let giftOutbox: GiftOutbox | null = null;
const giftChannel = new RoomGiftChannel();
const hostReg = new HostRoomRegistration();

let activityTimer: number | null = null;
let previewTimer: number | null = null;
let leadersTimer: number | null = null;
let heartbeatInFlight = false;
let disposed = false;

function syncWatchRefs() {
  watchPhase.value = watchSession.phase;
  watchRemaining.value = watchSession.shownRemaining;
  watchAccessSnapshot.value = watchSession.access;
}

async function flushHeartbeat(batch = watchSession.pollNew(false)) {
  if (!batch || !session.token || !roomId.value || heartbeatInFlight) return;
  heartbeatInFlight = true;
  try {
    const updated = await platformApi.watchHeartbeat(
      session.token,
      roomId.value,
      batch.requestId,
      batch.deltaSeconds,
    );
    watchSession.acknowledge(batch);
    watchSession.onAccess(updated);
    syncWatchRefs();
  } catch (err) {
    if (watchSession.phase === 'SYNCING') {
      void loadWatchAccess();
    } else if (err instanceof PlatformHttpError && err.statusCode === 404) {
      watchSession.onUnavailable();
      syncWatchRefs();
    }
  } finally {
    heartbeatInFlight = false;
  }
}

async function loadWatchAccess() {
  if (!session.token || !roomId.value) return;
  watchErrorText.value = null;
  try {
    const access = await platformApi.watchAccess(session.token, roomId.value);
    if (disposed) return;
    watchSession.onAccess(access);
    syncWatchRefs();
  } catch (err) {
    if (disposed) return;
    if (err instanceof PlatformHttpError && err.statusCode === 404) {
      watchSession.onUnavailable();
      roomEndedOrMissing.value = true;
    } else {
      watchErrorText.value = err instanceof Error ? err.message : '观看权限校验失败';
    }
    syncWatchRefs();
  }
}

async function handleUnlockRoom() {
  if (!session.token || !roomId.value || unlockBusy.value) return;
  const price = watchAccessSnapshot.value?.unlockPriceCoins ?? 0;
  const balance = session.wallet?.balance ?? 0;
  if (price > 0 && balance < price) {
    session.showToast('余额不足，请到「我的」充值后再解锁');
    return;
  }

  unlockBusy.value = true;
  watchErrorText.value = null;
  if (!unlockStore && session.user?.id) {
    unlockStore = new WatchUnlockStore(session.user.id);
  }
  const existingReq = unlockStore?.load(roomId.value);
  const requestId = existingReq || newUuidV4();
  unlockStore?.save(roomId.value, requestId);

  try {
    const updated = await platformApi.watchUnlock(session.token, roomId.value, requestId);
    unlockStore?.clear(roomId.value);
    watchSession.onAccess(updated);
    syncWatchRefs();
    void session.refreshWallet();
    session.showToast('解锁成功，欢迎继续观看');
  } catch (err) {
    if (
      err instanceof PlatformHttpError &&
      (err.errorCode === 'INSUFFICIENT_BALANCE' || err.message.includes('余额不足'))
    ) {
      unlockStore?.clear(roomId.value);
      session.showToast('余额不足，请到「我的」充值后再解锁');
    } else {
      watchErrorText.value = err instanceof Error ? err.message : '解锁失败，请重试';
    }
  } finally {
    unlockBusy.value = false;
  }
}

async function loadRoomMetadata() {
  if (!roomId.value) return;
  try {
    const list = await platformApi.liveRooms();
    if (disposed) return;
    const matched = list.find((r) => r.roomId === roomId.value) || null;
    if (matched) {
      roomMeta.value = matched;
      roomEndedOrMissing.value = false;
      if (session.token && matched.creatorId > 0) {
        void loadHostPublicProfile(matched.creatorId);
      }
    } else if (!roomMeta.value) {
      roomMeta.value = null;
    }
  } catch {
    // 忽略目录短暂失败
  }
}

async function loadHostPublicProfile(creatorId: number) {
  if (!session.token || creatorId <= 0) return;
  try {
    const users = await platformApi.searchUsers(session.token, String(creatorId));
    hostProfile.value = users.find((u) => u.id === creatorId) || null;
  } catch {
    // 忽略主播公开卡片读取异常
  }
}

async function loadRoomLeaders() {
  if (!session.token || !roomId.value) return;
  try {
    const top = await platformApi.roomContributors(session.token, roomId.value, 'daily', 3);
    if (!disposed) {
      roomLeaders.value = top.slice(0, 3);
    }
  } catch {
    // 忽略榜单摘要短暂失败
  }
}

async function pollMatchAndStats() {
  if (!session.token || !roomId.value) return;
  try {
    const match = await platformApi.liveMatch(session.token, roomId.value);
    if (disposed) return;
    const prevMatchId = activeMatch.value?.matchId ?? null;
    activeMatch.value = match;
    if (match && match.matchId !== prevMatchId) {
      void ensureRoomLiveKit();
    } else if (!match && prevMatchId) {
      void ensureRoomLiveKit();
    }
  } catch {
    // 忽略 PK 拉取异常
  }

  if (isHost.value) {
    try {
      const [stats, invs] = await Promise.all([
        platformApi.liveStats(session.token, roomId.value),
        platformApi.matchInvitations(session.token).catch(() => []),
      ]);
      if (!disposed) {
        hostStats.value = stats;
        pendingInviteCount.value = invs.filter(
          (inv) => inv.status === 'PENDING' && String(inv.opponentLiveId) === String(roomId.value),
        ).length;
      }
    } catch {
      // 忽略统计短暂异常
    }
  }
}

async function ensureRoomLiveKit(force = false) {
  if (!session.token || !roomId.value || disposed) return;
  if (!isHost.value && !playbackAllowed.value) return;
  const matchId = activeMatch.value?.matchId ?? null;
  if (
    !force &&
    liveKitRoomConnectedId === roomId.value &&
    lastConnectedMatchId === matchId &&
    liveKit.connected.value
  ) {
    return;
  }

  liveKitRoomConnectedId = roomId.value;
  lastConnectedMatchId = matchId;
  const canCapture =
    typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
  const wantAudio = isHost.value || selfCohostMode.value !== null;
  const wantVideo =
    (isHost.value && effectiveRoomType.value !== 'VOICE') || selfCohostMode.value === 'VIDEO';

  if ((wantAudio || wantVideo) && !canCapture) {
    session.showToast('当前非 HTTPS 访问环境，无法开启本地麦克风/摄像头采集');
  }

  try {
    const res = await platformApi.liveKitToken(session.token, roomId.value, matchId);
    if (disposed || !res.url || !res.token) return;
    await liveKit.connect(res.url, res.token, {
      publishAudio: wantAudio && canCapture,
      publishVideo: wantVideo && canCapture,
      facing: 'user',
    });
    if (wantAudio && canCapture && selfCohostMuted.value && !isHost.value) {
      await liveKit.setMicEnabled(false);
    }
    await nextTick();
    if (localVideoEl.value) {
      liveKit.attachLocalVideo(localVideoEl.value);
    }
  } catch {
    // 若仅观众浏览纯 HLS 房间，LiveKit token 或媒体未激活时静默回退 HLS
  }
}

async function onCohostStatusChange(mode: CohostMode | null, muted: boolean) {
  const changedMode = selfCohostMode.value !== mode;
  selfCohostMode.value = mode;
  selfCohostMuted.value = muted;
  if (isHost.value) return;

  const canCapture =
    typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
  if (mode === null) {
    if (liveKit.micEnabled.value) await liveKit.setMicEnabled(false).catch(() => {});
    if (liveKit.cameraEnabled.value) await liveKit.setCameraEnabled(false).catch(() => {});
    return;
  }
  if (!liveKit.connected.value) {
    await ensureRoomLiveKit(true);
    return;
  }
  if (!canCapture) {
    if (changedMode) session.showToast('连麦已接通，但本地推流需 HTTPS 安全访问权限');
    return;
  }
  await liveKit.setMicEnabled(!muted).catch(() => {});
  await liveKit.setCameraEnabled(mode === 'VIDEO').catch(() => {});
  await nextTick();
  if (localVideoEl.value) liveKit.attachLocalVideo(localVideoEl.value);
}

async function toggleHostMic() {
  if (!navigator.mediaDevices?.getUserMedia) {
    session.showToast('当前环境无麦克风权限（需 HTTPS 访问）');
    return;
  }
  try {
    await liveKit.setMicEnabled(!liveKit.micEnabled.value);
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '麦克风切换失败');
  }
}

async function toggleHostCamera() {
  if (effectiveRoomType.value === 'VOICE') {
    session.showToast('语音房模式暂不开启视频画面');
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    session.showToast('当前环境无摄像头权限（需 HTTPS 访问）');
    return;
  }
  try {
    await liveKit.setCameraEnabled(!liveKit.cameraEnabled.value);
    await nextTick();
    if (localVideoEl.value) liveKit.attachLocalVideo(localVideoEl.value);
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '摄像头切换失败');
  }
}

async function handleSwitchCamera() {
  try {
    await liveKit.switchCamera();
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '切换前后摄像头失败');
  }
}

async function confirmEndLive() {
  if (!session.token || !roomId.value || endingLive.value) return;
  endingLive.value = true;
  try {
    await platformApi.closeLiveSession(session.token, roomId.value);
  } catch {
    // 即使接口超时也继续释放本地连接与拉取结算
  }

  hostReg.stop(true);
  await liveKit.disconnect();
  stopTimers();
  clearHostLiveDraft(roomId.value);

  try {
    settlementData.value = await platformApi.liveSettlement(session.token, roomId.value);
  } catch {
    settlementData.value = null;
  } finally {
    endingLive.value = false;
    endConfirmOpen.value = false;
    settlementOpen.value = true;
  }
}

/** 对齐 Android PK 进度条：按当前房间视角计算我方/对手分数与粉蓝双色占比 */
const pkSummary = computed(() => {
  const m = activeMatch.value;
  if (!m || m.status !== 'OPEN') return null;
  const selfIsInitiator = String(m.initiatorLiveId) === String(roomId.value);
  const ownPoints = selfIsInitiator ? m.initiatorDiamonds : m.opponentDiamonds;
  const rivalPoints = selfIsInitiator ? m.opponentDiamonds : m.initiatorDiamonds;
  const total = ownPoints + rivalPoints;
  const ownShare =
    total === 0 ? 50 : Math.min(92, Math.max(8, Math.round((ownPoints / total) * 100)));
  const remainSec = m.endsAt
    ? Math.max(0, Math.floor((Date.parse(m.endsAt) - Date.now()) / 1000))
    : 0;
  const mm = String(Math.floor(remainSec / 60)).padStart(2, '0');
  const ss = String(remainSec % 60).padStart(2, '0');
  return {
    ...m,
    ownPoints,
    rivalPoints,
    ownShare,
    timerText: `${mm}:${ss}`,
  };
});

async function scrollCommentsBottom() {
  await nextTick();
  if (commentListEl.value) {
    commentListEl.value.scrollTop = commentListEl.value.scrollHeight;
  }
}

async function pollActivity() {
  if (!session.token || !roomId.value) return;
  try {
    const act = await platformApi.roomActivity(session.token, roomId.value, isHost.value);
    if (disposed) return;
    if (act.viewers !== null) viewers.value = act.viewers;
    viewerIds.value = act.viewerIds;
    if (act.lines.length > 0) {
      const prevLast = activityLines.value[activityLines.value.length - 1]?.id;
      activityLines.value = act.lines;
      const nextLast = act.lines[act.lines.length - 1]?.id;
      if (nextLast !== prevLast) {
        void scrollCommentsBottom();
      }
    }
  } catch {
    // 静默等待下一轮轮询
  }
}

async function loadGiftsAndWallet() {
  try {
    const catalog = await platformApi.giftCatalog();
    if (catalog.length > 0 && !disposed) {
      gifts.value = catalog;
      if (!selectedGiftId.value || !catalog.some((g) => g.id === selectedGiftId.value)) {
        selectedGiftId.value = catalog[0].id;
      }
    }
  } catch {
    // 保留本地预置目录兜底
  }
  await session.refreshWallet();
}

function resolveSenderMeta(viewerId: number): { name: string; avatar: string | null } {
  if (session.user && viewerId === session.user.id) {
    return { name: session.user.username, avatar: session.user.avatar };
  }
  const found = viewerProfiles.value.find((u) => u.id === viewerId);
  if (found) {
    return { name: found.username, avatar: found.avatar };
  }
  return { name: `观众 #${viewerId || ''}`, avatar: null };
}

function triggerGiftCelebration(
  gift: Gift,
  senderName: string,
  senderAvatar: string | null,
  qty = 1,
) {
  celebrationGift.value = gift;
  celebrationSenderName.value = senderName;
  celebrationSenderAvatar.value = senderAvatar;
  celebrationQuantity.value = qty;
  celebrationNonce.value++;
}

function handleRoomGiftBroadcast(msg: RoomGiftBroadcast) {
  if (session.user && msg.viewerId === session.user.id) return;
  const gift = gifts.value.find((g) => g.id === msg.giftId) || {
    id: msg.giftId,
    name: '惊喜礼物',
    coinPrice: 0,
    diamonds: 0,
    effectType: 'none',
    effectUrl: '',
    effectVideoMode: '',
    effectMd5: '',
    iconUrl: '',
    category: 'recommend',
  };
  const sender = resolveSenderMeta(msg.viewerId);
  triggerGiftCelebration(gift, sender.name, sender.avatar, msg.quantity || 1);
  activityLines.value = [
    ...activityLines.value.slice(-29),
    {
      id: `gift-${msg.requestId || Date.now()}`,
      username: sender.name,
      text: `送出了 ${gift.name} x${msg.quantity || 1}`,
      entry: false,
      time: '',
    },
  ];
  void scrollCommentsBottom();
  void loadRoomLeaders();
}

function openGiftPicker() {
  if (pendingGiftDraft.value) {
    session.showToast('检测到一笔待核实送礼，请先核实状态');
    return;
  }
  giftPickerOpen.value = true;
}

async function handleSendGift() {
  if (!session.token || !session.user) return;
  if (pendingGiftDraft.value) {
    giftPickerOpen.value = false;
    return;
  }
  const gift = gifts.value.find((g) => g.id === selectedGiftId.value);
  if (!gift || giftSending.value) return;

  const creatorId = roomMeta.value?.creatorId || Number(roomId.value) || 0;
  const numericLiveId = Number(roomId.value) || 0;
  if (creatorId <= 0 || numericLiveId <= 0) {
    session.showToast('当前直播间暂不支持送礼');
    return;
  }

  if (!giftOutbox) giftOutbox = new GiftOutbox(session.user.id);
  const pending = createPendingGift(creatorId, numericLiveId, gift, null, displayHostName.value);

  try {
    giftOutbox.save(pending);
  } catch {
    pendingGiftDraft.value = giftOutbox.load();
    giftPickerOpen.value = false;
    return;
  }

  giftSending.value = true;
  try {
    const newWallet = await platformApi.sendGift(session.token, pending);
    giftOutbox.clear();
    pendingGiftDraft.value = null;
    session.wallet = newWallet;
    giftPickerOpen.value = false;

    triggerGiftCelebration(gift, session.user.username, session.user.avatar, 1);
    activityLines.value = [
      ...activityLines.value.slice(-29),
      {
        id: `gift-self-${Date.now()}`,
        username: session.user.username,
        text: `送出了 ${gift.name}`,
        entry: false,
        time: '',
      },
    ];
    void scrollCommentsBottom();
    void loadRoomLeaders();
  } catch (err) {
    const isInsufficient =
      err instanceof PlatformHttpError &&
      (err.errorCode === 'INSUFFICIENT_BALANCE' || err.message.includes('余额不足'));
    if (isInsufficient) {
      giftOutbox.clear();
      pendingGiftDraft.value = null;
      session.showToast('金币余额不足，请先充值');
    } else if (err instanceof PlatformHttpError && err.statusCode >= 400 && err.statusCode < 500) {
      giftOutbox.clear();
      pendingGiftDraft.value = null;
      session.showToast(err.message || '送礼未通过校验');
    } else {
      pendingGiftDraft.value = giftOutbox.load();
      giftPickerOpen.value = false;
      session.showToast(err instanceof Error ? err.message : '网络波动，请核实上一笔送礼');
    }
  } finally {
    giftSending.value = false;
  }
}

async function verifyPendingGift() {
  if (!session.token || !pendingGiftDraft.value || pendingVerifyBusy.value) return;
  pendingVerifyBusy.value = true;
  try {
    const parsed = JSON.parse(pendingGiftDraft.value.payload) as {
      request_id?: string;
      gift_id?: string;
    };
    const reqId = String(parsed.request_id || '');
    const receipt = reqId ? await platformApi.giftReceipt(session.token, reqId) : null;

    if (!giftOutbox && session.user) giftOutbox = new GiftOutbox(session.user.id);
    giftOutbox?.clear();
    const draftCopy = pendingGiftDraft.value;
    pendingGiftDraft.value = null;
    await session.refreshWallet();

    if (receipt && receipt.status.toUpperCase() !== 'REJECTED') {
      session.showToast(`已核实「${draftCopy.giftName}」送礼成功`);
      const giftObj = gifts.value.find((g) => g.id === receipt.giftId);
      if (giftObj && session.user) {
        triggerGiftCelebration(
          giftObj,
          session.user.username,
          session.user.avatar,
          receipt.quantity || 1,
        );
      }
      void loadRoomLeaders();
    } else {
      session.showToast('核实完成：该笔未产生扣费，可放心继续');
    }
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '暂时无法联系服务器核实，请稍后再试');
  } finally {
    pendingVerifyBusy.value = false;
  }
}

async function handleSendComment() {
  const text = commentDraft.value.trim();
  if (!text || !session.token || !roomId.value || commentSending.value) return;
  commentSending.value = true;
  commentError.value = null;
  try {
    await platformApi.sendRoomMessage(session.token, roomId.value, text);
    activityLines.value = [
      ...activityLines.value.slice(-29),
      {
        id: `self-msg-${Date.now()}`,
        username: session.user?.username || '我',
        text,
        entry: false,
        time: '',
      },
    ];
    commentDraft.value = '';
    commentOpen.value = false;
    void scrollCommentsBottom();
  } catch (err) {
    commentError.value = err instanceof Error ? err.message : '发送失败，请稍后重试';
  } finally {
    commentSending.value = false;
  }
}

function spawnHeart() {
  likes.value += 1;
  const id = Date.now() + Math.floor(Math.random() * 1000);
  const left = 40 + Math.random() * 44;
  heartBursts.value = [...heartBursts.value.slice(-10), { id, left }];
  window.setTimeout(() => {
    heartBursts.value = heartBursts.value.filter((h) => h.id !== id);
  }, 900);
}

function onStageClick() {
  const now = Date.now();
  if (now - lastTapAt < 280) {
    spawnHeart();
  }
  lastTapAt = now;
}

async function openRankSheet(period: 'daily' | 'weekly' | 'monthly' = rankPeriod.value) {
  rankPeriod.value = period;
  rankSheetOpen.value = true;
  rankError.value = null;
  if (!session.token || !roomId.value) return;
  rankLoading.value = true;
  try {
    rankList.value = await platformApi.roomContributors(session.token, roomId.value, period, 50);
  } catch {
    rankError.value = '榜单暂时无法加载';
  } finally {
    rankLoading.value = false;
  }
}

async function openViewersSheet() {
  viewersSheetOpen.value = true;
  viewersError.value = false;
  if (!session.token) return;
  if (viewerIds.value.length === 0) {
    viewerProfiles.value = [];
    return;
  }
  viewersLoading.value = true;
  try {
    viewerProfiles.value = await platformApi.roomViewerProfiles(session.token, viewerIds.value);
  } catch {
    viewersError.value = true;
  } finally {
    viewersLoading.value = false;
  }
}

async function toggleFollowHost() {
  if (!session.token || !hostProfile.value || followBusy.value) return;
  followBusy.value = true;
  try {
    const next = await platformApi.setFollowing(
      session.token,
      hostProfile.value.id,
      !hostProfile.value.isFollowing,
    );
    hostProfile.value = { ...hostProfile.value, isFollowing: next };
    session.showToast(next ? '已关注' : '已取消关注');
  } catch {
    session.showToast('关注失败，请重试');
  } finally {
    followBusy.value = false;
  }
}

async function shareRoom() {
  const url = window.location.href;
  try {
    if (navigator.share) {
      await navigator.share({
        title: displayTitle.value,
        text: `我正在「现场」看 ${displayHostName.value} 直播`,
        url,
      });
      return;
    }
    await navigator.clipboard.writeText(url);
    session.showToast('直播间链接已复制');
  } catch {
    session.showToast('分享失败，可复制浏览器地址栏链接');
  }
}

function goWalletRecharge() {
  giftPickerOpen.value = false;
  void router.push('/mine/wallet');
}

function goBack() {
  if (window.history.length > 1) {
    router.back();
  } else {
    void router.replace('/live');
  }
}

function handleTopClose() {
  if (isHost.value) {
    endConfirmOpen.value = true;
  } else {
    goBack();
  }
}

function startTimers() {
  stopTimers();
  activityTimer = window.setInterval(() => {
    void pollActivity();
    void pollMatchAndStats();
  }, 3000);

  leadersTimer = window.setInterval(() => {
    void loadRoomLeaders();
  }, 15000);

  previewTimer = window.setInterval(() => {
    if (
      !isHost.value &&
      watchSession.phase === 'PREVIEW' &&
      (playerState.value === 'playing' || hasLiveKitVideo.value)
    ) {
      const batch = watchSession.onWatchedSecond();
      syncWatchRefs();
      if (batch) {
        void flushHeartbeat(batch);
      }
    }
  }, 1000);
}

function stopTimers() {
  if (activityTimer !== null) {
    window.clearInterval(activityTimer);
    activityTimer = null;
  }
  if (leadersTimer !== null) {
    window.clearInterval(leadersTimer);
    leadersTimer = null;
  }
  if (previewTimer !== null) {
    window.clearInterval(previewTimer);
    previewTimer = null;
  }
  if (entryNoticeTimer !== null) {
    window.clearTimeout(entryNoticeTimer);
    entryNoticeTimer = null;
  }
}

function startHostSideIfNeeded() {
  if (!isHost.value || !session.token || !session.user || !roomId.value) return;
  if (hostDraft.value) {
    beautyEnabled.value = hostDraft.value.beautyEnabled;
    currentWatchPrice.value = hostDraft.value.unlockPriceCoins;
  }
  hostReg.start({
    token: session.token,
    userId: session.user.id,
    username: session.user.username,
    roomId: roomId.value,
    roomName: displayTitle.value,
    roomType: effectiveRoomType.value,
    welcomeText: displayWelcomeText.value,
    announcementText: displayAnnouncement.value,
    backgroundId: effectiveBackgroundId.value,
    onGift: (g) => {
      handleRoomGiftBroadcast(g);
      void pollMatchAndStats();
    },
  });
  void ensureRoomLiveKit();
}

function setupRoom() {
  watchSession.resetToChecking();
  syncWatchRefs();
  roomEndedOrMissing.value = false;
  roomStartedAt.value = Date.now();
  viewers.value = null;
  activityLines.value = [];
  roomLeaders.value = [];
  liveKitRoomConnectedId = '';
  lastConnectedMatchId = undefined;

  // 与 Android LiveRoomComments 一致，入场安全提示展示 12 秒后自动收起
  entryNoticeVisible.value = true;
  if (entryNoticeTimer !== null) window.clearTimeout(entryNoticeTimer);
  entryNoticeTimer = window.setTimeout(() => {
    entryNoticeVisible.value = false;
  }, 12000);

  if (session.user?.id) {
    unlockStore = new WatchUnlockStore(session.user.id);
    giftOutbox = new GiftOutbox(session.user.id);
    pendingGiftDraft.value = giftOutbox.load();
  }

  void loadRoomMetadata().then(() => {
    if (isHost.value) {
      startHostSideIfNeeded();
    }
  });
  if (!isHost.value) {
    void loadWatchAccess();
  }
  void pollActivity();
  void pollMatchAndStats();
  void loadRoomLeaders();
  void loadGiftsAndWallet();

  if (isHost.value) {
    startHostSideIfNeeded();
  } else if (session.token && roomId.value) {
    giftChannel.listen(session.token, roomId.value, handleRoomGiftBroadcast);
  }
  startTimers();
}

watch(localVideoEl, (el) => {
  liveKit.attachLocalVideo(el);
});

watch(playbackAllowed, (allowed) => {
  if (allowed && !isHost.value) {
    void ensureRoomLiveKit();
  }
});

watch(roomId, () => {
  giftChannel.close();
  hostReg.stop(false);
  void liveKit.disconnect();
  setupRoom();
});

onMounted(() => {
  liveKit.setAudioSinkContainer(audioSinkEl.value);
  setupRoom();
});

onBeforeUnmount(() => {
  disposed = true;
  stopTimers();
  giftChannel.close();
  hostReg.stop(true);
  void liveKit.disconnect();
  if (!isHost.value && watchSession.hasUnsent()) {
    const finalBatch = watchSession.pollNew(true);
    if (finalBatch && session.token && roomId.value) {
      void platformApi
        .watchHeartbeat(session.token, roomId.value, finalBatch.requestId, finalBatch.deltaSeconds)
        .catch(() => {});
    }
  }
});
</script>

<template>
  <div class="room-stage" :style="{ background: stageBgCss }" @click="onStageClick">
    <!-- 远端音频播放容器 -->
    <div ref="audioSinkEl" class="sr-only" aria-hidden="true" />

    <!-- 语音房主视觉（1:1 对齐 Android 98dp 圆形封面 + "语音房 · 主播名"） -->
    <div
      v-if="
        effectiveRoomType === 'VOICE' &&
        playbackAllowed &&
        liveKit.remoteVideoIdentities.value.length === 0 &&
        !liveKit.cameraEnabled.value
      "
      class="voice-stage-center"
    >
      <div class="voice-cover-ring">
        <img :src="displayCover" alt="" class="voice-cover-img" />
      </div>
      <strong class="voice-title">语音房 · {{ displayHostName }}</strong>
    </div>

    <!-- LiveMosaic 多人/PK 实时音视频网格（1:1 对齐 Android LiveMosaic.kt） -->
    <div
      v-if="hasLiveKitVideo && playbackAllowed"
      class="lk-mosaic"
      :class="{ multi: mosaicTiles.length > 1 }"
    >
      <div v-for="(row, rIdx) in mosaicRows" :key="`row-${rIdx}`" class="mosaic-row">
        <div v-for="tile in row" :key="tile.key" class="mosaic-tile">
          <video
            v-if="tile.isLocal"
            ref="localVideoEl"
            autoplay
            muted
            playsinline
            class="lk-video"
            :class="{ mirrored: liveKit.facingMode.value === 'user', beauty: beautyEnabled }"
          />
          <video
            v-else
            :ref="(el) => setRemoteVideoRef(tile.identity, el as HTMLVideoElement | null)"
            autoplay
            playsinline
            class="lk-video"
          />
          <span class="mosaic-tag">{{ tile.label }}</span>
        </div>
      </div>
    </div>

    <!-- 底层 HLS 视频流播放层 -->
    <LiveHlsPlayer
      v-if="hlsEnabled || (!hasLiveKitVideo && effectiveRoomType !== 'VOICE' && playbackAllowed)"
      :src="streamUrl"
      :token="session.token"
      :poster="effectiveRoomType === 'VOICE' ? null : displayCover"
      :enabled="hlsEnabled"
      @state-change="(s) => (playerState = s)"
    />

    <!-- 双击飘心动画层 -->
    <div class="burst-layer" aria-hidden="true">
      <div
        v-for="h in heartBursts"
        :key="h.id"
        class="burst-heart"
        :style="{ left: `${h.left}%` }"
      >
        ♥
      </div>
    </div>

    <!-- 顶部渐暗遮罩 & LiveRoomHeader（1:1 对齐 Android LiveRoomChrome.kt + MainActivity.kt） -->
    <header class="room-top-overlay" @click.stop>
      <!-- 第一行：主播胶囊 + 榜单前三头像 + 在线人数胶囊 + 关闭按钮 -->
      <div class="header-main-row">
        <div class="host-capsule-wrap">
          <div class="host-capsule">
            <button
              type="button"
              class="host-avatar-btn qumi-press"
              :aria-label="`查看${displayHostName}的主页`"
              @click="hostModalOpen = true"
            >
              <UserAvatar :avatar="hostAvatar" :name="displayHostName" :size="36" />
            </button>
            <div class="host-meta" @click="hostModalOpen = true">
              <span class="host-name">{{ displayHostName }}</span>
              <span class="host-sub">{{ displayTitle }}</span>
            </div>
            <button
              v-if="!isHost"
              type="button"
              class="follow-pill qumi-press"
              :class="{ followed: hostProfile?.isFollowing }"
              :disabled="followBusy || !hostProfile"
              @click.stop="toggleFollowHost"
            >
              {{ hostProfile?.isFollowing ? '已关注' : '关注' }}
            </button>
          </div>
        </div>

        <!-- 榜单前三重叠头像（25px, -7px 间距, 金/银/铜边框） -->
        <button
          v-if="roomLeaders.length > 0"
          type="button"
          class="leaders-group qumi-press"
          aria-label="查看榜单前三名"
          @click="openRankSheet('daily')"
        >
          <span
            v-for="(leader, idx) in roomLeaders.slice(0, 3)"
            :key="leader.id"
            class="leader-ring"
            :style="{ borderColor: leaderBorderColors[idx] || '#F4CA72' }"
          >
            <UserAvatar :avatar="leader.avatar" :name="leader.name" :size="25" />
          </span>
        </button>

        <!-- 在线观众人数胶囊（25px 高） -->
        <button
          type="button"
          class="viewers-pill qumi-press"
          aria-label="查看房间观众"
          @click="openViewersSheet"
        >
          {{ viewers !== null ? viewers : '…' }}
        </button>

        <!-- 关闭直播间圆形按钮（30x30） -->
        <button
          type="button"
          class="close-circle-btn qumi-press"
          aria-label="关闭直播间"
          @click="handleTopClose"
        >
          <X :size="18" />
        </button>
      </div>

      <!-- 第二行：「榜单」「公告」胶囊 + 辅助工具胶囊 -->
      <div class="header-sub-row">
        <div class="sub-left-pills">
          <button type="button" class="chrome-pill qumi-press" @click="openRankSheet('daily')">
            榜单
          </button>
          <button type="button" class="chrome-pill qumi-press" @click="announcementOpen = true">
            公告
          </button>
        </div>

        <div class="sub-right-pills">
          <button
            v-if="!isHost"
            type="button"
            class="chrome-pill icon-pill qumi-press"
            aria-label="送礼记录"
            @click="historySheetOpen = true"
          >
            <History :size="12" />
            <span>记录</span>
          </button>
          <button
            type="button"
            class="chrome-pill icon-pill qumi-press"
            aria-label="分享直播间"
            @click="shareRoom"
          >
            <Share2 :size="12" />
            <span>分享</span>
          </button>
          <button
            type="button"
            class="chrome-pill icon-pill qumi-press"
            aria-label="点赞"
            @click="spawnHeart"
          >
            <Heart :size="12" />
            <span>{{ likes > 0 ? (likes > 999 ? '999+' : likes) : '赞' }}</span>
          </button>
        </div>
      </div>

      <!-- 主播端本场礼物统计 -->
      <p v-if="isHost" class="host-gift-stat">
        本场礼物 {{ hostStats.giftCoins }} 金币
      </p>

      <!-- 观众免费试看倒计时提示 -->
      <template v-if="!isHost && watchPhase === 'PREVIEW'">
        <p class="preview-countdown">免费试看还剩 {{ watchRemaining }} 秒</p>
        <p v-if="watchErrorText" class="preview-err">{{ watchErrorText }}</p>
      </template>

      <!-- PK 进度条（1:1 对齐 Android "PK  MM:SS" + 24dp 蓝底粉红渐变条） -->
      <div
        v-if="pkSummary"
        class="pk-header-box"
        @click.stop="isHost && (pkSheetOpen = true)"
      >
        <div class="pk-timer-title">PK  {{ pkSummary.timerText }}</div>
        <div class="pk-bar-track">
          <div class="pk-bar-fill" :style="{ width: `${pkSummary.ownShare}%` }" />
          <div class="pk-bar-nums">
            <span>{{ pkSummary.ownPoints }}</span>
            <span>{{ pkSummary.rivalPoints }}</span>
          </div>
        </div>
      </div>
    </header>

    <!-- WatchBlockedOverlay（1:1 对齐 Android MainActivity.kt L3162-3209） -->
    <div
      v-if="!isHost && (!playbackAllowed || roomEndedOrMissing)"
      class="watch-blocked-overlay"
      @click.stop
    >
      <div class="blocked-inner">
        <template v-if="roomEndedOrMissing || watchPhase === 'UNAVAILABLE'">
          <h3 class="blocked-title">暂时无法确认是否需要付费</h3>
          <p class="blocked-sub">{{ watchErrorText || '主播当前已下播或暂无法连接，请稍后重试' }}</p>
          <button
            type="button"
            class="blocked-primary-btn qumi-press"
            :disabled="unlockBusy"
            @click="
              roomEndedOrMissing = false;
              setupRoom();
            "
          >
            重试
          </button>
          <button type="button" class="blocked-text-btn qumi-press" @click="goBack">
            返回直播大厅
          </button>
        </template>

        <template v-else-if="watchPhase === 'CHECKING'">
          <div class="checking-spinner" />
          <p class="blocked-sub">正在确认观看权限</p>
        </template>

        <template v-else-if="watchPhase === 'SYNCING'">
          <h3 class="blocked-title">
            {{ watchErrorText ? '免费试看已结束' : '正在核对观看时长' }}
          </h3>
          <p class="blocked-sub">
            {{ watchErrorText || '画面已暂停。服务器确认后才会继续播放或要求解锁。' }}
          </p>
          <p v-if="watchAccessSnapshot?.unlockPriceCoins != null" class="blocked-price">
            解锁价格 {{ watchAccessSnapshot.unlockPriceCoins }} 金币
          </p>
          <template v-if="watchErrorText">
            <p
              v-if="
                Boolean(
                  session.wallet &&
                    (watchAccessSnapshot?.unlockPriceCoins ?? 0) > session.wallet.balance,
                )
              "
              class="blocked-warn"
            >
              余额不足，请到「我的」充值后再解锁
            </p>
            <button
              type="button"
              class="blocked-primary-btn qumi-press"
              :disabled="unlockBusy"
              @click="
                session.wallet &&
                (watchAccessSnapshot?.unlockPriceCoins ?? 0) > session.wallet.balance
                  ? goWalletRecharge()
                  : handleUnlockRoom()
              "
            >
              {{
                unlockBusy
                  ? '正在解锁…'
                  : session.wallet &&
                      (watchAccessSnapshot?.unlockPriceCoins ?? 0) > session.wallet.balance
                    ? '前往充值金币'
                    : (watchAccessSnapshot?.unlockPriceCoins ?? 0) > 0
                      ? `支付 ${watchAccessSnapshot?.unlockPriceCoins} 金币解锁`
                      : '解锁继续观看'
              }}
            </button>
            <button
              type="button"
              class="blocked-text-btn qumi-press"
              :disabled="unlockBusy"
              @click="loadWatchAccess"
            >
              重试核对
            </button>
          </template>
        </template>

        <template v-else-if="watchPhase === 'PAYWALL'">
          <h3 class="blocked-title">免费试看已结束</h3>
          <p v-if="watchAccessSnapshot?.unlockPriceCoins != null" class="blocked-price">
            解锁价格 {{ watchAccessSnapshot.unlockPriceCoins }} 金币
          </p>
          <p v-else class="blocked-sub">解锁后才能继续观看</p>
          <p class="blocked-sub small">
            {{
              session.wallet
                ? `余额 ${session.wallet.balance} 金币`
                : '余额暂不可用，解锁结果以服务器为准'
            }}
          </p>
          <p
            v-if="
              Boolean(
                session.wallet &&
                  (watchAccessSnapshot?.unlockPriceCoins ?? 0) > session.wallet.balance,
              )
            "
            class="blocked-warn"
          >
            余额不足，请到「我的」充值后再解锁
          </p>
          <p v-if="watchErrorText" class="blocked-warn">{{ watchErrorText }}</p>

          <button
            type="button"
            class="blocked-primary-btn qumi-press"
            :disabled="unlockBusy"
            @click="
              session.wallet &&
              (watchAccessSnapshot?.unlockPriceCoins ?? 0) > session.wallet.balance
                ? goWalletRecharge()
                : handleUnlockRoom()
            "
          >
            {{
              unlockBusy
                ? '正在解锁…'
                : session.wallet &&
                    (watchAccessSnapshot?.unlockPriceCoins ?? 0) > session.wallet.balance
                  ? '前往充值金币'
                  : (watchAccessSnapshot?.unlockPriceCoins ?? 0) > 0
                    ? `支付 ${watchAccessSnapshot?.unlockPriceCoins} 金币解锁`
                    : '解锁继续观看'
            }}
          </button>
          <button type="button" class="blocked-text-btn qumi-press" @click="goBack">
            退出直播间
          </button>
        </template>
      </div>
    </div>

    <!-- 底部渐暗互动区（1:1 对齐 Android LiveRoomComments + 单行三胶囊底栏） -->
    <footer v-if="playbackAllowed && !roomEndedOrMissing" class="room-bottom-overlay" @click.stop>
      <!-- 公屏评论与入场安全提示（LiveRoomComments） -->
      <div class="comments-block">
        <div v-if="entryNoticeVisible" class="entry-notice-box">
          {{ entryNoticeFullText }}
        </div>

        <div ref="commentListEl" class="comments-list">
          <div v-if="displayWelcomeText" class="comment-item welcome">
            主播 · {{ displayWelcomeText }}
          </div>
          <div
            v-for="line in activityLines"
            :key="line.id"
            class="comment-item"
            :class="{ entry: line.entry }"
          >
            <span class="comment-user">{{ line.username }}</span>
            <span class="comment-body">{{ line.entry ? `  ${line.text}` : `：${line.text}` }}</span>
          </div>
        </div>
      </div>

      <!-- 主播专属轻量设备控制条（保留开麦/开摄/翻镜/美颜/门票/下播） -->
      <div v-if="isHost" class="host-quick-strip">
        <button
          type="button"
          class="host-chip qumi-press"
          :class="{ active: liveKit.micEnabled.value }"
          @click="toggleHostMic"
        >
          <Mic v-if="liveKit.micEnabled.value" :size="13" />
          <MicOff v-else :size="13" />
          <span>{{ liveKit.micEnabled.value ? '关麦' : '开麦' }}</span>
        </button>
        <button
          v-if="effectiveRoomType !== 'VOICE'"
          type="button"
          class="host-chip qumi-press"
          :class="{ active: liveKit.cameraEnabled.value }"
          @click="toggleHostCamera"
        >
          <Video v-if="liveKit.cameraEnabled.value" :size="13" />
          <VideoOff v-else :size="13" />
          <span>{{ liveKit.cameraEnabled.value ? '关摄' : '开摄' }}</span>
        </button>
        <button
          v-if="effectiveRoomType !== 'VOICE'"
          type="button"
          class="host-chip qumi-press"
          @click="handleSwitchCamera"
        >
          <SwitchCamera :size="13" />
          <span>翻镜</span>
        </button>
        <button
          v-if="effectiveRoomType !== 'VOICE'"
          type="button"
          class="host-chip qumi-press"
          :class="{ active: beautyEnabled }"
          @click="beautyEnabled = !beautyEnabled"
        >
          <Sparkles :size="13" />
          <span>美颜</span>
        </button>
        <button type="button" class="host-chip qumi-press" @click="priceModalOpen = true">
          <Ticket :size="13" />
          <span>{{ currentWatchPrice > 0 ? `${currentWatchPrice}币` : '门票' }}</span>
        </button>
        <button type="button" class="host-chip danger qumi-press" @click="endConfirmOpen = true">
          <Power :size="13" />
          <span>下播</span>
        </button>
      </div>

      <!-- 单行底栏：说点什么… + 连麦/连麦管理 + 送礼物/邀请 PK/PK 管理 -->
      <div class="bottom-action-row">
        <button type="button" class="say-something-pill qumi-press" @click="openCommentComposer">
          说点什么…
        </button>

        <button
          type="button"
          class="cohost-action-pill qumi-press"
          :disabled="Boolean(pkSummary)"
          @click="cohostOpen = true"
        >
          {{ isHost ? '连麦管理' : '连麦' }}
        </button>

        <button
          type="button"
          class="primary-cta-pill qumi-press"
          :disabled="giftSending"
          @click="isHost ? (pkSheetOpen = true) : openGiftPicker()"
        >
          {{
            isHost
              ? pkSummary
                ? 'PK 管理'
                : pendingInviteCount > 0
                  ? `PK 邀请（${pendingInviteCount}）`
                  : '邀请 PK'
              : '送礼物'
          }}
        </button>
      </div>
    </footer>

    <!-- 公屏发言底部抽屉（1:1 对齐 Android RoomChatSheet.kt） -->
    <Teleport to="body">
      <div v-if="commentOpen" class="chat-sheet-backdrop" @click="commentOpen = false">
        <div class="chat-sheet-panel" @click.stop>
          <div class="chat-sheet-inner">
            <div class="chat-head-row">
              <span class="chat-dot" />
              <strong class="chat-head-title">说点什么</strong>
              <span class="chat-head-sub">发送后展示在直播公屏</span>
              <span class="chat-head-count">{{ commentDraft.length }}/500</span>
              <button
                type="button"
                class="chat-close-btn qumi-press"
                :disabled="commentSending"
                aria-label="关闭发言"
                @click="commentOpen = false"
              >
                <X :size="15" />
              </button>
            </div>

            <div v-if="commentError" class="sheet-notice-banner">
              <span>{{ commentError }}</span>
            </div>

            <form class="chat-input-row" @submit.prevent="handleSendComment">
              <div class="chat-pill-box" :class="{ focused: commentDraft.length > 0 }">
                <input
                  ref="commentInputRef"
                  v-model="commentDraft"
                  type="text"
                  maxlength="500"
                  :disabled="commentSending"
                  placeholder="和主播聊一聊…"
                  class="chat-pill-input"
                  autofocus
                />
              </div>
              <button
                type="submit"
                class="studio-action-pill primary qumi-press"
                :disabled="!commentDraft.trim() || commentSending"
              >
                {{ commentSending ? '发送中' : '发送' }}
              </button>
            </form>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- 房间公告弹窗（1:1 对齐 Android LiveRoomAnnouncementDialog.kt） -->
    <Teleport to="body">
      <div
        v-if="announcementOpen"
        class="announce-dialog-backdrop"
        @click="announcementOpen = false"
      >
        <div class="announce-dialog-card" @click.stop>
          <div class="announce-top-row">
            <span class="announce-icon-box">
              <Megaphone :size="24" color="#ffffff" />
            </span>
            <div class="announce-head-meta">
              <strong>房间公告</strong>
              <span>{{ displayHostName }}的直播间</span>
            </div>
            <button
              type="button"
              class="announce-close-btn qumi-press"
              aria-label="关闭房间公告"
              @click="announcementOpen = false"
            >
              <X :size="19" />
            </button>
          </div>

          <div class="announce-body">
            <p class="announce-main-text">
              {{ displayAnnouncement || displayWelcomeText || '欢迎来到直播间，一起聊聊天吧。' }}
            </p>
            <div class="announce-tip-box">
              <strong>温馨提示</strong>
              <p>{{ LIVE_ENTRY_NOTICE }}</p>
            </div>
          </div>

          <button
            type="button"
            class="announce-confirm-btn qumi-press"
            @click="announcementOpen = false"
          >
            知道了
          </button>
        </div>
      </div>
    </Teleport>

    <!-- 礼物选择面板 -->
    <GiftPickerSheet
      :open="giftPickerOpen"
      :gifts="gifts"
      :selected-id="selectedGiftId"
      :balance="session.wallet?.balance ?? 0"
      :busy="giftSending"
      @select="(id) => (selectedGiftId = id)"
      @send="handleSendGift"
      @dismiss="giftPickerOpen = false"
      @recharge="goWalletRecharge"
    />

    <!-- 待核实送礼防重提示框 -->
    <ModalDialog
      :open="Boolean(pendingGiftDraft)"
      title="检测到一笔送礼待核实"
      :message="`您向「${pendingGiftDraft?.hostName || displayHostName}」送出的「${pendingGiftDraft?.giftName || '礼物'}」（${pendingGiftDraft?.coins || 0} 金币）尚未收到确认回执。为防止网络重发导致重复扣费，请先核实状态。`"
      :confirm-label="pendingVerifyBusy ? '核实中…' : '立即核实结果'"
      :confirm-disabled="pendingVerifyBusy"
      @confirm="verifyPendingGift"
      @dismiss="verifyPendingGift"
    />

    <!-- 礼物全屏庆祝特效 -->
    <GiftCelebration
      :gift="celebrationGift"
      :nonce="celebrationNonce"
      :sender-name="celebrationSenderName"
      :sender-avatar="celebrationSenderAvatar"
      :quantity="celebrationQuantity"
    />

    <!-- 送礼记录 -->
    <GiftHistorySheet :open="historySheetOpen" dark @dismiss="historySheetOpen = false" />

    <!-- 主播礼物榜（1:1 对齐 Android LiveRoomRankDialog） -->
    <BottomSheet
      :open="rankSheetOpen"
      title="主播礼物榜"
      subtitle="按选定周期内的实际打赏金币排行"
      dark
      @dismiss="rankSheetOpen = false"
    >
      <div class="studio-sheet-body">
        <div class="period-pills-row">
          <button
            v-for="tab in (
              [
                { k: 'daily', l: '日榜' },
                { k: 'weekly', l: '周榜' },
                { k: 'monthly', l: '月榜' },
              ] as const
            )"
            :key="tab.k"
            type="button"
            class="studio-choice-pill qumi-press"
            :class="{ selected: rankPeriod === tab.k }"
            @click="openRankSheet(tab.k)"
          >
            {{ tab.l }}
          </button>
        </div>

        <div v-if="rankLoading" class="studio-loading">
          <span class="checking-spinner accent" />
        </div>
        <div v-else-if="rankError" class="sheet-notice-banner">
          <span>{{ rankError }}</span>
          <button
            type="button"
            class="studio-action-pill ghost sm qumi-press"
            @click="openRankSheet(rankPeriod)"
          >
            重试
          </button>
        </div>
        <div v-else-if="rankList.length === 0" class="studio-empty-card">
          <span class="studio-empty-icon"><GiftIcon :size="22" /></span>
          <strong>本期还没有礼物记录</strong>
          <p>送出一件心意礼物即可登上本场贡献榜</p>
        </div>
        <div v-else class="studio-list">
          <div
            v-for="(person, idx) in rankList"
            :key="person.id"
            class="studio-row"
            :class="{ elevated: idx === 0 }"
          >
            <span class="rank-index" :style="{ color: rankIndexColor(idx) }">{{ idx + 1 }}</span>
            <UserAvatar :avatar="person.avatar" :name="person.name" :size="36" />
            <span class="studio-row-name">{{ person.name }}</span>
            <span class="studio-row-gold">{{ person.coins }} 金币</span>
          </div>
        </div>
      </div>
    </BottomSheet>

    <!-- 房间观众（1:1 对齐 Android LiveRoomViewersDialog） -->
    <BottomSheet
      :open="viewersSheetOpen"
      title="房间观众"
      subtitle="点击观众头像可查看主页资料或私信互动"
      :badge="viewerProfiles.length > 0 ? `${viewerProfiles.length} 人在线` : undefined"
      dark
      @dismiss="viewersSheetOpen = false"
    >
      <div class="studio-sheet-body">
        <div v-if="viewersLoading" class="studio-loading">
          <span class="checking-spinner accent" />
        </div>
        <div v-else-if="viewersError" class="sheet-notice-banner">
          <span>观众列表读取失败</span>
          <button
            type="button"
            class="studio-action-pill ghost sm qumi-press"
            @click="openViewersSheet"
          >
            重试
          </button>
        </div>
        <div v-else-if="viewerProfiles.length === 0" class="studio-empty-card">
          <span class="studio-empty-icon"><Users :size="22" /></span>
          <strong>还没有观众进入</strong>
          <p>直播开播后进入房间的观众会实时展示在这里</p>
        </div>
        <div v-else class="studio-list">
          <button
            v-for="v in viewerProfiles"
            :key="v.id"
            type="button"
            class="studio-row clickable qumi-press"
            @click="
              viewersSheetOpen = false;
              router.push(`/user/${v.id}`);
            "
          >
            <UserAvatar :avatar="v.avatar" :name="v.username" :size="38" />
            <span class="studio-row-name">{{ v.username }}</span>
            <span class="viewer-action-link">查看主页</span>
          </button>
        </div>
      </div>
    </BottomSheet>

    <!-- 主播名片弹窗 -->
    <ModalDialog
      :open="hostModalOpen"
      :title="displayHostName"
      confirm-label="关闭"
      @confirm="hostModalOpen = false"
      @dismiss="hostModalOpen = false"
    >
      <div class="host-card-modal">
        <UserAvatar :avatar="hostAvatar" :name="displayHostName" :size="60" />
        <p class="host-title">{{ displayTitle }}</p>
        <p v-if="displayWelcomeText" class="host-welcome">{{ displayWelcomeText }}</p>
        <div v-if="hostProfile && hostProfile.id !== session.user?.id" class="host-modal-actions">
          <button
            type="button"
            class="modal-follow-btn qumi-press"
            :class="{ following: hostProfile.isFollowing }"
            :disabled="followBusy"
            @click="toggleFollowHost"
          >
            {{ hostProfile.isFollowing ? '已关注' : '+ 关注' }}
          </button>
          <button
            type="button"
            class="modal-follow-btn following qumi-press"
            @click="
              hostModalOpen = false;
              router.push(`/user/${hostProfile.id}`);
            "
          >
            TA 的主页
          </button>
          <button
            type="button"
            class="modal-follow-btn following qumi-press"
            @click="
              hostModalOpen = false;
              router.push(`/messages/chat/${hostProfile.id}`);
            "
          >
            私信主播
          </button>
        </div>
      </div>
    </ModalDialog>

    <!-- 连麦申请与控麦抽屉 -->
    <CohostDrawer
      :open="cohostOpen"
      :live-id="roomId"
      :is-host="isHost"
      :room-type="effectiveRoomType"
      @dismiss="cohostOpen = false"
      @self-status-change="onCohostStatusChange"
    />

    <!-- 主播 PK 邀请与战绩面板 -->
    <PkSheet
      :open="pkSheetOpen"
      :live-id="roomId"
      :active-match="activeMatch"
      @dismiss="pkSheetOpen = false"
      @updated="pollMatchAndStats"
    />

    <!-- 主播直播门票设置 -->
    <WatchPriceModal
      :open="priceModalOpen"
      :live-id="roomId"
      :current-price="currentWatchPrice"
      @dismiss="priceModalOpen = false"
      @saved="(p) => (currentWatchPrice = p)"
    />

    <!-- 主播确认下播弹窗（1:1 对齐 Android QumiDialog 文案） -->
    <ModalDialog
      :open="endConfirmOpen"
      title="结束本场直播？"
      message="结束后，观众将无法继续观看。"
      :confirm-label="endingLive ? '正在结算…' : '结束直播'"
      dismiss-label="继续直播"
      destructive
      :confirm-disabled="endingLive"
      @confirm="confirmEndLive"
      @dismiss="endConfirmOpen = false"
    />

    <!-- 下播结算战报（1:1 对齐 Android QumiLiveEndedScreen） -->
    <LiveEndedModal
      :open="settlementOpen"
      :settlement="settlementData"
      :username="displayHostName"
      :cover-path="hostDraft?.coverPath || roomMeta?.coverPath || null"
      :room-type="effectiveRoomType"
      :started-at="roomStartedAt"
      :duration-seconds="hostElapsedSeconds"
      :loading="endingLive"
      @done="
        settlementOpen = false;
        router.replace('/live');
      "
    />

    <!-- 客服/充值二维码兜底 -->
    <SupportQrDialog :open="qrDialogOpen" :kind="qrKind" @dismiss="qrDialogOpen = false" />
  </div>
</template>

<style scoped>
.room-stage {
  position: relative;
  width: 100%;
  height: 100dvh;
  overflow: hidden;
  background: var(--night-stage);
  color: #ffffff;
  user-select: none;
}

/* 语音房中央封面环与文案（对齐 Android 98dp 圆形封面 + 19sp 标题） */
.voice-stage-center {
  position: absolute;
  inset: 0;
  z-index: 4;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  pointer-events: none;
}

.voice-cover-ring {
  width: 98px;
  height: 98px;
  padding: 4px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.16);
  overflow: hidden;
}

.voice-cover-img {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
  display: block;
}

.voice-title {
  font-size: 19px;
  font-weight: 600;
  color: #ffffff;
}

/* LiveMosaic 多路视频矩阵（对齐 Android LiveMosaic.kt） */
.lk-mosaic {
  position: absolute;
  inset: 0;
  z-index: 3;
  display: flex;
  flex-direction: column;
  gap: 1px;
  background: #1d1a28;
}

.lk-mosaic.multi {
  inset: calc(var(--safe-top) + 150px) 0 auto 0;
  height: 48%;
}

.mosaic-row {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 1px;
}

.mosaic-tile {
  position: relative;
  flex: 1;
  min-width: 0;
  height: 100%;
  overflow: hidden;
  background: #141220;
}

.lk-video {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.lk-video.mirrored {
  transform: scaleX(-1);
}

.lk-video.beauty {
  filter: brightness(1.06) contrast(1.03) saturate(1.08);
}

.mosaic-tag {
  position: absolute;
  left: 0;
  bottom: 0;
  padding: 4px 7px;
  background: rgba(0, 0, 0, 0.3);
  color: #ffffff;
  font-size: 12px;
}

/* 双击飘心动画 */
.burst-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 15;
}

.burst-heart {
  position: absolute;
  bottom: 110px;
  font-size: 28px;
  color: #ff5277;
  text-shadow: 0 2px 10px rgba(255, 82, 119, 0.5);
  animation: heart-float 0.9s ease-out forwards;
}

@keyframes heart-float {
  0% {
    opacity: 0;
    transform: translateY(0) scale(0.7);
  }
  20% {
    opacity: 1;
    transform: translateY(-20px) scale(1.1);
  }
  100% {
    opacity: 0;
    transform: translateY(-190px) scale(1.25);
  }
}

/* 顶部渐暗遮罩 & LiveRoomHeader（1:1 对齐 LiveRoomChrome.kt） */
.room-top-overlay {
  position: relative;
  z-index: 20;
  padding: calc(var(--safe-top) + 8px) 12px 10px;
  background: linear-gradient(180deg, rgba(0, 0, 0, 0.8) 0%, transparent 100%);
  display: flex;
  flex-direction: column;
}

.header-main-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.host-capsule-wrap {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
}

.host-capsule {
  max-width: 188px;
  padding: 3px 4px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.34);
  border: 1px solid var(--glass-border);
  display: inline-flex;
  align-items: center;
  min-width: 0;
}

.host-avatar-btn {
  padding: 0;
  border: 0;
  background: transparent;
  border-radius: 50%;
  flex-shrink: 0;
  cursor: pointer;
}

.host-meta {
  padding: 0 6px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  cursor: pointer;
}

.host-name {
  font-size: 12px;
  line-height: 14px;
  font-weight: 600;
  color: #ffffff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.host-sub {
  font-size: 11px;
  line-height: 14px;
  color: rgba(255, 255, 255, 0.82);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.follow-pill {
  padding: 5px 9px;
  border-radius: 999px;
  border: 0;
  background: #7044d8;
  color: #ffffff;
  font-size: 11px;
  line-height: 14px;
  font-weight: 600;
  flex-shrink: 0;
  cursor: pointer;
}

.follow-pill.followed {
  background: rgba(255, 255, 255, 0.16);
}

.follow-pill:disabled {
  opacity: 0.6;
}

/* 榜单前三重叠头像（25px, -7px 重叠） */
.leaders-group {
  display: inline-flex;
  align-items: center;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}

.leader-ring {
  width: 25px;
  height: 25px;
  border-radius: 50%;
  border: 1px solid #f4ca72;
  overflow: hidden;
  flex-shrink: 0;
}

.leader-ring + .leader-ring {
  margin-left: -7px;
}

/* 在线人数胶囊与关闭按钮 */
.viewers-pill {
  height: 25px;
  padding: 0 10px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.32);
  border: 1px solid var(--glass-border);
  color: #ffffff;
  font-size: 11px;
  line-height: 14px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.close-circle-btn {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.32);
  border: 1px solid var(--glass-border);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  cursor: pointer;
}

/* 第二行：榜单 & 公告胶囊 */
.header-sub-row {
  margin-top: 9px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.sub-left-pills,
.sub-right-pills {
  display: flex;
  align-items: center;
  gap: 8px;
}

.chrome-pill {
  padding: 6px 11px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.3);
  border: 1px solid var(--glass-border);
  color: #ffffff;
  font-size: 11px;
  line-height: 14px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
}

.host-gift-stat {
  margin: 6px 0 0;
  font-size: 12px;
  color: #ffdea2;
}

.preview-countdown {
  margin: 8px 0 0 8px;
  font-size: 13px;
  font-weight: 600;
  color: #ffc46b;
}

.preview-err {
  margin: 4px 0 0 8px;
  font-size: 12px;
  color: #ffb4ab;
}

/* PK 对战条（对齐 Android "PK  MM:SS" + 24dp 蓝底粉红条） */
.pk-header-box {
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.pk-timer-title {
  align-self: center;
  font-size: 15px;
  font-weight: 700;
  color: #ffffff;
  white-space: pre;
}

.pk-bar-track {
  position: relative;
  width: 100%;
  height: 24px;
  border-radius: 999px;
  background: #258bef;
  overflow: hidden;
}

.pk-bar-fill {
  position: absolute;
  top: 0;
  left: 0;
  bottom: 0;
  background: linear-gradient(90deg, #e92c6c 0%, #ff4c8b 100%);
  transition: width 0.65s ease;
}

.pk-bar-nums {
  position: relative;
  z-index: 1;
  height: 100%;
  padding: 0 9px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  font-weight: 700;
  color: #ffffff;
}

/* WatchBlockedOverlay（对齐 Android MainActivity.kt L3162-3209） */
.watch-blocked-overlay {
  position: absolute;
  inset: 0;
  z-index: 25;
  padding-top: 72px;
  background: rgba(0, 0, 0, 0.82);
  display: flex;
  align-items: center;
  justify-content: center;
}

.blocked-inner {
  width: 100%;
  max-width: 380px;
  padding: 0 28px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  text-align: center;
}

.blocked-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  color: #ffffff;
}

.blocked-price {
  margin: 0;
  font-size: 15px;
  color: #ffffff;
}

.blocked-sub {
  margin: 0;
  font-size: 14px;
  color: #dddee2;
  line-height: 1.5;
}

.blocked-sub.small {
  font-size: 12px;
}

.blocked-warn {
  margin: 0;
  font-size: 13px;
  color: #ffb4ab;
}

.blocked-primary-btn {
  width: 100%;
  height: 44px;
  border-radius: 999px;
  border: 0;
  background: var(--accent);
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.blocked-primary-btn:disabled {
  opacity: 0.55;
}

.blocked-text-btn {
  padding: 6px 14px;
  border: 0;
  background: transparent;
  color: #cdb9ff;
  font-size: 13px;
  cursor: pointer;
}

.checking-spinner {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 2.5px solid rgba(255, 255, 255, 0.25);
  border-top-color: #ffffff;
  animation: spin 0.8s linear infinite;
}

.checking-spinner.accent {
  border-color: rgba(156, 114, 255, 0.22);
  border-top-color: #9c72ff;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

/* 底部渐暗互动区（对齐 Android MainActivity.kt L3415-3457） */
.room-bottom-overlay {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 20;
  padding: 20px 20px calc(20px + var(--safe-bottom));
  background: linear-gradient(180deg, transparent 0%, rgba(0, 0, 0, 0.88) 100%);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.comments-block {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

/* 对齐 Android LiveEntryNotice */
.entry-notice-box {
  width: 88%;
  padding: 8px 11px;
  border-radius: 10px;
  background: rgba(0, 0, 0, 0.4);
  border: 1px solid var(--glass-border);
  color: #f4dfa0;
  font-size: 12px;
  line-height: 20px;
  white-space: pre-line;
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* 对齐 Android LiveRoomComments */
.comments-list {
  width: 88%;
  max-height: 140px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.comment-item {
  align-self: flex-start;
  padding: 5px 9px;
  border-radius: 8px;
  background: rgba(0, 0, 0, 0.25);
  color: #ffffff;
  font-size: 13px;
  line-height: 19px;
  word-break: break-word;
}

.comment-item.welcome {
  background: rgba(0, 0, 0, 0.32);
  color: #e5d8ff;
  font-size: 12px;
}

.comment-item.entry {
  color: #d8cee9;
}

.comment-user {
  color: #d8b8ff;
  font-weight: 600;
}

/* 主播轻量控制条 */
.host-quick-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.host-chip {
  padding: 5px 10px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.36);
  border: 1px solid var(--glass-border);
  color: rgba(255, 255, 255, 0.88);
  font-size: 11px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
}

.host-chip.active {
  background: rgba(112, 68, 216, 0.55);
  border-color: rgba(255, 255, 255, 0.26);
}

.host-chip.danger {
  background: rgba(214, 51, 76, 0.45);
  border-color: rgba(255, 117, 136, 0.4);
  color: #ffd6dd;
}

/* 单行三胶囊底栏（1:1 对齐 Android） */
.bottom-action-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.say-something-pill {
  flex: 1;
  min-width: 0;
  padding: 11px 15px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.36);
  border: 1px solid var(--glass-border);
  color: rgba(255, 255, 255, 0.85);
  font-size: 13px;
  text-align: left;
  cursor: pointer;
}

.cohost-action-pill {
  padding: 10px 13px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.34);
  border: 1px solid var(--glass-border);
  color: #eae0ff;
  font-size: 13px;
  font-weight: 500;
  flex-shrink: 0;
  cursor: pointer;
}

.cohost-action-pill:disabled {
  color: rgba(255, 255, 255, 0.45);
  cursor: not-allowed;
}

.primary-cta-pill {
  padding: 10px 15px;
  border-radius: 999px;
  border: 0;
  background: var(--accent-gradient);
  color: #ffffff;
  font-size: 13px;
  font-weight: 600;
  flex-shrink: 0;
  cursor: pointer;
}

.primary-cta-pill:disabled {
  background: #4f4668;
  cursor: not-allowed;
}

/* RoomChatSheet（1:1 对齐 RoomChatSheet.kt） */
.chat-sheet-backdrop {
  position: fixed;
  inset: 0;
  z-index: 65;
  background: rgba(0, 0, 0, 0.42);
  display: flex;
  align-items: flex-end;
}

.chat-sheet-panel {
  width: 100%;
  border-radius: 20px 20px 0 0;
  background: linear-gradient(180deg, #232433 0%, #161722 100%);
  border-top: 0.8px solid rgba(255, 255, 255, 0.14);
  padding-bottom: var(--safe-bottom);
}

.chat-sheet-inner {
  width: 100%;
  max-width: 760px;
  margin: 0 auto;
  padding: 14px 18px 18px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.chat-head-row {
  display: flex;
  align-items: center;
}

.chat-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #9c72ff;
  margin-right: 7px;
}

.chat-head-title {
  font-size: 15px;
  font-weight: 700;
  color: #f6f5fc;
  margin-right: 8px;
}

.chat-head-sub {
  font-size: 12px;
  color: #a09db6;
  flex: 1;
}

.chat-head-count {
  font-size: 11px;
  color: #7b7892;
  margin-right: 8px;
}

.chat-close-btn {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 0;
  background: rgba(255, 255, 255, 0.08);
  color: #c5c2d8;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.chat-input-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.chat-pill-box {
  flex: 1;
  min-height: 44px;
  padding: 11px 16px;
  border-radius: 22px;
  background: #2c2d3e;
  border: 1px solid rgba(255, 255, 255, 0.09);
  display: flex;
  align-items: center;
}

.chat-pill-box.focused,
.chat-pill-box:focus-within {
  border-color: rgba(156, 114, 255, 0.75);
}

.chat-pill-input {
  width: 100%;
  border: 0;
  background: transparent;
  color: #f6f5fc;
  font-size: 14px;
  line-height: 20px;
  outline: none;
}

.chat-pill-input::placeholder {
  color: #8c89a3;
}

/* LiveRoomAnnouncementDialog（1:1 对齐 LiveRoomAnnouncementDialog.kt） */
.announce-dialog-backdrop {
  position: fixed;
  inset: 0;
  z-index: 70;
  padding: 28px 24px;
  background: rgba(0, 0, 0, 0.56);
  display: flex;
  align-items: center;
  justify-content: center;
}

.announce-dialog-card {
  width: 100%;
  max-width: 360px;
  padding: 20px;
  border-radius: 24px;
  background: linear-gradient(180deg, #f1e9ff 0%, #fcfaff 52%, #ffffff 100%);
  border: 1px solid #e7dafa;
  box-shadow: 0 16px 36px rgba(0, 0, 0, 0.32);
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.announce-top-row {
  display: flex;
  align-items: center;
}

.announce-icon-box {
  width: 44px;
  height: 44px;
  border-radius: 14px;
  background: linear-gradient(135deg, #8861e9 0%, #7044d8 100%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.announce-head-meta {
  flex: 1;
  min-width: 0;
  padding: 0 4px 0 12px;
  display: flex;
  flex-direction: column;
}

.announce-head-meta strong {
  font-size: 19px;
  line-height: 25px;
  font-weight: 700;
  color: #14191d;
}

.announce-head-meta span {
  font-size: 12px;
  line-height: 18px;
  color: #5e656e;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.announce-close-btn {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 0;
  background: transparent;
  color: #8c7c9f;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.announce-body {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-height: 50vh;
  overflow-y: auto;
}

.announce-main-text {
  margin: 0;
  font-size: 15px;
  line-height: 24px;
  color: #14191d;
  white-space: pre-wrap;
}

.announce-tip-box {
  padding: 13px;
  border-radius: 14px;
  background: rgba(234, 226, 250, 0.7);
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.announce-tip-box strong {
  font-size: 12px;
  line-height: 18px;
  font-weight: 600;
  color: #7044d8;
}

.announce-tip-box p {
  margin: 0;
  font-size: 12px;
  line-height: 20px;
  color: #81738f;
}

.announce-confirm-btn {
  width: 100%;
  height: 44px;
  border-radius: 14px;
  border: 0;
  background: #7044d8;
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

/* 榜单与观众抽屉内部样式（对齐 LiveRoomPeople.kt + QumiLivePalette） */
.studio-sheet-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.period-pills-row {
  display: flex;
  gap: 10px;
}

.studio-choice-pill {
  padding: 8px 15px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 500;
  color: #a09db6;
  background: #28293a;
  border: 0.7px solid rgba(255, 255, 255, 0.09);
  cursor: pointer;
}

.studio-choice-pill.selected {
  background: linear-gradient(90deg, #9c72ff 0%, #6b42e8 100%);
  border: 1px solid rgba(255, 255, 255, 0.28);
  color: #ffffff;
  font-weight: 600;
}

.studio-loading {
  padding: 28px 0;
  display: flex;
  justify-content: center;
}

.sheet-notice-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 12px;
  border-radius: 12px;
  background: #3a1e28;
  border: 0.8px solid rgba(255, 117, 136, 0.35);
  color: #ffcbd2;
  font-size: 12px;
}

.studio-empty-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 22px 18px;
  border-radius: 16px;
  background: #1d1e2b;
  border: 0.7px solid rgba(255, 255, 255, 0.09);
  text-align: center;
}

.studio-empty-icon {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(156, 114, 255, 0.14);
  border: 0.8px solid rgba(156, 114, 255, 0.28);
  color: #9c72ff;
}

.studio-empty-card strong {
  font-size: 14px;
  font-weight: 600;
  color: #f6f5fc;
}

.studio-empty-card p {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: #a09db6;
}

.studio-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 340px;
  overflow-y: auto;
}

.studio-row {
  width: 100%;
  padding: 10px 13px;
  border-radius: 14px;
  background: #28293a;
  border: 0.7px solid rgba(255, 255, 255, 0.09);
  display: flex;
  align-items: center;
  text-align: left;
  color: #f6f5fc;
}

.studio-row.elevated {
  background: #322e4a;
}

.studio-row.clickable {
  cursor: pointer;
}

.rank-index {
  width: 28px;
  font-size: 16px;
  font-weight: 700;
  flex-shrink: 0;
}

.studio-row-name {
  flex: 1;
  min-width: 0;
  padding-left: 10px;
  font-size: 14px;
  font-weight: 500;
  color: #f6f5fc;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.studio-row-gold {
  font-size: 12px;
  font-weight: 600;
  color: #f3c667;
  flex-shrink: 0;
}

.viewer-action-link {
  font-size: 12px;
  color: #9c72ff;
  flex-shrink: 0;
}

.studio-action-pill {
  padding: 9px 16px;
  border-radius: 999px;
  border: 0.8px solid rgba(255, 255, 255, 0.14);
  background: #2f3144;
  color: #f6f5fc;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.studio-action-pill.sm {
  padding: 5px 12px;
  font-size: 12px;
}

.studio-action-pill.primary {
  background: linear-gradient(90deg, #9c72ff 0%, #6b42e8 100%);
  border-color: rgba(255, 255, 255, 0.22);
  color: #ffffff;
}

.studio-action-pill:disabled {
  background: #333447;
  border-color: rgba(255, 255, 255, 0.08);
  color: #8c89a3;
  cursor: not-allowed;
}

/* 主播名片弹窗 */
.host-card-modal {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding-top: 8px;
  text-align: center;
}

.host-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--ink);
}

.host-welcome {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}

.host-modal-actions {
  display: flex;
  gap: 8px;
  margin-top: 6px;
}

.modal-follow-btn {
  height: 36px;
  padding: 0 16px;
  border-radius: 999px;
  border: 0;
  background: var(--accent-gradient);
  color: #ffffff;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.modal-follow-btn.following {
  background: var(--raised);
  color: var(--ink);
}
</style>
