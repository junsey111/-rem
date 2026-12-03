<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Info, RefreshCw, Swords, Tv, Video, X } from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import AuthedMedia from '@/components/AuthedMedia.vue';
import MainTabLayout from '@/layouts/MainTabLayout.vue';
import { useSessionStore } from '@/stores/session';
import type { BilldRoom, MatchInvitation } from '@/types/platform';

const router = useRouter();
const session = useSessionStore();

const rooms = ref<BilldRoom[]>([]);
const pkInvites = ref<MatchInvitation[]>([]);
const loading = ref(false);
const errorText = ref<string | null>(null);
const hostIntroRoom = ref<BilldRoom | null>(null);

const placeholderCovers = [
  '/assets/live_placeholder_1.jpg',
  '/assets/live_placeholder_2.jpg',
  '/assets/live_placeholder_3.jpg',
  '/assets/live_placeholder_4.jpg',
];

// 演示直播间（对齐 Android SampleRoomTitles & DemoLivePosters）
const sampleRooms = [
  { id: '0', title: '晚间聊天', poster: '/assets/qumi_demo_live_51287.jpg' },
  { id: '1', title: '心动点歌', poster: '/assets/qumi_demo_live_48036.jpg' },
  { id: '2', title: '一起听歌', poster: '/assets/qumi_demo_live_47971.jpg' },
  { id: '3', title: '舞台时刻', poster: '/assets/qumi_demo_live_41181.jpg' },
];

/** 按房间 ID 哈希稳定选取占位封面（对齐 Android Math.floorMod(room.stream.hashCode(), 4)） */
function roomPlaceholder(roomId: string, fallbackIndex: number): string {
  let hash = 0;
  for (let i = 0; i < roomId.length; i++) {
    hash = (hash * 31 + roomId.charCodeAt(i)) | 0;
  }
  const mod = ((hash % placeholderCovers.length) + placeholderCovers.length) % placeholderCovers.length;
  return placeholderCovers[mod] || placeholderCovers[fallbackIndex % placeholderCovers.length];
}

const hostIntroLevelLabel = computed(() => {
  const room = hostIntroRoom.value;
  if (!room) return '';
  if (room.creatorId !== session.user?.id) return '主播等级暂未公开';
  if (!session.level) return '等级信息暂不可用';
  return `主播等级 Lv.${session.level.creatorLevel}`;
});

function enterHostIntroRoom() {
  const room = hostIntroRoom.value;
  if (!room) return;
  hostIntroRoom.value = null;
  void router.push(`/room/${room.roomId}`);
}

async function refresh() {
  loading.value = true;
  errorText.value = null;
  try {
    const [list, invites] = await Promise.all([
      platformApi.liveRooms(),
      session.token ? platformApi.matchInvitations(session.token).catch(() => []) : Promise.resolve([]),
    ]);
    rooms.value = list;
    pkInvites.value = invites.filter((i) => i.status === 'PENDING');
  } catch (err) {
    errorText.value = err instanceof Error ? err.message : '加载失败';
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void refresh();
});
</script>

<template>
  <MainTabLayout>
    <div class="live-hall">
      <div class="hall-body qumi-container">
        <!-- 专属直播大厅顶部英雄区（对齐 MainActivity.kt LiveScreen） -->
        <section class="hall-hero-card">
          <div class="hero-copy">
            <h1 class="hero-title">现场直播大厅</h1>
            <p class="hero-subtitle">
              {{
                rooms.length > 0
                  ? `${rooms.length} 位主播正在现场互动`
                  : '连麦互动 · 一键开启专属直播间'
              }}
            </p>
          </div>

          <button
            type="button"
            class="hero-refresh-circle qumi-press"
            aria-label="刷新直播"
            :disabled="loading"
            @click="refresh"
          >
            <RefreshCw :size="19" :class="{ spin: loading }" />
          </button>

          <button
            type="button"
            class="live-start-pill qumi-press"
            @click="router.push('/live/create')"
          >
            <Video :size="18" />
            <span>发起直播</span>
          </button>
        </section>

        <!-- 待响应主播 PK 邀请提示 -->
        <div v-if="pkInvites.length > 0" class="pk-invite-banner">
          <Swords :size="16" />
          <span>收到 {{ pkInvites.length }} 条待响应的主播 PK 邀请，开播进入房间后即可接受</span>
        </div>

        <!-- 骨架屏（对齐 QumiCardGridSkeleton） -->
        <div v-if="loading && rooms.length === 0" class="room-grid">
          <div v-for="i in 4" :key="i" class="skeleton-card qumi-skeleton" />
        </div>

        <!-- 错误提示卡片（对齐 QumiStatusCard） -->
        <div v-if="errorText" class="status-wrap">
          <div class="qumi-status-card">
            <div class="status-icon-circle">
              <Info :size="26" />
            </div>
            <h3>{{ rooms.length === 0 ? '直播服务暂时无法连接' : '直播列表未更新' }}</h3>
            <p>{{ rooms.length === 0 ? '下拉刷新或点击右侧重试连接' : errorText }}</p>
            <button type="button" class="status-action-btn qumi-press" @click="refresh">
              重试
            </button>
          </div>
        </div>

        <!-- 无在线房间时展示推荐演示直播间（对齐 LiveScreen L3051-3062） -->
        <template v-if="!loading && rooms.length === 0">
          <div class="demo-sec-head">
            <h2>推荐演示直播间</h2>
            <p>当前暂无在线房间，可先体验演示现场或点击「发起直播」</p>
          </div>

          <div class="room-grid">
            <button
              v-for="(sample, idx) in sampleRooms"
              :key="sample.id"
              type="button"
              class="sample-room-tile qumi-press"
              @click="router.push(`/demo-room/${idx}`)"
            >
              <img :src="sample.poster" :alt="sample.title" class="tile-fallback-img" />
              <div class="room-tile-scrim sample-scrim" />
              <span class="sample-pill">演示</span>
              <div class="sample-tile-title">{{ sample.title }}</div>
            </button>
          </div>
        </template>

        <!-- 在线直播间网格（对齐 RoomTile） -->
        <div v-if="rooms.length > 0" class="room-grid">
          <div
            v-for="(room, idx) in rooms"
            :key="room.roomId"
            class="room-tile qumi-press"
            role="button"
            tabindex="0"
            @click="router.push(`/room/${room.roomId}`)"
          >
            <img
              :src="roomPlaceholder(room.roomId, idx)"
              :alt="room.title"
              class="tile-fallback-img"
            />
            <AuthedMedia
              v-if="room.coverPath"
              :src="room.coverPath"
              kind="image"
              :alt="room.title"
              class="tile-media"
            />
            <div class="room-tile-scrim" />

            <span class="live-status-pill">
              <span class="live-dot" />
              <span>直播中</span>
            </span>

            <!-- 右上角主播头像介绍入口 -->
            <button
              type="button"
              class="host-avatar-trigger qumi-press"
              :aria-label="`查看${room.host}的介绍`"
              @click.stop="hostIntroRoom = room"
            >
              <img
                :src="roomPlaceholder(room.roomId, idx)"
                :alt="room.host"
                class="host-trigger-fallback"
              />
              <AuthedMedia
                v-if="room.coverPath"
                :src="room.coverPath"
                kind="image"
                :alt="room.host"
                class="host-trigger-cover"
              />
            </button>

            <div class="room-tile-meta">
              <div class="room-tile-host">{{ room.host }}</div>
              <div class="room-tile-title">{{ room.title }}</div>
            </div>
          </div>
        </div>
      </div>

      <!-- 主播介绍全屏弹窗（对齐 HostIntroductionPage） -->
      <Teleport to="body">
        <div v-if="hostIntroRoom" class="host-intro-overlay" role="dialog" aria-modal="true">
          <div class="host-intro-topbar">
            <button
              type="button"
              class="close-icon-btn qumi-press"
              aria-label="关闭主播介绍"
              @click="hostIntroRoom = null"
            >
              <X :size="22" />
            </button>
            <h2>主播介绍</h2>
          </div>
          <div class="host-intro-content qumi-container">
            <div class="host-intro-cover">
              <AuthedMedia
                v-if="hostIntroRoom.coverPath"
                :src="hostIntroRoom.coverPath"
                kind="image"
                :alt="hostIntroRoom.host"
                class="host-cover-img"
              />
              <div v-else class="host-cover-empty">
                <Tv :size="32" color="#CCD2DC" />
                <span>暂无封面</span>
              </div>
            </div>
            <h3 class="host-intro-name">{{ hostIntroRoom.host || '未设置昵称' }}</h3>
            <p class="host-intro-meta">账号 ID {{ hostIntroRoom.creatorId }}</p>
            <p class="host-intro-meta">{{ hostIntroLevelLabel }}</p>
            <p class="host-intro-live">正在直播：{{ hostIntroRoom.title }}</p>
            <p class="host-intro-note">简介、粉丝和收益没有公开数据，这里不会补写。</p>
            <button
              type="button"
              class="host-enter-btn qumi-press"
              @click="enterHostIntroRoom"
            >
              进入直播间
            </button>
          </div>
        </div>
      </Teleport>
    </div>
  </MainTabLayout>
</template>

<style scoped>
.live-hall {
  min-height: 100%;
  background: var(--canvas, #f5f6f8);
  padding-top: var(--safe-top);
}

.hall-body {
  padding: 12px 16px 28px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* 顶部英雄卡（对齐 LiveScreen L3010-3037） */
.hall-hero-card {
  border-radius: 18px;
  border: 1px solid var(--card-border, #ebeff5);
  background: linear-gradient(135deg, #f3eaff 0%, #eaf3ff 50%, #ffebf2 100%);
  padding: 14px 16px;
  display: flex;
  align-items: center;
  gap: 10px;
}

.hero-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.hero-title {
  margin: 0;
  color: var(--ink, #171a20);
  font-size: 20px;
  font-weight: 700;
  line-height: 1.2;
}

.hero-subtitle {
  margin: 0;
  color: var(--muted, #6b7382);
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.hero-refresh-circle {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.72);
  color: var(--ink, #171a20);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.live-start-pill {
  height: 36px;
  padding: 0 14px;
  border-radius: 999px;
  background: linear-gradient(90deg, #8c63f6 0%, #7044d8 100%);
  color: #ffffff;
  font-size: 13px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.pk-invite-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border-radius: 14px;
  background: #fff4e8;
  border: 1px solid #ffd5a8;
  color: #b45309;
  font-size: 13px;
  font-weight: 600;
}

.demo-sec-head {
  padding: 6px 0 2px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.demo-sec-head h2 {
  margin: 0;
  color: var(--ink, #171a20);
  font-size: 15px;
  font-weight: 600;
}

.demo-sec-head p {
  margin: 0;
  color: var(--muted, #6b7382);
  font-size: 12px;
}

/* 响应式网格 */
.room-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

@media (min-width: 600px) {
  .room-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (min-width: 840px) {
  .room-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.skeleton-card {
  aspect-ratio: 0.76;
  border-radius: 18px;
}

.room-tile,
.sample-room-tile {
  position: relative;
  width: 100%;
  aspect-ratio: 0.76;
  border-radius: 18px;
  overflow: hidden;
  background: #282d3b;
  border: 1px solid rgba(255, 255, 255, 0.2);
  text-align: left;
  padding: 0;
  cursor: pointer;
}

.sample-room-tile {
  border-color: rgba(255, 255, 255, 0.16);
}

.tile-fallback-img,
.tile-media {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.room-tile-scrim {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 46%;
  background: linear-gradient(180deg, transparent 0%, rgba(0, 0, 0, 0.8) 100%);
}

.sample-scrim {
  background: linear-gradient(180deg, transparent 0%, rgba(0, 0, 0, 0.78) 100%);
}

.live-status-pill {
  position: absolute;
  top: 10px;
  left: 10px;
  padding: 4px 8px;
  border-radius: 999px;
  background: var(--live, #e94755);
  color: #ffffff;
  font-size: 11px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.live-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #ffffff;
}

.host-avatar-trigger {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 38px;
  height: 38px;
  padding: 2px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.92);
  overflow: hidden;
}

.host-trigger-fallback,
.host-trigger-cover {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
}

.room-tile-meta {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 12px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.room-tile-host {
  color: rgba(255, 255, 255, 0.86);
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.room-tile-title,
.sample-tile-title {
  color: #ffffff;
  font-size: 15px;
  font-weight: 600;
  line-height: 1.3;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.sample-pill {
  position: absolute;
  top: 10px;
  left: 10px;
  padding: 4px 9px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.56);
  border: 1px solid rgba(255, 255, 255, 0.16);
  color: #ffffff;
  font-size: 11px;
  font-weight: 500;
}

.sample-tile-title {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 12px;
}

/* 状态卡片 */
.status-wrap {
  padding: 16px 0;
  display: flex;
  justify-content: center;
}

.qumi-status-card {
  width: 100%;
  max-width: 360px;
  background: #ffffff;
  border: 1px solid var(--card-border, #ebeff5);
  border-radius: 18px;
  padding: 28px 24px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 10px;
}

.status-icon-circle {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background: var(--accent-soft, #f1ecff);
  color: var(--accent, #7044d8);
  display: flex;
  align-items: center;
  justify-content: center;
}

.qumi-status-card h3 {
  margin: 0;
  color: var(--ink, #171a20);
  font-size: 16px;
  font-weight: 600;
}

.qumi-status-card p {
  margin: 0;
  color: var(--muted, #6b7382);
  font-size: 13px;
  line-height: 1.45;
}

.status-action-btn {
  margin-top: 4px;
  height: 42px;
  padding: 0 24px;
  border-radius: 999px;
  background: var(--accent, #7044d8);
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
}

/* 主播介绍全屏弹窗 */
.host-intro-overlay {
  position: fixed;
  inset: 0;
  z-index: 960;
  background: var(--surface, #ffffff);
  display: flex;
  flex-direction: column;
  padding-top: var(--safe-top);
}

.host-intro-topbar {
  height: 54px;
  padding: 0 12px 0 8px;
  display: flex;
  align-items: center;
  gap: 6px;
}

.close-icon-btn {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--ink, #171a20);
}

.host-intro-topbar h2 {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  color: var(--ink, #171a20);
}

.host-intro-content {
  flex: 1;
  overflow-y: auto;
  padding: 8px 20px 28px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.host-intro-cover {
  width: 100%;
  height: 280px;
  border-radius: 16px;
  overflow: hidden;
  background: #252a32;
  display: flex;
  align-items: center;
  justify-content: center;
}

.host-cover-img {
  width: 100%;
  height: 100%;
}

.host-cover-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  color: #ccd2dc;
  font-size: 13px;
}

.host-intro-name {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  color: var(--ink, #171a20);
}

.host-intro-meta {
  margin: 0;
  font-size: 14px;
  color: var(--muted, #6b7382);
}

.host-intro-live {
  margin: 0;
  font-size: 16px;
  color: var(--ink, #171a20);
}

.host-intro-note {
  margin: 0;
  font-size: 14px;
  color: var(--muted, #6b7382);
}

.host-enter-btn {
  margin-top: 8px;
  height: 46px;
  border-radius: 999px;
  background: var(--accent, #7044d8);
  color: #ffffff;
  font-size: 15px;
  font-weight: 600;
}

.spin {
  animation: qumi-spin 0.9s linear infinite;
}

@keyframes qumi-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
