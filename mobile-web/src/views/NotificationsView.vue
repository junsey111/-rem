<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { BellRing } from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import ScreenHeader from '@/components/ScreenHeader.vue';
import { useSessionStore } from '@/stores/session';
import type { NotificationPreferences, UserNotificationItem } from '@/types/platform';

const router = useRouter();
const session = useSessionStore();

const preferences = ref<NotificationPreferences | null>(null);
const items = ref<UserNotificationItem[]>([]);
const unreadCount = ref(0);
const nextCursor = ref('');
const loading = ref(true);
const savingKey = ref<keyof NotificationPreferences | null>(null);
const errorText = ref<string | null>(null);

const preferenceMeta: Array<{ key: keyof NotificationPreferences; title: string; description: string }> = [
  { key: 'messages', title: '新私信', description: '收到站内私信时提醒' },
  { key: 'visitors', title: '主页访客', description: '有人访问你的个人主页时提醒' },
  { key: 'announcements', title: '平台公告', description: '平台发布重要公告时提醒' },
  { key: 'marketing', title: '活动通知', description: '接收活动与服务更新信息' },
];

/** 格式化通知时间（YYYY-MM-DD HH:mm） */
function formatNotifStamp(iso: string) {
  return String(iso || '').replace('T', ' ').slice(0, 16);
}

/** 加载通知偏好设置与站内通知列表 */
async function loadData(reset = true) {
  if (!session.token) return;
  loading.value = true;
  errorText.value = null;
  try {
    if (reset) {
      const [prefRes, listRes] = await Promise.allSettled([
        platformApi.notificationPreferences(session.token),
        platformApi.notifications(session.token, ''),
      ]);
      if (prefRes.status === 'fulfilled') {
        preferences.value = prefRes.value;
      } else {
        errorText.value = prefRes.reason instanceof Error ? prefRes.reason.message : '通知设置加载失败';
      }
      if (listRes.status === 'fulfilled') {
        items.value = listRes.value.notifications;
        unreadCount.value = listRes.value.unreadCount;
        nextCursor.value = listRes.value.nextCursor;
      } else if (!errorText.value) {
        errorText.value = listRes.reason instanceof Error ? listRes.reason.message : '通知加载失败';
      }
    } else {
      const res = await platformApi.notifications(session.token, nextCursor.value);
      const seen = new Set(items.value.map((n) => n.id));
      items.value = [...items.value, ...res.notifications.filter((n) => !seen.has(n.id))];
      unreadCount.value = res.unreadCount;
      nextCursor.value = res.nextCursor;
    }
  } catch (err) {
    errorText.value = err instanceof Error ? err.message : '通知加载失败';
    session.showToast(errorText.value);
  } finally {
    loading.value = false;
  }
}

/** 切换单个通知开关 */
async function togglePreference(key: keyof NotificationPreferences) {
  if (!session.token || savingKey.value) return;
  const current = preferences.value || { messages: true, visitors: true, announcements: true, marketing: false };
  const nextVal = !current[key];
  savingKey.value = key;
  errorText.value = null;
  try {
    preferences.value = await platformApi.saveNotificationPreferences(session.token, { [key]: nextVal });
  } catch (err) {
    errorText.value = err instanceof Error ? err.message : '保存失败，请重试';
  } finally {
    savingKey.value = null;
  }
}

/** 标记单条通知已读并按类型跳转到对应页面 */
async function readItem(item: UserNotificationItem) {
  if (session.token && !item.readAt) {
    try {
      await platformApi.markNotificationRead(session.token, item.id);
      items.value = items.value.map((row) =>
        row.id === item.id ? { ...row, readAt: row.readAt || new Date().toISOString() } : row,
      );
      unreadCount.value = items.value.filter((row) => !row.readAt).length;
    } catch {
      // 忽略单条标记异常
    }
  }

  if (item.kind === 'VISITOR') {
    await router.push('/messages/visitors');
  } else if (item.kind === 'ANNOUNCEMENT') {
    await router.push('/messages/announcements');
  } else if (item.kind === 'MESSAGE') {
    if (item.actorId) {
      await router.push(`/messages/chat/${item.actorId}`);
    } else {
      await router.push('/messages');
    }
  }
}

/** 全部标记为已读 */
async function markAll() {
  if (!session.token) return;
  try {
    await platformApi.markAllNotificationsRead(session.token);
    items.value = items.value.map((i) => ({ ...i, readAt: i.readAt || new Date().toISOString() }));
    unreadCount.value = 0;
    session.showToast('全部系统通知已标记为已读');
  } catch (err) {
    errorText.value = err instanceof Error ? err.message : '标记已读失败，请重试';
  }
}

onMounted(() => {
  void loadData(true);
});
</script>

<template>
  <div class="noti-page">
    <ScreenHeader title="通知设置" @back="router.back()" />

    <div v-if="loading && !preferences && items.length === 0" class="center-state">
      <span class="spinner" />
    </div>

    <div v-else-if="errorText && !preferences && items.length === 0" class="center-state">
      <p class="err-muted">{{ errorText }}</p>
      <button type="button" class="retry-btn" @click="loadData(true)">重试</button>
    </div>

    <div v-else class="qumi-container noti-body">
      <!-- 消息提醒标题卡 -->
      <section class="surface-8 card-head">
        <h2>消息提醒</h2>
        <p>选择你希望接收的通知类型</p>
      </section>

      <!-- 4 项通知偏好开关（对齐 QumiNotificationSettingsScreen.kt PreferenceRow） -->
      <section class="pref-list">
        <div
          v-for="row in preferenceMeta"
          :key="row.key"
          class="surface-8 pref-row"
          @click="togglePreference(row.key)"
        >
          <div class="pref-copy">
            <strong>{{ row.title }}</strong>
            <span>{{ row.description }}</span>
          </div>
          <span v-if="savingKey === row.key" class="mini-spinner" />
          <span
            v-else
            class="qumi-switch"
            :class="{ checked: (preferences ? preferences[row.key] : row.key !== 'marketing') }"
            role="switch"
            :aria-checked="preferences ? preferences[row.key] : row.key !== 'marketing'"
          >
            <i />
          </span>
        </div>
      </section>

      <p v-if="errorText" class="inline-err">{{ errorText }}</p>

      <!-- 浏览器通知提醒说明卡 -->
      <section class="surface-8 device-tip-card">
        <div class="device-tip-title">
          <BellRing :size="18" class="live-ic" />
          <strong>浏览器通知提示</strong>
        </div>
        <p>实时站内消息通过当前会话下发，系统推送需保持应用通知权限开启。</p>
      </section>

      <!-- 站内通知列表标题栏 -->
      <div class="inbox-section-head">
        <strong>站内通知{{ unreadCount > 0 ? ` · ${unreadCount} 条未读` : '' }}</strong>
        <button v-if="unreadCount > 0" type="button" class="mark-all-link" @click="markAll">
          全部已读
        </button>
      </div>

      <p v-if="items.length === 0" class="empty-inbox">暂无站内通知</p>

      <div v-else class="inbox-list">
        <article
          v-for="item in items"
          :key="item.id"
          class="surface-10 noti-card qumi-press"
          @click="readItem(item)"
        >
          <div class="noti-title-row">
            <strong>{{ item.title || '平台通知' }}</strong>
            <span v-if="!item.readAt" class="unread-badge">未读</span>
          </div>
          <p class="noti-desc">{{ item.body }}</p>
          <span class="noti-time">{{ formatNotifStamp(item.createdAt) }}</span>
        </article>

        <button v-if="nextCursor" type="button" class="more-btn" @click="loadData(false)">
          加载更多通知
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.noti-page {
  min-height: 100dvh;
  background: var(--canvas);
}

.center-state {
  min-height: 60vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
}

.spinner {
  width: 28px;
  height: 28px;
  border-radius: 999px;
  border: 3px solid rgba(112, 68, 216, 0.2);
  border-top-color: var(--accent);
  animation: noti-spin 0.8s linear infinite;
}

@keyframes noti-spin {
  to {
    transform: rotate(360deg);
  }
}

.err-muted {
  margin: 0;
  color: var(--muted);
  font-size: 14px;
}

.retry-btn {
  background: transparent;
  color: var(--accent);
  font-size: 14px;
  font-weight: 600;
}

.noti-body {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.surface-8 {
  background: #ffffff;
  border-radius: 8px;
}

.surface-10 {
  background: #ffffff;
  border-radius: 10px;
}

.card-head {
  padding: 14px 16px;
}

.card-head h2 {
  margin: 0 0 3px;
  font-size: 16px;
  font-weight: 600;
  color: var(--ink);
}

.card-head p {
  margin: 0;
  font-size: 13px;
  color: var(--muted);
}

.pref-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.pref-row {
  padding: 12px 10px 12px 16px;
  display: flex;
  align-items: center;
  gap: 12px;
  cursor: pointer;
}

.pref-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.pref-copy strong {
  font-size: 15px;
  font-weight: 500;
  color: var(--ink);
}

.pref-copy span {
  font-size: 12px;
  color: var(--muted);
}

.mini-spinner {
  width: 20px;
  height: 20px;
  border-radius: 999px;
  border: 2px solid rgba(8, 127, 120, 0.25);
  border-top-color: var(--teal);
  animation: noti-spin 0.8s linear infinite;
}

.qumi-switch {
  width: 48px;
  height: 28px;
  border-radius: 999px;
  background: var(--raised);
  border: 1px solid var(--line);
  padding: 3px;
  display: inline-flex;
  align-items: center;
  transition: background 0.18s ease, border-color 0.18s ease;
  flex-shrink: 0;
}

.qumi-switch i {
  width: 20px;
  height: 20px;
  border-radius: 999px;
  background: #ffffff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.14);
  transition: transform 0.18s ease;
}

.qumi-switch.checked {
  background: var(--teal);
  border-color: var(--teal);
}

.qumi-switch.checked i {
  transform: translateX(20px);
}

.inline-err {
  margin: 0 4px;
  color: #b4233b;
  font-size: 13px;
}

.device-tip-card {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.device-tip-title {
  display: flex;
  align-items: center;
  gap: 9px;
}

.live-ic {
  color: var(--live);
}

.device-tip-title strong {
  font-size: 15px;
  font-weight: 500;
  color: var(--ink);
}

.device-tip-card p {
  margin: 0;
  font-size: 13px;
  color: var(--muted);
}

.inbox-section-head {
  padding-top: 6px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.inbox-section-head strong {
  font-size: 16px;
  font-weight: 600;
  color: var(--ink);
}

.mark-all-link {
  background: transparent;
  color: var(--accent);
  font-size: 13px;
  font-weight: 600;
  padding: 4px 8px;
}

.empty-inbox {
  margin: 0;
  padding: 12px 4px;
  color: var(--muted);
  font-size: 13px;
}

.inbox-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.noti-card {
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  cursor: pointer;
}

.noti-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.noti-title-row strong {
  flex: 1;
  font-size: 15px;
  font-weight: 500;
  color: var(--ink);
}

.unread-badge {
  padding: 2px 7px;
  border-radius: 20px;
  background: #e85d75;
  color: #ffffff;
  font-size: 10px;
  flex-shrink: 0;
}

.noti-desc {
  margin: 0;
  font-size: 13px;
  color: var(--muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.noti-time {
  font-size: 11px;
  color: var(--muted);
}

.more-btn {
  height: 38px;
  border-radius: 10px;
  background: var(--surface);
  border: 1px solid var(--line);
  font-size: 13px;
  color: var(--accent);
}
</style>
