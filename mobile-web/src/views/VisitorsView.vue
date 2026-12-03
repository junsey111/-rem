<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Heart } from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import ScreenHeader from '@/components/ScreenHeader.vue';
import UserAvatar from '@/components/UserAvatar.vue';
import { useSessionStore } from '@/stores/session';
import type { ProfileVisitor } from '@/types/platform';

const router = useRouter();
const session = useSessionStore();

const visitors = ref<ProfileVisitor[]>([]);
const loading = ref(true);
const errorText = ref<string | null>(null);

/** 格式化访客访问时间（YYYY-MM-DD HH:mm） */
function formatVisitTime(iso: string) {
  return String(iso || '').replace('T', ' ').slice(0, 16);
}

/** 加载最近访客列表 */
async function loadData() {
  if (!session.token) return;
  loading.value = true;
  errorText.value = null;
  try {
    visitors.value = await platformApi.profileVisitors(session.token);
  } catch (err) {
    errorText.value = err instanceof Error ? err.message : '访客加载失败';
    visitors.value = [];
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void loadData();
});
</script>

<template>
  <div class="vis-page">
    <ScreenHeader title="最近访客" show-refresh :loading="loading" @back="router.back()" @refresh="loadData" />

    <div class="vis-shell">
      <div v-if="loading && visitors.length === 0" class="vis-center">
        <span class="spinner" />
      </div>

      <div v-else-if="errorText" class="vis-center">
        <button type="button" class="retry-btn" @click="loadData">
          {{ errorText }} · 点击重试
        </button>
      </div>

      <!-- 访客列表（1:1 对齐 QumiVisitorsScreen） -->
      <div v-else-if="visitors.length > 0" class="vis-list">
        <div v-for="v in visitors" :key="v.user.id" class="vis-item-wrap">
          <button
            type="button"
            class="vis-row qumi-press"
            @click="router.push(`/user/${v.user.id}`)"
          >
            <UserAvatar v-if="v.user.avatar" :avatar="v.user.avatar" :name="v.user.username" :size="46" />
            <span v-else class="vis-initial-avatar">{{ v.user.username.slice(0, 1) || '访' }}</span>

            <div class="vis-meta">
              <strong>{{ v.user.username }}</strong>
              <span>ID {{ v.user.publicId }}</span>
            </div>

            <span class="vis-time">{{ formatVisitTime(v.lastSeenAt) }}</span>
          </button>
          <div class="vis-divider" />
        </div>
      </div>

      <!-- 访客空状态（1:1 对齐 Android QumiVisitorsScreen 空状态） -->
      <div v-else class="vis-center empty-state">
        <Heart :size="80" :stroke-width="1.6" class="empty-heart" />
        <p class="empty-title">暂无访客</p>
        <p class="empty-sub">有人访问你的主页后，会显示在这里</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.vis-page {
  min-height: 100dvh;
  background: #ffffff;
  display: flex;
  flex-direction: column;
}

.vis-shell {
  width: 100%;
  max-width: 640px;
  margin: 0 auto;
  flex: 1;
  display: flex;
  flex-direction: column;
}

.vis-center {
  flex: 1;
  min-height: 60vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 24px;
}

.spinner {
  width: 28px;
  height: 28px;
  border-radius: 999px;
  border: 3px solid rgba(112, 68, 216, 0.2);
  border-top-color: var(--accent);
  animation: vis-spin 0.8s linear infinite;
}

@keyframes vis-spin {
  to {
    transform: rotate(360deg);
  }
}

.retry-btn {
  background: transparent;
  color: var(--accent);
  font-size: 14px;
}

.vis-list {
  padding: 0 16px 24px;
}

.vis-row {
  width: 100%;
  padding: 12px 0;
  background: transparent;
  display: flex;
  align-items: center;
  text-align: left;
}

.vis-initial-avatar {
  width: 46px;
  height: 46px;
  border-radius: 999px;
  background: var(--live-soft);
  color: var(--live);
  font-size: 18px;
  font-weight: 500;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}

.vis-meta {
  flex: 1;
  min-width: 0;
  margin-left: 12px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.vis-meta strong {
  font-size: 15px;
  font-weight: 500;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.vis-meta span {
  font-size: 12px;
  color: var(--subtle);
}

.vis-time {
  font-size: 11px;
  color: var(--subtle);
  flex-shrink: 0;
  margin-left: 8px;
}

.vis-divider {
  height: 1px;
  background: var(--line);
}

.empty-heart {
  color: var(--live);
}

.empty-title {
  margin: 16px 0 0;
  color: #81869a;
  font-size: 18px;
}

.empty-sub {
  margin: 8px 0 0;
  color: #b1b3bb;
  font-size: 13px;
}
</style>
