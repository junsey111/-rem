<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowLeft, Eye, EyeOff, Film, Heart, MessageSquare, Plus, RefreshCw, Trash2 } from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import AuthedMedia from '@/components/AuthedMedia.vue';
import ModalDialog from '@/components/ModalDialog.vue';
import MomentComposerModal from '@/components/MomentComposerModal.vue';
import { cacheMoments } from '@/stores/momentCache';
import { useSessionStore } from '@/stores/session';
import type { MomentPost } from '@/types/platform';
import { formatRelativeTime } from '@/utils/money';

type MineScope = 'mine' | 'mine_post' | 'mine_video';

const router = useRouter();
const session = useSessionStore();

const tabs: { id: MineScope; label: string }[] = [
  { id: 'mine', label: '全部' },
  { id: 'mine_post', label: '动态' },
  { id: 'mine_video', label: '视频' },
];

const activeTab = ref<MineScope>('mine');
const posts = ref<MomentPost[]>([]);
const nextCursor = ref('');
const loading = ref(true);
const loadingMore = ref(false);
const composerOpen = ref(false);
const busyId = ref<string | null>(null);
const deleteTarget = ref<MomentPost | null>(null);

/** 映射内容审核状态徽章文案与语义色调 */
function reviewBadge(post: MomentPost): { text: string; tone: 'ok' | 'warn' | 'bad' } {
  const s = post.reviewStatus.toUpperCase();
  if (s === 'APPROVED') return { text: '已过审', tone: 'ok' };
  if (s === 'REJECTED') return { text: '未通过', tone: 'bad' };
  return { text: '审核中', tone: 'warn' };
}

/** 加载我发布的图文动态或视频列表 */
async function loadPosts(append = false) {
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
      const seen = new Set(posts.value.map((p) => p.id));
      posts.value = [...posts.value, ...res.moments.filter((p) => !seen.has(p.id))];
    } else {
      posts.value = res.moments;
    }
    nextCursor.value = res.nextCursor;
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '作品加载失败');
  } finally {
    loading.value = false;
    loadingMore.value = false;
  }
}

function switchTab(tab: MineScope) {
  if (activeTab.value === tab) return;
  activeTab.value = tab;
  nextCursor.value = '';
  void loadPosts(false);
}

/** 切换作品对他人隐藏/公开状态 */
async function toggleHidden(post: MomentPost) {
  if (!session.token || busyId.value) return;
  busyId.value = post.id;
  try {
    await platformApi.setMomentHidden(session.token, post.id, !post.hidden);
    post.hidden = !post.hidden;
    session.showToast(post.hidden ? '已设为仅自己可见' : '已恢复公开展示');
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '状态切换失败');
  } finally {
    busyId.value = null;
  }
}

/** 确认删除作品 */
async function confirmDelete() {
  if (!session.token || !deleteTarget.value || busyId.value) return;
  const target = deleteTarget.value;
  busyId.value = target.id;
  try {
    await platformApi.deleteMoment(session.token, target.id);
    posts.value = posts.value.filter((p) => p.id !== target.id);
    deleteTarget.value = null;
    session.showToast('作品已删除');
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '删除失败');
  } finally {
    busyId.value = null;
  }
}

function onPublished(post: MomentPost) {
  posts.value = [post, ...posts.value];
}

onMounted(() => {
  void loadPosts(false);
});
</script>

<template>
  <div class="posts-page">
    <!-- 对齐 Android QumiMyPostsScreen 60dp 紫蓝渐变顶栏 -->
    <header class="posts-header">
      <div class="qumi-container header-inner">
        <button type="button" class="icon-btn qumi-press" aria-label="返回" @click="router.back()">
          <ArrowLeft :size="20" />
        </button>

        <h1 class="header-title">我的发布</h1>

        <div class="header-right">
          <button
            type="button"
            class="icon-btn purple qumi-press"
            aria-label="刷新"
            :disabled="loading"
            @click="loadPosts(false)"
          >
            <RefreshCw :size="17" :class="{ spin: loading }" />
          </button>
          <button type="button" class="pub-btn qumi-press" @click="composerOpen = true">
            <Plus :size="15" />
            <span>发布</span>
          </button>
        </div>
      </div>
    </header>

    <!-- 31x3dp 紫色圆角指示器 Tab 栏 -->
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

    <main class="qumi-container posts-body">
      <div v-if="loading && posts.length === 0" class="list-stack">
        <div v-for="i in 3" :key="i" class="skeleton-card qumi-skeleton" />
      </div>

      <div v-else-if="posts.length === 0" class="empty-box">
        <p>还没有发布过相关内容</p>
        <button type="button" class="cta-btn qumi-press" @click="composerOpen = true">
          立即发布第一条作品
        </button>
      </div>

      <div v-else class="list-stack">
        <article
          v-for="post in posts"
          :key="post.id"
          class="post-card"
          @click="router.push(`/moments/${post.id}`)"
        >
          <div class="post-top">
            <span class="time-text">{{ formatRelativeTime(post.createdAt) }}</span>
            <div class="badge-group">
              <span v-if="post.hidden" class="tag warn">已隐藏</span>
              <span class="tag" :class="reviewBadge(post).tone">{{ reviewBadge(post).text }}</span>
            </div>
          </div>

          <p v-if="post.content" class="post-text">{{ post.content }}</p>
          <p v-if="post.reviewReason && post.reviewStatus === 'REJECTED'" class="reject-reason">
            未通过原因：{{ post.reviewReason }}
          </p>

          <div v-if="post.mediaPath" class="media-box">
            <AuthedMedia
              v-if="post.mediaKind !== 'video'"
              :src="post.mediaPath"
              kind="image"
              img-class="media-thumb"
            />
            <div v-else class="video-badge-wrap">
              <AuthedMedia :src="post.mediaPath" kind="video" controls-muted />
              <span class="video-pill"><Film :size="12" /> 视频</span>
            </div>
          </div>

          <div class="post-footer" @click.stop>
            <div class="stat-group">
              <span><Heart :size="13" /> 点赞 {{ post.likeCount }}</span>
              <span class="dot-sep">·</span>
              <span><MessageSquare :size="13" /> 评论 {{ post.commentCount }}</span>
            </div>
            <div class="op-group">
              <button
                type="button"
                class="op-btn qumi-press"
                :disabled="busyId === post.id"
                @click="toggleHidden(post)"
              >
                <component :is="post.hidden ? Eye : EyeOff" :size="13" />
                <span>{{ post.hidden ? '恢复' : '隐藏' }}</span>
              </button>
              <button
                type="button"
                class="op-btn danger qumi-press"
                :disabled="busyId === post.id"
                @click="deleteTarget = post"
              >
                <Trash2 :size="13" />
                <span>删除</span>
              </button>
            </div>
          </div>
        </article>

        <button
          v-if="nextCursor"
          type="button"
          class="load-more qumi-press"
          :disabled="loadingMore"
          @click="loadPosts(true)"
        >
          {{ loadingMore ? '正在加载更多…' : '加载更早发布' }}
        </button>
      </div>
    </main>

    <MomentComposerModal
      :open="composerOpen"
      :default-kind="activeTab === 'mine_video' ? 'video' : 'image'"
      @dismiss="composerOpen = false"
      @published="onPublished"
    />

    <ModalDialog
      :open="deleteTarget !== null"
      title="删除作品"
      message="删除后该动态及评论将无法恢复，确定删除吗？"
      confirm-label="确认删除"
      dismiss-label="取消"
      destructive
      :confirm-disabled="busyId !== null"
      @confirm="confirmDelete"
      @dismiss="deleteTarget = null"
    />
  </div>
</template>

<style scoped>
.posts-page {
  min-height: 100dvh;
  background: #f7f6fb;
}

.posts-header {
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

.header-right {
  display: flex;
  align-items: center;
  gap: 4px;
}

.pub-btn {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 6px 11px;
  border-radius: 999px;
  background: var(--accent);
  color: #ffffff;
  font-size: 12px;
  font-weight: 700;
}

.tab-strip {
  background: #f7f6fb;
  border-bottom: 1px solid rgba(230, 233, 239, 0.7);
}

.tab-inner {
  display: flex;
  padding: 0 16px;
  gap: 28px;
}

.tab-btn {
  height: 44px;
  font-size: 15px;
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

.posts-body {
  padding: 12px 16px 28px;
}

.list-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.skeleton-card {
  height: 148px;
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

.cta-btn {
  padding: 9px 18px;
  border-radius: 999px;
  background: var(--accent);
  color: #ffffff;
  font-size: 13px;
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

.post-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.time-text {
  font-size: 12px;
  color: var(--muted);
}

.badge-group {
  display: flex;
  gap: 6px;
}

.tag {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
}

.tag.ok {
  background: var(--teal-soft);
  color: var(--teal);
}

.tag.warn {
  background: var(--gold-soft);
  color: var(--gold);
}

.tag.bad {
  background: #ffe9ed;
  color: #e64c60;
}

.post-text {
  margin: 0;
  font-size: 14px;
  line-height: 1.55;
  color: var(--ink);
  white-space: pre-wrap;
}

.reject-reason {
  margin: 0;
  font-size: 12px;
  color: #e64c60;
  background: #fff2f4;
  padding: 6px 10px;
  border-radius: 8px;
}

.media-box {
  border-radius: 10px;
  overflow: hidden;
  max-height: 240px;
  background: #12101a;
}

.media-box :deep(.media-thumb),
.media-box :deep(video),
.media-box :deep(img) {
  width: 100%;
  max-height: 240px;
  object-fit: cover;
  display: block;
}

.video-badge-wrap {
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

.post-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 8px;
  border-top: 1px solid var(--line);
}

.stat-group {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--muted);
}

.stat-group span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.dot-sep {
  opacity: 0.6;
}

.op-group {
  display: flex;
  gap: 8px;
}

.op-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 10px;
  border-radius: 999px;
  background: var(--raised);
  color: var(--ink-secondary);
  font-size: 12px;
  font-weight: 600;
}

.op-btn.danger {
  color: #e64c60;
  background: #ffe9ed;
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
