import type {
  BilldRoom,
  Gift,
  GiftCategory,
  GiftEffectType,
  RoomGiftBroadcast,
  WatchAccess,
  WatchStatus,
} from '@/types/platform';

const giftRequestIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const giftIdPattern = /^[A-Za-z0-9_-]{1,32}$/;
const md5Pattern = /^[0-9a-f]{32}$/;
const roomIdPattern = /^[1-9][0-9]{0,15}$/;
const coverPathPattern = /^\/live\/covers\/[1-9][0-9]{0,9}$/;

/** 严格解析 Billd /live/list 返回目录行，确保房间身份与主播归属一致 */
export function parseLiveDirectory(data: Record<string, unknown>): BilldRoom[] {
  const rows = Array.isArray(data.rows) ? data.rows : [];
  const rooms: BilldRoom[] = [];
  const seenRoomIds = new Set<string>();

  for (const item of rows) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    let details: Record<string, unknown> | null = null;
    if (row.data && typeof row.data === 'object' && !Array.isArray(row.data)) {
      details = row.data as Record<string, unknown>;
    } else if (typeof row.data === 'string') {
      try {
        const parsed = JSON.parse(row.data);
        if (parsed && typeof parsed === 'object') details = parsed as Record<string, unknown>;
      } catch {
        continue;
      }
    }
    if (!details) continue;

    const roomId = String(row.roomId || '');
    const nestedRoomId = String(details.roomId || '');
    if (!roomIdPattern.test(roomId) || nestedRoomId !== roomId) continue;
    if (seenRoomIds.has(roomId)) continue;

    const owner = details.data && typeof details.data === 'object' ? (details.data as Record<string, unknown>) : null;
    const creatorId = Number(owner?.userId ?? 0);
    if (!Number.isSafeInteger(creatorId) || creatorId <= 0) continue;

    seenRoomIds.add(roomId);
    const rawCover = typeof row.cover_path === 'string' ? row.cover_path : '';
    const rawRoomType = String(details.roomType || 'SINGLE');
    const roomType =
      rawRoomType === 'MULTI' || rawRoomType === 'VOICE' || rawRoomType === 'SINGLE'
        ? rawRoomType
        : 'SINGLE';
    const rawBg = Number(details.backgroundId ?? 0);
    const backgroundId = Number.isFinite(rawBg) ? Math.min(3, Math.max(0, Math.trunc(rawBg))) : 0;

    rooms.push({
      roomId,
      title: String(details.roomName || '').trim() || '主播正在直播',
      host: String(owner?.username || '').trim() || '未设置昵称',
      creatorId,
      coverPath: coverPathPattern.test(rawCover) ? rawCover : null,
      roomType,
      welcomeText: String(details.welcomeText || '').slice(0, 120),
      backgroundId,
      announcementText: String(details.announcementText || '').slice(0, 300),
    });
  }

  return rooms;
}

export function normalizeEffectType(raw?: unknown): GiftEffectType {
  const val = typeof raw === 'string' ? raw.trim() : '';
  if (val === 'yyeva' || val === 'svga' || val === 'lottie') return val;
  return 'none';
}

export function normalizeCategory(raw?: unknown): GiftCategory {
  const val = typeof raw === 'string' ? raw.trim() : '';
  if (val === 'heart' || val === 'party' || val === 'premium' || val === 'recommend') {
    return val;
  }
  return 'recommend';
}

export function normalizeEffectMd5(raw?: unknown): string {
  const val = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return md5Pattern.test(val) ? val : '';
}

/** 解析礼物目录行 */
export function parseGiftRow(row: Record<string, unknown>): Gift {
  return {
    id: String(row.gift_id || ''),
    name: String(row.display_name || ''),
    coinPrice: Number(row.coin_price || 0),
    diamonds: Number(row.diamond_reward || 0),
    effectType: normalizeEffectType(row.effect_type),
    effectUrl: typeof row.effect_url === 'string' ? row.effect_url.trim().slice(0, 512) : '',
    effectVideoMode: typeof row.effect_video_mode === 'string' ? row.effect_video_mode.trim().slice(0, 64) : '',
    effectMd5: normalizeEffectMd5(row.effect_md5),
    iconUrl: typeof row.icon_url === 'string' ? row.icon_url.trim().slice(0, 512) : '',
    category: normalizeCategory(row.category),
  };
}

/** 解析并严格校验房间礼物 Socket.IO 广播 */
export function parseRoomGiftBroadcast(
  data: unknown,
  expectedRoomId: string,
): RoomGiftBroadcast | null {
  if (!data || typeof data !== 'object') return null;
  const obj = data as Record<string, unknown>;
  const roomId = String(obj.roomId || '');
  if (roomId !== expectedRoomId || !roomIdPattern.test(roomId)) return null;
  const requestId = String(obj.request_id || '').trim().toLowerCase();
  if (!giftRequestIdPattern.test(requestId)) return null;
  const giftId = String(obj.gift_id || '');
  if (!giftIdPattern.test(giftId)) return null;
  const viewerId = Number(obj.viewer_id || 0);
  if (!Number.isSafeInteger(viewerId) || viewerId <= 0) return null;
  const quantity = Number(obj.quantity || 0);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) return null;
  return { roomId, requestId, giftId, viewerId, quantity };
}

/** 校验并解析观看付费状态快照（与 WatchAccess.kt 完全对齐） */
export function parseWatchAccess(data: Record<string, unknown>): WatchAccess {
  const rawStatus = String(data.status || '');
  const validStatuses: WatchStatus[] = ['PREVIEW', 'LOCKED', 'UNLOCKED', 'FREE'];
  if (!validStatuses.includes(rawStatus as WatchStatus)) {
    throw new Error(rawStatus ? '付费观看状态无效' : '付费观看状态不完整');
  }
  const status = rawStatus as WatchStatus;

  if (
    data.free_preview_seconds === undefined ||
    data.watched_unpaid_seconds === undefined ||
    data.seconds_remaining === undefined ||
    typeof data.unlocked !== 'boolean'
  ) {
    throw new Error('付费观看状态不完整');
  }

  const freePreviewSeconds = Number(data.free_preview_seconds);
  const watchedUnpaidSeconds = Number(data.watched_unpaid_seconds);
  const secondsRemaining = Number(data.seconds_remaining);
  const unlocked = data.unlocked;
  const unlockPriceCoins =
    data.unlock_price_coins === undefined || data.unlock_price_coins === null
      ? null
      : Number(data.unlock_price_coins);

  if (freePreviewSeconds < 0 || watchedUnpaidSeconds < 0 || secondsRemaining < 0) {
    throw new Error('付费观看状态无效');
  }
  if (unlockPriceCoins !== null && unlockPriceCoins < 0) {
    throw new Error('付费观看价格无效');
  }
  if (status === 'UNLOCKED' && !unlocked) {
    throw new Error('付费观看状态不一致');
  }
  if ((status === 'PREVIEW' || status === 'LOCKED') && unlocked) {
    throw new Error('付费观看状态不一致');
  }
  if (status === 'PREVIEW' && secondsRemaining > freePreviewSeconds) {
    throw new Error('付费观看状态不一致');
  }

  return {
    freePreviewSeconds,
    watchedUnpaidSeconds,
    secondsRemaining,
    unlocked,
    unlockPriceCoins,
    status,
  };
}
