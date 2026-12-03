<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Coins,
  Gem,
  PhoneCall,
  Play,
  RefreshCw,
  Sparkles,
  Video,
  Wallet,
} from 'lucide-vue-next';
import { PlatformHttpError, newUuidV4 } from '@/api/client';
import { platformApi } from '@/api/platform';
import ScreenHeader from '@/components/ScreenHeader.vue';
import UserAvatar from '@/components/UserAvatar.vue';
import { LocalOutbox } from '@/services/outbox';
import { useSessionStore } from '@/stores/session';
import type {
  CreatorApplicationRow,
  CreatorDashboard,
  CreatorIncomeRow,
  CreatorMoneyRules,
  CreatorSessionRow,
  CreatorSupporter,
} from '@/types/platform';
import { formatCreatorRmb, formatDuration, formatRelativeTime } from '@/utils/money';

interface PendingCreatorApp {
  requestId: string;
  content: string;
  evidenceReference: string;
}

const router = useRouter();
const session = useSessionStore();

const loading = ref(true);
const applications = ref<CreatorApplicationRow[]>([]);
const dashboard = ref<CreatorDashboard | null>(null);
const sessions = ref<CreatorSessionRow[]>([]);
const incomeList = ref<CreatorIncomeRow[]>([]);
const incomeNext = ref('');
const incomeSource = ref('');
const supporters = ref<CreatorSupporter[]>([]);
const rules = ref<CreatorMoneyRules | null>(null);
const callPrice = ref(0);
const editingPrice = ref('');
const savingPrice = ref(false);

// 子页面视图：home 主看板 / sessions 我的开播 / income 收益明细（1:1 对齐 Android QumiHostScreen）
const subView = ref<'home' | 'sessions' | 'income'>('home');
const realName = ref('');
const phone = ref('');
const submittingApply = ref(false);
const pendingApply = ref<PendingCreatorApp | null>(null);
const loadingMoreIncome = ref(false);

const latestApp = computed(
  () => applications.value.find((a) => a.status === 'APPROVED') ?? applications.value[0] ?? null,
);
const isApproved = computed(() => latestApp.value?.status === 'APPROVED');

const incomeSources = [
  { id: '', label: '全部' },
  { id: 'LIVE_GIFT', label: '直播礼物' },
  { id: 'PRIVATE_GIFT', label: '私信礼物' },
  { id: 'PAID_VIDEO', label: '付费视频' },
  { id: 'VIDEO_CALL', label: '视频通话' },
  { id: 'LIVE_WATCH', label: '付费观看' },
];

function getOutbox() {
  return new LocalOutbox<PendingCreatorApp>('creator_apply', session.user?.id || 0);
}

/** 读取主播认证状态与经营看板数据 */
async function loadData() {
  if (!session.token) return;
  loading.value = true;
  pendingApply.value = getOutbox().load();
  try {
    applications.value = await platformApi.creatorApplications(session.token);
    if (applications.value.some((a) => a.status === 'APPROVED' || a.status === 'PENDING')) {
      getOutbox().clear();
      pendingApply.value = null;
    }

    if (isApproved.value) {
      const [dash, sess, inc, sup, ruleData, priceVal] = await Promise.all([
        platformApi.creatorDashboard(session.token),
        platformApi.creatorSessions(session.token),
        platformApi.creatorIncome(session.token, incomeSource.value),
        platformApi.creatorSupporters(session.token),
        platformApi.financeRules(session.token).catch(() => null),
        platformApi.myCallPrice(session.token).catch(() => 0),
      ]);
      dashboard.value = dash;
      sessions.value = sess;
      incomeList.value = inc.items;
      incomeNext.value = inc.nextBefore;
      supporters.value = sup;
      rules.value = ruleData;
      callPrice.value = priceVal;
      editingPrice.value = String(priceVal);
    }
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '主播后台加载失败');
  } finally {
    loading.value = false;
  }
}

async function reloadIncome(append = false) {
  if (!session.token || !isApproved.value) return;
  if (append) {
    if (!incomeNext.value || loadingMoreIncome.value) return;
    loadingMoreIncome.value = true;
  }
  try {
    const res = await platformApi.creatorIncome(
      session.token,
      incomeSource.value,
      append ? incomeNext.value : '',
    );
    if (append) {
      const seen = new Set(incomeList.value.map((i) => i.id));
      incomeList.value = [...incomeList.value, ...res.items.filter((i) => !seen.has(i.id))];
    } else {
      incomeList.value = res.items;
    }
    incomeNext.value = res.nextBefore;
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '收益流水读取失败');
  } finally {
    loadingMoreIncome.value = false;
  }
}

function selectSource(src: string) {
  if (incomeSource.value === src) return;
  incomeSource.value = src;
  incomeNext.value = '';
  void reloadIncome(false);
}

/** 幂等提交主播认证申请（使用 LocalOutbox 防重放错单） */
async function submitApplication() {
  if (!session.token || submittingApply.value) return;
  const outbox = getOutbox();
  let cmd = outbox.load();
  if (!cmd) {
    const cleanName = realName.value.trim();
    const digits = phone.value.replace(/\D/g, '');
    if (cleanName.length < 2) {
      session.showToast('请输入真实姓名（至少 2 个字）');
      return;
    }
    if (digits.length < 6 || digits.length > 20) {
      session.showToast('请输入有效联系电话');
      return;
    }
    cmd = {
      requestId: newUuidV4(),
      content: `申请姓名：${cleanName}`,
      evidenceReference: `联系电话：${phone.value.trim()}`,
    };
    outbox.save(cmd);
    pendingApply.value = cmd;
  }

  submittingApply.value = true;
  try {
    await platformApi.businessRequest(session.token, '/revenue/creator-applications', 'POST', {
      request_id: cmd.requestId,
      content: cmd.content,
      evidence_reference: cmd.evidenceReference,
    });
    outbox.clear();
    pendingApply.value = null;
    realName.value = '';
    phone.value = '';
    session.showToast('认证申请已提交，请等待运营审核');
    await loadData();
  } catch (err) {
    if (err instanceof PlatformHttpError && err.statusCode >= 400 && err.statusCode < 500) {
      outbox.clear();
      pendingApply.value = null;
      if (err.statusCode === 409) {
        await loadData();
        return;
      }
    }
    session.showToast(err instanceof Error ? err.message : '申请提交尚未确认，请使用原单号重试');
  } finally {
    submittingApply.value = false;
  }
}

async function handleSaveCallPrice() {
  if (!session.token || savingPrice.value) return;
  const parsed = Number(editingPrice.value.trim());
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 100000) {
    session.showToast('请输入 0 至 100000 的整数分钟金币单价');
    return;
  }
  savingPrice.value = true;
  try {
    callPrice.value = await platformApi.updateCallPrice(session.token, parsed);
    session.showToast(callPrice.value > 0 ? `已设定通话资费 ${callPrice.value} 金币/分钟` : '已设置为免费通话');
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '保存资费失败');
  } finally {
    savingPrice.value = false;
  }
}

onMounted(() => {
  void loadData();
});
</script>

<template>
  <!-- 1:1 对齐 Android QumiHostScreen / CreatorVerificationScreen / CreatorIncomeScreen -->
  <div v-if="isApproved && dashboard && subView === 'sessions'" class="creator-subpage">
    <header class="host-subbar">
      <button type="button" class="subbar-btn qumi-press" aria-label="返回主播后台" @click="subView = 'home'">
        <ArrowLeft :size="20" />
      </button>
      <span class="subbar-title">我的开播</span>
      <button type="button" class="subbar-btn qumi-press" aria-label="刷新开播记录" :disabled="loading" @click="loadData">
        <RefreshCw :size="18" :class="{ spin: loading }" />
      </button>
    </header>
    <main class="qumi-container subpage-body">
      <p class="subpage-caption">最近开播场次（共 {{ sessions.length }} 场）</p>
      <div v-if="sessions.length === 0" class="qumi-card empty-box">还没有开播记录</div>
      <div v-else class="sub-list">
        <div v-for="s in sessions" :key="s.liveSessionId" class="sess-card">
          <div class="sess-left">
            <strong>场次 #{{ s.liveSessionId }}</strong>
            <span>{{ formatRelativeTime(s.startedAt) }} · {{ formatDuration(s.durationSeconds) }}</span>
            <span>最高同时在线 {{ s.peakViewers }} 人</span>
          </div>
          <div class="sess-right">
            <strong>+{{ s.rewardDiamonds }} 钻石</strong>
            <span>收礼 {{ s.giftCoins }} 金币</span>
          </div>
        </div>
      </div>
    </main>
  </div>

  <div v-else-if="isApproved && dashboard && subView === 'income'" class="income-subpage">
    <header class="income-bar qumi-container">
      <button type="button" class="income-back qumi-press" aria-label="返回主播后台" @click="subView = 'home'">
        <ArrowLeft :size="20" />
      </button>
      <span class="income-title">收益明细</span>
    </header>
    <div class="income-tabs qumi-container">
      <button
        v-for="src in incomeSources"
        :key="src.id"
        type="button"
        class="income-tab qumi-press"
        :class="{ active: incomeSource === src.id }"
        @click="selectSource(src.id)"
      >
        {{ src.label }}
        <i v-if="incomeSource === src.id" class="tab-bar" />
      </button>
    </div>
    <main class="qumi-container subpage-body">
      <p class="income-note">按已结算收入展示 · 单位：人民币 / 钻石</p>
      <div v-if="incomeList.length === 0" class="income-empty">暂无收益记录</div>
      <div v-else class="sub-list">
        <div v-for="item in incomeList" :key="item.id" class="income-row">
          <div class="income-row-left">
            <strong>{{ item.description || item.source }}</strong>
            <span>{{ formatRelativeTime(item.createdAt) }}</span>
          </div>
          <div class="income-row-right">
            <strong>+{{ item.diamonds }} 钻石</strong>
            <span>{{ formatCreatorRmb(item.diamonds, rules) }}</span>
          </div>
        </div>
      </div>
      <button
        v-if="incomeNext"
        type="button"
        class="more-btn qumi-press"
        :disabled="loadingMoreIncome"
        @click="reloadIncome(true)"
      >
        {{ loadingMoreIncome ? '加载中…' : '加载更早流水' }}
      </button>
    </main>
  </div>

  <div v-else-if="isApproved && dashboard" class="host-page">
    <div class="host-hero-bg" />
    <div class="host-scroll qumi-container">
      <header class="host-topbar">
        <button type="button" class="hero-icon-btn qumi-press" aria-label="返回" @click="router.back()">
          <ArrowLeft :size="20" />
        </button>
        <h1>主播后台</h1>
        <button type="button" class="hero-icon-btn qumi-press" aria-label="刷新" :disabled="loading" @click="loadData">
          <RefreshCw :size="18" :class="{ spin: loading }" />
        </button>
      </header>

      <section class="host-profile">
        <UserAvatar
          :avatar="session.user?.avatar ?? null"
          :name="session.user?.username ?? '主播'"
          :size="66"
        />
        <div class="host-identity">
          <div class="host-name-row">
            <strong>{{ session.user?.username || '认证主播' }}</strong>
            <span class="verified-chip"><CheckCircle2 :size="11" /> 已认证</span>
          </div>
          <p>ID：{{ session.user?.publicId ?? session.user?.id ?? '—' }}</p>
        </div>
        <button type="button" class="live-btn qumi-press" @click="router.push('/live/create')">
          <Video :size="15" />
          <span>立即开播</span>
        </button>
      </section>

      <!-- 核心白底收益卡片：双栏人民币金额 + 4 格统计块 + 我的开播/收益明细入口 -->
      <section class="host-main-card">
        <div class="income-pair">
          <div class="income-col">
            <strong class="rmb-red">{{ formatCreatorRmb(dashboard.availableDiamonds, rules) }}</strong>
            <span>可提现收益(元)</span>
          </div>
          <i class="income-divider" />
          <div class="income-col right">
            <strong class="rmb-dark">{{ formatCreatorRmb(dashboard.lifetimeDiamonds, rules) }}</strong>
            <span>累计总收益(元)</span>
          </div>
        </div>

        <div class="stat-grid-box">
          <div class="stat-item">
            <span>可提现钻石</span>
            <strong>{{ dashboard.availableDiamonds }}</strong>
          </div>
          <div class="stat-item">
            <span>待结算钻石</span>
            <strong>{{ dashboard.pendingDiamonds }}</strong>
          </div>
          <div class="stat-item">
            <span>累计开播（场）</span>
            <strong>{{ dashboard.totalSessions }}</strong>
          </div>
          <div class="stat-item">
            <span>收获打赏（金币）</span>
            <strong>{{ dashboard.totalGiftCoins }}</strong>
          </div>
        </div>

        <button type="button" class="entry-row pink qumi-press" @click="subView = 'sessions'">
          <span class="play-badge"><Play :size="16" fill="#ffffff" /></span>
          <span class="entry-title">我的开播（{{ sessions.length }}场）</span>
          <span class="entry-sub">查看详情</span>
          <ChevronRight :size="17" color="#9A969B" />
        </button>

        <button type="button" class="entry-row purple qumi-press" @click="subView = 'income'">
          <Wallet :size="22" color="#7044D8" />
          <span class="entry-title">收益明细</span>
          <ChevronRight :size="18" color="#7044D8" />
        </button>

        <div class="card-actions">
          <button type="button" class="pill-cta qumi-press" @click="router.push('/mine/services?tab=withdrawals')">
            申请提现
          </button>
          <button type="button" class="pill-cta ghost qumi-press" @click="router.push('/mine/bills?tab=income')">
            查看账单
          </button>
        </div>
      </section>

      <!-- 一对一音视频通话定价 -->
      <section class="qumi-card price-card">
        <div class="price-head">
          <PhoneCall :size="17" color="#7044D8" />
          <div>
            <strong>私密音视频通话资费</strong>
            <span>当前 {{ callPrice > 0 ? `${callPrice} 金币 / 分钟` : '免费接听' }}</span>
          </div>
        </div>
        <div class="price-row">
          <input v-model="editingPrice" type="number" min="0" max="100000" placeholder="输入金币/分钟" />
          <button type="button" class="save-price qumi-press" :disabled="savingPrice" @click="handleSaveCallPrice">
            {{ savingPrice ? '保存中' : '保存单价' }}
          </button>
        </div>
      </section>

      <!-- 近 7 日打赏榜单 -->
      <section class="qumi-card list-card">
        <div class="section-title-row">
          <strong>近 7 日打赏榜单</strong>
          <span>{{ supporters.length }} 位支持者</span>
        </div>
        <div v-if="supporters.length === 0" class="empty-tip">近 7 日还没有收到观众打赏</div>
        <div
          v-for="(sup, idx) in supporters"
          :key="sup.userId"
          class="item-row clickable"
          @click="router.push(`/user/${sup.userId}`)"
        >
          <span class="rank-no">{{ idx + 1 }}</span>
          <UserAvatar :avatar="sup.avatar" :name="sup.username || `用户 ${sup.userId}`" :size="36" />
          <div class="item-left">
            <strong>{{ sup.username || `用户 ID ${sup.userId}` }}</strong>
            <span>贡献 {{ sup.gifts }} 份礼物</span>
          </div>
          <div class="item-right">
            <strong>{{ sup.coins }} 金币</strong>
          </div>
        </div>
      </section>

      <div class="quick-foot">
        <button type="button" class="foot-link qumi-press" @click="router.push('/mine/identity')">
          <Sparkles :size="15" /> 实名认证状态
        </button>
        <button type="button" class="foot-link qumi-press" @click="router.push('/mine/services?tab=withdrawals')">
          <Gem :size="15" /> 提现结算入口
        </button>
        <button type="button" class="foot-link qumi-press" @click="router.push('/mine/guard')">
          <Coins :size="15" /> 守护榜单详情
        </button>
      </div>
    </div>
  </div>

  <!-- 未认证 / 审核中 / 驳回状态：对齐 Android CreatorVerificationScreen -->
  <div v-else class="creator-page">
    <ScreenHeader title="我的认证" show-refresh :loading="loading" @back="router.back()" @refresh="loadData" />

    <main class="qumi-container creator-body">
      <div v-if="loading && applications.length === 0" class="qumi-card state-box">
        正在加载主播工作台…
      </div>

      <section v-else-if="latestApp?.status === 'PENDING'" class="qumi-card status-card">
        <Clock3 :size="40" color="#7044D8" />
        <h2>已提交，等待审核</h2>
        <p>申请单号：{{ latestApp.reviewId }}</p>
        <p>{{ latestApp.content }} · {{ latestApp.evidenceReference }}</p>
        <button type="button" class="primary-btn qumi-press" @click="loadData">刷新审核状态</button>
      </section>

      <section v-else class="qumi-card apply-card">
        <div class="apply-head">
          <div class="apply-badge"><Award :size="24" color="#7044D8" /></div>
          <div>
            <h2>认证为主播</h2>
            <p>通过审核后即可开启连麦直播、PK 赛程及收益结算</p>
          </div>
        </div>

        <div v-if="latestApp?.status === 'REJECTED'" class="reject-tip">
          {{ latestApp.decisionReason || '上次申请未通过，请核对信息后重新提交' }}
        </div>

        <div v-if="pendingApply" class="pending-banner">
          有一笔待确认的主播认证请求（{{ pendingApply.content }}），可直接重试确认，不会重复提交。
        </div>

        <label class="field">
          <span>姓名</span>
          <input v-model="realName" type="text" maxlength="30" placeholder="请输入真实姓名" :disabled="Boolean(pendingApply)" />
        </label>
        <label class="field">
          <span>电话</span>
          <input v-model="phone" type="tel" maxlength="20" placeholder="请输入手机或常用电话" :disabled="Boolean(pendingApply)" />
        </label>

        <button
          type="button"
          class="primary-btn qumi-press"
          :disabled="submittingApply"
          @click="submitApplication"
        >
          {{ submittingApply ? '提交中…' : pendingApply ? '核实并继续提交' : '提交' }}
        </button>
      </section>
    </main>
  </div>
</template>

<style scoped>
/* 1:1 对齐 Android QumiHostScreen (#F7F7F9) 与 CreatorVerificationScreen (#F5F4FA) */
.creator-page {
  min-height: 100dvh;
  background: #f5f4fa;
}

.creator-body {
  padding: 14px 20px calc(32px + var(--safe-bottom));
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.state-box,
.status-card,
.empty-box {
  padding: 40px 20px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  color: var(--muted);
}

.status-card h2 {
  margin: 4px 0 0;
  color: #282631;
  font-size: 19px;
}

.status-card p {
  margin: 0;
  font-size: 13px;
}

.apply-card {
  padding: 20px 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.apply-head {
  display: flex;
  align-items: center;
  gap: 12px;
}

.apply-badge {
  width: 44px;
  height: 44px;
  border-radius: 13px;
  background: #f1eaff;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}

.apply-head h2 {
  margin: 0;
  font-size: 19px;
  color: #282631;
}

.apply-head p {
  margin: 3px 0 0;
  font-size: 12px;
  color: #9b8fa8;
}

.reject-tip,
.pending-banner {
  padding: 10px 12px;
  border-radius: 12px;
  font-size: 12px;
  line-height: 1.5;
}

.reject-tip {
  background: #fff1f4;
  color: #b34e62;
}

.pending-banner {
  background: var(--gold-soft);
  color: var(--gold);
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field span {
  font-size: 13px;
  font-weight: 600;
  color: #282631;
}

.field input {
  height: 46px;
  border-radius: 12px;
  border: 1px solid #ded8ee;
  background: #ffffff;
  padding: 0 12px;
  font-size: 14px;
  color: #282631;
  outline: none;
}

.primary-btn {
  height: 48px;
  border-radius: 24px;
  background: #7044d8;
  color: #ffffff;
  font-size: 15px;
  font-weight: 600;
  width: 100%;
}

.primary-btn:disabled {
  opacity: 0.6;
}

/* 主播后台主看板 */
.host-page {
  min-height: 100dvh;
  background: #f7f7f9;
  position: relative;
}

.host-hero-bg {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 278px;
  border-radius: 0 0 20px 20px;
  background: linear-gradient(180deg, #6250ea 0%, #7044d8 100%);
  pointer-events: none;
}

.host-scroll {
  position: relative;
  z-index: 1;
  padding: calc(var(--safe-top) + 4px) 15px calc(34px + var(--safe-bottom));
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.host-topbar {
  height: 54px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: #ffffff;
}

.host-topbar h1 {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
}

.hero-icon-btn {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: #ffffff;
}

.spin {
  animation: spin360 0.8s linear infinite;
}

@keyframes spin360 {
  to {
    transform: rotate(360deg);
  }
}

.host-profile {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 2px 18px;
  color: #ffffff;
}

.host-identity {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.host-name-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.host-name-row strong {
  font-size: 20px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.verified-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.2);
  font-size: 10px;
  font-weight: 600;
  flex-shrink: 0;
}

.host-identity p {
  margin: 0;
  font-size: 15px;
  opacity: 0.94;
}

.live-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 8px 14px;
  border-radius: 999px;
  background: #ffffff;
  color: #7044d8;
  font-size: 13px;
  font-weight: 700;
  flex-shrink: 0;
}

.host-main-card {
  border-radius: 16px;
  background: #ffffff;
  padding: 16px;
  box-shadow: 0 6px 20px rgba(32, 24, 58, 0.05);
}

.income-pair {
  display: flex;
  align-items: center;
  padding: 6px 0 18px;
}

.income-col {
  flex: 1;
  min-width: 0;
  padding-left: 12px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.income-col.right {
  padding-left: 18px;
}

.income-col strong {
  font-size: 26px;
  font-weight: 600;
  line-height: 1.15;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rmb-red {
  color: #e9283f;
}

.rmb-dark {
  color: #000000;
}

.income-col span {
  font-size: 13px;
  color: #000000;
}

.income-divider {
  width: 1px;
  height: 54px;
  background: #e8e8e8;
  flex-shrink: 0;
}

.stat-grid-box {
  border-radius: 10px;
  background: #f5f5f5;
  padding: 12px 14px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 14px;
}

.stat-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.stat-item span {
  font-size: 12px;
  color: #9d9d9d;
}

.stat-item strong {
  font-size: 14px;
  font-weight: 600;
  color: #000000;
}

.entry-row {
  width: 100%;
  height: 46px;
  border-radius: 11px;
  padding: 0 12px;
  display: flex;
  align-items: center;
  gap: 9px;
}

.entry-row.pink {
  margin-top: 16px;
  background: linear-gradient(90deg, #fff1f2 0%, #fde9ed 100%);
}

.entry-row.purple {
  margin-top: 12px;
  background: #f2ecff;
}

.play-badge {
  width: 29px;
  height: 29px;
  border-radius: 7px;
  background: linear-gradient(135deg, #c4a5ff 0%, #683fe8 100%);
  display: grid;
  place-items: center;
  flex-shrink: 0;
}

.entry-title {
  flex: 1;
  text-align: left;
  font-size: 15px;
  font-weight: 500;
  color: #000000;
}

.entry-sub {
  font-size: 13px;
  color: #9a969b;
}

.card-actions {
  display: flex;
  gap: 10px;
  margin-top: 14px;
}

.pill-cta {
  flex: 1;
  height: 40px;
  border-radius: 12px;
  background: #7044d8;
  color: #ffffff;
  font-size: 13px;
  font-weight: 600;
}

.pill-cta.ghost {
  background: #f2ecff;
  color: #7044d8;
}

/* 开播详情子页面 */
.creator-subpage {
  min-height: 100dvh;
  background: #f7f7f9;
}

.host-subbar {
  position: sticky;
  top: 0;
  z-index: 20;
  height: calc(56px + var(--safe-top));
  padding: var(--safe-top) 6px 0;
  background: #7044d8;
  color: #ffffff;
  display: flex;
  align-items: center;
}

.subbar-btn {
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  color: #ffffff;
}

.subbar-title {
  flex: 1;
  font-size: 19px;
  font-weight: 600;
}

.subpage-body {
  padding: 14px 16px calc(32px + var(--safe-bottom));
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.subpage-caption {
  margin: 0;
  font-size: 13px;
  color: var(--subtle);
}

.sub-list {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.sess-card {
  border-radius: 12px;
  background: #ffffff;
  padding: 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.sess-left,
.sess-right {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sess-left strong {
  font-size: 15px;
  color: var(--ink);
}

.sess-left span {
  font-size: 12px;
  color: var(--muted);
}

.sess-right {
  text-align: right;
}

.sess-right strong {
  font-size: 14px;
  color: #7044d8;
}

.sess-right span {
  font-size: 12px;
  color: var(--muted);
}

/* 收益明细子页面 (CreatorIncomeScreen) */
.income-subpage {
  min-height: 100dvh;
  background: linear-gradient(180deg, #ece3ff 0%, #faf8ff 100%);
}

.income-bar {
  height: calc(56px + var(--safe-top));
  padding: var(--safe-top) 8px 0;
  display: flex;
  align-items: center;
  gap: 4px;
  color: #282631;
}

.income-back {
  width: 40px;
  height: 40px;
  display: grid;
  place-items: center;
}

.income-title {
  font-size: 18px;
  font-weight: 600;
}

.income-tabs {
  display: flex;
  overflow-x: auto;
  scrollbar-width: none;
  padding: 0 10px;
  border-bottom: 1px solid rgba(112, 68, 216, 0.12);
}

.income-tabs::-webkit-scrollbar {
  display: none;
}

.income-tab {
  position: relative;
  flex: 0 0 auto;
  height: 42px;
  padding: 0 12px;
  font-size: 14px;
  font-weight: 500;
  color: #7c6f91;
}

.income-tab.active {
  color: #7044d8;
  font-weight: 600;
}

.tab-bar {
  position: absolute;
  left: 20%;
  right: 20%;
  bottom: 0;
  height: 3px;
  border-radius: 3px;
  background: #7044d8;
}

.income-note {
  margin: 0;
  color: #9b8cb0;
  font-size: 12px;
}

.income-empty {
  padding: 54px 0;
  text-align: center;
  color: #9b8cb0;
  font-size: 14px;
}

.income-row {
  border-radius: 14px;
  background: #ffffff;
  padding: 15px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.income-row-left {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.income-row-left strong {
  font-size: 14px;
  color: #282631;
}

.income-row-left span {
  font-size: 11px;
  color: #9b8cb0;
}

.income-row-right {
  text-align: right;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.income-row-right strong {
  font-size: 16px;
  color: #7044d8;
  font-weight: 600;
}

.income-row-right span {
  font-size: 11px;
  color: #9b8cb0;
}

.price-card {
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.price-head {
  display: flex;
  align-items: center;
  gap: 10px;
}

.price-head div {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.price-head strong {
  font-size: 14px;
  color: var(--ink);
}

.price-head span {
  font-size: 12px;
  color: var(--muted);
}

.price-row {
  display: flex;
  gap: 8px;
}

.price-row input {
  flex: 1;
  min-width: 0;
  height: 40px;
  border-radius: 11px;
  border: 1px solid var(--line);
  background: var(--canvas);
  padding: 0 12px;
  font-size: 14px;
  outline: none;
}

.save-price {
  height: 40px;
  padding: 0 14px;
  border-radius: 11px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 13px;
  font-weight: 700;
}

.list-card {
  padding: 14px;
}

.section-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}

.section-title-row strong {
  font-size: 15px;
  color: var(--ink);
}

.section-title-row span {
  font-size: 12px;
  color: var(--muted);
}

.empty-tip {
  padding: 24px 0;
  text-align: center;
  font-size: 13px;
  color: var(--muted);
}

.item-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px 0;
  border-bottom: 1px solid var(--line);
}

.item-row:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.item-row.clickable {
  cursor: pointer;
}

.rank-no {
  width: 22px;
  text-align: center;
  font-weight: 700;
  color: var(--accent);
}

.item-left {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.item-left strong {
  font-size: 14px;
  color: var(--ink);
}

.item-left span {
  font-size: 11px;
  color: var(--muted);
}

.item-right {
  text-align: right;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.item-right strong {
  font-size: 14px;
  color: var(--accent);
}

.more-btn {
  width: 100%;
  height: 40px;
  margin-top: 8px;
  border-radius: 10px;
  background: #ffffff;
  color: #7044d8;
  font-size: 13px;
  font-weight: 600;
}

.quick-foot {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.foot-link {
  height: 42px;
  border-radius: 12px;
  background: var(--surface);
  border: 1px solid var(--card-border);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-secondary);
}
</style>
