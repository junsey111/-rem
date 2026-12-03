<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { AlertTriangle, CheckCircle2, FileWarning, RefreshCw, ShieldAlert, WalletCards } from 'lucide-vue-next';
import { PlatformHttpError, newUuidV4 } from '@/api/client';
import { platformApi } from '@/api/platform';
import ScreenHeader from '@/components/ScreenHeader.vue';
import { LocalOutbox } from '@/services/outbox';
import { useSessionStore } from '@/stores/session';
import type { CreatorApplicationRow, CreatorMoneyRules, RechargeOrder } from '@/types/platform';
import {
  businessStatusLabel,
  creatorFeeFen,
  creatorGrossFen,
  formatCreatorRmb,
  formatRelativeTime,
  formatRmb,
  withdrawalUnitsForFen,
  yuanInputFen,
} from '@/utils/money';

type ServiceTab = 'withdrawals' | 'refunds' | 'creator' | 'reports';

interface PendingBusinessCmd {
  path: string;
  body: Record<string, unknown>;
}

interface WithdrawalRecord {
  withdrawal_id: string;
  request_id: string;
  diamonds: number;
  gross_fen: number;
  fee_fen: number;
  payout_fen: number;
  payout_method: string;
  payout_account: string;
  status: string;
  created_at: string;
}

interface RefundRecord {
  refund_id: string;
  recharge_request_id: string;
  amount_fen: number;
  reason: string;
  status: string;
  created_at: string;
}

interface ReportRecord {
  review_id: string;
  target_type: string;
  target_id: string;
  content: string;
  status: string;
  decision_reason: string;
  created_at: string;
}

const route = useRoute();
const router = useRouter();
const session = useSessionStore();

const tabs: { id: ServiceTab; label: string }[] = [
  { id: 'withdrawals', label: '收益提现' },
  { id: 'refunds', label: '充值退款' },
  { id: 'creator', label: '主播入驻' },
  { id: 'reports', label: '举报记录' },
];

const activeTab = ref<ServiceTab>(
  (() => {
    const q = String(route.query.tab || '').toLowerCase();
    if (q === 'refunds' || q === 'creator' || q === 'reports') return q;
    return 'withdrawals';
  })(),
);

watch(activeTab, (value) => {
  const query = { ...route.query };
  if (value === 'withdrawals') delete query.tab;
  else query.tab = value;
  const current = String(route.query.tab || '');
  const next = value === 'withdrawals' ? '' : value;
  if (current !== next) void router.replace({ query });
});

const loading = ref(true);
const submitting = ref(false);
const pendingCmd = ref<PendingBusinessCmd | null>(null);

// 提现状态
const availableDiamonds = ref<number | null>(null);
const rules = ref<CreatorMoneyRules | null>(null);
const withdrawals = ref<WithdrawalRecord[]>([]);
const yuanInput = ref('');
const payoutMethod = ref('bank');
const payoutAccount = ref('');
const payoutName = ref('');

// 退款状态
const recharges = ref<RechargeOrder[]>([]);
const refunds = ref<RefundRecord[]>([]);
const refundOrderId = ref('');
const refundYuanInput = ref('');
const refundReason = ref('');

// 入驻与举报状态
const creatorApps = ref<CreatorApplicationRow[]>([]);
const reports = ref<ReportRecord[]>([]);
const creatorName = ref('');
const creatorPhone = ref('');

function outbox() {
  return new LocalOutbox<PendingBusinessCmd>('business_cmd', session.user?.id || 0);
}

/** 实时计算用户输入人民币金额对应的精准钻石数量、手续费与实到账 */
const withdrawPreview = computed(() => {
  const fen = yuanInputFen(yuanInput.value);
  const units = withdrawalUnitsForFen(fen, rules.value);
  if (!fen || !units || !rules.value) {
    return { fen, units, grossFen: 0, feeFen: 0, netFen: 0 };
  }
  const grossFen = creatorGrossFen(units, rules.value) ?? 0;
  const feeFen = creatorFeeFen(grossFen, rules.value);
  return {
    fen,
    units,
    grossFen,
    feeFen,
    netFen: grossFen - feeFen,
  };
});

async function loadAll() {
  if (!session.token) return;
  loading.value = true;
  pendingCmd.value = outbox().load();
  try {
    const [avail, ruleObj, wdRes, rfRes, orderList, creatorList, rptRes] = await Promise.all([
      platformApi.creatorWithdrawable(session.token).catch(() => null),
      platformApi.financeRules(session.token).catch(() => null),
      platformApi.businessRequest(session.token, '/revenue/withdrawals').catch(() => ({})),
      platformApi.businessRequest(session.token, '/revenue/refunds').catch(() => ({})),
      platformApi.rechargeOrders(session.token).catch(() => [] as RechargeOrder[]),
      platformApi.creatorApplications(session.token).catch(() => [] as CreatorApplicationRow[]),
      platformApi.businessRequest(session.token, '/revenue/reports').catch(() => ({})),
    ]);
    availableDiamonds.value = avail;
    rules.value = ruleObj;
    if (ruleObj?.payoutMethods?.length && !ruleObj.payoutMethods.includes(payoutMethod.value)) {
      payoutMethod.value = ruleObj.payoutMethods[0] ?? 'bank';
    }
    const wdList = (wdRes as Record<string, unknown>).withdrawals;
    const rfList = (rfRes as Record<string, unknown>).refunds;
    const rptList = (rptRes as Record<string, unknown>).reviews;
    withdrawals.value = Array.isArray(wdList) ? (wdList as WithdrawalRecord[]) : [];
    refunds.value = Array.isArray(rfList) ? (rfList as RefundRecord[]) : [];
    recharges.value = orderList;
    creatorApps.value = creatorList;
    reports.value = Array.isArray(rptList) ? (rptList as ReportRecord[]) : [];
  } finally {
    loading.value = false;
  }
}

/** 统一使用 LocalOutbox 持久化提交并防止重放错单 */
async function executeCommand(cmd: PendingBusinessCmd, successMsg: string) {
  if (!session.token || submitting.value) return;
  const box = outbox();
  if (!box.load()) {
    box.save(cmd);
    pendingCmd.value = cmd;
  }
  submitting.value = true;
  try {
    await platformApi.businessRequest(session.token, cmd.path, 'POST', cmd.body);
    box.clear();
    pendingCmd.value = null;
    session.showToast(successMsg);
    yuanInput.value = '';
    refundReason.value = '';
    creatorName.value = '';
    creatorPhone.value = '';
    await loadAll();
  } catch (err) {
    if (err instanceof PlatformHttpError && err.statusCode >= 400 && err.statusCode < 500) {
      box.clear();
      pendingCmd.value = null;
    }
    session.showToast(err instanceof Error ? err.message : '操作未能确认，请使用原单号重试');
  } finally {
    submitting.value = false;
  }
}

function submitWithdrawal() {
  if (pendingCmd.value) {
    void executeCommand(pendingCmd.value, '提现申请已确认');
    return;
  }
  if (!rules.value || !rules.value.withdrawalsEnabled) {
    session.showToast('平台当前暂未开放提现功能');
    return;
  }
  if (!withdrawPreview.value.units) {
    session.showToast('请输入符合换算规则且不低于最低限额的提现金额（元）');
    return;
  }
  if (
    availableDiamonds.value !== null &&
    withdrawPreview.value.units > availableDiamonds.value
  ) {
    session.showToast('可提现钻石余额不足');
    return;
  }
  if (!payoutAccount.value.trim() || !payoutName.value.trim()) {
    session.showToast('请完整填写收款账号与收款人真实姓名');
    return;
  }
  void executeCommand(
    {
      path: '/revenue/withdrawals',
      body: {
        request_id: newUuidV4(),
        diamonds: withdrawPreview.value.units,
        payout_method: payoutMethod.value,
        payout_account: payoutAccount.value.trim(),
        payout_name: payoutName.value.trim(),
      },
    },
    '提现申请已受理，等待财务打款审核',
  );
}

function submitRefund() {
  if (pendingCmd.value) {
    void executeCommand(pendingCmd.value, '退款申请已确认');
    return;
  }
  const reqId = refundOrderId.value.trim();
  const fen = yuanInputFen(refundYuanInput.value);
  const reason = refundReason.value.trim();
  if (!reqId) {
    session.showToast('请选择或填写待退款的充值订单号');
    return;
  }
  if (!fen) {
    session.showToast('请输入有效的退款金额（元）');
    return;
  }
  if (!reason) {
    session.showToast('请简要说明退款原因');
    return;
  }
  void executeCommand(
    {
      path: '/revenue/refunds',
      body: {
        request_id: newUuidV4(),
        recharge_request_id: reqId,
        amount_fen: fen,
        reason,
      },
    },
    '退款申请已提交审核',
  );
}

function submitCreatorApp() {
  if (pendingCmd.value) {
    void executeCommand(pendingCmd.value, '主播入驻申请已确认');
    return;
  }
  const cleanName = creatorName.value.trim();
  const digits = creatorPhone.value.replace(/\D/g, '');
  if (cleanName.length < 2 || digits.length < 6) {
    session.showToast('请填写姓名及有效联系电话');
    return;
  }
  void executeCommand(
    {
      path: '/revenue/creator-applications',
      body: {
        request_id: newUuidV4(),
        content: `申请姓名：${cleanName}`,
        evidence_reference: `联系电话：${creatorPhone.value.trim()}`,
      },
    },
    '主播入驻申请已提交',
  );
}

function fillOrder(order: RechargeOrder) {
  refundOrderId.value = order.id;
  refundYuanInput.value = (order.amountFen / 100).toFixed(2);
}

/** 根据业务状态返回语义色调样式类 */
function statusTone(status: string): 'ok' | 'bad' | 'warn' | 'muted' {
  const s = status.toUpperCase();
  if (s === 'APPROVED' || s === 'PAID' || s === 'RESOLVED' || s === 'ACCEPTED') return 'ok';
  if (s === 'REJECTED' || s === 'REMOVED') return 'bad';
  if (s === 'DISMISSED' || s === 'LEFT') return 'muted';
  return 'warn';
}

onMounted(() => {
  void loadAll();
});
</script>

<template>
  <div class="svc-page">
    <ScreenHeader title="账户服务" show-refresh :loading="loading" @back="router.back()" @refresh="loadAll" />

    <div class="tab-strip">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        type="button"
        class="tab-btn qumi-press"
        :class="{ active: activeTab === tab.id }"
        :aria-pressed="activeTab === tab.id"
        @click="activeTab = tab.id"
      >
        {{ tab.label }}
      </button>
    </div>

    <main class="qumi-container svc-body">
      <!-- 未确认本地幂等操作提醒 -->
      <div v-if="pendingCmd" class="qumi-card pending-box">
        <AlertTriangle :size="18" color="#D97706" />
        <div class="pending-info">
          <strong>有一笔未确认业务单待核实</strong>
          <span>接口 {{ pendingCmd.path }} · 请点击下方重试确认，系统保证不重复扣款或建单。</span>
        </div>
        <button
          type="button"
          class="retry-cmd qumi-press"
          :disabled="submitting"
          @click="executeCommand(pendingCmd, '已补确认原请求结果')"
        >
          <RefreshCw :size="14" /> 重试
        </button>
      </div>

      <!-- 1. 收益提现 -->
      <template v-if="activeTab === 'withdrawals'">
        <section class="qumi-card form-card">
          <div class="summary-bar">
            <WalletCards :size="20" color="#7044D8" />
            <div>
              <span>可提现收益</span>
              <strong>{{ formatCreatorRmb(availableDiamonds, rules) }}</strong>
              <small v-if="availableDiamonds !== null">（{{ availableDiamonds }} 钻石）</small>
            </div>
          </div>

          <div v-if="rules" class="rules-note">
            当前规则：{{ rules.diamondUnits }} 钻石 = {{ formatRmb(rules.fiatFen) }} · 平台服务费
            {{ (rules.platformFeeBps / 100).toFixed(2) }}% · 最低提现 {{ rules.minimumDiamonds }} 钻石
          </div>

          <label class="field">
            <span>提现金额（元）</span>
            <input v-model="yuanInput" type="number" step="0.01" placeholder="请输入希望提现的人民币金额" />
          </label>

          <div v-if="withdrawPreview.fen" class="calc-preview">
            <template v-if="withdrawPreview.units">
              需要扣除 <strong>{{ withdrawPreview.units }} 钻石</strong> · 手续费
              {{ formatRmb(withdrawPreview.feeFen) }} · 预计到账
              <strong>{{ formatRmb(withdrawPreview.netFen) }}</strong>
            </template>
            <template v-else>
              该金额无法精准换算为整数钻石（或低于最低提现门槛 {{ rules?.minimumDiamonds ?? 1 }} 钻石）
            </template>
          </div>

          <div class="method-row">
            <button
              v-for="m in rules?.payoutMethods ?? ['bank', 'alipay']"
              :key="m"
              type="button"
              class="method-chip"
              :class="{ active: payoutMethod === m }"
              @click="payoutMethod = m"
            >
              {{ m === 'bank' ? '银行卡' : m === 'alipay' ? '支付宝' : m }}
            </button>
          </div>

          <label class="field">
            <span>收款账号</span>
            <input v-model="payoutAccount" type="text" maxlength="100" placeholder="银行卡号或支付宝账号" />
          </label>
          <label class="field">
            <span>收款人真实姓名</span>
            <input v-model="payoutName" type="text" maxlength="40" placeholder="必须与实名账户一致" />
          </label>

          <button
            type="button"
            class="primary-btn qumi-press"
            :disabled="submitting || !rules?.withdrawalsEnabled"
            @click="submitWithdrawal"
          >
            {{ submitting ? '提交中…' : rules?.withdrawalsEnabled ? '发起提现申请' : '平台暂未开放提现' }}
          </button>
        </section>

        <section class="qumi-card list-card">
          <h3>提现记录</h3>
          <div v-if="withdrawals.length === 0" class="empty-tip">暂无提现申请记录</div>
          <div v-for="w in withdrawals" :key="w.withdrawal_id" class="rec-row">
            <div class="rec-left">
              <strong>{{ formatRmb(w.gross_fen) }}（实打款 {{ formatRmb(w.payout_fen) }}）</strong>
              <span>单号 #{{ w.withdrawal_id }} · {{ w.payout_method }} {{ w.payout_account }}</span>
              <span>{{ formatRelativeTime(w.created_at) }}</span>
            </div>
            <span class="status-pill" :class="statusTone(w.status)">{{ businessStatusLabel(w.status) }}</span>
          </div>
        </section>
      </template>

      <!-- 2. 充值退款 -->
      <template v-else-if="activeTab === 'refunds'">
        <section class="qumi-card form-card">
          <h3>申请订单退款</h3>
          <p class="tab-hint">输入本人已到账的充值订单号，按原订单整单申请。</p>
          <div v-if="recharges.length > 0" class="order-pills">
            <button
              v-for="ord in recharges.slice(0, 6)"
              :key="ord.id"
              type="button"
              class="order-pill"
              :class="{ active: refundOrderId === ord.id }"
              @click="fillOrder(ord)"
            >
              {{ ord.coins }} 金币（{{ formatRmb(ord.amountFen) }}）
            </button>
          </div>
          <label class="field">
            <span>充值订单号 (request_id)</span>
            <input v-model="refundOrderId" type="text" placeholder="点击上方最近订单自动填入，或手动输入" />
          </label>
          <label class="field">
            <span>申请退款金额（元）</span>
            <input v-model="refundYuanInput" type="number" step="0.01" placeholder="如 1.00" />
          </label>
          <label class="field">
            <span>退款说明</span>
            <textarea v-model="refundReason" rows="2" maxlength="200" placeholder="请说明退款原因" />
          </label>
          <button type="button" class="primary-btn qumi-press" :disabled="submitting" @click="submitRefund">
            {{ submitting ? '提交中…' : '提交退款申请' }}
          </button>
        </section>

        <section class="qumi-card list-card">
          <h3>退款审核记录</h3>
          <div v-if="refunds.length === 0" class="empty-tip">暂无退款申请记录</div>
          <div v-for="r in refunds" :key="r.refund_id" class="rec-row">
            <div class="rec-left">
              <strong>{{ formatRmb(r.amount_fen) }}</strong>
              <span>原单号 {{ r.recharge_request_id }}</span>
              <span>{{ r.reason }} · {{ formatRelativeTime(r.created_at) }}</span>
            </div>
            <span class="status-pill" :class="statusTone(r.status)">{{ businessStatusLabel(r.status) }}</span>
          </div>
        </section>
      </template>

      <!-- 3. 主播入驻 -->
      <template v-else-if="activeTab === 'creator'">
        <section class="qumi-card form-card">
          <h3>主播资质申请</h3>
          <p class="tab-hint">运营审核材料后开通主播权限，材料引用不等于实名认证。</p>
          <div v-if="creatorApps.some((a) => a.status === 'APPROVED')" class="ok-banner">
            <CheckCircle2 :size="17" color="#0D9488" />
            <span>您已通过主播资质认证，可前往主播中心开启直播。</span>
          </div>
          <template v-else>
            <label class="field">
              <span>申请人姓名</span>
              <input v-model="creatorName" type="text" maxlength="30" placeholder="真实姓名" />
            </label>
            <label class="field">
              <span>联系电话</span>
              <input v-model="creatorPhone" type="tel" maxlength="20" placeholder="手机号码" />
            </label>
            <button type="button" class="primary-btn qumi-press" :disabled="submitting" @click="submitCreatorApp">
              {{ submitting ? '提交中…' : '提交入驻申请' }}
            </button>
          </template>
        </section>

        <section class="qumi-card list-card">
          <h3>入驻审核历史</h3>
          <div v-if="creatorApps.length === 0" class="empty-tip">暂无入驻申请记录</div>
          <div v-for="a in creatorApps" :key="a.reviewId" class="rec-row">
            <div class="rec-left">
              <strong>{{ a.content }}</strong>
              <span>{{ a.evidenceReference }}</span>
              <span v-if="a.decisionReason">批复：{{ a.decisionReason }}</span>
            </div>
            <span class="status-pill" :class="statusTone(a.status)">{{ businessStatusLabel(a.status) }}</span>
          </div>
        </section>
      </template>

      <!-- 4. 举报进度 -->
      <template v-else>
        <section class="qumi-card form-card">
          <div class="report-head">
            <ShieldAlert :size="20" color="#E84B8A" />
            <div>
              <h3>违规内容与用户举报</h3>
              <p>提交证据截图与详情，运营团队核实后将反馈处置结果</p>
            </div>
          </div>
          <button type="button" class="primary-btn qumi-press" @click="router.push('/report')">
            <FileWarning :size="16" /> 发起新举报
          </button>
        </section>

        <section class="qumi-card list-card">
          <h3>我的举报处理进度</h3>
          <div v-if="reports.length === 0" class="empty-tip">暂无举报记录</div>
          <div v-for="rpt in reports" :key="rpt.review_id" class="rec-row">
            <div class="rec-left">
              <strong>对象 {{ rpt.target_type }} #{{ rpt.target_id }}</strong>
              <span>{{ rpt.content }}</span>
              <span v-if="rpt.decision_reason">回复：{{ rpt.decision_reason }}</span>
            </div>
            <span class="status-pill" :class="statusTone(rpt.status)">{{ businessStatusLabel(rpt.status) }}</span>
          </div>
        </section>
      </template>
    </main>
  </div>
</template>

<style scoped>
.svc-page {
  min-height: 100dvh;
  background: #f5f4fa;
}

.tab-strip {
  display: flex;
  background: var(--surface);
  border-bottom: 1px solid var(--line);
}

.tab-btn {
  flex: 1;
  height: 44px;
  font-size: 13px;
  font-weight: 600;
  color: var(--muted);
  position: relative;
}

.tab-btn.active {
  color: var(--accent);
}

.tab-btn.active::after {
  content: '';
  position: absolute;
  left: 20%;
  right: 20%;
  bottom: 0;
  height: 3px;
  border-radius: 3px 3px 0 0;
  background: var(--accent);
}

.svc-body {
  padding: 12px 16px 32px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.pending-box {
  padding: 12px 14px;
  background: var(--gold-soft);
  display: flex;
  align-items: center;
  gap: 10px;
}

.pending-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.pending-info strong {
  font-size: 13px;
  color: var(--ink);
}

.pending-info span {
  font-size: 11px;
  color: var(--ink-secondary);
}

.retry-cmd {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 10px;
  border-radius: 999px;
  background: #ffffff;
  color: var(--accent);
  font-size: 12px;
  font-weight: 700;
}

.form-card,
.list-card {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.form-card h3,
.list-card h3 {
  margin: 0;
  font-size: 16px;
  color: var(--ink);
}

.tab-hint {
  margin: -4px 0 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--muted);
}

.summary-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px;
  border-radius: 14px;
  background: var(--header-aurora);
}

.summary-bar div {
  display: flex;
  align-items: baseline;
  gap: 6px;
  flex-wrap: wrap;
}

.summary-bar span {
  font-size: 13px;
  color: var(--ink-secondary);
}

.summary-bar strong {
  font-size: 20px;
  color: var(--accent);
}

.summary-bar small {
  font-size: 12px;
  color: var(--muted);
}

.rules-note,
.calc-preview {
  padding: 9px 11px;
  border-radius: 10px;
  background: var(--canvas);
  font-size: 12px;
  color: var(--ink-secondary);
  line-height: 1.5;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.field span {
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-secondary);
}

.field input,
.field textarea {
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--canvas);
  padding: 10px 12px;
  font-size: 14px;
  outline: none;
  font-family: inherit;
}

.method-row,
.order-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.method-chip,
.order-pill {
  padding: 6px 12px;
  border-radius: 999px;
  background: var(--canvas);
  border: 1px solid var(--line);
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-secondary);
}

.method-chip.active,
.order-pill.active {
  background: var(--accent-soft);
  border-color: var(--accent);
  color: var(--accent);
}

.primary-btn {
  height: 46px;
  border-radius: 23px;
  background: #7044d8;
  color: #ffffff;
  font-size: 15px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

.primary-btn:disabled {
  opacity: 0.5;
}

.ok-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px;
  border-radius: 12px;
  background: var(--teal-soft);
  color: var(--teal);
  font-size: 13px;
  font-weight: 600;
}

.report-head {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.report-head p {
  margin: 3px 0 0;
  font-size: 12px;
  color: var(--muted);
}

.empty-tip {
  padding: 20px 0;
  text-align: center;
  font-size: 13px;
  color: var(--muted);
}

.rec-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 0;
  border-bottom: 1px solid var(--line);
}

.rec-row:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.rec-left {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.rec-left strong {
  font-size: 14px;
  color: var(--ink);
}

.rec-left span {
  font-size: 12px;
  color: var(--muted);
  word-break: break-all;
}

.status-pill {
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 11px;
  font-weight: 600;
  flex-shrink: 0;
}

.status-pill.ok {
  background: var(--teal-soft);
  color: var(--teal);
}

.status-pill.bad {
  background: var(--live-soft);
  color: var(--live);
}

.status-pill.warn {
  background: var(--gold-soft);
  color: var(--gold);
}

.status-pill.muted {
  background: rgba(100, 116, 139, 0.12);
  color: var(--muted);
}
</style>
