<script setup lang="ts">
import { useRouter } from 'vue-router';
import { Bell, ChevronRight, FileCheck2, HelpCircle, ShieldAlert, UserX } from 'lucide-vue-next';

const router = useRouter();
</script>

<template>
  <!-- 通知偏好、黑名单与合规入口卡片组 -->
  <section class="qumi-card group">
    <button
      type="button"
      class="row qumi-press"
      @click="router.push('/mine/settings/notifications')"
    >
      <span class="row-icon violet"><Bell :size="17" /></span>
      <span class="row-title">通知设置</span>
      <ChevronRight :size="18" class="arrow" />
    </button>

    <button type="button" class="row qumi-press" @click="router.push('/mine/blacklist')">
      <span class="row-icon slate"><UserX :size="17" /></span>
      <span class="row-title">拉黑列表</span>
      <ChevronRight :size="18" class="arrow" />
    </button>

    <button type="button" class="row qumi-press" @click="router.push('/mine/youth-mode')">
      <span class="row-icon teal"><ShieldAlert :size="17" /></span>
      <span class="row-title">青少年模式</span>
      <ChevronRight :size="18" class="arrow" />
    </button>

    <button type="button" class="row qumi-press" @click="router.push('/mine/qualification')">
      <span class="row-icon amber"><FileCheck2 :size="17" /></span>
      <span class="row-title">平台资质</span>
      <ChevronRight :size="18" class="arrow" />
    </button>

    <button type="button" class="row qumi-press" @click="router.push('/mine/help')">
      <span class="row-icon pink"><HelpCircle :size="17" /></span>
      <span class="row-title">常见问题 / 客服</span>
      <ChevronRight :size="18" class="arrow" />
    </button>
  </section>
</template>

<style scoped>
.group {
  border-radius: 18px;
  overflow: hidden;
}

.row {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  text-align: left;
  border-top: 1px solid var(--line);
}

.row:first-child {
  border-top: none;
}

.row-icon {
  width: 32px;
  height: 32px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}

.violet {
  background: var(--accent-soft);
  color: var(--accent);
}

.slate {
  background: var(--raised);
  color: var(--ink-secondary);
}

.teal {
  background: var(--teal-soft);
  color: var(--teal);
}

.amber {
  background: var(--gold-soft);
  color: var(--gold);
}

.pink {
  background: var(--live-soft);
  color: var(--live);
}

.row-title {
  flex: 1;
  font-size: 14px;
  font-weight: 600;
  color: var(--ink);
}

.arrow {
  color: var(--subtle);
}
</style>
