<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Swords, Tv } from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import BottomSheet from '@/components/BottomSheet.vue';
import UserAvatar from '@/components/UserAvatar.vue';
import { useSessionStore } from '@/stores/session';
import type { BilldRoom, LiveMatchScore, MatchInvitation } from '@/types/platform';

const props = defineProps<{
  open: boolean;
  liveId: string;
  activeMatch: LiveMatchScore | null;
}>();

const emit = defineEmits<{
  dismiss: [];
  updated: [];
}>();

const session = useSessionStore();
const loading = ref(false);
const busy = ref(false);
const liveRooms = ref<BilldRoom[]>([]);
const invitations = ref<MatchInvitation[]>([]);
const opponentIdInput = ref('');
const durationMinutes = ref(5);

const isOpenMatch = computed(() => Boolean(props.activeMatch && props.activeMatch.status === 'OPEN'));

const otherRooms = computed(() =>
  liveRooms.value.filter(
    (r) => r.roomId !== props.liveId && r.creatorId !== session.user?.id,
  ),
);

const pendingInvites = computed(() =>
  invitations.value.filter(
    (inv) =>
      inv.status === 'PENDING' && String(inv.opponentLiveId) === String(props.liveId),
  ),
);

const sheetBadge = computed(() => {
  if (isOpenMatch.value) return '对战中';
  if (pendingInvites.value.length > 0) return `${pendingInvites.value.length} 条邀请`;
  return undefined;
});

/** 将我方/对方钻石按当前直播间视角对齐 */
const matchScorePair = computed(() => {
  const m = props.activeMatch;
  if (!m) return { self: 0, opponent: 0 };
  const selfIsInitiator = String(m.initiatorLiveId) === String(props.liveId);
  return {
    self: selfIsInitiator ? m.initiatorDiamonds : m.opponentDiamonds,
    opponent: selfIsInitiator ? m.opponentDiamonds : m.initiatorDiamonds,
  };
});

/** 从在线房间列表中匹配发起邀请的主播昵称（对齐 Android LivePkSheetPanel） */
function resolveInviteHost(inv: MatchInvitation): string {
  const matched =
    liveRooms.value.find((r) => r.creatorId === inv.initiatorCreatorId) ||
    liveRooms.value.find((r) => String(r.roomId) === String(inv.initiatorLiveId));
  return matched?.host || `房间 #${inv.initiatorLiveId}`;
}

async function refresh() {
  if (!session.token) return;
  loading.value = true;
  try {
    const [rooms, invs] = await Promise.all([
      platformApi.liveRooms().catch(() => []),
      platformApi.matchInvitations(session.token).catch(() => []),
    ]);
    liveRooms.value = rooms;
    invitations.value = invs;
  } finally {
    loading.value = false;
  }
}

async function sendInvite(targetLiveId: string) {
  const numTarget = Number(targetLiveId);
  const myLiveId = Number(props.liveId);
  if (!session.token || !numTarget || !myLiveId || busy.value) return;
  busy.value = true;
  try {
    await platformApi.sendMatchInvitation(
      session.token,
      myLiveId,
      numTarget,
      durationMinutes.value,
    );
    session.showToast('PK 邀请已发送');
    opponentIdInput.value = '';
    await refresh();
    emit('updated');
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '发起 PK 邀请失败');
  } finally {
    busy.value = false;
  }
}

async function respondInvite(id: string, accept: boolean) {
  if (!session.token || busy.value) return;
  busy.value = true;
  try {
    await platformApi.respondMatchInvitation(session.token, id, accept);
    session.showToast(accept ? '已接受 PK，对战开始！' : '已拒绝 PK 邀请');
    await refresh();
    emit('updated');
    if (accept) emit('dismiss');
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '响应邀请失败');
  } finally {
    busy.value = false;
  }
}

async function handleCloseMatch() {
  if (!session.token || !props.activeMatch || busy.value) return;
  busy.value = true;
  try {
    await platformApi.closeMatch(session.token, props.activeMatch.matchId);
    session.showToast('本局 PK 已结束');
    emit('updated');
    emit('dismiss');
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '结束 PK 失败');
  } finally {
    busy.value = false;
  }
}

watch(
  () => props.open,
  (val) => {
    if (val) void refresh();
  },
  { immediate: true },
);
</script>

<template>
  <BottomSheet
    :open="open"
    :title="isOpenMatch ? 'PK 管理' : '邀请主播 PK'"
    :subtitle="
      isOpenMatch
        ? '当前已有 PK 进行中，请先结束本场对战'
        : '选择对战时长并向在线主播发起 PK 挑战'
    "
    :badge="sheetBadge"
    :dismiss-enabled="!busy"
    dark
    @dismiss="emit('dismiss')"
  >
    <div class="pk-wrap">
      <!-- 未开战：PK 时长选择胶囊 [2, 3, 5, 10] -->
      <template v-if="!isOpenMatch">
        <div class="duration-row">
          <span class="duration-label">PK 时长</span>
          <button
            v-for="m in [2, 3, 5, 10]"
            :key="m"
            type="button"
            class="choice-pill qumi-press"
            :class="{ selected: durationMinutes === m }"
            @click="durationMinutes = m"
          >
            {{ m }}分钟
          </button>
        </div>

        <!-- 保留按直播间 ID 手动邀请快捷栏 -->
        <form class="manual-form" @submit.prevent="sendInvite(opponentIdInput)">
          <input
            v-model="opponentIdInput"
            type="text"
            inputmode="numeric"
            placeholder="输入对方直播间 ID 快速邀请"
            class="pk-input"
          />
          <button
            type="submit"
            class="pill-btn primary qumi-press"
            :disabled="!opponentIdInput.trim() || busy"
          >
            邀请
          </button>
        </form>
      </template>

      <!-- 进行中：比分卡 + 结束 PK 警示按钮 -->
      <template v-else-if="activeMatch">
        <div class="active-card">
          <div class="active-head">
            <Swords :size="16" color="#ff7588" />
            <strong>PK 对战进行中</strong>
          </div>
          <p class="active-score">
            我方贡献 {{ matchScorePair.self }} 钻 · 对手 {{ matchScorePair.opponent }} 钻
          </p>
        </div>
        <button
          type="button"
          class="pill-btn danger-solid full qumi-press"
          :disabled="busy"
          @click="handleCloseMatch"
        >
          {{ busy ? '处理中…' : '结束 PK，继续直播' }}
        </button>
      </template>

      <!-- 收到的 PK 邀请与在线对手列表 -->
      <div v-if="loading && pendingInvites.length === 0 && otherRooms.length === 0" class="empty-card">
        <span class="empty-icon"><Tv :size="22" /></span>
        <strong>正在读取在线主播…</strong>
        <p>请稍候</p>
      </div>

      <div v-else-if="pendingInvites.length === 0 && otherRooms.length === 0" class="empty-card">
        <span class="empty-icon"><Tv :size="22" /></span>
        <strong>暂无可邀请的主播</strong>
        <p>当前没有其他在线开播的主播，请稍后再试</p>
      </div>

      <div v-else class="pk-scroll">
        <!-- 收到的 PK 邀请卡片（cardBgElevated） -->
        <div v-for="inv in pendingInvites" :key="`inv-${inv.id}`" class="invite-card">
          <div class="invite-top">
            <UserAvatar :name="resolveInviteHost(inv)" :size="38" />
            <div class="invite-info">
              <strong>{{ resolveInviteHost(inv) }} 邀请你 PK</strong>
              <span>对战时长 {{ inv.durationMinutes }} 分钟</span>
            </div>
          </div>
          <div class="invite-actions">
            <button
              type="button"
              class="pill-btn destructive qumi-press"
              :disabled="busy"
              @click="respondInvite(inv.id, false)"
            >
              婉拒
            </button>
            <button
              type="button"
              class="pill-btn primary qumi-press"
              :disabled="busy || isOpenMatch"
              @click="respondInvite(inv.id, true)"
            >
              接受 PK
            </button>
          </div>
        </div>

        <!-- 在线主播列表（cardBg） -->
        <div v-for="r in otherRooms" :key="r.roomId" class="opponent-card">
          <UserAvatar :avatar="r.coverPath" :name="r.host" :size="40" />
          <div class="opponent-info">
            <strong>{{ r.host }}</strong>
            <span>{{ r.title }}</span>
          </div>
          <button
            type="button"
            class="pill-btn primary qumi-press"
            :disabled="isOpenMatch || busy"
            @click="sendInvite(r.roomId)"
          >
            邀请
          </button>
        </div>
      </div>
    </div>
  </BottomSheet>
</template>

<style scoped>
.pk-wrap {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-bottom: 6px;
}

.duration-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.duration-label {
  font-size: 12px;
  font-weight: 500;
  color: #a09db6;
  margin-right: 4px;
}

/* 对齐 Android QumiLiveChoicePill */
.choice-pill {
  padding: 8px 15px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 500;
  color: #a09db6;
  background: #28293a;
  border: 0.7px solid rgba(255, 255, 255, 0.09);
  cursor: pointer;
}

.choice-pill.selected {
  background: linear-gradient(90deg, #9c72ff 0%, #6b42e8 100%);
  border: 1px solid rgba(255, 255, 255, 0.28);
  color: #fff;
  font-weight: 600;
}

.manual-form {
  display: flex;
  gap: 8px;
  align-items: center;
}

.pk-input {
  flex: 1;
  min-width: 0;
  height: 38px;
  padding: 0 12px;
  border-radius: 12px;
  border: 0.7px solid rgba(255, 255, 255, 0.1);
  background: #28293a;
  color: #f6f5fc;
  font-size: 13px;
  outline: none;
}

.pk-input::placeholder {
  color: #7b7892;
}

.active-card {
  padding: 13px 14px;
  border-radius: 15px;
  background: #322e4a;
  border: 0.8px solid rgba(255, 117, 136, 0.35);
}

.active-head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  color: #f6f5fc;
}

.active-score {
  margin: 6px 0 0;
  font-size: 12px;
  color: #a09db6;
}

.pk-scroll {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: 340px;
  overflow-y: auto;
}

/* 对齐 Android QumiLivePalette.cardBgElevated 邀请卡 */
.invite-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: 15px;
  background: #322e4a;
  border: 0.8px solid rgba(156, 114, 255, 0.35);
}

.invite-top {
  display: flex;
  align-items: center;
  gap: 10px;
}

.invite-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.invite-info strong {
  font-size: 14px;
  font-weight: 600;
  color: #f6f5fc;
}

.invite-info span {
  font-size: 12px;
  color: #f3c667;
}

.invite-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

/* 对齐 Android QumiLivePalette.cardBg 主播卡 */
.opponent-card {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 11px 13px;
  border-radius: 15px;
  background: #28293a;
  border: 0.7px solid rgba(255, 255, 255, 0.09);
}

.opponent-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.opponent-info strong {
  font-size: 14px;
  font-weight: 600;
  color: #f6f5fc;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.opponent-info span {
  font-size: 12px;
  color: #a09db6;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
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

.pill-btn.full {
  width: 100%;
}

.pill-btn.primary {
  background: linear-gradient(90deg, #9c72ff 0%, #6b42e8 100%);
  border-color: rgba(255, 255, 255, 0.22);
  color: #fff;
}

.pill-btn.danger-solid {
  background: linear-gradient(90deg, #ff5e73 0%, #d6334c 100%);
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
