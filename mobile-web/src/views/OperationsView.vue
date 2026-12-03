<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  AlertTriangle,
  BadgeCheck,
  Ban,
  CheckCircle2,
  Coins,
  EyeOff,
  FileCheck2,
  Film,
  Landmark,
  Radio,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Wallet,
  XCircle,
} from 'lucide-vue-next';
import { PlatformHttpError, newUuidV4 } from '@/api/client';
import { platformApi } from '@/api/platform';
import AuthedMedia from '@/components/AuthedMedia.vue';
import BottomSheet from '@/components/BottomSheet.vue';
import ScreenHeader from '@/components/ScreenHeader.vue';
import UserAvatar from '@/components/UserAvatar.vue';
import { LocalOutbox } from '@/services/outbox';
import { useSessionStore } from '@/stores/session';
import type {
  ModerationAction,
  ModerationLive,
  OperationsSummary,
  OperationsUserRow,
} from '@/types/platform';
import { businessStatusLabel, formatRelativeTime, formatRmb } from '@/utils/money';

type OperationsMomentItem = Awaited<
  ReturnType<typeof platformApi.operationsMoments>
>['moments'][number];

type OpsTab = 'overview' | 'users' | 'moments' | 'reviews' | 'finance';
type MomentFilter = 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED';
type ReviewSubTab = 'creators' | 'reports';
type FinanceSubTab = 'withdrawals' | 'refunds' | 'manual';

interface OpsWithdrawalRow {
  withdrawal_id: string;
  request_id?: string;
  user_id: string | number;
  diamonds: number;
  gross_fen: number;
  fee_fen: number;
  payout_fen: number;
  payout_method: string;
  payout_account: string;
  payout_name: string;
  status: string;
  payment_ref?: string;
  created_at: string;
}

interface OpsRefundRow {
  refund_id: string;
  user_id: string | number;
  recharge_request_id: string;
  amount_fen: number;
  reason: string;
  status: string;
  payment_ref?: string;
  created_at: string;
}

interface OpsCreatorReviewRow {
  review_id: string;
  user_id: string | number;
  content: string;
  evidence_reference?: string;
  status: string;
  decision_reason?: string;
  created_at: string;
}

interface OpsReportReviewRow {
  review_id: string;
  user_id?: string | number;
  reporter_user_id?: string | number;
  target_type?: string;
  target_id?: string | number;
  reason?: string;
  content?: string;
  evidence_reference?: string;
  status: string;
  decision_reason?: string;
  created_at: string;
}

interface ManualRechargeRow {
  tx_id: string | number;
  request_id: string;
  user_id: string | number;
  coins: number;
  balance_after: number;
  created_at: string;
  operator_id?: string;
  reason?: string;
}

interface BalanceAdjustmentRow {
  id: string;
  operator_id: string;
  request_id: string;
  old_balance: number;
  new_balance: number;
  reason: string;
  created_at: string;
}

/** 通用待确认运营指令：保证网络抖动时按原 requestId 幂等重放 */
type PendingOpsCommand =
  | {
      kind: 'force_close_live';
      liveId: string;
      requestId: string;
      reason: string;
      label: string;
    }
  | {
      kind: 'moderate_user';
      userId: number;
      disabled: boolean;
      requestId: string;
      reason: string;
      label: string;
    }
  | {
      kind: 'review_moment';
      momentId: string;
      decision: 'APPROVED' | 'REJECTED';
      expectedVersion: number;
      requestId: string;
      reason: string;
      label: string;
    }
  | {
      kind: 'hide_moment';
      momentId: string;
      requestId: string;
      reason: string;
      label: string;
    }
  | {
      kind: 'business';
      path: string;
      body: Record<string, unknown>;
      label: string;
    };

/** 需要弹出确认/输入原因的操作上下文 */
interface ActionPromptState {
  title: string;
  subtitle: string;
  confirmLabel: string;
  destructive?: boolean;
  reasonRequired: boolean;
  reasonLabel: string;
  reasonPlaceholder: string;
  defaultReason: string;
  showPaymentRef?: boolean;
  paymentRefPlaceholder?: string;
  onConfirm: (reason: string, paymentRef: string) => PendingOpsCommand;
}

const router = useRouter();
const session = useSessionStore();

const activeTab = ref<OpsTab>('overview');
const refreshing = ref(false);
const executing = ref(false);
const pendingCmd = ref<PendingOpsCommand | null>(null);

// 总览与直播强关
const summary = ref<OperationsSummary | null>(null);
const liveRooms = ref<ModerationLive[]>([]);
const liveCursor = ref<string | undefined>(undefined);
const actions = ref<ModerationAction[]>([]);
const actionsCursor = ref<string | undefined>(undefined);
const receiptInput = ref('');
const receiptResult = ref<string | null>(null);
const moderationSheetOpen = ref(false);
const moderationTab = ref<'lives' | 'actions'>('lives');

/** 格式化后台统计观测时间为 HH:mm:ss */
function formatObservedTime(value?: string) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleTimeString('zh-CN', { hour12: false });
}

// 用户治理
const userSearch = ref('');
const userPage = ref(1);
const userTotal = ref(0);
const users = ref<OperationsUserRow[]>([]);
const loadingUsers = ref(false);

// 钱包查询与手动调账弹窗
const walletModalUser = ref<OperationsUserRow | null>(null);
const walletLoading = ref(false);
const walletExpectedBalance = ref<number | null>(null);
const walletAdjustments = ref<BalanceAdjustmentRow[]>([]);
const walletTargetBalance = ref('');
const walletAdjustReason = ref('');

// 动态审核
const momentFilter = ref<MomentFilter>('PENDING');
const moments = ref<OperationsMomentItem[]>([]);
const momentsCursor = ref<string | undefined>(undefined);
const loadingMoments = ref(false);

// 入驻审核与举报
const reviewSubTab = ref<ReviewSubTab>('creators');
const creatorReviews = ref<OpsCreatorReviewRow[]>([]);
const reportReviews = ref<OpsReportReviewRow[]>([]);
const loadingReviews = ref(false);

// 财务审批与手动补币
const financeSubTab = ref<FinanceSubTab>('withdrawals');
const opsWithdrawals = ref<OpsWithdrawalRow[]>([]);
const opsRefunds = ref<OpsRefundRow[]>([]);
const manualRecharges = ref<ManualRechargeRow[]>([]);
const loadingFinance = ref(false);
const manualUserId = ref('');
const manualCoins = ref('');
const manualReason = ref('');

// 通用审批原因弹窗
const actionPrompt = ref<ActionPromptState | null>(null);
const promptReason = ref('');
const promptPaymentRef = ref('');

const canEnterOps = computed(() => session.canManageOperations);

function outbox() {
  return new LocalOutbox<PendingOpsCommand>('ops_cmd', session.user?.id || 0);
}

/** 从 /operations/users/:id/wallet 返回对象中容错提取余额数字 */
function extractWalletBalance(raw: Record<string, unknown>): number | null {
  const candidates = [
    raw.balance,
    raw.coins,
    raw.coin_balance,
    raw.coinBalance,
    (raw.wallet as Record<string, unknown> | undefined)?.balance,
    (raw.wallet as Record<string, unknown> | undefined)?.coins,
  ];
  for (const val of candidates) {
    const n = Number(val);
    if (Number.isFinite(n)) return Math.trunc(n);
  }
  return null;
}

/** 统一经 LocalOutbox 提交运营命令，保证弱网可安全按原 request_id 重放 */
async function executeOpsCommand(cmd: PendingOpsCommand) {
  if (!session.token || executing.value) return;
  const box = outbox();
  if (!box.load()) {
    box.save(cmd);
    pendingCmd.value = cmd;
  }
  executing.value = true;
  try {
    if (cmd.kind === 'force_close_live') {
      await platformApi.forceCloseLive(session.token, cmd.liveId, cmd.requestId, cmd.reason);
    } else if (cmd.kind === 'moderate_user') {
      await platformApi.moderateUserStatus(
        session.token,
        cmd.userId,
        cmd.disabled,
        cmd.requestId,
        cmd.reason,
      );
    } else if (cmd.kind === 'review_moment') {
      await platformApi.reviewOperationMoment(
        session.token,
        cmd.momentId,
        cmd.decision,
        cmd.expectedVersion,
        cmd.requestId,
        cmd.reason,
      );
    } else if (cmd.kind === 'hide_moment') {
      await platformApi.hideOperationMoment(session.token, cmd.momentId, cmd.requestId, cmd.reason);
    } else {
      await platformApi.businessRequest(session.token, cmd.path, 'POST', cmd.body);
    }
    box.clear();
    pendingCmd.value = null;
    session.showToast(`${cmd.label}已生效`);
    await reloadActiveSection();
  } catch (err) {
    // 客户端参数或状态冲突类 4xx 不再自动保留重放，以免卡死队列
    if (err instanceof PlatformHttpError && err.statusCode >= 400 && err.statusCode < 500) {
      box.clear();
      pendingCmd.value = null;
    }
    session.showToast(err instanceof Error ? err.message : '操作未能确认，请保留原指令重试');
  } finally {
    executing.value = false;
  }
}

function openPrompt(spec: ActionPromptState) {
  actionPrompt.value = spec;
  promptReason.value = spec.defaultReason;
  promptPaymentRef.value = '';
}

function confirmPrompt() {
  const spec = actionPrompt.value;
  if (!spec || pendingCmd.value) return;
  const reason = promptReason.value.trim();
  const paymentRef = promptPaymentRef.value.trim();
  if (spec.reasonRequired && !reason) {
    session.showToast(`请填写${spec.reasonLabel}`);
    return;
  }
  if (spec.showPaymentRef && !paymentRef) {
    session.showToast('请填写打款/退款流水凭证号');
    return;
  }
  const cmd = spec.onConfirm(reason, paymentRef);
  actionPrompt.value = null;
  void executeOpsCommand(cmd);
}

async function loadOverview() {
  if (!session.token) return;
  const [sum, livesRes, actRes] = await Promise.all([
    platformApi.operationsSummary(session.token).catch(() => null),
    platformApi.moderationLives(session.token).catch(() => ({ lives: [], nextCursor: '' })),
    platformApi.moderationActions(session.token).catch(() => ({ actions: [], nextCursor: '' })),
  ]);
  summary.value = sum;
  liveRooms.value = livesRes.lives;
  liveCursor.value = livesRes.nextCursor || undefined;
  actions.value = actRes.actions;
  actionsCursor.value = actRes.nextCursor || undefined;
}

async function loadMoreLives() {
  if (!session.token || !liveCursor.value) return;
  const res = await platformApi.moderationLives(session.token, liveCursor.value);
  liveRooms.value = [...liveRooms.value, ...res.lives];
  liveCursor.value = res.nextCursor || undefined;
}

async function loadMoreActions() {
  if (!session.token || !actionsCursor.value) return;
  const res = await platformApi.moderationActions(session.token, actionsCursor.value);
  actions.value = [...actions.value, ...res.actions];
  actionsCursor.value = res.nextCursor || undefined;
}

async function queryModerationReceipt() {
  if (!session.token || !receiptInput.value.trim()) return;
  try {
    const res = await platformApi.moderationReceipt(session.token, receiptInput.value.trim());
    receiptResult.value = JSON.stringify(res);
  } catch (err) {
    receiptResult.value = err instanceof Error ? err.message : '未查到强关回执';
  }
}

async function loadUsers(page = 1) {
  if (!session.token) return;
  loadingUsers.value = true;
  try {
    const res = await platformApi.operationsUsers(session.token, page, userSearch.value.trim());
    users.value = res.users;
    userTotal.value = res.total;
    userPage.value = res.page;
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '加载用户列表失败');
  } finally {
    loadingUsers.value = false;
  }
}

async function openUserWallet(u: OperationsUserRow) {
  if (!session.token) return;
  walletModalUser.value = u;
  walletLoading.value = true;
  walletExpectedBalance.value = null;
  walletAdjustments.value = [];
  walletTargetBalance.value = '';
  walletAdjustReason.value = '';
  try {
    const [walletRaw, adjRaw] = await Promise.all([
      platformApi.businessRequest(session.token, `/operations/users/${u.id}/wallet`),
      platformApi
        .businessRequest(session.token, `/operations/finance/balance-adjustments?user_id=${u.id}`)
        .catch(() => ({})),
    ]);
    const bal = extractWalletBalance(walletRaw);
    walletExpectedBalance.value = bal;
    walletTargetBalance.value = bal !== null ? String(bal) : '';
    const adjList = (adjRaw as { adjustments?: BalanceAdjustmentRow[] }).adjustments;
    walletAdjustments.value = Array.isArray(adjList) ? adjList : [];
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '查询用户钱包失败');
  } finally {
    walletLoading.value = false;
  }
}

function submitWalletAdjustment() {
  if (!walletModalUser.value || pendingCmd.value) return;
  if (walletExpectedBalance.value === null) {
    session.showToast('尚未获取到原余额，请先刷新');
    return;
  }
  const target = Number(walletTargetBalance.value.trim());
  const reason = walletAdjustReason.value.trim();
  if (!Number.isInteger(target) || target < 0) {
    session.showToast('请输入合法的目标金币整数（≥0）');
    return;
  }
  if (!reason) {
    session.showToast('请填写调账原因');
    return;
  }
  const targetUser = walletModalUser.value;
  const expected = walletExpectedBalance.value;
  walletModalUser.value = null;
  void executeOpsCommand({
    kind: 'business',
    path: '/operations/finance/balance-adjustments',
    body: {
      request_id: newUuidV4(),
      user_id: targetUser.id,
      expected_balance: expected,
      target_balance: target,
      reason,
    },
    label: `用户 #${targetUser.publicId} 钱包调账`,
  });
}

async function loadMoments(append = false) {
  if (!session.token) return;
  loadingMoments.value = true;
  try {
    const res = await platformApi.operationsMoments(
      session.token,
      momentFilter.value,
      append ? momentsCursor.value : undefined,
    );
    moments.value = append ? [...moments.value, ...res.moments] : res.moments;
    momentsCursor.value = res.nextCursor || undefined;
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '加载动态审核队列失败');
  } finally {
    loadingMoments.value = false;
  }
}

async function loadReviews() {
  if (!session.token) return;
  loadingReviews.value = true;
  try {
    const [cRes, rRes] = await Promise.all([
      platformApi.businessRequest(session.token, '/operations/creators').catch(() => ({})),
      platformApi.businessRequest(session.token, '/operations/reports').catch(() => ({})),
    ]);
    const cList = (cRes as { reviews?: OpsCreatorReviewRow[] }).reviews;
    const rList = (rRes as { reviews?: OpsReportReviewRow[] }).reviews;
    creatorReviews.value = Array.isArray(cList) ? cList : [];
    reportReviews.value = Array.isArray(rList) ? rList : [];
  } finally {
    loadingReviews.value = false;
  }
}

async function loadFinance() {
  if (!session.token) return;
  loadingFinance.value = true;
  try {
    const [wdRes, rfRes, mrRes] = await Promise.all([
      platformApi.businessRequest(session.token, '/operations/finance/withdrawals').catch(() => ({})),
      platformApi.businessRequest(session.token, '/operations/finance/refunds').catch(() => ({})),
      platformApi.businessRequest(session.token, '/operations/finance/manual-recharges').catch(() => ({})),
    ]);
    const wdList = (wdRes as { withdrawals?: OpsWithdrawalRow[] }).withdrawals;
    const rfList = (rfRes as { refunds?: OpsRefundRow[] }).refunds;
    const mrList = (mrRes as { records?: ManualRechargeRow[] }).records;
    opsWithdrawals.value = Array.isArray(wdList) ? wdList : [];
    opsRefunds.value = Array.isArray(rfList) ? rfList : [];
    manualRecharges.value = Array.isArray(mrList) ? mrList : [];
  } finally {
    loadingFinance.value = false;
  }
}

function submitManualRecharge() {
  if (pendingCmd.value) {
    void executeOpsCommand(pendingCmd.value);
    return;
  }
  const uid = Number(manualUserId.value.trim());
  const coins = Number(manualCoins.value.trim());
  const reason = manualReason.value.trim();
  if (!Number.isInteger(uid) || uid <= 0) {
    session.showToast('请输入正确的用户内部 ID');
    return;
  }
  if (!Number.isInteger(coins) || coins < 1 || coins > 100000) {
    session.showToast('补币数量须为 1 ~ 100000 之间的整数');
    return;
  }
  if (reason.length < 1 || reason.length > 40) {
    session.showToast('补币原因须在 1 ~ 40 字之间');
    return;
  }
  manualUserId.value = '';
  manualCoins.value = '';
  manualReason.value = '';
  void executeOpsCommand({
    kind: 'business',
    path: '/operations/finance/manual-recharges',
    body: {
      request_id: newUuidV4(),
      user_id: uid,
      coins,
      reason,
    },
    label: `手动补发 ${coins} 金币`,
  });
}

async function reloadActiveSection() {
  if (!canEnterOps.value) return;
  refreshing.value = true;
  try {
    if (activeTab.value === 'overview') await loadOverview();
    else if (activeTab.value === 'users') await loadUsers(userPage.value);
    else if (activeTab.value === 'moments') await loadMoments(false);
    else if (activeTab.value === 'reviews') await loadReviews();
    else if (activeTab.value === 'finance') await loadFinance();
  } finally {
    refreshing.value = false;
  }
}

function switchTab(tab: OpsTab) {
  activeTab.value = tab;
  void reloadActiveSection();
}

function momentTone(status: string) {
  const upper = status.toUpperCase();
  if (upper === 'APPROVED') return 'ok';
  if (upper === 'REJECTED') return 'bad';
  return 'warn';
}

function canApproveOrRejectFinance(status: string) {
  const s = status.toUpperCase();
  return s === 'PENDING' || s === 'REQUESTED' || s === 'SUBMITTED';
}

function canMarkPaidFinance(status: string) {
  const s = status.toUpperCase();
  return s === 'APPROVED';
}

function retryPermission() {
  void session.hydrateAccount().then(() => {
    if (session.canManageOperations) void reloadActiveSection();
    else session.showToast('当前账号仍未配置运营管理员角色');
  });
}

onMounted(async () => {
  pendingCmd.value = outbox().load();
  if (session.canManageOperations) {
    await loadOverview();
  }
});
</script>

<template>
  <div class="ops-page">
    <ScreenHeader title="运营治理中心" fallback-to="/mine">
      <template #right>
        <button
          v-if="canEnterOps"
          type="button"
          class="icon-btn qumi-press"
          :disabled="refreshing"
          aria-label="刷新运营数据"
          @click="reloadActiveSection"
        >
          <RefreshCw :size="18" :class="{ spin: refreshing }" />
        </button>
      </template>
    </ScreenHeader>

    <main class="qumi-container ops-body">
      <!-- 未授权保护提示 -->
      <section v-if="!canEnterOps" class="qumi-card empty-guard">
        <ShieldAlert :size="36" color="#7044D8" />
        <h3>需要运营管理员权限</h3>
        <p>仅后台配置的运营管理员账号可访问巡检、审核与财务审批工作台。</p>
        <div class="guard-actions">
          <button type="button" class="primary-btn qumi-press" @click="retryPermission">
            重新校验权限
          </button>
          <button
            type="button"
            class="outline-btn qumi-press"
            @click="router.push('/mine/qualification')"
          >
            查看平台资质公示
          </button>
        </div>
      </section>

      <template v-else>
        <!-- 未确认命令恢复横幅 -->
        <section v-if="pendingCmd" class="qumi-card outbox-banner">
          <div class="outbox-info">
            <AlertTriangle :size="18" color="#F59E0B" />
            <div>
              <strong>有待确认的运营操作</strong>
              <p>{{ pendingCmd.label }}</p>
            </div>
          </div>
          <button
            type="button"
            class="primary-btn small qumi-press"
            :disabled="executing"
            @click="executeOpsCommand(pendingCmd)"
          >
            {{ executing ? '重试中…' : '原单重放' }}
          </button>
        </section>

        <!-- 顶部横向切换 Tabs -->
        <nav class="ops-tabs">
          <button
            type="button"
            class="tab-pill qumi-press"
            :class="{ active: activeTab === 'overview' }"
            @click="switchTab('overview')"
          >
            <Radio :size="14" /> 总览与强关
          </button>
          <button
            type="button"
            class="tab-pill qumi-press"
            :class="{ active: activeTab === 'users' }"
            @click="switchTab('users')"
          >
            <UserCheck :size="14" /> 用户与调账
          </button>
          <button
            type="button"
            class="tab-pill qumi-press"
            :class="{ active: activeTab === 'moments' }"
            @click="switchTab('moments')"
          >
            <Film :size="14" /> 动态审核
          </button>
          <button
            type="button"
            class="tab-pill qumi-press"
            :class="{ active: activeTab === 'reviews' }"
            @click="switchTab('reviews')"
          >
            <BadgeCheck :size="14" /> 入驻与举报
          </button>
          <button
            type="button"
            class="tab-pill qumi-press"
            :class="{ active: activeTab === 'finance' }"
            @click="switchTab('finance')"
          >
            <Landmark :size="14" /> 财务审批
          </button>
        </nav>

        <!-- Tab 1: 总览与在播强关（1:1 对齐 Android OperationsScreen + ModerationPanel） -->
        <template v-if="activeTab === 'overview'">
          <section class="aurora-overview-card">
            <div class="aurora-copy">
              <h2>运营概览</h2>
              <p>账号运行状态与充值订单统计</p>
            </div>
            <button
              type="button"
              class="aurora-pill-btn qumi-press"
              @click="
                moderationTab = 'lives';
                moderationSheetOpen = true;
              "
            >
              直播管理与处置记录
            </button>
          </section>

          <section class="qumi-card summary-list-card">
            <div class="summary-row">
              <span>账号总数</span>
              <strong>{{ summary?.users ?? '—' }}</strong>
            </div>
            <div class="summary-row">
              <span>已禁用账号</span>
              <strong :class="{ bad: (summary?.disabledUsers ?? 0) > 0 }">
                {{ summary?.disabledUsers ?? '—' }}
              </strong>
            </div>
            <div class="summary-row">
              <span>登记中的直播间</span>
              <strong class="accent">{{ summary?.listedRooms ?? '—' }}</strong>
            </div>
            <div class="summary-row">
              <span>待支付确认订单</span>
              <strong>{{ summary?.pendingOrders ?? '—' }}</strong>
            </div>
            <div class="summary-row">
              <span>已到账充值订单</span>
              <strong>{{ summary?.creditedOrders ?? '—' }}</strong>
            </div>
            <template v-if="summary?.observedAt">
              <div class="summary-divider" />
              <span class="observed-line">统计时间 {{ formatObservedTime(summary.observedAt) }}</span>
            </template>
          </section>

          <section class="qumi-card link-card qumi-press" @click="router.push('/mine/qualification')">
            <div class="link-left">
              <FileCheck2 :size="18" color="#7044D8" />
              <div>
                <strong>平台资质公示与合规主体检查</strong>
                <p>查看公示主体名称与合规备案信息</p>
              </div>
            </div>
            <span class="tag ok">查看</span>
          </section>

          <section class="qumi-card section-card">
            <div class="section-head between">
              <h4>直播管理（{{ liveRooms.length }} 场在播）</h4>
              <div class="mini-seg">
                <button
                  type="button"
                  :class="{ active: moderationTab === 'lives' }"
                  @click="moderationTab = 'lives'"
                >
                  直播场次
                </button>
                <button
                  type="button"
                  :class="{ active: moderationTab === 'actions' }"
                  @click="moderationTab = 'actions'"
                >
                  处置记录
                </button>
              </div>
            </div>

            <template v-if="moderationTab === 'lives'">
              <p class="sub-line">以下场次尚未结束。主播的媒体连接可能已中断，请核实后处置。</p>
              <p v-if="liveRooms.length === 0" class="muted-empty">当前没有尚未结束的直播场次</p>
              <div v-else class="row-list">
                <div v-for="room in liveRooms" :key="room.id" class="row-item">
                  <div class="row-main">
                    <strong>主播账号 {{ room.creatorId }}</strong>
                    <span class="sub-line">直播场次 {{ room.id }} · 开播 {{ formatRelativeTime(room.startedAt) }}</span>
                  </div>
                  <button
                    type="button"
                    class="danger-btn qumi-press"
                    @click="
                      openPrompt({
                        title: `确认强制下播 #${room.id}`,
                        subtitle: `结束该场直播和相关 PK（主播账号 ${room.creatorId}），媒体连接会随后断开。此操作不能撤销。`,
                        confirmLabel: '确认下播',
                        destructive: true,
                        reasonRequired: true,
                        reasonLabel: '处置原因（必填）',
                        reasonPlaceholder: '例如：违规内容巡检下播',
                        defaultReason: '巡检发现违规，立即关停直播',
                        onConfirm: (reason) => ({
                          kind: 'force_close_live',
                          liveId: room.id,
                          requestId: newUuidV4(),
                          reason,
                          label: `强关直播 #${room.id}`,
                        }),
                      })
                    "
                  >
                    强制下播
                  </button>
                </div>
                <button
                  v-if="liveCursor"
                  type="button"
                  class="more-btn qumi-press"
                  @click="loadMoreLives"
                >
                  加载更早记录
                </button>
              </div>
            </template>

            <template v-else>
              <div class="inline-form">
                <input
                  v-model="receiptInput"
                  type="text"
                  class="text-input"
                  placeholder="输入强关 request_id 查询回执"
                />
                <button type="button" class="outline-btn small qumi-press" @click="queryModerationReceipt">
                  查询
                </button>
              </div>
              <pre v-if="receiptResult" class="receipt-box">{{ receiptResult }}</pre>

              <p v-if="actions.length === 0" class="muted-empty">还没有已确认的下播操作</p>
              <div v-else class="row-list">
                <div v-for="act in actions" :key="act.id" class="row-item col">
                  <div class="row-top">
                    <strong>已确认结束 · 场次 {{ act.liveId }}</strong>
                    <span class="sub-line">运营账号 {{ act.operatorId }} · {{ formatRelativeTime(act.createdAt) }}</span>
                  </div>
                  <p class="reason-line">原因：{{ act.reason }}</p>
                  <span class="mono-line">操作单号 {{ act.requestId }}</span>
                </div>
                <button
                  v-if="actionsCursor"
                  type="button"
                  class="more-btn qumi-press"
                  @click="loadMoreActions"
                >
                  加载更早记录
                </button>
              </div>
            </template>
          </section>
        </template>

        <!-- Tab 2: 用户治理与调账 -->
        <template v-else-if="activeTab === 'users'">
          <section class="qumi-card section-card">
            <div class="inline-form">
              <div class="search-box">
                <Search :size="15" color="#64748B" />
                <input
                  v-model="userSearch"
                  type="text"
                  placeholder="按用户名或数字 ID 搜索"
                  @keyup.enter="loadUsers(1)"
                />
              </div>
              <button type="button" class="primary-btn small qumi-press" @click="loadUsers(1)">
                搜索
              </button>
            </div>
            <div class="pager-bar">
              <span>共 {{ userTotal }} 位用户 · 第 {{ userPage }} 页</span>
              <div class="pager-btns">
                <button
                  type="button"
                  class="outline-btn small"
                  :disabled="userPage <= 1 || loadingUsers"
                  @click="loadUsers(userPage - 1)"
                >
                  上一页
                </button>
                <button
                  type="button"
                  class="outline-btn small"
                  :disabled="users.length === 0 || loadingUsers"
                  @click="loadUsers(userPage + 1)"
                >
                  下一页
                </button>
              </div>
            </div>
          </section>

          <section v-if="loadingUsers" class="qumi-card empty-card">正在检索用户列表…</section>
          <section v-else class="row-list">
            <div v-for="u in users" :key="u.id" class="qumi-card user-card">
              <div class="user-top">
                <UserAvatar :avatar="u.avatar" :name="u.username" :size="42" />
                <div class="user-meta">
                  <div class="name-line">
                    <strong>{{ u.username }}</strong>
                    <span class="tag" :class="u.status === 2 ? 'bad' : 'ok'">
                      {{ u.status === 2 ? '已禁用' : '正常' }}
                    </span>
                  </div>
                  <span class="sub-line">内部ID {{ u.id }} · 对外ID {{ u.publicId }}</span>
                </div>
              </div>
              <div class="user-ops">
                <button type="button" class="outline-btn small qumi-press" @click="openUserWallet(u)">
                  <Wallet :size="14" /> 查钱包 / 调账
                </button>
                <button
                  type="button"
                  class="small qumi-press"
                  :class="u.status === 2 ? 'ok-btn' : 'danger-btn'"
                  @click="
                    openPrompt({
                      title: u.status === 2 ? `解封 ${u.username}` : `封禁 ${u.username}`,
                      subtitle:
                        u.status === 2
                          ? '解除封禁后用户可重新登录使用平台'
                          : '封禁后将立即吊销会话并禁止登录',
                      confirmLabel: u.status === 2 ? '确认解封' : '确认封禁',
                      destructive: u.status !== 2,
                      reasonRequired: u.status !== 2,
                      reasonLabel: '处置备注',
                      reasonPlaceholder: '填写封禁或解封说明',
                      defaultReason: u.status === 2 ? '复核通过解封' : '违反社区规范封号',
                      onConfirm: (reason) => ({
                        kind: 'moderate_user',
                        userId: u.id,
                        disabled: u.status !== 2,
                        requestId: newUuidV4(),
                        reason,
                        label: `${u.status === 2 ? '解封' : '封禁'}用户 #${u.publicId}`,
                      }),
                    })
                  "
                >
                  <component :is="u.status === 2 ? ShieldCheck : Ban" :size="14" />
                  {{ u.status === 2 ? '解封' : '封禁' }}
                </button>
              </div>
            </div>
          </section>
        </template>

        <!-- Tab 3: 动态内容审核 -->
        <template v-else-if="activeTab === 'moments'">
          <div class="sub-pills">
            <button
              v-for="item in [
                { id: 'PENDING', label: '待审核' },
                { id: 'APPROVED', label: '已通过' },
                { id: 'REJECTED', label: '已驳回' },
                { id: 'ALL', label: '全部' },
              ]"
              :key="item.id"
              type="button"
              class="sub-pill qumi-press"
              :class="{ active: momentFilter === item.id }"
              @click="
                momentFilter = item.id as MomentFilter;
                loadMoments(false);
              "
            >
              {{ item.label }}
            </button>
          </div>

          <section v-if="loadingMoments && moments.length === 0" class="qumi-card empty-card">
            正在加载审核队列…
          </section>
          <section v-else-if="moments.length === 0" class="qumi-card empty-card">
            当前筛选条件下暂无动态待处理
          </section>
          <section v-else class="row-list">
            <article v-for="m in moments" :key="m.id" class="qumi-card moment-card">
              <div class="row-top">
                <div>
                  <strong>{{ m.username }}（ID {{ m.userId }}）</strong>
                  <span class="sub-line">
                    v{{ m.reviewVersion }} · {{ formatRelativeTime(m.createdAt) }}
                  </span>
                </div>
                <div class="badge-group">
                  <span v-if="m.hidden" class="tag warn">已隐藏</span>
                  <span class="tag" :class="momentTone(m.reviewStatus)">
                    {{ businessStatusLabel(m.reviewStatus) }}
                  </span>
                </div>
              </div>

              <p v-if="m.content" class="moment-text">{{ m.content }}</p>
              <p v-if="m.reviewReason" class="reason-line">审核说明：{{ m.reviewReason }}</p>

              <div v-if="m.mediaKind" class="moment-media">
                <AuthedMedia
                  :src="`/operations/moments/${m.id}/media`"
                  :kind="m.mediaKind === 'video' ? 'video' : 'image'"
                  img-class="ops-thumb"
                  controls-muted
                />
              </div>

              <div class="action-bar">
                <button
                  type="button"
                  class="ok-btn small qumi-press"
                  @click="
                    executeOpsCommand({
                      kind: 'review_moment',
                      momentId: m.id,
                      decision: 'APPROVED',
                      expectedVersion: m.reviewVersion,
                      requestId: newUuidV4(),
                      reason: '',
                      label: `通过动态 #${m.id}`,
                    })
                  "
                >
                  <CheckCircle2 :size="14" /> 通过
                </button>
                <button
                  type="button"
                  class="danger-btn small qumi-press"
                  @click="
                    openPrompt({
                      title: `驳回动态 #${m.id}`,
                      subtitle: `当前审核版本 v${m.reviewVersion}，需填明违规原因`,
                      confirmLabel: '确认驳回',
                      destructive: true,
                      reasonRequired: true,
                      reasonLabel: '驳回原因',
                      reasonPlaceholder: '例如：包含违规导流或低俗画面',
                      defaultReason: '内容不符合社区审核规范',
                      onConfirm: (reason) => ({
                        kind: 'review_moment',
                        momentId: m.id,
                        decision: 'REJECTED',
                        expectedVersion: m.reviewVersion,
                        requestId: newUuidV4(),
                        reason,
                        label: `驳回动态 #${m.id}`,
                      }),
                    })
                  "
                >
                  <XCircle :size="14" /> 驳回
                </button>
                <button
                  v-if="!m.hidden"
                  type="button"
                  class="outline-btn small qumi-press"
                  @click="
                    openPrompt({
                      title: `下架隐藏动态 #${m.id}`,
                      subtitle: '下架后前台广场与个人主页均不再展示该动态',
                      confirmLabel: '确认隐藏',
                      destructive: true,
                      reasonRequired: true,
                      reasonLabel: '隐藏原因',
                      reasonPlaceholder: '填写强制隐藏原因',
                      defaultReason: '收到违规举报，暂予下架',
                      onConfirm: (reason) => ({
                        kind: 'hide_moment',
                        momentId: m.id,
                        requestId: newUuidV4(),
                        reason,
                        label: `隐藏动态 #${m.id}`,
                      }),
                    })
                  "
                >
                  <EyeOff :size="14" /> 强制隐藏
                </button>
              </div>
            </article>

            <button
              v-if="momentsCursor"
              type="button"
              class="more-btn qumi-press"
              @click="loadMoments(true)"
            >
              加载更多待审动态
            </button>
          </section>
        </template>

        <!-- Tab 4: 主播入驻与举报工单 -->
        <template v-else-if="activeTab === 'reviews'">
          <div class="sub-pills">
            <button
              type="button"
              class="sub-pill qumi-press"
              :class="{ active: reviewSubTab === 'creators' }"
              @click="reviewSubTab = 'creators'"
            >
              主播入驻（{{ creatorReviews.length }}）
            </button>
            <button
              type="button"
              class="sub-pill qumi-press"
              :class="{ active: reviewSubTab === 'reports' }"
              @click="reviewSubTab = 'reports'"
            >
              违规举报（{{ reportReviews.length }}）
            </button>
          </div>

          <section v-if="loadingReviews" class="qumi-card empty-card">正在加载审批工单…</section>

          <template v-else-if="reviewSubTab === 'creators'">
            <section v-if="creatorReviews.length === 0" class="qumi-card empty-card">
              暂无主播入驻申请记录
            </section>
            <section v-else class="row-list">
              <article v-for="c in creatorReviews" :key="c.review_id" class="qumi-card row-item col">
                <div class="row-top">
                  <strong>申请 #{{ c.review_id }} · 用户 {{ c.user_id }}</strong>
                  <span class="tag" :class="momentTone(c.status)">{{ businessStatusLabel(c.status) }}</span>
                </div>
                <p class="moment-text">{{ c.content }}</p>
                <p v-if="c.evidence_reference" class="sub-line">佐证材料：{{ c.evidence_reference }}</p>
                <p v-if="c.decision_reason" class="reason-line">审批意见：{{ c.decision_reason }}</p>
                <span class="sub-line">提交于 {{ c.created_at }}</span>
                <div v-if="canApproveOrRejectFinance(c.status)" class="action-bar">
                  <button
                    type="button"
                    class="ok-btn small qumi-press"
                    @click="
                      executeOpsCommand({
                        kind: 'business',
                        path: `/operations/creators/${c.review_id}`,
                        body: {
                          request_id: newUuidV4(),
                          decision: 'APPROVED',
                          reason: '资质核验通过',
                        },
                        label: `通过主播申请 #${c.review_id}`,
                      })
                    "
                  >
                    通过入驻
                  </button>
                  <button
                    type="button"
                    class="danger-btn small qumi-press"
                    @click="
                      openPrompt({
                        title: `驳回主播入驻 #${c.review_id}`,
                        subtitle: `申请人用户 ID ${c.user_id}`,
                        confirmLabel: '确认驳回',
                        destructive: true,
                        reasonRequired: true,
                        reasonLabel: '驳回说明',
                        reasonPlaceholder: '写明补充材料要求或驳回理由',
                        defaultReason: '身份或资质证明信息不完整',
                        onConfirm: (reason) => ({
                          kind: 'business',
                          path: `/operations/creators/${c.review_id}`,
                          body: {
                            request_id: newUuidV4(),
                            decision: 'REJECTED',
                            reason,
                          },
                          label: `驳回主播申请 #${c.review_id}`,
                        }),
                      })
                    "
                  >
                    驳回申请
                  </button>
                </div>
              </article>
            </section>
          </template>

          <template v-else>
            <section v-if="reportReviews.length === 0" class="qumi-card empty-card">
              暂无违规举报工单
            </section>
            <section v-else class="row-list">
              <article v-for="r in reportReviews" :key="r.review_id" class="qumi-card row-item col">
                <div class="row-top">
                  <strong>举报 #{{ r.review_id }}</strong>
                  <span class="tag" :class="momentTone(r.status)">{{ businessStatusLabel(r.status) }}</span>
                </div>
                <p class="sub-line">
                  举报人 {{ r.reporter_user_id ?? r.user_id ?? '-' }}
                  <template v-if="r.target_id"> · 对象 {{ r.target_type || '' }} #{{ r.target_id }}</template>
                </p>
                <p v-if="r.reason || r.content" class="moment-text">{{ r.reason || r.content }}</p>
                <p v-if="r.evidence_reference" class="sub-line">线索凭证：{{ r.evidence_reference }}</p>
                <p v-if="r.decision_reason" class="reason-line">处理意见：{{ r.decision_reason }}</p>
                <div v-if="canApproveOrRejectFinance(r.status)" class="action-bar">
                  <button
                    type="button"
                    class="ok-btn small qumi-press"
                    @click="
                      openPrompt({
                        title: `核实并办结举报 #${r.review_id}`,
                        subtitle: '将标记该工单为已核实处置（RESOLVED）',
                        confirmLabel: '确认办结',
                        reasonRequired: true,
                        reasonLabel: '处置结论',
                        reasonPlaceholder: '填写核实结果及对涉事内容/账号的处理',
                        defaultReason: '经核实违规成立，已完成相应管控处理',
                        onConfirm: (reason) => ({
                          kind: 'business',
                          path: `/operations/reports/${r.review_id}`,
                          body: {
                            request_id: newUuidV4(),
                            decision: 'RESOLVED',
                            reason,
                          },
                          label: `办结举报 #${r.review_id}`,
                        }),
                      })
                    "
                  >
                    核实办结
                  </button>
                  <button
                    type="button"
                    class="outline-btn small qumi-press"
                    @click="
                      openPrompt({
                        title: `驳回无效举报 #${r.review_id}`,
                        subtitle: '将标记该工单为不予受理（DISMISSED）',
                        confirmLabel: '确认驳回',
                        reasonRequired: true,
                        reasonLabel: '驳回说明',
                        reasonPlaceholder: '填写驳回原因',
                        defaultReason: '经核查暂未发现违反平台规则情形',
                        onConfirm: (reason) => ({
                          kind: 'business',
                          path: `/operations/reports/${r.review_id}`,
                          body: {
                            request_id: newUuidV4(),
                            decision: 'DISMISSED',
                            reason,
                          },
                          label: `驳回举报 #${r.review_id}`,
                        }),
                      })
                    "
                  >
                    驳回工单
                  </button>
                </div>
              </article>
            </section>
          </template>
        </template>

        <!-- Tab 5: 财务审批与手动补币 -->
        <template v-else>
          <div class="sub-pills">
            <button
              type="button"
              class="sub-pill qumi-press"
              :class="{ active: financeSubTab === 'withdrawals' }"
              @click="financeSubTab = 'withdrawals'"
            >
              提现审批（{{ opsWithdrawals.length }}）
            </button>
            <button
              type="button"
              class="sub-pill qumi-press"
              :class="{ active: financeSubTab === 'refunds' }"
              @click="financeSubTab = 'refunds'"
            >
              退款审批（{{ opsRefunds.length }}）
            </button>
            <button
              type="button"
              class="sub-pill qumi-press"
              :class="{ active: financeSubTab === 'manual' }"
              @click="financeSubTab = 'manual'"
            >
              手动补币
            </button>
          </div>

          <section v-if="loadingFinance && financeSubTab !== 'manual'" class="qumi-card empty-card">
            正在加载财务流水…
          </section>

          <!-- 提现审批 -->
          <template v-else-if="financeSubTab === 'withdrawals'">
            <section v-if="opsWithdrawals.length === 0" class="qumi-card empty-card">
              暂无提现申请记录
            </section>
            <section v-else class="row-list">
              <article
                v-for="w in opsWithdrawals"
                :key="w.withdrawal_id"
                class="qumi-card row-item col"
              >
                <div class="row-top">
                  <strong>提现 #{{ w.withdrawal_id }} · 用户 {{ w.user_id }}</strong>
                  <span class="tag" :class="w.status === 'PAID' ? 'ok' : momentTone(w.status)">
                    {{ businessStatusLabel(w.status) }}
                  </span>
                </div>
                <p class="money-line">
                  {{ w.diamonds }} 钻石 · 毛额 {{ formatRmb(w.gross_fen) }} · 扣费
                  {{ formatRmb(w.fee_fen) }} · <strong>实付 {{ formatRmb(w.payout_fen) }}</strong>
                </p>
                <p class="sub-line">
                  收款：{{ w.payout_method }} / {{ w.payout_name }}（{{ w.payout_account }}）
                </p>
                <p v-if="w.payment_ref" class="mono-line">打款凭证：{{ w.payment_ref }}</p>
                <div class="action-bar">
                  <template v-if="canApproveOrRejectFinance(w.status)">
                    <button
                      type="button"
                      class="ok-btn small qumi-press"
                      @click="
                        executeOpsCommand({
                          kind: 'business',
                          path: `/operations/finance/withdrawals/${w.withdrawal_id}`,
                          body: {
                            request_id: newUuidV4(),
                            action: 'APPROVE',
                            reason: '财务复核通过',
                            payment_ref: '',
                          },
                          label: `审批通过提现 #${w.withdrawal_id}`,
                        })
                      "
                    >
                      审批通过
                    </button>
                    <button
                      type="button"
                      class="danger-btn small qumi-press"
                      @click="
                        openPrompt({
                          title: `驳回提现 #${w.withdrawal_id}`,
                          subtitle: '驳回后冻结钻石将退回主播可提现余额',
                          confirmLabel: '确认驳回',
                          destructive: true,
                          reasonRequired: true,
                          reasonLabel: '驳回原因',
                          reasonPlaceholder: '写明账号异常或退回说明',
                          defaultReason: '收款账户信息核验未通过',
                          onConfirm: (reason) => ({
                            kind: 'business',
                            path: `/operations/finance/withdrawals/${w.withdrawal_id}`,
                            body: {
                              request_id: newUuidV4(),
                              action: 'REJECT',
                              reason,
                              payment_ref: '',
                            },
                            label: `驳回提现 #${w.withdrawal_id}`,
                          }),
                        })
                      "
                    >
                      驳回退币
                    </button>
                  </template>
                  <button
                    v-if="canMarkPaidFinance(w.status)"
                    type="button"
                    class="primary-btn small qumi-press"
                    @click="
                      openPrompt({
                        title: `确认已打款 #${w.withdrawal_id}`,
                        subtitle: `实付金额 ${formatRmb(w.payout_fen)}（${w.payout_name}）`,
                        confirmLabel: '登记打款成功',
                        reasonRequired: false,
                        reasonLabel: '备注',
                        reasonPlaceholder: '可选打款备注',
                        defaultReason: '财务已完成打款',
                        showPaymentRef: true,
                        paymentRefPlaceholder: '填写银行/支付宝回执流水号（必填）',
                        onConfirm: (reason, paymentRef) => ({
                          kind: 'business',
                          path: `/operations/finance/withdrawals/${w.withdrawal_id}`,
                          body: {
                            request_id: newUuidV4(),
                            action: 'PAID',
                            reason,
                            payment_ref: paymentRef,
                          },
                          label: `登记提现打款 #${w.withdrawal_id}`,
                        }),
                      })
                    "
                  >
                    确认已打款
                  </button>
                </div>
              </article>
            </section>
          </template>

          <!-- 退款审批 -->
          <template v-else-if="financeSubTab === 'refunds'">
            <section v-if="opsRefunds.length === 0" class="qumi-card empty-card">
              暂无退款申请记录
            </section>
            <section v-else class="row-list">
              <article v-for="rf in opsRefunds" :key="rf.refund_id" class="qumi-card row-item col">
                <div class="row-top">
                  <strong>退款 #{{ rf.refund_id }} · 用户 {{ rf.user_id }}</strong>
                  <span class="tag" :class="rf.status === 'PAID' ? 'ok' : momentTone(rf.status)">
                    {{ businessStatusLabel(rf.status) }}
                  </span>
                </div>
                <p class="money-line">申请退款金额：<strong>{{ formatRmb(rf.amount_fen) }}</strong></p>
                <p class="mono-line">关联充值单：{{ rf.recharge_request_id }}</p>
                <p class="reason-line">理由：{{ rf.reason }}</p>
                <p v-if="rf.payment_ref" class="mono-line">退款流水号：{{ rf.payment_ref }}</p>
                <div class="action-bar">
                  <template v-if="canApproveOrRejectFinance(rf.status)">
                    <button
                      type="button"
                      class="ok-btn small qumi-press"
                      @click="
                        executeOpsCommand({
                          kind: 'business',
                          path: `/operations/finance/refunds/${rf.refund_id}`,
                          body: {
                            request_id: newUuidV4(),
                            action: 'APPROVE',
                            reason: '退款审核通过',
                            payment_ref: '',
                          },
                          label: `审批通过退款 #${rf.refund_id}`,
                        })
                      "
                    >
                      审批通过
                    </button>
                    <button
                      type="button"
                      class="danger-btn small qumi-press"
                      @click="
                        openPrompt({
                          title: `驳回退款 #${rf.refund_id}`,
                          subtitle: `关联订单 ${rf.recharge_request_id}`,
                          confirmLabel: '确认驳回',
                          destructive: true,
                          reasonRequired: true,
                          reasonLabel: '驳回理由',
                          reasonPlaceholder: '填写不符合退款条件的原因',
                          defaultReason: '对应充值金币已消耗，不符合原路退还条件',
                          onConfirm: (reason) => ({
                            kind: 'business',
                            path: `/operations/finance/refunds/${rf.refund_id}`,
                            body: {
                              request_id: newUuidV4(),
                              action: 'REJECT',
                              reason,
                              payment_ref: '',
                            },
                            label: `驳回退款 #${rf.refund_id}`,
                          }),
                        })
                      "
                    >
                      驳回申请
                    </button>
                  </template>
                  <button
                    v-if="canMarkPaidFinance(rf.status)"
                    type="button"
                    class="primary-btn small qumi-press"
                    @click="
                      openPrompt({
                        title: `确认已退款 #${rf.refund_id}`,
                        subtitle: `退款金额 ${formatRmb(rf.amount_fen)}`,
                        confirmLabel: '登记退款完成',
                        reasonRequired: false,
                        reasonLabel: '备注',
                        reasonPlaceholder: '可选备注',
                        defaultReason: '原路退回完成',
                        showPaymentRef: true,
                        paymentRefPlaceholder: '填写支付渠道退款单号（必填）',
                        onConfirm: (reason, paymentRef) => ({
                          kind: 'business',
                          path: `/operations/finance/refunds/${rf.refund_id}`,
                          body: {
                            request_id: newUuidV4(),
                            action: 'PAID',
                            reason,
                            payment_ref: paymentRef,
                          },
                          label: `登记退款完成 #${rf.refund_id}`,
                        }),
                      })
                    "
                  >
                    登记已退款
                  </button>
                </div>
              </article>
            </section>
          </template>

          <!-- 手动补币 -->
          <template v-else>
            <section class="qumi-card section-card">
              <div class="section-head">
                <h4><Coins :size="16" color="#7044D8" /> 手动人工补币</h4>
              </div>
              <div class="field-stack">
                <label class="field-label">目标用户内部 ID</label>
                <input
                  v-model="manualUserId"
                  type="number"
                  inputmode="numeric"
                  class="text-input"
                  placeholder="请输入数字 UserID（非对外ID）"
                />
                <label class="field-label">补发金币数（1 ~ 100000 整数）</label>
                <input
                  v-model="manualCoins"
                  type="number"
                  inputmode="numeric"
                  class="text-input"
                  placeholder="例如：500"
                />
                <label class="field-label">补单原因（1 ~ 40 字）</label>
                <input
                  v-model="manualReason"
                  type="text"
                  maxlength="40"
                  class="text-input"
                  placeholder="例如：客服工单补偿 / 掉单人工核验补发"
                />
                <button
                  type="button"
                  class="primary-btn full qumi-press"
                  :disabled="executing"
                  @click="submitManualRecharge"
                >
                  {{ executing ? '提交中…' : '提交手动补币' }}
                </button>
              </div>
            </section>

            <section class="qumi-card section-card">
              <h4 class="sub-head">最近补币流水（{{ manualRecharges.length }}）</h4>
              <p v-if="manualRecharges.length === 0" class="muted-empty">暂无人工补单记录</p>
              <div v-else class="row-list">
                <div v-for="mr in manualRecharges" :key="mr.tx_id" class="row-item col">
                  <div class="row-top">
                    <strong>用户 {{ mr.user_id }} +{{ mr.coins }} 金币</strong>
                    <span class="sub-line">余额后 {{ mr.balance_after }}</span>
                  </div>
                  <p v-if="mr.reason" class="reason-line">原因：{{ mr.reason }}</p>
                  <span class="mono-line">
                    {{ mr.created_at }} · 单号 {{ mr.request_id }}
                  </span>
                </div>
              </div>
            </section>
          </template>
        </template>
      </template>
    </main>

    <!-- 审批/风控原因输入弹窗 -->
    <div v-if="actionPrompt" class="ops-modal-backdrop" @click.self="actionPrompt = null">
      <div class="ops-modal qumi-card">
        <h3>{{ actionPrompt.title }}</h3>
        <p class="modal-sub">{{ actionPrompt.subtitle }}</p>
        <label class="field-label">{{ actionPrompt.reasonLabel }}</label>
        <textarea
          v-model="promptReason"
          rows="3"
          class="text-area"
          :placeholder="actionPrompt.reasonPlaceholder"
        />
        <template v-if="actionPrompt.showPaymentRef">
          <label class="field-label">打款/退款凭证流水号</label>
          <input
            v-model="promptPaymentRef"
            type="text"
            class="text-input"
            :placeholder="actionPrompt.paymentRefPlaceholder || '填写第三方回执流水号'"
          />
        </template>
        <div class="modal-actions">
          <button type="button" class="outline-btn qumi-press" @click="actionPrompt = null">
            取消
          </button>
          <button
            type="button"
            class="qumi-press"
            :class="actionPrompt.destructive ? 'danger-btn' : 'primary-btn'"
            @click="confirmPrompt"
          >
            {{ actionPrompt.confirmLabel }}
          </button>
        </div>
      </div>
    </div>

    <!-- 用户钱包查询与目标余额调整弹窗 -->
    <div v-if="walletModalUser" class="ops-modal-backdrop" @click.self="walletModalUser = null">
      <div class="ops-modal qumi-card">
        <h3>{{ walletModalUser.username }} · 钱包调账</h3>
        <p class="modal-sub">内部 ID {{ walletModalUser.id }} · 对外 ID {{ walletModalUser.publicId }}</p>

        <p v-if="walletLoading" class="muted-empty">正在读取当前金币余额与历史调账记录…</p>
        <template v-else>
          <div class="balance-chip">
            <span>当前核定余额（expected_balance）</span>
            <strong>{{ walletExpectedBalance ?? '读取失败' }} 金币</strong>
          </div>
          <label class="field-label">调整后目标余额（target_balance）</label>
          <input
            v-model="walletTargetBalance"
            type="number"
            inputmode="numeric"
            class="text-input"
            placeholder="输入目标金币总额（非差值）"
          />
          <label class="field-label">调账原因</label>
          <input
            v-model="walletAdjustReason"
            type="text"
            maxlength="80"
            class="text-input"
            placeholder="例如：核减异常刷单金币"
          />

          <div v-if="walletAdjustments.length > 0" class="adj-history">
            <span class="field-label">近期调账审计</span>
            <div v-for="adj in walletAdjustments.slice(0, 5)" :key="adj.id" class="adj-item">
              <span>{{ adj.old_balance }} → {{ adj.new_balance }} 金币</span>
              <span class="sub-line">{{ adj.reason }} · {{ adj.created_at }}</span>
            </div>
          </div>
        </template>

        <div class="modal-actions">
          <button type="button" class="outline-btn qumi-press" @click="walletModalUser = null">
            关闭
          </button>
          <button
            type="button"
            class="primary-btn qumi-press"
            :disabled="walletLoading || walletExpectedBalance === null || executing"
            @click="submitWalletAdjustment"
          >
            确认调账
          </button>
        </div>
      </div>
    </div>

    <!-- 直播管理与处置记录抽屉（1:1 对齐 Android ModerationPanel） -->
    <BottomSheet
      :open="moderationSheetOpen"
      title="直播管理"
      subtitle="查看在播场次与强制下播处置记录"
      @dismiss="moderationSheetOpen = false"
    >
      <div class="sheet-mod">
        <div class="sheet-mod-head">
          <div class="mini-seg">
            <button
              type="button"
              :class="{ active: moderationTab === 'lives' }"
              @click="moderationTab = 'lives'"
            >
              直播场次
            </button>
            <button
              type="button"
              :class="{ active: moderationTab === 'actions' }"
              @click="moderationTab = 'actions'"
            >
              处置记录
            </button>
          </div>
          <button
            type="button"
            class="outline-btn small qumi-press"
            :disabled="refreshing"
            @click="loadOverview"
          >
            刷新
          </button>
        </div>

        <template v-if="moderationTab === 'lives'">
          <p class="sub-line">以下场次尚未结束。主播的媒体连接可能已中断，请核实后处置。</p>
          <p v-if="liveRooms.length === 0" class="muted-empty">当前没有尚未结束的直播场次</p>
          <div v-else class="row-list">
            <div v-for="room in liveRooms" :key="`sheet-${room.id}`" class="row-item">
              <div class="row-main">
                <strong>主播账号 {{ room.creatorId }}</strong>
                <span class="sub-line">直播场次 {{ room.id }} · 开播 {{ formatRelativeTime(room.startedAt) }}</span>
              </div>
              <button
                type="button"
                class="outline-btn small danger-outline qumi-press"
                @click="
                  moderationSheetOpen = false;
                  openPrompt({
                    title: `确认强制下播 #${room.id}`,
                    subtitle: `结束该场直播和相关 PK（主播账号 ${room.creatorId}），媒体连接会随后断开。此操作不能撤销。`,
                    confirmLabel: '确认下播',
                    destructive: true,
                    reasonRequired: true,
                    reasonLabel: '处置原因（必填）',
                    reasonPlaceholder: '例如：违规内容巡检下播',
                    defaultReason: '巡检发现违规，立即关停直播',
                    onConfirm: (reason) => ({
                      kind: 'force_close_live',
                      liveId: room.id,
                      requestId: newUuidV4(),
                      reason,
                      label: `强关直播 #${room.id}`,
                    }),
                  });
                "
              >
                强制下播
              </button>
            </div>
            <button
              v-if="liveCursor"
              type="button"
              class="more-btn qumi-press"
              @click="loadMoreLives"
            >
              加载更早记录
            </button>
          </div>
        </template>

        <template v-else>
          <p v-if="actions.length === 0" class="muted-empty">还没有已确认的下播操作</p>
          <div v-else class="row-list">
            <div v-for="act in actions" :key="`sheet-act-${act.id}`" class="row-item col">
              <div class="row-top">
                <strong>已确认结束 · 场次 {{ act.liveId }}</strong>
                <span class="sub-line">运营账号 {{ act.operatorId }} · {{ formatRelativeTime(act.createdAt) }}</span>
              </div>
              <p class="reason-line">原因：{{ act.reason }}</p>
              <span class="mono-line">操作单号 {{ act.requestId }}</span>
            </div>
            <button
              v-if="actionsCursor"
              type="button"
              class="more-btn qumi-press"
              @click="loadMoreActions"
            >
              加载更早记录
            </button>
          </div>
        </template>
      </div>
    </BottomSheet>
  </div>
</template>

<style scoped>
.ops-page {
  min-height: 100dvh;
  background: var(--canvas);
}

.ops-body {
  padding: 12px 14px calc(32px + var(--safe-bottom));
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.icon-btn {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--ink);
  background: var(--surface);
  border: 1px solid var(--line);
}

.spin {
  animation: spin360 0.8s linear infinite;
}

@keyframes spin360 {
  to {
    transform: rotate(360deg);
  }
}

.empty-guard,
.empty-card {
  padding: 28px 18px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  color: var(--muted);
}

.empty-guard h3 {
  margin: 0;
  color: var(--ink);
  font-size: 17px;
}

.empty-guard p {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
}

.guard-actions {
  display: flex;
  gap: 10px;
  margin-top: 6px;
}

.outbox-banner {
  padding: 12px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  border: 1px solid rgba(245, 158, 11, 0.35);
  background: #fffbeb;
}

.outbox-info {
  display: flex;
  align-items: center;
  gap: 10px;
}

.outbox-info strong {
  display: block;
  font-size: 13px;
  color: #92400e;
}

.outbox-info p {
  margin: 2px 0 0;
  font-size: 12px;
  color: #b45309;
}

.ops-tabs {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  scrollbar-width: none;
  padding-bottom: 2px;
}

.ops-tabs::-webkit-scrollbar {
  display: none;
}

.tab-pill {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 8px 13px;
  border-radius: 999px;
  background: var(--surface);
  border: 1px solid var(--line);
  font-size: 13px;
  font-weight: 600;
  color: var(--muted);
}

.tab-pill.active {
  background: var(--accent-gradient);
  color: #fff;
  border-color: transparent;
}

/* 1:1 对齐 Android OperationsScreen 顶部极光概览卡与五项指标汇总卡 */
.aurora-overview-card {
  border-radius: var(--radius-large);
  background: var(--header-aurora);
  padding: 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  border: 1px solid var(--card-border);
}

.aurora-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.aurora-copy h2 {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  color: var(--ink);
}

.aurora-copy p {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}

.aurora-pill-btn {
  padding: 8px 14px;
  border-radius: 999px;
  border: 1px solid rgba(112, 68, 216, 0.35);
  background: rgba(255, 255, 255, 0.8);
  color: var(--accent);
  font-size: 12px;
  font-weight: 600;
  flex-shrink: 0;
}

.summary-list-card {
  border-radius: var(--radius-large);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.summary-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.summary-row span {
  font-size: 14px;
  color: var(--muted);
}

.summary-row strong {
  font-size: 15px;
  font-weight: 600;
  color: var(--ink);
}

.summary-row strong.accent {
  color: var(--accent);
}

.summary-row strong.bad {
  color: var(--live);
}

.summary-divider {
  height: 1px;
  background: var(--line);
}

.observed-line {
  font-size: 12px;
  color: var(--subtle);
}

.section-head.between {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.mini-seg {
  display: inline-flex;
  padding: 3px;
  border-radius: 999px;
  background: var(--canvas);
  gap: 2px;
}

.mini-seg button {
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
}

.mini-seg button.active {
  background: var(--surface);
  color: var(--accent);
  box-shadow: 0 2px 6px rgba(15, 23, 42, 0.06);
}

.sheet-mod {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.sheet-mod-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.danger-outline {
  color: var(--live);
  border-color: rgba(235, 87, 134, 0.35);
}

.link-card {
  padding: 13px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.link-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.link-left strong {
  display: block;
  font-size: 14px;
}

.link-left p {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--muted);
}

.section-card,
.user-card,
.moment-card {
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.section-head h4 {
  margin: 0;
  font-size: 15px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.sub-head {
  margin: 6px 0 0;
  font-size: 14px;
}

.row-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.row-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.025);
}

.row-item.col {
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
}

.row-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.row-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.sub-line {
  font-size: 12px;
  color: var(--muted);
}

.reason-line {
  margin: 0;
  font-size: 13px;
  color: var(--ink);
}

.money-line {
  margin: 0;
  font-size: 13px;
  color: var(--ink);
}

.mono-line {
  font-size: 11px;
  color: var(--muted);
  word-break: break-all;
}

.muted-empty {
  margin: 0;
  font-size: 13px;
  color: var(--muted);
}

.inline-form {
  display: flex;
  align-items: center;
  gap: 8px;
}

.search-box {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  height: 38px;
  border-radius: 10px;
  background: var(--canvas);
  border: 1px solid var(--line);
}

.search-box input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  font-size: 14px;
}

.text-input,
.text-area {
  width: 100%;
  box-sizing: border-box;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--canvas);
  padding: 9px 12px;
  font-size: 14px;
  outline: none;
}

.inline-form .text-input {
  flex: 1;
}

.receipt-box {
  margin: 0;
  padding: 10px;
  border-radius: 10px;
  background: #0f172a;
  color: #e2e8f0;
  font-size: 11px;
  white-space: pre-wrap;
  word-break: break-all;
}

.pager-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: var(--muted);
}

.pager-btns {
  display: flex;
  gap: 6px;
}

.user-top {
  display: flex;
  align-items: center;
  gap: 10px;
}

.user-meta {
  flex: 1;
  min-width: 0;
}

.name-line {
  display: flex;
  align-items: center;
  gap: 6px;
}

.user-ops,
.action-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.badge-group {
  display: flex;
  gap: 6px;
}

.tag {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
}

.tag.ok {
  background: var(--teal-soft);
  color: var(--teal);
}

.tag.warn {
  background: var(--gold-soft);
  color: var(--gold);
}

.tag.bad {
  background: var(--live-soft);
  color: var(--live);
}

.sub-pills {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.sub-pill {
  padding: 6px 12px;
  border-radius: 999px;
  background: var(--surface);
  border: 1px solid var(--line);
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
}

.sub-pill.active {
  background: rgba(112, 68, 216, 0.12);
  color: var(--accent);
  border-color: rgba(112, 68, 216, 0.35);
}

.moment-text {
  margin: 0;
  font-size: 14px;
  line-height: 1.5;
  color: var(--ink);
  white-space: pre-wrap;
}

.moment-media {
  border-radius: 12px;
  overflow: hidden;
  max-height: 240px;
  background: #0f172a;
}

:deep(.ops-thumb) {
  width: 100%;
  max-height: 240px;
  object-fit: cover;
  display: block;
}

.primary-btn,
.outline-btn,
.danger-btn,
.ok-btn,
.more-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  border-radius: 10px;
  padding: 9px 14px;
  font-size: 13px;
  font-weight: 600;
}

.primary-btn {
  background: var(--accent-gradient);
  color: #fff;
}

.primary-btn.full {
  width: 100%;
}

.outline-btn {
  background: var(--surface);
  color: var(--ink);
  border: 1px solid var(--line);
}

.danger-btn {
  background: rgba(239, 68, 68, 0.12);
  color: #dc2626;
}

.ok-btn {
  background: rgba(16, 185, 129, 0.14);
  color: #059669;
}

.small {
  padding: 6px 11px;
  font-size: 12px;
  border-radius: 9px;
}

.more-btn {
  width: 100%;
  background: var(--surface);
  border: 1px solid var(--line);
  color: var(--muted);
}

.field-stack {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.field-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
}

.ops-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 90;
  background: rgba(15, 23, 42, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 18px;
}

.ops-modal {
  width: 100%;
  max-width: 390px;
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: 82dvh;
  overflow-y: auto;
}

.ops-modal h3 {
  margin: 0;
  font-size: 16px;
}

.modal-sub {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}

.balance-chip {
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(112, 68, 216, 0.08);
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
}

.adj-history {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.adj-item {
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--canvas);
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12px;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 6px;
}
</style>
