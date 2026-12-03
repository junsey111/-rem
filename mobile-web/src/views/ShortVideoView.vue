<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  ArrowLeft,
  Check,
  ExternalLink,
  Heart,
  Info,
  MessageCircle,
  Play,
  Plus,
  RefreshCw,
  Send,
  Star,
  Video,
} from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import AuthedMedia from '@/components/AuthedMedia.vue';
import BottomSheet from '@/components/BottomSheet.vue';
import MomentComposerModal from '@/components/MomentComposerModal.vue';
import UserAvatar from '@/components/UserAvatar.vue';
import { cacheMoment, cacheMoments } from '@/stores/momentCache';
import { useSessionStore } from '@/stores/session';
import type { BilldRoom, MomentComment, MomentPost } from '@/types/platform';
import { formatRelativeTime } from '@/utils/money';

const route = useRoute();
const router = useRouter();
const session = useSessionStore();

const videos = ref<MomentPost[]>([]);
const liveRooms = ref<BilldRoom[]>([]);
const nextCursor = ref('');
const loading = ref(false);
const loadingMore = ref(false);
const errorText = ref<string | null>(null);
const composerOpen = ref(false);

// 当前全屏播放下标；为 null 时展示精选视频网格，非 null 时展示竖滑全屏播放器（对齐 QumiVideoFeed）
const viewerIndex = ref<number | null>(null);
const pagerRef = ref<HTMLElement | null>(null);

// 快捷评论抽屉
const commentSheetPost = ref<MomentPost | null>(null);
const comments = ref<MomentComment[]>([]);
const commentsLoading = ref(false);
const commentDraft = ref('');
const commentSending = ref(false);

const videoPlaceholderCovers = [
  '/assets/video_placeholder_1.jpg',
  '/assets/video_placeholder_2.jpg',
  '/assets/video_placeholder_3.jpg',
  '/assets/video_placeholder_4.jpg',
];

/** 当前正在直播的主播 ID 集合（用于在头像下方显示「直播」红标） */
const liveCreatorIds = computed(() => new Set(liveRooms.value.map((r) => r.creatorId)));

/** 进入全屏后滚动定位到指定索引 */
function openFullscreenAt(idx: number) {
  viewerIndex.value = Math.max(0, Math.min(videos.value.length - 1, idx));
  requestAnimationFrame(() => {
    const el = pagerRef.value;
    if (!el || viewerIndex.value === null) return;
    el.scrollTo({ top: viewerIndex.value * el.clientHeight, behavior: 'instant' as ScrollBehavior });
  });
}

function handleBackFromViewer() {
  if (route.query.play) {
    router.back();
  } else {
    viewerIndex.value = null;
  }
}

async function loadVideos(reset = true) {
  if (!session.token) return;
  if (reset) {
    loading.value = true;
    errorText.value = null;
  } else {
    loadingMore.value = true;
  }
  try {
    const [res, rooms] = await Promise.all([
      platformApi.moments(session.token, 'video', {
        beforeId: reset ? undefined : nextCursor.value || undefined,
      }),
      reset ? platformApi.liveRooms().catch(() => []) : Promise.resolve(liveRooms.value),
    ]);
    cacheMoments(res.moments);
    videos.value = reset ? res.moments : [...videos.value, ...res.moments];
    nextCursor.value = res.nextCursor;
    if (reset) {
      liveRooms.value = rooms;
      const playId = String(route.query.play || '').trim();
      if (playId && videos.value.length > 0) {
        const hit = videos.value.findIndex((v) => v.id === playId);
        openFullscreenAt(hit >= 0 ? hit : 0);
      }
    }
  } catch (err) {
    if (reset) {
      errorText.value = err instanceof Error ? err.message : '短视频加载失败';
    } else {
      session.showToast(err instanceof Error ? err.message : '加载更多视频失败');
    }
  } finally {
    loading.value = false;
    loadingMore.value = false;
  }
}

function openLiveEntry() {
  if (liveRooms.value.length > 0) {
    void router.push(`/room/${liveRooms.value[0].roomId}`);
  } else {
    void router.push({ path: '/demo-room/0', query: { preview: '1' } });
  }
}

async function handleAvatarClick(post: MomentPost) {
  if (liveCreatorIds.value.has(post.userId)) {
    try {
      const fresh = await platformApi.liveRooms();
      liveRooms.value = fresh;
      const hit = fresh.find((r) => r.creatorId === post.userId);
      if (hit) {
        void router.push(`/room/${hit.roomId}`);
        return;
      }
      session.showToast('主播已下播');
    } catch {
      session.showToast('直播状态暂时无法更新，请重试');
    }
  }
  void router.push(`/user/${post.userId}`);
}

async function toggleLike(post: MomentPost) {
  if (!session.token) return;
  const next = !post.isLiked;
  const prev = post.isLiked;
  const prevCount = post.likeCount;
  post.isLiked = next;
  post.likeCount = Math.max(0, post.likeCount + (next ? 1 : -1));
  cacheMoment(post);
  try {
    await platformApi.likeMoment(session.token, post.id, next);
  } catch {
    post.isLiked = prev;
    post.likeCount = prevCount;
  }
}

async function toggleFavorite(post: MomentPost) {
  if (!session.token) return;
  const next = !post.isFavorited;
  const prev = post.isFavorited;
  const prevCount = post.favoriteCount;
  post.isFavorited = next;
  post.favoriteCount = Math.max(0, post.favoriteCount + (next ? 1 : -1));
  cacheMoment(post);
  try {
    await platformApi.favoriteMoment(session.token, post.id, next);
  } catch {
    post.isFavorited = prev;
    post.favoriteCount = prevCount;
  }
}

async function toggleFollow(post: MomentPost) {
  if (!session.token) return;
  try {
    const next = await platformApi.setFollowing(session.token, post.userId, !post.isFollowing);
    videos.value = videos.value.map((v) =>
      v.userId === post.userId ? { ...v, isFollowing: next } : v,
    );
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '关注操作失败');
  }
}

async function openComments(post: MomentPost) {
  commentSheetPost.value = post;
  comments.value = [];
  if (!session.token) return;
  commentsLoading.value = true;
  try {
    const res = await platformApi.momentComments(session.token, post.id);
    comments.value = res.comments;
  } finally {
    commentsLoading.value = false;
  }
}

async function submitQuickComment() {
  const post = commentSheetPost.value;
  const text = commentDraft.value.trim();
  if (!post || !text || !session.token || commentSending.value) return;
  commentSending.value = true;
  try {
    const added = await platformApi.postMomentComment(session.token, post.id, text);
    comments.value = [added, ...comments.value];
    post.commentCount += 1;
    cacheMoment(post);
    commentDraft.value = '';
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '评论失败');
  } finally {
    commentSending.value = false;
  }
}

function goDetail(post: MomentPost) {
  cacheMoment(post);
  commentSheetPost.value = null;
  void router.push(`/moments/${post.id}`);
}

function onVideoPublished(post: MomentPost) {
  videos.value = [post, ...videos.value];
}

function onSnapScroll() {
  const el = pagerRef.value;
  if (!el || el.clientHeight <= 0) return;
  const idx = Math.round(el.scrollTop / el.clientHeight);
  if (idx >= 0 && idx < videos.value.length) {
    viewerIndex.value = idx;
  }
}

watch(
  () => route.query.play,
  (val) => {
    const playId = String(val || '').trim();
    if (!playId) return;
    const hit = videos.value.findIndex((v) => v.id === playId);
    if (hit >= 0) openFullscreenAt(hit);
  },
);

onMounted(() => {
  void loadVideos(true);
});
</script>

<template>
  <!-- ==================== 模式一：全屏竖滑短视频播放器（对齐 QumiVideoFeed Fullscreen） ==================== -->
  <div v-if="viewerIndex !== null" class="video-stage-page">
    <!-- 顶部透明叠加栏（对齐 QumiVideoFeed L331-358：返回 + 视频|直播 + 发视频） -->
    <header class="video-topbar">
      <button
        type="button"
        class="top-circle-btn qumi-press"
        aria-label="返回"
        @click="handleBackFromViewer"
      >
        <ArrowLeft :size="20" />
      </button>

      <div class="viewer-mode-switch">
        <button type="button" class="mode-tab active">
          <span>视频</span>
          <span class="mode-dot" />
        </button>
        <button type="button" class="mode-tab qumi-press" @click="openLiveEntry">
          <span>直播</span>
        </button>
      </div>

      <button type="button" class="post-video-btn qumi-press" @click="composerOpen = true">
        <Plus :size="15" />
        <span>发视频</span>
      </button>
    </header>

    <div ref="pagerRef" class="snap-feed" @scroll.passive="onSnapScroll">
      <section v-for="item in videos" :key="item.id" class="snap-slide">
        <AuthedMedia
          :src="item.mediaPath"
          kind="video"
          controls
          loop
          playsinline
          object-fit="contain"
          class="slide-player"
        />

        <!-- 右侧悬浮互动栏（对齐 QumiVideoFeed L377-420） -->
        <div class="right-rail">
          <!-- 50dp 头像 + 直播红标或关注按钮 -->
          <div class="avatar-cluster">
            <button
              type="button"
              class="rail-avatar qumi-press"
              @click="handleAvatarClick(item)"
            >
              <UserAvatar :avatar="item.avatar" :name="item.username" :size="50" />
            </button>
            <span v-if="liveCreatorIds.has(item.userId)" class="live-avatar-tag">直播</span>
            <button
              v-else-if="item.userId !== session.user?.id"
              type="button"
              class="rail-follow-badge qumi-press"
              :class="{ followed: item.isFollowing }"
              :aria-label="item.isFollowing ? '已关注' : '关注'"
              @click="toggleFollow(item)"
            >
              <Check v-if="item.isFollowing" :size="13" />
              <Plus v-else :size="14" />
            </button>
          </div>

          <button type="button" class="rail-action qumi-press" @click="toggleLike(item)">
            <span class="rail-circle">
              <Heart
                :size="24"
                :fill="item.isLiked ? '#FF4A7F' : 'none'"
                :color="item.isLiked ? '#FF4A7F' : '#FFFFFF'"
              />
            </span>
            <span class="rail-count">{{ item.likeCount }}</span>
          </button>

          <button type="button" class="rail-action qumi-press" @click="toggleFavorite(item)">
            <span class="rail-circle">
              <Star
                :size="24"
                :fill="item.isFavorited ? '#FFD54F' : 'none'"
                :color="item.isFavorited ? '#FFD54F' : '#FFFFFF'"
              />
            </span>
            <span class="rail-count">{{ item.favoriteCount }}</span>
          </button>

          <button type="button" class="rail-action qumi-press" @click="openComments(item)">
            <span class="rail-circle">
              <MessageCircle :size="23" />
            </span>
            <span class="rail-count">{{ item.commentCount }}</span>
          </button>

          <button type="button" class="rail-action qumi-press" @click="goDetail(item)">
            <span class="rail-circle">
              <ExternalLink :size="20" />
            </span>
            <span class="rail-count">详情</span>
          </button>
        </div>

        <!-- 左下角作者与 3 行文案 -->
        <div class="slide-caption">
          <button
            type="button"
            class="author-handle"
            @click="router.push(`/user/${item.userId}`)"
          >
            @{{ item.username }}
          </button>
          <p v-if="item.content" class="caption-text">{{ item.content }}</p>
        </div>
      </section>

      <div v-if="nextCursor" class="more-footer">
        <button
          type="button"
          class="more-btn qumi-press"
          :disabled="loadingMore"
          @click="loadVideos(false)"
        >
          {{ loadingMore ? '加载中…' : '加载下一组视频' }}
        </button>
      </div>
    </div>

    <div v-if="videos.length > 1 && !commentSheetPost" class="swipe-hint">上滑看下一个视频</div>

    <!-- 评论弹出前展示 22dvh 迷你视频预览条（对齐 QumiVideoFeed L427-445） -->
    <div v-if="commentSheetPost" class="mini-preview-bar" @click="commentSheetPost = null">
      <AuthedMedia
        :src="commentSheetPost.mediaPath"
        kind="video"
        :controls="false"
        autoplay
        loop
        muted
        playsinline
        object-fit="contain"
        class="mini-preview-video"
      />
    </div>

    <!-- 亮色评论抽屉（对齐 QumiMomentCommentsSheet） -->
    <BottomSheet
      :open="Boolean(commentSheetPost)"
      :title="commentSheetPost ? `评论 (${commentSheetPost.commentCount})` : '评论'"
      @dismiss="commentSheetPost = null"
    >
      <div v-if="commentSheetPost" class="sheet-comments">
        <div class="sheet-top-jump">
          <button type="button" class="jump-detail-btn" @click="goDetail(commentSheetPost)">
            查看动态详情与图片评论 &gt;
          </button>
        </div>

        <div v-if="commentsLoading" class="sheet-empty">正在加载评论…</div>
        <div v-else-if="comments.length === 0" class="sheet-empty">
          还没有评论，快来抢沙发吧
        </div>
        <div v-else class="sheet-list">
          <div v-for="c in comments" :key="c.id" class="sheet-row">
            <UserAvatar
              :avatar="c.avatar"
              :name="c.username"
              :size="34"
              @click="
                commentSheetPost = null;
                router.push(`/user/${c.userId}`);
              "
            />
            <div class="sheet-meta">
              <strong>
                {{ c.username }}
                <span>{{ formatRelativeTime(c.createdAt) }}</span>
              </strong>
              <p>{{ c.content }}</p>
            </div>
          </div>
        </div>

        <form class="quick-form" @submit.prevent="submitQuickComment">
          <input
            v-model="commentDraft"
            type="text"
            maxlength="500"
            placeholder="发条评论，一起讨论"
            class="quick-input"
          />
          <button
            type="submit"
            class="quick-send qumi-press"
            :disabled="commentSending || !commentDraft.trim()"
          >
            <Send :size="15" />
            <span>发送</span>
          </button>
        </form>
      </div>
    </BottomSheet>

    <MomentComposerModal
      :open="composerOpen"
      default-kind="video"
      @dismiss="composerOpen = false"
      @published="onVideoPublished"
    />
  </div>

  <!-- ==================== 模式二：精选视频网格视图（对齐 QumiVideoFeed Grid） ==================== -->
  <div v-else class="video-grid-page">
    <header class="grid-header">
      <div class="qumi-container grid-header-inner">
        <button type="button" class="grid-back-btn qumi-press" aria-label="返回" @click="router.back()">
          <ArrowLeft :size="20" />
        </button>
        <div class="grid-titles">
          <h1>精选视频</h1>
          <p>下拉刷新发现更多精彩瞬间</p>
        </div>
        <button type="button" class="grid-publish-btn qumi-press" @click="composerOpen = true">
          <Plus :size="15" />
          <span>发视频</span>
        </button>
        <button
          type="button"
          class="grid-refresh-btn qumi-press"
          aria-label="刷新视频"
          :disabled="loading"
          @click="loadVideos(true)"
        >
          <RefreshCw :size="18" :class="{ spin: loading }" />
        </button>
      </div>
    </header>

    <div class="qumi-container grid-body">
      <div v-if="loading && videos.length === 0" class="card-grid">
        <div v-for="i in 4" :key="i" class="tile-skeleton qumi-skeleton" />
      </div>

      <div v-else-if="errorText && videos.length === 0" class="status-wrap">
        <div class="qumi-status-card">
          <div class="status-icon-circle">
            <Info :size="26" />
          </div>
          <h3>加载失败</h3>
          <p>{{ errorText }}</p>
          <button type="button" class="status-action-btn qumi-press" @click="loadVideos(true)">
            重试
          </button>
        </div>
      </div>

      <div v-else-if="videos.length === 0" class="status-wrap">
        <div class="qumi-status-card">
          <div class="status-icon-circle">
            <Video :size="26" />
          </div>
          <h3>暂无短视频</h3>
          <p>发布带视频的动态后，会展示在这里</p>
          <button type="button" class="status-action-btn qumi-press" @click="router.push('/moments')">
            去动态发布
          </button>
        </div>
      </div>

      <template v-else>
        <div class="card-grid">
          <button
            v-for="(item, idx) in videos"
            :key="item.id"
            type="button"
            class="video-tile qumi-press"
            @click="openFullscreenAt(idx)"
          >
            <img
              :src="videoPlaceholderCovers[idx % videoPlaceholderCovers.length]"
              :alt="item.username"
              class="tile-fallback-img"
            />
            <AuthedMedia
              v-if="item.mediaPath"
              :src="item.mediaPath"
              kind="video"
              :controls="false"
              :muted="true"
              class="tile-media"
            />
            <div class="video-tile-scrim" />
            <span class="video-play-badge">
              <Play :size="13" fill="#ffffff" />
            </span>
            <div class="video-tile-meta">
              <span class="video-tile-author">{{ item.username }}</span>
              <span class="video-tile-caption">{{ item.content || '视频动态' }}</span>
            </div>
          </button>
        </div>

        <div v-if="nextCursor" class="load-more-row">
          <button
            type="button"
            class="text-more-btn qumi-press"
            :disabled="loadingMore"
            @click="loadVideos(false)"
          >
            {{ loadingMore ? '加载中…' : '加载更多' }}
          </button>
        </div>
      </template>
    </div>

    <MomentComposerModal
      :open="composerOpen"
      default-kind="video"
      @dismiss="composerOpen = false"
      @published="onVideoPublished"
    />
  </div>
</template>

<style scoped>
/* ==================== 网格模式样式 ==================== */
.video-grid-page {
  min-height: 100dvh;
  background: var(--canvas, #f5f6f8);
}

.grid-header {
  position: sticky;
  top: 0;
  z-index: 15;
  padding-top: var(--safe-top);
  background: linear-gradient(135deg, #f3eaff 0%, #eaf3ff 55%, #f5f6f8 100%);
  border-bottom: 1px solid rgba(235, 239, 245, 0.8);
}

.grid-header-inner {
  height: 58px;
  padding-inline: 12px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.grid-back-btn {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  color: var(--ink, #171a20);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.grid-titles {
  flex: 1;
  min-width: 0;
}

.grid-titles h1 {
  margin: 0;
  color: var(--ink, #171a20);
  font-size: 17px;
  font-weight: 700;
}

.grid-titles p {
  margin: 1px 0 0;
  color: var(--muted, #6b7382);
  font-size: 11px;
}

.grid-publish-btn {
  height: 32px;
  padding: 0 12px;
  border-radius: 999px;
  background: linear-gradient(90deg, #8c63f6 0%, #7044d8 100%);
  color: #ffffff;
  font-size: 12px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.grid-refresh-btn {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  color: var(--accent, #7044d8);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.grid-body {
  padding: 12px 16px 28px;
}

.card-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

@media (min-width: 600px) {
  .card-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (min-width: 840px) {
  .card-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.tile-skeleton {
  aspect-ratio: 0.76;
  border-radius: 18px;
}

.video-tile {
  position: relative;
  width: 100%;
  aspect-ratio: 0.76;
  border-radius: 18px;
  overflow: hidden;
  background: #14191d;
  border: 1px solid var(--card-border, #ebeff5);
  text-align: left;
  padding: 0;
}

.tile-fallback-img,
.tile-media {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.video-tile-scrim {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 94px;
  background: linear-gradient(180deg, transparent 0%, rgba(0, 0, 0, 0.8) 100%);
}

.video-play-badge {
  position: absolute;
  top: 10px;
  right: 10px;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.45);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.video-tile-meta {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 12px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.video-tile-author {
  color: rgba(255, 255, 255, 0.78);
  font-size: 11px;
}

.video-tile-caption {
  color: #ffffff;
  font-size: 14px;
  font-weight: 700;
  line-height: 1.3;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.status-wrap {
  padding: 36px 0;
  display: flex;
  justify-content: center;
}

.qumi-status-card {
  width: 100%;
  max-width: 360px;
  background: #ffffff;
  border: 1px solid var(--card-border, #ebeff5);
  border-radius: 18px;
  padding: 28px 24px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 10px;
}

.status-icon-circle {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background: var(--accent-soft, #f1ecff);
  color: var(--accent, #7044d8);
  display: flex;
  align-items: center;
  justify-content: center;
}

.qumi-status-card h3 {
  margin: 0;
  color: var(--ink, #171a20);
  font-size: 16px;
  font-weight: 600;
}

.qumi-status-card p {
  margin: 0;
  color: var(--muted, #6b7382);
  font-size: 13px;
}

.status-action-btn {
  margin-top: 4px;
  height: 42px;
  padding: 0 24px;
  border-radius: 999px;
  background: var(--accent, #7044d8);
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
}

.load-more-row {
  display: flex;
  justify-content: center;
  padding-top: 14px;
}

.text-more-btn {
  padding: 8px 18px;
  color: var(--accent, #7044d8);
  font-size: 13px;
  font-weight: 600;
}

/* ==================== 全屏播放器样式 ==================== */
.video-stage-page {
  position: relative;
  height: 100dvh;
  background: #000000;
  color: #ffffff;
  overflow: hidden;
}

.video-topbar {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 30;
  padding: calc(10px + var(--safe-top)) 14px 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: linear-gradient(180deg, rgba(0, 0, 0, 0.56) 0%, transparent 100%);
}

.top-circle-btn {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.42);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.viewer-mode-switch {
  display: flex;
  align-items: center;
  gap: 20px;
}

.mode-tab {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  color: rgba(255, 255, 255, 0.68);
  font-size: 16px;
  font-weight: 500;
}

.mode-tab.active {
  color: #ffffff;
  font-size: 17px;
  font-weight: 700;
}

.mode-dot {
  width: 22px;
  height: 3px;
  border-radius: 999px;
  background: #ffffff;
}

.post-video-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 12px;
  border-radius: 999px;
  background: rgba(112, 68, 216, 0.9);
  color: #ffffff;
  font-size: 12px;
  font-weight: 600;
}

.snap-feed {
  height: 100dvh;
  overflow-y: auto;
  scroll-snap-type: y mandatory;
}

.snap-slide {
  position: relative;
  height: 100dvh;
  scroll-snap-align: start;
  background: #000000;
}

.slide-player {
  width: 100%;
  height: 100%;
}

/* 右侧互动浮栏 */
.right-rail {
  position: absolute;
  right: 12px;
  bottom: calc(92px + var(--safe-bottom));
  z-index: 20;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
}

.avatar-cluster {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-bottom: 6px;
}

.rail-avatar {
  padding: 0;
  border-radius: 50%;
  border: 1.5px solid #ffffff;
  overflow: hidden;
}

.live-avatar-tag {
  margin-top: -10px;
  padding: 2px 7px;
  border-radius: 999px;
  background: #ff3d78;
  border: 1px solid #ffffff;
  color: #ffffff;
  font-size: 10px;
  font-weight: 700;
}

.rail-follow-badge {
  margin-top: -11px;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--accent, #7044d8);
  border: 1px solid #ffffff;
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
}

.rail-follow-badge.followed {
  background: #2b2e36;
}

.rail-action {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  color: #ffffff;
}

.rail-circle {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.42);
  border: 1px solid rgba(255, 255, 255, 0.18);
  display: flex;
  align-items: center;
  justify-content: center;
}

.rail-count {
  font-size: 12px;
  font-weight: 500;
}

/* 底部文案 */
.slide-caption {
  position: absolute;
  left: 16px;
  right: 84px;
  bottom: calc(28px + var(--safe-bottom));
  z-index: 20;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.author-handle {
  align-self: flex-start;
  padding: 0;
  color: #ffffff;
  font-size: 16px;
  font-weight: 700;
}

.caption-text {
  margin: 0;
  font-size: 14px;
  line-height: 20px;
  color: rgba(255, 255, 255, 0.92);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.swipe-hint {
  position: fixed;
  left: 50%;
  bottom: calc(10px + var(--safe-bottom));
  transform: translateX(-50%);
  padding: 4px 12px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.45);
  color: rgba(255, 255, 255, 0.8);
  font-size: 11px;
  pointer-events: none;
  z-index: 22;
}

.more-footer {
  padding: 20px;
  display: flex;
  justify-content: center;
}

.more-btn {
  padding: 10px 20px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.16);
  color: #ffffff;
  font-size: 13px;
}

/* 评论弹出时顶部迷你预览 */
.mini-preview-bar {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  height: 23dvh;
  z-index: 905;
  background: #000000;
  display: flex;
  align-items: center;
  justify-content: center;
}

.mini-preview-video {
  width: 100%;
  height: 100%;
}

.sheet-comments {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sheet-top-jump {
  display: flex;
  justify-content: flex-end;
}

.jump-detail-btn {
  color: var(--accent, #7044d8);
  font-size: 12px;
  font-weight: 600;
}

.sheet-empty {
  padding: 28px 0;
  text-align: center;
  color: var(--muted, #6b7382);
  font-size: 13px;
}

.sheet-list {
  max-height: 44dvh;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.sheet-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.sheet-meta strong {
  font-size: 13px;
  color: var(--ink, #171a20);
}

.sheet-meta strong span {
  margin-left: 8px;
  font-size: 11px;
  font-weight: 400;
  color: var(--muted, #6b7382);
}

.sheet-meta p {
  margin: 3px 0 0;
  font-size: 13px;
  color: #2b2735;
}

.quick-form {
  display: flex;
  gap: 8px;
  padding-top: 4px;
}

.quick-input {
  flex: 1;
  height: 42px;
  padding: 0 14px;
  border-radius: 999px;
  background: #f5f4f8;
  border: 1px solid #eae6f1;
  color: var(--ink, #171a20);
  font-size: 14px;
  outline: none;
}

.quick-send {
  height: 42px;
  padding: 0 16px;
  border-radius: 999px;
  background: var(--accent, #7044d8);
  color: #ffffff;
  font-size: 13px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.quick-send:disabled {
  opacity: 0.5;
}

.spin {
  animation: qumi-spin 0.9s linear infinite;
}

@keyframes qumi-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
