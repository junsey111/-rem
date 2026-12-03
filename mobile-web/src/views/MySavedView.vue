<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ArrowLeft, Bookmark, Film, Heart, MessageSquare, RefreshCw, Star } from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import AuthedMedia from '@/components/AuthedMedia.vue';
import UserAvatar from '@/components/UserAvatar.vue';
import { cacheMoments } from '@/stores/momentCache';
import { useSessionStore } from '@/stores/session';
import type { MomentPost } from '@/types/platform';
import { formatRelativeTime } from '@/utils/money';

type SavedScope = 'liked_post' | 'liked_video' | 'favorite_video';

const route = useRoute();
const router = useRouter();
const session = useSessionStore();

const tabs: { id: SavedScope; label: string }[] = [
  { id: 'liked_post', label: '动态点赞' },
  { id: 'liked_video', label: '视频点赞' },
  { id: 'favorite_video', label: '我的收藏' },
];

function parseQueryTab(raw: unknown): SavedScope {
  const val = String(raw || '').toLowerCase();
  if (val === 'liked_video' || val === 'favorite_video') return val;
  return 'liked_post';
}

const activeTab = ref<SavedScope>(parseQueryTab(route.query.tab));
const items = ref<MomentPost[]>([]);
const nextCursor = ref('');
const loading = ref(true);
const loadingMore = ref(false);
const busyId = ref<string | null>(null);

const pageTitle = computed(() =>
  activeTab.value === 'favorite_video' ? '我的收藏' : '我的赞藏',
);

watch(
  () => route.query.tab,
  (q) => {
    const target = parseQueryTab(q);
    if (target !== activeTab.value) {
      activeTab.value = target;
      nextCursor.value = '';
      void loadItems(false);
    }
  },
);

/** 加载我赞过或收藏的动态与视频列表 */
async function loadItems(append = false) {
  if (!session.token) return;
  if (append) {
    if (!nextCursor.value || loadingMore.value) return;
    loadingMore.value = true;
  } else {
    loading.value = true;
  }
  try {
    const res = await platformApi.moments(session.token, activeTab.value, {
      beforeId: append ? nextCursor.value : undefined,
    });
    cacheMoments(res.moments);
    if (append) {
      const seen = new Set(items.value.map((p) => p.id));
      items.value = [...items.value, ...res.moments.filter((p) => !seen.has(p.id))];
    } else {
      items.value = res.moments;
    }
    nextCursor.value = res.nextCursor;
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '赞藏记录加载失败');
  } finally {
    loading.value = false;
    loadingMore.value = false;
  }
}

function switchTab(tab: SavedScope) {
  if (activeTab.value === tab) return;
  activeTab.value = tab;
  nextCursor.value = '';
  void loadItems(false);
}

/** 取消点赞或取消收藏，并从当前列表移出 */
async function removeInteraction(post: MomentPost) {
  if (!session.token || busyId.value) return;
  busyId.value = post.id;
  try {
    if (activeTab.value === 'favorite_video') {
      await platformApi.favoriteMoment(session.token, post.id, false);
      session.showToast('已取消收藏');
    } else {
      await platformApi.likeMoment(session.token, post.id, false);
      session.showToast('已取消点赞');
    }
    items.value = items.value.filter((p) => p.id !== post.id);
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '操作失败');
  } finally {
    busyId.value = null;
  }
}

onMounted(() => {
  void loadItems(false);
});
</script>

<template>
  <div class="saved-page">
    <!-- 对齐 Android QumiMySavedScreen 60dp 紫蓝渐变顶栏 -->
    <header class="saved-header">
      <div class="qumi-container header-inner">
        <button type="button" class="icon-btn qumi-press" aria-label="返回" @click="router.back()">
          <ArrowLeft :size="20" />
        </button>

        <h1 class="header-title">{{ pageTitle }}</h1>

        <button
          type="button"
          class="icon-btn purple qumi-press"
          aria-label="刷新"
          :disabled="loading"
          @click="loadItems(false)"
        >
          <RefreshCw :size="17" :class="{ spin: loading }" />
        </button>
      </div>
    </header>

    <div class="tab-strip">
      <div class="qumi-container tab-inner">
        <button
          v-for="tab in tabs"
          :key="tab.id"
          type="button"
          class="tab-btn qumi-press"
          :class="{ active: activeTab === tab.id }"
          @click="switchTab(tab.id)"
        >
          <span>{{ tab.label }}</span>
          <i v-if="activeTab === tab.id" class="tab-underline" />
        </button>
      </div>
    </div>

    <main class="qumi-container saved-body">
      <div v-if="loading && items.length === 0" class="list-stack">
        <div v-for="i in 3" :key="i" class="skeleton-card qumi-skeleton" />
      </div>

      <div v-else-if="items.length === 0" class="empty-box">
        <p>{{ activeTab === 'favorite_video' ? '还没有收藏过小视频' : '还没有点赞过相关作品' }}</p>
        <button
          type="button"
          class="go-btn qumi-press"
          @click="router.push(activeTab === 'liked_post' ? '/moments' : '/videos')"
        >
          去广场看看
        </button>
      </div>

      <!-- 收藏视频：对齐 Android QumiMySavedScreen 双列 0.78 竖屏海报网格 -->
      <div v-else-if="activeTab === 'favorite_video'" class="poster-wrap">
        <div class="poster-grid">
          <article
            v-for="post in items"
            :key="post.id"
            class="poster-cell"
            @click="router.push(`/moments/${post.id}`)"
          >
            <div class="poster-media">
              <AuthedMedia
                v-if="post.mediaPath"
                :src="post.mediaPath"
                :kind="post.mediaKind === 'video' ? 'video' : 'image'"
              />
              <div v-else class="poster-fallback">
                <Film :size="28" color="rgba(255,255,255,0.6)" />
              </div>
            </div>

            <button
              type="button"
              class="poster-unsave qumi-press"
              :disabled="busyId === post.id"
              @click.stop="removeInteraction(post)"
            >
              <Bookmark :size="12" />
              <span>取消收藏</span>
            </button>

            <div class="poster-overlay">
              <p class="poster-title">{{ post.content || `${post.username} 的视频` }}</p>
              <div class="poster-meta">
                <span>@{{ post.username }}</span>
                <span class="fav-count"><Star :size="11" fill="currentColor" /> {{ post.favoriteCount }}</span>
              </div>
            </div>
          </article>
        </div>

        <button
          v-if="nextCursor"
          type="button"
          class="load-more qumi-press"
          :disabled="loadingMore"
          @click="loadItems(true)"
        >
          {{ loadingMore ? '正在加载更多…' : '加载更多' }}
        </button>
      </div>

      <!-- 点赞动态与点赞视频：白色圆角 10dp 卡片流 -->
      <div v-else class="list-stack">
        <article
          v-for="post in items"
          :key="post.id"
          class="post-card"
          @click="router.push(`/moments/${post.id}`)"
        >
          <div class="author-row">
            <UserAvatar
              :avatar="post.avatar"
              :name="post.username"
              :size="36"
              @click.stop="router.push(`/user/${post.userId}`)"
            />
            <div class="author-meta">
              <strong>{{ post.username }}</strong>
              <span>{{ formatRelativeTime(post.createdAt) }}</span>
            </div>
            <button
              type="button"
              class="unlike-pill qumi-press"
              :disabled="busyId === post.id"
              @click.stop="removeInteraction(post)"
            >
              <Heart :size="13" fill="currentColor" />
              <span>取消点赞</span>
            </button>
          </div>

          <p v-if="post.content" class="post-text">{{ post.content }}</p>

          <div v-if="post.mediaPath" class="media-box">
            <AuthedMedia v-if="post.mediaKind !== 'video'" :src="post.mediaPath" kind="image" />
            <div v-else class="video-wrap">
              <AuthedMedia :src="post.mediaPath" kind="video" controls-muted />
              <span class="video-pill"><Film :size="12" /> 视频</span>
            </div>
          </div>

          <div class="post-stats">
            <span><MessageSquare :size="13" /> 评论 {{ post.commentCount }}</span>
          </div>
        </article>

        <button
          v-if="nextCursor"
          type="button"
          class="load-more qumi-press"
          :disabled="loadingMore"
          @click="loadItems(true)"
        >
          {{ loadingMore ? '正在加载更多…' : '加载更多' }}
        </button>
      </div>
    </main>
  </div>
</template>

<style scoped>
.saved-page {
  min-height: 100dvh;
  background: #f7f6fb;
}

.saved-header {
  position: sticky;
  top: 0;
  z-index: 20;
  background: linear-gradient(90deg, #e8dfff 0%, #dde8ff 100%);
  padding-top: var(--safe-top);
}

.header-inner {
  height: 60px;
  padding: 0 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.icon-btn {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--ink);
}

.icon-btn.purple {
  color: var(--accent);
}

.header-title {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  color: var(--ink);
}

.tab-strip {
  background: #f7f6fb;
  border-bottom: 1px solid rgba(230, 233, 239, 0.7);
}

.tab-inner {
  display: flex;
  padding: 0 16px;
  gap: 24px;
}

.tab-btn {
  height: 44px;
  font-size: 14px;
  font-weight: 500;
  color: var(--muted);
  position: relative;
  display: inline-flex;
  align-items: center;
}

.tab-btn.active {
  font-weight: 700;
  color: var(--ink);
}

.tab-underline {
  position: absolute;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 31px;
  height: 3px;
  border-radius: 3px;
  background: var(--accent);
}

.saved-body {
  padding: 12px 16px 28px;
}

.list-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.skeleton-card {
  height: 140px;
  border-radius: 10px;
}

.empty-box {
  border-radius: 10px;
  background: #ffffff;
  padding: 52px 20px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  color: var(--muted);
  font-size: 13px;
}

.empty-box p {
  margin: 0;
}

.go-btn {
  padding: 8px 18px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 13px;
  font-weight: 600;
}

.poster-wrap {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.poster-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px;
}

.poster-cell {
  position: relative;
  aspect-ratio: 0.78;
  border-radius: 8px;
  overflow: hidden;
  background: #171422;
  cursor: pointer;
}

.poster-media {
  width: 100%;
  height: 100%;
}

.poster-media :deep(img),
.poster-media :deep(video) {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.poster-fallback {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(160deg, #2b2144 0%, #171422 100%);
}

.poster-unsave {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 2;
  padding: 3px 8px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.56);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 10px;
  font-weight: 600;
}

.poster-overlay {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 28px 10px 10px;
  background: linear-gradient(180deg, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.78) 100%);
  color: #ffffff;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.poster-title {
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.35;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.poster-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.85);
}

.fav-count {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  color: #ffd570;
  font-weight: 600;
}

.post-card {
  border-radius: 10px;
  background: #ffffff;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  cursor: pointer;
  box-shadow: 0 2px 10px rgba(17, 24, 39, 0.03);
}

.author-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.author-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.author-meta strong {
  font-size: 14px;
  color: var(--ink);
}

.author-meta span {
  font-size: 11px;
  color: var(--muted);
}

.unlike-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 10px;
  border-radius: 999px;
  background: #ffeef2;
  color: #e94b70;
  font-size: 11px;
  font-weight: 700;
}

.post-text {
  margin: 0;
  font-size: 14px;
  line-height: 1.5;
  color: var(--ink);
}

.media-box {
  border-radius: 10px;
  overflow: hidden;
  max-height: 220px;
  background: #12101a;
}

.media-box :deep(img),
.media-box :deep(video) {
  width: 100%;
  max-height: 220px;
  object-fit: cover;
  display: block;
}

.video-wrap {
  position: relative;
}

.video-pill {
  position: absolute;
  top: 8px;
  right: 8px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.56);
  color: #ffffff;
  font-size: 11px;
}

.post-stats {
  display: flex;
  gap: 16px;
  font-size: 12px;
  color: var(--muted);
}

.post-stats span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.load-more {
  height: 44px;
  border-radius: 10px;
  background: #ffffff;
  font-size: 13px;
  font-weight: 600;
  color: var(--accent);
}

.spin {
  animation: spin 0.9s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
