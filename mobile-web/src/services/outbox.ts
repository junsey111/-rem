/**
 * 幂等单号持久化 Outbox：提交前落盘，若网络结果未确认则保留原单号，重试绝不重复扣款或重发业务请求。
 */
export class LocalOutbox<T> {
  private readonly storageKey: string;

  constructor(namespace: string, userId: number | string) {
    this.storageKey = `xianchang:outbox:${namespace}:${userId}`;
  }

  load(): T | null {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  save(item: T): void {
    if (this.load() !== null) {
      throw new Error('请先核实上一笔待确认操作');
    }
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(item));
    } catch {
      throw new Error('本地存储写入失败，请检查浏览器存储空间');
    }
  }

  clear(): void {
    localStorage.removeItem(this.storageKey);
  }
}

/** 青少年模式本地状态管理（兼容 HTTP 局域网与 HTTPS 环境，不依赖 SecureContext CryptoSubtle） */
export interface YouthModeState {
  enabled: boolean;
  pinHash: string;
  updatedAt: string;
}

function hashYouthPin(userId: number, pin: string): string {
  // 使用双路混淆哈希避免明文落盘，同时确保 HTTP 局域网预览下完全可用
  const input = `xc:youth:${userId}:${pin}:v1`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + (i << 3);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export const YouthModeStorage = {
  load(userId: number): YouthModeState {
    try {
      const raw = localStorage.getItem(`xianchang:youth_mode:${userId}`);
      if (!raw) return { enabled: false, pinHash: '', updatedAt: '' };
      const parsed = JSON.parse(raw) as Partial<YouthModeState>;
      return {
        enabled: Boolean(parsed.enabled),
        pinHash: String(parsed.pinHash || ''),
        updatedAt: String(parsed.updatedAt || ''),
      };
    } catch {
      return { enabled: false, pinHash: '', updatedAt: '' };
    }
  },

  enable(userId: number, pin: string): YouthModeState {
    if (!/^\d{4}$/.test(pin)) {
      throw new Error('请设置 4 位纯数字独立密码');
    }
    const next: YouthModeState = {
      enabled: true,
      pinHash: hashYouthPin(userId, pin),
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(`xianchang:youth_mode:${userId}`, JSON.stringify(next));
    return next;
  },

  disable(userId: number, pin: string): boolean {
    const current = this.load(userId);
    if (!current.enabled) return true;
    if (hashYouthPin(userId, pin) !== current.pinHash) {
      return false;
    }
    const next: YouthModeState = {
      enabled: false,
      pinHash: '',
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(`xianchang:youth_mode:${userId}`, JSON.stringify(next));
    return true;
  },
};
