<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ArrowLeft, RefreshCw, Search } from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import UserAvatar from '@/components/UserAvatar.vue';
import { useSessionStore } from '@/stores/session';
import type { PublicUser } from '@/types/platform';

type RelationTab = 'following' | 'followers' | 'friends';
type RelationUser = PublicUser & { isFollower?: boolean };

const route = useRoute();
const router = useRouter();
const session = useSessionStore();

const tabItems: { id: RelationTab; label: string }[] = [
  { id: 'following', label: '关注' },
  { id: 'followers', label: '粉丝' },
  { id: 'friends', label: '互相关注' },
];

const initialTab = computed<RelationTab>(() => {
  const q = String(route.query.tab || '').toLowerCase();
  if (q === 'followers' || q === 'friends' || q === 'following') return q;
  return 'following';
});

const activeTab = ref<RelationTab>(initialTab.value);
const keyword = ref('');
const users = ref<RelationUser[]>([]);
const liveCreatorIds = ref<Set<number>>(new Set());
const nextCursor = ref('');
const loading = ref(true);
const loadingMore = ref(false);
const errorText = ref<string | null>(null);
const followBusyId = ref<number | null>(null);

watch(initialTab, (val) => {
  if (val !== activeTab.value) {
    activeTab.value = val;
  }
});

// 支持按输入 ID 或昵称实时过滤当前关系列表
const filteredUsers = computed(() => {
  const q = keyword.value.trim().toLowerCase();
  if (!q) return users.value;
  return users.value.filter(
    (u) =>
      u.username.toLowerCase().includes(q) ||
      String(u.publicId).includes(q) ||
      String(u.id).includes(q),
  );
});

/** 拉取当前关系列表及在播主播状态 */
async function loadRelations(append = false) {
  if (!session.token) return;
  if (append) {
    if (!nextCursor.value || loadingMore.value) return;
    loadingMore.value = true;
  } else {
    loading.value = true;
    errorText.value = null;
  }
  try {
    const [res, rooms] = await Promise.all([
      platformApi.relations(session.token, activeTab.value, append ? nextCursor.value : ''),
      !append ? platformApi.liveRooms().catch(() => []) : Promise.resolve(null),
    ]);
    if (rooms) {
      liveCreatorIds.value = new Set(rooms.map((r) => r.creatorId));
    }
    if (append) {
      const seen = new Set(users.value.map((u) => u.id));
      users.value = [...users.value, ...res.users.filter((u) => !seen.has(u.id))];
    } else {
      users.value = res.users;
    }
    nextCursor.value = res.nextCursor;
  } catch (err) {
    const msg = err instanceof Error ? err.message : '关系列表加载失败';
    if (!append) errorText.value = msg;
    else session.showToast(msg);
  } finally {
    loading.value = false;
    loadingMore.value = false;
  }
}

function switchTab(tab: RelationTab) {
  if (activeTab.value === tab) return;
  activeTab.value = tab;
  nextCursor.value = '';
  void loadRelations(false);
}

/** 关注或取消关注用户，并同步更新本地列表与计数 */
async function toggleFollow(user: PublicUser) {
  if (!session.token || followBusyId.value !== null) return;
  followBusyId.value = user.id;
  try {
    const next = await platformApi.setFollowing(session.token, user.id, !user.isFollowing);
    user.isFollowing = next;
    session.showToast(next ? '已关注' : '已取消关注');
    await session.hydrateAccount();
    if (!next && (activeTab.value === 'following' || activeTab.value === 'friends')) {
      users.value = users.value.filter((u) => u.id !== user.id);
    }
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '操作失败');
  } finally {
    followBusyId.value = null;
  }
}

function relationButtonLabel(user: RelationUser): string {
  if (followBusyId.value === user.id) return '处理中';
  if (user.isFollowing && user.isFollower) return '互相关注';
  if (user.isFollowing) return '已关注';
  return '点击关注';
}

onMounted(() => {
  void loadRelations(false);
});
</script>

<template>
  <div class="rel-page">
    <!-- 对齐 Android QumiContactsScreen #F7F3FF 56dp 顶部 Tab 导航栏 -->
    <header class="contacts-header">
      <div class="qumi-container header-inner">
        <button
          type="button"
          class="icon-btn qumi-press"
          aria-label="返回"
          @click="router.back()"
        >
          <ArrowLeft :size="20" />
        </button>

        <div class="header-tabs">
          <button
            v-for="tab in tabItems"
            :key="tab.id"
            type="button"
            class="htab-btn qumi-press"
            :class="{ active: activeTab === tab.id }"
            @click="switchTab(tab.id)"
          >
            <span>{{ tab.label }}</span>
            <i v-if="activeTab === tab.id" class="htab-underline" />
          </button>
        </div>

        <button
          type="button"
          class="icon-btn qumi-press"
          aria-label="刷新"
          :disabled="loading"
          @click="loadRelations(false)"
        >
          <RefreshCw :size="18" :class="{ spin: loading }" />
        </button>
      </div>
    </header>

    <main class="qumi-container rel-body">
      <!-- 对齐 Android #F6F5F8 搜索栏 -->
      <div class="search-bar">
        <Search :size="16" color="#9BA2B0" />
        <input
          v-model="keyword"
          type="text"
          placeholder="输入 ID 或昵称"
          class="search-input"
        />
        <button type="button" class="global-search-link" @click="router.push('/search')">
          全站找人 ›
        </button>
      </div>

      <div v-if="loading && users.length === 0" class="list-stack">
        <div v-for="i in 5" :key="i" class="skeleton-row qumi-skeleton" />
      </div>

      <div v-else-if="errorText && users.length === 0" class="qumi-card empty-box">
        <p>{{ errorText }}</p>
        <button type="button" class="retry-btn qumi-press" @click="loadRelations(false)">
          重新加载
        </button>
      </div>

      <div v-else-if="filteredUsers.length === 0" class="qumi-card empty-box">
        <p>
          {{
            keyword.trim()
              ? '没有找到匹配的联系人'
              : activeTab === 'following'
                ? '还没有关注任何人，去广场看看吧'
                : activeTab === 'followers'
                  ? '还没有粉丝关注你'
                  : '暂无互相关注好友'
          }}
        </p>
        <button type="button" class="retry-btn qumi-press" @click="router.push('/search')">
          探索推荐用户
        </button>
      </div>

      <div v-else class="list-stack">
        <div
          v-for="u in filteredUsers"
          :key="u.id"
          class="qumi-card user-row"
          @click="router.push(`/user/${u.id}`)"
        >
          <div class="avatar-wrap" :class="{ live: liveCreatorIds.has(u.id) }">
            <UserAvatar :avatar="u.avatar" :name="u.username" :size="46" />
            <span v-if="liveCreatorIds.has(u.id)" class="live-tag">直播</span>
          </div>

          <div class="user-meta">
            <strong>{{ u.username }}</strong>
            <span>
              ID {{ u.publicId }}
              <template v-if="u.description"> · {{ u.description }}</template>
            </span>
          </div>

          <div class="row-actions" @click.stop>
            <button
              type="button"
              class="follow-btn qumi-press"
              :class="{ following: u.isFollowing }"
              :disabled="followBusyId === u.id"
              @click="toggleFollow(u)"
            >
              {{ relationButtonLabel(u) }}
            </button>

            <button
              type="button"
              class="dm-pill qumi-press"
              @click="router.push(`/messages/chat/${u.id}`)"
            >
              私信
            </button>
          </div>
        </div>

        <button
          v-if="nextCursor && !keyword.trim()"
          type="button"
          class="qumi-card load-more qumi-press"
          :disabled="loadingMore"
          @click="loadRelations(true)"
        >
          {{ loadingMore ? '正在加载更多…' : '加载更多' }}
        </button>
      </div>
    </main>
  </div>
</template>

<style scoped>
.rel-page {
  min-height: 100dvh;
  background: var(--canvas);
}

.contacts-header {
  position: sticky;
  top: 0;
  z-index: 20;
  background: #f7f3ff;
  border-bottom: 1px solid rgba(112, 68, 216, 0.1);
  padding-top: var(--safe-top);
}

.header-inner {
  height: 56px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 8px;
}

.icon-btn {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--ink);
}

.header-tabs {
  display: flex;
  align-items: center;
  gap: 22px;
}

.htab-btn {
  height: 56px;
  font-size: 16px;
  font-weight: 500;
  color: var(--muted);
  position: relative;
  display: inline-flex;
  align-items: center;
}

.htab-btn.active {
  font-size: 17px;
  font-weight: 700;
  color: var(--ink);
}

.htab-underline {
  position: absolute;
  bottom: 6px;
  left: 50%;
  transform: translateX(-50%);
  width: 24px;
  height: 3px;
  border-radius: 3px;
  background: var(--accent);
}

.rel-body {
  padding: 12px 16px 28px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.search-bar {
  height: 42px;
  border-radius: 999px;
  background: #f6f5f8;
  border: 1px solid var(--line);
  padding: 0 14px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.search-input {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  outline: none;
  font-size: 13px;
  color: var(--ink);
}

.global-search-link {
  font-size: 12px;
  font-weight: 700;
  color: var(--accent);
  white-space: nowrap;
}

.list-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.skeleton-row {
  height: 70px;
  border-radius: 16px;
}

.empty-box {
  padding: 44px 20px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  font-size: 13px;
  color: var(--muted);
}

.empty-box p {
  margin: 0;
}

.retry-btn {
  padding: 8px 18px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 13px;
  font-weight: 600;
}

.user-row {
  padding: 12px 14px;
  display: flex;
  align-items: center;
  gap: 12px;
  cursor: pointer;
}

.avatar-wrap {
  position: relative;
  border-radius: 50%;
  flex-shrink: 0;
}

.avatar-wrap.live {
  padding: 2px;
  border: 1.5px solid var(--live);
}

.live-tag {
  position: absolute;
  bottom: -4px;
  left: 50%;
  transform: translateX(-50%);
  padding: 0 5px;
  border-radius: 999px;
  background: var(--live);
  color: #ffffff;
  font-size: 9px;
  font-weight: 700;
  white-space: nowrap;
}

.user-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.user-meta strong {
  font-size: 14px;
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-meta span {
  font-size: 12px;
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.follow-btn {
  height: 30px;
  padding: 0 11px;
  border-radius: 999px;
  background: var(--accent);
  color: #ffffff;
  font-size: 12px;
  font-weight: 600;
}

.follow-btn.following {
  background: var(--raised);
  color: var(--muted);
}

.dm-pill {
  height: 30px;
  padding: 0 11px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 12px;
  font-weight: 700;
}

.load-more {
  height: 44px;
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
