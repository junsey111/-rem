<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowLeft, HelpCircle } from 'lucide-vue-next';
import { PlatformHttpError, newUuidV4 } from '@/api/client';
import { platformApi } from '@/api/platform';
import ModalDialog from '@/components/ModalDialog.vue';
import SupportQrDialog from '@/components/SupportQrDialog.vue';
import { LocalOutbox } from '@/services/outbox';
import { useSessionStore } from '@/stores/session';
import type { NobleLevelItem, NobleMembershipInfo } from '@/types/platform';

interface PendingNobleBuy {
  requestId: string;
  level: number;
}

interface NobleTierSpec {
  level: number;
  name: string;
  badge: string;
  privilegeCount: number;
  cardStart: string;
  cardEnd: string;
  cardInk: string;
  condition: string;
  detail: string;
  privilegeIds: number[] | null;
}

interface NoblePrivilegeSpec {
  title: string;
  desc: string;
  icon: string;
}

/** 对齐 Android QumiNobleScreen 的 6 档爵位配置与渐变色 */
const baseNobleTiers: NobleTierSpec[] = [
  {
    level: 1,
    name: '骑士',
    badge: '/assets/qumi_noble_knight.png',
    privilegeCount: 5,
    cardStart: '#E5F4FF',
    cardEnd: '#ACD8E8',
    cardInk: '#3B7381',
    condition: '98元 / 有效期30天',
    detail: '开通骑士贵族立享专属特权',
    privilegeIds: null,
  },
  {
    level: 2,
    name: '子爵',
    badge: '/assets/qumi_noble_viscount.png',
    privilegeCount: 7,
    cardStart: '#F1F8FF',
    cardEnd: '#B6DFFF',
    cardInk: '#3C7282',
    condition: '398元 / 有效期30天',
    detail: '开通子爵贵族立享专属特权',
    privilegeIds: null,
  },
  {
    level: 3,
    name: '侯爵',
    badge: '/assets/qumi_noble_marquis.png',
    privilegeCount: 10,
    cardStart: '#FFE9B6',
    cardEnd: '#FFD481',
    cardInk: '#966A35',
    condition: '998元 / 有效期30天',
    detail: '开通侯爵贵族立享专属特权',
    privilegeIds: null,
  },
  {
    level: 4,
    name: '伯爵',
    badge: '/assets/qumi_noble_earl.png',
    privilegeCount: 13,
    cardStart: '#FFD7C5',
    cardEnd: '#FBB27F',
    cardInk: '#9A562C',
    condition: '2888元 / 有效期30天',
    detail: '开通伯爵贵族立享专属特权',
    privilegeIds: null,
  },
  {
    level: 5,
    name: '公爵',
    badge: '/assets/qumi_noble_duke.png',
    privilegeCount: 14,
    cardStart: '#FFD5D8',
    cardEnd: '#F7ABB3',
    cardInk: '#C45368',
    condition: '11.7–12.7 充值2万元获得公爵30天',
    detail: '达成条件后联系客服核对开通',
    privilegeIds: null,
  },
  {
    level: 6,
    name: '国王',
    badge: '/assets/qumi_noble_king.png',
    privilegeCount: 15,
    cardStart: '#FFEAB8',
    cardEnd: '#FFD17A',
    cardInk: '#9B7031',
    condition: '11.7–12.7 充值5万元获得国王30天',
    detail: '达成条件后联系客服核对开通',
    privilegeIds: null,
  },
];

/** 对齐 Android QumiNobleScreen 的 15 项特权图标与文案 */
const defaultPrivileges: NoblePrivilegeSpec[] = [
  { title: '贵族勋章', desc: '尊贵身份象征', icon: '/assets/qumi_noble_perk_01.png' },
  { title: '开通/续费广播', desc: '进房间通知', icon: '/assets/qumi_noble_perk_02.png' },
  { title: '贵族名片', desc: '专属贵族礼物', icon: '/assets/qumi_noble_perk_03.png' },
  { title: '入场特效', desc: '直播间、聊天室特效', icon: '/assets/qumi_noble_perk_04.png' },
  { title: '贵宾席', desc: '优先展示', icon: '/assets/qumi_noble_perk_05.png' },
  { title: '专属头饰', desc: '彰显与众不同', icon: '/assets/qumi_noble_perk_06.png' },
  { title: '开通特效', desc: '贵族等级特效', icon: '/assets/qumi_noble_perk_07.png' },
  { title: '贵族礼物', desc: '可赠送贵族礼物', icon: '/assets/qumi_noble_perk_08.png' },
  { title: '升级加速', desc: '送礼经验值+12%', icon: '/assets/qumi_noble_perk_09.png' },
  { title: '贵族弹幕', desc: '专属弹幕样式', icon: '/assets/qumi_noble_perk_10.png' },
  { title: '发言气泡', desc: '专属发言气泡', icon: '/assets/qumi_noble_perk_11.png' },
  { title: '豪华座驾', desc: '专属豪华座驾', icon: '/assets/qumi_noble_perk_12.png' },
  { title: '榜单隐身', desc: '可设置榜单隐身', icon: '/assets/qumi_noble_perk_13.png' },
  { title: '进场隐身', desc: '以神秘身份观看', icon: '/assets/qumi_noble_perk_14.png' },
  { title: '防踢功能', desc: '直播间防踢', icon: '/assets/qumi_noble_perk_15.png' },
];

const router = useRouter();
const session = useSessionStore();

const loading = ref(true);
const buying = ref(false);
const levels = ref<NobleLevelItem[]>([]);
const membership = ref<NobleMembershipInfo | null>(null);
const selectedIndex = ref(0);
const confirmOpen = ref(false);
const helpOpen = ref(false);
const supportQrOpen = ref(false);
const pending = ref<PendingNobleBuy | null>(null);
const tierSpecs = ref<NobleTierSpec[]>(baseNobleTiers);
const privilegeTexts = ref<NoblePrivilegeSpec[]>(defaultPrivileges);

/** 当前选中的视觉档位（始终保证 6 档完整展示） */
const activeSpec = computed<NobleTierSpec>(() => tierSpecs.value[selectedIndex.value] ?? baseNobleTiers[0]!);

/** 匹配后端实际开启金币直购的等级项（若存在则支持幂等金币购买） */
const currentTier = computed<NobleLevelItem | null>(() => {
  const spec = activeSpec.value;
  return (
    levels.value.find((item) => item.level === spec.level || item.name === spec.name) ?? null
  );
});

const tierPrivilegesCount = computed(() => {
  const spec = activeSpec.value;
  if (spec.privilegeIds && spec.privilegeIds.length > 0) {
    return spec.privilegeIds.length;
  }
  return spec.privilegeCount;
});

function isPrivilegeAvailable(idx: number): boolean {
  const spec = activeSpec.value;
  if (spec.privilegeIds && spec.privilegeIds.length > 0) {
    return spec.privilegeIds.includes(idx + 1);
  }
  return idx < spec.privilegeCount;
}

function outbox() {
  return new LocalOutbox<PendingNobleBuy>('noble_purchase', session.user?.id || 0);
}

async function loadData() {
  loading.value = true;
  pending.value = outbox().load();
  try {
    const [lvlRows, myRes, contentRes] = await Promise.all([
      platformApi.nobleLevels().catch(() => [] as NobleLevelItem[]),
      session.token ? platformApi.myNoble(session.token).catch(() => null) : Promise.resolve(null),
      platformApi.platformContent('noble').catch(() => null),
    ]);
    levels.value = lvlRows.filter((l) => l.enabled);
    membership.value = myRes;

    if (contentRes?.value && Array.isArray(contentRes.value.tiers)) {
      const rawTiers = contentRes.value.tiers as Array<Record<string, unknown>>;
      tierSpecs.value = baseNobleTiers.map((item, idx) => {
        const raw = rawTiers[idx];
        if (!raw) return item;
        const rawIds = Array.isArray(raw.privilege_ids)
          ? raw.privilege_ids.map((n) => Number(n)).filter((n) => n >= 1 && n <= 15)
          : null;
        return {
          ...item,
          condition: String(raw.condition || item.condition),
          detail: String(raw.detail || item.detail),
          privilegeCount: Number(raw.privilege_count ?? item.privilegeCount) || item.privilegeCount,
          privilegeIds: rawIds && rawIds.length > 0 ? rawIds : null,
        };
      });
    }

    if (contentRes?.value && Array.isArray(contentRes.value.privileges)) {
      privilegeTexts.value = defaultPrivileges.map((item, idx) => {
        const raw = (contentRes.value?.privileges as Array<Record<string, unknown>>)[idx];
        if (!raw) return item;
        return {
          ...item,
          title: String(raw.title || item.title),
          desc: String(raw.description || item.desc),
        };
      });
    }
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '贵族中心加载失败');
  } finally {
    loading.value = false;
  }
}

async function handleOpenConfirm() {
  if (currentTier.value && session.token) {
    await confirmPurchase();
    return;
  }
  confirmOpen.value = false;
  supportQrOpen.value = true;
}

async function confirmPurchase() {
  if (!session.token || !currentTier.value || buying.value) return;
  const box = outbox();
  let cmd = box.load();
  if (!cmd || cmd.level !== currentTier.value.level) {
    cmd = { requestId: newUuidV4(), level: currentTier.value.level };
    box.save(cmd);
    pending.value = cmd;
  }
  buying.value = true;
  try {
    await platformApi.purchaseNoble(session.token, cmd.level, cmd.requestId);
    box.clear();
    pending.value = null;
    confirmOpen.value = false;
    session.showToast(`恭喜开通 ${currentTier.value.name} 贵族`);
    await Promise.all([loadData(), session.refreshWallet()]);
  } catch (err) {
    if (err instanceof PlatformHttpError && err.statusCode >= 400 && err.statusCode < 500) {
      box.clear();
      pending.value = null;
    }
    session.showToast(err instanceof Error ? err.message : '开通未能确认，请重试');
  } finally {
    buying.value = false;
  }
}

onMounted(() => {
  void loadData();
});
</script>

<template>
  <div class="noble-page">
    <header class="noble-header">
      <button type="button" class="nav-icon qumi-press" aria-label="返回" @click="router.back()">
        <ArrowLeft :size="22" color="#FFFFFF" />
      </button>
      <h1 class="nav-title">贵族中心</h1>
      <button type="button" class="nav-icon qumi-press" aria-label="贵族说明" @click="helpOpen = true">
        <HelpCircle :size="21" color="#FFFFFF" />
      </button>
    </header>

    <main class="noble-scroll">
      <div class="qumi-container noble-body">
        <!-- 顶部动态渐变贵族卡片 -->
        <section
          class="tier-banner"
          :style="{
            background: `linear-gradient(90deg, ${activeSpec.cardStart} 0%, ${activeSpec.cardEnd} 100%)`,
            color: activeSpec.cardInk,
          }"
        >
          <div class="banner-top">
            <img
              :src="session.user?.avatar || '/assets/qumi_mine_avatar.png'"
              alt=""
              class="banner-avatar"
            />
            <div class="banner-user">
              <strong>{{ session.user?.username || '现场用户' }}</strong>
              <span v-if="membership">
                已开通 {{ membership.levelInfo?.name || `Lv.${membership.level}` }}
                <template v-if="membership.expiresAt"> · 至 {{ membership.expiresAt.slice(0, 10) }}</template>
              </span>
              <span v-else>暂未开通</span>
            </div>
            <button type="button" class="banner-open-btn qumi-press" @click="confirmOpen = true">
              立即开通
            </button>
          </div>
          <p class="banner-detail">{{ currentTier?.description || activeSpec.detail }}</p>
        </section>

        <!-- 6 档贵族选项卡 -->
        <div class="tier-tabs">
          <button
            v-for="(item, idx) in tierSpecs"
            :key="item.level"
            type="button"
            class="tier-tab qumi-press"
            :class="{ active: idx === selectedIndex }"
            @click="selectedIndex = idx"
          >
            <span>{{ item.name }}</span>
            <i class="tab-bar" />
          </button>
        </div>

        <!-- 爵位大徽章 -->
        <div class="emblem-wrap">
          <img :src="activeSpec.badge" :alt="`${activeSpec.name}徽章`" class="emblem-img" />
        </div>
        <h2 class="perk-heading">{{ activeSpec.name }}专享特权</h2>
        <p class="perk-subheading">— 拥有特权 {{ tierPrivilegesCount }}/15 项 —</p>

        <!-- 3x5 特权网格 -->
        <section class="perks-grid">
          <div
            v-for="(perk, idx) in privilegeTexts"
            :key="perk.title"
            class="perk-card"
            :class="{ unlocked: isPrivilegeAvailable(idx) }"
          >
            <img :src="perk.icon" :alt="perk.title" class="perk-img" loading="lazy" />
            <strong>{{ perk.title }}</strong>
            <span>{{ perk.desc }}</span>
          </div>
        </section>
      </div>
    </main>

    <!-- 底部达成条件与开通栏 -->
    <footer class="noble-footer">
      <div class="condition-strip">
        <div class="qumi-container strip-inner">
          <strong>达成条件</strong>
          <span>  ·  {{ currentTier ? `${currentTier.priceCoins} 金币 / 有效期${currentTier.durationDays}天` : activeSpec.condition }}</span>
        </div>
      </div>
      <div class="bottom-bar">
        <div class="qumi-container bar-inner">
          <div class="bar-meta">
            <strong>{{ selectedIndex < 4 ? `${activeSpec.name}等级` : `${activeSpec.name}等级达成条件` }}</strong>
            <span>{{ currentTier ? `${currentTier.priceCoins} 金币 / 有效期${currentTier.durationDays}天（余额 ${session.wallet?.balance ?? 0} 金币）` : activeSpec.condition }}</span>
          </div>
          <button type="button" class="bar-open-btn qumi-press" :disabled="buying" @click="confirmOpen = true">
            立即开通
          </button>
        </div>
      </div>
    </footer>

    <ModalDialog
      :open="confirmOpen"
      :title="`开通${activeSpec.name}贵族`"
      :message="
        currentTier
          ? `确认花费 ${currentTier.priceCoins} 金币开通${activeSpec.name}贵族（有效期 ${currentTier.durationDays} 天）吗？如需人工核对也可联系官方客服。`
          : `达成条件：${activeSpec.condition}。请联系客服核对开通资格，平台确认后再开通相应权益。`
      "
      :confirm-label="currentTier ? (buying ? '开通中…' : '确认开通') : '联系客服'"
      dismiss-label="取消"
      :confirm-disabled="buying"
      @confirm="handleOpenConfirm"
      @dismiss="confirmOpen = false"
    />

    <ModalDialog
      :open="helpOpen"
      title="贵族说明"
      message="页面展示各等级的达成条件与权益。实际开通和权益生效由平台核对确认，当前不会自动扣除余额。"
      confirm-label="知道了"
      @confirm="helpOpen = false"
      @dismiss="helpOpen = false"
    />

    <SupportQrDialog :open="supportQrOpen" kind="support" @dismiss="supportQrOpen = false" />
  </div>
</template>

<style scoped>
.noble-page {
  min-height: 100dvh;
  background: #1c1036;
  color: #ffffff;
  display: flex;
  flex-direction: column;
}

.noble-header {
  height: calc(56px + var(--safe-top));
  padding: var(--safe-top) 4px 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.nav-icon {
  width: 48px;
  height: 48px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
}

.nav-title {
  margin: 0;
  flex: 1;
  text-align: center;
  font-size: 20px;
  font-weight: 500;
  color: #ffffff;
}

.noble-scroll {
  flex: 1;
  overflow-y: auto;
  padding-bottom: 132px;
}

.noble-body {
  padding-bottom: 16px;
}

.tier-banner {
  margin: 14px 16px 0;
  border-radius: 18px;
  padding: 15px 16px;
}

.banner-top {
  display: flex;
  align-items: center;
}

.banner-avatar {
  width: 46px;
  height: 46px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
}

.banner-user {
  flex: 1;
  min-width: 0;
  padding-left: 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.banner-user strong {
  font-size: 18px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.banner-user span {
  font-size: 13px;
}

.banner-open-btn {
  padding: 8px 16px;
  border-radius: 999px;
  background: linear-gradient(90deg, #fff4c6 0%, #f9e39d 100%);
  color: #302314;
  font-size: 14px;
  font-weight: 500;
  white-space: nowrap;
}

.banner-detail {
  margin: 12px 0 0;
  font-size: 13px;
  line-height: 1.4;
}

.tier-tabs {
  display: flex;
  justify-content: space-evenly;
  padding: 16px 0 5px;
}

.tier-tab {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  color: #aaa0bc;
  font-size: 16px;
  font-weight: 400;
}

.tier-tab.active {
  color: #ffffff;
  font-weight: 600;
}

.tab-bar {
  margin-top: 7px;
  width: 18px;
  height: 3px;
  border-radius: 999px;
  background: transparent;
}

.tier-tab.active .tab-bar {
  background: #ffffff;
}

.emblem-wrap {
  width: 100%;
  height: 158px;
  padding: 0 62px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.emblem-img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.perk-heading {
  margin: 5px 0 0;
  text-align: center;
  font-size: 21px;
  font-weight: 500;
  color: #ffffff;
}

.perk-subheading {
  margin: 5px 0 12px;
  text-align: center;
  font-size: 13px;
  color: #aaa0bc;
}

.perks-grid {
  padding: 0 12px;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px 7px;
}

.perk-card {
  height: 140px;
  border-radius: 15px;
  background: #14082c;
  padding: 10px 3px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.perk-img {
  width: 74px;
  height: 74px;
  object-fit: contain;
  opacity: 0.27;
}

.perk-card.unlocked .perk-img {
  opacity: 1;
}

.perk-card strong {
  margin-top: 3px;
  font-size: 12px;
  font-weight: 500;
  color: rgba(170, 160, 188, 0.64);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.perk-card.unlocked strong {
  color: #ffffff;
}

.perk-card span {
  margin-top: 2px;
  font-size: 10px;
  color: rgba(170, 160, 188, 0.55);
  line-height: 1.25;
}

.perk-card.unlocked span {
  color: #aaa0bc;
}

.noble-footer {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 20;
  background: #1c1036;
}

.condition-strip {
  background: #484d78;
  padding: 8px 16px;
  font-size: 12px;
  color: #ffffff;
}

.strip-inner {
  display: flex;
  align-items: center;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.strip-inner strong {
  font-weight: 600;
}

.bottom-bar {
  border-radius: 18px 18px 0 0;
  background: linear-gradient(180deg, #35205b 0%, #26143f 100%);
  padding: 18px 16px calc(18px + var(--safe-bottom));
}

.bar-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.bar-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.bar-meta strong {
  font-size: 17px;
  font-weight: 500;
  color: #ffffff;
}

.bar-meta span {
  font-size: 11px;
  color: #aaa0bc;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.bar-open-btn {
  height: 40px;
  padding: 0 18px;
  border-radius: 999px;
  background: #f9e39d;
  color: #241936;
  font-size: 14px;
  font-weight: 500;
  white-space: nowrap;
}
</style>
