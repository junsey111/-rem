<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  ChevronDown,
  ChevronUp,
  Heart,
  Mail,
  Megaphone,
  MessageSquare,
  Mic,
  Play,
  Volume2,
  VolumeX,
  X,
} from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import BottomSheet from '@/components/BottomSheet.vue';
import GiftCelebration from '@/components/GiftCelebration.vue';
import GiftPickerSheet from '@/components/GiftPickerSheet.vue';
import { DEMO_GIFT_CATALOG, mergeDemoGiftCatalog } from '@/services/giftAssets';
import { useSessionStore } from '@/stores/session';
import type { DemoPreviewRoom, Gift } from '@/types/platform';

const route = useRoute();
const router = useRouter();
const session = useSessionStore();

// 对齐 Android LIVE_ENTRY_NOTICE（LiveRoomChrome.kt）
const LIVE_ENTRY_NOTICE =
  '平台倡导绿色直播，严禁低俗、涉政、涉赌、诈骗、违规引流或私下交易等行为。请文明互动，理性消费。';

// 5 个本地演播室演示间（4 单人 + 第 5 个 2x2 多人连麦演示间，对齐 QumiSampleLiveViewer）
const demoRooms: DemoPreviewRoom[] = [
  {
    id: '0',
    title: '晚间聊天',
    host: '小橙',
    videoUrl: '/assets/qumi_demo_live_51287.mp4',
    posterUrl: '/assets/qumi_demo_live_51287.jpg',
    viewers: 28,
    welcome: '晚上好，来聊聊天吧',
  },
  {
    id: '1',
    title: '心动点歌',
    host: '阿宁',
    videoUrl: '/assets/qumi_demo_live_48036.mp4',
    posterUrl: '/assets/qumi_demo_live_48036.jpg',
    viewers: 46,
    welcome: '想听什么歌？告诉我',
  },
  {
    id: '2',
    title: '一起听歌',
    host: '小夏',
    videoUrl: '/assets/qumi_demo_live_47971.mp4',
    posterUrl: '/assets/qumi_demo_live_47971.jpg',
    viewers: 19,
    welcome: '欢迎来到我的直播间',
  },
  {
    id: '3',
    title: '舞台时刻',
    host: '小伊',
    videoUrl: '/assets/qumi_demo_live_41181.mp4',
    posterUrl: '/assets/qumi_demo_live_41181.jpg',
    viewers: 35,
    welcome: '今天一起分享好心情',
  },
  {
    id: '4',
    title: '多人连麦演示',
    host: '小橙',
    videoUrl: '/assets/qumi_demo_live_51287.mp4',
    posterUrl: '/assets/qumi_demo_live_51287.jpg',
    viewers: 128,
    welcome: '欢迎来到多人直播间，点击各主播画面查看主页',
    multi: true,
  },
];

// 多人连麦 2x2 网格席位（对齐 LiveMosaic.kt）
const mosaicSlots = [
  { name: '小橙', poster: '/assets/qumi_demo_live_51287.jpg', video: '/assets/qumi_demo_live_51287.mp4' },
  { name: '阿宁', poster: '/assets/qumi_demo_live_48036.jpg', video: '/assets/qumi_demo_live_48036.mp4' },
  { name: '小夏', poster: '/assets/qumi_demo_live_47971.jpg', video: '/assets/qumi_demo_live_47971.mp4' },
  { name: '小伊', poster: '/assets/qumi_demo_live_41181.jpg', video: '/assets/qumi_demo_live_41181.mp4' },
];

// 演示直播间观众与贵族徽章映射（对齐 QumiSampleLiveViewer & qumiLevelBadge）
const demoViewers = [
  { name: '小柚', avatar: '/assets/qumi_demo_live_51287.jpg', level: 5 },
  { name: '晚风', avatar: '/assets/qumi_demo_live_48036.jpg', level: 4 },
  { name: '阿琪', avatar: '/assets/qumi_demo_live_47971.jpg', level: 3 },
  { name: '星星', avatar: '/assets/qumi_demo_live_41181.jpg', level: 2 },
  { name: '小鹿', avatar: '/assets/qumi_demo_live_51287.jpg', level: 1 },
];

function levelBadgeIcon(level: number): string {
  const clamped = Math.max(1, Math.min(6, level));
  const map: Record<number, string> = {
    1: '/assets/qumi_noble_knight.png',
    2: '/assets/qumi_noble_viscount.png',
    3: '/assets/qumi_noble_marquis.png',
    4: '/assets/qumi_noble_earl.png',
    5: '/assets/qumi_noble_duke.png',
    6: '/assets/qumi_noble_king.png',
  };
  return map[clamped];
}

// 演示贡献榜单（对齐 DemoRankPanel）
const rankPeriod = ref<'日榜' | '周榜' | '月榜'>('日榜');
const rankNames = ['小柚', '晚风', '阿琪', '星星', '小鹿'];
const rankScoreMap: Record<'日榜' | '周榜' | '月榜', number[]> = {
  日榜: [520, 280, 131, 88, 52],
  周榜: [3120, 1850, 960, 520, 300],
  月榜: [12800, 9760, 5200, 3200, 1880],
};

const currentIndex = ref(Math.max(0, Math.min(demoRooms.length - 1, Number(route.params.index || 0))));
const currentRoom = computed(() => demoRooms[currentIndex.value]);
const isPreview = ref(route.query.preview === '1');

const videoEl = ref<HTMLVideoElement | null>(null);
const muted = ref(true);
const likes = ref(126);
const liked = ref(false);
const hostFollowed = ref(false);
const showEntryNotice = ref(true);

const messages = ref<Array<{ id: number; name: string; text: string }>>([]);
const commentOpen = ref(false);
const draft = ref('');
const commentInputRef = ref<HTMLInputElement | null>(null);

async function openCommentComposer() {
  commentOpen.value = true;
  await nextTick();
  commentInputRef.value?.focus({ preventScroll: true });
}

// 双击漂浮爱心动画队列（对齐 DemoLikeHeartBurst）
interface HeartBurst {
  id: number;
  x: number;
  y: number;
}
const heartBursts = ref<HeartBurst[]>([]);
let burstSeq = 0;

// 弹窗/抽屉控制
type DemoPanel = null | 'rank' | 'cohost' | 'viewers' | 'profile' | 'message';
const activePanel = ref<DemoPanel>(null);
const selectedHostProfile = ref<{ name: string; poster: string }>({ name: '', poster: '' });
const announcementOpen = ref(false);

// 连麦队列状态（对齐 DemoCohostPanel）
const cohostQueue = ['小柚', '晚风', '阿琪'];
const cohostQueued = ref(false);
const cohostProgress = ref(0);
const visibleCohostQueue = computed(() => cohostQueue.slice(cohostProgress.value));

// 礼物
const gifts = ref<Gift[]>(DEMO_GIFT_CATALOG);
const giftPickerOpen = ref(false);
const selectedGiftId = ref<string | null>(DEMO_GIFT_CATALOG[0]?.id || null);
const celebrationGift = ref<Gift | null>(null);
const celebrationNonce = ref(0);

let noticeTimer: number | null = null;
let commentTimer: number | null = null;

function scheduleEntryNoticeHide() {
  if (noticeTimer !== null) window.clearTimeout(noticeTimer);
  showEntryNotice.value = true;
  noticeTimer = window.setTimeout(() => {
    showEntryNotice.value = false;
    noticeTimer = null;
  }, 12000);
}

function resetRoomState() {
  likes.value = 126 + currentIndex.value * 17;
  liked.value = false;
  hostFollowed.value = false;
  cohostQueued.value = false;
  cohostProgress.value = 0;
  selectedHostProfile.value = { name: currentRoom.value.host, poster: currentRoom.value.posterUrl };
  messages.value = [
    { id: 1, name: '我', text: '进入直播间' },
    { id: 2, name: currentRoom.value.host, text: currentRoom.value.welcome },
    { id: 3, name: '小柚', text: '主播晚上好～' },
  ];
  scheduleEntryNoticeHide();
}

function switchRoom(delta: number) {
  currentIndex.value = (currentIndex.value + delta + demoRooms.length) % demoRooms.length;
  resetRoomState();
}

function toggleAudio() {
  const el = videoEl.value;
  if (!el) return;
  el.muted = !el.muted;
  muted.value = el.muted;
  void el.play().catch(() => {});
}

function triggerLikeBurst(event?: MouseEvent) {
  likes.value++;
  liked.value = true;
  const x = event ? event.clientX : window.innerWidth * 0.5;
  const y = event ? event.clientY : window.innerHeight * 0.55;
  const id = ++burstSeq;
  heartBursts.value = [...heartBursts.value, { id, x, y }];
  window.setTimeout(() => {
    heartBursts.value = heartBursts.value.filter((b) => b.id !== id);
  }, 950);
}

function sendComment() {
  const text = draft.value.trim();
  if (!text) return;
  messages.value = [...messages.value.slice(-15), { id: Date.now(), name: '我', text }];
  draft.value = '';
  commentOpen.value = false;
}

function openProfile(name = currentRoom.value.host, poster = currentRoom.value.posterUrl) {
  selectedHostProfile.value = { name, poster };
  activePanel.value = 'profile';
}

function sendDemoGift() {
  const chosen = gifts.value.find((g) => g.id === selectedGiftId.value);
  if (!chosen) return;
  giftPickerOpen.value = false;
  celebrationGift.value = chosen;
  celebrationNonce.value++;
  messages.value = [
    ...messages.value.slice(-15),
    { id: Date.now(), name: '我', text: `赠送了 ${chosen.name}（演示）` },
  ];
}

const autoComments = ['这个画面好美', '今天聊什么呀？', '刚进来，先听一会儿'];

onMounted(() => {
  resetRoomState();
  void platformApi
    .giftCatalog()
    .then((list) => {
      gifts.value = mergeDemoGiftCatalog(list);
    })
    .catch(() => {});

  let seq = 0;
  commentTimer = window.setInterval(() => {
    if (isPreview.value) return;
    messages.value = [
      ...messages.value.slice(-15),
      { id: Date.now(), name: '观众演示', text: autoComments[seq++ % autoComments.length] },
    ];
  }, 6000);
});

onBeforeUnmount(() => {
  if (commentTimer !== null) window.clearInterval(commentTimer);
  if (noticeTimer !== null) window.clearTimeout(noticeTimer);
});
</script>

<template>
  <div class="demo-room" @dblclick="triggerLikeBurst">
    <!-- 舞台区：单主播视频 或 第 5 间 2x2 多人连麦马赛克（对齐 LiveMosaic.kt） -->
    <div v-if="currentRoom.multi" class="mosaic-stage">
      <button
        v-for="slot in mosaicSlots"
        :key="slot.name"
        type="button"
        class="mosaic-tile"
        @click.stop="openProfile(slot.name, slot.poster)"
      >
        <video
          :src="slot.video"
          :poster="slot.poster"
          autoplay
          loop
          playsinline
          webkit-playsinline
          :muted="muted"
          class="mosaic-video"
        />
        <span class="mosaic-host-tag">{{ slot.name }}</span>
      </button>
    </div>

    <video
      v-else
      ref="videoEl"
      :key="currentRoom.id"
      :src="currentRoom.videoUrl"
      :poster="currentRoom.posterUrl"
      class="room-video"
      autoplay
      loop
      playsinline
      webkit-playsinline
      :muted="muted"
    />

    <div class="stage-scrim" />

    <!-- 双击漂浮多颗爱心动画（对齐 DemoLikeHeartBurst） -->
    <div v-for="burst in heartBursts" :key="burst.id" class="heart-burst" :style="{ left: `${burst.x}px`, top: `${burst.y}px` }">
      <Heart class="burst-heart h1" :size="36" fill="#FF4D88" color="#FF4D88" />
      <Heart class="burst-heart h2" :size="24" fill="#FF79A8" color="#FF79A8" />
      <Heart class="burst-heart h3" :size="20" fill="#FFB3CC" color="#FFB3CC" />
    </div>

    <!-- ==================== 预览覆盖层（对齐 QumiSampleLiveViewer preview=true） ==================== -->
    <template v-if="isPreview">
      <header class="preview-topbar">
        <button type="button" class="circle-glass qumi-press" aria-label="返回" @click="router.back()">
          <X :size="18" />
        </button>
        <div class="preview-tabs">
          <button type="button" class="p-tab" @click="router.push('/videos')">视频</button>
          <button type="button" class="p-tab active">
            <span>直播</span>
            <span class="p-dot" />
          </button>
        </div>
        <span class="topbar-spacer" />
      </header>

      <div class="preview-center">
        <button type="button" class="live-enter-btn qumi-press" @click="isPreview = false">
          <Play :size="18" fill="#ffffff" />
          <span>点击进入直播间</span>
        </button>
      </div>

      <div class="preview-bottom">
        <span class="preview-live-badge">直播中</span>
        <div class="preview-host">@{{ currentRoom.host }}</div>
        <div class="preview-title">{{ currentRoom.title }}</div>
      </div>
    </template>

    <!-- ==================== 完整直播间 UI（对齐 LiveRoomChrome & QumiSampleLiveViewer） ==================== -->
    <template v-else>
      <header class="top-header-wrap">
        <div class="top-row">
          <!-- 主播胶囊：头像 + 主播名 + 本场点赞 + 关注按钮 -->
          <div class="host-pill">
            <button type="button" class="host-click" @click="openProfile()">
              <img :src="currentRoom.posterUrl" alt="" class="host-avatar" />
              <div class="host-meta">
                <div class="host-name">{{ currentRoom.host }}</div>
                <div class="host-sub">{{ likes }} 本场点赞</div>
              </div>
            </button>
            <button
              type="button"
              class="follow-pill qumi-press"
              :class="{ followed: hostFollowed }"
              @click="hostFollowed = !hostFollowed"
            >
              {{ hostFollowed ? '已关注' : '关注' }}
            </button>
          </div>

          <!-- 右侧：前 3 位观众重叠头像 + 观众人数胶囊 + 静音 + 关闭 -->
          <div class="top-actions">
            <button type="button" class="audience-cluster" @click="activePanel = 'viewers'">
              <img
                v-for="(v, i) in demoViewers.slice(0, 3)"
                :key="v.name"
                :src="v.avatar"
                alt=""
                class="stack-avatar"
                :style="{ marginLeft: i === 0 ? '0px' : '-7px' }"
              />
            </button>
            <button type="button" class="viewer-count-pill qumi-press" @click="activePanel = 'viewers'">
              {{ currentRoom.viewers }}
            </button>
            <button
              v-if="!currentRoom.multi"
              type="button"
              class="circle-glass qumi-press"
              aria-label="音量开关"
              @click="toggleAudio"
            >
              <VolumeX v-if="muted" :size="16" />
              <Volume2 v-else :size="16" />
            </button>
            <button type="button" class="circle-glass qumi-press" aria-label="退出直播间" @click="router.back()">
              <X :size="17" />
            </button>
          </div>
        </div>

        <!-- 第二行快捷药丸：榜单 · 公告 · 演示房间号 -->
        <div class="second-header-row">
          <button type="button" class="glass-chip qumi-press" @click="activePanel = 'rank'">
            榜单
          </button>
          <button type="button" class="glass-chip qumi-press" @click="announcementOpen = true">
            公告
          </button>
          <span class="demo-tag-chip">演示 {{ currentIndex + 1 }}/{{ demoRooms.length }}</span>
        </div>
      </header>

      <!-- 上下切换房间浮标（含第 5 间多人连麦演示） -->
      <div class="pager-controls">
        <button type="button" class="circle-glass qumi-press" aria-label="上一个房间" @click="switchRoom(-1)">
          <ChevronUp :size="18" />
        </button>
        <button type="button" class="circle-glass qumi-press" aria-label="下一个房间" @click="switchRoom(1)">
          <ChevronDown :size="18" />
        </button>
      </div>

      <!-- 左下角弹幕流 + 12 秒自动消失绿色直播声明 -->
      <div class="chat-stream">
        <div v-if="showEntryNotice" class="entry-notice-pill">
          {{ LIVE_ENTRY_NOTICE }}<br />房间公告：{{ currentRoom.welcome }}
        </div>
        <div v-for="m in messages.slice(-5)" :key="m.id" class="chat-line">
          <span class="chat-user" :class="{ self: m.name === '我' }">{{ m.name }}：</span>
          <span>{{ m.text }}</span>
        </div>
      </div>

      <!-- 底部操作栏（对齐 QumiSampleLiveViewer L387-420：说点什么 + 私信主播 + 申请连麦 + 礼物 + 点赞） -->
      <footer class="bottom-bar">
        <button type="button" class="input-trigger" @click="openCommentComposer">
          <MessageSquare :size="15" />
          <span>说点什么…</span>
        </button>

        <button
          type="button"
          class="circle-action qumi-press"
          title="私信主播"
          aria-label="私信主播"
          @click="activePanel = 'message'"
        >
          <Mail :size="17" />
        </button>

        <button
          type="button"
          class="circle-action qumi-press"
          :class="{ active: cohostQueued }"
          title="申请连麦"
          aria-label="申请连麦"
          @click="activePanel = 'cohost'"
        >
          <Mic :size="17" />
        </button>

        <button type="button" class="gift-icon-btn qumi-press" aria-label="送礼物" @click="giftPickerOpen = true">
          <img src="/assets/qumi_chat_gift.png" alt="送礼" />
        </button>

        <button type="button" class="like-btn qumi-press" @click="triggerLikeBurst()">
          <Heart :size="18" :fill="liked ? '#FF4266' : 'none'" :color="liked ? '#FF4266' : '#FFFFFF'" />
          <span>{{ likes }}</span>
        </button>
      </footer>
    </template>

    <!-- 公屏输入抽屉 -->
    <BottomSheet :open="commentOpen" title="发送评论" @dismiss="commentOpen = false">
      <form class="composer-row" @submit.prevent="sendComment">
        <input
          ref="commentInputRef"
          v-model="draft"
          type="text"
          maxlength="100"
          placeholder="说点好听的…"
          autofocus
        />
        <button type="submit" class="send-msg-btn" :disabled="!draft.trim()">发送</button>
      </form>
    </BottomSheet>

    <!-- 房间公告居中弹窗（对齐 LiveRoomAnnouncementDialog.kt） -->
    <Teleport to="body">
      <div v-if="announcementOpen" class="announcement-backdrop" @click.self="announcementOpen = false">
        <div class="announcement-card" role="dialog" aria-modal="true">
          <div class="ann-head">
            <span class="ann-icon-badge">
              <Megaphone :size="18" />
            </span>
            <div>
              <h3>房间公告</h3>
              <p>{{ currentRoom.host }}的直播间</p>
            </div>
          </div>

          <div class="ann-body">{{ currentRoom.welcome }}</div>

          <div class="ann-tip-box">
            <strong>温馨提示</strong>
            <p>绿色文明互动，禁止传播低俗、违规引流及私下交易内容。</p>
          </div>

          <button type="button" class="ann-confirm-btn qumi-press" @click="announcementOpen = false">
            知道了
          </button>
        </div>
      </div>
    </Teleport>

    <!-- 演示榜单 / 连麦队列 / 房间观众 / 主播名片 / 私信主播抽屉 -->
    <BottomSheet
      :open="activePanel !== null"
      :title="
        activePanel === 'rank'
          ? '贡献榜单'
          : activePanel === 'cohost'
            ? '连麦互动队列'
            : activePanel === 'message'
              ? '私信主播'
              : activePanel === 'profile'
                ? '主播信息'
                : '房间观众'
      "
      dark
      @dismiss="activePanel = null"
    >
      <!-- 1. 榜单面板（日榜/周榜/月榜） -->
      <div v-if="activePanel === 'rank'" class="panel-wrap">
        <div class="rank-period-tabs">
          <button
            v-for="tab in (['日榜', '周榜', '月榜'] as const)"
            :key="tab"
            type="button"
            class="rank-tab-pill"
            :class="{ active: rankPeriod === tab }"
            @click="rankPeriod = tab"
          >
            {{ tab }}
          </button>
        </div>

        <div class="panel-list">
          <div v-for="(name, idx) in rankNames" :key="name" class="panel-row">
            <span
              class="rank-badge"
              :style="{
                background:
                  idx === 0
                    ? '#E44951'
                    : idx === 1
                      ? '#F18736'
                      : idx === 2
                        ? '#DDA31E'
                        : 'rgba(255,255,255,0.14)',
              }"
            >
              {{ idx + 1 }}
            </span>
            <img :src="demoViewers[idx].avatar" alt="" class="panel-avatar" />
            <div class="panel-meta">
              <strong>{{ name }}</strong>
              <span>本周期送礼贡献</span>
            </div>
            <span class="panel-val">{{ rankScoreMap[rankPeriod][idx] }} 金币</span>
          </div>
        </div>
      </div>

      <!-- 2. 连麦排队面板（对齐 DemoCohostPanel） -->
      <div v-else-if="activePanel === 'cohost'" class="panel-wrap">
        <p class="panel-desc">当前演示连麦排队人数：{{ visibleCohostQueue.length + (cohostQueued ? 1 : 0) }} 人</p>
        <div class="panel-list">
          <div v-for="(name, i) in visibleCohostQueue" :key="name" class="panel-row">
            <span class="rank-badge">{{ i + 1 }}</span>
            <img :src="demoViewers[i % demoViewers.length].avatar" alt="" class="panel-avatar" />
            <div class="panel-meta">
              <strong>{{ name }}</strong>
              <span>等待连麦中…</span>
            </div>
          </div>
          <div v-if="cohostQueued" class="panel-row self-row">
            <span class="rank-badge self">{{ visibleCohostQueue.length + 1 }}</span>
            <div class="panel-meta">
              <strong>我（{{ session.user?.username || '观众' }}）</strong>
              <span>已进入演示连麦队列</span>
            </div>
          </div>
        </div>
        <div class="panel-actions-row">
          <button
            type="button"
            class="panel-btn-primary qumi-press"
            @click="cohostQueued = !cohostQueued"
          >
            {{ cohostQueued ? '撤回申请' : '申请连麦' }}
          </button>
          <button
            type="button"
            class="panel-btn-ghost qumi-press"
            @click="cohostProgress = (cohostProgress + 1) % (cohostQueue.length + 1)"
          >
            模拟下一位
          </button>
        </div>
      </div>

      <!-- 3. 私信主播说明 -->
      <div v-else-if="activePanel === 'message'" class="panel-wrap">
        <p class="panel-desc">当前处于本地演示直播间，演示主播仅作界面体验展示。如需与平台好友发起私信，可前往发现或搜索页找到真实用户后发送消息。</p>
        <button
          type="button"
          class="panel-btn-primary qumi-press"
          @click="
            activePanel = null;
            router.push('/search');
          "
        >
          去搜索好友发起私信
        </button>
      </div>

      <!-- 4. 主播卡片 -->
      <div v-else-if="activePanel === 'profile'" class="panel-wrap">
        <div class="profile-preview-card">
          <img :src="selectedHostProfile.poster || currentRoom.posterUrl" alt="" class="profile-avatar-lg" />
          <div class="profile-info">
            <strong>{{ selectedHostProfile.name || currentRoom.host }}</strong>
            <span>正在演播：{{ currentRoom.title }}</span>
            <span>{{ currentRoom.welcome }}</span>
          </div>
        </div>
        <button
          type="button"
          class="panel-btn-primary qumi-press"
          @click="hostFollowed = !hostFollowed"
        >
          {{ hostFollowed ? '已关注该主播' : '关注演示主播' }}
        </button>
      </div>

      <!-- 5. 房间观众列表（带 qumiLevelBadge + LV.N） -->
      <div v-else class="panel-wrap">
        <div class="panel-list">
          <div v-for="(v, idx) in demoViewers" :key="v.name" class="panel-row">
            <span
              class="rank-badge"
              :style="{
                background:
                  idx === 0
                    ? '#E44951'
                    : idx === 1
                      ? '#F18736'
                      : idx === 2
                        ? '#DDA31E'
                        : 'rgba(255,255,255,0.14)',
              }"
            >
              {{ idx + 1 }}
            </span>
            <img :src="v.avatar" alt="" class="panel-avatar" />
            <div class="panel-meta">
              <strong>{{ v.name }}</strong>
              <span class="viewer-level-badge">
                <img :src="levelBadgeIcon(v.level)" alt="" />
                <span>LV.{{ v.level }}</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </BottomSheet>

    <!-- 礼物选择与全屏礼物动效 -->
    <GiftPickerSheet
      :open="giftPickerOpen"
      :gifts="gifts"
      :selected-id="selectedGiftId"
      :balance="session.wallet?.balance ?? null"
      :demo="true"
      @select="selectedGiftId = $event"
      @send="sendDemoGift"
      @dismiss="giftPickerOpen = false"
    />

    <GiftCelebration
      :gift="celebrationGift"
      :nonce="celebrationNonce"
      :sender-name="session.user?.username || '我'"
      :sender-avatar="session.user?.avatar || null"
      @finished="celebrationGift = null"
    />
  </div>
</template>

<style scoped>
.demo-room {
  position: relative;
  height: 100dvh;
  width: 100%;
  background: #14191d;
  overflow: hidden;
  color: #ffffff;
  user-select: none;
}

.room-video {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* 2x2 多人连麦网格（对齐 LiveMosaic.kt） */
.mosaic-stage {
  position: absolute;
  inset: 0;
  background: #14191d;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-template-rows: repeat(2, minmax(0, 1fr));
  gap: 3px;
}

.mosaic-tile {
  position: relative;
  width: 100%;
  height: 100%;
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.16);
  padding: 0;
}

.mosaic-video {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.mosaic-host-tag {
  position: absolute;
  left: 8px;
  bottom: 8px;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.56);
  color: #ffffff;
  font-size: 11px;
  font-weight: 600;
}

.stage-scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    180deg,
    rgba(0, 0, 0, 0.52) 0%,
    transparent 26%,
    transparent 58%,
    rgba(0, 0, 0, 0.82) 100%
  );
  pointer-events: none;
}

/* 双击漂浮多爱心 */
.heart-burst {
  position: fixed;
  z-index: 45;
  pointer-events: none;
  transform: translate(-50%, -50%);
}

.burst-heart {
  position: absolute;
  left: 0;
  top: 0;
}

.burst-heart.h1 {
  animation: burst-float 0.9s ease-out forwards;
}

.burst-heart.h2 {
  animation: burst-float-left 0.9s ease-out forwards;
}

.burst-heart.h3 {
  animation: burst-float-right 0.9s ease-out forwards;
}

@keyframes burst-float {
  0% {
    opacity: 1;
    transform: translate(-50%, -50%) scale(0.7);
  }
  100% {
    opacity: 0;
    transform: translate(-50%, -140px) scale(1.3);
  }
}

@keyframes burst-float-left {
  0% {
    opacity: 1;
    transform: translate(-50%, -50%) scale(0.6) rotate(-14deg);
  }
  100% {
    opacity: 0;
    transform: translate(-85%, -130px) scale(1.1) rotate(-22deg);
  }
}

@keyframes burst-float-right {
  0% {
    opacity: 1;
    transform: translate(-50%, -50%) scale(0.6) rotate(14deg);
  }
  100% {
    opacity: 0;
    transform: translate(-15%, -120px) scale(1.1) rotate(22deg);
  }
}

/* 预览覆盖层 */
.preview-topbar {
  position: relative;
  z-index: 20;
  padding: calc(12px + var(--safe-top)) 14px 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.preview-tabs {
  display: flex;
  align-items: center;
  gap: 20px;
}

.p-tab {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  color: rgba(255, 255, 255, 0.72);
  font-size: 16px;
}

.p-tab.active {
  color: #ffffff;
  font-size: 17px;
  font-weight: 700;
}

.p-dot {
  width: 22px;
  height: 3px;
  border-radius: 999px;
  background: #ffffff;
}

.topbar-spacer {
  width: 34px;
}

.preview-center {
  position: absolute;
  inset: 0;
  z-index: 15;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}

.live-enter-btn {
  pointer-events: auto;
  height: 46px;
  padding: 0 22px;
  border-radius: 999px;
  background: linear-gradient(90deg, #9872ff 0%, #693be0 100%);
  color: #ffffff;
  font-size: 15px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  box-shadow: 0 10px 26px rgba(105, 59, 224, 0.45);
}

.preview-bottom {
  position: absolute;
  left: 16px;
  bottom: calc(34px + var(--safe-bottom));
  z-index: 20;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
}

.preview-live-badge {
  padding: 3px 10px;
  border-radius: 999px;
  background: #794be7;
  font-size: 11px;
  font-weight: 600;
}

.preview-host {
  font-size: 15px;
  font-weight: 700;
}

.preview-title {
  font-size: 17px;
  font-weight: 700;
}

/* 激活房间顶部栏（对齐 LiveRoomHeader） */
.top-header-wrap {
  position: relative;
  z-index: 20;
  padding: calc(10px + var(--safe-top)) 14px 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.top-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.host-pill {
  height: 42px;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 6px 4px 4px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.34);
  border: 1px solid rgba(255, 255, 255, 0.18);
  backdrop-filter: blur(10px);
  min-width: 0;
}

.host-click {
  display: flex;
  align-items: center;
  gap: 7px;
  text-align: left;
  min-width: 0;
}

.host-avatar {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
}

.host-meta {
  min-width: 0;
}

.host-name {
  font-size: 12px;
  font-weight: 700;
  color: #ffffff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.host-sub {
  font-size: 10px;
  color: rgba(255, 255, 255, 0.78);
  white-space: nowrap;
}

.follow-pill {
  height: 28px;
  padding: 0 11px;
  border-radius: 999px;
  background: var(--accent, #7044d8);
  color: #ffffff;
  font-size: 11px;
  font-weight: 600;
  flex-shrink: 0;
}

.follow-pill.followed {
  background: rgba(255, 255, 255, 0.16);
}

.top-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.audience-cluster {
  display: flex;
  align-items: center;
  padding: 0;
}

.stack-avatar {
  width: 25px;
  height: 25px;
  border-radius: 50%;
  object-fit: cover;
  border: 1.2px solid #ffffff;
}

.viewer-count-pill {
  height: 30px;
  padding: 0 10px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.34);
  border: 1px solid rgba(255, 255, 255, 0.18);
  color: #ffffff;
  font-size: 12px;
  font-weight: 600;
}

.circle-glass {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.36);
  border: 1px solid rgba(255, 255, 255, 0.18);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.second-header-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.glass-chip {
  height: 28px;
  padding: 0 12px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.34);
  border: 1px solid rgba(255, 255, 255, 0.18);
  color: #ffffff;
  font-size: 12px;
  font-weight: 500;
}

.demo-tag-chip {
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(112, 68, 216, 0.72);
  color: #ffffff;
  font-size: 11px;
  font-weight: 600;
}

.pager-controls {
  position: absolute;
  right: 14px;
  top: 50%;
  transform: translateY(-50%);
  z-index: 20;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* 左下角公屏与绿播公告 */
.chat-stream {
  position: absolute;
  left: 14px;
  right: 84px;
  bottom: calc(76px + var(--safe-bottom));
  z-index: 20;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.entry-notice-pill {
  align-self: flex-start;
  padding: 8px 12px;
  border-radius: 12px;
  background: rgba(0, 0, 0, 0.42);
  color: #f4dfa0;
  font-size: 12px;
  line-height: 1.45;
}

.chat-line {
  align-self: flex-start;
  padding: 5px 10px;
  border-radius: 12px;
  background: rgba(0, 0, 0, 0.34);
  font-size: 12px;
  line-height: 1.4;
}

.chat-user {
  color: #ffd586;
  font-weight: 600;
}

.chat-user.self {
  color: #b9a2ff;
}

/* 底部操作坞 */
.bottom-bar {
  position: absolute;
  left: 14px;
  right: 14px;
  bottom: calc(16px + var(--safe-bottom));
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 8px;
}

.input-trigger {
  flex: 1;
  height: 40px;
  padding: 0 14px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.42);
  border: 1px solid rgba(255, 255, 255, 0.18);
  color: rgba(255, 255, 255, 0.84);
  font-size: 13px;
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.circle-action {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.42);
  border: 1px solid rgba(255, 255, 255, 0.18);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.circle-action.active {
  border-color: #8c63f6;
  background: rgba(112, 68, 216, 0.72);
}

.gift-icon-btn {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.42);
  border: 1px solid rgba(255, 255, 255, 0.18);
  padding: 6px;
  flex-shrink: 0;
}

.gift-icon-btn img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.like-btn {
  height: 43px;
  padding: 0 13px;
  border-radius: 22px;
  background: rgba(0, 0, 0, 0.42);
  border: 1px solid rgba(255, 255, 255, 0.18);
  color: #ffffff;
  font-size: 12px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
}

.composer-row {
  display: flex;
  gap: 8px;
}

.composer-row input {
  flex: 1;
  padding: 11px 14px;
  border-radius: 999px;
  border: 1px solid var(--line, #e6e9ef);
  background: #f7f8fa;
  font-size: 14px;
  outline: none;
}

.send-msg-btn {
  padding: 0 18px;
  border-radius: 999px;
  background: var(--accent, #7044d8);
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
}

.send-msg-btn:disabled {
  background: #d9d2ec;
}

/* 房间公告弹窗（对齐 LiveRoomAnnouncementDialog.kt） */
.announcement-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba(12, 10, 22, 0.56);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}

.announcement-card {
  width: 100%;
  max-width: 360px;
  border-radius: 24px;
  background: linear-gradient(180deg, #f1e9ff 0%, #ffffff 42%);
  padding: 22px;
  color: var(--ink, #171a20);
  display: flex;
  flex-direction: column;
  gap: 14px;
  box-shadow: 0 20px 50px rgba(17, 12, 34, 0.28);
}

.ann-head {
  display: flex;
  align-items: center;
  gap: 12px;
}

.ann-icon-badge {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: linear-gradient(135deg, #8861e9 0%, #7044d8 100%);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
}

.ann-head h3 {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
}

.ann-head p {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--muted, #6b7382);
}

.ann-body {
  font-size: 14px;
  line-height: 1.55;
  color: #2b2638;
}

.ann-tip-box {
  padding: 12px;
  border-radius: 14px;
  background: #f6f3fd;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ann-tip-box strong {
  font-size: 12px;
  color: var(--accent, #7044d8);
}

.ann-tip-box p {
  margin: 0;
  font-size: 12px;
  line-height: 1.45;
  color: var(--muted, #6b7382);
}

.ann-confirm-btn {
  height: 42px;
  border-radius: 999px;
  background: var(--accent, #7044d8);
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
}

/* 暗黑抽屉面板 */
.panel-wrap {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.panel-desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: rgba(255, 255, 255, 0.78);
}

.rank-period-tabs {
  display: flex;
  gap: 8px;
}

.rank-tab-pill {
  padding: 6px 14px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  color: rgba(255, 255, 255, 0.72);
  font-size: 12px;
  font-weight: 600;
}

.rank-tab-pill.active {
  background: var(--accent, #7044d8);
  color: #ffffff;
}

.panel-list {
  max-height: 44dvh;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.panel-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.06);
}

.panel-row.self-row {
  border: 1px solid rgba(140, 99, 246, 0.45);
}

.rank-badge {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.14);
  color: #ffffff;
  font-size: 12px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.rank-badge.self {
  background: var(--accent, #7044d8);
}

.panel-avatar {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
}

.panel-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.panel-meta strong {
  font-size: 14px;
  color: #ffffff;
}

.panel-meta span {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.65);
}

.viewer-level-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  align-self: flex-start;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.1);
  color: #ffd586 !important;
  font-weight: 600;
}

.viewer-level-badge img {
  width: 14px;
  height: 14px;
  object-fit: contain;
}

.panel-val {
  font-size: 13px;
  font-weight: 600;
  color: #ffd586;
}

.panel-actions-row {
  display: flex;
  gap: 10px;
}

.panel-btn-primary,
.panel-btn-ghost {
  flex: 1;
  height: 42px;
  border-radius: 999px;
  font-size: 14px;
  font-weight: 600;
}

.panel-btn-primary {
  background: var(--accent, #7044d8);
  color: #ffffff;
}

.panel-btn-ghost {
  background: rgba(255, 255, 255, 0.12);
  color: #ffffff;
}

.profile-preview-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.08);
}

.profile-avatar-lg {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  object-fit: cover;
}

.profile-info {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.profile-info strong {
  font-size: 16px;
}

.profile-info span {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.72);
}
</style>
