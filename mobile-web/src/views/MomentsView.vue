<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  Bell,
  Bookmark,
  CheckCircle2,
  Eye,
  EyeOff,
  Film,
  Heart,
  Info,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import AuthedMedia from '@/components/AuthedMedia.vue';
import BottomSheet from '@/components/BottomSheet.vue';
import MomentComposerModal from '@/components/MomentComposerModal.vue';
import UserAvatar from '@/components/UserAvatar.vue';
import MainTabLayout from '@/layouts/MainTabLayout.vue';
import { cacheMoment, cacheMoments } from '@/stores/momentCache';
import { useSessionStore } from '@/stores/session';
import type { MomentComment, MomentPost } from '@/types/platform';
import { businessStatusLabel, formatRelativeTime } from '@/utils/money';

const router = useRouter();
const session = useSessionStore();

const activeTab = ref<'all' | 'following'>('all');
const posts = ref<MomentPost[]>([]);
const nextCursor = ref('');
const loading = ref(false);
const loadingMore = ref(false);
const errorText = ref<string | null>(null);
const composerOpen = ref(false);

// 全屏图片预览（对齐 QumiMomentMedia.kt）
const previewImageSrc = ref<string | null>(null);

// 快捷评论抽屉（对齐 QumiMomentCommentsSheet）
const commentSheetPost = ref<MomentPost | null>(null);
const sheetComments = ref<MomentComment[]>([]);
const sheetCommentsLoading = ref(false);
const sheetDraft = ref('');
const sheetSending = ref(false);
const sheetReplyTarget = ref<MomentComment | null>(null);

// 可拖拽悬浮发布按钮位移（对齐 QumiMomentsScreen fabOffset）
const fabOffset = ref({ x: 0, y: 0 });
let dragStart: { x: number; y: number; ox: number; oy: number; moved: boolean } | null = null;

function onFabPointerDown(e: PointerEvent) {
  const el = e.currentTarget as HTMLElement;
  el.setPointerCapture(e.pointerId);
  dragStart = {
    x: e.clientX,
    y: e.clientY,
    ox: fabOffset.value.x,
    oy: fabOffset.value.y,
    moved: false,
  };
}

function onFabPointerMove(e: PointerEvent) {
  if (!dragStart) return;
  const dx = e.clientX - dragStart.x;
  const dy = e.clientY - dragStart.y;
  if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
    dragStart.moved = true;
  }
  fabOffset.value = {
    x: Math.max(-260, Math.min(20, dragStart.ox + dx)),
    y: Math.max(-420, Math.min(40, dragStart.oy + dy)),
  };
}

function onFabPointerUp() {
  if (!dragStart) return;
  const wasMoved = dragStart.moved;
  dragStart = null;
  if (!wasMoved) {
    composerOpen.value = true;
  }
}

async function loadMoments(reset = true) {
  if (!session.token) return;
  if (reset) {
    loading.value = true;
    errorText.value = null;
  } else {
    loadingMore.value = true;
  }
  try {
    const res = await platformApi.moments(session.token, activeTab.value, {
      beforeId: reset ? undefined : nextCursor.value || undefined,
    });
    cacheMoments(res.moments);
    posts.value = reset ? res.moments : [...posts.value, ...res.moments];
    nextCursor.value = res.nextCursor;
  } catch (err) {
    if (reset) errorText.value = err instanceof Error ? err.message : '动态加载失败';
  } finally {
    loading.value = false;
    loadingMore.value = false;
  }
}

function switchTab(tab: 'all' | 'following') {
  if (activeTab.value === tab) return;
  activeTab.value = tab;
  nextCursor.value = '';
  void loadMoments(true);
}

async function toggleFollow(post: MomentPost) {
  if (!session.token) return;
  try {
    const next = await platformApi.setFollowing(session.token, post.userId, !post.isFollowing);
    posts.value = posts.value.map((p) =>
      p.userId === post.userId ? { ...p, isFollowing: next } : p,
    );
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '关注操作失败');
  }
}

async function toggleLike(post: MomentPost) {
  if (!session.token) return;
  const next = !post.isLiked;
  const prev = { liked: post.isLiked, count: post.likeCount };
  post.isLiked = next;
  post.likeCount = Math.max(0, post.likeCount + (next ? 1 : -1));
  cacheMoment(post);
  try {
    await platformApi.likeMoment(session.token, post.id, next);
  } catch (err) {
    post.isLiked = prev.liked;
    post.likeCount = prev.count;
    session.showToast(err instanceof Error ? err.message : '点赞失败');
  }
}

async function toggleFavorite(post: MomentPost) {
  if (!session.token) return;
  const next = !post.isFavorited;
  const prev = { favorited: post.isFavorited, count: post.favoriteCount };
  post.isFavorited = next;
  post.favoriteCount = Math.max(0, post.favoriteCount + (next ? 1 : -1));
  cacheMoment(post);
  try {
    await platformApi.favoriteMoment(session.token, post.id, next);
  } catch (err) {
    post.isFavorited = prev.favorited;
    post.favoriteCount = prev.count;
    session.showToast(err instanceof Error ? err.message : '收藏失败');
  }
}

async function toggleHidden(post: MomentPost) {
  if (!session.token) return;
  try {
    const next = !post.hidden;
    await platformApi.setMomentHidden(session.token, post.id, next);
    post.hidden = next;
    cacheMoment(post);
    session.showToast(next ? '已设为仅自己可见' : '已恢复公开展示');
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '状态切换失败');
  }
}

async function removePost(post: MomentPost) {
  if (!session.token) return;
  try {
    await platformApi.deleteMoment(session.token, post.id);
    posts.value = posts.value.filter((p) => p.id !== post.id);
    session.showToast('动态已删除');
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '删除失败');
  }
}

function openDetail(post: MomentPost) {
  cacheMoment(post);
  void router.push(`/moments/${post.id}`);
}

function jumpSheetToDetail() {
  const target = commentSheetPost.value;
  commentSheetPost.value = null;
  if (target) openDetail(target);
}

async function openCommentSheet(post: MomentPost) {
  commentSheetPost.value = post;
  sheetReplyTarget.value = null;
  sheetDraft.value = '';
  sheetComments.value = [];
  if (!session.token) return;
  sheetCommentsLoading.value = true;
  try {
    const res = await platformApi.momentComments(session.token, post.id);
    sheetComments.value = res.comments;
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '评论加载失败');
  } finally {
    sheetCommentsLoading.value = false;
  }
}

async function submitSheetComment() {
  const post = commentSheetPost.value;
  const text = sheetDraft.value.trim();
  if (!post || !text || !session.token || sheetSending.value) return;
  sheetSending.value = true;
  try {
    const added = await platformApi.postMomentComment(session.token, post.id, text, {
      replyToCommentId: sheetReplyTarget.value?.id || null,
    });
    sheetComments.value = [added, ...sheetComments.value];
    post.commentCount += 1;
    cacheMoment(post);
    sheetDraft.value = '';
    sheetReplyTarget.value = null;
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '发送评论失败');
  } finally {
    sheetSending.value = false;
  }
}

function onPublished(post: MomentPost) {
  posts.value = [post, ...posts.value];
}

onMounted(() => {
  void loadMoments(true);
});
</script>

<template>
  <MainTabLayout>
    <div class="moments-page">
      <!-- 顶部 230dp 极光漫反射背景（对齐 QumiMomentsScreen） -->
      <div class="moments-aurora-backdrop" aria-hidden="true" />

      <header class="moments-header">
        <div class="qumi-container header-row">
          <!-- 全部 / 关注 标签栏（对齐 QumiMomentsScreen 21sp/17sp + 24x3dp 指示条） -->
          <div class="tab-switch">
            <button
              type="button"
              class="m-tab qumi-press"
              :class="{ active: activeTab === 'all' }"
              @click="switchTab('all')"
            >
              <span>全部</span>
              <span class="tab-bar" />
            </button>
            <button
              type="button"
              class="m-tab qumi-press"
              :class="{ active: activeTab === 'following' }"
              @click="switchTab('following')"
            >
              <span>关注</span>
              <span class="tab-bar" />
            </button>
          </div>

          <div class="header-actions">
            <button
              type="button"
              class="icon-circle qumi-press"
              aria-label="刷新动态"
              @click="loadMoments(true)"
            >
              <RefreshCw :size="19" :class="{ spin: loading }" />
            </button>
            <button
              type="button"
              class="icon-circle qumi-press"
              aria-label="系统公告"
              @click="router.push('/messages/announcements')"
            >
              <Bell :size="20" />
            </button>
          </div>
        </div>

        <!-- 快捷副栏：保留小视频、互动消息、打卡任务与搜人入口 -->
        <div class="qumi-container sub-strip">
          <button type="button" class="strip-btn qumi-press" @click="router.push('/messages/interactions')">
            <MessageCircle :size="13" />
            <span>互动消息</span>
          </button>
          <button type="button" class="strip-btn qumi-press" @click="router.push('/mine/tasks')">
            <CheckCircle2 :size="13" />
            <span>每日打卡</span>
          </button>
          <button type="button" class="strip-btn qumi-press" @click="router.push('/videos')">
            <Film :size="13" />
            <span>小视频</span>
          </button>
          <button type="button" class="strip-btn qumi-press" @click="router.push('/search')">
            <Search :size="13" />
            <span>找人</span>
          </button>
        </div>
      </header>

      <div class="qumi-container feed-body">
        <!-- 骨架屏（对齐 QumiListSkeleton） -->
        <div v-if="loading && posts.length === 0" class="loading-stack">
          <div v-for="i in 4" :key="i" class="skeleton-card qumi-skeleton" />
        </div>

        <!-- 错误状态（对齐 QumiStatusCard） -->
        <div v-else-if="errorText && posts.length === 0" class="status-wrap">
          <div class="qumi-status-card">
            <div class="status-icon-circle">
              <Info :size="26" />
            </div>
            <h3>加载失败</h3>
            <p>{{ errorText }}</p>
            <button type="button" class="status-action-btn qumi-press" @click="loadMoments(true)">
              重试
            </button>
          </div>
        </div>

        <!-- 空状态（对齐 QumiMomentsScreen 空态 + 立即发布按钮） -->
        <div v-else-if="posts.length === 0" class="status-wrap">
          <div class="qumi-status-card">
            <div class="status-icon-circle">
              <MessageCircle :size="26" />
            </div>
            <h3>{{ activeTab === 'following' ? '还没有关注的动态' : '暂无动态' }}</h3>
            <p>发布一条动态，和大家打个招呼吧</p>
            <button
              type="button"
              class="status-action-btn qumi-press"
              @click="composerOpen = true"
            >
              立即发布
            </button>
          </div>
        </div>

        <!-- 动态卡片流（对齐 QumiMomentsScreen 18dp 圆角 + 15dp 内边距） -->
        <article
          v-for="post in posts"
          v-else
          :key="post.id"
          class="post-card qumi-card"
        >
          <div class="post-head">
            <button
              type="button"
              class="author-trigger"
              @click="router.push(`/user/${post.userId}`)"
            >
              <UserAvatar :avatar="post.avatar" :name="post.username" :size="42" />
              <div class="author-meta">
                <strong>{{ post.username }}</strong>
                <div v-if="post.reviewStatus !== 'APPROVED' || post.hidden" class="author-tags">
                  <span v-if="post.reviewStatus !== 'APPROVED'" class="status-tag">
                    {{ businessStatusLabel(post.reviewStatus) }}
                  </span>
                  <span v-if="post.hidden" class="status-tag muted">仅自己可见</span>
                </div>
              </div>
            </button>

            <div class="head-right">
              <button
                v-if="post.userId !== session.user?.id"
                type="button"
                class="mini-follow qumi-press"
                :class="{ followed: post.isFollowing }"
                @click="toggleFollow(post)"
              >
                {{ post.isFollowing ? '已关注' : '+ 关注' }}
              </button>

              <!-- 右侧渐变私信/消息胶囊（对齐 QumiMomentsScreen #E0D1FF->#F2ECFF + 22dp 圆形图标） -->
              <button
                type="button"
                class="dm-gradient-pill qumi-press"
                @click="
                  post.userId === session.user?.id
                    ? router.push('/messages/interactions')
                    : router.push(`/messages/chat/${post.userId}`)
                "
              >
                <span class="dm-pill-circle">
                  <MessageCircle :size="12" />
                </span>
                <span>{{ post.userId === session.user?.id ? '消息' : '私信' }}</span>
              </button>
            </div>
          </div>

          <!-- 正文与 168dp 0.7 纵横比媒体（对齐 QumiMomentMedia） -->
          <div class="post-click-area" @click="openDetail(post)">
            <p v-if="post.content" class="post-text">{{ post.content }}</p>

            <div
              v-if="post.mediaPath"
              class="post-media-box"
              @click.stop="
                post.mediaKind === 'image'
                  ? (previewImageSrc = post.mediaPath)
                  : openDetail(post)
              "
            >
              <AuthedMedia
                :src="post.mediaPath"
                :kind="post.mediaKind === 'video' ? 'video' : 'image'"
                :controls="post.mediaKind === 'video'"
                :alt="post.username"
                class="post-media-inner"
              />
            </div>
          </div>

          <!-- 底部时间与点赞/评论/操作栏（对齐 QumiMomentsScreen L492-538） -->
          <div class="post-bottom-row">
            <span class="post-time">{{ formatRelativeTime(post.createdAt) }}</span>

            <div class="post-actions">
              <button
                type="button"
                class="act-btn qumi-press"
                :class="{ liked: post.isLiked }"
                @click="toggleLike(post)"
              >
                <Heart :size="18" :fill="post.isLiked ? 'currentColor' : 'none'" />
                <span>{{ post.likeCount }}</span>
              </button>

              <button
                type="button"
                class="act-btn qumi-press"
                @click="openCommentSheet(post)"
              >
                <MessageCircle :size="18" />
                <span>{{ post.commentCount }}</span>
              </button>

              <button
                type="button"
                class="act-btn qumi-press"
                :class="{ fav: post.isFavorited }"
                @click="toggleFavorite(post)"
              >
                <Bookmark :size="17" :fill="post.isFavorited ? 'currentColor' : 'none'" />
                <span v-if="post.favoriteCount">{{ post.favoriteCount }}</span>
              </button>

              <template v-if="post.userId === session.user?.id">
                <button
                  type="button"
                  class="act-btn icon-only qumi-press"
                  :title="post.hidden ? '恢复公开' : '设为私密'"
                  @click="toggleHidden(post)"
                >
                  <EyeOff v-if="!post.hidden" :size="16" />
                  <Eye v-else :size="16" />
                </button>
                <button
                  type="button"
                  class="act-btn icon-only danger qumi-press"
                  title="删除动态"
                  @click="removePost(post)"
                >
                  <Trash2 :size="16" />
                </button>
              </template>
            </div>
          </div>
        </article>

        <div v-if="nextCursor" class="load-more-wrap">
          <button
            type="button"
            class="load-more-btn qumi-press"
            :disabled="loadingMore"
            @click="loadMoments(false)"
          >
            {{ loadingMore ? '加载中…' : '加载更多' }}
          </button>
        </div>
      </div>

      <!-- 48dp 可拖拽悬浮发布按钮（对齐 QumiMomentsScreen Draggable FAB） -->
      <button
        type="button"
        class="fab-post"
        aria-label="发布动态"
        :style="{ transform: `translate(${fabOffset.x}px, ${fabOffset.y}px)` }"
        @pointerdown="onFabPointerDown"
        @pointermove="onFabPointerMove"
        @pointerup="onFabPointerUp"
      >
        <Plus :size="24" />
      </button>

      <!-- 快捷评论底部面板（对齐 QumiMomentCommentsSheet） -->
      <BottomSheet
        :open="Boolean(commentSheetPost)"
        :title="commentSheetPost ? `评论 (${commentSheetPost.commentCount})` : '评论'"
        @dismiss="commentSheetPost = null"
      >
        <div v-if="commentSheetPost" class="sheet-comments-wrap">
          <div class="sheet-top-bar">
            <button
              type="button"
              class="detail-jump-link"
              @click="jumpSheetToDetail"
            >
              查看动态详情与多图评论 &gt;
            </button>
          </div>

          <div v-if="sheetCommentsLoading" class="sheet-empty">正在加载评论…</div>
          <div v-else-if="sheetComments.length === 0" class="sheet-empty">
            还没有评论，快来抢沙发吧
          </div>
          <div v-else class="sheet-comment-list">
            <div v-for="c in sheetComments" :key="c.id" class="sheet-comment-row">
              <UserAvatar
                :avatar="c.avatar"
                :name="c.username"
                :size="34"
                @click="
                  commentSheetPost = null;
                  router.push(`/user/${c.userId}`);
                "
              />
              <div class="sheet-comment-main">
                <div class="sheet-comment-head">
                  <strong>{{ c.username }}</strong>
                  <span>{{ formatRelativeTime(c.createdAt) }}</span>
                </div>
                <p v-if="c.replyToUsername" class="sheet-reply-tag">
                  回复 {{ c.replyToUsername }}
                </p>
                <p v-if="c.content" class="sheet-comment-text">{{ c.content }}</p>
                <button
                  type="button"
                  class="sheet-reply-btn"
                  @click="sheetReplyTarget = c"
                >
                  回复
                </button>
              </div>
            </div>
          </div>

          <div v-if="sheetReplyTarget" class="sheet-replying-bar">
            <span>正在回复 {{ sheetReplyTarget.username }}</span>
            <button type="button" @click="sheetReplyTarget = null">
              <X :size="14" />
            </button>
          </div>

          <form class="sheet-composer" @submit.prevent="submitSheetComment">
            <input
              v-model="sheetDraft"
              type="text"
              maxlength="500"
              :placeholder="
                sheetReplyTarget
                  ? `回复 ${sheetReplyTarget.username}…`
                  : '发条评论，一起讨论'
              "
            />
            <button
              type="submit"
              class="sheet-send-btn qumi-press"
              :disabled="sheetSending || !sheetDraft.trim()"
            >
              <Send :size="15" />
              <span>发送</span>
            </button>
          </form>
        </div>
      </BottomSheet>

      <!-- 全屏图片预览灯箱（对齐 QumiMomentMedia 全屏 Dialog） -->
      <Teleport to="body">
        <div
          v-if="previewImageSrc"
          class="media-lightbox"
          @click="previewImageSrc = null"
        >
          <button
            type="button"
            class="lightbox-close"
            aria-label="关闭预览"
            @click.stop="previewImageSrc = null"
          >
            <X :size="22" />
          </button>
          <div class="lightbox-inner" @click.stop>
            <AuthedMedia :src="previewImageSrc" kind="image" object-fit="contain" />
          </div>
        </div>
      </Teleport>

      <MomentComposerModal
        :open="composerOpen"
        @dismiss="composerOpen = false"
        @published="onPublished"
      />
    </div>
  </MainTabLayout>
</template>

<style scoped>
.moments-page {
  position: relative;
  min-height: 100%;
  background: var(--canvas, #f5f6f8);
  padding-bottom: 88px;
}

.moments-aurora-backdrop {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 230px;
  background:
    linear-gradient(180deg, rgba(245, 246, 248, 0) 0%, #f5f6f8 100%),
    linear-gradient(135deg, #f3eaff 0%, #eaf3ff 50%, #ffebf2 100%);
  pointer-events: none;
  z-index: 0;
}

.moments-header {
  position: sticky;
  top: 0;
  z-index: 15;
  padding-top: var(--safe-top);
  background: rgba(245, 246, 248, 0.75);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
}

.header-row {
  height: 56px;
  padding-inline: 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.tab-switch {
  display: flex;
  align-items: flex-end;
  gap: 24px;
}

.m-tab {
  padding: 4px 0 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  font-size: 17px;
  font-weight: 500;
  color: var(--muted, #6b7382);
  line-height: 1.15;
}

.m-tab.active {
  font-size: 21px;
  font-weight: 700;
  color: var(--ink, #171a20);
}

.tab-bar {
  width: 24px;
  height: 3px;
  border-radius: 999px;
  background: transparent;
}

.m-tab.active .tab-bar {
  background: var(--accent, #7044d8);
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 4px;
}

.icon-circle {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  color: var(--ink, #171a20);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.sub-strip {
  padding: 0 16px 8px;
  display: flex;
  gap: 8px;
  overflow-x: auto;
}

.strip-btn {
  padding: 5px 11px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.78);
  border: 1px solid var(--card-border, #ebeff5);
  font-size: 12px;
  font-weight: 600;
  color: var(--muted, #6b7382);
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
}

.feed-body {
  position: relative;
  z-index: 1;
  padding: 6px 16px 24px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.loading-stack {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.skeleton-card {
  height: 168px;
  border-radius: 18px;
}

/* 状态卡片 */
.status-wrap {
  padding: 20px 0;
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

/* 动态卡片（对齐 QumiMomentsScreen：18dp 圆角 + 15dp 内边距） */
.post-card {
  border-radius: 18px;
  padding: 15px;
  display: flex;
  flex-direction: column;
}

.post-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.author-trigger {
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
  min-width: 0;
}

.author-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.author-meta strong {
  font-size: 15px;
  font-weight: 600;
  color: var(--ink, #171a20);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.author-tags {
  display: flex;
  gap: 4px;
}

.status-tag {
  padding: 1px 6px;
  border-radius: 6px;
  background: #fff3e0;
  color: #b45309;
  font-size: 10px;
  font-weight: 600;
}

.status-tag.muted {
  background: #eef0f4;
  color: var(--muted, #6b7382);
}

.head-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.mini-follow {
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--accent-soft, #f1ecff);
  color: var(--accent, #7044d8);
  font-size: 12px;
  font-weight: 600;
}

.mini-follow.followed {
  background: #f0f2f5;
  color: var(--muted, #6b7382);
}

/* 右上角私信/消息渐变胶囊（对齐 QumiMomentsScreen L466-481） */
.dm-gradient-pill {
  padding: 4px 10px 4px 5px;
  border-radius: 999px;
  background: linear-gradient(90deg, #e0d1ff 0%, #f2ecff 100%);
  color: var(--accent, #7044d8);
  font-size: 12px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.dm-pill-circle {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.9);
  color: var(--accent, #7044d8);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.post-click-area {
  cursor: pointer;
  margin-top: 10px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.post-text {
  margin: 0;
  font-size: 15px;
  line-height: 21px;
  color: var(--ink, #171a20);
  white-space: pre-wrap;
  word-break: break-word;
}

/* 168dp 宽、0.7 纵横比、8dp 圆角媒体缩略框（对齐 QumiMomentMedia） */
.post-media-box {
  width: 168px;
  aspect-ratio: 0.7;
  border-radius: 8px;
  overflow: hidden;
  background: #14191d;
}

.post-media-inner {
  width: 100%;
  height: 100%;
}

.post-bottom-row {
  margin-top: 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.post-time {
  color: var(--muted, #6b7382);
  font-size: 12px;
}

.post-actions {
  display: flex;
  align-items: center;
  gap: 14px;
}

.act-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--muted, #6b7382);
  font-size: 13px;
  padding: 2px 0;
}

.act-btn.liked {
  color: #e94755;
}

.act-btn.fav {
  color: #f59e0b;
}

.act-btn.danger {
  color: #e94755;
}

.load-more-wrap {
  display: flex;
  justify-content: center;
  padding: 6px 0;
}

.load-more-btn {
  padding: 8px 18px;
  border-radius: 999px;
  color: var(--accent, #7044d8);
  font-size: 13px;
  font-weight: 600;
}

/* 48dp 悬浮发布按钮（对齐 QumiMomentsScreen） */
.fab-post {
  position: fixed;
  right: 18px;
  bottom: calc(82px + var(--safe-bottom));
  z-index: 30;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background: var(--accent, #7044d8);
  color: #ffffff;
  box-shadow: 0 8px 20px rgba(112, 68, 216, 0.36);
  display: flex;
  align-items: center;
  justify-content: center;
  touch-action: none;
  user-select: none;
}

/* 评论抽屉 */
.sheet-comments-wrap {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sheet-top-bar {
  display: flex;
  justify-content: flex-end;
}

.detail-jump-link {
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

.sheet-comment-list {
  max-height: 46dvh;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.sheet-comment-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.sheet-comment-main {
  flex: 1;
  min-width: 0;
}

.sheet-comment-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: var(--muted, #6b7382);
}

.sheet-comment-head strong {
  color: var(--ink, #171a20);
  font-size: 13px;
}

.sheet-reply-tag {
  margin: 2px 0 0;
  color: var(--accent, #7044d8);
  font-size: 12px;
}

.sheet-comment-text {
  margin: 4px 0;
  color: var(--ink, #171a20);
  font-size: 14px;
  line-height: 1.4;
}

.sheet-reply-btn {
  padding: 0;
  color: var(--accent, #7044d8);
  font-size: 12px;
  font-weight: 600;
}

.sheet-replying-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 12px;
  border-radius: 10px;
  background: var(--accent-soft, #f1ecff);
  color: var(--accent, #7044d8);
  font-size: 12px;
}

.sheet-composer {
  display: flex;
  gap: 8px;
  padding-top: 4px;
}

.sheet-composer input {
  flex: 1;
  height: 42px;
  padding: 0 14px;
  border-radius: 999px;
  border: 1px solid #eae6f1;
  background: #f5f4f8;
  font-size: 14px;
  color: var(--ink, #171a20);
  outline: none;
}

.sheet-send-btn {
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

.sheet-send-btn:disabled {
  opacity: 0.5;
}

/* 全屏图片预览 */
.media-lightbox {
  position: fixed;
  inset: 0;
  z-index: 1100;
  background: rgba(0, 0, 0, 0.94);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.lightbox-close {
  position: absolute;
  top: calc(16px + var(--safe-top));
  right: 16px;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.16);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
}

.lightbox-inner {
  width: 100%;
  max-width: 540px;
  max-height: 85dvh;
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
