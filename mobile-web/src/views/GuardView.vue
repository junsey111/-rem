<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Crown, Info, Shield } from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import ModalDialog from '@/components/ModalDialog.vue';
import ScreenHeader from '@/components/ScreenHeader.vue';
import UserAvatar from '@/components/UserAvatar.vue';
import { useSessionStore } from '@/stores/session';
import type { CreatorSupporter, NobleLevelItem } from '@/types/platform';

const router = useRouter();
const session = useSessionStore();

const supporters = ref<CreatorSupporter[] | null>(null);
const nobles = ref<NobleLevelItem[]>([]);
const loading = ref(true);
const errorText = ref<string | null>(null);
const rulesOpen = ref(false);

async function loadData() {
  if (!session.token) return;
  loading.value = true;
  errorText.value = null;
  try {
    const [supporterRows, nobleRows] = await Promise.all([
      platformApi.creatorSupporters(session.token),
      platformApi.nobleLevels().catch(() => [] as NobleLevelItem[]),
    ]);
    supporters.value = supporterRows;
    nobles.value = nobleRows;
  } catch (err) {
    errorText.value = err instanceof Error ? err.message : '支持记录加载失败';
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void loadData();
});
</script>

<template>
  <div class="guard-page">
    <ScreenHeader title="我的守护" show-refresh :loading="loading" @back="router.back()" @refresh="loadData">
      <template #right>
        <button type="button" class="rule-btn qumi-press" @click="rulesOpen = true">
          <Info :size="15" />
          <span>说明</span>
        </button>
      </template>
    </ScreenHeader>

    <main class="qumi-container guard-body">
      <p class="guard-subtitle">近 7 日收到的礼物支持</p>

      <div v-if="loading && supporters === null" class="skeleton-list">
        <div v-for="n in 4" :key="n" class="qumi-skeleton row-skeleton" />
      </div>

      <section v-else-if="errorText && supporters === null" class="qumi-card status-card">
        <div class="status-icon">
          <Shield :size="26" color="#7044D8" />
        </div>
        <h2>记录加载失败</h2>
        <p>{{ errorText }}</p>
        <button type="button" class="retry-btn qumi-press" @click="loadData">点击重试</button>
      </section>

      <section v-else-if="!supporters || supporters.length === 0" class="qumi-card status-card">
        <div class="status-icon">
          <Shield :size="26" color="#7044D8" />
        </div>
        <h2>近 7 日还没有礼物支持记录</h2>
        <p>收到观众礼物后会按金币总额统计在这里</p>
      </section>

      <div v-else class="rank-list">
        <button
          v-for="(item, idx) in supporters"
          :key="item.userId"
          type="button"
          class="qumi-card rank-row qumi-press"
          @click="router.push(`/user/${item.userId}`)"
        >
          <span class="rank-no" :class="{ top: idx < 3 }">{{ idx + 1 }}</span>
          <UserAvatar :avatar="item.avatar ?? null" :name="item.username || `用户 ID ${item.userId}`" :size="38" />
          <div class="rank-meta">
            <strong>{{ item.username || `用户 ID ${item.userId}` }}</strong>
            <span>ID {{ item.userId }} · {{ item.gifts }} 件礼物</span>
          </div>
          <strong class="coin-val">{{ item.coins }} 金币</strong>
        </button>
      </div>

      <section class="qumi-card noble-shortcut qumi-press" @click="router.push('/mine/nobles')">
        <div class="noble-left">
          <Crown :size="18" color="#D97706" />
          <div>
            <strong>贵族守护体系</strong>
            <span>{{ nobles.length > 0 ? `${nobles.length} 档贵族特权，含进场特效与专属勋章` : '查看骑士至国王专属特权' }}</span>
          </div>
        </div>
        <span class="go-noble">去开通</span>
      </section>
    </main>

    <ModalDialog
      :open="rulesOpen"
      title="数据说明"
      message="榜单统计当前账号近7日收到的已结算直播礼物，按金币总额排序。列表是礼物记录，不代表平台授予守护身份、特权或奖励。"
      confirm-label="知道了"
      @confirm="rulesOpen = false"
      @dismiss="rulesOpen = false"
    />
  </div>
</template>

<style scoped>
.guard-page {
  min-height: 100dvh;
  background: var(--canvas);
}

.rule-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--accent);
}

.guard-body {
  padding: 10px 16px 28px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.guard-subtitle {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.skeleton-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.row-skeleton {
  height: 68px;
  border-radius: 16px;
}

.status-card {
  padding: 28px 20px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.status-icon {
  width: 52px;
  height: 52px;
  border-radius: 50%;
  background: var(--accent-soft);
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 4px;
}

.status-card h2 {
  margin: 0;
  font-size: 16px;
  color: var(--ink);
}

.status-card p {
  margin: 0;
  font-size: 13px;
  color: var(--muted);
}

.retry-btn {
  margin-top: 6px;
  padding: 8px 18px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 13px;
  font-weight: 600;
}

.rank-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.rank-row {
  width: 100%;
  padding: 14px 15px;
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
}

.rank-no {
  width: 28px;
  font-size: 17px;
  font-weight: 700;
  color: var(--muted);
}

.rank-no.top {
  color: var(--live);
}

.rank-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.rank-meta strong {
  font-size: 15px;
  font-weight: 600;
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rank-meta span {
  font-size: 12px;
  color: var(--muted);
}

.coin-val {
  font-size: 14px;
  font-weight: 600;
  color: var(--accent);
  white-space: nowrap;
}

.noble-shortcut {
  margin-top: 4px;
  padding: 13px 15px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  cursor: pointer;
}

.noble-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.noble-left > div {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.noble-left strong {
  font-size: 14px;
  color: var(--ink);
}

.noble-left span {
  font-size: 12px;
  color: var(--muted);
}

.go-noble {
  padding: 6px 12px;
  border-radius: 999px;
  background: var(--gold-soft);
  color: var(--gold);
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
}
</style>
