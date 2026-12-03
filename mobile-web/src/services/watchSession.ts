import { newUuidV4 } from '@/api/client';
import type { HeartbeatBatch, WatchAccess, WatchPhase } from '@/types/platform';

export function watchPhaseAllowsPlayback(phase: WatchPhase): boolean {
  return phase === 'PREVIEW' || phase === 'OPEN';
}

/** 幂等试看心跳累计器：未收到服务端确认前保持原 requestId 与增量秒数，避免重试重复扣时长 */
class PreviewHeartbeat {
  private pendingId: string | null = null;
  private pendingDelta = 0;
  private inFlight: HeartbeatBatch | null = null;

  add(seconds: number) {
    if (seconds <= 0) return;
    this.pendingDelta += seconds;
    if (!this.pendingId) this.pendingId = newUuidV4();
  }

  current(): HeartbeatBatch | null {
    return this.inFlight;
  }

  pollNew(force: boolean, flushAt = 5): HeartbeatBatch | null {
    if (this.inFlight || this.pendingDelta <= 0 || !this.pendingId) return null;
    if (!force && this.pendingDelta < flushAt) return null;
    this.inFlight = {
      requestId: this.pendingId,
      deltaSeconds: Math.min(30, this.pendingDelta),
    };
    return this.inFlight;
  }

  acknowledge(batch: HeartbeatBatch) {
    if (!this.inFlight || this.inFlight.requestId !== batch.requestId) {
      throw new Error('心跳单号不一致');
    }
    this.pendingDelta -= batch.deltaSeconds;
    this.inFlight = null;
    this.pendingId = this.pendingDelta === 0 ? null : newUuidV4();
  }

  hasUnsent(): boolean {
    return this.pendingDelta > 0;
  }

  reset() {
    this.pendingId = null;
    this.pendingDelta = 0;
    this.inFlight = null;
  }
}

/** 单个观众在直播间内的付费试看状态机 */
export class WatchSession {
  private readonly heartbeats = new PreviewHeartbeat();
  access: WatchAccess | null = null;
  shownRemaining = 0;
  phase: WatchPhase = 'CHECKING';

  onUnavailable() {
    this.phase = 'UNAVAILABLE';
    this.access = null;
    this.shownRemaining = 0;
    this.heartbeats.reset();
  }

  resetToChecking() {
    this.phase = 'CHECKING';
    this.heartbeats.reset();
  }

  onAccess(next: WatchAccess) {
    this.access = next;
    if (next.status === 'FREE' || next.status === 'UNLOCKED') {
      this.shownRemaining = 0;
      this.phase = 'OPEN';
      this.heartbeats.reset();
      return;
    }
    if (next.status === 'LOCKED') {
      this.shownRemaining = 0;
      this.phase = 'PAYWALL';
      this.heartbeats.reset();
      return;
    }
    // PREVIEW 状态
    this.shownRemaining = next.secondsRemaining;
    if (next.secondsRemaining > 0) {
      this.phase = 'PREVIEW';
    } else {
      this.phase = 'PAYWALL';
      this.heartbeats.reset();
    }
  }

  onWatchedSecond(): HeartbeatBatch | null {
    if (this.phase !== 'PREVIEW') return null;
    this.heartbeats.add(1);
    this.shownRemaining = Math.max(0, this.shownRemaining - 1);
    const force = this.shownRemaining === 0;
    const created = this.heartbeats.pollNew(force);
    if (force) this.phase = 'SYNCING';
    return created;
  }

  currentBatch(): HeartbeatBatch | null {
    return this.heartbeats.current();
  }

  pollNew(force: boolean): HeartbeatBatch | null {
    return this.heartbeats.pollNew(force);
  }

  acknowledge(batch: HeartbeatBatch) {
    this.heartbeats.acknowledge(batch);
  }

  hasUnsent(): boolean {
    return this.heartbeats.hasUnsent();
  }

  dropPending() {
    this.heartbeats.reset();
  }
}

/** 持久化付费直播解锁单号，防止网络抖动重复发起扣币 */
export class WatchUnlockStore {
  private readonly prefix: string;

  constructor(userId: number) {
    this.prefix = `xianchang:watch_unlock:${userId}:`;
  }

  load(liveId: string | number): string | null {
    const val = localStorage.getItem(`${this.prefix}${liveId}`);
    return val && val.trim() ? val.trim() : null;
  }

  save(liveId: string | number, requestId: string) {
    localStorage.setItem(`${this.prefix}${liveId}`, requestId);
  }

  clear(liveId: string | number) {
    localStorage.removeItem(`${this.prefix}${liveId}`);
  }
}
