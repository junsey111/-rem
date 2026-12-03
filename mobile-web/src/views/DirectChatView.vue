<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  CirclePlus,
  Film,
  Image as ImageIcon,
  Info,
  Lock,
  PhoneCall,
  Play,
  ShieldAlert,
  Smile,
  Video,
  X,
} from 'lucide-vue-next';
import type { ConversationItem } from '@openim/client-sdk';
import { newUuidV4, PlatformHttpError } from '@/api/client';
import { platformApi } from '@/api/platform';
import AuthedMedia from '@/components/AuthedMedia.vue';
import BottomSheet from '@/components/BottomSheet.vue';
import GiftArtwork from '@/components/GiftArtwork.vue';
import GiftCelebration from '@/components/GiftCelebration.vue';
import GiftPickerSheet from '@/components/GiftPickerSheet.vue';
import ModalDialog from '@/components/ModalDialog.vue';
import UserAvatar from '@/components/UserAvatar.vue';
import { DEMO_GIFT_CATALOG } from '@/services/giftAssets';
import { parseOpenImMessageBody, useOpenImStore } from '@/services/openImService';
import { LocalOutbox } from '@/services/outbox';
import { useCallStore } from '@/stores/callStore';
import { useSessionStore } from '@/stores/session';
import type { DmVideoMeta, Gift } from '@/types/platform';

const route = useRoute();
const router = useRouter();
const session = useSessionStore();
const openim = useOpenImStore();
const callStore = useCallStore();

const peerId = computed(() => String(route.params.peerId || '').trim());
const isDemo = computed(() => peerId.value === 'demo');
const peerName = ref(String(route.query.name || (isDemo.value ? '安然' : `用户 ${peerId.value}`)));
const peerAvatar = computed(() => {
  if (isDemo.value) return '/assets/qumi_demo_live_51287.jpg';
  if (conversation.value?.faceURL) return conversation.value.faceURL;
  return String(route.query.avatar || '') || null;
});
const peerBlockedReason = ref<string | null>(null);
const conversation = ref<ConversationItem | null>(null);
const loadingHistory = ref(false);
const hasMoreHistory = ref(false);

// 关注提醒条状态（对齐 DirectFollowReminder.kt）
const peerFollowing = ref<boolean | null>(null);
const followBusy = ref(false);

// 底部输入与扩展面板状态（对齐 DirectChatLayout.kt & DirectConversationScreen.kt）
const textDraft = ref('');
const sending = ref(false);
const activePanel = ref<'emoji' | 'media' | 'videoType' | null>(null);

// 主播认证检查与提示弹窗
const checkingCreator = ref(false);
const noticeText = ref<string | null>(null);
const noticeNeedVerify = ref(false);

// 视频通话方式选择弹窗（对齐 DirectVideoCallOptions.kt）
const videoCallOptionsOpen = ref(false);
const videoCallCreatorApproved = ref(false);
const videoCallCreatorLoading = ref(false);
const videoCallPaid = ref(false);
const videoCallPrice = ref('');
const videoCallError = ref<string | null>(null);

// Android 贴纸表情与完整 Emoji 列表（对齐 QumiEmojiStrip）
const stickerEmojis = [
  { src: '/assets/emoji_grin.png', char: '😀' },
  { src: '/assets/emoji_smile.png', char: '😊' },
  { src: '/assets/emoji_joy.png', char: '😂' },
  { src: '/assets/emoji_wink.png', char: '😉' },
  { src: '/assets/emoji_heart_eyes.png', char: '😍' },
];
const fullEmojis =
  '😀 😃 😄 😁 😆 😅 😂 🤣 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😗 😙 😚 😋 😛 😝 😜 🤪 🤨 🧐 🤓 😎 🥳 😏 😒 😞 😔 😟 😕 🙁 ☹️ 😣 😖 😫 😩 🥺 😢 😭 😤 😠 😡 🤯 😳 🥵 🥶 😱 😨 😰 😥 😓 🤗 🤔 🤭 🤫 🤥 😶 😐 😑 😬 🙄 😯 😦 😧 😮 😲 🥱 😴 🤤 😪 😵 🤐 🥴 🤢 🤮 🤧 😷 🤒 🤕 👍 👎 👏 🙌 👐 🤝 🙏 💪 👋 ✌️ 🤟 ❤️ 💜 💛 💕 💖 💗 💓 💞 💯 🔥 🎉 🎁 🌹 🌸 🌙 ⭐ ☀️ 🍀'
    .split(' ')
    .filter(Boolean);

// 演示会话消息列表（对齐 DemoDirectChatScreen.kt）
interface DemoLocalMsg {
  id: string;
  own: boolean;
  kind: 'text' | 'gift';
  text: string;
  giftId?: string;
  at: string;
}
const demoMessages = ref<DemoLocalMsg[]>([
  {
    id: 'demo-1',
    own: false,
    kind: 'text',
    text: '嗨，刚才在直播间看到你，今晚有空连麦聊聊吗？',
    at: '20:15',
  },
]);

const messageListRef = ref<HTMLDivElement | null>(null);
const imgInputRef = ref<HTMLInputElement | null>(null);
const videoInputRef = ref<HTMLInputElement | null>(null);
const previewImageUrl = ref<string | null>(null);

// 私信送礼与 Outbox 防重
const gifts = ref<Gift[]>(DEMO_GIFT_CATALOG);
const giftPickerOpen = ref(false);
const selectedGiftId = ref<string | null>(DEMO_GIFT_CATALOG[0]?.id || null);
const giftSending = ref(false);
const pendingDmGift = ref<{ requestId: string; giftId: string; giftName: string; quantity: number } | null>(null);
let dmGiftOutbox: LocalOutbox<{ requestId: string; giftId: string; giftName: string; quantity: number }> | null = null;

// 礼物庆典
const celebrationGift = ref<Gift | null>(null);
const celebrationNonce = ref(0);
const celebrationSender = ref('');

// 私密小视频上传与解锁
const videoModalOpen = ref(false);
const videoPaidMode = ref(false);
const videoFile = ref<File | null>(null);
const videoDurationSec = ref(5);
const videoTitle = ref('');
const videoPrice = ref('0');
const videoUploading = ref(false);
const videoMetaMap = ref<Record<string, DmVideoMeta>>({});
const unlockingVideoId = ref<string | null>(null);

const convId = computed(() => conversation.value?.conversationID || '');
const messages = computed(() => (convId.value ? openim.messagesByConv[convId.value] || [] : []));
const isPeerOnline = computed(() => (isDemo.value ? true : Boolean(openim.onlineMap[peerId.value])));
const canCompose = computed(() => (isDemo.value ? true : !peerBlockedReason.value));

function scrollToBottom() {
  void nextTick(() => {
    const el = messageListRef.value;
    if (el) el.scrollTop = el.scrollHeight;
  });
}

/** 格式化消息发送时间为 HH:mm */
function formatMsgClock(ts?: number): string {
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** 根据礼物编号构造展示用 Gift 对象 */
function buildGiftPreview(giftId: string, giftName: string, chargedCoins: number, quantity: number): Gift {
  const existing = gifts.value.find((g) => g.id === giftId);
  if (existing) return existing;
  const unitPrice = Math.max(1, Math.trunc(chargedCoins / Math.max(1, quantity)));
  return {
    id: giftId,
    name: giftName,
    coinPrice: unitPrice,
    diamonds: unitPrice,
    effectType: 'none',
    effectUrl: '',
    effectVideoMode: '',
    effectMd5: '',
    iconUrl: '',
    category: 'recommend',
  };
}

/** 加载对方关注状态（对齐 DirectFollowReminder.kt） */
async function loadFollowState() {
  if (!session.token || isDemo.value) {
    peerFollowing.value = isDemo.value ? false : null;
    return;
  }
  if (String(session.user?.id || '') === peerId.value) {
    peerFollowing.value = null;
    return;
  }
  try {
    const users = await platformApi.searchUsers(session.token, peerId.value);
    const match = users.find((u) => String(u.id) === peerId.value || String(u.publicId) === peerId.value);
    if (match) {
      peerFollowing.value = Boolean(match.isFollowing);
    }
  } catch {
    // 忽略关注状态查询异常
  }
}

/** 点击顶部关注提醒条关注对方 */
async function handleFollowPeer() {
  if (followBusy.value || !session.token) return;
  if (isDemo.value) {
    peerFollowing.value = true;
    session.showToast('已关注安然');
    return;
  }
  const numericId = Number(peerId.value);
  if (!Number.isInteger(numericId) || numericId <= 0) return;
  followBusy.value = true;
  try {
    await platformApi.setFollowing(session.token, numericId, true);
    peerFollowing.value = true;
  } catch {
    noticeVerifyReset('关注失败，请重试');
  } finally {
    followBusy.value = false;
  }
}

function noticeVerifyReset(msg: string, needVerify = false) {
  noticeNeedVerify.value = needVerify;
  noticeText.value = msg;
}

/** 初始化单聊上下文与历史记录 */
async function initChat() {
  if (!session.token || !peerId.value) return;
  peerBlockedReason.value = null;
  void loadFollowState();

  if (isDemo.value) {
    peerName.value = String(route.query.name || '安然');
    scrollToBottom();
    return;
  }

  if (session.user?.id) {
    dmGiftOutbox = new LocalOutbox(`dm_gift_${peerId.value}`, session.user.id);
    pendingDmGift.value = dmGiftOutbox.load();
  }

  try {
    const access = await platformApi.checkDmPeerAccess(session.token, peerId.value);
    if (access.name) peerName.value = access.name;
    if (!access.allowed) {
      peerBlockedReason.value = '当前对方隐私设置或封禁状态暂不允许发送私信';
    }
  } catch (err) {
    peerBlockedReason.value = err instanceof Error ? err.message : '对方暂不可私信';
  }

  const conv = await openim.ensureSingleConversation(peerId.value);
  conversation.value = conv;
  if (conv) {
    if (conv.showName) peerName.value = conv.showName;
    loadingHistory.value = true;
    try {
      hasMoreHistory.value = await openim.loadHistory(conv.conversationID);
      await openim.markRead(conv.conversationID);
      void openim.subscribeOnline([peerId.value]);
      scrollToBottom();
    } finally {
      loadingHistory.value = false;
    }
  }
}

watch(
  () => messages.value.length,
  () => {
    if (convId.value) void openim.markRead(convId.value);
    scrollToBottom();
    // 预拉取私信小视频解锁状态
    for (const m of messages.value) {
      const body = parseOpenImMessageBody(m);
      if (body.kind === 'video' && !videoMetaMap.value[body.videoId]) {
        void fetchVideoMeta(body.videoId);
      }
    }
  },
);

async function fetchVideoMeta(videoId: string) {
  if (!session.token) return;
  try {
    const meta = await platformApi.dmVideoMeta(session.token, videoId);
    videoMetaMap.value = { ...videoMetaMap.value, [videoId]: meta };
  } catch {
    // 忽略单个视频元数据读取失败
  }
}

async function loadMoreHistory() {
  if (!convId.value || loadingHistory.value) return;
  const firstId = messages.value[0]?.clientMsgID || '';
  loadingHistory.value = true;
  try {
    hasMoreHistory.value = await openim.loadHistory(convId.value, firstId);
  } finally {
    loadingHistory.value = false;
  }
}

/** 发送文字私信 */
async function handleSendText() {
  const txt = textDraft.value.trim();
  if (!txt || sending.value) return;

  if (isDemo.value) {
    const now = formatMsgClock(Date.now());
    demoMessages.value.push({
      id: `demo-${Date.now()}`,
      own: true,
      kind: 'text',
      text: txt,
      at: now,
    });
    textDraft.value = '';
    activePanel.value = null;
    scrollToBottom();
    window.setTimeout(() => {
      demoMessages.value.push({
        id: `demo-reply-${Date.now()}`,
        own: false,
        kind: 'text',
        text: '收到啦～等我下播后给你回电话呀！',
        at: formatMsgClock(Date.now()),
      });
      scrollToBottom();
    }, 900);
    return;
  }

  if (!convId.value) return;
  sending.value = true;
  try {
    await openim.sendText(peerId.value, convId.value, txt);
    textDraft.value = '';
    activePanel.value = null;
    scrollToBottom();
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '发送失败');
  } finally {
    sending.value = false;
  }
}

/** 切换底部功能面板 */
function togglePanel(target: 'emoji' | 'media') {
  activePanel.value = activePanel.value === target ? null : target;
}

/** 追加表情字符 */
function appendEmoji(char: string) {
  textDraft.value = (textDraft.value + char).slice(0, 500);
}

/** 触发图片选择 */
function triggerPickImage() {
  activePanel.value = null;
  imgInputRef.value?.click();
}

/** 选择免费视频或校验主播认证后发送付费视频（对齐 DirectConversationScreen.kt） */
function startFreeVideoPick() {
  videoPaidMode.value = false;
  videoPrice.value = '0';
  activePanel.value = null;
  videoInputRef.value?.click();
}

async function startPaidVideoPick() {
  if (checkingCreator.value || !session.token) return;
  checkingCreator.value = true;
  try {
    const apps = await platformApi.creatorApplications(session.token);
    const approved = apps.some((a) => a.status === 'APPROVED');
    if (approved) {
      videoPaidMode.value = true;
      videoPrice.value = '50';
      activePanel.value = null;
      videoInputRef.value?.click();
    } else {
      noticeVerifyReset('只有认证通过的主播才能发送付费视频。', true);
    }
  } catch {
    noticeVerifyReset('暂时无法确认认证状态，请稍后重试。', false);
  } finally {
    checkingCreator.value = false;
  }
}

/** 打开视频通话方式选择框（对齐 DirectVideoCallOptions.kt） */
async function openVideoCallOptions() {
  activePanel.value = null;
  videoCallOptionsOpen.value = true;
  videoCallPaid.value = false;
  videoCallPrice.value = '';
  videoCallError.value = null;
  if (!session.token) return;
  videoCallCreatorLoading.value = true;
  try {
    const apps = await platformApi.creatorApplications(session.token);
    videoCallCreatorApproved.value = apps.some((a) => a.status === 'APPROVED');
  } catch {
    videoCallCreatorApproved.value = false;
    videoCallError.value = '暂时无法确认主播认证状态，可先发起普通视频通话。';
  } finally {
    videoCallCreatorLoading.value = false;
  }
}

const canStartVideoCall = computed(() => {
  if (!videoCallPaid.value) return true;
  const p = Number(videoCallPrice.value);
  return videoCallCreatorApproved.value && Number.isInteger(p) && p >= 1 && p <= 1_000_000;
});

function confirmStartVideoCall() {
  if (!canStartVideoCall.value) return;
  videoCallOptionsOpen.value = false;
  if (isDemo.value) {
    session.showToast('演示会话暂不发起真实音视频连接');
    return;
  }
  const offeredPriceCoins = videoCallPaid.value ? Number(videoCallPrice.value) : undefined;
  void callStore.requestDial(
    { peerId: peerId.value, peerName: peerName.value, peerAvatar: peerAvatar.value },
    'video',
    offeredPriceCoins,
  );
}

function startVoiceCall() {
  activePanel.value = null;
  if (isDemo.value) {
    session.showToast('演示会话暂不发起真实音视频连接');
    return;
  }
  void callStore.requestDial({ peerId: peerId.value, peerName: peerName.value, peerAvatar: peerAvatar.value }, 'voice');
}

async function onPickImage(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file || !convId.value) return;
  if (file.size > 10 * 1024 * 1024) {
    session.showToast('图片大小不能超过 10MB');
    return;
  }
  sending.value = true;
  try {
    await openim.sendImage(peerId.value, convId.value, file);
    scrollToBottom();
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '图片发送失败');
  } finally {
    sending.value = false;
  }
}

async function openDmGiftPicker() {
  activePanel.value = null;
  if (pendingDmGift.value) {
    session.showToast('检测到一笔待核实的私信礼物，请先点击下方核实按钮');
    return;
  }
  giftPickerOpen.value = true;
  try {
    const cat = await platformApi.giftCatalog();
    if (cat.length > 0) {
      gifts.value = cat;
      if (!selectedGiftId.value) selectedGiftId.value = cat[0].id;
    }
  } catch {
    // 保留兜底目录
  }
  await session.refreshWallet();
}

async function handleSendDmGift() {
  const gift = gifts.value.find((g) => g.id === selectedGiftId.value);
  if (!gift) return;

  if (isDemo.value) {
    demoMessages.value.push({
      id: `demo-gift-${Date.now()}`,
      own: true,
      kind: 'gift',
      text: gift.name,
      giftId: gift.id,
      at: formatMsgClock(Date.now()),
    });
    giftPickerOpen.value = false;
    celebrationGift.value = gift;
    celebrationSender.value = session.user?.username || '我';
    celebrationNonce.value++;
    scrollToBottom();
    return;
  }

  if (!session.token || !selectedGiftId.value || !convId.value || giftSending.value) return;
  const reqId = newUuidV4();
  const draft = { requestId: reqId, giftId: gift.id, giftName: gift.name, quantity: 1 };
  try {
    dmGiftOutbox?.save(draft);
  } catch {
    pendingDmGift.value = dmGiftOutbox?.load() || null;
    return;
  }

  giftSending.value = true;
  try {
    const res = await platformApi.sendDmGift(session.token, reqId, peerId.value, gift.id, 1);
    dmGiftOutbox?.clear();
    pendingDmGift.value = null;
    if (res.newBalance !== null && session.wallet) {
      session.wallet = { balance: res.newBalance };
    } else {
      await session.refreshWallet();
    }
    if (res.imCustom) {
      await openim.sendCustom(
        peerId.value,
        convId.value,
        res.imCustom,
        res.imExtension,
        res.imDescription,
      );
    }
    giftPickerOpen.value = false;
    celebrationGift.value = gift;
    celebrationSender.value = session.user?.username || '我';
    celebrationNonce.value++;
  } catch (err) {
    if (err instanceof PlatformHttpError && err.statusCode >= 400 && err.statusCode < 500) {
      dmGiftOutbox?.clear();
      pendingDmGift.value = null;
      session.showToast(err.message || '送礼未通过校验');
    } else {
      pendingDmGift.value = dmGiftOutbox?.load() || draft;
      giftPickerOpen.value = false;
      session.showToast(err instanceof Error ? err.message : '网络波动，请核实上一笔私信礼物');
    }
  } finally {
    giftSending.value = false;
  }
}

async function verifyPendingGift() {
  if (!session.token || !pendingDmGift.value) return;
  const draft = pendingDmGift.value;
  try {
    const receipt = await platformApi.dmGiftReceipt(session.token, draft.requestId);
    dmGiftOutbox?.clear();
    pendingDmGift.value = null;
    await session.refreshWallet();
    if (receipt && convId.value && receipt.im_custom) {
      const imCustomStr =
        typeof receipt.im_custom === 'string'
          ? receipt.im_custom
          : JSON.stringify(receipt.im_custom);
      await openim.sendCustom(
        peerId.value,
        convId.value,
        imCustomStr,
        String(receipt.im_extension || 'dm_gift'),
        String(receipt.im_description || '[礼物]'),
      );
      session.showToast('核实送礼已到账并补发消息卡片');
    } else {
      session.showToast('核实完成，未产生额外扣款');
    }
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '暂时无法核实，请稍后再试');
  }
}

/** 核对单条礼物消息回执（对齐 DmMessageBubble.kt “核对回执”） */
async function verifyGiftReceiptById(requestId: string) {
  if (!session.token || !requestId) return;
  try {
    const receipt = await platformApi.dmGiftReceipt(session.token, requestId);
    if (receipt) {
      session.showToast(`回执核对通过 · 订单状态已确认`);
    } else {
      session.showToast('未查询到该笔礼物的有效回执');
    }
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '核对回执失败');
  }
}

function replayGiftEffect(giftId: string, senderName: string) {
  const g = gifts.value.find((item) => item.id === giftId);
  if (!g) return;
  celebrationGift.value = g;
  celebrationSender.value = senderName;
  celebrationNonce.value++;
}

function onPickDmVideo(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  if (file.size > 12 * 1024 * 1024) {
    session.showToast('私密小视频不能超过 12MB');
    return;
  }
  videoFile.value = file;
  videoTitle.value = file.name.replace(/\.[^.]+$/, '').slice(0, 40) || '私信小视频';
  if (!videoPaidMode.value) {
    videoPrice.value = '0';
  }

  // 读取真实视频时长
  const url = URL.createObjectURL(file);
  const probe = document.createElement('video');
  probe.preload = 'metadata';
  probe.onloadedmetadata = () => {
    videoDurationSec.value = Math.max(1, Math.min(600, Math.round(probe.duration || 5)));
    URL.revokeObjectURL(url);
  };
  probe.onerror = () => {
    videoDurationSec.value = 5;
    URL.revokeObjectURL(url);
  };
  probe.src = url;
  videoModalOpen.value = true;
}

async function handleSendDmVideo() {
  if (!session.token || !videoFile.value || !convId.value || videoUploading.value) return;
  const price = videoPaidMode.value ? Math.trunc(Number(videoPrice.value) || 0) : 0;
  if (videoPaidMode.value && (price < 1 || price > 100_000)) {
    session.showToast('付费视频价格需为 1 至 100000 的整数金币');
    return;
  }
  videoUploading.value = true;
  try {
    const res = await platformApi.uploadDmVideo(session.token, videoFile.value, {
      requestId: newUuidV4(),
      recipientId: peerId.value,
      title: videoTitle.value.trim() || '私信视频',
      priceCoins: price,
      durationSec: videoDurationSec.value,
    });
    if (res.imCustom) {
      await openim.sendCustom(
        peerId.value,
        convId.value,
        res.imCustom,
        res.imExtension,
        res.imDescription,
      );
    }
    videoModalOpen.value = false;
    videoFile.value = null;
    session.showToast('私密视频已发送');
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '私信视频发送失败');
  } finally {
    videoUploading.value = false;
  }
}

async function unlockVideo(videoId: string, priceCoins: number) {
  if (!session.token || !session.user || unlockingVideoId.value) return;
  const balance = session.wallet?.balance ?? 0;
  if (priceCoins > 0 && balance < priceCoins) {
    session.showToast('金币余额不足，请先充值');
    return;
  }
  unlockingVideoId.value = videoId;
  const box = new LocalOutbox<{ requestId: string }>(`dm_vid_${videoId}`, session.user.id);
  const existing = box.load();
  const reqId = existing?.requestId || newUuidV4();
  if (!existing) box.save({ requestId: reqId });
  try {
    const res = await platformApi.unlockDmVideo(session.token, videoId, reqId);
    box.clear();
    if (res.newBalance !== null && session.wallet) {
      session.wallet = { balance: res.newBalance };
    } else {
      await session.refreshWallet();
    }
    await fetchVideoMeta(videoId);
    session.showToast('已解锁播放权限');
  } catch (err) {
    if (err instanceof PlatformHttpError && err.statusCode >= 400 && err.statusCode < 500) {
      box.clear();
    }
    session.showToast(err instanceof Error ? err.message : '解锁失败');
  } finally {
    unlockingVideoId.value = null;
  }
}

function openPeerProfile() {
  if (isDemo.value) return;
  void router.push(`/user/${peerId.value}`);
}

function openOwnProfile() {
  if (session.user?.id) {
    void router.push(`/user/${session.user.id}`);
  }
}

watch(peerId, () => {
  void initChat();
});

onMounted(() => {
  void initChat();
});
</script>

<template>
  <div class="direct-chat-page">
    <div class="chat-shell">
      <!-- 顶部 64px 栏：返回 + 44px 在线头像 + 昵称 + 在线标签（1:1 对齐 DirectChatLayout.kt） -->
      <header class="chat-topbar">
        <button type="button" class="back-btn qumi-press" aria-label="返回" @click="router.back()">
          <ArrowLeft :size="22" />
        </button>

        <div class="peer-avatar-box qumi-press" @click="openPeerProfile">
          <UserAvatar :avatar="peerAvatar" :name="peerName" :size="44" />
          <span v-if="isPeerOnline" class="online-dot" />
        </div>

        <div class="peer-meta" @click="openPeerProfile">
          <div class="peer-title-row">
            <strong>{{ peerName }}</strong>
            <span v-if="isPeerOnline" class="online-chip">在线</span>
          </div>
          <span v-if="isDemo" class="peer-sub">单人演示聊天</span>
        </div>
      </header>

      <!-- 演示会话横幅（对齐 DirectChatLayout.kt demo 提示） -->
      <div v-if="isDemo" class="demo-banner">
        演示会话 · 消息、通话和送礼为本机模拟
      </div>

      <!-- 紫色关注提醒横幅（1:1 对齐 DirectFollowReminder.kt） -->
      <div v-if="peerFollowing === false" class="follow-reminder-bar">
        <span>♡ &nbsp;关注TA，随时畅聊</span>
        <button
          type="button"
          class="follow-pill qumi-press"
          :disabled="followBusy"
          @click="handleFollowPeer"
        >
          {{ followBusy ? '处理中' : '关注' }}
        </button>
      </div>

      <!-- 隐私/拉黑限制提示 -->
      <div v-if="peerBlockedReason" class="warn-bar">
        <ShieldAlert :size="15" />
        <span>{{ peerBlockedReason }}</span>
      </div>

      <!-- 待核实礼物提醒（对齐 DirectConversationScreen.kt pendingGift） -->
      <button v-if="pendingDmGift" type="button" class="pending-gift-bar" @click="verifyPendingGift">
        上一笔礼物「{{ pendingDmGift.giftName }}」待确认 · 点击重试原订单
      </button>

      <!-- 消息滚动区域 -->
      <main ref="messageListRef" class="messages-scroll">
        <div class="messages-stack">
          <button
            v-if="hasMoreHistory && !isDemo"
            type="button"
            class="history-more-btn"
            :disabled="loadingHistory"
            @click="loadMoreHistory"
          >
            {{ loadingHistory ? '加载中…' : '加载更早消息' }}
          </button>

          <!-- 演示会话消息流 -->
          <template v-if="isDemo">
            <div v-for="dMsg in demoMessages" :key="dMsg.id" class="msg-block">
              <div class="msg-time">{{ dMsg.at }}</div>
              <div class="msg-row" :class="{ mine: dMsg.own }">
                <div v-if="!dMsg.own" class="msg-side-avatar">
                  <UserAvatar :avatar="peerAvatar" :name="peerName" :size="44" />
                </div>

                <div class="bubble" :class="{ mine: dMsg.own }">
                  <p v-if="dMsg.kind === 'text'" class="txt-msg">{{ dMsg.text }}</p>
                  <div
                    v-else-if="dMsg.kind === 'gift'"
                    class="dm-gift-bubble"
                    @click="replayGiftEffect(dMsg.giftId || 'rose', dMsg.own ? '我' : peerName)"
                  >
                    <GiftArtwork :gift="buildGiftPreview(dMsg.giftId || 'rose', dMsg.text, 10, 1)" :size="90" />
                    <strong class="gift-line">礼物 {{ dMsg.text }} × 1</strong>
                  </div>
                </div>

                <div v-if="dMsg.own" class="msg-side-avatar">
                  <UserAvatar :avatar="session.user?.avatar" :name="session.user?.username || '我'" :size="44" />
                </div>
              </div>
            </div>
          </template>

          <!-- OpenIM 真实消息流（对齐 DirectConversationScreen.kt） -->
          <template v-else>
            <div v-if="!loadingHistory && messages.length === 0" class="empty-chat-hint">
              还没有消息，打个招呼吧。
            </div>

            <div
              v-for="msg in messages"
              :key="msg.clientMsgID || msg.serverMsgID"
              class="msg-block"
            >
              <div v-if="msg.sendTime" class="msg-time">
                {{ formatMsgClock(msg.sendTime) }}
              </div>

              <div class="msg-row" :class="{ mine: msg.sendID === openim.imUserId }">
                <!-- 对方左侧 44px 头像 -->
                <div
                  v-if="msg.sendID !== openim.imUserId"
                  class="msg-side-avatar qumi-press"
                  @click="openPeerProfile"
                >
                  <UserAvatar :avatar="peerAvatar" :name="peerName" :size="44" />
                </div>

                <!-- 气泡与投递状态列 -->
                <div class="bubble-col" :class="{ mine: msg.sendID === openim.imUserId }">
                  <div class="bubble" :class="{ mine: msg.sendID === openim.imUserId }">
                    <template v-for="body in [parseOpenImMessageBody(msg)]" :key="msg.clientMsgID">
                      <!-- 文本 -->
                      <p v-if="body.kind === 'text'" class="txt-msg">{{ body.text }}</p>

                      <!-- 图片 -->
                      <img
                        v-else-if="body.kind === 'image' && body.url"
                        :src="body.url"
                        alt="私信图片"
                        class="img-msg"
                        @click="previewImageUrl = body.url"
                      />

                      <!-- 礼物卡片（对齐 DmMessageBubble.kt：90dp GiftArtwork + 数量 + 金币 + 核对回执） -->
                      <div
                        v-else-if="body.kind === 'gift'"
                        class="dm-gift-bubble"
                        @click="replayGiftEffect(body.giftId, msg.sendID === openim.imUserId ? '我' : peerName)"
                      >
                        <GiftArtwork
                          :gift="buildGiftPreview(body.giftId, body.giftName, body.chargedCoins, body.quantity)"
                          :size="90"
                        />
                        <strong class="gift-line">礼物 {{ body.giftName }} × {{ body.quantity }}</strong>
                        <span class="gift-coins">{{ body.chargedCoins }} 金币</span>
                        <button
                          type="button"
                          class="receipt-link"
                          @click.stop="verifyGiftReceiptById(body.requestId)"
                        >
                          核对回执
                        </button>
                      </div>

                      <!-- 视频卡片（对齐 DmMessageBubble.kt） -->
                      <div v-else-if="body.kind === 'video'" class="dm-video-card">
                        <span class="dm-v-tag">{{ body.paywalled ? '付费视频' : '视频' }}</span>
                        <strong class="dm-v-title">{{ body.title }}</strong>
                        <span class="dm-v-meta">
                          {{ body.durationSec }} 秒 · {{ body.priceCoins > 0 ? `${body.priceCoins} 金币` : '免费' }}
                        </span>

                        <template
                          v-if="
                            videoMetaMap[body.videoId]?.playable ||
                            videoMetaMap[body.videoId]?.unlocked ||
                            !body.paywalled ||
                            msg.sendID === openim.imUserId
                          "
                        >
                          <div class="dm-v-player">
                            <AuthedMedia
                              :src="`/openim/dm-videos/${body.videoId}/media`"
                              kind="video"
                              controls
                              playsinline
                              object-fit="contain"
                            />
                          </div>
                        </template>
                        <button
                          v-else
                          type="button"
                          class="unlock-v-btn qumi-press"
                          :disabled="unlockingVideoId === body.videoId"
                          @click="unlockVideo(body.videoId, body.priceCoins)"
                        >
                          <Lock :size="14" />
                          <span>{{ unlockingVideoId === body.videoId ? '请稍候…' : '解锁观看' }}</span>
                        </button>
                      </div>

                      <span v-else class="other-msg">
                        {{ body.kind === 'other' ? body.label : '[图片暂不可用]' }}
                      </span>
                    </template>
                  </div>

                  <!-- 发送状态文案（1 -> 发送中, 2 -> 已发送, 3 -> 发送失败） -->
                  <span v-if="msg.sendID === openim.imUserId && msg.status" class="delivery-state">
                    {{ msg.status === 1 ? '发送中' : msg.status === 2 ? '已发送' : msg.status === 3 ? '发送失败' : '' }}
                  </span>
                </div>

                <!-- 自己右侧 44px 头像 -->
                <div
                  v-if="msg.sendID === openim.imUserId"
                  class="msg-side-avatar qumi-press"
                  @click="openOwnProfile"
                >
                  <UserAvatar
                    :avatar="session.user?.avatar"
                    :name="session.user?.username || '我'"
                    :size="44"
                  />
                </div>
              </div>
            </div>
          </template>
        </div>
      </main>

      <!-- OpenIM 断线重连提示 -->
      <button
        v-if="!isDemo && openim.status !== 'ready'"
        type="button"
        class="reconnect-strip"
        @click="openim.connect(true)"
      >
        消息暂未连接 · 点击重连
      </button>

      <!-- 底部输入区 + 5 枚圆形工具栏 + 可展开抽屉（1:1 对齐 DirectChatLayout.kt） -->
      <footer class="chat-composer">
        <!-- 第一行：圆角输入框 + 发送按钮 -->
        <form class="composer-input-row" @submit.prevent="handleSendText">
          <input
            v-model="textDraft"
            type="text"
            maxlength="500"
            :disabled="!canCompose"
            placeholder="发送消息…"
            class="pill-input"
          />
          <button
            type="submit"
            class="send-pill-btn qumi-press"
            :disabled="!canCompose || sending || !textDraft.trim()"
          >
            {{ sending ? '发送中' : '发送' }}
          </button>
        </form>

        <!-- 第二行：5 个快捷操作按钮（语音通话、视频通话、qumi_chat_gift.png、表情、图片和视频） -->
        <div class="composer-tools-row">
          <button
            type="button"
            class="tool-circle voice qumi-press"
            aria-label="语音通话"
            :disabled="!canCompose || sending"
            @click="startVoiceCall"
          >
            <PhoneCall :size="20" />
          </button>

          <button
            type="button"
            class="tool-circle video qumi-press"
            aria-label="视频通话"
            :disabled="!canCompose || sending"
            @click="openVideoCallOptions"
          >
            <Video :size="20" />
          </button>

          <button
            type="button"
            class="tool-gift-btn qumi-press"
            aria-label="送礼"
            :disabled="!canCompose || sending"
            @click="openDmGiftPicker"
          >
            <img src="/assets/qumi_chat_gift.png" alt="送礼" />
          </button>

          <button
            type="button"
            class="tool-circle neutral qumi-press"
            aria-label="表情"
            @click="togglePanel('emoji')"
          >
            <Smile :size="20" />
          </button>

          <button
            type="button"
            class="tool-circle neutral qumi-press"
            aria-label="图片和视频"
            @click="togglePanel('media')"
          >
            <CirclePlus :size="20" />
          </button>
        </div>

        <input ref="imgInputRef" type="file" accept="image/*" class="hidden-file" @change="onPickImage" />
        <input ref="videoInputRef" type="file" accept="video/*" class="hidden-file" @change="onPickDmVideo" />

        <!-- 可展开面板：表情面板（对齐 QumiEmojiStrip） -->
        <div v-if="activePanel === 'emoji'" class="expand-panel emoji-panel">
          <div class="sticker-row">
            <button
              v-for="item in stickerEmojis"
              :key="item.src"
              type="button"
              class="sticker-cell qumi-press"
              @click="appendEmoji(item.char)"
            >
              <img :src="item.src" :alt="item.char" />
            </button>
          </div>
          <div class="emoji-grid">
            <button
              v-for="e in fullEmojis"
              :key="e"
              type="button"
              class="emoji-cell qumi-press"
              @click="appendEmoji(e)"
            >
              {{ e }}
            </button>
          </div>
        </div>

        <!-- 可展开面板：图片和视频选择（对齐 DirectChatMediaActions） -->
        <div v-else-if="activePanel === 'media'" class="expand-panel media-actions-row">
          <button type="button" class="media-tile qumi-press" @click="triggerPickImage">
            <span class="media-tile-box green">
              <ImageIcon :size="27" />
            </span>
            <span class="media-tile-label">图片</span>
          </button>

          <button type="button" class="media-tile qumi-press" @click="activePanel = 'videoType'">
            <span class="media-tile-box indigo">
              <Video :size="27" />
            </span>
            <span class="media-tile-label">视频</span>
          </button>
        </div>

        <!-- 可展开面板：免费视频 / 付费视频选择（对齐 DirectConversationScreen.kt panel == "video"） -->
        <div v-else-if="activePanel === 'videoType'" class="expand-panel video-choice-row">
          <button type="button" class="video-type-btn outline qumi-press" @click="startFreeVideoPick">
            <Film :size="16" />
            <span>免费视频</span>
          </button>
          <button
            type="button"
            class="video-type-btn primary qumi-press"
            :disabled="checkingCreator"
            @click="startPaidVideoPick"
          >
            <Play :size="16" />
            <span>{{ checkingCreator ? '确认中…' : '付费视频' }}</span>
          </button>
        </div>
      </footer>
    </div>

    <!-- 视频通话方式选择弹窗（1:1 对齐 DirectVideoCallOptions.kt） -->
    <div v-if="videoCallOptionsOpen" class="vc-dialog-mask" @click.self="videoCallOptionsOpen = false">
      <div class="vc-dialog-card">
        <div class="vc-head">
          <div class="vc-head-icon">
            <Video :size="26" />
          </div>
          <div class="vc-head-copy">
            <strong>视频通话</strong>
            <span>选择本次通话方式</span>
          </div>
          <button type="button" class="vc-close-btn" aria-label="关闭视频通话选项" @click="videoCallOptionsOpen = false">
            <X :size="20" />
          </button>
        </div>

        <div class="vc-choices">
          <button
            type="button"
            class="vc-choice-card"
            :class="{ selected: !videoCallPaid }"
            @click="videoCallPaid = false"
          >
            <CheckCircle2 v-if="!videoCallPaid" :size="20" />
            <Circle v-else :size="20" />
            <strong>免费视频</strong>
            <span>轻松面对面</span>
          </button>

          <button
            type="button"
            class="vc-choice-card"
            :class="{ selected: videoCallPaid, disabled: !videoCallCreatorApproved || videoCallCreatorLoading }"
            :disabled="!videoCallCreatorApproved || videoCallCreatorLoading"
            @click="videoCallPaid = true"
          >
            <CheckCircle2 v-if="videoCallPaid" :size="20" />
            <Circle v-else-if="videoCallCreatorApproved && !videoCallCreatorLoading" :size="20" />
            <Lock v-else :size="20" />
            <strong>付费视频</strong>
            <span>{{ videoCallCreatorApproved ? '按次收取金币' : '主播认证后开放' }}</span>
          </button>
        </div>

        <div v-if="videoCallPaid" class="vc-price-field">
          <label>本次价格（金币 / 次）</label>
          <div class="vc-price-input-wrap">
            <input
              :value="videoCallPrice"
              type="text"
              inputmode="numeric"
              placeholder="输入 1 - 1000000"
              @input="videoCallPrice = ($event.target as HTMLInputElement).value.replace(/\D/g, '').slice(0, 7)"
            />
            <span>金币</span>
          </div>
          <p v-if="videoCallPrice && !canStartVideoCall" class="vc-field-err">请输入 1 至 1000000 金币</p>
        </div>

        <div class="vc-info-box">
          <Info :size="17" class="vc-info-ic" />
          <p>
            {{
              videoCallPaid
                ? '对方同意并接通后收取一次，未接通不扣金币。'
                : '发起普通视频通话。若对方已设置收费，会先向你确认价格。'
            }}
          </p>
        </div>

        <p v-if="videoCallCreatorLoading" class="vc-loading-tip">正在确认主播认证…</p>
        <p v-if="videoCallError" class="vc-error-tip">{{ videoCallError }}</p>

        <div class="vc-actions">
          <button type="button" class="vc-cancel-btn qumi-press" @click="videoCallOptionsOpen = false">
            取消
          </button>
          <button
            type="button"
            class="vc-start-btn qumi-press"
            :disabled="!canStartVideoCall"
            @click="confirmStartVideoCall"
          >
            <Video :size="18" />
            <span>发起通话</span>
          </button>
        </div>
      </div>
    </div>

    <!-- 温馨提示弹窗（对齐 DirectConversationScreen.kt notice） -->
    <ModalDialog
      :open="Boolean(noticeText)"
      title="温馨提示"
      :message="noticeText || ''"
      :confirm-label="noticeNeedVerify ? '去认证' : '知道了'"
      :dismiss-label="noticeNeedVerify ? '取消' : null"
      @confirm="
        () => {
          const goVerify = noticeNeedVerify;
          noticeText = null;
          if (goVerify) router.push('/mine/creator');
        }
      "
      @dismiss="noticeText = null"
    />

    <!-- 私信礼物选择器 & 庆典 -->
    <GiftPickerSheet
      :open="giftPickerOpen"
      :gifts="gifts"
      :selected-id="selectedGiftId"
      :balance="session.wallet?.balance ?? null"
      :busy="giftSending"
      :demo="isDemo"
      appearance="dm"
      @select="(id) => (selectedGiftId = id)"
      @send="handleSendDmGift"
      @dismiss="giftPickerOpen = false"
      @recharge="
        giftPickerOpen = false;
        router.push('/mine/wallet');
      "
    />

    <GiftCelebration
      :gift="celebrationGift"
      :nonce="celebrationNonce"
      :sender-name="celebrationSender"
      :sender-avatar="session.user?.avatar || null"
    />

    <!-- 私密小视频发送设置（对齐 DmVideoSheet） -->
    <BottomSheet
      :open="videoModalOpen"
      :title="videoPaidMode ? '发送付费视频' : '发送免费视频'"
      :dismiss-enabled="!videoUploading"
      @dismiss="videoModalOpen = false"
    >
      <div class="v-form">
        <label>视频标题</label>
        <input v-model="videoTitle" type="text" maxlength="40" class="v-input" />
        <template v-if="videoPaidMode">
          <label>解锁价格（金币）</label>
          <input v-model="videoPrice" type="number" min="1" max="100000" class="v-input" />
        </template>
        <p class="v-meta">文件时长约 {{ videoDurationSec }} 秒，上限 12MB</p>
        <button
          type="button"
          class="v-send-btn qumi-press"
          :disabled="videoUploading"
          @click="handleSendDmVideo"
        >
          {{ videoUploading ? '正在上传并发送…' : '确认发送视频' }}
        </button>
      </div>
    </BottomSheet>

    <!-- 图片预览大图弹窗 -->
    <ModalDialog
      :open="Boolean(previewImageUrl)"
      title="图片预览"
      confirm-label="关闭"
      @confirm="previewImageUrl = null"
      @dismiss="previewImageUrl = null"
    >
      <img v-if="previewImageUrl" :src="previewImageUrl" alt="大图预览" class="lightbox-img" />
    </ModalDialog>
  </div>
</template>

<style scoped>
.direct-chat-page {
  height: 100dvh;
  background: #ffffff;
  display: flex;
  justify-content: center;
  overflow: hidden;
}

.chat-shell {
  width: 100%;
  max-width: 640px;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: #ffffff;
}

.chat-topbar {
  height: 64px;
  padding: 0 16px 0 6px;
  display: flex;
  align-items: center;
  flex-shrink: 0;
  background: #ffffff;
}

.back-btn {
  width: 42px;
  height: 42px;
  border-radius: 999px;
  background: transparent;
  color: #352c4b;
  display: grid;
  place-items: center;
}

.peer-avatar-box {
  position: relative;
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  cursor: pointer;
}

.online-dot {
  position: absolute;
  top: 0;
  right: 0;
  width: 11px;
  height: 11px;
  border-radius: 999px;
  background: #35c778;
  border: 2px solid #ffffff;
}

.peer-meta {
  flex: 1;
  min-width: 0;
  margin-left: 10px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  cursor: pointer;
}

.peer-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.peer-title-row strong {
  font-size: 18px;
  font-weight: 600;
  color: #30273e;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.online-chip {
  flex-shrink: 0;
  padding: 1px 5px;
  border-radius: 4px;
  background: #e8f8ee;
  color: #2ab56b;
  font-size: 10px;
  line-height: 12px;
}

.peer-sub {
  font-size: 11px;
  color: #9b86b6;
}

.demo-banner {
  padding: 7px 14px;
  background: #f5f0fd;
  color: #9b86b6;
  font-size: 11px;
}

.follow-reminder-bar {
  background: #7044d8;
  padding: 5px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: #ffffff;
  font-size: 12px;
}

.follow-pill {
  padding: 4px 13px;
  border-radius: 14px;
  background: #ffffff;
  color: #7044d8;
  font-size: 11px;
  font-weight: 600;
}

.warn-bar {
  background: #fff3f5;
  color: var(--live);
  padding: 8px 14px;
  font-size: 12px;
  display: flex;
  align-items: center;
  gap: 6px;
}

.pending-gift-bar {
  width: 100%;
  background: #f1ecff;
  color: #7044d8;
  padding: 8px 14px;
  font-size: 12px;
  font-weight: 600;
  text-align: center;
}

.messages-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
}

.messages-stack {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.history-more-btn {
  align-self: center;
  padding: 6px 14px;
  border-radius: 999px;
  background: #f5f3f8;
  color: #7044d8;
  font-size: 12px;
}

.empty-chat-hint {
  text-align: center;
  color: #a396b3;
  font-size: 13px;
  padding: 32px 0;
}

.msg-block {
  display: flex;
  flex-direction: column;
}

.msg-time {
  align-self: center;
  margin-bottom: 9px;
  color: #b4a9c2;
  font-size: 10px;
}

.msg-row {
  display: flex;
  align-items: flex-start;
  justify-content: flex-start;
}

.msg-row.mine {
  justify-content: flex-end;
}

.msg-side-avatar {
  flex-shrink: 0;
  cursor: pointer;
}

.msg-row:not(.mine) .msg-side-avatar {
  margin-right: 8px;
}

.msg-row.mine .msg-side-avatar {
  margin-left: 8px;
}

.bubble-col {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}

.bubble-col.mine {
  align-items: flex-end;
}

.bubble {
  max-width: 245px;
  border-radius: 14px;
  padding: 12px;
  background: #f5f3f8;
  color: #42384f;
  word-break: break-word;
}

.bubble.mine {
  background: #7044d8;
  color: #ffffff;
}

.txt-msg {
  margin: 0;
  font-size: 14px;
  line-height: 1.45;
  white-space: pre-wrap;
}

.img-msg {
  max-width: 190px;
  max-height: 190px;
  border-radius: 10px;
  display: block;
  object-fit: cover;
  cursor: pointer;
}

.dm-gift-bubble {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  cursor: pointer;
}

.gift-line {
  font-size: 13px;
  font-weight: 600;
}

.gift-coins {
  font-size: 12px;
  opacity: 0.88;
}

.receipt-link {
  margin-top: 2px;
  padding: 3px 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.18);
  color: inherit;
  font-size: 11px;
  font-weight: 600;
}

.dm-video-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 175px;
}

.dm-v-tag {
  font-size: 11px;
  opacity: 0.85;
}

.dm-v-title {
  font-size: 14px;
  font-weight: 600;
}

.dm-v-meta {
  font-size: 11px;
  opacity: 0.8;
}

.dm-v-player {
  margin-top: 6px;
  border-radius: 10px;
  overflow: hidden;
  background: #000000;
  max-height: 220px;
}

.unlock-v-btn {
  margin-top: 6px;
  height: 32px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.22);
  color: inherit;
  font-size: 12px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 0 12px;
}

.other-msg {
  font-size: 13px;
  opacity: 0.85;
}

.delivery-state {
  margin-top: 4px;
  font-size: 10px;
  color: #b5a9c1;
}

.reconnect-strip {
  width: 100%;
  padding: 6px;
  background: transparent;
  color: #7044d8;
  font-size: 12px;
  text-align: center;
}

.chat-composer {
  background: #ffffff;
  padding-bottom: var(--safe-bottom);
  flex-shrink: 0;
}

.composer-input-row {
  padding: 6px 14px 0;
  display: flex;
  align-items: center;
  gap: 8px;
}

.pill-input {
  flex: 1;
  min-height: 44px;
  border-radius: 22px;
  border: none;
  background: #f5f3f8;
  padding: 10px 14px;
  font-size: 15px;
  color: #42384f;
  outline: none;
}

.pill-input::placeholder {
  color: #b0a3c0;
}

.send-pill-btn {
  height: 37px;
  padding: 0 14px;
  border-radius: 10px;
  background: #7044d8;
  color: #ffffff;
  font-size: 13px;
  font-weight: 600;
  flex-shrink: 0;
}

.send-pill-btn:disabled {
  opacity: 0.45;
}

.composer-tools-row {
  height: 52px;
  padding: 0 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.tool-circle {
  width: 38px;
  height: 38px;
  border-radius: 999px;
  display: grid;
  place-items: center;
}

.tool-circle.voice {
  background: #efeaff;
  color: #6347e9;
}

.tool-circle.video {
  background: #e9f0ff;
  color: #3b6be8;
}

.tool-circle.neutral {
  background: #f4f2f9;
  color: #6f628d;
}

.tool-gift-btn {
  width: 38px;
  height: 38px;
  border-radius: 999px;
  padding: 0;
  background: #ffeef1;
  display: grid;
  place-items: center;
}

.tool-gift-btn img {
  width: 24px;
  height: 24px;
  object-fit: contain;
}

.hidden-file {
  display: none;
}

.expand-panel {
  max-height: 250px;
  overflow-y: auto;
  padding: 8px 16px 14px;
}

.sticker-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
}

.sticker-cell {
  width: 44px;
  height: 44px;
  border-radius: 10px;
  background: #f8f6ff;
  display: grid;
  place-items: center;
  padding: 4px;
}

.sticker-cell img {
  width: 32px;
  height: 32px;
  object-fit: contain;
}

.emoji-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 4px;
}

.emoji-cell {
  height: 42px;
  border-radius: 9px;
  background: #f8f6ff;
  font-size: 24px;
  display: grid;
  place-items: center;
}

.media-actions-row {
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 14px 24px;
}

.media-tile {
  width: 56px;
  background: transparent;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.media-tile-box {
  width: 56px;
  height: 56px;
  border-radius: 16px;
  background: #f5f4f8;
  display: grid;
  place-items: center;
}

.media-tile-box.green {
  color: #35c866;
}

.media-tile-box.indigo {
  color: #6374ef;
}

.media-tile-label {
  font-size: 12px;
  color: #96919f;
}

.video-choice-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 24px;
}

.video-type-btn {
  height: 38px;
  padding: 0 16px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.video-type-btn.outline {
  border: 1px solid var(--line);
  background: #ffffff;
  color: var(--ink);
}

.video-type-btn.primary {
  background: #7044d8;
  color: #ffffff;
}

/* 视频通话选项弹窗样式（对齐 DirectVideoCallOptions.kt） */
.vc-dialog-mask {
  position: fixed;
  inset: 0;
  z-index: 900;
  background: rgba(15, 13, 24, 0.52);
  display: grid;
  place-items: center;
  padding: 16px 24px;
}

.vc-dialog-card {
  width: 100%;
  max-width: 360px;
  border-radius: 26px;
  background: #ffffff;
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.vc-head {
  display: flex;
  align-items: center;
}

.vc-head-icon {
  width: 46px;
  height: 46px;
  border-radius: 15px;
  background: var(--accent-soft);
  color: var(--accent);
  display: grid;
  place-items: center;
  flex-shrink: 0;
}

.vc-head-copy {
  flex: 1;
  margin-left: 12px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.vc-head-copy strong {
  font-size: 20px;
  font-weight: 700;
  color: var(--ink);
}

.vc-head-copy span {
  font-size: 12px;
  color: var(--muted);
}

.vc-close-btn {
  width: 32px;
  height: 32px;
  border-radius: 999px;
  background: transparent;
  color: var(--muted);
  display: grid;
  place-items: center;
}

.vc-choices {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}

.vc-choice-card {
  border-radius: 15px;
  background: #f6f6f9;
  color: var(--muted);
  padding: 13px;
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.vc-choice-card.selected {
  background: var(--accent-soft);
  color: var(--accent);
}

.vc-choice-card.disabled {
  color: #aaa5b5;
  cursor: not-allowed;
}

.vc-choice-card strong {
  font-size: 14px;
  font-weight: 600;
}

.vc-choice-card span {
  font-size: 10px;
  color: #aaa5b5;
}

.vc-choice-card.selected span {
  color: var(--accent);
}

.vc-price-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.vc-price-field label {
  font-size: 12px;
  color: var(--muted);
}

.vc-price-input-wrap {
  height: 44px;
  border-radius: 12px;
  border: 1px solid var(--line);
  padding: 0 12px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.vc-price-input-wrap input {
  flex: 1;
  border: none;
  outline: none;
  font-size: 14px;
}

.vc-price-input-wrap span {
  font-size: 12px;
  color: var(--muted);
}

.vc-field-err {
  margin: 0;
  font-size: 11px;
  color: var(--live);
}

.vc-info-box {
  border-radius: 13px;
  background: #f7f5fb;
  padding: 12px;
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.vc-info-ic {
  color: var(--accent);
  flex-shrink: 0;
  margin-top: 1px;
}

.vc-info-box p {
  margin: 0;
  font-size: 12px;
  line-height: 19px;
  color: var(--muted);
}

.vc-loading-tip {
  margin: 0;
  font-size: 11px;
  color: var(--muted);
}

.vc-error-tip {
  margin: 0;
  font-size: 12px;
  color: var(--live);
}

.vc-actions {
  display: flex;
  gap: 10px;
}

.vc-cancel-btn {
  flex: 0.8;
  height: 46px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: #ffffff;
  color: var(--muted);
  font-size: 14px;
}

.vc-start-btn {
  flex: 1.2;
  height: 46px;
  border-radius: 999px;
  background: var(--accent);
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

.vc-start-btn:disabled {
  opacity: 0.45;
}

.v-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.v-form label {
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
}

.v-input {
  height: 42px;
  border-radius: 10px;
  border: 1px solid var(--line);
  padding: 0 12px;
  font-size: 14px;
  outline: none;
}

.v-meta {
  margin: 0;
  font-size: 12px;
  color: var(--subtle);
}

.v-send-btn {
  height: 44px;
  border-radius: 999px;
  background: var(--accent);
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
}

.lightbox-img {
  width: 100%;
  max-height: 68vh;
  object-fit: contain;
  border-radius: 12px;
}
</style>
