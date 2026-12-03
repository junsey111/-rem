/**
 * 统一 HTTP 请求封装与 Billd 响应体解包，支持 401 自动登出及同源代理适配。
 */

export const API_BASE = (import.meta.env.VITE_API_BASE || '/api').replace(/\/+$/, '');
export const MEDIA_BASE = (import.meta.env.VITE_MEDIA_BASE || '/media').replace(/\/+$/, '');
export const SOCKET_BASE = (import.meta.env.VITE_SOCKET_BASE || '').replace(/\/+$/, '');

export class PlatformHttpError extends Error {
  readonly statusCode: number;
  readonly errorCode: string | null;
  readonly giftOutcome: string | null;

  constructor(
    statusCode: number,
    message: string,
    errorCode: string | null = null,
    giftOutcome: string | null = null,
  ) {
    super(message);
    this.name = 'PlatformHttpError';
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.giftOutcome = giftOutcome;
  }
}

let unauthorizedHandler: (() => void) | null = null;

/** 注册全局 401 会话过期清理回调 */
export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

/** 生成符合服务端严格校验的 UUID v4 请求单号 */
export function newUuidV4(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().toLowerCase();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/** 将后端返回的相对资源路径（封面、礼物图标、二维码等）解析为前端可访问地址 */
export function resolveApiMediaUrl(rawPath?: string | null): string | null {
  const value = (rawPath || '').trim();
  if (!value) return null;
  if (value.startsWith('http://') || value.startsWith('https://')) {
    return value;
  }
  if (value.startsWith('/') && !value.startsWith('//')) {
    return `${API_BASE}${value}`;
  }
  return null;
}

/** 构造经 nginx/media-gateway 鉴权的 SRS HLS 播放地址 */
export function buildHlsUrl(roomId: string): string {
  const cleanRoomId = encodeURIComponent(roomId.trim());
  return `${MEDIA_BASE}/live/${cleanRoomId}.m3u8`;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  token?: string;
  body?: Record<string, unknown> | null;
  timeoutMs?: number;
  allowUnauthorizedCallback?: boolean;
}

function resolveApiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE}${normalized}`;
}

/**
 * 发起 JSON 接口请求并自动解包 Billd 顶层结构（返回 root.data 或 root）
 */
export async function requestValue<T = unknown>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const {
    method = 'GET',
    token,
    body = null,
    timeoutMs = 12_000,
    allowUnauthorizedCallback = true,
  } = options;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    if (body !== null) {
      headers['Content-Type'] = 'application/json; charset=utf-8';
    }

    const response = await fetch(resolveApiUrl(path), {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const rawText = await response.text();
    let root: Record<string, unknown> = {};
    if (rawText.trim()) {
      try {
        const parsed = JSON.parse(rawText);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          root = parsed as Record<string, unknown>;
        } else {
          if (response.ok) return parsed as T;
        }
      } catch {
        if (!response.ok) {
          throw new PlatformHttpError(response.status, `请求失败（HTTP ${response.status}）`);
        }
        throw new PlatformHttpError(response.status, '服务端响应格式异常');
      }
    }

    const businessCode = typeof root.code === 'number' ? root.code : null;
    const isError =
      !response.ok || (businessCode !== null && businessCode !== 200 && businessCode !== 0);

    if (isError) {
      const effectiveCode =
        !response.ok ? response.status : (businessCode ?? response.status ?? 400);
      const errorCode = typeof root.errorCode === 'string' ? root.errorCode : null;
      const giftOutcome = typeof root.gift_outcome === 'string' ? root.gift_outcome : null;
      const msg =
        (typeof root.message === 'string' && root.message.trim()) ||
        (typeof root.msg === 'string' && root.msg.trim()) ||
        `请求失败（${effectiveCode}）`;

      if (effectiveCode === 401 && allowUnauthorizedCallback && token && unauthorizedHandler) {
        unauthorizedHandler();
      }

      throw new PlatformHttpError(effectiveCode, msg, errorCode, giftOutcome);
    }

    if (root.data !== undefined && root.data !== null) {
      return root.data as T;
    }
    return root as T;
  } catch (err) {
    if (err instanceof PlatformHttpError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new PlatformHttpError(408, '网络请求超时，请检查网络后重试');
    }
    throw new PlatformHttpError(0, '网络连接异常，请稍后重试');
  } finally {
    window.clearTimeout(timer);
  }
}

/** 确保返回对象形式的业务载荷 */
export async function requestObject<T extends Record<string, unknown> = Record<string, unknown>>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const val = await requestValue<unknown>(path, options);
  if (!val || typeof val !== 'object' || Array.isArray(val)) {
    throw new PlatformHttpError(500, '服务端返回数据格式无效');
  }
  return val as T;
}

/** 上传二进制媒体或附件（支持 PUT/POST 与可选 Base64 元数据头） */
export async function uploadBinary<T extends Record<string, unknown> = Record<string, unknown>>(
  path: string,
  token: string,
  file: Blob,
  options: {
    method?: 'PUT' | 'POST';
    headers?: Record<string, string>;
    timeoutMs?: number;
  } = {},
): Promise<T> {
  const { method = 'PUT', headers = {}, timeoutMs = 45_000 } = options;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(resolveApiUrl(path), {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/octet-stream',
        ...headers,
      },
      body: file,
      signal: controller.signal,
    });

    const rawText = await response.text();
    let root: Record<string, unknown> = {};
    try {
      root = JSON.parse(rawText || '{}') as Record<string, unknown>;
    } catch {
      throw new PlatformHttpError(response.status, '上传响应无法解析');
    }

    const businessCode = typeof root.code === 'number' ? root.code : null;
    if (!response.ok || (businessCode !== null && businessCode !== 200)) {
      const code = !response.ok ? response.status : (businessCode ?? 400);
      if (code === 401 && unauthorizedHandler) unauthorizedHandler();
      const message =
        typeof root.message === 'string' && root.message.trim()
          ? root.message
          : '文件上传失败，请检查文件大小与格式';
      throw new PlatformHttpError(code, message);
    }

    return (root.data ?? root) as T;
  } catch (err) {
    if (err instanceof PlatformHttpError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new PlatformHttpError(408, '上传超时，请检查网络后重试');
    }
    throw new PlatformHttpError(0, '上传过程中网络异常，请重试');
  } finally {
    window.clearTimeout(timer);
  }
}

/** 对 UTF-8 字符串进行安全的 Base64 编码（避免浏览器原生 btoa 处理中文报错） */
export function encodeBase64Utf8(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/** 提交带元数据请求头的二进制文件（用于动态媒体发布、付费私信视频上传） */
export async function postBinaryWithMeta<T extends Record<string, unknown> = Record<string, unknown>>(
  path: string,
  token: string,
  file: Blob,
  metaHeaderName: string,
  metaPayload: Record<string, unknown>,
  timeoutMs = 90_000,
): Promise<T> {
  const encodedMeta = encodeBase64Utf8(JSON.stringify(metaPayload));
  return uploadBinary<T>(path, token, file, {
    method: 'POST',
    headers: { [metaHeaderName]: encodedMeta },
    timeoutMs,
  });
}

function isLocalOrPrivateHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (lower === 'localhost' || lower === '127.0.0.1' || lower === '10.0.2.2' || lower === '::1') {
    return true;
  }
  return /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(lower);
}

/** 将 LiveKit / OpenIM WebSocket 地址规范化为浏览器同源代理地址，兼容局域网调试与 HTTPS 生产 */
export function resolveWsProxyUrl(rawUrl: string, proxyPrefix: '/livekit' | '/openim-ws'): string {
  const override =
    proxyPrefix === '/livekit'
      ? import.meta.env.VITE_LIVEKIT_URL
      : import.meta.env.VITE_OPENIM_WS_URL;
  const candidate = (override || rawUrl || '').trim();
  const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  if (!candidate) {
    return `${wsProto}//${window.location.host}${proxyPrefix}`;
  }
  try {
    const parsed = new URL(candidate);
    const shouldProxy =
      isLocalOrPrivateHost(parsed.hostname) ||
      (window.location.protocol === 'https:' && parsed.protocol === 'ws:');
    if (shouldProxy) {
      return `${wsProto}//${window.location.host}${proxyPrefix}`;
    }
    return candidate;
  } catch {
    return `${wsProto}//${window.location.host}${proxyPrefix}`;
  }
}

/** 将 OpenIM REST 地址规范化为同源代理，避免浏览器跨域限制 */
export function resolveHttpProxyUrl(rawUrl: string, proxyPrefix: '/openim-api'): string {
  const override = import.meta.env.VITE_OPENIM_API_URL;
  const candidate = (override || rawUrl || '').trim();
  if (!candidate) {
    return `${window.location.origin}${proxyPrefix}`;
  }
  try {
    const parsed = new URL(candidate);
    const shouldProxy =
      isLocalOrPrivateHost(parsed.hostname) ||
      (window.location.protocol === 'https:' && parsed.protocol === 'http:');
    if (shouldProxy) {
      return `${window.location.origin}${proxyPrefix}`;
    }
    return candidate.replace(/\/+$/, '');
  } catch {
    return `${window.location.origin}${proxyPrefix}`;
  }
}

const mediaBlobCache = new Map<string, string>();
const mediaInflight = new Map<string, Promise<string>>();
const MAX_MEDIA_CACHE_SIZE = 100;

/** 清理缓存的鉴权 Blob URL（登出或重置时调用，释放内存） */
export function revokeAuthedMediaCache() {
  for (const objectUrl of mediaBlobCache.values()) {
    URL.revokeObjectURL(objectUrl);
  }
  mediaBlobCache.clear();
}

/** 以 Bearer 鉴权方式加载图片或视频并转为浏览器本地 ObjectURL（解决 LAN HTTP 下 SW 未启用及 img/video 无法带 Header 的问题） */
export async function fetchAuthedMediaUrl(rawPath: string, token: string): Promise<string> {
  const resolved = resolveApiMediaUrl(rawPath);
  if (!resolved) {
    throw new PlatformHttpError(400, '无效的媒体路径');
  }

  const cached = mediaBlobCache.get(resolved);
  if (cached) {
    // 刷新 LRU 顺序
    mediaBlobCache.delete(resolved);
    mediaBlobCache.set(resolved, cached);
    return cached;
  }

  const pending = mediaInflight.get(resolved);
  if (pending) return pending;

  const task = (async () => {
    const response = await fetch(resolved, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (response.status === 401 && unauthorizedHandler && token) {
      unauthorizedHandler();
    }
    if (!response.ok) {
      throw new PlatformHttpError(response.status, `媒体加载失败（${response.status}）`);
    }
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    if (mediaBlobCache.size >= MAX_MEDIA_CACHE_SIZE) {
      const oldestKey = mediaBlobCache.keys().next().value;
      if (oldestKey) {
        const oldestVal = mediaBlobCache.get(oldestKey);
        if (oldestVal) URL.revokeObjectURL(oldestVal);
        mediaBlobCache.delete(oldestKey);
      }
    }
    mediaBlobCache.set(resolved, objectUrl);
    return objectUrl;
  })();

  mediaInflight.set(resolved, task);
  try {
    return await task;
  } finally {
    mediaInflight.delete(resolved);
  }
}
