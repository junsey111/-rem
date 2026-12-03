<script setup lang="ts">
import { ref, watch } from 'vue';
import { RefreshCw } from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import BottomSheet from '@/components/BottomSheet.vue';
import { useSessionStore } from '@/stores/session';
import type { GiftReceipt } from '@/types/platform';

const props = withDefaults(
  defineProps<{
    open: boolean;
    dark?: boolean;
  }>(),
  {
    dark: false,
  },
);

const emit = defineEmits<{
  dismiss: [];
}>();

const session = useSessionStore();
const loading = ref(false);
const loadingMore = ref(false);
const errorText = ref<string | null>(null);
const orders = ref<GiftReceipt[]>([]);
const nextCursor = ref('');

// 1:1 对齐 GiftHistorySheet.kt 时间格式 yyyy-MM-dd HH:mm
function formatTime(raw: string): string {
  if (!raw) return '';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw.slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

// 1:1 对齐 GiftHistorySheet.kt 状态文案与配色
function formatStatus(order: GiftReceipt): { text: string; tone: 'ok' | 'warn' | 'bad' } {
  const s = (order.status || '').toUpperCase();
  if (s === 'ACCEPTED' || s === 'COMPLETED' || s === 'SETTLED') {
    return { text: `已赠送 · 已扣 ${order.chargedCoins} 金币`, tone: 'ok' };
  }
  if (s === 'REJECTED' || s === 'FAILED') {
    return { text: '未赠送 · 未扣币', tone: 'bad' };
  }
  return { text: '结果待核实', tone: 'warn' };
}

async function loadInitial() {
  if (!session.token) return;
  loading.value = true;
  errorText.value = null;
  try {
    const res = await platformApi.giftHistory(session.token);
    orders.value = res.orders;
    nextCursor.value = res.nextCursor;
  } catch (err) {
    errorText.value = err instanceof Error ? err.message : '送礼记录加载失败';
  } finally {
    loading.value = false;
  }
}

async function loadMore() {
  if (!session.token || !nextCursor.value || loadingMore.value) return;
  loadingMore.value = true;
  try {
    const res = await platformApi.giftHistory(session.token, nextCursor.value);
    const seen = new Set(orders.value.map((o) => o.giftOrderId || o.requestId));
    const appended = res.orders.filter((o) => !seen.has(o.giftOrderId || o.requestId));
    orders.value = [...orders.value, ...appended];
    nextCursor.value = res.nextCursor;
  } catch (err) {
    errorText.value = err instanceof Error ? err.message : '加载更多失败';
  } finally {
    loadingMore.value = false;
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      void loadInitial();
    }
  },
);
</script>

<template>
  <BottomSheet
    :open="open"
    title="送礼记录"
    subtitle="这里只显示服务端已确认的赠送或拒绝。未查到记录时，请继续核实原送礼。"
    :dark="dark"
    @dismiss="emit('dismiss')"
  >
    <div class="history-wrap" :class="{ dark }">
      <div class="history-toolbar">
        <button
          type="button"
          class="refresh-btn qumi-press"
          :disabled="loading || loadingMore"
          @click="loadInitial"
        >
          <RefreshCw :size="13" :class="{ spin: loading }" />
          <span>刷新</span>
        </button>
      </div>

      <p v-if="errorText" class="error-line">{{ errorText }}</p>

      <div v-if="loading && orders.length === 0" class="state-box">
        <span class="loading-spinner" />
      </div>

      <div v-else-if="orders.length === 0 && !errorText" class="state-box">
        暂无送礼记录
      </div>

      <div v-else class="order-list">
        <div
          v-for="item in orders"
          :key="item.giftOrderId || item.requestId"
          class="order-card"
        >
          <div class="order-title">
            {{ item.giftName || item.giftId }} × {{ item.quantity }}
          </div>
          <div class="order-line">送给主播账号 {{ item.creatorId }}</div>
          <div class="order-status" :class="formatStatus(item).tone">
            {{ formatStatus(item).text }}
          </div>
          <div v-if="item.createdAt" class="order-line">
            {{ formatTime(item.createdAt) }}
          </div>
          <div v-if="item.giftOrderId || item.requestId" class="order-id">
            送礼单号 {{ item.giftOrderId || item.requestId }}
          </div>
        </div>

        <button
          v-if="nextCursor"
          type="button"
          class="more-btn qumi-press"
          :disabled="loading || loadingMore"
          @click="loadMore"
        >
          {{ loadingMore ? '正在加载…' : '加载更早记录' }}
        </button>
      </div>
    </div>
  </BottomSheet>
</template>

<style scoped>
.history-wrap {
  min-height: 200px;
  padding-bottom: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.history-toolbar {
  display: flex;
  justify-content: flex-end;
}

.refresh-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 11px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 12px;
  font-weight: 600;
}

.dark .refresh-btn {
  background: rgba(156, 114, 255, 0.16);
  color: #d5beff;
}

.refresh-btn:disabled {
  opacity: 0.5;
}

@keyframes history-spin {
  to {
    transform: rotate(360deg);
  }
}

.spin {
  animation: history-spin 0.85s linear infinite;
}

.error-line {
  margin: 0;
  font-size: 12px;
  color: var(--live);
}

.state-box {
  padding: 32px 16px;
  text-align: center;
  color: var(--muted);
  font-size: 13px;
  display: flex;
  justify-content: center;
  align-items: center;
}

.dark .state-box {
  color: #a09db6;
}

.loading-spinner {
  width: 24px;
  height: 24px;
  border: 2.5px solid rgba(112, 68, 216, 0.22);
  border-top-color: var(--accent);
  border-radius: 50%;
  animation: history-spin 0.8s linear infinite;
}

.order-list {
  display: flex;
  flex-direction: column;
}

.order-card {
  padding: 10px 0;
  border-bottom: 1px solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.dark .order-card {
  border-bottom-color: rgba(255, 255, 255, 0.08);
}

.order-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--ink);
}

.dark .order-title {
  color: #f6f5fc;
}

.order-line {
  font-size: 12px;
  color: var(--muted);
}

.dark .order-line {
  color: #a09db6;
}

.order-status {
  font-size: 12px;
  font-weight: 500;
}

.order-status.ok {
  color: var(--accent);
}

.dark .order-status.ok {
  color: #b794ff;
}

.order-status.bad {
  color: var(--muted);
}

.order-status.warn {
  color: var(--gold);
}

.order-id {
  font-size: 11px;
  color: var(--subtle);
}

.dark .order-id {
  color: #7b7892;
}

.more-btn {
  margin-top: 10px;
  height: 40px;
  border-radius: 12px;
  background: var(--raised);
  color: var(--ink-secondary);
  font-size: 13px;
  font-weight: 600;
}

.dark .more-btn {
  background: rgba(255, 255, 255, 0.10);
  color: #f6f5fc;
}
</style>
