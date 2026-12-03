<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Info } from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import ScreenHeader from '@/components/ScreenHeader.vue';
import UserAvatar from '@/components/UserAvatar.vue';
import { useSessionStore } from '@/stores/session';
import type { RankingEntry } from '@/types/platform';

const router = useRouter();
const session = useSessionStore();

const rankType = ref<'creators' | 'contributors'>('creators');
const period = ref<'daily' | 'weekly' | 'monthly'>('weekly');
const entries = ref<RankingEntry[]>([]);
const loading = ref(true);
const errorText = ref<string | null>(null);

const periodOptions: { id: 'daily' | 'weekly' | 'monthly'; label: string }[] = [
  { id: 'daily', label: '日榜' },
  { id: 'weekly', label: '周榜' },
  { id: 'monthly', label: '月榜' },
];

const headingTitle = computed(() =>
  rankType.value === 'contributors' ? '贡献榜' : '主播榜',
);

const periodPrefix = computed(() => {
  if (period.value === 'daily') return '今日';
  if (period.value === 'weekly') return '本周';
  return '本月';
});

/** 生成前三名专属头衔与礼物数量描述（对齐 MainActivity.kt RankingsScreen L3684-3694） */
function rankSubtitle(item: RankingEntry, idx: number): string {
  const rankTitle =
    idx === 0
      ? `${periodPrefix.value}榜首`
      : idx === 1
        ? `${periodPrefix.value}榜眼`
        : idx === 2
          ? `${periodPrefix.value}探花`
          : null;
  const parts: string[] = [];
  if (rankTitle) parts.push(`专属头衔：${rankTitle}`);
  parts.push(`${item.gifts} 件礼物`);
  return parts.join(' · ');
}

async function loadRankings() {
  if (!session.token) return;
  loading.value = true;
  errorText.value = null;
  try {
    entries.value = await platformApi.rankings(session.token, rankType.value, period.value);
  } catch (err) {
    errorText.value = err instanceof Error ? err.message : '榜单加载失败';
    session.showToast(errorText.value);
  } finally {
    loading.value = false;
  }
}

function setType(next: 'creators' | 'contributors') {
  if (rankType.value === next) return;
  rankType.value = next;
  void loadRankings();
}

function setPeriod(next: 'daily' | 'weekly' | 'monthly') {
  if (period.value === next) return;
  period.value = next;
  void loadRankings();
}

onMounted(() => {
  void loadRankings();
});
</script>

<template>
  <div class="rank-page">
    <ScreenHeader
      title="荣耀榜单"
      show-refresh
      :loading="loading"
      @back="router.back()"
      @refresh="loadRankings"
    />

    <main class="qumi-container rank-body">
      <!-- 榜单标题与 FilterChip 筛选区（对齐 MainActivity.kt RankingsScreen L3666-3678） -->
      <section class="rank-header-block">
        <h2 class="rank-heading">{{ headingTitle }}</h2>
        <p class="rank-sub">按本期实际礼物记录排序</p>

        <div class="chip-row">
          <button
            type="button"
            class="filter-chip"
            :class="{ active: rankType === 'creators' }"
            @click="setType('creators')"
          >
            主播
          </button>
          <button
            type="button"
            class="filter-chip"
            :class="{ active: rankType === 'contributors' }"
            @click="setType('contributors')"
          >
            贡献者
          </button>
        </div>

        <div class="chip-row period-row">
          <button
            v-for="p in periodOptions"
            :key="p.id"
            type="button"
            class="filter-chip"
            :class="{ active: period === p.id }"
            @click="setPeriod(p.id)"
          >
            {{ p.label }}
          </button>
        </div>
      </section>

      <!-- 顶部线性加载进度条 -->
      <div v-if="loading" class="linear-progress" aria-label="正在加载榜单">
        <div class="linear-bar" />
      </div>

      <!-- 读取失败提示 -->
      <div v-if="errorText" class="error-banner">
        <Info :size="15" />
        <span>榜单读取失败 · {{ errorText }}</span>
        <button type="button" class="retry-inline" @click="loadRankings">重试</button>
      </div>

      <div v-if="!loading && !errorText && entries.length === 0" class="qumi-card empty-box">
        当前周期暂无榜单数据
      </div>

      <!-- 榜单列表（对齐 RankingsScreen 66dp 行高 + Amber 前三头衔 + Mint 数值） -->
      <div v-else-if="entries.length > 0" class="qumi-card rank-list">
        <button
          v-for="(item, idx) in entries"
          :key="item.userId"
          type="button"
          class="rank-row qumi-press"
          @click="router.push(`/user/${item.userId}`)"
        >
          <span class="pos" :class="{ top: idx < 3 }">{{ idx + 1 }}</span>

          <UserAvatar
            :avatar="item.avatar ?? null"
            :name="item.username || `用户 #${item.userId}`"
            :size="42"
          />

          <div class="meta">
            <strong>{{ item.username || `用户 #${item.userId}` }}</strong>
            <span class="rank-sub-line" :class="{ amber: idx < 3 }">
              {{ rankSubtitle(item, idx) }}
            </span>
          </div>

          <span class="score">
            {{ item.value }} {{ rankType === 'contributors' ? '金币' : '钻石' }}
          </span>
        </button>
      </div>
    </main>
  </div>
</template>

<style scoped>
.rank-page {
  min-height: 100dvh;
  background: var(--canvas, #f5f6f8);
}

.rank-body {
  padding: 14px 20px 28px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.rank-header-block {
  display: flex;
  flex-direction: column;
}

.rank-heading {
  margin: 0;
  color: var(--ink, #171a20);
  font-size: 22px;
  font-weight: 700;
}

.rank-sub {
  margin: 4px 0 12px;
  color: var(--muted, #6b7382);
  font-size: 12px;
}

.chip-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.period-row {
  margin-top: 8px;
}

.filter-chip {
  height: 34px;
  padding: 0 14px;
  border-radius: 10px;
  border: 1px solid var(--card-border, #ebeff5);
  background: #ffffff;
  color: var(--muted, #6b7382);
  font-size: 13px;
  font-weight: 500;
}

.filter-chip.active {
  border-color: var(--accent, #7044d8);
  background: var(--accent-soft, #f1ecff);
  color: var(--accent, #7044d8);
  font-weight: 600;
}

.linear-progress {
  width: 100%;
  height: 3px;
  border-radius: 999px;
  background: var(--accent-soft, #f1ecff);
  overflow: hidden;
}

.linear-bar {
  width: 45%;
  height: 100%;
  border-radius: 999px;
  background: var(--accent, #7044d8);
  animation: rank-slide 1.1s ease-in-out infinite;
}

@keyframes rank-slide {
  0% {
    transform: translateX(-100%);
  }
  100% {
    transform: translateX(250%);
  }
}

.error-banner {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 12px;
  border-radius: 12px;
  background: #fff1f3;
  color: #e94755;
  font-size: 12px;
}

.retry-inline {
  margin-left: auto;
  color: var(--accent, #7044d8);
  font-weight: 600;
}

.empty-box {
  border-radius: 18px;
  padding: 40px 16px;
  text-align: center;
  color: var(--muted, #6b7382);
  font-size: 14px;
}

.rank-list {
  border-radius: 18px;
  overflow: hidden;
}

.rank-row {
  width: 100%;
  height: 66px;
  padding: 0 14px;
  display: flex;
  align-items: center;
  gap: 12px;
  border-bottom: 1px solid var(--card-border, #ebeff5);
  text-align: left;
}

.rank-row:last-child {
  border-bottom: none;
}

.pos {
  width: 28px;
  text-align: center;
  font-size: 16px;
  font-weight: 700;
  color: var(--muted, #6b7382);
  flex-shrink: 0;
}

/* 对齐 LiveStyle.gold (#A96B13) */
.pos.top {
  color: #a96b13;
}

.meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.meta strong {
  font-size: 15px;
  font-weight: 600;
  color: var(--ink, #171a20);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rank-sub-line {
  font-size: 12px;
  color: var(--muted, #6b7382);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rank-sub-line.amber {
  color: #a96b13;
  font-weight: 500;
}

/* 对齐 LiveStyle.mint (#087F78) */
.score {
  font-size: 14px;
  font-weight: 600;
  color: #087f78;
  white-space: nowrap;
}
</style>
