<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { FileText, Info, QrCode, RefreshCw, Sparkles } from 'lucide-vue-next';
import { PlatformHttpError } from '@/api/client';
import { platformApi } from '@/api/platform';
import ModalDialog from '@/components/ModalDialog.vue';
import ScreenHeader from '@/components/ScreenHeader.vue';
import SupportQrDialog from '@/components/SupportQrDialog.vue';
import { useSessionStore } from '@/stores/session';
import type {
  CreatorDashboard,
  CreatorMoneyRules,
  GiftReceipt,
  RechargeOrder,
} from '@/types/platform';
import { formatCreatorRmb } from '@/utils/money';

const router = useRouter();
const session = useSessionStore();

// 与后端 alipay.router.ts 严格对齐的固定充值档位
const rechargeTiers = [
  { coins: 100, label: '100 金币', badge: '入门尝鲜' },
  { coins: 500, label: '500 金币', badge: '热门优选' },
  { coins: 1000, label: '1000 金币', badge: '畅享尊享' },
] as const;

const activeTab = ref<'recharges' | 'gifts'>('recharges');
const refreshing = ref(false);
const payingCoins = ref<number | null>(null);
const pendingPayNotice = ref(false);
const qrDialogOpen = ref(false);
const rulesInfoOpen = ref(false);

const recharges = ref<RechargeOrder[]>([]);
const gifts = ref<GiftReceipt[]>([]);
const nextGiftCursor = ref('');
const loadingMoreGifts = ref(false);

// 主播可提现钱包状态（对齐 Android QumiWalletScreen）
const creatorApproved = ref(false);
const withdrawableDiamonds = ref<number | null>(null);
const moneyRules = ref<CreatorMoneyRules | null>(null);
const creatorDash = ref<CreatorDashboard | null>(null);

const creatorRmbValue = computed(() => {
  if (withdrawableDiamonds.value === null) return '¥0.00';
  return formatCreatorRmb(withdrawableDiamonds.value, moneyRules.value);
});

function formatTime(raw: string): string {
  if (!raw) return '';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw.slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** 刷新金币余额、充值订单、礼物流水与主播可提现收益 */
async function loadAll() {
  if (!session.token) return;
  refreshing.value = true;
  try {
    const [, rechargeList, giftRes] = await Promise.all([
      session.refreshWallet(),
      platformApi.rechargeOrders(session.token),
      platformApi.giftHistory(session.token),
    ]);
    recharges.value = rechargeList;
    gifts.value = giftRes.orders;
    nextGiftCursor.value = giftRes.nextCursor;

    // 静默加载主播收益卡片数据（非主播不报错）
    const apps = await platformApi.creatorApplications(session.token).catch(() => []);
    const isApproved = apps.some((a) => a.status === 'APPROVED');
    creatorApproved.value = isApproved;
    if (isApproved) {
      const [wd, rules, dash] = await Promise.all([
        platformApi.creatorWithdrawable(session.token).catch(() => null),
        platformApi.financeRules(session.token).catch(() => null),
        platformApi.creatorDashboard(session.token).catch(() => null),
      ]);
      withdrawableDiamonds.value = wd;
      moneyRules.value = rules;
      creatorDash.value = dash;
    }
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '账单刷新失败');
  } finally {
    refreshing.value = false;
  }
}

/** 发起支付宝充值，当接口返回 503/404 时自动回退至客服二维码充值弹窗 */
async function handleAlipayRecharge(coins: number) {
  if (!session.token || payingCoins.value !== null) return;
  payingCoins.value = coins;
  try {
    const res = await platformApi.alipayRechargeUrl(session.token, coins);
    if (!res.payUrl) {
      throw new Error('未获取到支付跳转链接');
    }
    pendingPayNotice.value = true;
    // 在独立 WebClip 中优先新窗口打开支付宝页面，避免脱离当前 SPA 上下文
    const popup = window.open(res.payUrl, '_blank', 'noopener');
    if (!popup) {
      window.location.href = res.payUrl;
    }
  } catch (err) {
    if (err instanceof PlatformHttpError && (err.statusCode === 503 || err.statusCode === 404)) {
      session.showToast('在线支付宝尚未开通，可使用客服扫码充值');
      qrDialogOpen.value = true;
    } else {
      session.showToast(err instanceof Error ? err.message : '发起充值失败');
    }
  } finally {
    payingCoins.value = null;
  }
}

async function loadMoreGifts() {
  if (!session.token || !nextGiftCursor.value || loadingMoreGifts.value) return;
  loadingMoreGifts.value = true;
  try {
    const res = await platformApi.giftHistory(session.token, nextGiftCursor.value);
    const seen = new Set(gifts.value.map((g) => g.giftOrderId || g.requestId));
    gifts.value = [
      ...gifts.value,
      ...res.orders.filter((g) => !seen.has(g.giftOrderId || g.requestId)),
    ];
    nextGiftCursor.value = res.nextCursor;
  } finally {
    loadingMoreGifts.value = false;
  }
}

function goBack() {
  if (window.history.length > 1) router.back();
  else void router.replace('/mine');
}

onMounted(() => {
  void loadAll();
});
</script>

<template>
  <div class="wallet-page">
    <ScreenHeader
      title="余额与钱包"
      show-refresh
      :loading="refreshing"
      @back="goBack"
      @refresh="loadAll"
    >
      <template #right>
        <button
          type="button"
          class="header-bills-btn qumi-press"
          @click="router.push('/mine/bills')"
        >
          <FileText :size="15" />
          <span>账单</span>
        </button>
      </template>
    </ScreenHeader>

    <main class="wallet-body qumi-container">
      <!-- 对齐 Android QumiBalanceScreen 的浅紫渐变余额主卡 -->
      <section class="balance-hero">
        <div class="hero-top">
          <span class="hero-label">当前余额</span>
          <button
            type="button"
            class="refresh-chip qumi-press"
            :disabled="refreshing"
            @click="loadAll"
          >
            <RefreshCw :size="13" :class="{ spin: refreshing }" />
            <span>刷新</span>
          </button>
        </div>

        <div class="hero-value">
          <strong>{{ session.wallet?.balance ?? '--' }}</strong>
          <span>金币</span>
        </div>

        <p class="hero-tip">充值请联系客服或选择下方快捷档位，确认后由平台入账。</p>

        <button
          type="button"
          class="support-recharge-btn qumi-press"
          @click="qrDialogOpen = true"
        >
          <QrCode :size="15" />
          <span>充值 · 联系客服</span>
        </button>
      </section>

      <!-- 充值优惠横幅与支付宝快捷充值档位 -->
      <section class="qumi-card recharge-card">
        <div class="promo-banner">
          <img
            src="/assets/qumi_recharge_promo.png"
            alt="金币充值特惠"
            class="promo-img"
          />
          <div class="promo-copy">
            <div class="section-title">
              <Sparkles :size="15" color="#7044D8" />
              <h2>快捷充值档位</h2>
            </div>
            <p>支持支付宝一键拉起，未开通时自动切换客服核实入账</p>
          </div>
        </div>

        <div class="tiers-grid">
          <button
            v-for="tier in rechargeTiers"
            :key="tier.coins"
            type="button"
            class="tier-btn qumi-press"
            :disabled="payingCoins !== null"
            @click="handleAlipayRecharge(tier.coins)"
          >
            <span class="tier-badge">{{ tier.badge }}</span>
            <strong class="tier-coins">{{ tier.label }}</strong>
            <span class="tier-action">
              {{ payingCoins === tier.coins ? '创建订单…' : '立即充值' }}
            </span>
          </button>
        </div>
      </section>

      <!-- 已认证主播展示 Android QumiWalletScreen 彩虹渐变收益卡 -->
      <section v-if="creatorApproved" class="creator-rainbow-card">
        <div class="creator-inner-card">
          <div class="creator-top">
            <div class="creator-left">
              <div class="creator-title-row">
                <span class="yuan-badge">¥</span>
                <span class="creator-title">可提现收益</span>
                <button
                  type="button"
                  class="info-btn"
                  aria-label="折算说明"
                  @click="rulesInfoOpen = true"
                >
                  <Info :size="14" />
                </button>
              </div>
              <strong class="creator-rmb">{{ creatorRmbValue }}</strong>
              <span class="creator-sub">
                可用钻石 {{ withdrawableDiamonds ?? 0 }} · 累计收礼 {{ creatorDash?.totalGiftCoins ?? 0 }} 金币
              </span>
            </div>
          </div>

          <div class="creator-metrics">
            <div class="metric-item">
              <span>待结算钻石</span>
              <strong>{{ creatorDash?.pendingDiamonds ?? 0 }}</strong>
            </div>
            <div class="metric-divider" />
            <div class="metric-item">
              <span>累计开播场次</span>
              <strong>{{ creatorDash?.totalSessions ?? 0 }}</strong>
            </div>
          </div>

          <div class="creator-actions">
            <button
              type="button"
              class="btn-withdraw qumi-press"
              @click="router.push('/mine/services')"
            >
              提现
            </button>
            <button
              type="button"
              class="btn-withdraw-records qumi-press"
              @click="router.push('/mine/bills?tab=withdrawals')"
            >
              提现记录
            </button>
          </div>
        </div>
      </section>

      <!-- 充值明细与送礼消费切换 -->
      <section class="ledger-card qumi-card">
        <div class="ledger-tabs">
          <button
            type="button"
            class="ledger-tab"
            :class="{ active: activeTab === 'recharges' }"
            @click="activeTab = 'recharges'"
          >
            充值明细 ({{ recharges.length }})
          </button>
          <button
            type="button"
            class="ledger-tab"
            :class="{ active: activeTab === 'gifts' }"
            @click="activeTab = 'gifts'"
          >
            礼物支出 ({{ gifts.length }})
          </button>
        </div>

        <div v-if="activeTab === 'recharges'" class="ledger-list">
          <div v-if="recharges.length === 0" class="empty-tip">暂无金币充值入账记录</div>
          <div v-for="item in recharges" :key="item.id" class="ledger-row">
            <div>
              <strong>+{{ item.coins }} 金币</strong>
              <span class="sub">
                {{ item.source === 'ALIPAY' ? '支付宝充值' : item.source || '平台入账' }} ·
                {{ formatTime(item.createdAt) }}
              </span>
            </div>
            <span class="delta plus">余额 {{ item.balanceAfter ?? '--' }}</span>
          </div>
        </div>

        <div v-else class="ledger-list">
          <div v-if="gifts.length === 0" class="empty-tip">暂无送礼消费记录</div>
          <div v-for="g in gifts" :key="g.giftOrderId || g.requestId" class="ledger-row">
            <div>
              <strong>{{ g.giftName || g.giftId }} x{{ g.quantity }}</strong>
              <span class="sub">房间 #{{ g.liveSessionId }} · {{ formatTime(g.createdAt) }}</span>
            </div>
            <span class="delta minus">-{{ g.chargedCoins }} 金币</span>
          </div>
          <button
            v-if="nextGiftCursor"
            type="button"
            class="more-btn qumi-press"
            :disabled="loadingMoreGifts"
            @click="loadMoreGifts"
          >
            {{ loadingMoreGifts ? '加载中…' : '加载更多送礼记录' }}
          </button>
        </div>
      </section>
    </main>

    <SupportQrDialog :open="qrDialogOpen" kind="recharge" @dismiss="qrDialogOpen = false" />

    <ModalDialog
      :open="rulesInfoOpen"
      title="收益折算说明"
      :message="
        moneyRules
          ? `当前兑换比例：${moneyRules.diamondUnits} 钻石 = ¥${(moneyRules.fiatFen / 100).toFixed(2)}，平台技术服务费率 ${(moneyRules.platformFeeBps / 100).toFixed(2)}%，最低提现门槛 ${moneyRules.minimumDiamonds} 钻石。`
          : '提现规则由运营后台统一配置，可在提现办理页面查看实时汇率与手续费明细。'
      "
      confirm-label="我知道了"
      @confirm="rulesInfoOpen = false"
      @dismiss="rulesInfoOpen = false"
    />

    <ModalDialog
      :open="pendingPayNotice"
      title="支付状态确认"
      message="如果您已在浏览器或支付宝完成付款，请点击下方按钮刷新最新金币余额。"
      confirm-label="已付款，刷新余额"
      dismiss-label="稍后再看"
      @confirm="
        pendingPayNotice = false;
        loadAll();
      "
      @dismiss="pendingPayNotice = false"
    >
      <div class="refresh-row">
        <RefreshCw :size="15" color="#7044D8" />
        <span>入账一般 1~3 秒同步到账</span>
      </div>
    </ModalDialog>
  </div>
</template>

<style scoped>
.wallet-page {
  min-height: 100dvh;
  background: var(--canvas);
  padding-bottom: calc(var(--safe-bottom) + 24px);
}

.header-bills-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 10px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 12px;
  font-weight: 600;
}

.wallet-body {
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.balance-hero {
  border-radius: 18px;
  padding: 20px 18px;
  background: linear-gradient(135deg, #e2d7ff 0%, #f2e9ff 52%, #e4dfff 100%);
  border: 1px solid rgba(112, 68, 216, 0.14);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.hero-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.hero-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--ink-secondary);
}

.refresh-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.72);
  color: var(--accent);
  font-size: 12px;
  font-weight: 600;
}

.hero-value {
  display: flex;
  align-items: baseline;
  gap: 6px;
  margin-top: 2px;
}

.hero-value strong {
  font-size: 32px;
  font-weight: 800;
  color: var(--accent);
  line-height: 1.1;
}

.hero-value span {
  font-size: 14px;
  font-weight: 600;
  color: var(--ink-secondary);
}

.hero-tip {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
  line-height: 1.5;
}

.support-recharge-btn {
  margin-top: 4px;
  height: 42px;
  border-radius: 999px;
  background: var(--accent);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 14px;
  font-weight: 700;
  box-shadow: 0 6px 16px rgba(112, 68, 216, 0.25);
}

.recharge-card {
  padding: 15px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.promo-banner {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 14px;
  background: linear-gradient(90deg, #f6f2ff 0%, #eef6ff 100%);
}

.promo-img {
  width: 52px;
  height: 52px;
  border-radius: 12px;
  object-fit: cover;
  flex-shrink: 0;
}

.promo-copy {
  flex: 1;
  min-width: 0;
}

.section-title {
  display: flex;
  align-items: center;
  gap: 6px;
}

.section-title h2 {
  margin: 0;
  font-size: 15px;
  color: var(--ink);
}

.promo-copy p {
  margin: 4px 0 0;
  font-size: 11px;
  color: var(--muted);
  line-height: 1.4;
}

.tiers-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.tier-btn {
  border-radius: 14px;
  padding: 12px 8px;
  background: var(--accent-soft);
  border: 1px solid rgba(112, 68, 216, 0.2);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
}

.tier-badge {
  font-size: 10px;
  font-weight: 600;
  color: var(--accent);
  background: rgba(112, 68, 216, 0.12);
  padding: 2px 7px;
  border-radius: 999px;
}

.tier-coins {
  font-size: 16px;
  color: var(--ink);
}

.tier-action {
  font-size: 11px;
  font-weight: 700;
  color: var(--accent);
}

.creator-rainbow-card {
  border-radius: 20px;
  padding: 10px;
  background: linear-gradient(135deg, #b5d8ff 0%, #e0f6f8 50%, #ffe7f1 100%);
}

.creator-inner-card {
  border-radius: 15px;
  background: #ffffff;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.creator-title-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.yuan-badge {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #f5a623;
  color: #ffffff;
  font-size: 12px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.creator-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--ink-secondary);
}

.info-btn {
  color: var(--subtle);
  display: inline-flex;
  align-items: center;
}

.creator-rmb {
  display: block;
  margin-top: 4px;
  font-size: 28px;
  font-weight: 800;
  color: #cf182d;
}

.creator-sub {
  font-size: 12px;
  color: var(--muted);
}

.creator-metrics {
  display: flex;
  align-items: center;
  background: #f8f9fc;
  border-radius: 12px;
  padding: 10px 12px;
}

.metric-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}

.metric-item span {
  font-size: 11px;
  color: var(--muted);
}

.metric-item strong {
  font-size: 15px;
  color: var(--ink);
}

.metric-divider {
  width: 1px;
  height: 24px;
  background: var(--line);
}

.creator-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.btn-withdraw {
  height: 40px;
  border-radius: 999px;
  background: var(--accent);
  color: #ffffff;
  font-size: 13px;
  font-weight: 700;
}

.btn-withdraw-records {
  height: 40px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 13px;
  font-weight: 700;
}

.ledger-card {
  overflow: hidden;
}

.ledger-tabs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  border-bottom: 1px solid var(--line);
}

.ledger-tab {
  height: 44px;
  font-size: 13px;
  font-weight: 600;
  color: var(--muted);
  position: relative;
}

.ledger-tab.active {
  color: var(--accent);
}

.ledger-tab.active::after {
  content: '';
  position: absolute;
  left: 26%;
  right: 26%;
  bottom: 0;
  height: 3px;
  border-radius: 3px 3px 0 0;
  background: var(--accent);
}

.ledger-list {
  padding: 6px 15px 14px;
  display: flex;
  flex-direction: column;
}

.empty-tip {
  padding: 32px 12px;
  text-align: center;
  font-size: 13px;
  color: var(--muted);
}

.ledger-row {
  padding: 12px 0;
  border-bottom: 1px solid var(--line);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.ledger-row:last-child {
  border-bottom: none;
}

.ledger-row strong {
  display: block;
  font-size: 14px;
  color: var(--ink);
}

.sub {
  display: block;
  margin-top: 3px;
  font-size: 11px;
  color: var(--muted);
}

.delta {
  font-size: 13px;
  font-weight: 700;
  flex-shrink: 0;
}

.delta.plus {
  color: var(--teal);
}

.delta.minus {
  color: var(--gold);
}

.more-btn {
  margin-top: 10px;
  height: 38px;
  border-radius: 10px;
  background: var(--raised);
  color: var(--ink-secondary);
  font-size: 12px;
  font-weight: 600;
}

.refresh-row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--accent);
  font-weight: 600;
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
