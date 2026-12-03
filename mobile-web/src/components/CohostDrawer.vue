<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import { Mic, MicOff, Video } from 'lucide-vue-next';
import { newUuidV4 } from '@/api/client';
import { platformApi } from '@/api/platform';
import BottomSheet from '@/components/BottomSheet.vue';
import UserAvatar from '@/components/UserAvatar.vue';
import { useSessionStore } from '@/stores/session';
import type { CohostMode, CohostRow } from '@/types/platform';
import { businessStatusLabel } from '@/utils/money';

const props = defineProps<{
  open: boolean;
  liveId: string;
  isHost: boolean;
  roomType: 'SINGLE' | 'MULTI' | 'VOICE';
}>();

const emit = defineEmits<{
  dismiss: [];
  selfStatusChange: [activeMode: CohostMode | null, muted: boolean];
}>();

const session = useSessionStore();
const loading = ref(false);
const busyKey = ref<string | null>(null);
const enabled = ref(true);
const rows = ref<CohostRow[]>([]);
const errorText = ref<string | null>(null);
let pollTimer: number | null = null;

/** 按 Android CohostSheet 一致的优先级排序：排队中 -> 连线中 -> 其他 */
const sortedRows = computed(() => {
  const rank = (status: string) => {
    if (status === 'PENDING') return 0;
    if (status === 'ACCEPTED' || status === 'ACTIVE' || status === 'MUTED') return 1;
    return 2;
  };
  return [...rows.value].sort((a, b) => rank(a.status) - rank(b.status) || a.id - b.id);
});

const pendingRows = computed(() => rows.value.filter((r) => r.status === 'PENDING'));

/** 为等待中的申请生成 01/02 排队序号 */
const pendingPositionMap = computed(() => {
  const map = new Map<number, string>();
  sortedRows.value
    .filter((r) => r.status === 'PENDING')
    .forEach((item, index) => {
      map.set(item.id, String(index + 1).padStart(2, '0'));
    });
  return map;
});

const myRow = computed(() => {
  const uid = session.user?.id;
  if (!uid) return null;
  return rows.value.find((r) => r.userId === uid) || null;
});

function stopPolling() {
  if (pollTimer !== null) {
    window.clearInterval(pollTimer);
    pollTimer = null;
  }
}

function startPolling() {
  stopPolling();
  // 与 Android CohostSheet 一致，打开面板期间每 3 秒自动刷新队列
  pollTimer = window.setInterval(() => {
    if (props.open) {
      void refresh(true);
    }
  }, 3000);
}

async function refresh(silent = false) {
  if (!session.token || !props.liveId) return;
  if (!silent && rows.value.length === 0) {
    loading.value = true;
  }
  if (!silent) {
    errorText.value = null;
  }
  try {
    const res = await platformApi.cohostRequests(session.token, props.liveId);
    enabled.value = res.enabled;
    rows.value = res.requests;
    errorText.value = null;
    const mine = res.requests.find((r) => r.userId === session.user?.id);
    if (mine && ['ACTIVE', 'ACCEPTED', 'MUTED'].includes(mine.status)) {
      emit('selfStatusChange', mine.mode, mine.muted || mine.status === 'MUTED');
    } else {
      emit('selfStatusChange', null, false);
    }
  } catch (err) {
    errorText.value = err instanceof Error ? err.message : '读取连麦队列失败，请稍后刷新';
  } finally {
    loading.value = false;
  }
}

async function applyCohost(mode: CohostMode) {
  if (!session.token || busyKey.value) return;
  busyKey.value = 'apply';
  errorText.value = null;
  try {
    await platformApi.applyCohost(session.token, props.liveId, newUuidV4(), mode);
    session.showToast(mode === 'VIDEO' ? '已申请视频连麦，等待主播通过' : '已申请语音连麦');
    await refresh(true);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '申请连麦失败';
    errorText.value = msg;
    session.showToast(msg);
  } finally {
    busyKey.value = null;
  }
}

async function doAction(
  cohost: CohostRow,
  action: 'ACCEPT' | 'REJECT' | 'MUTE' | 'UNMUTE' | 'REMOVE' | 'LEAVE',
) {
  if (!session.token || busyKey.value) return;
  busyKey.value = `${cohost.id}:${action}`;
  errorText.value = null;
  try {
    await platformApi.cohostAction(session.token, props.liveId, cohost.id, newUuidV4(), action);
    session.showToast('操作已生效');
    await refresh(true);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '连麦操作失败';
    errorText.value = msg;
    session.showToast(msg);
  } finally {
    busyKey.value = null;
  }
}

/** 计算单条队列卡片可执行的操作按钮（对齐 Android CohostQueueCard） */
function actionsForRow(item: CohostRow): Array<{
  action: 'ACCEPT' | 'REJECT' | 'MUTE' | 'UNMUTE' | 'REMOVE' | 'LEAVE';
  label: string;
  primary: boolean;
  destructive: boolean;
}> {
  if (props.isHost) {
    if (item.status === 'PENDING') {
      return [
        { action: 'ACCEPT', label: '接受', primary: true, destructive: false },
        { action: 'REJECT', label: '拒绝', primary: false, destructive: true },
      ];
    }
    if (item.status === 'ACCEPTED' || item.status === 'ACTIVE') {
      return [
        { action: 'MUTE', label: '暂停连麦', primary: false, destructive: false },
        { action: 'REMOVE', label: '移除', primary: false, destructive: true },
      ];
    }
    if (item.status === 'MUTED') {
      return [
        { action: 'UNMUTE', label: '恢复', primary: true, destructive: false },
        { action: 'REMOVE', label: '移除', primary: false, destructive: true },
      ];
    }
    return [];
  }
  const isMine = item.userId === session.user?.id;
  if (isMine && ['PENDING', 'ACCEPTED', 'ACTIVE', 'MUTED'].includes(item.status)) {
    return [{ action: 'LEAVE', label: '退出', primary: false, destructive: true }];
  }
  return [];
}

watch(
  () => props.open,
  (val) => {
    if (val) {
      void refresh();
      startPolling();
    } else {
      stopPolling();
    }
  },
  { immediate: true },
);

onUnmounted(() => {
  stopPolling();
});
</script>

<template>
  <BottomSheet
    :open="open"
    :title="isHost ? '连麦管理' : '申请连麦'"
    :subtitle="isHost ? '按申请先后排队，选择观众开始互动' : '提交后等待主播邀请，可随时取消排队'"
    :badge="enabled ? `${pendingRows.length} 人等待` : '未开启'"
    :dismiss-enabled="!busyKey"
    dark
    @dismiss="emit('dismiss')"
  >
    <div class="cohost-wrap">
      <!-- 错误或未开启提示横幅（QumiLiveNoticeBanner） -->
      <div v-if="!enabled" class="notice-banner">
        <span>主播暂未开启本场连麦功能</span>
      </div>
      <div v-else-if="errorText" class="notice-banner">
        <span>{{ errorText }}</span>
        <button type="button" class="pill-btn ghost sm qumi-press" @click="refresh()">重试</button>
      </div>

      <!-- 观众端：语音连麦 / 视频连麦双模式选择卡 -->
      <template v-if="enabled">
        <div v-if="!isHost" class="mode-grid">
          <button
            type="button"
            class="mode-card qumi-press"
            :disabled="Boolean(busyKey) || Boolean(myRow && ['PENDING', 'ACCEPTED', 'ACTIVE', 'MUTED'].includes(myRow.status))"
            @click="applyCohost('AUDIO')"
          >
            <span class="mode-icon">
              <Mic :size="18" />
            </span>
            <span class="mode-copy">
              <strong>语音连麦</strong>
              <span>仅开启麦克风互动</span>
            </span>
          </button>

          <button
            v-if="roomType !== 'VOICE'"
            type="button"
            class="mode-card qumi-press"
            :disabled="Boolean(busyKey) || Boolean(myRow && ['PENDING', 'ACCEPTED', 'ACTIVE', 'MUTED'].includes(myRow.status))"
            @click="applyCohost('VIDEO')"
          >
            <span class="mode-icon">
              <Video :size="18" />
            </span>
            <span class="mode-copy">
              <strong>视频连麦</strong>
              <span>同屏出镜互动</span>
            </span>
          </button>
        </div>

        <!-- 队列列表 / 空状态（QumiLiveEmptyCard） -->
        <div v-if="loading && rows.length === 0" class="empty-card">
          <span class="empty-icon"><Mic :size="22" /></span>
          <strong>正在读取连麦队列…</strong>
          <p>请稍候</p>
        </div>

        <div v-else-if="sortedRows.length === 0" class="empty-card">
          <span class="empty-icon"><MicOff :size="22" /></span>
          <strong>暂无连麦申请</strong>
          <p>
            {{
              isHost
                ? '观众点击下方「连麦」发起申请后会在这里按顺序排队'
                : '点击上方卡片即可向主播发起连麦申请'
            }}
          </p>
        </div>

        <div v-else class="queue-list">
          <div v-for="item in sortedRows" :key="item.id" class="queue-card">
            <div class="queue-main">
              <span
                class="queue-badge"
                :class="item.status === 'PENDING' ? 'pending' : 'connected'"
              >
                {{ item.status === 'PENDING' ? pendingPositionMap.get(item.id) || '--' : '连线' }}
              </span>
              <UserAvatar :avatar="item.avatar" :name="item.username" :size="42" />
              <div class="queue-info">
                <strong>{{ item.username }}</strong>
                <span>
                  {{ item.mode === 'VIDEO' ? '视频连麦' : '语音连麦' }} ·
                  {{ businessStatusLabel(item.status) }}
                </span>
              </div>
            </div>

            <div v-if="actionsForRow(item).length > 0" class="queue-actions">
              <button
                v-for="act in actionsForRow(item)"
                :key="act.action"
                type="button"
                class="pill-btn qumi-press"
                :class="{
                  primary: act.primary,
                  destructive: act.destructive && !act.primary,
                  ghost: !act.primary && !act.destructive,
                }"
                :disabled="Boolean(busyKey)"
                @click="doAction(item, act.action)"
              >
                {{ act.label }}
              </button>
            </div>
          </div>
        </div>
      </template>
    </div>
  </BottomSheet>
</template>

<style scoped>
.cohost-wrap {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-bottom: 6px;
}

/* 对齐 Android QumiLiveNoticeBanner */
.notice-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 12px;
  border-radius: 12px;
  background: #3a1e28;
  border: 0.8px solid rgba(255, 117, 136, 0.35);
  color: #ffcbd2;
  font-size: 12px;
  line-height: 1.4;
}

/* 对齐 Android CohostModeButton */
.mode-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(0, 1fr));
  gap: 10px;
}

.mode-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px;
  border-radius: 14px;
  background: #28293a;
  border: 0.8px solid rgba(156, 114, 255, 0.35);
  color: #f6f5fc;
  text-align: left;
  cursor: pointer;
}

.mode-card:disabled {
  opacity: 0.5;
  border-color: rgba(255, 255, 255, 0.09);
  cursor: not-allowed;
}

.mode-icon {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #9c72ff 0%, #6b42e8 100%);
  color: #fff;
}

.mode-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.mode-copy strong {
  font-size: 14px;
  font-weight: 600;
  color: #f6f5fc;
}

.mode-copy span {
  font-size: 11px;
  color: #a09db6;
}

/* 对齐 Android QumiLiveEmptyCard */
.empty-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 22px 18px;
  border-radius: 16px;
  background: #1d1e2b;
  border: 0.7px solid rgba(255, 255, 255, 0.09);
  text-align: center;
}

.empty-icon {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(156, 114, 255, 0.14);
  border: 0.8px solid rgba(156, 114, 255, 0.28);
  color: #9c72ff;
}

.empty-card strong {
  font-size: 14px;
  font-weight: 600;
  color: #f6f5fc;
}

.empty-card p {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: #a09db6;
}

/* 对齐 Android CohostQueueCard */
.queue-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: 360px;
  overflow-y: auto;
}

.queue-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: 15px;
  background: #28293a;
  border: 0.7px solid rgba(255, 255, 255, 0.09);
}

.queue-main {
  display: flex;
  align-items: center;
  gap: 11px;
}

.queue-badge {
  width: 34px;
  height: 24px;
  border-radius: 999px;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 700;
}

.queue-badge.pending {
  background: rgba(156, 114, 255, 0.2);
  color: #9c72ff;
}

.queue-badge.connected {
  background: rgba(47, 210, 173, 0.18);
  color: #2fd2ad;
}

.queue-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.queue-info strong {
  font-size: 15px;
  font-weight: 600;
  color: #f6f5fc;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.queue-info span {
  font-size: 12px;
  color: #a09db6;
}

.queue-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

/* 对齐 Android QumiLiveActionPill */
.pill-btn {
  border-radius: 999px;
  padding: 8px 16px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  border: 0.8px solid rgba(255, 255, 255, 0.14);
  color: #f6f5fc;
  background: #2f3144;
  white-space: nowrap;
}

.pill-btn.sm {
  padding: 5px 12px;
  font-size: 12px;
}

.pill-btn.primary {
  background: linear-gradient(90deg, #9c72ff 0%, #6b42e8 100%);
  border-color: rgba(255, 255, 255, 0.22);
  color: #fff;
}

.pill-btn.destructive {
  background: #3a1e28;
  border-color: rgba(255, 117, 136, 0.35);
  color: #ff7588;
}

.pill-btn:disabled {
  background: #333447;
  border-color: rgba(255, 255, 255, 0.08);
  color: #8c89a3;
  cursor: not-allowed;
}
</style>
