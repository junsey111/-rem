<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Inbox } from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import ScreenHeader from '@/components/ScreenHeader.vue';
import { useSessionStore } from '@/stores/session';
import type { CreatorIncomeRow, GiftReceipt, RechargeOrder } from '@/types/platform';
import { businessStatusLabel, formatRelativeTime, formatRmb } from '@/utils/money';

type BillTab = 'gifts' | 'income' | 'recharges' | 'withdrawals';
type DirectionFilter = 'all' | 'in' | 'out';

interface WithdrawalRow {
  withdrawal_id: string;
  gross_fen: number;
  payout_fen: number;
  status: string;
  created_at: string;
}

const route = useRoute();
const router = useRouter();
const session = useSessionStore();

// 对齐 Android QumiBillsScreen 四栏结构，保留 H5 真实流水接口映射
const tabs: { id: BillTab; label: string }[] = [
  { id: 'gifts', label: '余额明细' },
  { id: 'income', label: '收益明细' },
  { id: 'recharges', label: '充值记录' },
  { id: 'withdrawals', label: '提现记录' },
];

const activeTab = ref<BillTab>(
  (() => {
    const q = String(route.query.tab || '').toLowerCase();
    if (q === 'recharges' || q === 'withdrawals' || q === 'income') return q;
    return 'gifts';
  })(),
);

const directionFilter = ref<DirectionFilter>('all');
const currentMonth = new Date().getMonth() + 1;

const loading = ref(true);
const gifts = ref<GiftReceipt[]>([]);
const giftNext = ref('');
const recharges = ref<RechargeOrder[]>([]);
const withdrawals = ref<WithdrawalRow[]>([]);
const incomes = ref<CreatorIncomeRow[]>([]);
const incomeNext = ref('');
const incomeBlocked = ref(false);
const loadingMore = ref(false);

// 余额明细 Tab 下支持按「全部 / 收入 / 支出」筛选
const filteredBalanceRows = computed(() => {
  const outRows = gifts.value.map((g) => ({
    id: `gift-${g.giftOrderId || g.requestId}`,
    kind: 'out' as const,
    title: `${g.giftName} × ${g.quantity}`,
    sub: `单号 ${g.requestId.slice(0, 14)}… · ${formatRelativeTime(g.createdAt)}`,
    amountText: `-${g.chargedCoins} 金币`,
    statusText: businessStatusLabel(g.status),
    createdAt: g.createdAt,
  }));
  const inRows = recharges.value.map((r) => ({
    id: `rec-${r.id}`,
    kind: 'in' as const,
    title: `充值入账 ${r.coins} 金币`,
    sub: `${r.id} · ${formatRelativeTime(r.createdAt)}`,
    amountText: `+${r.coins} 金币`,
    statusText: businessStatusLabel(r.status),
    createdAt: r.createdAt,
  }));

  if (directionFilter.value === 'in') return inRows;
  if (directionFilter.value === 'out') return outRows;
  return [...outRows, ...inRows].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
});

/** 拉取四类账单流水 */
async function loadAll() {
  if (!session.token) return;
  loading.value = true;
  incomeBlocked.value = false;
  try {
    const [gRes, rList, wRes] = await Promise.all([
      platformApi.giftHistory(session.token),
      platformApi.rechargeOrders(session.token),
      platformApi.businessRequest(session.token, '/revenue/withdrawals').catch(() => ({})),
    ]);
    gifts.value = gRes.orders;
    giftNext.value = gRes.nextCursor;
    recharges.value = rList;
    const wdRaw = (wRes as { withdrawals?: WithdrawalRow[] }).withdrawals;
    withdrawals.value = Array.isArray(wdRaw) ? wdRaw : [];

    try {
      const incRes = await platformApi.creatorIncome(session.token);
      incomes.value = incRes.items;
      incomeNext.value = incRes.nextBefore;
    } catch {
      incomeBlocked.value = true;
      incomes.value = [];
    }
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '账单加载失败');
  } finally {
    loading.value = false;
  }
}

async function loadMoreGifts() {
  if (!session.token || !giftNext.value || loadingMore.value) return;
  loadingMore.value = true;
  try {
    const res = await platformApi.giftHistory(session.token, giftNext.value);
    const seen = new Set(gifts.value.map((o) => o.giftOrderId || o.requestId));
    gifts.value = [
      ...gifts.value,
      ...res.orders.filter((o) => !seen.has(o.giftOrderId || o.requestId)),
    ];
    giftNext.value = res.nextCursor;
  } finally {
    loadingMore.value = false;
  }
}

async function loadMoreIncome() {
  if (!session.token || !incomeNext.value || loadingMore.value) return;
  loadingMore.value = true;
  try {
    const res = await platformApi.creatorIncome(session.token, '', incomeNext.value);
    const seen = new Set(incomes.value.map((i) => i.id));
    incomes.value = [...incomes.value, ...res.items.filter((i) => !seen.has(i.id))];
    incomeNext.value = res.nextBefore;
  } finally {
    loadingMore.value = false;
  }
}

onMounted(() => {
  void loadAll();
});
</script>

<template>
  <div class="bills-page">
    <ScreenHeader
      title="账单明细"
      show-refresh
      :loading="loading"
      @back="router.back()"
      @refresh="loadAll"
    />

    <!-- 顶部四栏切换 -->
    <div class="tab-strip">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        type="button"
        class="tab-btn qumi-press"
        :class="{ active: activeTab === tab.id }"
        @click="activeTab = tab.id"
      >
        <span>{{ tab.label }}</span>
        <i v-if="activeTab === tab.id" class="tab-indicator" />
      </button>
    </div>

    <!-- 对齐 Android #EDF2F5 月份与收支筛选条 -->
    <div class="filter-strip">
      <div class="qumi-container filter-inner">
        <div v-if="activeTab === 'gifts'" class="chip-row">
          <button
            type="button"
            class="filter-chip qumi-press"
            :class="{ active: directionFilter === 'all' }"
            @click="directionFilter = 'all'"
          >
            全部
          </button>
          <button
            type="button"
            class="filter-chip qumi-press"
            :class="{ active: directionFilter === 'in' }"
            @click="directionFilter = 'in'"
          >
            收入
          </button>
          <button
            type="button"
            class="filter-chip qumi-press"
            :class="{ active: directionFilter === 'out' }"
            @click="directionFilter = 'out'"
          >
            支出
          </button>
        </div>

        <div class="month-row">
          <strong class="month-text">{{ currentMonth }}月</strong>
          <span class="month-sub">实时入账与消费流水</span>
        </div>
      </div>
    </div>

    <main class="qumi-container bills-body">
      <!-- 1. 余额明细（含礼物支出与充值入账） -->
      <section v-if="activeTab === 'gifts'" class="bills-section">
        <div v-if="loading && filteredBalanceRows.length === 0" class="empty-state">
          <p>正在加载账单数据…</p>
        </div>
        <div v-else-if="filteredBalanceRows.length === 0" class="empty-state">
          <Inbox :size="40" color="#9BA2B0" />
          <strong>数据为空</strong>
          <span>当前筛选条件下暂无余额变动记录</span>
        </div>
        <div v-else class="qumi-card list-card">
          <div v-for="row in filteredBalanceRows" :key="row.id" class="bill-row">
            <div class="bill-left">
              <strong>{{ row.title }}</strong>
              <span>{{ row.sub }}</span>
            </div>
            <div class="bill-right">
              <strong :class="row.kind === 'in' ? 'plus' : 'minus'">{{ row.amountText }}</strong>
              <span>{{ row.statusText }}</span>
            </div>
          </div>
          <button
            v-if="giftNext && directionFilter !== 'in'"
            type="button"
            class="more-btn"
            :disabled="loadingMore"
            @click="loadMoreGifts"
          >
            {{ loadingMore ? '加载中…' : '加载更早记录' }}
          </button>
        </div>
      </section>

      <!-- 2. 主播收益明细 -->
      <section v-else-if="activeTab === 'income'" class="bills-section">
        <div v-if="incomeBlocked" class="empty-state">
          <Inbox :size="40" color="#9BA2B0" />
          <strong>数据为空</strong>
          <span>
            收益明细仅对已认证主播开放，可在
            <button type="button" class="inline-link" @click="router.push('/mine/creator')">
              主播中心
            </button>
            完成入驻认证
          </span>
        </div>
        <div v-else-if="incomes.length === 0" class="empty-state">
          <Inbox :size="40" color="#9BA2B0" />
          <strong>数据为空</strong>
          <span>暂无主播收益入账明细</span>
        </div>
        <div v-else class="qumi-card list-card">
          <div v-for="inc in incomes" :key="inc.id" class="bill-row">
            <div class="bill-left">
              <strong>{{ inc.description || inc.source }}</strong>
              <span>{{ formatRelativeTime(inc.createdAt) }}</span>
            </div>
            <div class="bill-right">
              <strong class="plus">+{{ inc.diamonds }} 钻石</strong>
              <span>{{ inc.coins }} 金币贡献</span>
            </div>
          </div>
          <button
            v-if="incomeNext"
            type="button"
            class="more-btn"
            :disabled="loadingMore"
            @click="loadMoreIncome"
          >
            {{ loadingMore ? '加载中…' : '加载更早明细' }}
          </button>
        </div>
      </section>

      <!-- 3. 充值订单 -->
      <section v-else-if="activeTab === 'recharges'" class="bills-section">
        <div v-if="loading && recharges.length === 0" class="empty-state">
          <p>正在加载充值记录…</p>
        </div>
        <div v-else-if="recharges.length === 0" class="empty-state">
          <Inbox :size="40" color="#9BA2B0" />
          <strong>数据为空</strong>
          <span>暂无充值订单记录</span>
        </div>
        <div v-else class="qumi-card list-card">
          <div v-for="r in recharges" :key="r.id" class="bill-row">
            <div class="bill-left">
              <strong>充值 {{ r.coins }} 金币</strong>
              <span>{{ r.id }} · {{ formatRelativeTime(r.createdAt) }}</span>
            </div>
            <div class="bill-right">
              <strong>{{ formatRmb(r.amountFen) }}</strong>
              <span>{{ businessStatusLabel(r.status) }}</span>
            </div>
          </div>
        </div>
      </section>

      <!-- 4. 提现记录 -->
      <section v-else class="bills-section">
        <div v-if="loading && withdrawals.length === 0" class="empty-state">
          <p>正在加载提现记录…</p>
        </div>
        <div v-else-if="withdrawals.length === 0" class="empty-state">
          <Inbox :size="40" color="#9BA2B0" />
          <strong>数据为空</strong>
          <span>暂无提现申请记录</span>
        </div>
        <div v-else class="qumi-card list-card">
          <div v-for="w in withdrawals" :key="w.withdrawal_id" class="bill-row">
            <div class="bill-left">
              <strong>提现申请 #{{ w.withdrawal_id }}</strong>
              <span>{{ formatRelativeTime(w.created_at) }}</span>
            </div>
            <div class="bill-right">
              <strong>{{ formatRmb(w.payout_fen) }}</strong>
              <span>{{ businessStatusLabel(w.status) }}</span>
            </div>
          </div>
        </div>
      </section>
    </main>
  </div>
</template>

<style scoped>
.bills-page {
  min-height: 100dvh;
  background: #edf2f5;
}

.tab-strip {
  display: flex;
  background: var(--surface);
  border-bottom: 1px solid var(--line);
}

.tab-btn {
  flex: 1;
  height: 46px;
  font-size: 14px;
  font-weight: 500;
  color: var(--muted);
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
}

.tab-btn.active {
  color: var(--ink);
  font-weight: 700;
}

.tab-indicator {
  position: absolute;
  bottom: 0;
  width: 28px;
  height: 3px;
  border-radius: 3px;
  background: var(--accent);
}

.filter-strip {
  background: #edf2f5;
  padding: 12px 16px 6px;
}

.filter-inner {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.chip-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.filter-chip {
  padding: 5px 14px;
  border-radius: 999px;
  background: #ffffff;
  color: var(--ink-secondary);
  font-size: 12px;
  font-weight: 600;
  border: 1px solid transparent;
}

.filter-chip.active {
  background: var(--accent-soft);
  color: var(--accent);
  border-color: rgba(112, 68, 216, 0.28);
}

.month-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}

.month-text {
  font-size: 27px;
  font-weight: 700;
  color: var(--ink);
  line-height: 1.1;
}

.month-sub {
  font-size: 12px;
  color: var(--muted);
}

.bills-body {
  padding: 8px 16px 28px;
}

.empty-state {
  padding: 72px 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 8px;
  color: var(--muted);
}

.empty-state strong {
  font-size: 15px;
  color: var(--ink-secondary);
}

.empty-state span {
  font-size: 12px;
  color: var(--muted);
}

.list-card {
  padding: 4px 15px;
}

.bill-row {
  padding: 13px 0;
  border-bottom: 1px solid var(--line);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.bill-row:last-child {
  border-bottom: none;
}

.bill-left {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.bill-left strong {
  font-size: 14px;
  color: var(--ink);
}

.bill-left span {
  font-size: 11px;
  color: var(--muted);
}

.bill-right {
  text-align: right;
  display: flex;
  flex-direction: column;
  gap: 3px;
  flex-shrink: 0;
}

.bill-right strong {
  font-size: 14px;
  color: var(--ink);
}

.bill-right strong.plus {
  color: var(--teal);
}

.bill-right strong.minus {
  color: var(--live);
}

.bill-right span {
  font-size: 11px;
  color: var(--muted);
}

.inline-link {
  color: var(--accent);
  font-weight: 700;
}

.more-btn {
  width: 100%;
  margin: 8px 0;
  height: 38px;
  border-radius: 10px;
  background: var(--raised);
  color: var(--ink-secondary);
  font-size: 12px;
  font-weight: 600;
}
</style>
