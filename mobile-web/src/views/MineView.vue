<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  BadgeCheck,
  Bookmark,
  ChevronRight,
  Copy,
  Download,
  FileText,
  Headphones,
  Heart,
  LogOut,
  Settings,
} from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import GiftHistorySheet from '@/components/GiftHistorySheet.vue';
import MineServicesPanel from '@/components/MineServicesPanel.vue';
import ModalDialog from '@/components/ModalDialog.vue';
import SupportQrDialog from '@/components/SupportQrDialog.vue';
import UserAvatar from '@/components/UserAvatar.vue';
import MainTabLayout from '@/layouts/MainTabLayout.vue';
import { useSessionStore } from '@/stores/session';
import type { CreatorMoneyRules } from '@/types/platform';
import { formatCreatorRmb } from '@/utils/money';

const router = useRouter();
const session = useSessionStore();

const giftHistoryOpen = ref(false);
const supportDialogOpen = ref(false);
const creatorGateOpen = ref(false);
const logoutConfirmOpen = ref(false);
const loggingOut = ref(false);

// 主播认证与可提现状态（用于对齐 Android「钱包」卡片门禁）
const creatorStatus = ref<string>('NONE');
const withdrawableDiamonds = ref<number | null>(null);
const moneyRules = ref<CreatorMoneyRules | null>(null);

// 判断是否运行在独立全屏 WebClip / PWA 模式
const isStandalone = computed(() => {
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    Boolean(nav.standalone) ||
    window.matchMedia('(display-mode: standalone)').matches
  );
});

// 对齐 Android qumiLevelBadge(1..6) 勋章资源映射
const levelBadgeAsset = computed(() => {
  const lv = Math.min(6, Math.max(1, session.level?.viewerLevel ?? 1));
  const badges: Record<number, string> = {
    1: '/assets/qumi_noble_knight.png',
    2: '/assets/qumi_noble_viscount.png',
    3: '/assets/qumi_noble_marquis.png',
    4: '/assets/qumi_noble_earl.png',
    5: '/assets/qumi_noble_duke.png',
    6: '/assets/qumi_noble_king.png',
  };
  return badges[lv] || '/assets/qumi_noble_knight.png';
});

const isFemale = computed(() => session.profile?.gender === 'FEMALE');
const isMale = computed(() => session.profile?.gender === 'MALE');

const ageBadgeText = computed(() => {
  const a = session.profile?.age;
  return a ? `${a}岁` : '设置年龄';
});

const creatorWalletText = computed(() => {
  if (creatorStatus.value === 'APPROVED') {
    if (withdrawableDiamonds.value !== null && moneyRules.value) {
      return formatCreatorRmb(withdrawableDiamonds.value, moneyRules.value);
    }
    if (withdrawableDiamonds.value !== null) {
      return `${withdrawableDiamonds.value} 钻`;
    }
    return '查看收益';
  }
  if (creatorStatus.value === 'PENDING') {
    return '审核中';
  }
  return '主播收益';
});

// Android 端 4 宫格核心快捷入口
const primaryShortcuts = [
  {
    label: '主播后台',
    icon: '/assets/qumi_mine_shortcut_business.png',
    badge: '看收益',
    path: '/mine/creator',
  },
  {
    label: '贵族中心',
    icon: '/assets/qumi_mine_shortcut_noble.png',
    badge: '去开通',
    path: '/mine/nobles',
  },
  {
    label: '邀请好友',
    icon: '/assets/qumi_mine_shortcut_referral.png',
    badge: '有奖励',
    path: '/mine/referral',
  },
  {
    label: '我的等级',
    icon: '/assets/qumi_mine_shortcut_level.png',
    badge: '',
    path: '/mine/level',
  },
] as const;

/** 复制当前用户现场号 */
async function copyPublicId() {
  const idStr = String(session.user?.publicId || session.user?.id || '');
  if (!idStr) return;
  try {
    await navigator.clipboard.writeText(idStr);
    session.showToast(`已复制现场号：${idStr}`);
  } catch {
    session.showToast(`现场号：${idStr}`);
  }
}

/** 打开个人主页 */
function openPersonalHome() {
  if (session.user?.id) {
    void router.push(`/user/${session.user.id}`);
  } else {
    void router.push('/mine/profile');
  }
}

/** 点击「钱包」卡片时校验主播认证状态，对齐 Android 端弹窗门禁 */
function handleCreatorWalletClick() {
  if (creatorStatus.value === 'APPROVED') {
    void router.push('/mine/creator');
  } else {
    creatorGateOpen.value = true;
  }
}

/** 静默加载主播认证状态与可提现额度 */
async function loadCreatorStatus() {
  if (!session.token) return;
  try {
    const apps = await platformApi.creatorApplications(session.token);
    const approved = apps.find((a) => a.status === 'APPROVED');
    const latest = approved || apps[0];
    creatorStatus.value = latest ? latest.status : 'NONE';
    if (creatorStatus.value === 'APPROVED') {
      const [wd, rules] = await Promise.all([
        platformApi.creatorWithdrawable(session.token).catch(() => null),
        platformApi.financeRules(session.token).catch(() => null),
      ]);
      withdrawableDiamonds.value = wd;
      moneyRules.value = rules;
    }
  } catch {
    creatorStatus.value = 'NONE';
  }
}

/** 退出登录并返回登录页 */
async function handleLogout() {
  if (loggingOut.value) return;
  loggingOut.value = true;
  try {
    await session.logout(true);
    logoutConfirmOpen.value = false;
    await router.replace('/login');
  } finally {
    loggingOut.value = false;
  }
}

onMounted(() => {
  void session.hydrateAccount();
  void loadCreatorStatus();
});
</script>

<template>
  <MainTabLayout>
    <div class="mine-page">
      <!-- 顶部 210dp 极光渐变背景与个人信息主卡 -->
      <section class="aurora-backdrop">
        <div class="qumi-container header-wrap">
          <div class="qumi-card profile-card">
            <div class="profile-top">
              <div class="avatar-click" @click="router.push('/mine/profile')">
                <UserAvatar
                  :avatar="session.user?.avatar"
                  :name="session.user?.username || '用户'"
                  :size="64"
                />
              </div>

              <div class="profile-meta">
                <div class="name-row">
                  <h1 class="username">{{ session.user?.username || '现场用户' }}</h1>
                  <span
                    v-if="isMale || isFemale"
                    class="gender-pill"
                    :class="{ female: isFemale }"
                  >
                    {{ isFemale ? '♀' : '♂' }}
                  </span>
                  <button
                    type="button"
                    class="age-pill qumi-press"
                    @click="router.push('/mine/profile')"
                  >
                    {{ ageBadgeText }}
                  </button>
                  <img :src="levelBadgeAsset" alt="等级" class="level-badge-img" />
                </div>

                <div class="id-row">
                  <span class="id-label">
                    现场号：{{ session.user?.publicId || session.user?.id || '--' }}
                  </span>
                  <button type="button" class="copy-pill qumi-press" @click="copyPublicId">
                    <Copy :size="11" />
                    <span>复制</span>
                  </button>
                  <span v-if="session.canManageOperations" class="ops-pill">运营</span>
                </div>
              </div>

              <button
                type="button"
                class="home-pill qumi-press"
                @click="openPersonalHome"
              >
                <span>个人主页</span>
                <ChevronRight :size="14" />
              </button>
            </div>

            <div class="card-divider" />

            <!-- 2列 关注 / 粉丝 统计栏 -->
            <div class="stats-2col">
              <button
                type="button"
                class="stat-col qumi-press"
                @click="router.push('/mine/relations?tab=following')"
              >
                <strong>{{ session.relationCounts?.following ?? 0 }}</strong>
                <span>关注</span>
              </button>
              <div class="stat-vline" />
              <button
                type="button"
                class="stat-col qumi-press"
                @click="router.push('/mine/relations?tab=followers')"
              >
                <strong>{{ session.relationCounts?.followers ?? 0 }}</strong>
                <span>粉丝</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <div class="qumi-container mine-body">
        <!-- 54dp 荣耀贵族暗金横幅 -->
        <section
          class="noble-bar qumi-press"
          @click="router.push('/mine/nobles')"
        >
          <div class="noble-left">
            <img
              src="/assets/qumi_mine_noble_badge.png"
              alt="荣耀贵族"
              class="noble-badge-icon"
            />
            <div class="noble-texts">
              <strong>荣耀贵族</strong>
              <span>开通即享尊享特权</span>
            </div>
          </div>
          <span class="noble-cta">立即开通</span>
        </section>

        <!-- 2列 80dp 余额 & 钱包 卡片 (QumiBalanceCard) -->
        <section class="balance-grid">
          <div
            class="balance-card coins-card qumi-press"
            @click="router.push('/mine/wallet')"
          >
            <div class="bcard-top">
              <span class="bcard-title">余额</span>
              <button
                type="button"
                class="bcard-pill pink"
                @click.stop="router.push('/mine/bills')"
              >
                明细 ›
              </button>
            </div>
            <div class="bcard-val">
              <strong>{{ session.wallet?.balance ?? '--' }}</strong>
              <span>金币</span>
            </div>
          </div>

          <div
            class="balance-card wallet-card qumi-press"
            @click="handleCreatorWalletClick"
          >
            <div class="bcard-top">
              <span class="bcard-title">钱包</span>
              <span class="bcard-pill amber">查看 ›</span>
            </div>
            <div class="bcard-val">
              <strong>{{ creatorWalletText }}</strong>
              <span v-if="creatorStatus !== 'APPROVED'">认证后提现</span>
            </div>
          </div>
        </section>

        <!-- 4列快捷入口卡片 (QumiShortcut) -->
        <section class="qumi-card shortcut-card">
          <div class="shortcut-grid">
            <button
              v-for="item in primaryShortcuts"
              :key="item.path"
              type="button"
              class="shortcut-item qumi-press"
              @click="router.push(item.path)"
            >
              <div class="shortcut-icon-wrap">
                <img :src="item.icon" :alt="item.label" class="shortcut-img" />
                <span v-if="item.badge" class="shortcut-badge">{{ item.badge }}</span>
              </div>
              <span class="shortcut-label">{{ item.label }}</span>
            </button>
          </div>
        </section>

        <!-- 非桌面独立模式时展示 iOS 安装引导横幅 -->
        <section
          v-if="!isStandalone"
          class="install-banner qumi-card qumi-press"
          @click="router.push('/install')"
        >
          <div class="banner-left">
            <Download :size="18" color="#7044D8" />
            <div>
              <strong>添加到主屏幕 / iOS 免签描述文件</strong>
              <p>安装后可全屏运行，无需地址栏干扰</p>
            </div>
          </div>
          <ChevronRight :size="18" class="arrow" />
        </section>

        <!-- Android 主菜单卡片 (MineMenuRow) -->
        <section class="qumi-card menu-group">
          <button
            type="button"
            class="menu-row qumi-press"
            @click="router.push('/mine/posts')"
          >
            <span class="menu-icon violet"><FileText :size="18" /></span>
            <span class="menu-text">我的发布</span>
            <ChevronRight :size="18" class="arrow" />
          </button>

          <button
            type="button"
            class="menu-row qumi-press"
            @click="router.push('/mine/saved?tab=liked_post')"
          >
            <span class="menu-icon rose"><Heart :size="18" /></span>
            <span class="menu-text">我的点赞</span>
            <ChevronRight :size="18" class="arrow" />
          </button>

          <button
            type="button"
            class="menu-row qumi-press"
            @click="router.push('/mine/saved?tab=favorite_video')"
          >
            <span class="menu-icon amber"><Bookmark :size="18" /></span>
            <span class="menu-text">我的收藏</span>
            <ChevronRight :size="18" class="arrow" />
          </button>

          <button
            type="button"
            class="menu-row qumi-press"
            @click="router.push('/mine/identity')"
          >
            <span class="menu-icon teal"><BadgeCheck :size="18" /></span>
            <span class="menu-text">认证中心</span>
            <ChevronRight :size="18" class="arrow" />
          </button>

          <button
            type="button"
            class="menu-row qumi-press"
            @click="supportDialogOpen = true"
          >
            <span class="menu-icon violet"><Headphones :size="18" /></span>
            <span class="menu-text">客服</span>
            <ChevronRight :size="18" class="arrow" />
          </button>

          <button
            type="button"
            class="menu-row qumi-press"
            @click="router.push('/mine/settings')"
          >
            <span class="menu-icon slate"><Settings :size="18" /></span>
            <span class="menu-text">设置</span>
            <ChevronRight :size="18" class="arrow" />
          </button>
        </section>

        <!-- 扩展服务与全量 H5 业务入口面板 -->
        <MineServicesPanel @open-gifts="giftHistoryOpen = true" />

        <button
          type="button"
          class="logout-btn qumi-card qumi-press"
          @click="logoutConfirmOpen = true"
        >
          <LogOut :size="17" />
          <span>退出当前账号</span>
        </button>
      </div>

      <GiftHistorySheet :open="giftHistoryOpen" @dismiss="giftHistoryOpen = false" />
      <SupportQrDialog
        :open="supportDialogOpen"
        kind="support"
        @dismiss="supportDialogOpen = false"
      />

      <!-- 主播钱包门禁提示弹窗 -->
      <ModalDialog
        :open="creatorGateOpen"
        title="主播钱包"
        :message="
          creatorStatus === 'PENDING'
            ? '您的主播认证申请正在审核中，通过后即可查看钱包收益并申请提现。'
            : '完成主播认证后即可开启直播、查看礼物收益并申请提现。是否前往主播中心？'
        "
        :confirm-label="creatorStatus === 'PENDING' ? '查看进度' : '去认证为主播'"
        dismiss-label="稍后再说"
        @confirm="
          creatorGateOpen = false;
          router.push('/mine/creator');
        "
        @dismiss="creatorGateOpen = false"
      />

      <ModalDialog
        :open="logoutConfirmOpen"
        title="退出登录"
        message="确认退出当前登录账号并返回登录页吗？"
        confirm-label="确认退出"
        dismiss-label="取消"
        :confirm-disabled="loggingOut"
        destructive
        @confirm="handleLogout"
        @dismiss="logoutConfirmOpen = false"
      />
    </div>
  </MainTabLayout>
</template>

<style scoped>
.mine-page {
  min-height: 100%;
  background: var(--canvas);
  padding-bottom: 24px;
}

.aurora-backdrop {
  background: linear-gradient(180deg, #e5deff 0%, #dcebff 58%, #f5f6f8 100%);
  padding: calc(var(--safe-top) + 14px) 16px 12px;
}

.header-wrap {
  width: 100%;
}

.profile-card {
  border-radius: 18px;
  padding: 16px;
  background: #ffffff;
  box-shadow: 0 8px 24px rgba(17, 24, 39, 0.05);
}

.profile-top {
  display: flex;
  align-items: center;
  gap: 12px;
}

.avatar-click {
  cursor: pointer;
  flex-shrink: 0;
}

.profile-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.name-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.username {
  margin: 0;
  font-size: 19px;
  font-weight: 700;
  color: var(--ink);
  max-width: 150px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gender-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 999px;
  background: rgba(65, 151, 243, 0.14);
  color: #4197f3;
  font-size: 12px;
  font-weight: 700;
}

.gender-pill.female {
  background: rgba(242, 120, 172, 0.15);
  color: #f278ac;
}

.age-pill {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 11px;
  font-weight: 600;
}

.level-badge-img {
  height: 20px;
  width: auto;
  object-fit: contain;
}

.id-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.id-label {
  font-size: 12px;
  color: var(--muted);
}

.copy-pill {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 11px;
  font-weight: 600;
}

.ops-pill {
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--teal-soft);
  color: var(--teal);
  font-size: 10px;
  font-weight: 700;
}

.home-pill {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 6px 10px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 12px;
  font-weight: 600;
  flex-shrink: 0;
}

.card-divider {
  height: 1px;
  background: var(--line);
  margin: 14px 0 10px;
}

.stats-2col {
  display: flex;
  align-items: center;
}

.stat-col {
  flex: 1;
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 6px;
  padding: 4px 0;
}

.stat-col strong {
  font-size: 18px;
  font-weight: 700;
  color: var(--ink);
}

.stat-col span {
  font-size: 12px;
  color: var(--muted);
}

.stat-vline {
  width: 1px;
  height: 20px;
  background: var(--line);
}

.mine-body {
  padding: 0 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.noble-bar {
  height: 54px;
  border-radius: 14px;
  padding: 0 14px;
  background: linear-gradient(90deg, #34343b 0%, #1f1f25 100%);
  display: flex;
  align-items: center;
  justify-content: space-between;
  cursor: pointer;
  box-shadow: 0 6px 16px rgba(31, 31, 37, 0.14);
}

.noble-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.noble-badge-icon {
  width: 30px;
  height: 30px;
  object-fit: contain;
}

.noble-texts {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.noble-texts strong {
  font-size: 14px;
  font-weight: 700;
  color: #f4d5a9;
}

.noble-texts span {
  font-size: 12px;
  color: #e4e0d9;
}

.noble-cta {
  padding: 5px 12px;
  border-radius: 999px;
  background: #f5dbb9;
  color: #6c533b;
  font-size: 12px;
  font-weight: 700;
}

.balance-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.balance-card {
  min-height: 80px;
  border-radius: 16px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  cursor: pointer;
}

.coins-card {
  background: #ffe9ec;
  border: 1px solid rgba(228, 92, 133, 0.16);
}

.wallet-card {
  background: #fff9e7;
  border: 1px solid rgba(242, 167, 56, 0.2);
}

.bcard-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.bcard-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--ink-secondary);
}

.bcard-pill {
  font-size: 12px;
  font-weight: 700;
}

.bcard-pill.pink {
  color: #e45c85;
}

.bcard-pill.amber {
  color: #f2a738;
}

.bcard-val {
  display: flex;
  align-items: baseline;
  gap: 5px;
  margin-top: 6px;
}

.bcard-val strong {
  font-size: 19px;
  font-weight: 700;
  color: var(--ink);
}

.bcard-val span {
  font-size: 11px;
  color: var(--muted);
}

.shortcut-card {
  padding: 14px 8px;
}

.shortcut-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
}

.shortcut-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 4px 2px;
}

.shortcut-icon-wrap {
  position: relative;
  width: 44px;
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.shortcut-img {
  width: 40px;
  height: 40px;
  object-fit: contain;
}

.shortcut-badge {
  position: absolute;
  top: -3px;
  right: -12px;
  padding: 1px 5px;
  border-radius: 999px;
  background: var(--live);
  color: #ffffff;
  font-size: 9px;
  font-weight: 700;
  line-height: 1.3;
  white-space: nowrap;
  box-shadow: 0 2px 6px rgba(233, 71, 85, 0.3);
}

.shortcut-label {
  font-size: 12px;
  font-weight: 500;
  color: var(--ink);
}

.install-banner {
  padding: 12px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  cursor: pointer;
  border: 1px solid rgba(112, 68, 216, 0.2);
}

.banner-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.banner-left strong {
  display: block;
  font-size: 13px;
  color: var(--ink);
}

.banner-left p {
  margin: 2px 0 0;
  font-size: 11px;
  color: var(--muted);
}

.menu-group {
  overflow: hidden;
}

.menu-row {
  width: 100%;
  padding: 14px 15px;
  display: flex;
  align-items: center;
  gap: 12px;
  border-bottom: 1px solid var(--line);
  text-align: left;
}

.menu-row:last-child {
  border-bottom: none;
}

.menu-icon {
  width: 30px;
  height: 30px;
  border-radius: 9px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.menu-icon.violet {
  background: var(--accent-soft);
  color: var(--accent);
}

.menu-icon.rose {
  background: var(--live-soft);
  color: var(--live);
}

.menu-icon.amber {
  background: var(--gold-soft);
  color: var(--gold);
}

.menu-icon.teal {
  background: var(--teal-soft);
  color: var(--teal);
}

.menu-icon.slate {
  background: var(--raised);
  color: var(--ink-secondary);
}

.menu-text {
  flex: 1;
  font-size: 14px;
  font-weight: 500;
  color: var(--ink);
}

.arrow {
  color: var(--subtle);
}

.logout-btn {
  height: 48px;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 600;
  color: var(--live);
}
</style>
