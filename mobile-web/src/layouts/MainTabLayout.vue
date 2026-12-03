<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  CircleUserRound,
  Compass,
  MessagesSquare,
  Play,
  Rocket,
  Shield,
} from 'lucide-vue-next';
import { useSessionStore } from '@/stores/session';
import { useOpenImStore } from '@/services/openImService';

const route = useRoute();
const router = useRouter();
const session = useSessionStore();
const openim = useOpenImStore();

// 与 Android MainActivity 底部主导航保持完全一致的 Tab 顺序与图标映射
const tabs = computed(() => {
  const base = [
    { name: 'discover', path: '/discover', label: '发现', icon: Compass, center: false },
    { name: 'moments', path: '/moments', label: '动态', icon: Rocket, center: false },
    { name: 'live', path: '/live', label: '直播', icon: Play, center: true },
    { name: 'messages', path: '/messages', label: '消息', icon: MessagesSquare, center: false },
    { name: 'mine', path: '/mine', label: '我的', icon: CircleUserRound, center: false },
  ];
  if (session.canManageOperations) {
    base.push({ name: 'ops', path: '/ops', label: '运营', icon: Shield, center: false });
  }
  return base;
});

function isActive(tabName: string): boolean {
  return route.name === tabName;
}
</script>

<template>
  <div class="tab-shell">
    <main class="tab-content">
      <slot />
    </main>

    <nav class="bottom-nav" aria-label="主导航">
      <div class="nav-inner">
        <button
          v-for="tab in tabs"
          :key="tab.name"
          type="button"
          class="nav-item"
          :class="{ active: isActive(tab.name), 'is-center': tab.center }"
          @click="router.push(tab.path)"
        >
          <span v-if="tab.center" class="center-pill">
            <component :is="tab.icon" :size="20" fill="#FFFFFF" color="#FFFFFF" :stroke-width="2" />
          </span>
          <span v-else class="icon-wrap">
            <span class="icon-box">
              <component
                :is="tab.icon"
                :size="23"
                :stroke-width="isActive(tab.name) ? 2.15 : 1.75"
                class="nav-icon"
              />
            </span>
            <span v-if="tab.label === '消息' && openim.totalUnread > 0" class="unread-badge">
              {{ openim.totalUnread > 99 ? '99+' : openim.totalUnread }}
            </span>
          </span>
          <span class="nav-label">{{ tab.label }}</span>
        </button>
      </div>
    </nav>
  </div>
</template>

<style scoped>
.tab-shell {
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  background: var(--canvas);
}

.tab-content {
  flex: 1;
  padding-bottom: calc(var(--tabbar-height) + var(--safe-bottom) + 12px);
}

/* 底部主导航：纯白实底 + 1px 细线 + 宽屏限宽 640px 居中 */
.bottom-nav {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 50;
  background: var(--surface);
  border-top: 1px solid var(--line);
  padding-bottom: var(--safe-bottom);
}

.nav-inner {
  width: 100%;
  max-width: 640px;
  margin-inline: auto;
  height: var(--tabbar-height);
  display: flex;
  align-items: center;
}

.nav-item {
  flex: 1;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: var(--subtle);
  transition: transform 0.14s ease;
}

.nav-item:active:not(:disabled) {
  transform: scale(0.94);
}

.nav-item.active {
  color: var(--accent);
}

.nav-label {
  margin-top: 2px;
  font-size: 11px;
  font-weight: 400;
  line-height: 13px;
  color: var(--muted);
}

.nav-item.active .nav-label {
  font-weight: 600;
  color: var(--ink);
}

.center-pill {
  width: 42px;
  height: 32px;
  border-radius: 11px;
  background: var(--accent-gradient);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 4px 10px rgba(112, 68, 216, 0.32);
}

.is-center.active .center-pill {
  box-shadow: 0 8px 16px rgba(112, 68, 216, 0.44);
}

.icon-wrap {
  position: relative;
  display: inline-flex;
  align-items: flex-start;
  justify-content: center;
}

.icon-box {
  width: 34px;
  height: 34px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.unread-badge {
  position: absolute;
  top: 0;
  right: -6px;
  min-width: 16px;
  height: 15px;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--live);
  color: #ffffff;
  font-size: 9px;
  font-weight: 700;
  line-height: 15px;
  text-align: center;
}
</style>
