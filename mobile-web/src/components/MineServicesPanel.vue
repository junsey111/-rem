<script setup lang="ts">
import { useRouter } from 'vue-router';
import {
  ChevronRight,
  Gift,
  HelpCircle,
  Info,
  LifeBuoy,
  Radio,
  Search,
  ShieldCheck,
  ShoppingBag,
  Trophy,
  UserCheck,
  WalletCards,
} from 'lucide-vue-next';
import { useSessionStore } from '@/stores/session';

const emit = defineEmits<{
  'open-gifts': [];
}>();

const router = useRouter();
const session = useSessionStore();

// 第二组 Android 图标快捷宫格（蜜友 / 守护 / 公会 / 任务）
const extraShortcuts = [
  {
    label: '我的蜜友',
    path: '/mine/close-friends',
    icon: '/assets/qumi_mine_shortcut_friends.png',
    badge: '亲密',
  },
  {
    label: '守护中心',
    path: '/mine/guard',
    icon: '/assets/qumi_mine_shortcut_guard.png',
    badge: '',
  },
  {
    label: '公会中心',
    path: '/mine/guild',
    icon: '/assets/qumi_mine_shortcut_guild.png',
    badge: '',
  },
  {
    label: '每日任务',
    path: '/mine/tasks',
    icon: '/assets/qumi_mine_shortcut_tasks.png',
    badge: '领积分',
  },
] as const;
</script>

<template>
  <!-- 互动与关系扩展 4 宫格（使用同步的 Android 贴图） -->
  <section class="qumi-card shortcut-card">
    <div class="shortcut-grid">
      <button
        v-for="item in extraShortcuts"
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

  <!-- 直播开播、商城装扮与财务业务入口 -->
  <section class="qumi-card menu-group">
    <button type="button" class="menu-row qumi-press" @click="router.push('/live/create')">
      <span class="menu-icon violet"><Radio :size="18" /></span>
      <span class="menu-text">我要开播</span>
      <ChevronRight :size="18" class="arrow" />
    </button>

    <button type="button" class="menu-row qumi-press" @click="router.push('/mine/profile')">
      <span class="menu-icon teal"><UserCheck :size="18" /></span>
      <span class="menu-text">个人资料与主页背景</span>
      <ChevronRight :size="18" class="arrow" />
    </button>

    <button type="button" class="menu-row qumi-press" @click="router.push('/mine/costumes')">
      <span class="menu-icon pink"><ShoppingBag :size="18" /></span>
      <span class="menu-text">装扮商城与挂件背包</span>
      <ChevronRight :size="18" class="arrow" />
    </button>

    <button type="button" class="menu-row qumi-press" @click="router.push('/mine/services')">
      <span class="menu-icon amber"><WalletCards :size="18" /></span>
      <span class="menu-text">提现 / 退款 / 主播入驻</span>
      <ChevronRight :size="18" class="arrow" />
    </button>

    <button type="button" class="menu-row qumi-press" @click="emit('open-gifts')">
      <span class="menu-icon rose"><Gift :size="18" /></span>
      <span class="menu-text">送礼消费记录</span>
      <ChevronRight :size="18" class="arrow" />
    </button>
  </section>

  <!-- 广场榜单、举报维权与运营治理 -->
  <section class="qumi-card menu-group">
    <button type="button" class="menu-row qumi-press" @click="router.push('/rankings')">
      <span class="menu-icon amber"><Trophy :size="18" /></span>
      <span class="menu-text">魅力榜与贡献榜</span>
      <ChevronRight :size="18" class="arrow" />
    </button>

    <button type="button" class="menu-row qumi-press" @click="router.push('/search')">
      <span class="menu-icon slate"><Search :size="18" /></span>
      <span class="menu-text">搜索用户与房间</span>
      <ChevronRight :size="18" class="arrow" />
    </button>

    <button type="button" class="menu-row qumi-press" @click="router.push('/report')">
      <span class="menu-icon rose"><LifeBuoy :size="18" /></span>
      <span class="menu-text">违规举报与维权中心</span>
      <ChevronRight :size="18" class="arrow" />
    </button>

    <button type="button" class="menu-row qumi-press" @click="router.push('/mine/help')">
      <span class="menu-icon teal"><HelpCircle :size="18" /></span>
      <span class="menu-text">常见问题与在线客服</span>
      <ChevronRight :size="18" class="arrow" />
    </button>

    <button type="button" class="menu-row qumi-press" @click="router.push('/mine/about')">
      <span class="menu-icon slate"><Info :size="18" /></span>
      <span class="menu-text">关于我们与服务协议</span>
      <ChevronRight :size="18" class="arrow" />
    </button>

    <button
      v-if="session.canManageOperations"
      type="button"
      class="menu-row qumi-press"
      @click="router.push('/ops')"
    >
      <span class="menu-icon violet"><ShieldCheck :size="18" /></span>
      <span class="menu-text">运营治理中心（管理员）</span>
      <ChevronRight :size="18" class="arrow" />
    </button>
  </section>
</template>

<style scoped>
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
  width: 38px;
  height: 38px;
  object-fit: contain;
}

.shortcut-badge {
  position: absolute;
  top: -3px;
  right: -10px;
  padding: 1px 5px;
  border-radius: 999px;
  background: var(--accent);
  color: #ffffff;
  font-size: 9px;
  font-weight: 700;
  line-height: 1.3;
  white-space: nowrap;
}

.shortcut-label {
  font-size: 12px;
  font-weight: 500;
  color: var(--ink);
}

.menu-group {
  overflow: hidden;
}

.menu-row {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 13px 15px;
  text-align: left;
  border-top: 1px solid var(--line);
}

.menu-row:first-child {
  border-top: none;
}

.menu-icon {
  width: 30px;
  height: 30px;
  border-radius: 9px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}

.violet {
  background: rgba(112, 68, 216, 0.12);
  color: #7044d8;
}

.pink {
  background: rgba(236, 72, 153, 0.12);
  color: #db2777;
}

.amber {
  background: rgba(245, 158, 11, 0.14);
  color: #d97706;
}

.teal {
  background: rgba(20, 184, 166, 0.14);
  color: #0d9488;
}

.rose {
  background: rgba(244, 63, 94, 0.12);
  color: #e11d48;
}

.slate {
  background: rgba(100, 116, 139, 0.14);
  color: #475569;
}

.menu-text {
  flex: 1;
  font-size: 14px;
  font-weight: 500;
  color: var(--ink);
}

.arrow {
  color: var(--muted);
}
</style>
