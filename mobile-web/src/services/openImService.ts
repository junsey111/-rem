import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import {
  CbEvents,
  getSDK,
  MessageType,
  OnlineState,
  SessionType,
  type ApiService,
  type ConversationItem,
  type MessageItem,
  type PicBaseInfo,
  type UserOnlineState,
} from '@openim/client-sdk';
import { newUuidV4 } from '@/api/client';
import { platformApi } from '@/api/platform';
import { useSessionStore } from '@/stores/session';

export type ParsedDmBody =
  | { kind: 'text'; text: string }
  | { kind: 'image'; url: string | null }
  | {
      kind: 'gift';
      requestId: string;
      giftOrderId: string;
      giftId: string;
      giftName: string;
      quantity: number;
      chargedCoins: number;
    }
  | {
      kind: 'video';
      videoId: string;
      title: string;
      priceCoins: number;
      durationSec: number;
      paywalled: boolean;
    }
  | { kind: 'other'; label: string };

const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** 解析自定义 JSON 消息（对齐 Android DmMessages.kt v=1 协议） */
export function parseCustomDmData(raw?: string | null): ParsedDmBody {
  if (!raw) return { kind: 'other', label: '[非文字消息]' };
  try {
    const json = JSON.parse(raw) as Record<string, unknown>;
    if (Number(json.v) !== 1) return { kind: 'other', label: '[暂不支持的消息]' };
    if (json.kind === 'dm_gift') {
      const requestId = String(json.request_id || '');
      const giftOrderId = String(json.gift_order_id || '');
      const giftId = String(json.gift_id || '');
      const giftName = String(json.gift_name || '');
      const quantity = Number(json.quantity || 0);
      const chargedCoins = Number(json.charged_coins);
      if (
        !UUID_V4_RE.test(requestId) ||
        !giftOrderId ||
        !giftId ||
        !giftName ||
        quantity < 1 ||
        quantity > 99 ||
        json.status !== 'ACCEPTED' ||
        !Number.isFinite(chargedCoins)
      ) {
        return { kind: 'other', label: '[礼物消息不完整]' };
      }
      return {
        kind: 'gift',
        requestId,
        giftOrderId,
        giftId,
        giftName,
        quantity,
        chargedCoins,
      };
    }
    if (json.kind === 'dm_video') {
      const videoId = String(json.video_id || '');
      const title = String(json.title || '');
      const durationSec = Number(json.duration_sec || 0);
      const priceCoins = Number(json.price_coins);
      if (
        !UUID_V4_RE.test(videoId) ||
        !title ||
        durationSec < 1 ||
        durationSec > 600 ||
        !Number.isFinite(priceCoins) ||
        priceCoins < 0
      ) {
        return { kind: 'other', label: '[视频消息不完整]' };
      }
      return {
        kind: 'video',
        videoId,
        title,
        priceCoins,
        durationSec,
        paywalled: priceCoins > 0,
      };
    }
    if (json.kind === 'dm_call' || json.kind === 'call') {
      const text = String(json.label || json.description || '语音/视频通话记录');
      return { kind: 'text', text };
    }
    return { kind: 'other', label: String(json.description || '[非文字消息]') };
  } catch {
    return { kind: 'other', label: '[非文字消息]' };
  }
}

/** 解析单条 OpenIM SDK 消息正文 */
export function parseOpenImMessageBody(msg: MessageItem): ParsedDmBody {
  if (msg.contentType === MessageType.TextMessage) {
    return { kind: 'text', text: msg.textElem?.content || msg.content || '' };
  }
  if (msg.contentType === MessageType.PictureMessage) {
    const pic = msg.pictureElem;
    const url =
      pic?.sourcePicture?.url || pic?.bigPicture?.url || pic?.snapshotPicture?.url || null;
    return { kind: 'image', url };
  }
  if (msg.contentType === MessageType.CustomMessage) {
    return parseCustomDmData(msg.customElem?.data);
  }
  if (msg.customElem?.description) {
    return { kind: 'other', label: msg.customElem.description };
  }
  return { kind: 'other', label: msg.content || '[非文字消息]' };
}

/** 从会话列表 latestMsg 字符串生成预览文案 */
export function previewConversationLatestMsg(latest: string): string {
  const trimmed = (latest || '').trim();
  if (!trimmed) return '暂无新消息';
  try {
    const parsed = JSON.parse(trimmed) as MessageItem;
    if (!parsed || (!parsed.contentType && !parsed.textElem && !parsed.customElem)) {
      return trimmed;
    }
    const body = parseOpenImMessageBody(parsed);
    if (body.kind === 'text') return body.text || '[空消息]';
    if (body.kind === 'image') return '[图片]';
    if (body.kind === 'gift') return `[礼物] ${body.giftName} × ${body.quantity}`;
    if (body.kind === 'video') {
      return body.paywalled ? `[付费视频] ${body.title}` : `[视频] ${body.title}`;
    }
    return body.label;
  } catch {
    return trimmed;
  }
}

function readImageDimensions(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth || 720, height: img.naturalHeight || 720 });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ width: 720, height: 720 });
    };
    img.src = url;
  });
}

function conversationIdForSingle(selfId: string, peerId: string): string {
  return ['si', selfId, peerId].sort().join('_');
}

/**
 * OpenIM 网页实时通讯服务状态池：管理长连接、会话列表、实时消息接收与在线状态订阅。
 */
export const useOpenImStore = defineStore('openim', () => {
  const session = useSessionStore();

  const status = ref<'idle' | 'connecting' | 'ready' | 'error'>('idle');
  const errorText = ref<string | null>(null);
  const imUserId = ref('');
  const supportContact = ref<{ userId: string; name: string }>({ userId: '', name: '官方客服' });
  const conversations = ref<ConversationItem[]>([]);
  const messagesByConv = ref<Record<string, MessageItem[]>>({});
  const totalUnread = ref(0);
  const onlineMap = ref<Record<string, boolean>>({});

  let sdkInstance: ApiService | null = null;
  let listenersBound = false;
  let connectPromise: Promise<boolean> | null = null;
  // 服务端未启动 OpenIM 时避免多页面切换短时间重复触发 503
  let lastFailedAt = 0;
  const AUTO_RETRY_COOLDOWN_MS = 30_000;

  const sortedConversations = computed(() =>
    [...conversations.value].sort((a, b) => (b.latestMsgSendTime || 0) - (a.latestMsgSendTime || 0)),
  );

  function ensureSdk(): ApiService {
    if (!sdkInstance) {
      sdkInstance = getSDK();
    }
    if (!listenersBound && sdkInstance) {
      listenersBound = true;
      const sdk = sdkInstance;

      sdk.on(CbEvents.OnConnectSuccess, () => {
        status.value = 'ready';
        errorText.value = null;
      });
      sdk.on(CbEvents.OnConnectFailed, (ev) => {
        status.value = 'error';
        errorText.value = ev.errMsg || '私信服务连接失败';
      });
      sdk.on(CbEvents.OnUserTokenExpired, () => {
        status.value = 'error';
        errorText.value = '即时通讯凭证已过期，请重新连接';
      });
      sdk.on(CbEvents.OnKickedOffline, () => {
        status.value = 'error';
        errorText.value = '私信账号已在其他设备登录';
      });
      sdk.on(CbEvents.OnSyncServerFinish, () => {
        void refreshConversations();
      });
      sdk.on(CbEvents.OnTotalUnreadMessageCountChanged, (ev) => {
        if (typeof ev.data === 'number') {
          totalUnread.value = ev.data;
        }
      });
      sdk.on(CbEvents.OnConversationChanged, (ev) => {
        mergeConversations(ev.data || []);
      });
      sdk.on(CbEvents.OnNewConversation, (ev) => {
        mergeConversations(ev.data || []);
      });
      sdk.on(CbEvents.OnRecvNewMessage, (ev) => {
        if (ev.data) appendIncomingMessage(ev.data);
      });
      sdk.on(CbEvents.OnRecvNewMessages, (ev) => {
        for (const msg of ev.data || []) {
          appendIncomingMessage(msg);
        }
      });
      sdk.on(CbEvents.OnUserStatusChanged, (ev) => {
        const st = ev.data as UserOnlineState | undefined;
        if (st?.userID) {
          onlineMap.value = {
            ...onlineMap.value,
            [st.userID]: st.status === OnlineState.Online,
          };
        }
      });
    }
    return sdkInstance;
  }

  function mergeConversations(incoming: ConversationItem[]) {
    if (!incoming.length) return;
    const map = new Map<string, ConversationItem>();
    for (const c of conversations.value) map.set(c.conversationID, c);
    for (const c of incoming) map.set(c.conversationID, c);
    conversations.value = Array.from(map.values());
    recalcUnread();
  }

  function recalcUnread() {
    totalUnread.value = conversations.value.reduce((acc, c) => acc + (c.unreadCount || 0), 0);
  }

  function resolveMessageConvId(msg: MessageItem): string {
    const peer = msg.sendID === imUserId.value ? msg.recvID : msg.sendID;
    const matched = conversations.value.find((c) => c.userID === peer);
    return matched?.conversationID || conversationIdForSingle(imUserId.value, peer);
  }

  function appendIncomingMessage(msg: MessageItem) {
    const convId = resolveMessageConvId(msg);
    const list = messagesByConv.value[convId] || [];
    if (list.some((m) => m.clientMsgID === msg.clientMsgID && m.clientMsgID)) return;
    messagesByConv.value = {
      ...messagesByConv.value,
      [convId]: [...list, msg],
    };
  }

  async function refreshConversations() {
    if (status.value !== 'ready' || !sdkInstance) return;
    try {
      const [listRes, unreadRes] = await Promise.all([
        sdkInstance.getConversationListSplit({ offset: 0, count: 100 }),
        sdkInstance.getTotalUnreadMsgCount().catch(() => null),
      ]);
      conversations.value = Array.isArray(listRes.data) ? listRes.data : [];
      if (unreadRes && typeof unreadRes.data === 'number') {
        totalUnread.value = unreadRes.data;
      } else {
        recalcUnread();
      }
      const userIds = conversations.value
        .map((c) => c.userID)
        .filter((id) => Boolean(id));
      if (userIds.length > 0) {
        void subscribeOnline(userIds.slice(0, 50));
      }
    } catch {
      // 忽略拉取会话瞬时异常
    }
  }

  async function subscribeOnline(userIds: string[]) {
    if (status.value !== 'ready' || !sdkInstance || userIds.length === 0) return;
    try {
      const res = await sdkInstance.subscribeUsersStatus(userIds);
      const next = { ...onlineMap.value };
      for (const item of res.data || []) {
        next[item.userID] = item.status === OnlineState.Online;
      }
      onlineMap.value = next;
    } catch {
      // 某些服务端配置未启用在线订阅时静默降级
    }
  }

  async function connect(force = false): Promise<boolean> {
    if (!session.token) return false;
    if (status.value === 'ready' && !force) return true;
    if (connectPromise && !force) return connectPromise;
    if (!force && status.value === 'error' && Date.now() - lastFailedAt < AUTO_RETRY_COOLDOWN_MS) {
      return false;
    }

    connectPromise = (async () => {
      status.value = 'connecting';
      errorText.value = null;
      try {
        const creds = await platformApi.openImSession(session.token);
        imUserId.value = creds.userId;
        if (creds.supportUserId) {
          supportContact.value = {
            userId: creds.supportUserId,
            name: creds.supportUsername,
          };
        }
        const sdk = ensureSdk();
        await sdk.login({
          userID: creds.userId,
          token: creds.token,
          wsAddr: creds.wsUrl,
          apiAddr: creds.apiUrl,
          platformID: creds.platformId || 1,
        });
        lastFailedAt = 0;
        status.value = 'ready';
        await refreshConversations();
        return true;
      } catch (err) {
        lastFailedAt = Date.now();
        status.value = 'error';
        errorText.value = err instanceof Error ? err.message : '私信长连接建立失败';
        return false;
      } finally {
        connectPromise = null;
      }
    })();

    return connectPromise;
  }

  async function disconnect() {
    lastFailedAt = 0;
    if (sdkInstance) {
      try {
        await sdkInstance.logout();
      } catch {
        // 忽略退出异常
      }
    }
    status.value = 'idle';
    errorText.value = null;
    imUserId.value = '';
    conversations.value = [];
    messagesByConv.value = {};
    totalUnread.value = 0;
    onlineMap.value = {};
  }

  async function ensureSingleConversation(peerId: string): Promise<ConversationItem | null> {
    const ok = await connect();
    if (!ok || !sdkInstance) return null;
    try {
      const res = await sdkInstance.getOneConversation({
        sourceID: peerId,
        sessionType: SessionType.Single,
      });
      if (res.data) {
        mergeConversations([res.data]);
        return res.data;
      }
      return null;
    } catch {
      return null;
    }
  }

  async function loadHistory(conversationID: string, startClientMsgID = ''): Promise<boolean> {
    const ok = await connect();
    if (!ok || !sdkInstance) return false;
    const res = await sdkInstance.getAdvancedHistoryMessageList({
      conversationID,
      startClientMsgID,
      count: 30,
    });
    const list = res.data?.messageList || [];
    const existing = startClientMsgID ? messagesByConv.value[conversationID] || [] : [];
    const mergedMap = new Map<string, MessageItem>();
    for (const m of [...list, ...existing]) {
      mergedMap.set(m.clientMsgID || m.serverMsgID, m);
    }
    const sorted = Array.from(mergedMap.values()).sort(
      (a, b) => (a.sendTime || a.createTime) - (b.sendTime || b.createTime),
    );
    messagesByConv.value = {
      ...messagesByConv.value,
      [conversationID]: sorted,
    };
    return !res.data?.isEnd && list.length >= 30;
  }

  async function sendText(peerId: string, conversationID: string, text: string) {
    const ok = await connect();
    if (!ok || !sdkInstance) throw new Error('私信连接未就绪');
    const created = await sdkInstance.createTextMessage(text);
    const sent = await sdkInstance.sendMessage({
      recvID: peerId,
      groupID: '',
      message: created.data,
    });
    const msg = sent.data || created.data;
    appendIncomingMessageToConv(conversationID, msg);
  }

  async function sendImage(peerId: string, conversationID: string, file: File) {
    const ok = await connect();
    if (!ok || !sdkInstance) throw new Error('私信连接未就绪');
    const dims = await readImageDimensions(file);
    const ext = file.name.split('.').pop() || 'jpg';
    const picInfo: PicBaseInfo = {
      uuid: newUuidV4(),
      type: ext,
      size: file.size,
      width: dims.width,
      height: dims.height,
      url: '',
    };
    const created = await sdkInstance.createImageMessageByFile({
      sourcePath: '',
      sourcePicture: picInfo,
      bigPicture: picInfo,
      snapshotPicture: picInfo,
      file,
    });
    const sent = await sdkInstance.sendMessage({
      recvID: peerId,
      groupID: '',
      message: created.data,
    });
    const msg = sent.data || created.data;
    appendIncomingMessageToConv(conversationID, msg);
  }

  async function sendCustom(
    peerId: string,
    conversationID: string,
    data: string,
    extension: string,
    description: string,
  ) {
    const ok = await connect();
    if (!ok || !sdkInstance) throw new Error('私信连接未就绪');
    const created = await sdkInstance.createCustomMessage({ data, extension, description });
    const sent = await sdkInstance.sendMessage({
      recvID: peerId,
      groupID: '',
      message: created.data,
    });
    const msg = sent.data || created.data;
    appendIncomingMessageToConv(conversationID, msg);
  }

  function appendIncomingMessageToConv(conversationID: string, msg: MessageItem) {
    const list = messagesByConv.value[conversationID] || [];
    if (list.some((m) => m.clientMsgID && m.clientMsgID === msg.clientMsgID)) return;
    messagesByConv.value = {
      ...messagesByConv.value,
      [conversationID]: [...list, msg],
    };
  }

  async function markRead(conversationID: string) {
    if (status.value !== 'ready' || !sdkInstance) return;
    try {
      await sdkInstance.markConversationMessageAsRead(conversationID);
      conversations.value = conversations.value.map((c) =>
        c.conversationID === conversationID ? { ...c, unreadCount: 0 } : c,
      );
      recalcUnread();
    } catch {
      // 忽略已读上报失败
    }
  }

  async function deleteConversation(conversationID: string) {
    if (status.value !== 'ready' || !sdkInstance) return;
    await sdkInstance.deleteConversationAndDeleteAllMsg(conversationID);
    conversations.value = conversations.value.filter((c) => c.conversationID !== conversationID);
    const nextMsgs = { ...messagesByConv.value };
    delete nextMsgs[conversationID];
    messagesByConv.value = nextMsgs;
    recalcUnread();
  }

  return {
    status,
    errorText,
    imUserId,
    supportContact,
    conversations,
    sortedConversations,
    messagesByConv,
    totalUnread,
    onlineMap,
    connect,
    disconnect,
    refreshConversations,
    subscribeOnline,
    ensureSingleConversation,
    loadHistory,
    sendText,
    sendImage,
    sendCustom,
    markRead,
    deleteConversation,
  };
});
