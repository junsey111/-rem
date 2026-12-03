import { newUuidV4 } from '@/api/client';
import type { Gift, PendingGift } from '@/types/platform';

/** 构建包含 UUID v4 幂等单号的送礼草稿 */
export function createPendingGift(
  creatorId: number,
  liveId: number,
  gift: Gift,
  matchId: number | null,
  hostName: string,
): PendingGift {
  const payloadObj: Record<string, unknown> = {
    request_id: newUuidV4(),
    creator_id: creatorId,
    live_session_id: liveId,
    gift_id: gift.id,
    quantity: 1,
  };
  if (matchId !== null && matchId > 0) {
    payloadObj.match_id = matchId;
  }
  return {
    payload: JSON.stringify(payloadObj),
    giftName: gift.name,
    coins: gift.coinPrice,
    hostName,
  };
}

/** 持久化当前待核实送礼意图，断网重连后先查订单状态再决定是否清除 */
export class GiftOutbox {
  private readonly key: string;

  constructor(userId: number) {
    this.key = `xianchang:gift_outbox:${userId}`;
  }

  load(): PendingGift | null {
    const raw = localStorage.getItem(this.key);
    if (!raw) return null;
    try {
      const data = JSON.parse(raw) as Partial<PendingGift>;
      if (!data.payload || !data.giftName) return null;
      return {
        payload: data.payload,
        giftName: data.giftName,
        coins: Number(data.coins || 0),
        hostName: String(data.hostName || ''),
      };
    } catch {
      return null;
    }
  }

  save(gift: PendingGift) {
    if (this.load() !== null) {
      throw new Error('请先核实上一笔送礼');
    }
    localStorage.setItem(this.key, JSON.stringify(gift));
  }

  clear() {
    localStorage.removeItem(this.key);
  }
}
