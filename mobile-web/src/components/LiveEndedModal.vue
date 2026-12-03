<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { ChevronRight, X } from 'lucide-vue-next';
import AuthedMedia from '@/components/AuthedMedia.vue';
import type { LiveSettlement } from '@/types/platform';

const props = withDefaults(
  defineProps<{
    open: boolean;
    settlement: LiveSettlement | null;
    username?: string;
    coverPath?: string | null;
    roomType?: 'SINGLE' | 'MULTI' | 'VOICE';
    startedAt?: number | null;
    durationSeconds?: number;
    loading?: boolean;
  }>(),
  {
    username: '主播',
    coverPath: null,
    roomType: 'SINGLE',
    startedAt: null,
    durationSeconds: 0,
    loading: false,
  },
);

const emit = defineEmits<{
  done: [];
}>();

const router = useRouter();

const roomTypeLabel = computed(() => {
  if (props.roomType === 'MULTI') return '多人间';
  if (props.roomType === 'VOICE') return '语音房';
  return '单人间';
});

const durationMinutes = computed(() => {
  const sec = Math.max(0, props.settlement?.durationSeconds ?? props.durationSeconds ?? 0);
  return Math.floor(sec / 60);
});

const rewardSummary = computed(() => {
  if (props.loading) return '统计中';
  if (!props.settlement) return '待核算';
  return `${props.settlement.rewardDiamonds}`;
});

const rewardLabel = computed(() =>
  props.settlement ? '本场收益（钻）' : '本场收入',
);

const formattedStartTime = computed(() => {
  const iso = props.settlement?.startedAt;
  const date = iso
    ? new Date(iso)
    : props.startedAt
      ? new Date(props.startedAt)
      : new Date();
  if (Number.isNaN(date.getTime())) return '-- --:--';
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mi = String(date.getMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}`;
});

function handleMoreData() {
  emit('done');
  void router.push('/mine/creator');
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="ended-overlay">
      <div class="ended-inner">
        <!-- 右上角关闭按钮 -->
        <div class="ended-top">
          <button
            type="button"
            class="close-btn qumi-press"
            aria-label="关闭直播统计"
            @click="emit('done')"
          >
            <X :size="22" />
          </button>
        </div>

        <!-- 居中主播封面 + 标题（对齐 Android QumiLiveEndedScreen） -->
        <div class="hero-block">
          <div class="cover-ring">
            <img src="/assets/live_placeholder_1.jpg" alt="" class="cover-img" />
            <div v-if="coverPath" class="cover-img overlay">
              <AuthedMedia :src="coverPath" kind="image" alt="直播封面" />
            </div>
          </div>
          <h1 class="ended-title">直播已结束</h1>
          <p class="ended-sub">
            {{ username }} ·
            {{
              settlement
                ? `共 ${settlement.supportersCount} 位观众送礼支持`
                : '本场观看数据暂未统计'
            }}
          </p>
        </div>

        <!-- 深紫半透明数据结算卡 -->
        <div class="stats-card">
          <div class="stats-row">
            <div class="stat-col">
              <strong>{{ rewardSummary }}</strong>
              <span>{{ rewardLabel }}</span>
            </div>
            <div class="stat-col">
              <strong>{{ durationMinutes }}</strong>
              <span>开播时长（分钟）</span>
            </div>
          </div>

          <div v-if="settlement" class="sub-metrics">
            <span>礼物 {{ settlement.giftCoins }} 金币</span>
            <span>门票 {{ settlement.watchUnlockCoins }} 金币</span>
          </div>

          <div class="meta-row">
            <span>开播时间：{{ formattedStartTime }}</span>
            <span>房间类型：{{ roomTypeLabel }}</span>
          </div>
        </div>

        <!-- 更多数据入口 -->
        <button type="button" class="more-btn qumi-press" @click="handleMoreData">
          <span>更多数据</span>
          <ChevronRight :size="16" />
        </button>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.ended-overlay {
  position: fixed;
  inset: 0;
  z-index: 80;
  background: linear-gradient(180deg, #1a1436 0%, #45346d 38%, #50639b 72%, #1a1539 100%);
  color: #fff;
  display: flex;
  justify-content: center;
  overflow-y: auto;
}

.ended-inner {
  width: 100%;
  max-width: 540px;
  min-height: 100%;
  padding: calc(var(--safe-top) + 12px) 16px calc(var(--safe-bottom) + 28px);
  display: flex;
  flex-direction: column;
}

.ended-top {
  display: flex;
  justify-content: flex-end;
}

.close-btn {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: 0;
  background: transparent;
  color: #fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.hero-block {
  margin-top: 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  text-align: center;
}

.cover-ring {
  position: relative;
  width: 84px;
  height: 84px;
  border-radius: 50%;
  padding: 2px;
  background: #fff;
  overflow: hidden;
}

.cover-img {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
  display: block;
}

.cover-img.overlay {
  position: absolute;
  inset: 2px;
  width: calc(100% - 4px);
  height: calc(100% - 4px);
}

.ended-title {
  margin: 0;
  font-size: 24px;
  font-weight: 700;
  color: #fff;
}

.ended-sub {
  margin: 0;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.58);
}

.stats-card {
  margin-top: 20px;
  margin-bottom: 20px;
  padding: 22px 18px;
  border-radius: 15px;
  background: rgba(25, 19, 47, 0.57);
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.stats-row {
  display: flex;
  justify-content: space-evenly;
  text-align: center;
}

.stat-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
}

.stat-col strong {
  font-size: 27px;
  font-weight: 700;
  color: #fff;
  line-height: 1.15;
}

.stat-col span {
  font-size: 14px;
  color: rgba(255, 255, 255, 0.84);
}

.sub-metrics {
  display: flex;
  justify-content: center;
  gap: 18px;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.72);
}

.meta-row {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.84);
}

.more-btn {
  align-self: center;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 8px 18px;
  border: 0;
  background: transparent;
  color: rgba(255, 255, 255, 0.88);
  font-size: 15px;
  cursor: pointer;
}
</style>
