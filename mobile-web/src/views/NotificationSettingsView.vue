<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Bell, CheckCheck } from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import ScreenHeader from '@/components/ScreenHeader.vue';
import { useSessionStore } from '@/stores/session';
import type { NotificationPreferences, UserNotificationItem } from '@/types/platform';
import { formatRelativeTime } from '@/utils/money';

const router = useRouter();
const session = useSessionStore();

const loading = ref(true);
const savingKey = ref<keyof NotificationPreferences | null>(null);
const prefs = ref<NotificationPreferences>({
  messages: true,
  visitors: true,
  announcements: true,
  marketing: false,
});
const items = ref<UserNotificationItem[]>([]);
const unreadCount = ref(0);

// 对齐 Android QumiNotificationSettingsScreen 4 项独立开关
const prefRows: { key: keyof NotificationPreferences; title: string; desc: string }[] = [
  { key: 'messages', title: '新私信', desc: '收到其他用户私信或通话提醒时通知' },
  { key: 'visitors', title: '主页访客', desc: '有用户访问您的个人主页时提醒' },
  { key: 'announcements', title: '平台公告', desc: '接收平台重要系统公告与合规声明' },
  { key: 'marketing', title: '活动通知', desc: '接收平台活动与精选直播间推荐提醒' },
];

/** 读取通知偏好与站内通知列表 */
async function loadAll() {
  if (!session.token) return;
  loading.value = true;
  try {
    const [p, n] = await Promise.all([
      platformApi.notificationPreferences(session.token),
      platformApi.notifications(session.token),
    ]);
    prefs.value = p;
    items.value = n.notifications;
    unreadCount.value = n.unreadCount;
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '通知设置加载失败');
  } finally {
    loading.value = false;
  }
}

/** 切换单项提醒开关并同步保存至服务端 */
async function togglePref(key: keyof NotificationPreferences) {
  if (!session.token || savingKey.value) return;
  const nextValue = !prefs.value[key];
  const nextPrefs: NotificationPreferences = {
    ...prefs.value,
    [key]: nextValue,
  };
  savingKey.value = key;
  try {
    prefs.value = await platformApi.saveNotificationPreferences(session.token, nextPrefs);
    session.showToast('通知偏好已保存');
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '保存失败');
  } finally {
    savingKey.value = null;
  }
}

async function markAllRead() {
  if (!session.token || unreadCount.value === 0) return;
  try {
    await platformApi.markAllNotificationsRead(session.token);
    items.value = items.value.map((i) => ({ ...i, readAt: i.readAt ?? new Date().toISOString() }));
    unreadCount.value = 0;
    session.showToast('已全部标记为已读');
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '操作失败');
  }
}

async function openNotification(item: UserNotificationItem) {
  if (session.token && !item.readAt) {
    await platformApi.markNotificationRead(session.token, item.id).catch(() => undefined);
    item.readAt = new Date().toISOString();
    unreadCount.value = Math.max(0, unreadCount.value - 1);
  }
  if (item.kind === 'VISITOR') void router.push('/messages/visitors');
  else if (item.kind === 'ANNOUNCEMENT') void router.push('/messages/announcements');
  else if (item.kind === 'MESSAGE' && item.actorId) void router.push(`/messages/chat/${item.actorId}`);
}

onMounted(() => {
  void loadAll();
});
</script>

<template>
  <div class="notif-page">
    <ScreenHeader
      title="通知设置"
      show-refresh
      :loading="loading"
      @back="router.back()"
      @refresh="loadAll"
    />

    <main class="qumi-container notif-body">
      <!-- 消息提醒说明卡 -->
      <section class="qumi-card intro-card">
        <strong>消息提醒</strong>
        <span>以下开关控制站内提醒记录与接收策略，修改后会即时同步到您的账户。</span>
      </section>

      <!-- 4 张独立白色开关卡片（Teal #087F78 开关轨道） -->
      <section v-for="row in prefRows" :key="row.key" class="qumi-card switch-card">
        <div class="pref-meta">
          <strong>{{ row.title }}</strong>
          <span>{{ row.desc }}</span>
        </div>
        <button
          type="button"
          role="switch"
          :aria-checked="prefs[row.key]"
          class="toggle-pill"
          :class="{ on: prefs[row.key] }"
          :disabled="savingKey !== null"
          @click="togglePref(row.key)"
        >
          <span class="knob" />
        </button>
      </section>

      <!-- 设备通知权限说明卡 -->
      <section class="qumi-card device-card">
        <Bell :size="18" color="#087F78" class="bell-icon" />
        <div>
          <strong>设备通知权限</strong>
          <span>安装到 iPhone 主屏幕后，保持应用前台或近期登录状态即可实时同步消息提醒与来电横幅。</span>
        </div>
      </section>

      <!-- 站内通知列表 -->
      <div class="rec-head">
        <h3>站内通知 {{ unreadCount > 0 ? `(${unreadCount} 条未读)` : '' }}</h3>
        <button v-if="unreadCount > 0" type="button" class="read-all qumi-press" @click="markAllRead">
          <CheckCheck :size="14" />
          <span>全部已读</span>
        </button>
      </div>

      <div v-if="items.length === 0" class="qumi-card empty-card">暂无站内通知</div>

      <article
        v-for="item in items.slice(0, 12)"
        :key="item.id"
        class="qumi-card notif-card"
        @click="openNotification(item)"
      >
        <div class="notif-title">
          <strong>{{ item.title }}</strong>
          <span v-if="!item.readAt" class="unread-pill">未读</span>
        </div>
        <p>{{ item.body }}</p>
        <span class="time">{{ formatRelativeTime(item.createdAt) }}</span>
      </article>
    </main>
  </div>
</template>

<style scoped>
.notif-page {
  min-height: 100dvh;
  background: var(--canvas);
}

.notif-body {
  padding: 12px 16px 28px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.intro-card {
  border-radius: 18px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.intro-card strong {
  font-size: 15px;
  color: var(--ink);
}

.intro-card span {
  font-size: 12px;
  color: var(--muted);
  line-height: 1.5;
}

.switch-card {
  border-radius: 16px;
  padding: 14px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.pref-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.pref-meta strong {
  font-size: 15px;
  color: var(--ink);
}

.pref-meta span {
  font-size: 12px;
  color: var(--muted);
}

.toggle-pill {
  width: 48px;
  height: 28px;
  border-radius: 999px;
  background: #cbd5e1;
  padding: 3px;
  display: flex;
  align-items: center;
  transition: background-color 0.2s;
  flex-shrink: 0;
}

.toggle-pill.on {
  background: var(--teal);
}

.knob {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.14);
  transition: transform 0.2s;
}

.toggle-pill.on .knob {
  transform: translateX(20px);
}

.device-card {
  border-radius: 16px;
  padding: 13px 16px;
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.bell-icon {
  flex-shrink: 0;
  margin-top: 2px;
}

.device-card div {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.device-card strong {
  font-size: 14px;
  color: var(--ink);
}

.device-card span {
  font-size: 12px;
  color: var(--muted);
  line-height: 1.5;
}

.rec-head {
  margin-top: 6px;
  padding: 0 2px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.rec-head h3 {
  margin: 0;
  font-size: 15px;
  color: var(--ink);
}

.read-all {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  font-weight: 700;
  color: var(--accent);
}

.empty-card {
  border-radius: 16px;
  padding: 28px 16px;
  text-align: center;
  font-size: 13px;
  color: var(--muted);
}

.notif-card {
  border-radius: 16px;
  padding: 14px 16px;
  cursor: pointer;
}

.notif-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.notif-title strong {
  font-size: 14px;
  color: var(--ink);
}

.unread-pill {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--live-soft);
  color: var(--live);
  font-size: 11px;
  font-weight: 700;
  flex-shrink: 0;
}

.notif-card p {
  margin: 5px 0 4px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--ink-secondary);
}

.time {
  font-size: 11px;
  color: var(--subtle);
}
</style>
