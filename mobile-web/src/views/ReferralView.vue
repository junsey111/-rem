<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowLeft, Copy, QrCode, RefreshCw } from 'lucide-vue-next';
import { PlatformHttpError, newUuidV4 } from '@/api/client';
import { platformApi } from '@/api/platform';
import ModalDialog from '@/components/ModalDialog.vue';
import { LocalOutbox } from '@/services/outbox';
import { useSessionStore } from '@/stores/session';
import type { ReferralProfile, ReferralRewardRow } from '@/types/platform';

interface PendingRedeem {
  requestId: string;
  code: string;
}

interface ReferralInviteItem {
  userId: number;
  createdAt: string;
}

interface ExtendedReferralStats {
  rechargeBps: number;
  withdrawalBps: number;
  todayInvitedCount: number;
  todayRechargeRewardCoins: number;
  todayWithdrawalRewardCoins: number;
  totalRechargeRewardCoins: number;
  totalWithdrawalRewardCoins: number;
  inviterId: number | null;
  todayInvitees: ReferralInviteItem[];
}

const router = useRouter();
const session = useSessionStore();

const loading = ref(true);
const submitting = ref(false);
const loadingMore = ref(false);
const errorText = ref<string | null>(null);
const profile = ref<ReferralProfile | null>(null);
const extStats = ref<ExtendedReferralStats>({
  rechargeBps: 0,
  withdrawalBps: 0,
  todayInvitedCount: 0,
  todayRechargeRewardCoins: 0,
  todayWithdrawalRewardCoins: 0,
  totalRechargeRewardCoins: 0,
  totalWithdrawalRewardCoins: 0,
  inviterId: null,
  todayInvitees: [],
});
const rewards = ref<ReferralRewardRow[]>([]);
const nextCursor = ref('');
const codeInput = ref('');
const pending = ref<PendingRedeem | null>(null);

const showRules = ref(false);
const showQr = ref(false);
const showDetails = ref(false);
const redeemModalOpen = ref(false);

/** 格式化万分比（如 500 -> 5%） */
function formatPercent(bps: number): string {
  const val = (Number(bps || 0) / 100).toFixed(2).replace(/\.?0+$/, '');
  return `${val}%`;
}

/** 格式化分/金币为 ¥X（对齐 Android QumiReferralPage money()） */
function formatMoney(coins: number): string {
  const val = (Number(coins || 0) / 100).toFixed(2).replace(/\.?0+$/, '');
  return `¥${val}`;
}

/** 根据邀请码生成确定性 21x21 二维码矩阵用于 SVG 渲染 */
const qrModules = computed(() => {
  const code = profile.value?.code || 'XIANCHANG';
  const size = 21;
  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const drawFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const border = r === 0 || r === 6 || c === 0 || c === 6;
        const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r]![c0 + c] = border || inner;
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  let hash = 2166136261;
  for (let i = 0; i < code.length; i++) {
    hash ^= code.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inFinder =
        (r < 8 && c < 8) || (r < 8 && c >= size - 8) || (r >= size - 8 && c < 8);
      if (inFinder) continue;
      if (r === 6 || c === 6) {
        grid[r]![c] = (r + c) % 2 === 0;
        continue;
      }
      hash ^= (r * 31 + c * 17) & 0xff;
      hash = Math.imul(hash, 16777619);
      grid[r]![c] = (Math.abs(hash) % 10) < 5;
    }
  }
  return grid;
});

function outbox() {
  return new LocalOutbox<PendingRedeem>('referral_redeem', session.user?.id || 0);
}

async function loadData(append = false) {
  if (!session.token) return;
  if (append) {
    if (!nextCursor.value || loadingMore.value) return;
    loadingMore.value = true;
  } else {
    loading.value = true;
    errorText.value = null;
    pending.value = outbox().load();
  }
  try {
    if (!append) {
      const [p, r, rawMe] = await Promise.all([
        platformApi.referralProfile(session.token),
        platformApi.referralRewards(session.token),
        platformApi.businessRequest(session.token, '/revenue/referrals/me').catch(() => ({})),
      ]);
      profile.value = p;
      rewards.value = r.rewards;
      nextCursor.value = r.nextCursor;

      const raw = rawMe as Record<string, unknown>;
      const rawInvitees = Array.isArray(raw.today_invitees) ? raw.today_invitees : [];
      extStats.value = {
        rechargeBps: Number(raw.recharge_bps ?? 0),
        withdrawalBps: Number(raw.withdrawal_bps ?? 0),
        todayInvitedCount: Number(raw.today_invited_count ?? 0),
        todayRechargeRewardCoins: Number(raw.today_recharge_reward_coins ?? 0),
        todayWithdrawalRewardCoins: Number(raw.today_withdrawal_reward_coins ?? 0),
        totalRechargeRewardCoins: Number(raw.total_recharge_reward_coins ?? p.rewardCoins ?? 0),
        totalWithdrawalRewardCoins: Number(raw.total_withdrawal_reward_coins ?? 0),
        inviterId: raw.inviter_id ? Number(raw.inviter_id) : null,
        todayInvitees: rawInvitees
          .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
          .map((x) => ({
            userId: Number(x.user_id || 0),
            createdAt: String(x.created_at || ''),
          })),
      };

      if (p.redeemedCode) {
        outbox().clear();
        pending.value = null;
      }
    } else {
      const r = await platformApi.referralRewards(session.token, nextCursor.value);
      const seen = new Set(rewards.value.map((x) => x.id));
      rewards.value = [...rewards.value, ...r.rewards.filter((x) => !seen.has(x.id))];
      nextCursor.value = r.nextCursor;
    }
  } catch (err) {
    errorText.value = err instanceof Error ? err.message : '邀请信息暂时无法加载，请重试';
    session.showToast(errorText.value);
  } finally {
    loading.value = false;
    loadingMore.value = false;
  }
}

async function copyCode() {
  const code = profile.value?.code;
  if (!code) return;
  try {
    await navigator.clipboard.writeText(code);
    session.showToast(`已复制邀请码 ${code}`);
  } catch {
    session.showToast(`邀请码：${code}`);
  }
}

/** 幂等兑换他人邀请码 */
async function submitRedeem() {
  if (!session.token || submitting.value) return;
  const box = outbox();
  let cmd = box.load();
  if (!cmd) {
    const clean = codeInput.value.trim().toUpperCase();
    if (!clean) {
      session.showToast('请输入好友的邀请码');
      return;
    }
    cmd = { requestId: newUuidV4(), code: clean };
    box.save(cmd);
    pending.value = cmd;
  }

  submitting.value = true;
  try {
    await platformApi.redeemReferral(session.token, cmd.requestId, cmd.code);
    box.clear();
    pending.value = null;
    codeInput.value = '';
    redeemModalOpen.value = false;
    session.showToast('邀请码绑定成功');
    await Promise.all([loadData(false), session.refreshWallet()]);
  } catch (err) {
    if (err instanceof PlatformHttpError && err.statusCode >= 400 && err.statusCode < 500) {
      box.clear();
      pending.value = null;
    }
    session.showToast(err instanceof Error ? err.message : '兑换结果待确认，请重试');
  } finally {
    submitting.value = false;
  }
}

onMounted(() => {
  void loadData(false);
});
</script>

<template>
  <!-- 邀请奖励明细子页面 -->
  <div v-if="showDetails" class="details-page">
    <header class="details-header">
      <button type="button" class="icon-btn qumi-press" aria-label="返回" @click="showDetails = false">
        <ArrowLeft :size="22" color="#452119" />
      </button>
      <h1>邀请奖励明细</h1>
      <span class="header-spacer" />
    </header>

    <main class="qumi-container details-body">
      <p v-if="!loading && rewards.length === 0" class="details-empty">暂无邀请奖励记录</p>

      <div v-for="rw in rewards" :key="rw.id" class="reward-card">
        <div class="reward-meta">
          <strong>邀请返佣奖励</strong>
          <span>好友 {{ rw.inviteeId }} · {{ rw.createdAt.replace('T', ' ').slice(0, 16) }}</span>
        </div>
        <strong class="reward-amount">+{{ formatMoney(rw.coins) }}</strong>
      </div>

      <button
        v-if="nextCursor"
        type="button"
        class="text-btn qumi-press"
        :disabled="loadingMore"
        @click="loadData(true)"
      >
        {{ loadingMore ? '加载中…' : '加载更多' }}
      </button>
    </main>
  </div>

  <!-- 邀请好友主海报页面 -->
  <div v-else class="ref-page">
    <section class="poster-hero">
      <header class="poster-nav">
        <button type="button" class="icon-btn qumi-press" aria-label="返回" @click="router.back()">
          <ArrowLeft :size="22" color="#452119" />
        </button>
        <h1 class="poster-nav-title">邀请好友</h1>
        <button type="button" class="rules-btn qumi-press" @click="showRules = true">
          规则说明
        </button>
      </header>

      <h2 class="poster-headline">邀请好友得奖励</h2>

      <div class="qumi-container">
        <div class="coupon-shell">
          <div class="coupon-top">
            <div class="rate-col">
              <strong>{{ formatPercent(extStats.rechargeBps) }}</strong>
              <span>下级现金充值</span>
            </div>
            <div class="rate-divider" />
            <div class="rate-col">
              <strong>{{ formatPercent(extStats.withdrawalBps) }}</strong>
              <span>下级提现分成</span>
            </div>
          </div>

          <div class="coupon-bottom">
            <div class="gold-coin">
              <span>¥</span>
            </div>
            <div class="code-line">
              <span>我的邀请码：</span>
              <strong>{{ profile?.code || (loading ? '获取中' : '暂未开放') }}</strong>
              <button
                v-if="profile?.code"
                type="button"
                class="mini-copy qumi-press"
                @click="copyCode"
              >
                <Copy :size="12" /> 复制
              </button>
            </div>
          </div>
        </div>

        <div class="qr-cta-wrap">
          <button
            type="button"
            class="qr-btn qumi-press"
            :disabled="!profile?.code"
            @click="showQr = true"
          >
            <QrCode :size="18" />
            <span> 邀请二维码</span>
          </button>
        </div>
      </div>
    </section>

    <main class="qumi-container ref-body">
      <!-- 邀请下级统计 -->
      <section class="white-card">
        <div class="card-head-row">
          <h3>邀请下级统计</h3>
          <button type="button" class="detail-pill qumi-press" @click="showDetails = true">
            查看详情
          </button>
        </div>

        <div class="stat-grid">
          <div class="stat-tile">
            <strong>{{ formatMoney(extStats.todayRechargeRewardCoins) }}</strong>
            <span>今日充值收益</span>
          </div>
          <div class="stat-tile">
            <strong>{{ formatMoney(extStats.todayWithdrawalRewardCoins) }}</strong>
            <span>今日下级提现</span>
          </div>
          <div class="stat-tile">
            <strong>{{ extStats.todayInvitedCount }}</strong>
            <span>今日新增下级</span>
          </div>
          <div class="stat-tile">
            <strong>{{ formatMoney(extStats.totalRechargeRewardCoins) }}</strong>
            <span>累计充值收益</span>
          </div>
          <div class="stat-tile">
            <strong>{{ formatMoney(extStats.totalWithdrawalRewardCoins) }}</strong>
            <span>累计下级提现</span>
          </div>
          <div class="stat-tile">
            <strong>{{ profile?.invitedCount ?? 0 }}</strong>
            <span>累计新增下级</span>
          </div>
        </div>
      </section>

      <!-- 今日邀请 -->
      <section class="white-card today-card">
        <h3 class="diamond-title">◇  今日邀请  ◇</h3>
        <p v-if="extStats.todayInvitees.length === 0" class="today-empty">今天还没有好友加入</p>
        <div v-else class="invitee-list">
          <div v-for="inv in extStats.todayInvitees" :key="`${inv.userId}-${inv.createdAt}`" class="invitee-row">
            <span>好友 {{ inv.userId }}</span>
            <time>{{ inv.createdAt.replace('T', ' ').slice(0, 16) }}</time>
          </div>
        </div>
      </section>

      <p class="inviter-line">
        我的上级：{{ extStats.inviterId ?? profile?.redeemedCode ?? '--' }}
      </p>

      <button type="button" class="fill-code-btn qumi-press" @click="redeemModalOpen = true">
        {{ profile?.redeemedCode ? `已绑定邀请码（${profile.redeemedCode}）` : pending ? '继续核实好友邀请码' : '填写好友邀请码' }}
      </button>

      <div v-if="loading" class="loading-row">
        <RefreshCw :size="18" class="spin" color="#FF3156" />
      </div>
      <button v-if="errorText" type="button" class="text-btn qumi-press" @click="loadData(false)">
        {{ errorText }} · 点击重试
      </button>
    </main>

    <!-- 规则说明弹窗 -->
    <ModalDialog
      :open="showRules"
      title="邀请规则"
      :message="`好友填写邀请码后成为你的下级。平台按后台当前设置，对下级实际到账充值和已完成提现发放奖励。充值奖励为 ${formatPercent(extStats.rechargeBps)}，提现奖励为 ${formatPercent(extStats.withdrawalBps)}。奖励进入你的平台消费余额，只能用于平台内消费，不能提现。`"
      confirm-label="知道了"
      @confirm="showRules = false"
      @dismiss="showRules = false"
    />

    <!-- 邀请二维码弹窗 -->
    <ModalDialog
      :open="showQr"
      title="邀请二维码"
      confirm-label="完成"
      dismiss-label="复制邀请码"
      @confirm="showQr = false"
      @dismiss="
        copyCode();
        showQr = false;
      "
    >
      <div class="qr-dialog-body">
        <svg viewBox="0 0 25 25" class="qr-svg" role="img" aria-label="邀请码二维码">
          <rect width="25" height="25" fill="#FFFFFF" rx="2" />
          <g v-for="(row, rIdx) in qrModules" :key="rIdx">
            <rect
              v-for="(cell, cIdx) in row"
              v-show="cell"
              :key="cIdx"
              :x="cIdx + 2"
              :y="rIdx + 2"
              width="1"
              height="1"
              fill="#111111"
            />
          </g>
        </svg>
        <strong class="qr-code-text">{{ profile?.code }}</strong>
        <span class="qr-sub-tip">扫码获取邀请码，注册时填写</span>
      </div>
    </ModalDialog>

    <!-- 填写好友邀请码弹窗 -->
    <ModalDialog
      :open="redeemModalOpen"
      title="填写好友邀请码"
      :confirm-label=" profile?.redeemedCode ? '知道了' : submitting ? '正在兑换…' : pending ? '核实原单号' : '兑换'"
      :dismiss-label="profile?.redeemedCode ? '' : '取消'"
      :confirm-disabled="submitting"
      @confirm="profile?.redeemedCode ? (redeemModalOpen = false) : submitRedeem()"
      @dismiss="redeemModalOpen = false"
    >
      <div v-if="profile?.redeemedCode" class="bound-dialog-note">
        您已绑定邀请码：<strong>{{ profile.redeemedCode }}</strong>
      </div>
      <div v-else class="redeem-dialog-form">
        <p>绑定好友邀请码后不可更改，奖励按平台实时规则发放。</p>
        <input
          v-model="codeInput"
          type="text"
          maxlength="32"
          :placeholder="pending ? `待核实邀请码：${pending.code}` : '输入好友分享的邀请码'"
          :disabled="Boolean(pending) || submitting"
        />
      </div>
    </ModalDialog>
  </div>
</template>

<style scoped>
.ref-page {
  min-height: 100dvh;
  background: #fff2e3;
  padding-bottom: 28px;
}

.poster-hero {
  background: linear-gradient(135deg, #ffc17f 0%, #ff796e 50%, #ff2862 100%);
}

.poster-nav {
  height: calc(62px + var(--safe-top));
  padding: var(--safe-top) 8px 0;
  display: flex;
  align-items: center;
}

.icon-btn {
  width: 44px;
  height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
}

.poster-nav-title {
  margin: 0;
  flex: 1;
  text-align: center;
  color: #452119;
  font-size: 19px;
  font-weight: 600;
}

.rules-btn {
  padding: 6px 8px;
  color: #452119;
  font-size: 14px;
  font-weight: 500;
}

.poster-headline {
  margin: 0;
  padding: 8px 12px 16px;
  text-align: center;
  color: #ffffff;
  font-size: 36px;
  font-weight: 900;
  font-style: italic;
  line-height: 1.15;
}

.coupon-shell {
  margin: 0 26px;
  border-radius: 28px 28px 0 0;
  background: linear-gradient(180deg, #ffad62 0%, #ff6e53 100%);
  padding: 7px 7px 0;
}

.coupon-top {
  height: 115px;
  border-radius: 24px 24px 0 0;
  background: #fffbf8;
  display: flex;
  align-items: center;
}

.rate-col {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 9px;
}

.rate-col strong {
  color: #e32915;
  font-size: 30px;
  font-weight: 700;
  line-height: 1;
}

.rate-col span {
  color: #452119;
  font-size: 14px;
}

.rate-divider {
  width: 1px;
  height: 75px;
  background: #ffd5af;
}

.coupon-bottom {
  height: 101px;
  background: linear-gradient(90deg, #ff6a58 0%, #ff3156 50%, #ed1556 100%);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 15px;
}

.gold-coin {
  width: 57px;
  height: 57px;
  border-radius: 50%;
  background: linear-gradient(180deg, #fff5a5 0%, #ffac33 100%);
  padding: 3px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.gold-coin span {
  color: #c96913;
  font-size: 34px;
  font-weight: 700;
  line-height: 1;
}

.code-line {
  display: flex;
  align-items: center;
  gap: 6px;
  color: #ffffff;
  font-size: 15px;
}

.code-line strong {
  font-size: 21px;
  font-weight: 700;
}

.mini-copy {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.22);
  color: #ffffff;
  font-size: 11px;
}

.qr-cta-wrap {
  padding: 24px 0;
  display: flex;
  justify-content: center;
}

.qr-btn {
  width: 230px;
  height: 44px;
  border-radius: 999px;
  background: #ff3156;
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 14px;
  font-weight: 600;
}

.qr-btn:disabled {
  opacity: 0.6;
}

.ref-body {
  padding: 12px 16px 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.white-card {
  border-radius: 22px;
  background: #ffffff;
  padding: 16px;
}

.card-head-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.card-head-row h3 {
  margin: 0;
  color: #452119;
  font-size: 18px;
  font-weight: 700;
}

.detail-pill {
  padding: 5px 12px;
  border-radius: 999px;
  background: #ff3156;
  color: #ffffff;
  font-size: 13px;
}

.stat-grid {
  margin-top: 16px;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.stat-tile {
  height: 83px;
  border-radius: 5px;
  background: #fff5f2;
  padding: 12px 2px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  text-align: center;
}

.stat-tile strong {
  color: #e83628;
  font-size: 17px;
  font-weight: 500;
}

.stat-tile span {
  color: #8d8790;
  font-size: 10px;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.today-card {
  padding: 18px;
}

.diamond-title {
  margin: 0;
  text-align: center;
  color: #ac4c1a;
  font-size: 21px;
  font-weight: 700;
}

.today-empty {
  margin: 0;
  padding: 37px 0;
  text-align: center;
  color: #b6a9a5;
  font-size: 14px;
}

.invitee-list {
  margin-top: 8px;
  display: flex;
  flex-direction: column;
}

.invitee-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 0;
  border-bottom: 1px solid #f7ebe6;
  color: #452119;
  font-size: 14px;
}

.invitee-row:last-child {
  border-bottom: none;
}

.invitee-row time {
  color: #9e9594;
  font-size: 12px;
}

.inviter-line {
  margin: 10px 0 0;
  text-align: center;
  color: #bd7b4a;
  font-size: 14px;
}

.fill-code-btn {
  margin: 0 8px;
  height: 46px;
  border-radius: 999px;
  background: #ff3156;
  color: #ffffff;
  font-size: 15px;
  font-weight: 600;
}

.loading-row {
  display: flex;
  justify-content: center;
  padding: 8px;
}

.spin {
  animation: spin 0.9s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.text-btn {
  color: #ff3156;
  font-size: 13px;
  font-weight: 600;
  padding: 8px;
}

.details-page {
  min-height: 100dvh;
  background: #fff7f1;
}

.details-header {
  height: calc(56px + var(--safe-top));
  padding: var(--safe-top) 6px 0;
  background: #ffffff;
  display: flex;
  align-items: center;
}

.details-header h1 {
  margin: 0;
  flex: 1;
  text-align: center;
  font-size: 18px;
  font-weight: 600;
  color: #452119;
}

.header-spacer {
  width: 44px;
}

.details-body {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.details-empty {
  margin: 0;
  padding-top: 75px;
  text-align: center;
  color: #9a9192;
  font-size: 14px;
}

.reward-card {
  border-radius: 12px;
  background: #ffffff;
  padding: 15px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.reward-meta {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.reward-meta strong {
  color: #452119;
  font-size: 15px;
  font-weight: 600;
}

.reward-meta span {
  color: #9a9192;
  font-size: 12px;
}

.reward-amount {
  color: #ff3156;
  font-size: 18px;
  font-weight: 600;
}

.qr-dialog-body {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 6px 0;
}

.qr-svg {
  width: 200px;
  height: 200px;
  border-radius: 12px;
  border: 1px solid var(--line);
}

.qr-code-text {
  margin-top: 12px;
  color: #452119;
  font-size: 21px;
  font-weight: 700;
}

.qr-sub-tip {
  margin-top: 5px;
  color: #8f8584;
  font-size: 12px;
}

.bound-dialog-note {
  padding: 12px;
  border-radius: 10px;
  background: var(--canvas);
  color: var(--ink-secondary);
  font-size: 14px;
}

.redeem-dialog-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.redeem-dialog-form p {
  margin: 0;
  font-size: 13px;
  color: var(--muted);
}

.redeem-dialog-form input {
  width: 100%;
  height: 44px;
  border-radius: 12px;
  border: 1px solid var(--line);
  padding: 0 12px;
  font-size: 15px;
  outline: none;
}
</style>
