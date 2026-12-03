<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowLeft, RefreshCw, Sparkles } from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import { useSessionStore } from '@/stores/session';

const router = useRouter();
const session = useSessionStore();

const loading = ref(true);
const isCreator = ref(false);

const viewerLevel = computed(() => session.level?.viewerLevel ?? 1);
const creatorLevel = computed(() => session.level?.creatorLevel ?? 1);
const viewerXp = computed(() => session.level?.viewerPoints ?? 0);
const creatorXp = computed(() => session.level?.creatorPoints ?? 0);

/** 对应 Android qumiLevelBadge：按等级映射 1..6 级爵位徽章图标 */
function levelBadgeAsset(level: number): string {
  const clamped = Math.min(6, Math.max(1, level || 1));
  const map: Record<number, string> = {
    1: '/assets/qumi_noble_knight.png',
    2: '/assets/qumi_noble_viscount.png',
    3: '/assets/qumi_noble_marquis.png',
    4: '/assets/qumi_noble_earl.png',
    5: '/assets/qumi_noble_duke.png',
    6: '/assets/qumi_noble_king.png',
  };
  return map[clamped] || '/assets/qumi_noble_king.png';
}

/** 计算当前经验条展示比例 */
function xpProgress(xp: number): number {
  const step = Math.max(100, Math.floor(xp / 1000) * 1000 + 1000);
  const current = xp % step;
  return Math.min(100, Math.max(6, Math.round((current / step) * 100)));
}

async function refreshAll() {
  if (!session.token) return;
  loading.value = true;
  try {
    const [, apps] = await Promise.all([
      session.hydrateAccount(),
      platformApi.creatorApplications(session.token),
    ]);
    isCreator.value = apps.some((a) => a.status === 'APPROVED');
  } catch {
    // 沿用现有等级缓存
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void refreshAll();
});
</script>

<template>
  <div class="level-page">
    <header class="level-header">
      <button type="button" class="icon-btn qumi-press" aria-label="返回" @click="router.back()">
        <ArrowLeft :size="22" color="#FFE8B8" />
      </button>
      <h1 class="header-title">我的等级</h1>
      <button
        type="button"
        class="icon-btn qumi-press"
        aria-label="刷新"
        :disabled="loading"
        @click="refreshAll"
      >
        <RefreshCw :size="20" color="#FFE8B8" :class="{ spin: loading }" />
      </button>
    </header>

    <main class="level-scroll">
      <div class="qumi-container level-body">
        <h2 class="section-heading">等级</h2>

        <template v-if="session.level">
          <section class="level-card">
            <div class="card-row">
              <span class="card-title">用户等级</span>
              <img
                :src="levelBadgeAsset(viewerLevel)"
                :alt="`用户等级 ${viewerLevel} 级勋章`"
                class="level-badge"
              />
              <strong class="level-value">LV.{{ viewerLevel }}</strong>
            </div>
            <div class="xp-bar">
              <div class="xp-fill" :style="{ width: `${xpProgress(viewerXp)}%` }" />
            </div>
            <div class="xp-foot">
              <span>累计经验 {{ viewerXp }}</span>
              <span>打赏礼物、互动可提升用户等级</span>
            </div>
          </section>

          <section v-if="isCreator" class="level-card">
            <div class="card-row">
              <span class="card-title">主播等级</span>
              <img
                :src="levelBadgeAsset(creatorLevel)"
                :alt="`主播等级 ${creatorLevel} 级勋章`"
                class="level-badge"
              />
              <strong class="level-value">LV.{{ creatorLevel }}</strong>
            </div>
            <div class="xp-bar">
              <div class="xp-fill" :style="{ width: `${xpProgress(creatorXp)}%` }" />
            </div>
            <div class="xp-foot">
              <span>累计主播经验 {{ creatorXp }}</span>
              <span>开播时长与收获打赏越多，等级越高</span>
            </div>
          </section>
        </template>

        <p v-else class="unavailable-tip">等级数据暂不可用 · 下拉刷新后重试</p>

        <section class="level-card rule-card">
          <h3>
            <Sparkles :size="16" color="#FFE8B8" />
            <span>等级成长说明</span>
          </h3>
          <ul>
            <li>用户等级随平台礼物消耗及日常活跃实时累计，直播间发言和进场将附带对应勋章。</li>
            <li>已认证主播同步累计魅力等级，开通平台贵族后还可享受额外进场及经验加成特权。</li>
          </ul>
          <div class="quick-links">
            <button type="button" class="link-btn qumi-press" @click="router.push('/mine/wallet')">去送礼升级</button>
            <button type="button" class="link-btn outline qumi-press" @click="router.push('/mine/nobles')">贵族中心</button>
          </div>
        </section>
      </div>
    </main>
  </div>
</template>

<style scoped>
.level-page {
  min-height: 100dvh;
  background: #21170f;
  color: #ffe8b8;
  display: flex;
  flex-direction: column;
}

.level-header {
  height: calc(56px + var(--safe-top));
  padding: var(--safe-top) 6px 0;
  background: #21170f;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.header-title {
  margin: 0;
  color: #ffe8b8;
  font-size: 20px;
  font-weight: 500;
}

.icon-btn {
  width: 44px;
  height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
}

.spin {
  animation: spin 0.9s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.level-scroll {
  flex: 1;
  background: linear-gradient(180deg, #51351a 0%, #21170f 100%);
  padding: 16px;
}

.level-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.section-heading {
  margin: 0;
  color: #ffe8b8;
  font-size: 19px;
  font-weight: 600;
}

.level-card {
  border-radius: 12px;
  background: rgba(48, 35, 24, 0.8);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.card-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.card-title {
  flex: 1;
  color: #ffe8b8;
  font-size: 16px;
  font-weight: 500;
}

.level-badge {
  width: 30px;
  height: 30px;
  object-fit: contain;
}

.level-value {
  color: #ffffff;
  font-size: 23px;
  font-weight: 700;
  line-height: 1.1;
}

.xp-bar {
  height: 6px;
  border-radius: 999px;
  background: rgba(255, 232, 184, 0.14);
  overflow: hidden;
}

.xp-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #ffd179, #ffe8b8);
}

.xp-foot {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  color: #d9c9ac;
}

.unavailable-tip {
  margin: 4px 0;
  color: #d9c9ac;
  font-size: 14px;
}

.rule-card h3 {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 15px;
  color: #ffe8b8;
}

.rule-card ul {
  margin: 0;
  padding-left: 18px;
  font-size: 13px;
  line-height: 1.7;
  color: #d9c9ac;
}

.quick-links {
  margin-top: 4px;
  display: flex;
  gap: 10px;
}

.link-btn {
  flex: 1;
  height: 40px;
  border-radius: 10px;
  background: #ffd179;
  color: #3f280e;
  font-size: 13px;
  font-weight: 700;
}

.link-btn.outline {
  background: rgba(255, 255, 255, 0.1);
  color: #ffe8b8;
}
</style>
