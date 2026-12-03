<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  ArrowLeft,
  Heart,
  MessageCircle,
  RefreshCw,
  Reply,
} from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import AuthedMedia from '@/components/AuthedMedia.vue';
import UserAvatar from '@/components/UserAvatar.vue';
import { useSessionStore } from '@/stores/session';
import type { MomentInteraction } from '@/types/platform';

const router = useRouter();
const session = useSessionStore();

const items = ref<MomentInteraction[]>([]);
const nextBefore = ref('');
const loading = ref(false);
const loaded = ref(false);
const errorText = ref<string | null>(null);

const filter = ref<'all' | 'like' | 'comment' | 'reply'>('all');
const selectedItem = ref<MomentInteraction | null>(null);

const filterTabs: Array<{ key: 'all' | 'like' | 'comment' | 'reply'; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'like', label: '赞' },
  { key: 'comment', label: '评论' },
  { key: 'reply', label: '回复' },
];

const visibleItems = computed(() =>
  items.value.filter((item) => filter.value === 'all' || item.type === filter.value),
);

const emptyMessage = computed(() => {
  if (filter.value === 'all') return '暂时没有互动消息';
  const target = filterTabs.find((t) => t.key === filter.value)?.label || '';
  return `暂时没有${target}消息`;
});

/** 互动动作文案（对齐 QumiInteractionsScreen.kt interactionAction） */
function actionText(type: string) {
  if (type === 'like') return '赞了你的发布';
  if (type === 'reply') return '回复了你的评论';
  return '评论了你的发布';
}

/** 格式化互动时间为 YYYY-MM-DD HH:mm */
function formatStamp(iso: string) {
  return String(iso || '').replace('T', ' ').slice(0, 16);
}

/** 获取原动态摘要文案 */
function momentSummary(item: MomentInteraction) {
  if (item.moment.content && item.moment.content.trim()) return item.moment.content;
  if (item.moment.mediaKind === 'video') return '视频';
  if (item.moment.mediaKind === 'image') return '图片';
  return '动态';
}

/** 刷新或分页加载互动消息列表 */
async function loadData(reset = true) {
  if (!session.token || loading.value) return;
  if (!reset && !nextBefore.value) return;

  loading.value = true;
  errorText.value = null;
  try {
    const res = await platformApi.momentInteractions(
      session.token,
      reset ? '' : nextBefore.value,
      reset ? 100 : 30,
    );
    if (reset) {
      items.value = res.interactions;
    } else {
      const seen = new Set(items.value.map((r) => r.id));
      items.value = [...items.value, ...res.interactions.filter((r) => !seen.has(r.id))];
    }
    nextBefore.value = res.nextBefore;
    localStorage.setItem('xianchang:interactions_seen_at', new Date().toISOString());
  } catch (err) {
    const msg = err instanceof Error ? err.message : reset ? '互动消息加载失败' : '加载更多互动失败';
    errorText.value = msg;
    session.showToast(msg);
  } finally {
    loaded.value = true;
    loading.value = false;
  }
}

onMounted(() => {
  void loadData(true);
});
</script>

<template>
  <div class="inter-root">
    <!-- ==================== 互动详情子页面 (对齐 QumiInteractionDetail) ==================== -->
    <div v-if="selectedItem" class="inter-shell">
      <header class="inter-header detail">
        <button type="button" class="hdr-ic-btn qumi-press" aria-label="返回" @click="selectedItem = null">
          <ArrowLeft :size="22" />
        </button>
        <h1>互动详情</h1>
      </header>

      <div class="detail-body">
        <div class="detail-actor-block">
          <div class="detail-actor-row">
            <UserAvatar
              :avatar="selectedItem.actorAvatar"
              :name="selectedItem.actorName"
              :size="42"
              class="clickable-avatar"
              @click="router.push(`/user/${selectedItem.actorId}`)"
            />
            <div class="detail-actor-meta">
              <strong>{{ selectedItem.actorName }}{{ actionText(selectedItem.type) }}</strong>
              <span>{{ formatStamp(selectedItem.createdAt) }}</span>
            </div>
          </div>
          <p v-if="selectedItem.content" class="detail-actor-comment">
            {{ selectedItem.content }}
          </p>
        </div>

        <div class="detail-divider" />

        <div class="detail-moment-block">
          <div class="detail-author-row">
            <UserAvatar
              :avatar="selectedItem.moment.authorAvatar"
              :name="selectedItem.moment.authorName"
              :size="36"
            />
            <strong>{{ selectedItem.moment.authorName }}</strong>
          </div>

          <p v-if="selectedItem.moment.content" class="detail-moment-text">
            {{ selectedItem.moment.content }}
          </p>

          <div
            v-if="selectedItem.moment.mediaPath"
            class="detail-moment-media"
            :class="{ video: selectedItem.moment.mediaKind === 'video' }"
          >
            <AuthedMedia
              :src="selectedItem.moment.mediaPath"
              :kind="selectedItem.moment.mediaKind === 'video' ? 'video' : 'image'"
              :controls="selectedItem.moment.mediaKind === 'video'"
              playsinline
              object-fit="cover"
            />
          </div>

          <button
            type="button"
            class="view-comments-btn qumi-press"
            @click="router.push(`/moments/${selectedItem.moment.id}`)"
          >
            查看评论 &nbsp;{{ selectedItem.moment.commentCount }}
          </button>
        </div>
      </div>
    </div>

    <!-- ==================== 互动消息主列表 (1:1 对齐 QumiInteractionsScreen) ==================== -->
    <div v-else class="inter-shell">
      <!-- 66px 水平极光渐变导航栏 (#E5DFFF -> #D9E7FF) -->
      <header class="inter-header">
        <button type="button" class="hdr-ic-btn qumi-press" aria-label="返回" @click="router.back()">
          <ArrowLeft :size="22" />
        </button>
        <h1>互动消息</h1>
        <button
          type="button"
          class="hdr-ic-btn refresh qumi-press"
          aria-label="刷新互动消息"
          :disabled="loading"
          @click="loadData(true)"
        >
          <RefreshCw :size="20" :class="{ spin: loading }" />
        </button>
      </header>

      <!-- 4 栏胶囊筛选器：全部 / 赞 / 评论 / 回复 -->
      <div class="filter-bar">
        <button
          v-for="tab in filterTabs"
          :key="tab.key"
          type="button"
          class="filter-pill qumi-press"
          :class="{ active: filter === tab.key }"
          @click="filter = tab.key"
        >
          {{ tab.label }}
        </button>
      </div>

      <!-- 加载中 / 错误重试 / 列表内容 -->
      <div v-if="loading && !loaded" class="center-box">
        <span class="loading-spinner" />
      </div>

      <div v-else-if="errorText && items.length === 0" class="center-box">
        <button type="button" class="text-retry-btn" @click="loadData(true)">
          {{ errorText }} · 点击重试
        </button>
      </div>

      <div v-else class="inter-list">
        <div v-if="visibleItems.length === 0" class="empty-state">
          {{ emptyMessage }}
        </div>

        <template v-else>
          <div v-for="item in visibleItems" :key="item.id" class="inter-item-wrap">
            <div class="inter-row qumi-press" @click="selectedItem = item">
              <UserAvatar
                :avatar="item.actorAvatar"
                :name="item.actorName"
                :size="43"
                class="clickable-avatar"
                @click.stop="router.push(`/user/${item.actorId}`)"
              />

              <div class="inter-copy">
                <div class="inter-headline">
                  <strong>{{ item.actorName }}</strong>
                  <span>&nbsp;&nbsp;{{ actionText(item.type) }}</span>
                </div>

                <p v-if="item.content" class="inter-content">{{ item.content }}</p>

                <p class="inter-post-preview">{{ momentSummary(item) }}</p>

                <span class="inter-time">{{ formatStamp(item.createdAt) }}</span>
              </div>

              <span class="inter-type-badge" :class="{ like: item.type === 'like' }">
                <Heart v-if="item.type === 'like'" :size="17" fill="currentColor" />
                <Reply v-else-if="item.type === 'reply'" :size="17" />
                <MessageCircle v-else :size="17" />
              </span>
            </div>

            <div class="inter-divider" />
          </div>
        </template>

        <button
          v-if="errorText && items.length > 0"
          type="button"
          class="text-retry-btn full"
          @click="loadData(false)"
        >
          {{ errorText }} · 点击重试
        </button>

        <button
          v-if="nextBefore"
          type="button"
          class="text-retry-btn full"
          :disabled="loading"
          @click="loadData(false)"
        >
          {{ loading ? '正在加载…' : '加载更多' }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.inter-root {
  min-height: 100dvh;
  background: #ffffff;
  display: flex;
  justify-content: center;
}

.inter-shell {
  width: 100%;
  max-width: 640px;
  min-height: 100dvh;
  background: #ffffff;
  display: flex;
  flex-direction: column;
}

.inter-header {
  height: 66px;
  padding: 0 7px;
  background: linear-gradient(90deg, #e5dfff 0%, #d9e7ff 100%);
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.inter-header.detail {
  height: 62px;
}

.inter-header h1 {
  flex: 1;
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  color: #282633;
}

.hdr-ic-btn {
  width: 44px;
  height: 44px;
  border-radius: 999px;
  background: transparent;
  color: #282633;
  display: grid;
  place-items: center;
}

.hdr-ic-btn.refresh {
  color: #7044d8;
}

.spin {
  animation: inter-spin 0.9s linear infinite;
}

@keyframes inter-spin {
  to {
    transform: rotate(360deg);
  }
}

.filter-bar {
  padding: 12px 16px;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}

.filter-pill {
  border-radius: 18px;
  padding: 8px 0;
  background: #f4f2f8;
  color: #92919d;
  font-size: 13px;
  font-weight: 400;
  text-align: center;
}

.filter-pill.active {
  background: #7044d8;
  color: #ffffff;
  font-weight: 600;
}

.center-box {
  flex: 1;
  display: grid;
  place-items: center;
  padding: 40px 20px;
}

.loading-spinner {
  width: 28px;
  height: 28px;
  border-radius: 999px;
  border: 3px solid rgba(112, 68, 216, 0.2);
  border-top-color: #7044d8;
  animation: inter-spin 0.8s linear infinite;
}

.text-retry-btn {
  background: transparent;
  color: #7044d8;
  font-size: 14px;
  padding: 12px;
}

.text-retry-btn.full {
  width: 100%;
  text-align: center;
}

.inter-list {
  flex: 1;
  padding-bottom: 24px;
}

.empty-state {
  padding-top: 110px;
  text-align: center;
  color: #92919d;
  font-size: 14px;
}

.inter-row {
  padding: 15px 16px;
  display: flex;
  align-items: flex-start;
  gap: 11px;
  cursor: pointer;
}

.clickable-avatar {
  flex-shrink: 0;
  cursor: pointer;
}

.inter-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.inter-headline {
  display: flex;
  align-items: center;
  min-width: 0;
}

.inter-headline strong {
  font-size: 15px;
  font-weight: 600;
  color: #282633;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.inter-headline span {
  font-size: 14px;
  color: #282633;
  flex-shrink: 0;
}

.inter-content {
  margin: 0;
  font-size: 13px;
  color: #282633;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.inter-post-preview {
  margin: 0;
  font-size: 12px;
  color: #92919d;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.inter-time {
  font-size: 11px;
  color: #b3b1bb;
}

.inter-type-badge {
  width: 31px;
  height: 31px;
  border-radius: 999px;
  background: rgba(112, 68, 216, 0.12);
  color: #7044d8;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}

.inter-type-badge.like {
  background: rgba(255, 102, 139, 0.12);
  color: #ff668b;
}

.inter-divider {
  height: 1px;
  background: #f2f0f5;
  margin-left: 70px;
}

/* 互动详情样式 */
.detail-body {
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.detail-actor-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.detail-actor-meta {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.detail-actor-meta strong {
  font-size: 15px;
  font-weight: 600;
  color: #282633;
}

.detail-actor-meta span {
  font-size: 12px;
  color: #92919d;
}

.detail-actor-comment {
  margin: 8px 0 0 52px;
  font-size: 14px;
  color: #282633;
}

.detail-divider {
  height: 1px;
  background: #f0eef3;
}

.detail-author-row {
  display: flex;
  align-items: center;
  gap: 9px;
}

.detail-author-row strong {
  font-size: 14px;
  font-weight: 600;
  color: #282633;
}

.detail-moment-text {
  margin: 12px 0 0;
  font-size: 15px;
  color: #282633;
  line-height: 1.5;
}

.detail-moment-media {
  margin-top: 12px;
  width: 200px;
  border-radius: 12px;
  overflow: hidden;
  background: #f4f2f8;
}

.detail-moment-media.video {
  width: 140px;
}

.view-comments-btn {
  margin-top: 12px;
  background: transparent;
  color: #7044d8;
  font-size: 14px;
  font-weight: 600;
  padding: 6px 0;
}
</style>
