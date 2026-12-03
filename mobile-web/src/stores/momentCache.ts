import type { MomentPost } from '@/types/platform';

const STORAGE_PREFIX = 'qumi_moment_cache_v1_';
const memoryCache = new Map<string, MomentPost>();

/** 缓存动态详情供详情页直接展示（因后端无单条 GET /moments/:id 接口） */
export function cacheMoment(post: MomentPost) {
  memoryCache.set(post.id, post);
  try {
    sessionStorage.setItem(`${STORAGE_PREFIX}${post.id}`, JSON.stringify(post));
  } catch {
    // 忽略容量限制
  }
}

export function cacheMoments(posts: MomentPost[]) {
  for (const post of posts) {
    cacheMoment(post);
  }
}

export function getCachedMoment(id: string): MomentPost | null {
  const hit = memoryCache.get(id);
  if (hit) return hit;
  try {
    const raw = sessionStorage.getItem(`${STORAGE_PREFIX}${id}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MomentPost;
    if (parsed && parsed.id === id) {
      memoryCache.set(id, parsed);
      return parsed;
    }
  } catch {
    // 忽略 JSON 解析异常
  }
  return null;
}
