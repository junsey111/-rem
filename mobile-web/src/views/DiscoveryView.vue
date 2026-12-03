<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  Info,
  Play,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trophy,
  Tv,
  Video,
  X,
} from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import AuthedMedia from '@/components/AuthedMedia.vue';
import BottomSheet from '@/components/BottomSheet.vue';
import ModalDialog from '@/components/ModalDialog.vue';
import MomentComposerModal from '@/components/MomentComposerModal.vue';
import UserAvatar from '@/components/UserAvatar.vue';
import MainTabLayout from '@/layouts/MainTabLayout.vue';
import { cacheMoment, cacheMoments } from '@/stores/momentCache';
import { useSessionStore } from '@/stores/session';
import type { BilldRoom, MomentPost, PublicUser } from '@/types/platform';

const route = useRoute();
const router = useRouter();
const session = useSessionStore();

// 顶部栏切换：对齐 Android QumiDiscoveryHeader（视频 | 直播）并保留 H5 交友入口
type DiscoveryTab = 'video' | 'live' | 'friends';
const initialTab = (): DiscoveryTab => {
  const q = String(route.query.tab || '').toLowerCase();
  if (q === 'live' || q === 'friends' || q === 'video') return q;
  return 'video';
};
const activeTab = ref<DiscoveryTab>(initialTab());

// 视频流状态（对齐 QumiVideoFeed 网格模式）
const videos = ref<MomentPost[]>([]);
const videoCursor = ref('');
const loadingVideos = ref(false);
const loadingMoreVideos = ref(false);
const videoError = ref<string | null>(null);
const approvedVideoPublisher = ref(false);
const videoComposerOpen = ref(false);

// 直播间列表状态（对齐 DiscoveryLiveScreen）
const rooms = ref<BilldRoom[]>([]);
const loadingRooms = ref(false);
const roomError = ref<string | null>(null);
const hostIntroRoom = ref<BilldRoom | null>(null);

// 交友列表与筛选状态（对齐 QumiFriendsScreen）
const friendsSection = ref<0 | 1 | 2>(0); // 0: 推荐, 1: 交友, 2: 专属(已关注)
const users = ref<PublicUser[]>([]);
const followingUsers = ref<PublicUser[]>([]);
const followingCursor = ref('');
const followingLoadingMore = ref(false);
const loadingUsers = ref(false);
const usersError = ref<string | null>(null);
const followBusyId = ref<number | null>(null);

// 筛选抽屉草稿与生效值：0 全部, 1 男/18-25/同城, 2 女/26-35, 3 36+
const showFilterSheet = ref(false);
const draftGender = ref<0 | 1 | 2>(0);
const draftAge = ref<0 | 1 | 2 | 3>(0);
const draftRegion = ref<0 | 1>(0);
const appliedGender = ref<0 | 1 | 2>(0);
const appliedAge = ref<0 | 1 | 2 | 3>(0);
const appliedRegion = ref<0 | 1>(0);

// 屏蔽确认弹窗
const blockTarget = ref<PublicUser | null>(null);
const blockBusy = ref(false);

// 演示直播间配置（对齐 Android SampleRoomTitles & DemoLivePosters）
const sampleRooms = [
  { id: '0', title: '晚间聊天', host: '小橙', poster: '/assets/qumi_demo_live_51287.jpg', viewers: 28 },
  { id: '1', title: '心动点歌', host: '阿宁', poster: '/assets/qumi_demo_live_48036.jpg', viewers: 46 },
  { id: '2', title: '一起听歌', host: '小夏', poster: '/assets/qumi_demo_live_47971.jpg', viewers: 19 },
  { id: '3', title: '舞台时刻', host: '小伊', poster: '/assets/qumi_demo_live_41181.jpg', viewers: 35 },
];

const livePlaceholderCovers = [
  '/assets/live_placeholder_1.jpg',
  '/assets/live_placeholder_2.jpg',
  '/assets/live_placeholder_3.jpg',
  '/assets/live_placeholder_4.jpg',
];

const videoPlaceholderCovers = [
  '/assets/video_placeholder_1.jpg',
  '/assets/video_placeholder_2.jpg',
  '/assets/video_placeholder_3.jpg',
  '/assets/video_placeholder_4.jpg',
];

/** 按房间 ID 哈希稳定选取占位图（对齐 Android Math.floorMod(room.stream.hashCode(), 4)） */
function roomPlaceholder(roomId: string, fallbackIndex: number): string {
  let hash = 0;
  for (let i = 0; i < roomId.length; i++) {
    hash = (hash * 31 + roomId.charCodeAt(i)) | 0;
  }
  const mod = ((hash % livePlaceholderCovers.length) + livePlaceholderCovers.length) % livePlaceholderCovers.length;
  return livePlaceholderCovers[mod] || livePlaceholderCovers[fallbackIndex % livePlaceholderCovers.length];
}

/** 主播介绍页等级文案（对齐 HostSurfaces.kt hostLevelLabel） */
const hostIntroLevelLabel = computed(() => {
  const room = hostIntroRoom.value;
  if (!room) return '';
  if (room.creatorId !== session.user?.id) return '主播等级暂未公开';
  if (!session.level) return '等级信息暂不可用';
  return `主播等级 Lv.${session.level.creatorLevel}`;
});

/** 检查当前账号是否具备发布短视频资格 */
async function checkVideoPublisher() {
  if (!session.token) {
    approvedVideoPublisher.value = false;
    return;
  }
  try {
    const apps = await platformApi.creatorApplications(session.token);
    approvedVideoPublisher.value = apps.some((a) => a.status === 'APPROVED');
  } catch {
    approvedVideoPublisher.value = false;
  }
}

/** 加载精选短视频网格（对齐 QumiVideoFeed） */
async function loadVideos(reset = true) {
  if (!session.token) return;
  if (reset) {
    loadingVideos.value = true;
    videoError.value = null;
  } else {
    if (!videoCursor.value || loadingMoreVideos.value) return;
    loadingMoreVideos.value = true;
  }
  try {
    const res = await platformApi.moments(session.token, 'video', {
      beforeId: reset ? undefined : videoCursor.value || undefined,
    });
    cacheMoments(res.moments);
    if (reset) {
      videos.value = res.moments;
    } else {
      const existing = new Set(videos.value.map((v) => v.id));
      videos.value = [...videos.value, ...res.moments.filter((v) => !existing.has(v.id))];
    }
    videoCursor.value = res.nextCursor;
  } catch (err) {
    if (reset) {
      videoError.value = err instanceof Error ? err.message : '视频加载失败';
    } else {
      session.showToast(err instanceof Error ? err.message : '加载更多视频失败');
    }
  } finally {
    loadingVideos.value = false;
    loadingMoreVideos.value = false;
  }
}

/** 加载直播目录（对齐 DiscoveryLiveScreen） */
async function loadRooms() {
  loadingRooms.value = true;
  roomError.value = null;
  try {
    rooms.value = await platformApi.liveRooms();
  } catch (err) {
    roomError.value = err instanceof Error ? err.message : '直播目录加载失败';
  } finally {
    loadingRooms.value = false;
  }
}

/** 加载交友/推荐/专属关注用户列表（对齐 QumiFriendsScreen） */
async function loadUsers() {
  if (!session.token) return;
  loadingUsers.value = true;
  usersError.value = null;
  try {
    if (friendsSection.value === 2) {
      const page = await platformApi.relations(session.token, 'following');
      followingUsers.value = page.users;
      followingCursor.value = page.nextCursor;
    } else {
      let ageMin: number | undefined;
      let ageMax: number | undefined;
      if (appliedAge.value === 1) {
        ageMin = 18;
        ageMax = 25;
      } else if (appliedAge.value === 2) {
        ageMin = 26;
        ageMax = 35;
      } else if (appliedAge.value === 3) {
        ageMin = 36;
        ageMax = 120;
      }
      const gender =
        appliedGender.value === 1 ? 'MALE' : appliedGender.value === 2 ? 'FEMALE' : undefined;
      users.value = await platformApi.recommendedUsers(session.token, {
        gender,
        ageMin,
        ageMax,
        sameRegion: appliedRegion.value === 1 || undefined,
      });
    }
  } catch (err) {
    usersError.value =
      err instanceof Error
        ? err.message
        : friendsSection.value === 2
          ? '关注列表加载失败'
          : '用户列表加载失败';
    if (friendsSection.value === 2) {
      followingUsers.value = [];
      followingCursor.value = '';
    } else {
      users.value = [];
    }
  } finally {
    loadingUsers.value = false;
  }
}

/** 加载更多已关注用户 */
async function loadFollowingMore() {
  if (!session.token || !followingCursor.value || loadingUsers.value || followingLoadingMore.value) {
    return;
  }
  followingLoadingMore.value = true;
  try {
    const page = await platformApi.relations(session.token, 'following', followingCursor.value);
    const existing = new Set(followingUsers.value.map((u) => u.id));
    followingUsers.value = [
      ...followingUsers.value,
      ...page.users.filter((u) => !existing.has(u.id)),
    ];
    followingCursor.value = page.nextCursor;
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '加载更多关注失败');
  } finally {
    followingLoadingMore.value = false;
  }
}

const activeFriendsList = computed(() =>
  friendsSection.value === 2 ? followingUsers.value : users.value,
);

/** 关注/取消关注用户 */
async function toggleFollow(u: PublicUser) {
  if (followBusyId.value !== null || !session.token) return;
  followBusyId.value = u.id;
  try {
    const next = await platformApi.setFollowing(session.token, u.id, !u.isFollowing);
    if (friendsSection.value === 2 && !next) {
      followingUsers.value = followingUsers.value.filter((item) => item.id !== u.id);
    } else {
      u.isFollowing = next;
    }
    session.showToast(next ? '已关注' : '已取消关注');
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '关注操作失败');
  } finally {
    followBusyId.value = null;
  }
}

/** 确认拉黑屏蔽用户 */
async function confirmBlockUser() {
  const target = blockTarget.value;
  if (!target || !session.token || blockBusy.value) return;
  blockBusy.value = true;
  try {
    await platformApi.blockUser(session.token, target.id);
    users.value = users.value.filter((u) => u.id !== target.id);
    followingUsers.value = followingUsers.value.filter((u) => u.id !== target.id);
    blockTarget.value = null;
    session.showToast(`已屏蔽 ${target.username}`);
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '屏蔽失败');
  } finally {
    blockBusy.value = false;
  }
}

function openFilterModal() {
  draftGender.value = appliedGender.value;
  draftAge.value = appliedAge.value;
  draftRegion.value = appliedRegion.value;
  showFilterSheet.value = true;
}

function resetFilterDraft() {
  draftGender.value = 0;
  draftAge.value = 0;
  draftRegion.value = 0;
}

function applyFilter() {
  appliedGender.value = draftGender.value;
  appliedAge.value = draftAge.value;
  appliedRegion.value = draftRegion.value;
  showFilterSheet.value = false;
  void loadUsers();
}

function switchTab(tab: DiscoveryTab) {
  activeTab.value = tab;
  if (tab === 'video' && videos.value.length === 0 && !loadingVideos.value) {
    void loadVideos(true);
  } else if (tab === 'live' && rooms.value.length === 0 && !loadingRooms.value) {
    void loadRooms();
  } else if (tab === 'friends' && activeFriendsList.value.length === 0 && !loadingUsers.value) {
    void loadUsers();
  }
}

function switchFriendsSection(sec: 0 | 1 | 2) {
  if (friendsSection.value === sec) return;
  friendsSection.value = sec;
  void loadUsers();
}

function enterHostIntroRoom() {
  const room = hostIntroRoom.value;
  if (!room) return;
  hostIntroRoom.value = null;
  void router.push(`/room/${room.roomId}`);
}

function openVideoItem(post: MomentPost) {
  cacheMoment(post);
  void router.push({ path: '/videos', query: { play: post.id } });
}

function onVideoPublished(post: MomentPost) {
  videos.value = [post, ...videos.value];
}

watch(
  () => route.query.tab,
  (val) => {
    const q = String(val || '').toLowerCase();
    if (q === 'video' || q === 'live' || q === 'friends') {
      switchTab(q);
    }
  },
);

onMounted(() => {
  void checkVideoPublisher();
  void loadVideos(true);
  void loadRooms();
});
</script>

<template>
  <MainTabLayout>
    <div class="discovery-page">
      <!-- 顶部 250dp 极光漫反射背景（对齐 MainActivity.kt discoveryBackdrop） -->
      <div class="discovery-backdrop" aria-hidden="true" />

      <!-- 顶部导航条（对齐 QumiDiscoveryHeader：视频 | 直播 | 交友） -->
      <header class="discovery-header">
        <div class="qumi-container header-inner">
          <div class="header-tabs">
            <button
              type="button"
              class="disc-tab qumi-press"
              :class="{ active: activeTab === 'video' }"
              @click="switchTab('video')"
            >
              <span class="tab-label">视频</span>
              <span class="tab-indicator" />
            </button>
            <button
              type="button"
              class="disc-tab qumi-press"
              :class="{ active: activeTab === 'live' }"
              @click="switchTab('live')"
            >
              <span class="tab-label">直播</span>
              <span class="tab-indicator" />
            </button>
            <button
              type="button"
              class="disc-tab qumi-press"
              :class="{ active: activeTab === 'friends' }"
              @click="switchTab('friends')"
            >
              <span class="tab-label">交友</span>
              <span class="tab-indicator" />
            </button>
          </div>

          <div class="header-right">
            <!-- 认证主播在视频页展示「发布视频」渐变胶囊 -->
            <button
              v-if="activeTab === 'video' && approvedVideoPublisher"
              type="button"
              class="publish-video-pill qumi-press"
              @click="videoComposerOpen = true"
            >
              <Video :size="15" />
              <span>发布视频</span>
            </button>

            <button
              type="button"
              class="header-icon-btn qumi-press"
              aria-label="荣耀榜单"
              title="荣耀榜单"
              @click="router.push('/rankings')"
            >
              <Trophy :size="18" />
            </button>
            <button
              type="button"
              class="header-icon-btn qumi-press"
              aria-label="搜索用户"
              title="搜索用户"
              @click="router.push('/search')"
            >
              <Search :size="18" />
            </button>
          </div>
        </div>
      </header>

      <div class="qumi-container discovery-body">
        <!-- ==================== 1. 视频视图（对齐 QumiVideoFeed.kt 网格） ==================== -->
        <template v-if="activeTab === 'video'">
          <div class="video-feed-head">
            <div class="video-feed-titles">
              <h2>精选视频</h2>
              <p>下拉刷新发现更多精彩瞬间</p>
            </div>
            <div class="video-feed-actions">
              <button
                type="button"
                class="moments-link-pill qumi-press"
                @click="router.push('/moments')"
              >
                <span>动态广场</span>
              </button>
              <button
                type="button"
                class="video-refresh-btn qumi-press"
                aria-label="刷新视频"
                :disabled="loadingVideos"
                @click="loadVideos(true)"
              >
                <RefreshCw :size="18" :class="{ spin: loadingVideos }" />
              </button>
            </div>
          </div>

          <!-- 骨架屏 -->
          <div v-if="loadingVideos && videos.length === 0" class="card-grid">
            <div v-for="i in 4" :key="i" class="tile-skeleton qumi-skeleton" />
          </div>

          <!-- 错误状态（对齐 QumiStatusCard） -->
          <div v-else-if="videoError && videos.length === 0" class="status-wrap">
            <div class="qumi-status-card">
              <div class="status-icon-circle">
                <Info :size="26" />
              </div>
              <h3>加载失败</h3>
              <p>{{ videoError }}</p>
              <button type="button" class="status-action-btn qumi-press" @click="loadVideos(true)">
                重试
              </button>
            </div>
          </div>

          <!-- 空状态（对齐 QumiVideoFeed 空态） -->
          <div v-else-if="videos.length === 0" class="status-wrap">
            <div class="qumi-status-card">
              <div class="status-icon-circle">
                <Video :size="26" />
              </div>
              <h3>暂无短视频</h3>
              <p>发布带视频的动态后，会展示在这里</p>
              <button
                type="button"
                class="status-action-btn qumi-press"
                @click="router.push('/moments')"
              >
                去动态发布
              </button>
            </div>
          </div>

          <!-- 视频双列卡片网格（对齐 VideoTile 0.76f） -->
          <template v-else>
            <div class="card-grid video-grid">
              <button
                v-for="(item, index) in videos"
                :key="item.id"
                type="button"
                class="video-tile qumi-press"
                @click="openVideoItem(item)"
              >
                <img
                  :src="videoPlaceholderCovers[index % videoPlaceholderCovers.length]"
                  :alt="item.username"
                  class="tile-fallback-img"
                />
                <AuthedMedia
                  v-if="item.mediaPath"
                  :src="item.mediaPath"
                  kind="video"
                  :controls="false"
                  :muted="true"
                  class="tile-media"
                />
                <div class="video-tile-scrim" />
                <span class="video-play-badge">
                  <Play :size="13" fill="#ffffff" />
                </span>
                <div class="video-tile-meta">
                  <span class="video-tile-author">{{ item.username }}</span>
                  <span class="video-tile-caption">{{ item.content || '视频动态' }}</span>
                </div>
              </button>
            </div>

            <div v-if="videoCursor" class="load-more-row">
              <button
                type="button"
                class="text-more-btn qumi-press"
                :disabled="loadingMoreVideos"
                @click="loadVideos(false)"
              >
                {{ loadingMoreVideos ? '加载中…' : '加载更多' }}
              </button>
            </div>
          </template>
        </template>

        <!-- ==================== 2. 直播视图（对齐 DiscoveryLiveScreen） ==================== -->
        <template v-else-if="activeTab === 'live'">
          <!-- 加载骨架 -->
          <div v-if="loadingRooms && rooms.length === 0" class="card-grid">
            <div v-for="i in 4" :key="i" class="tile-skeleton qumi-skeleton" />
          </div>

          <!-- 错误提示卡片 -->
          <div v-if="roomError" class="status-wrap">
            <div class="qumi-status-card">
              <div class="status-icon-circle">
                <Info :size="26" />
              </div>
              <h3>直播列表暂时无法更新</h3>
              <p>{{ roomError }}</p>
              <button type="button" class="status-action-btn qumi-press" @click="loadRooms">
                点击重试
              </button>
            </div>
          </div>

          <!-- 无在线房间时展示 4 个演示房间（对齐 Android !loading && rooms.isEmpty() -> SampleRoomTile） -->
          <div v-if="!loadingRooms && rooms.length === 0" class="card-grid">
            <button
              v-for="(sample, index) in sampleRooms"
              :key="sample.id"
              type="button"
              class="sample-room-tile qumi-press"
              @click="router.push(`/demo-room/${index}`)"
            >
              <img :src="sample.poster" :alt="sample.title" class="tile-fallback-img" />
              <div class="room-tile-scrim sample-scrim" />
              <span class="sample-pill">演示</span>
              <div class="sample-tile-title">{{ sample.title }}</div>
            </button>
          </div>

          <!-- 在线直播间网格（对齐 RoomTile） -->
          <div v-if="rooms.length > 0" class="card-grid">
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

              <!-- 左上角红色直播中胶囊 -->
              <span class="live-status-pill">
                <span class="live-dot" />
                <span>直播中</span>
              </span>

              <!-- 右上角 38dp 白圈主播头像按钮（点击打开主播介绍 HostIntroductionPage） -->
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

              <!-- 左下角主播昵称与房间标题 -->
              <div class="room-tile-meta">
                <div class="room-tile-host">{{ room.host }}</div>
                <div class="room-tile-title">{{ room.title }}</div>
              </div>
            </div>
          </div>
        </template>

        <!-- ==================== 3. 交友视图（对齐 QumiFriendsScreen） ==================== -->
        <template v-else>
          <!-- 顶部子栏：推荐 / 交友 / 专属 + 筛选 + 搜索 -->
          <div class="friends-toolbar">
            <div class="friends-sections">
              <button
                type="button"
                class="friends-sec-btn"
                :class="{ active: friendsSection === 0 }"
                @click="switchFriendsSection(0)"
              >
                推荐
              </button>
              <button
                type="button"
                class="friends-sec-btn"
                :class="{ active: friendsSection === 1 }"
                @click="switchFriendsSection(1)"
              >
                交友
              </button>
              <button
                type="button"
                class="friends-sec-btn"
                :class="{ active: friendsSection === 2 }"
                @click="switchFriendsSection(2)"
              >
                专属
              </button>
            </div>

            <div class="friends-actions">
              <button
                v-if="friendsSection === 0"
                type="button"
                class="filter-trigger-btn qumi-press"
                @click="openFilterModal"
              >
                <SlidersHorizontal :size="16" />
                <span>筛选</span>
              </button>
              <button
                type="button"
                class="header-icon-btn qumi-press"
                aria-label="搜索用户"
                @click="router.push('/search')"
              >
                <Search :size="19" />
              </button>
            </div>
          </div>

          <p v-if="friendsSection !== 2 && appliedRegion === 1" class="same-region-tip">
            同城推荐 · 只展示已填写地区的用户
          </p>

          <!-- 交友横幅（对齐 QumiFriendsScreen qumi_home_banner 132dp） -->
          <div class="friends-banner qumi-press" @click="router.push('/install')">
            <img src="/assets/qumi_home_banner.png" alt="平台交友横幅" class="banner-img" />
            <img src="/assets/qumi_home_heart.png" alt="" class="banner-heart-badge" />
          </div>

          <div v-if="friendsSection === 2" class="following-sec-label">你关注的推荐用户</div>

          <!-- 错误状态 -->
          <div v-if="usersError && activeFriendsList.length === 0" class="status-wrap">
            <div class="qumi-status-card">
              <div class="status-icon-circle">
                <Info :size="26" />
              </div>
              <h3>列表暂时无法加载</h3>
              <p>{{ usersError }}</p>
              <button type="button" class="status-action-btn qumi-press" @click="loadUsers">
                重试
              </button>
            </div>
          </div>

          <!-- 骨架加载 -->
          <div v-else-if="loadingUsers && activeFriendsList.length === 0" class="friends-list">
            <div v-for="i in 5" :key="i" class="friend-skeleton qumi-skeleton" />
          </div>

          <!-- 空状态 -->
          <div v-else-if="activeFriendsList.length === 0" class="status-wrap">
            <div class="qumi-status-card">
              <div class="status-icon-circle">
                <Tv :size="26" />
              </div>
              <h3>{{ friendsSection === 2 ? '还没有关注的用户' : '暂无匹配用户' }}</h3>
              <p>
                {{
                  friendsSection === 2
                    ? '在推荐页关注感兴趣的人后，会显示在这里'
                    : '调整筛选条件或稍后再试'
                }}
              </p>
            </div>
          </div>

          <!-- 用户卡片列表（对齐 QumiFriendsScreen 卡片：46dp 头像 + 关注/私信/屏蔽） -->
          <div v-else class="friends-list">
            <div
              v-for="u in activeFriendsList"
              :key="u.id"
              class="friend-card qumi-card qumi-press"
              @click="router.push(`/user/${u.id}`)"
            >
              <UserAvatar :avatar="u.avatar" :name="u.username" :size="46" />
              <div class="friend-meta">
                <div class="friend-name">{{ u.username }}</div>
                <div v-if="u.description" class="friend-desc">{{ u.description }}</div>
                <div class="friend-id">ID {{ u.publicId }}</div>
              </div>
              <div class="friend-card-actions" @click.stop>
                <button
                  type="button"
                  class="friend-follow-pill qumi-press"
                  :class="{ followed: u.isFollowing || friendsSection === 2 }"
                  :disabled="followBusyId === u.id"
                  @click="toggleFollow(u)"
                >
                  {{
                    followBusyId === u.id
                      ? '处理中'
                      : friendsSection === 2
                        ? '已关注'
                        : u.isFollowing
                          ? '已关注'
                          : '关注'
                  }}
                </button>
                <div class="friend-sub-links">
                  <button
                    type="button"
                    class="friend-link-btn"
                    @click="router.push(`/messages/chat/${u.id}`)"
                  >
                    私信
                  </button>
                  <button
                    v-if="friendsSection !== 2"
                    type="button"
                    class="friend-link-btn muted"
                    @click="blockTarget = u"
                  >
                    屏蔽
                  </button>
                </div>
              </div>
            </div>

            <div v-if="friendsSection === 2 && followingCursor" class="load-more-row">
              <button
                type="button"
                class="text-more-btn qumi-press"
                :disabled="followingLoadingMore"
                @click="loadFollowingMore"
              >
                {{ followingLoadingMore ? '加载中…' : '加载更多关注' }}
              </button>
            </div>
          </div>
        </template>
      </div>

      <!-- 主播介绍全屏弹窗（对齐 HostSurfaces.kt HostIntroductionPage） -->
      <Teleport to="body">
        <div v-if="hostIntroRoom" class="host-intro-overlay" role="dialog" aria-modal="true">
          <div class="host-intro-topbar">
            <button
              type="button"
              class="header-icon-btn qumi-press"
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

      <!-- 交友筛选抽屉（对齐 QumiFriendsScreen ModalBottomSheet） -->
      <BottomSheet :open="showFilterSheet" title="筛选条件" @dismiss="showFilterSheet = false">
        <div class="filter-sheet-body">
          <div class="filter-group">
            <div class="filter-group-label">性别</div>
            <div class="filter-chip-row">
              <button
                v-for="(label, idx) in ['全部', '男', '女']"
                :key="label"
                type="button"
                class="sheet-chip"
                :class="{ active: draftGender === idx }"
                @click="draftGender = idx as 0 | 1 | 2"
              >
                {{ label }}
              </button>
            </div>
          </div>

          <div class="filter-group">
            <div class="filter-group-label">年龄</div>
            <div class="filter-chip-row">
              <button
                v-for="(label, idx) in ['全部', '18-25', '26-35', '36+']"
                :key="label"
                type="button"
                class="sheet-chip"
                :class="{ active: draftAge === idx }"
                @click="draftAge = idx as 0 | 1 | 2 | 3"
              >
                {{ label }}
              </button>
            </div>
          </div>

          <div class="filter-group">
            <div class="filter-group-label">地区</div>
            <div class="filter-chip-row">
              <button
                v-for="(label, idx) in ['全部', '同城']"
                :key="label"
                type="button"
                class="sheet-chip"
                :class="{ active: draftRegion === idx }"
                @click="draftRegion = idx as 0 | 1"
              >
                {{ label }}
              </button>
            </div>
          </div>

          <div class="filter-sheet-actions">
            <button type="button" class="sheet-btn-outline qumi-press" @click="resetFilterDraft">
              重置
            </button>
            <button type="button" class="sheet-btn-primary qumi-press" @click="applyFilter">
              应用筛选
            </button>
          </div>
        </div>
      </BottomSheet>

      <!-- 屏蔽用户确认弹窗 -->
      <ModalDialog
        :open="Boolean(blockTarget)"
        title="屏蔽该用户"
        :message="blockTarget ? `确定要屏蔽「${blockTarget.username}」吗？屏蔽后将不再推荐对方。` : ''"
        confirm-label="确认屏蔽"
        dismiss-label="取消"
        destructive
        :confirm-disabled="blockBusy"
        @dismiss="blockTarget = null"
        @confirm="confirmBlockUser"
      />

      <!-- 发布短视频弹窗 -->
      <MomentComposerModal
        :open="videoComposerOpen"
        default-kind="video"
        @dismiss="videoComposerOpen = false"
        @published="onVideoPublished"
      />
    </div>
  </MainTabLayout>
</template>

<style scoped>
.discovery-page {
  position: relative;
  min-height: 100%;
  background: var(--canvas, #f5f6f8);
  padding-bottom: 28px;
}

.discovery-backdrop {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 250px;
  background:
    linear-gradient(180deg, rgba(245, 246, 248, 0) 0%, #f5f6f8 100%),
    linear-gradient(135deg, #f3eaff 0%, #eaf3ff 50%, #ffebf2 100%);
  pointer-events: none;
  z-index: 0;
}

.discovery-header {
  position: sticky;
  top: 0;
  z-index: 15;
  padding-top: var(--safe-top);
  background: rgba(245, 246, 248, 0.72);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
}

.header-inner {
  height: 58px;
  padding-inline: 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.header-tabs {
  display: flex;
  align-items: flex-end;
  gap: 26px;
}

.disc-tab {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 4px 0 0;
  color: var(--muted, #6b7382);
  font-size: 17px;
  font-weight: 500;
  line-height: 1.15;
  transition: color 0.16s ease, font-size 0.16s ease;
}

.disc-tab.active {
  color: var(--ink, #171a20);
  font-size: 21px;
  font-weight: 700;
}

.tab-indicator {
  width: 24px;
  height: 3px;
  border-radius: 999px;
  background: transparent;
}

.disc-tab.active .tab-indicator {
  background: var(--accent, #7044d8);
}

.header-right {
  display: flex;
  align-items: center;
  gap: 6px;
}

.publish-video-pill {
  height: 34px;
  padding: 0 13px;
  border-radius: 999px;
  background: linear-gradient(90deg, #8c63f6 0%, #7044d8 100%);
  color: #ffffff;
  font-size: 12px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.header-icon-btn {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  color: var(--ink, #171a20);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.discovery-body {
  position: relative;
  z-index: 1;
  padding: 8px 16px 24px;
}

/* 视频网格头部 */
.video-feed-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 0 12px;
  gap: 10px;
}

.video-feed-titles h2 {
  margin: 0;
  color: var(--ink, #171a20);
  font-size: 17px;
  font-weight: 700;
}

.video-feed-titles p {
  margin: 2px 0 0;
  color: var(--muted, #6b7382);
  font-size: 12px;
}

.video-feed-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.moments-link-pill {
  height: 30px;
  padding: 0 11px;
  border-radius: 999px;
  background: var(--accent-soft, #f1ecff);
  color: var(--accent, #7044d8);
  font-size: 12px;
  font-weight: 600;
}

.video-refresh-btn {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  color: var(--accent, #7044d8);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

/* 响应式网格（对齐 QumiLayoutMetrics：<600 2列，>=600 3列，>=840 4列） */
.card-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.video-grid {
  gap: 12px;
}

@media (min-width: 600px) {
  .card-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (min-width: 840px) {
  .card-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.tile-skeleton {
  aspect-ratio: 0.76;
  border-radius: 18px;
}

/* 视频卡片（对齐 VideoTile） */
.video-tile {
  position: relative;
  width: 100%;
  aspect-ratio: 0.76;
  border-radius: 18px;
  overflow: hidden;
  background: #14191d;
  border: 1px solid var(--card-border, #ebeff5);
  text-align: left;
  padding: 0;
}

.tile-fallback-img,
.tile-media {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.video-tile-scrim {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 94px;
  background: linear-gradient(180deg, transparent 0%, rgba(0, 0, 0, 0.8) 100%);
}

.video-play-badge {
  position: absolute;
  top: 10px;
  right: 10px;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.45);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.video-tile-meta {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 12px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.video-tile-author {
  color: rgba(255, 255, 255, 0.78);
  font-size: 11px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.video-tile-caption {
  color: #ffffff;
  font-size: 14px;
  font-weight: 700;
  line-height: 1.3;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* 直播与演示卡片（对齐 RoomTile & SampleRoomTile） */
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

/* 状态卡片（对齐 QumiStatusCard） */
.status-wrap {
  padding: 20px 0;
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

/* 交友页样式（对齐 QumiFriendsScreen） */
.friends-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 2px 0 6px;
}

.friends-sections {
  display: flex;
  align-items: baseline;
  gap: 18px;
}

.friends-sec-btn {
  padding: 0;
  color: var(--muted, #6b7382);
  font-size: 15px;
  font-weight: 600;
}

.friends-sec-btn.active {
  color: var(--ink, #171a20);
  font-size: 19px;
  font-weight: 700;
}

.friends-actions {
  display: flex;
  align-items: center;
  gap: 4px;
}

.filter-trigger-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 10px;
  color: var(--ink, #171a20);
  font-size: 15px;
  font-weight: 500;
}

.same-region-tip {
  margin: 0 0 8px;
  color: var(--muted, #6b7382);
  font-size: 12px;
}

.friends-banner {
  position: relative;
  height: 132px;
  border-radius: 18px;
  overflow: hidden;
  border: 1px solid var(--card-border, #ebeff5);
  margin-bottom: 10px;
  cursor: pointer;
}

.banner-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.banner-heart-badge {
  position: absolute;
  right: 12px;
  bottom: 10px;
  width: 34px;
  height: 34px;
  object-fit: contain;
  pointer-events: none;
}

.following-sec-label {
  color: var(--muted, #6b7382);
  font-size: 13px;
  padding: 4px 0 8px;
}

.friends-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.friend-skeleton {
  height: 76px;
  border-radius: 18px;
}

.friend-card {
  border-radius: 18px;
  padding: 14px;
  display: flex;
  align-items: center;
  gap: 12px;
  cursor: pointer;
}

.friend-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.friend-name {
  color: var(--ink, #171a20);
  font-size: 15px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.friend-desc {
  color: var(--muted, #6b7382);
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.friend-id {
  color: var(--muted, #6b7382);
  font-size: 11px;
}

.friend-card-actions {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
}

.friend-follow-pill {
  height: 32px;
  padding: 0 14px;
  border-radius: 999px;
  background: var(--accent, #7044d8);
  color: #ffffff;
  font-size: 12px;
  font-weight: 600;
}

.friend-follow-pill.followed {
  background: var(--accent-soft, #f1ecff);
  color: var(--accent, #7044d8);
}

.friend-sub-links {
  display: flex;
  align-items: center;
  gap: 8px;
}

.friend-link-btn {
  padding: 2px 4px;
  color: var(--accent, #7044d8);
  font-size: 12px;
  font-weight: 600;
}

.friend-link-btn.muted {
  color: var(--muted, #6b7382);
  font-weight: 500;
}

.load-more-row {
  display: flex;
  justify-content: center;
  padding: 12px 0 4px;
}

.text-more-btn {
  padding: 8px 18px;
  border-radius: 999px;
  color: var(--accent, #7044d8);
  font-size: 13px;
  font-weight: 600;
}

/* 主播介绍弹窗（对齐 HostIntroductionPage） */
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

/* 筛选抽屉 */
.filter-sheet-body {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding-top: 6px;
}

.filter-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.filter-group-label {
  color: var(--muted, #6b7382);
  font-size: 13px;
}

.filter-chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.sheet-chip {
  height: 34px;
  padding: 0 16px;
  border-radius: 999px;
  border: 1px solid var(--card-border, #ebeff5);
  background: var(--canvas, #f5f6f8);
  color: var(--ink, #171a20);
  font-size: 13px;
  font-weight: 500;
}

.sheet-chip.active {
  border-color: var(--accent, #7044d8);
  background: var(--accent-soft, #f1ecff);
  color: var(--accent, #7044d8);
  font-weight: 600;
}

.filter-sheet-actions {
  display: flex;
  gap: 10px;
  padding-top: 4px;
}

.sheet-btn-outline,
.sheet-btn-primary {
  flex: 1;
  height: 42px;
  border-radius: 999px;
  font-size: 14px;
  font-weight: 600;
}

.sheet-btn-outline {
  border: 1px solid var(--card-border, #ebeff5);
  background: #ffffff;
  color: var(--ink, #171a20);
}

.sheet-btn-primary {
  background: var(--accent, #7044d8);
  color: #ffffff;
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
