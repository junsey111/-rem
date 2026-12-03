<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  ArrowLeft,
  Bookmark,
  Flag,
  Heart,
  ImagePlus,
  MessageCircle,
  RefreshCw,
  Smile,
  X,
} from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import AuthedMedia from '@/components/AuthedMedia.vue';
import ModalDialog from '@/components/ModalDialog.vue';
import UserAvatar from '@/components/UserAvatar.vue';
import { cacheMoment, cacheMoments, getCachedMoment } from '@/stores/momentCache';
import { useSessionStore } from '@/stores/session';
import type { MomentComment, MomentPost } from '@/types/platform';
import { formatRelativeTime } from '@/utils/money';

const route = useRoute();
const router = useRouter();
const session = useSessionStore();

const momentId = computed(() => String(route.params.id || '').trim());
const post = ref<MomentPost | null>(null);
const postLoading = ref(true);

const comments = ref<MomentComment[]>([]);
const nextCursor = ref('');
const commentsLoading = ref(false);
const repliesMap = ref<Record<string, MomentComment[]>>({});
const expandedReplies = ref<Record<string, boolean>>({});

const replyTarget = ref<MomentComment | null>(null);
const draft = ref('');
const inputFocused = ref(false);
const showEmojiStrip = ref(false);
const commentImage = ref<File | null>(null);
const commentImagePreview = ref<string | null>(null);
const sending = ref(false);
const fileInputRef = ref<HTMLInputElement | null>(null);

// 删除评论确认弹窗（对齐 QumiMomentDetailScreen AlertDialog）
const pendingDelete = ref<{ comment: MomentComment; parentRootId?: string } | null>(null);
const deleteBusy = ref(false);

// 全屏图片预览（对齐 QumiMomentMedia & QumiCommentImage）
const lightboxImageSrc = ref<string | null>(null);

// 贴图表情与完整 Emoji 网格（对齐 QumiAccountScreens.kt chatEmojis & QumiEmojiStrip）
const stickerEmojis = [
  { src: '/assets/emoji_grin.png', char: '😀' },
  { src: '/assets/emoji_smile.png', char: '😊' },
  { src: '/assets/emoji_joy.png', char: '😂' },
  { src: '/assets/emoji_wink.png', char: '😉' },
  { src: '/assets/emoji_heart_eyes.png', char: '😍' },
];

const emojiList = Array.from(
  new Set(
    '😀 😃 😄 😁 😆 😅 😂 🤣 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😗 😙 😚 😋 😛 😝 😜 🤪 🤨 🧐 🤓 😎 🥳 😏 😒 😞 😔 😟 😕 🙁 ☹️ 😣 😖 😫 😩 🥺 😢 😭 😤 😠 😡 🤯 😳 🥵 🥶 😱 😨 😰 😥 😓 🤗 🤔 🤭 🤫 🤥 😶 😐 😑 😬 🙄 😯 😦 😧 😮 😲 🥱 😴 🤤 😪 😵 🤐 🥴 🤢 🤮 🤧 😷 🤒 🤕 👍 👎 👏 🙌 👐 🤝 🙏 💪 👋 ✌️ 🤟 ❤️ 💜 💛 💕 💖 💗 💓 💞 💯 🔥 🎉 🎁 🌹 🌸 🌙 ⭐ ☀️ 🍀'.split(
      ' ',
    ),
  ),
);

function insertEmoji(char: string) {
  if (draft.value.length + char.length <= 500) {
    draft.value += char;
  }
}

async function resolvePostFallback(): Promise<MomentPost | null> {
  if (!session.token) return null;
  for (const scope of ['all', 'video', 'mine'] as const) {
    let cursor = '';
    for (let page = 0; page < 3; page++) {
      const res = await platformApi.moments(session.token, scope, {
        beforeId: cursor || undefined,
      });
      cacheMoments(res.moments);
      const hit = res.moments.find((m) => m.id === momentId.value);
      if (hit) return hit;
      if (!res.nextCursor) break;
      cursor = res.nextCursor;
    }
  }
  return null;
}

async function loadPostAndComments() {
  if (!momentId.value) return;
  postLoading.value = true;
  post.value = getCachedMoment(momentId.value);
  if (!post.value) {
    try {
      post.value = await resolvePostFallback();
    } catch {
      // 忽略拉取异常
    }
  }
  postLoading.value = false;
  await loadComments(true);
}

async function loadComments(reset = true) {
  if (!session.token || !momentId.value) return;
  commentsLoading.value = true;
  try {
    const res = await platformApi.momentComments(
      session.token,
      momentId.value,
      reset ? '' : nextCursor.value,
    );
    comments.value = reset ? res.comments : [...comments.value, ...res.comments];
    nextCursor.value = res.nextCursor;
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '评论加载失败');
  } finally {
    commentsLoading.value = false;
  }
}

async function loadReplies(comment: MomentComment) {
  if (!session.token || !momentId.value) return;
  const open = !expandedReplies.value[comment.id];
  expandedReplies.value = { ...expandedReplies.value, [comment.id]: open };
  if (open && !repliesMap.value[comment.id]) {
    try {
      const res = await platformApi.momentCommentReplies(
        session.token,
        momentId.value,
        comment.id,
      );
      repliesMap.value = { ...repliesMap.value, [comment.id]: res.replies };
    } catch (err) {
      session.showToast(err instanceof Error ? err.message : '回复加载失败');
    }
  }
}

async function toggleLike() {
  if (!session.token || !post.value) return;
  const p = post.value;
  const next = !p.isLiked;
  p.isLiked = next;
  p.likeCount = Math.max(0, p.likeCount + (next ? 1 : -1));
  cacheMoment(p);
  try {
    await platformApi.likeMoment(session.token, p.id, next);
  } catch {
    p.isLiked = !next;
    p.likeCount = Math.max(0, p.likeCount + (next ? -1 : 1));
  }
}

async function toggleFavorite() {
  if (!session.token || !post.value) return;
  const p = post.value;
  const next = !p.isFavorited;
  p.isFavorited = next;
  p.favoriteCount = Math.max(0, p.favoriteCount + (next ? 1 : -1));
  cacheMoment(p);
  try {
    await platformApi.favoriteMoment(session.token, p.id, next);
  } catch {
    p.isFavorited = !next;
    p.favoriteCount = Math.max(0, p.favoriteCount + (next ? -1 : 1));
  }
}

function onCommentFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) {
    session.showToast('评论图片不能超过 5MB');
    return;
  }
  clearCommentImage();
  commentImage.value = file;
  commentImagePreview.value = URL.createObjectURL(file);
}

function clearCommentImage() {
  if (commentImagePreview.value) {
    URL.revokeObjectURL(commentImagePreview.value);
    commentImagePreview.value = null;
  }
  commentImage.value = null;
}

async function handleSendComment() {
  const text = draft.value.trim();
  if (!session.token || !momentId.value || sending.value) return;
  if (!text && !commentImage.value) return;

  sending.value = true;
  const replyTo = replyTarget.value;
  try {
    const added = await platformApi.postMomentComment(session.token, momentId.value, text, {
      replyToCommentId: replyTo?.id || null,
      imageFile: commentImage.value || undefined,
    });
    if (replyTo) {
      const rootId = replyTo.parentId || replyTo.id;
      repliesMap.value = {
        ...repliesMap.value,
        [rootId]: [...(repliesMap.value[rootId] || []), added],
      };
      expandedReplies.value = { ...expandedReplies.value, [rootId]: true };
      const root = comments.value.find((c) => c.id === rootId);
      if (root) root.replyCount += 1;
    } else {
      comments.value = [added, ...comments.value];
    }
    if (post.value) {
      post.value.commentCount += 1;
      cacheMoment(post.value);
    }
    draft.value = '';
    replyTarget.value = null;
    showEmojiStrip.value = false;
    clearCommentImage();
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '评论发送失败');
  } finally {
    sending.value = false;
  }
}

async function confirmDeleteComment() {
  const target = pendingDelete.value;
  if (!target || !session.token || !momentId.value || deleteBusy.value) return;
  deleteBusy.value = true;
  try {
    await platformApi.deleteMomentComment(session.token, momentId.value, target.comment.id);
    if (target.parentRootId) {
      repliesMap.value = {
        ...repliesMap.value,
        [target.parentRootId]: (repliesMap.value[target.parentRootId] || []).filter(
          (r) => r.id !== target.comment.id,
        ),
      };
    } else {
      comments.value = comments.value.filter((c) => c.id !== target.comment.id);
    }
    if (post.value && post.value.commentCount > 0) {
      post.value.commentCount -= 1;
      cacheMoment(post.value);
    }
    pendingDelete.value = null;
    session.showToast('评论已删除');
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '删除评论失败');
  } finally {
    deleteBusy.value = false;
  }
}

onMounted(() => {
  void loadPostAndComments();
});

onBeforeUnmount(() => {
  clearCommentImage();
});
</script>

<template>
  <div class="detail-page">
    <!-- 顶部 250dp 薰衣草蓝渐变背景（对齐 QumiMomentDetailScreen #E3DDFF->#D7E9FF） -->
    <div class="detail-aurora-top" aria-hidden="true" />

    <!-- 54dp 透明顶部栏（对齐 QumiMomentDetailScreen 返回 + 动态详情） -->
    <header class="detail-topbar">
      <div class="qumi-container topbar-inner">
        <button type="button" class="back-btn qumi-press" @click="router.back()">
          <ArrowLeft :size="20" />
          <span>返回</span>
        </button>
        <h1 class="topbar-title">动态详情</h1>
        <button
          type="button"
          class="refresh-icon-btn qumi-press"
          aria-label="刷新评论"
          :disabled="commentsLoading"
          @click="loadComments(true)"
        >
          <RefreshCw :size="17" :class="{ spin: commentsLoading }" />
        </button>
      </div>
    </header>

    <div class="qumi-container detail-body">
      <div v-if="postLoading" class="skeleton-post qumi-skeleton" />

      <!-- 22dp 圆角动态详情卡（对齐 QumiMomentDetailScreen L82-151） -->
      <article v-else-if="post" class="post-detail-card">
        <div class="post-head">
          <button
            type="button"
            class="author-row"
            @click="router.push(`/user/${post.userId}`)"
          >
            <UserAvatar :avatar="post.avatar" :name="post.username" :size="44" />
            <div class="author-meta">
              <strong>{{ post.username }}</strong>
              <span>{{ formatRelativeTime(post.createdAt) }}</span>
            </div>
          </button>

          <div class="head-actions">
            <button
              v-if="post.userId !== session.user?.id"
              type="button"
              class="dm-pill qumi-press"
              @click="router.push(`/messages/chat/${post.userId}`)"
            >
              私信
            </button>
            <button
              v-if="post.userId !== session.user?.id"
              type="button"
              class="report-btn qumi-press"
              aria-label="举报动态"
              @click="
                router.push({
                  path: '/report',
                  query: { targetUserId: String(post.userId), momentId: post.id },
                })
              "
            >
              <Flag :size="13" />
              <span>举报</span>
            </button>
          </div>
        </div>

        <p v-if="post.content" class="post-content">{{ post.content }}</p>

        <!-- 180dp 宽 0.7 纵横比媒体（对齐 QumiMomentMedia） -->
        <div
          v-if="post.mediaPath"
          class="post-media-wrap"
          @click="
            post.mediaKind === 'image' ? (lightboxImageSrc = post.mediaPath) : undefined
          "
        >
          <AuthedMedia
            :src="post.mediaPath"
            :kind="post.mediaKind === 'video' ? 'video' : 'image'"
            :controls="post.mediaKind === 'video'"
            object-fit="cover"
          />
        </div>

        <div class="post-stats-row">
          <button
            type="button"
            class="stat-btn qumi-press"
            :class="{ liked: post.isLiked }"
            @click="toggleLike"
          >
            <Heart :size="18" :fill="post.isLiked ? 'currentColor' : 'none'" />
            <span>{{ post.likeCount }}</span>
          </button>
          <span class="stat-btn">
            <MessageCircle :size="18" />
            <span>{{ post.commentCount }}</span>
          </span>
          <button
            type="button"
            class="stat-btn qumi-press"
            :class="{ fav: post.isFavorited }"
            @click="toggleFavorite"
          >
            <Bookmark :size="17" :fill="post.isFavorited ? 'currentColor' : 'none'" />
            <span>{{ post.favoriteCount }}</span>
          </button>
        </div>
      </article>

      <div v-else class="missing-box">
        <p>该动态暂不可见或已被删除，你仍可查看下方评论记录。</p>
      </div>

      <!-- 全部评论标题栏（对齐 QumiMomentDetailScreen L153-160） -->
      <div class="comments-head-row">
        <h2>全部评论</h2>
        <span>{{ comments.length }} 条</span>
      </div>

      <div v-if="commentsLoading && comments.length === 0" class="empty-tip">
        正在加载评论…
      </div>
      <div v-else-if="comments.length === 0" class="empty-tip">
        还没有评论，快来抢沙发吧
      </div>

      <!-- 16dp 圆角评论卡片列表（对齐 QumiMomentDetailScreen L165-238） -->
      <div v-else class="comment-list">
        <div v-for="c in comments" :key="c.id" class="comment-card">
          <div class="comment-row">
            <UserAvatar
              :avatar="c.avatar"
              :name="c.username"
              :size="34"
              @click="router.push(`/user/${c.userId}`)"
            />
            <div class="comment-main">
              <div class="comment-top">
                <strong @click="router.push(`/user/${c.userId}`)">{{ c.username }}</strong>
              </div>
              <p v-if="c.replyToUsername" class="reply-target-line">
                回复 {{ c.replyToUsername }}
              </p>
              <p v-if="c.content" class="comment-text">{{ c.content }}</p>

              <!-- 128dp 宽评论附图（对齐 QumiCommentImage） -->
              <div
                v-if="c.mediaPath"
                class="comment-img"
                @click="lightboxImageSrc = c.mediaPath"
              >
                <AuthedMedia :src="c.mediaPath" kind="image" />
              </div>

              <div class="comment-ops">
                <span class="comment-time">{{ formatRelativeTime(c.createdAt) }}</span>
                <button type="button" class="op-link accent" @click="replyTarget = c">
                  回复
                </button>
                <button
                  v-if="c.isMine || c.userId === session.user?.id"
                  type="button"
                  class="op-link danger"
                  @click="pendingDelete = { comment: c }"
                >
                  删除
                </button>
                <button
                  v-if="c.replyCount > 0"
                  type="button"
                  class="op-link accent"
                  @click="loadReplies(c)"
                >
                  {{ expandedReplies[c.id] ? '收起回复' : `查看 ${c.replyCount} 条回复` }}
                </button>
              </div>

              <!-- 38dp 缩进二级回复列表 -->
              <div v-if="expandedReplies[c.id]" class="replies-box">
                <div v-for="r in repliesMap[c.id] || []" :key="r.id" class="reply-item">
                  <UserAvatar
                    :avatar="r.avatar"
                    :name="r.username"
                    :size="28"
                    @click="router.push(`/user/${r.userId}`)"
                  />
                  <div class="reply-body">
                    <div class="reply-top">
                      <strong @click="router.push(`/user/${r.userId}`)">{{ r.username }}</strong>
                      <span v-if="r.replyToUsername" class="reply-target-inline">
                        回复 {{ r.replyToUsername }}
                      </span>
                    </div>
                    <p v-if="r.content" class="comment-text">{{ r.content }}</p>
                    <div
                      v-if="r.mediaPath"
                      class="comment-img"
                      @click="lightboxImageSrc = r.mediaPath"
                    >
                      <AuthedMedia :src="r.mediaPath" kind="image" />
                    </div>
                    <div class="comment-ops">
                      <span class="comment-time">{{ formatRelativeTime(r.createdAt) }}</span>
                      <button type="button" class="op-link accent" @click="replyTarget = r">
                        回复
                      </button>
                      <button
                        v-if="r.isMine || r.userId === session.user?.id"
                        type="button"
                        class="op-link danger"
                        @click="pendingDelete = { comment: r, parentRootId: c.id }"
                      >
                        删除
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <button v-if="nextCursor" type="button" class="more-comments" @click="loadComments(false)">
          加载更多评论
        </button>
      </div>
    </div>

    <!-- 底部 22dp 顶部圆角评论输入坞（对齐 QumiCommentComposer.kt） -->
    <footer class="comment-dock">
      <div class="qumi-container dock-inner">
        <!-- 回复提示条 -->
        <div v-if="replyTarget" class="reply-banner">
          <span>正在回复 {{ replyTarget.username }}</span>
          <button type="button" @click="replyTarget = null">
            <X :size="14" />
          </button>
        </div>

        <!-- 64dp 待发送图片预览与字数提醒 -->
        <div v-if="commentImagePreview || draft.length >= 450" class="draft-extras-row">
          <div v-if="commentImagePreview" class="draft-img-box">
            <img :src="commentImagePreview" alt="待发评论图" />
            <button type="button" class="remove-img-btn" @click="clearCommentImage">
              <X :size="12" />
            </button>
          </div>
          <span
            v-if="draft.length >= 450"
            class="char-counter"
            :class="{ limit: draft.length >= 500 }"
          >
            {{ draft.length }}/500
          </span>
        </div>

        <!-- 44dp 胶囊输入框 + 60x44dp 发送按钮 -->
        <form class="composer-row" @submit.prevent="handleSendComment">
          <div class="composer-pill" :class="{ focused: inputFocused }">
            <input
              v-model="draft"
              type="text"
              maxlength="500"
              :placeholder="
                replyTarget ? `回复 ${replyTarget.username}…` : '发条评论，一起讨论'
              "
              class="pill-input"
              @focus="inputFocused = true"
              @blur="inputFocused = false"
            />
            <input
              ref="fileInputRef"
              type="file"
              accept="image/*"
              class="hidden-file"
              @change="onCommentFileChange"
            />
            <button
              type="button"
              class="pill-icon-btn"
              aria-label="选择图片"
              @click="fileInputRef?.click()"
            >
              <ImagePlus :size="19" />
            </button>
            <button
              type="button"
              class="pill-icon-btn"
              :class="{ active: showEmojiStrip }"
              aria-label="选择表情"
              @click="showEmojiStrip = !showEmojiStrip"
            >
              <Smile :size="19" />
            </button>
          </div>

          <button
            type="submit"
            class="composer-send-btn qumi-press"
            :disabled="sending || (!draft.trim() && !commentImage)"
          >
            {{ sending ? '…' : '发送' }}
          </button>
        </form>

        <!-- Emoji 选择面板（对齐 QumiEmojiStrip 7 列网格 + 贴图表情） -->
        <div v-if="showEmojiStrip" class="emoji-strip-panel">
          <div class="sticker-emoji-row">
            <button
              v-for="s in stickerEmojis"
              :key="s.char"
              type="button"
              class="sticker-emoji-btn qumi-press"
              @click="insertEmoji(s.char)"
            >
              <img :src="s.src" :alt="s.char" />
            </button>
          </div>
          <div class="emoji-grid">
            <button
              v-for="emo in emojiList"
              :key="emo"
              type="button"
              class="emoji-cell qumi-press"
              @click="insertEmoji(emo)"
            >
              {{ emo }}
            </button>
          </div>
        </div>
      </div>
    </footer>

    <!-- 删除评论确认弹窗 -->
    <ModalDialog
      :open="Boolean(pendingDelete)"
      title="删除评论"
      message="确定要删除这条评论吗？删除后不可恢复。"
      confirm-label="删除"
      dismiss-label="取消"
      destructive
      :confirm-disabled="deleteBusy"
      @dismiss="pendingDelete = null"
      @confirm="confirmDeleteComment"
    />

    <!-- 全屏图片预览灯箱 -->
    <Teleport to="body">
      <div
        v-if="lightboxImageSrc"
        class="media-lightbox"
        @click="lightboxImageSrc = null"
      >
        <button
          type="button"
          class="lightbox-close"
          aria-label="关闭预览"
          @click.stop="lightboxImageSrc = null"
        >
          <X :size="22" />
        </button>
        <div class="lightbox-inner" @click.stop>
          <AuthedMedia :src="lightboxImageSrc" kind="image" object-fit="contain" />
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.detail-page {
  position: relative;
  min-height: 100dvh;
  background: #ffffff;
  padding-bottom: calc(96px + var(--safe-bottom));
}

.detail-aurora-top {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 250px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0) 0%, #ffffff 100%),
    linear-gradient(135deg, #e3ddff 0%, #d7e9ff 100%);
  pointer-events: none;
  z-index: 0;
}

.detail-topbar {
  position: sticky;
  top: 0;
  z-index: 20;
  padding-top: var(--safe-top);
  background: rgba(255, 255, 255, 0.72);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
}

.topbar-inner {
  height: 54px;
  padding-inline: 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.back-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--ink, #171a20);
  font-size: 15px;
  font-weight: 500;
}

.topbar-title {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  color: var(--ink, #171a20);
}

.refresh-icon-btn {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  color: var(--ink, #171a20);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.detail-body {
  position: relative;
  z-index: 1;
  padding: 8px 16px 24px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.skeleton-post {
  height: 210px;
  border-radius: 22px;
}

/* 22dp 圆角动态详情白卡 */
.post-detail-card {
  background: #ffffff;
  border: 1px solid #f0ecf7;
  border-radius: 22px;
  padding: 16px;
  box-shadow: 0 8px 24px rgba(112, 68, 216, 0.06);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.post-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.author-row {
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
}

.author-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.author-meta strong {
  font-size: 16px;
  font-weight: 700;
  color: var(--ink, #171a20);
}

.author-meta span {
  font-size: 12px;
  color: #9b96a6;
}

.head-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.dm-pill {
  height: 28px;
  padding: 0 12px;
  border-radius: 999px;
  background: #f2ecff;
  color: #7951ed;
  font-size: 12px;
  font-weight: 600;
}

.report-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 10px;
  border-radius: 999px;
  background: #f5f6f8;
  color: var(--muted, #6b7382);
  font-size: 12px;
}

.post-content {
  margin: 0;
  font-size: 15px;
  line-height: 22px;
  color: #221e2b;
  white-space: pre-wrap;
  word-break: break-word;
}

/* 180dp 宽 0.7 纵横比媒体（对齐 QumiMomentDetailScreen L117） */
.post-media-wrap {
  width: 180px;
  aspect-ratio: 0.7;
  border-radius: 8px;
  overflow: hidden;
  background: #14191d;
  cursor: pointer;
}

.post-stats-row {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 18px;
  padding-top: 4px;
}

.stat-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: #7f7a8c;
  font-size: 13px;
}

.stat-btn.liked {
  color: #ff4d8d;
}

.stat-btn.fav {
  color: #f59e0b;
}

.missing-box {
  padding: 20px;
  border-radius: 16px;
  background: #f8f6fc;
  color: var(--muted, #6b7382);
  font-size: 13px;
  text-align: center;
}

.comments-head-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 2px 0;
}

.comments-head-row h2 {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: var(--ink, #171a20);
}

.comments-head-row span {
  font-size: 13px;
  color: #9a85b3;
}

.empty-tip {
  padding: 28px 0;
  text-align: center;
  color: var(--muted, #6b7382);
  font-size: 13px;
}

.comment-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.comment-card {
  background: rgba(255, 255, 255, 0.92);
  border: 1px solid #f1edf8;
  border-radius: 16px;
  padding: 12px;
}

.comment-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.comment-main {
  flex: 1;
  min-width: 0;
}

.comment-top strong {
  font-size: 13px;
  font-weight: 600;
  color: #443e52;
  cursor: pointer;
}

.reply-target-line {
  margin: 2px 0 0;
  font-size: 12px;
  font-weight: 500;
  color: var(--accent, #7044d8);
}

.comment-text {
  margin: 4px 0 6px;
  font-size: 14px;
  line-height: 20px;
  color: #1e1a28;
  word-break: break-word;
}

.comment-img {
  width: 128px;
  max-height: 160px;
  border-radius: 10px;
  overflow: hidden;
  margin-bottom: 6px;
  cursor: pointer;
}

.comment-ops {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}

.comment-time {
  font-size: 11px;
  color: #9e99aa;
}

.op-link {
  padding: 0;
  font-size: 12px;
  color: var(--muted, #6b7382);
}

.op-link.accent {
  color: var(--accent, #7044d8);
  font-weight: 600;
}

.op-link.danger {
  color: #d84b6b;
}

.replies-box {
  margin-top: 10px;
  margin-left: 4px;
  padding: 10px;
  border-radius: 12px;
  background: #f8f6fc;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.reply-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.reply-body {
  flex: 1;
  min-width: 0;
}

.reply-top {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
}

.reply-top strong {
  color: #443e52;
  cursor: pointer;
}

.reply-target-inline {
  color: var(--accent, #7044d8);
}

.more-comments {
  width: 100%;
  padding: 10px;
  color: var(--accent, #7044d8);
  font-size: 13px;
  font-weight: 600;
}

/* 底部 22dp 圆角输入坞（对齐 QumiCommentComposer.kt） */
.comment-dock {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 40;
  background: #ffffff;
  border-radius: 22px 22px 0 0;
  box-shadow: 0 -6px 24px rgba(23, 26, 32, 0.08);
  border-top: 1px solid #f0ecf7;
  padding: 10px 14px calc(10px + var(--safe-bottom));
}

.dock-inner {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.reply-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 5px 12px;
  border-radius: 10px;
  background: var(--accent-soft, #f1ecff);
  color: var(--accent, #7044d8);
  font-size: 12px;
  font-weight: 500;
}

.draft-extras-row {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 10px;
}

.draft-img-box {
  position: relative;
  width: 64px;
  height: 64px;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid #eae6f1;
}

.draft-img-box img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.remove-img-btn {
  position: absolute;
  top: 4px;
  right: 4px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.65);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
}

.char-counter {
  margin-left: auto;
  font-size: 11px;
  color: var(--muted, #6b7382);
}

.char-counter.limit {
  color: #e94755;
  font-weight: 600;
}

.composer-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.composer-pill {
  flex: 1;
  height: 44px;
  padding: 0 8px 0 14px;
  border-radius: 999px;
  background: #f5f4f8;
  border: 1px solid #eae6f1;
  display: flex;
  align-items: center;
  gap: 4px;
  transition: border-color 0.16s ease;
}

.composer-pill.focused {
  border-color: var(--accent, #7044d8);
}

.pill-input {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  font-size: 14px;
  color: var(--ink, #171a20);
  outline: none;
}

.hidden-file {
  display: none;
}

.pill-icon-btn {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  color: var(--muted, #6b7382);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.pill-icon-btn.active {
  color: var(--accent, #7044d8);
  background: var(--accent-soft, #f1ecff);
}

.composer-send-btn {
  width: 60px;
  height: 44px;
  border-radius: 999px;
  background: var(--accent, #7044d8);
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
  flex-shrink: 0;
}

.composer-send-btn:disabled {
  background: #d9d2ec;
}

/* Emoji 面板（对齐 QumiEmojiStrip 7 列网格） */
.emoji-strip-panel {
  max-height: 196px;
  overflow-y: auto;
  padding: 4px 2px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sticker-emoji-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-bottom: 4px;
  border-bottom: 1px solid #f1edf8;
}

.sticker-emoji-btn {
  width: 38px;
  height: 38px;
  border-radius: 9px;
  background: #f8f6ff;
  padding: 5px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.sticker-emoji-btn img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.emoji-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 4px;
}

.emoji-cell {
  height: 42px;
  border-radius: 9px;
  background: #f8f6ff;
  font-size: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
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
