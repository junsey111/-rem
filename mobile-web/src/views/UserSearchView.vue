<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Search, UserSearch, X } from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import ModalDialog from '@/components/ModalDialog.vue';
import ScreenHeader from '@/components/ScreenHeader.vue';
import UserAvatar from '@/components/UserAvatar.vue';
import { useSessionStore } from '@/stores/session';
import type { PublicUser } from '@/types/platform';

const router = useRouter();
const session = useSessionStore();

const query = ref('');
const focused = ref(false);
const results = ref<PublicUser[]>([]);
const recommendations = ref<PublicUser[]>([]);
const loading = ref(false);
const hasSearched = ref(false);
const followBusyId = ref<number | null>(null);
const blockTarget = ref<PublicUser | null>(null);
const blockBusy = ref(false);

async function loadRecommendations() {
  if (!session.token) return;
  try {
    recommendations.value = await platformApi.recommendedUsers(session.token);
  } catch {
    // 忽略推荐加载异常
  }
}

async function handleSearch() {
  const q = query.value.trim();
  if (!session.token || loading.value) return;
  if (!q) {
    hasSearched.value = false;
    results.value = [];
    return;
  }
  loading.value = true;
  hasSearched.value = true;
  try {
    results.value = await platformApi.searchUsers(session.token, q);
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '搜索失败');
  } finally {
    loading.value = false;
  }
}

function clearSearch() {
  query.value = '';
  results.value = [];
  hasSearched.value = false;
}

async function toggleFollow(user: PublicUser) {
  if (!session.token || followBusyId.value !== null) return;
  followBusyId.value = user.id;
  try {
    const next = await platformApi.setFollowing(session.token, user.id, !user.isFollowing);
    user.isFollowing = next;
    session.showToast(next ? '已关注' : '已取消关注');
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '操作失败');
  } finally {
    followBusyId.value = null;
  }
}

async function confirmBlockUser() {
  const target = blockTarget.value;
  if (!target || !session.token || blockBusy.value) return;
  blockBusy.value = true;
  try {
    await platformApi.blockUser(session.token, target.id);
    results.value = results.value.filter((u) => u.id !== target.id);
    recommendations.value = recommendations.value.filter((u) => u.id !== target.id);
    blockTarget.value = null;
    session.showToast(`已屏蔽 ${target.username}`);
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '屏蔽失败');
  } finally {
    blockBusy.value = false;
  }
}

onMounted(() => {
  void loadRecommendations();
});
</script>

<template>
  <div class="search-page">
    <!-- 对齐 QumiUserSearchScreen 顶部标题栏 -->
    <ScreenHeader title="搜索用户" @back="router.back()" />

    <div class="qumi-container search-body">
      <!-- 52dp 高度 26dp 圆角搜索胶囊（对齐 QumiUserSearchScreen L887-916） -->
      <form class="search-bar" :class="{ focused }" @submit.prevent="handleSearch">
        <Search :size="20" color="#6B7382" />
        <input
          v-model="query"
          type="text"
          maxlength="24"
          placeholder="输入现场号或昵称"
          autofocus
          @focus="focused = true"
          @blur="focused = false"
        />
        <button
          v-if="query.length > 0"
          type="button"
          class="clear-btn"
          aria-label="清空"
          @click="clearSearch"
        >
          <X :size="16" />
        </button>
        <button type="submit" class="go-btn qumi-press" :disabled="loading || !query.trim()">
          {{ loading ? '搜索中' : '搜索' }}
        </button>
      </form>

      <!-- 加载骨架屏（对齐 QumiListSkeleton） -->
      <div v-if="loading" class="skeleton-stack">
        <div v-for="i in 5" :key="i" class="skeleton-row qumi-skeleton" />
      </div>

      <!-- 未搜索前状态卡（对齐 QumiUserSearchScreen L924-929） -->
      <template v-else-if="!hasSearched">
        <div class="status-wrap">
          <div class="qumi-status-card">
            <div class="status-icon-circle">
              <UserSearch :size="26" />
            </div>
            <h3>搜索用户</h3>
            <p>输入对方 6 位现场号或昵称查找用户</p>
          </div>
        </div>

        <!-- 保留 H5 为你推荐卡片列表，方便直接点击浏览 -->
        <template v-if="recommendations.length > 0">
          <h2 class="sec-label">为你推荐</h2>
          <div class="grouped-card qumi-card">
            <div
              v-for="u in recommendations"
              :key="u.id"
              class="user-row qumi-press"
              @click="router.push(`/user/${u.id}`)"
            >
              <UserAvatar :avatar="u.avatar" :name="u.username" :size="44" />
              <div class="u-meta">
                <strong>{{ u.username }}</strong>
                <span v-if="u.description" class="u-desc">{{ u.description }}</span>
                <span class="u-id">ID {{ u.publicId }}</span>
              </div>
              <div v-if="u.id !== session.user?.id" class="row-actions" @click.stop>
                <button
                  type="button"
                  class="text-action"
                  :class="{ accent: !u.isFollowing }"
                  :disabled="followBusyId === u.id"
                  @click="toggleFollow(u)"
                >
                  {{ u.isFollowing ? '已关注' : '关注' }}
                </button>
                <button
                  type="button"
                  class="text-action accent"
                  @click="router.push(`/messages/chat/${u.id}`)"
                >
                  私信
                </button>
                <button type="button" class="text-action muted" @click="blockTarget = u">
                  屏蔽
                </button>
              </div>
            </div>
          </div>
        </template>
      </template>

      <!-- 搜索无结果（对齐 QumiUserSearchScreen L930-935） -->
      <div v-else-if="results.length === 0" class="status-wrap">
        <div class="qumi-status-card">
          <div class="status-icon-circle">
            <Search :size="26" />
          </div>
          <h3>没有找到匹配的用户</h3>
          <p>请确认现场号或昵称后重试</p>
        </div>
      </div>

      <!-- 搜索结果分组白卡（对齐 QumiUserSearchScreen 单卡 + 0.6dp 分割线 + 关注/私信/屏蔽） -->
      <div v-else class="grouped-card qumi-card">
        <div
          v-for="u in results"
          :key="u.id"
          class="user-row qumi-press"
          @click="router.push(`/user/${u.id}`)"
        >
          <UserAvatar :avatar="u.avatar" :name="u.username" :size="44" />
          <div class="u-meta">
            <strong>{{ u.username }}</strong>
            <span v-if="u.description" class="u-desc">{{ u.description }}</span>
            <span class="u-id">ID {{ u.publicId }}</span>
          </div>
          <div v-if="u.id !== session.user?.id" class="row-actions" @click.stop>
            <button
              type="button"
              class="text-action"
              :class="{ accent: !u.isFollowing }"
              :disabled="followBusyId === u.id"
              @click="toggleFollow(u)"
            >
              {{ u.isFollowing ? '已关注' : '关注' }}
            </button>
            <button
              type="button"
              class="text-action accent"
              @click="router.push(`/messages/chat/${u.id}`)"
            >
              私信
            </button>
            <button type="button" class="text-action muted" @click="blockTarget = u">
              屏蔽
            </button>
          </div>
        </div>
      </div>
    </div>

    <ModalDialog
      :open="Boolean(blockTarget)"
      title="屏蔽该用户"
      :message="blockTarget ? `确定要屏蔽「${blockTarget.username}」吗？` : ''"
      confirm-label="确认屏蔽"
      dismiss-label="取消"
      destructive
      :confirm-disabled="blockBusy"
      @dismiss="blockTarget = null"
      @confirm="confirmBlockUser"
    />
  </div>
</template>

<style scoped>
.search-page {
  min-height: 100dvh;
  background: var(--canvas, #f5f6f8);
}

.search-body {
  padding: 12px 16px 28px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/* 52dp 高度 26dp 圆角搜索栏 */
.search-bar {
  height: 52px;
  padding: 0 8px 0 16px;
  background: #ffffff;
  border: 1px solid var(--card-border, #ebeff5);
  border-radius: 26px;
  display: flex;
  align-items: center;
  gap: 8px;
  transition: border-color 0.16s ease;
}

.search-bar.focused {
  border: 1.5px solid var(--accent, #7044d8);
}

.search-bar input {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  font-size: 14px;
  color: var(--ink, #171a20);
  outline: none;
}

.clear-btn {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  color: var(--muted, #6b7382);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.go-btn {
  height: 36px;
  padding: 0 14px;
  border-radius: 999px;
  background: var(--accent, #7044d8);
  color: #ffffff;
  font-size: 13px;
  font-weight: 600;
  flex-shrink: 0;
}

.go-btn:disabled {
  background: #d9d2ec;
}

.skeleton-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.skeleton-row {
  height: 70px;
  border-radius: 16px;
}

.status-wrap {
  padding: 10px 0 4px;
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

.sec-label {
  margin: 4px 2px -4px;
  font-size: 13px;
  font-weight: 600;
  color: var(--muted, #6b7382);
}

.grouped-card {
  border-radius: 18px;
  overflow: hidden;
}

.user-row {
  padding: 13px 16px;
  display: flex;
  align-items: center;
  gap: 12px;
  border-bottom: 1px solid var(--card-border, #ebeff5);
  cursor: pointer;
}

.user-row:last-child {
  border-bottom: none;
}

.u-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.u-meta strong {
  font-size: 15px;
  font-weight: 600;
  color: var(--ink, #171a20);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.u-desc {
  font-size: 12px;
  color: var(--muted, #6b7382);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.u-id {
  font-size: 11px;
  color: var(--muted, #6b7382);
}

.row-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.text-action {
  padding: 4px 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--muted, #6b7382);
}

.text-action.accent {
  color: var(--accent, #7044d8);
}

.text-action.muted {
  font-weight: 500;
}
</style>
