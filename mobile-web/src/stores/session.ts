import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { revokeAuthedMediaCache, setUnauthorizedHandler } from '@/api/client';
import { platformApi } from '@/api/platform';
import type {
  RelationCounts,
  UserLevel,
  UserProfile,
  UserSession,
  Wallet,
} from '@/types/platform';

const STORAGE_KEY = 'xianchang:session:v1';

function readStoredSession(): UserSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserSession>;
    if (!parsed.token || !parsed.id || !parsed.username) return null;
    return {
      id: Number(parsed.id),
      publicId: Number(parsed.publicId || parsed.id),
      username: String(parsed.username),
      token: String(parsed.token),
      avatar: parsed.avatar || null,
    };
  } catch {
    return null;
  }
}

/** 将登录 Token 同步给 Service Worker，用于老版 Safari 原生 HLS 自动鉴权 */
export function syncTokenToServiceWorker(token: string | null) {
  if (!('serviceWorker' in navigator)) return;
  const payload = { type: 'SET_AUTH_TOKEN', token: token || '' };
  if (navigator.serviceWorker.controller) {
    navigator.serviceWorker.controller.postMessage(payload);
  }
  navigator.serviceWorker.ready
    .then((reg) => reg.active?.postMessage(payload))
    .catch(() => {});
}

export const useSessionStore = defineStore('session', () => {
  const user = ref<UserSession | null>(readStoredSession());
  const canManageOperations = ref(false);
  const wallet = ref<Wallet | null>(null);
  const level = ref<UserLevel | null>(null);
  const profile = ref<UserProfile | null>(null);
  const relationCounts = ref<RelationCounts | null>(null);
  const toastMessage = ref<string | null>(null);
  let toastTimer: number | null = null;

  const isAuthenticated = computed(() => Boolean(user.value?.token));
  const token = computed(() => user.value?.token || '');

  function showToast(message: string) {
    toastMessage.value = message;
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastMessage.value = null;
      toastTimer = null;
    }, 1800);
  }

  function setSession(next: UserSession | null) {
    user.value = next;
    if (next) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      syncTokenToServiceWorker(next.token);
    } else {
      localStorage.removeItem(STORAGE_KEY);
      canManageOperations.value = false;
      wallet.value = null;
      level.value = null;
      profile.value = null;
      relationCounts.value = null;
      syncTokenToServiceWorker(null);
      revokeAuthedMediaCache();
    }
  }

  /** 启动时验证本地 Token 有效性并拉取账户汇总信息 */
  async function hydrateAccount() {
    const activeToken = user.value?.token;
    if (!activeToken) return;
    syncTokenToServiceWorker(activeToken);

    try {
      const freshMe = await platformApi.me(activeToken);
      setSession(freshMe);
    } catch {
      return;
    }

    const [opsOk, walletRes, levelRes, profileRes, relRes] = await Promise.allSettled([
      platformApi.canManageOperations(activeToken),
      platformApi.wallet(activeToken),
      platformApi.userLevel(activeToken),
      platformApi.profile(activeToken),
      platformApi.relationCounts(activeToken),
    ]);

    if (opsOk.status === 'fulfilled') canManageOperations.value = opsOk.value;
    if (walletRes.status === 'fulfilled') wallet.value = walletRes.value;
    if (levelRes.status === 'fulfilled') level.value = levelRes.value;
    if (profileRes.status === 'fulfilled') profile.value = profileRes.value;
    if (relRes.status === 'fulfilled') relationCounts.value = relRes.value;
  }

  async function refreshWallet() {
    if (!token.value) return;
    wallet.value = await platformApi.wallet(token.value);
  }

  async function logout(callApi = true) {
    const active = token.value;
    setSession(null);
    if (callApi && active) {
      try {
        await platformApi.logout(active);
      } catch {
        // 本地会话已清理，网络退出失败不阻塞登出体验
      }
    }
  }

  // 注册 401 失效统一回调
  setUnauthorizedHandler(() => {
    setSession(null);
    showToast('登录已过期，请重新登录');
    const loginPath = `${import.meta.env.BASE_URL}login`;
    if (window.location.pathname !== loginPath) {
      window.location.assign(loginPath);
    }
  });

  return {
    user,
    token,
    isAuthenticated,
    canManageOperations,
    wallet,
    level,
    profile,
    relationCounts,
    toastMessage,
    showToast,
    setSession,
    hydrateAccount,
    refreshWallet,
    logout,
  };
});
