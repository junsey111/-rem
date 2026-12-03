<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowLeft, CheckCircle2, Film, RefreshCw } from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import { useSessionStore } from '@/stores/session';
import type { DailyCheckinStatus, MomentDailyProgress } from '@/types/platform';

const router = useRouter();
const session = useSessionStore();

const categories = ['日常任务', '新手福利', '直播任务'] as const;
const selectedCategory = ref(0);
const checkin = ref<DailyCheckinStatus | null>(null);
const progress = ref<MomentDailyProgress>({ published: 0, liked: 0, commented: 0 });
const loading = ref(true);
const submitting = ref(false);
const loadError = ref<string | null>(null);
const checkinError = ref<string | null>(null);

const dailyStatRows = computed(() => [
  { key: 'publish', label: '发布动态', count: progress.value.published },
  { key: 'like', label: '点赞动态', count: progress.value.liked },
  { key: 'comment', label: '评论动态', count: progress.value.commented },
]);

async function loadData() {
  if (!session.token) return;
  loading.value = true;
  loadError.value = null;
  checkinError.value = null;
  const [checkinRes, progressRes] = await Promise.allSettled([
    platformApi.dailyCheckin(session.token),
    platformApi.momentDailyProgress(session.token),
  ]);
  if (checkinRes.status === 'fulfilled') {
    checkin.value = checkinRes.value;
  } else {
    checkinError.value = checkinRes.reason instanceof Error ? checkinRes.reason.message : '签到状态加载失败';
  }
  if (progressRes.status === 'fulfilled') {
    progress.value = progressRes.value;
  } else {
    loadError.value = progressRes.reason instanceof Error ? progressRes.reason.message : '今日进度加载失败';
  }
  loading.value = false;
}

async function handleCheckin() {
  if (!session.token || submitting.value || checkin.value?.checkedIn) return;
  submitting.value = true;
  checkinError.value = null;
  try {
    checkin.value = await platformApi.submitDailyCheckin(session.token);
    session.showToast('今日签到成功');
  } catch (err) {
    checkinError.value = err instanceof Error ? err.message : '签到失败，请重试';
    session.showToast(checkinError.value);
  } finally {
    submitting.value = false;
  }
}

onMounted(() => {
  void loadData();
});
</script>

<template>
  <div class="tasks-page">
    <header class="tasks-header">
      <button type="button" class="nav-btn qumi-press" aria-label="返回" @click="router.back()">
        <ArrowLeft :size="22" color="#17171A" />
      </button>
      <h1 class="nav-title">任务中心</h1>
      <button
        type="button"
        class="nav-btn qumi-press"
        aria-label="刷新"
        :disabled="loading"
        @click="loadData"
      >
        <RefreshCw :size="18" color="#17171A" :class="{ spin: loading }" />
      </button>
    </header>

    <main class="qumi-container tasks-body">
      <section class="task-card checkin-card">
        <div class="checkin-meta">
          <h2>每日签到</h2>
          <p v-if="checkin">
            {{ checkin.checkedIn ? `已连续签到 ${checkin.streakDays} 天` : `当前连续签到 ${checkin.streakDays} 天` }}
          </p>
          <p v-else-if="checkinError">{{ checkinError }}</p>
          <p v-else>正在读取签到状态…</p>
          <p v-if="checkin && !checkin.rewardConfigured" class="sub-note">签到记录已保存，平台尚未配置奖励。</p>
        </div>
        <button v-if="checkinError" type="button" class="text-action qumi-press" @click="loadData">
          重试
        </button>
        <button
          type="button"
          class="checkin-btn qumi-press"
          :disabled="!checkin || submitting || checkin.checkedIn"
          @click="handleCheckin"
        >
          {{ submitting ? '提交中' : checkin?.checkedIn ? '已签到' : '签到' }}
        </button>
      </section>

      <section class="task-card tab-card">
        <div class="category-tabs">
          <button
            v-for="(label, idx) in categories"
            :key="label"
            type="button"
            class="cat-tab qumi-press"
            :class="{ active: selectedCategory === idx }"
            @click="selectedCategory = idx"
          >
            <span>{{ label }}</span>
            <span class="cat-indicator" />
          </button>
        </div>
        <div class="card-divider" />

        <template v-if="selectedCategory === 0">
          <p class="sec-caption">今日互动统计</p>

          <div v-if="loading && !progress.published && !progress.liked && !progress.commented && loadError === null && !checkin" class="tab-center-state">
            <RefreshCw :size="20" class="spin" color="#7044D8" />
          </div>
          <div v-else-if="loadError && !checkin" class="tab-center-state">
            <button type="button" class="text-action qumi-press" @click="loadData">
              {{ loadError }} · 点击重试
            </button>
          </div>
          <template v-else>
            <p v-if="loadError" class="refresh-err">刷新失败，以下为上次数据。{{ loadError }}</p>
            <div v-for="row in dailyStatRows" :key="row.key" class="stat-row-wrap">
              <div class="stat-row">
                <CheckCircle2
                  :size="28"
                  :color="row.count > 0 ? '#18A87A' : '#9B9EAA'"
                  class="stat-icon"
                />
                <div class="stat-info">
                  <strong>{{ row.label }}</strong>
                  <span>今日 {{ row.count }} 次</span>
                </div>
                <button type="button" class="text-action qumi-press" @click="router.push('/moments')">
                  去动态
                </button>
              </div>
              <div class="card-divider" />
            </div>
            <p class="footer-note">仅展示服务端记录的互动次数；奖励规则尚未配置。</p>
          </template>
        </template>

        <div v-else class="tab-center-state">
          <span class="empty-cat">平台尚未配置此类任务</span>
        </div>
      </section>

      <section class="task-card video-shortcut qumi-press" @click="router.push('/videos')">
        <Film :size="18" color="#7044D8" />
        <span>进入小视频专区，发现更多创作者精彩片段</span>
      </section>
    </main>
  </div>
</template>

<style scoped>
.tasks-page {
  min-height: 100dvh;
  background: #f2f4f9;
}

.tasks-header {
  height: calc(56px + var(--safe-top));
  padding: var(--safe-top) 6px 0;
  background: #b9d8f6;
  display: flex;
  align-items: center;
  gap: 4px;
}

.nav-btn {
  width: 44px;
  height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
}

.nav-title {
  margin: 0;
  flex: 1;
  color: #17171a;
  font-size: 20px;
  font-weight: 500;
}

.spin {
  animation: spin 0.9s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.tasks-body {
  padding: 16px 14px 28px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.task-card {
  background: #ffffff;
  border-radius: 14px;
}

.checkin-card {
  padding: 16px;
  display: flex;
  align-items: center;
  gap: 12px;
}

.checkin-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.checkin-meta h2 {
  margin: 0;
  font-size: 17px;
  font-weight: 600;
  color: var(--ink);
}

.checkin-meta p {
  margin: 0;
  font-size: 13px;
  color: var(--subtle);
}

.checkin-meta .sub-note {
  font-size: 12px;
}

.text-action {
  color: var(--accent);
  font-size: 13px;
  font-weight: 600;
  padding: 4px 6px;
}

.checkin-btn {
  height: 38px;
  padding: 0 18px;
  border-radius: 999px;
  background: #7044d8;
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
}

.checkin-btn:disabled {
  background: #e9eaf2;
  color: #8f93a3;
}

.tab-card {
  overflow: hidden;
}

.category-tabs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  padding: 14px 0 8px;
}

.cat-tab {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  color: var(--subtle);
}

.cat-tab.active {
  color: var(--ink);
  font-weight: 600;
}

.cat-indicator {
  width: 24px;
  height: 3px;
  border-radius: 999px;
  background: transparent;
}

.cat-tab.active .cat-indicator {
  background: #17171a;
}

.card-divider {
  height: 1px;
  background: var(--line);
}

.sec-caption {
  margin: 0;
  padding: 14px 16px 0;
  font-size: 13px;
  color: var(--subtle);
}

.refresh-err {
  margin: 0;
  padding: 8px 16px;
  color: #b4233b;
  font-size: 12px;
}

.stat-row {
  display: flex;
  align-items: center;
  padding: 14px 16px;
}

.stat-icon {
  flex-shrink: 0;
}

.stat-info {
  flex: 1;
  min-width: 0;
  padding-left: 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.stat-info strong {
  font-size: 15px;
  font-weight: 500;
  color: var(--ink);
}

.stat-info span {
  font-size: 13px;
  color: var(--subtle);
}

.footer-note {
  margin: 0;
  padding: 12px 16px;
  font-size: 12px;
  color: var(--subtle);
}

.tab-center-state {
  height: 180px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 16px;
}

.empty-cat {
  color: var(--subtle);
  font-size: 14px;
}

.video-shortcut {
  padding: 14px 16px;
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  color: var(--ink-secondary);
  cursor: pointer;
}
</style>
