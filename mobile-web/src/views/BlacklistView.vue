<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ShieldOff } from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import ScreenHeader from '@/components/ScreenHeader.vue';
import UserAvatar from '@/components/UserAvatar.vue';
import { useSessionStore } from '@/stores/session';
import type { BlockedUserItem } from '@/types/platform';

const router = useRouter();
const session = useSessionStore();

const loading = ref(true);
const errorText = ref<string | null>(null);
const list = ref<BlockedUserItem[]>([]);
const busyId = ref<number | null>(null);

/** 拉取我屏蔽的用户黑名单列表 */
async function loadData() {
  if (!session.token) return;
  loading.value = true;
  errorText.value = null;
  try {
    list.value = await platformApi.blockedUsers(session.token);
  } catch (err) {
    errorText.value = err instanceof Error ? err.message : '黑名单加载失败';
    session.showToast(errorText.value);
  } finally {
    loading.value = false;
  }
}

/** 解除屏蔽指定用户 */
async function handleUnblock(user: BlockedUserItem) {
  if (!session.token || busyId.value !== null) return;
  busyId.value = user.user.id;
  try {
    await platformApi.unblockUser(session.token, user.user.id);
    list.value = list.value.filter((item) => item.user.id !== user.user.id);
    session.showToast(`已将 ${user.user.username} 移出拉黑列表`);
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '解除屏蔽失败');
  } finally {
    busyId.value = null;
  }
}

onMounted(() => {
  void loadData();
});
</script>

<template>
  <div class="blk-page">
    <ScreenHeader
      title="拉黑列表"
      show-refresh
      :loading="loading"
      @back="router.back()"
      @refresh="loadData"
    />

    <main class="qumi-container blk-body">
      <div v-if="loading && list.length === 0" class="qumi-card status-card">
        正在加载拉黑列表…
      </div>

      <div v-else-if="errorText && list.length === 0" class="qumi-card status-card">
        <div class="status-icon-circle">
          <ShieldOff :size="26" color="#7044D8" />
        </div>
        <strong>加载失败</strong>
        <p>{{ errorText }}</p>
        <button type="button" class="retry-pill qumi-press" @click="loadData">重新加载</button>
      </div>

      <div v-else-if="list.length === 0" class="qumi-card status-card">
        <div class="status-icon-circle">
          <ShieldOff :size="26" color="#7044D8" />
        </div>
        <strong>还没有拉黑任何人</strong>
        <p>在对方个人主页点击「屏蔽」后，被拉黑的用户会显示在这里。</p>
      </div>

      <div v-else class="list-stack">
        <div v-for="item in list" :key="item.user.id" class="qumi-card blk-card">
          <UserAvatar
            :avatar="item.user.avatar"
            :name="item.user.username"
            :size="44"
            @click="router.push(`/user/${item.user.id}`)"
          />
          <div class="blk-meta" @click="router.push(`/user/${item.user.id}`)">
            <strong>{{ item.user.username }}</strong>
            <span>ID {{ item.user.publicId }}</span>
          </div>
          <button
            type="button"
            class="unblock-btn qumi-press"
            :disabled="busyId === item.user.id"
            @click="handleUnblock(item)"
          >
            {{ busyId === item.user.id ? '处理中' : '解除屏蔽' }}
          </button>
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
.blk-page {
  min-height: 100dvh;
  background: var(--canvas);
}

.blk-body {
  padding: 12px 16px 28px;
}

.status-card {
  border-radius: 18px;
  padding: 44px 20px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  color: var(--muted);
  font-size: 13px;
}

.status-icon-circle {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background: var(--accent-soft);
  display: flex;
  align-items: center;
  justify-content: center;
}

.status-card strong {
  font-size: 16px;
  color: var(--ink);
}

.status-card p {
  margin: 0;
  line-height: 1.5;
}

.retry-pill {
  padding: 8px 18px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 13px;
  font-weight: 700;
}

.list-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.blk-card {
  border-radius: 16px;
  padding: 13px 14px;
  display: flex;
  align-items: center;
  gap: 12px;
}

.blk-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
  cursor: pointer;
}

.blk-meta strong {
  font-size: 14px;
  color: var(--ink);
}

.blk-meta span {
  font-size: 12px;
  color: var(--muted);
}

.unblock-btn {
  padding: 6px 12px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 12px;
  font-weight: 700;
}
</style>
