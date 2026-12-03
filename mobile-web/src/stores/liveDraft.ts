import { ref } from 'vue';
import type { BilldRoom } from '@/types/platform';

/** 主播开播草稿，在开播设置页与直播间内共享房间配置与美颜状态 */
export interface HostLiveDraft {
  liveSessionId: string;
  title: string;
  roomType: BilldRoom['roomType'];
  welcomeText: string;
  announcementText: string;
  backgroundId: number;
  unlockPriceCoins: number;
  coverPath: string | null;
  beautyEnabled: boolean;
}

const activeDraft = ref<HostLiveDraft | null>(null);

export function setHostLiveDraft(draft: HostLiveDraft) {
  activeDraft.value = { ...draft };
}

export function getHostLiveDraft(roomId?: string): HostLiveDraft | null {
  if (!activeDraft.value) return null;
  if (roomId && activeDraft.value.liveSessionId !== roomId) return null;
  return activeDraft.value;
}

export function clearHostLiveDraft(roomId?: string) {
  if (!activeDraft.value) return;
  if (!roomId || activeDraft.value.liveSessionId === roomId) {
    activeDraft.value = null;
  }
}
