<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  Bookmark,
  Flag,
  Heart,
  MessageCircle,
  Radio,
  Video,
} from 'lucide-vue-next';
import { resolveApiMediaUrl } from '@/api/client';
import { platformApi } from '@/api/platform';
import AuthedMedia from '@/components/AuthedMedia.vue';
import ModalDialog from '@/components/ModalDialog.vue';
import ScreenHeader from '@/components/ScreenHeader.vue';
import UserAvatar from '@/components/UserAvatar.vue';
import { useCallStore } from '@/stores/callStore';
import { cacheMoment, cacheMoments } from '@/stores/momentCache';
import { useSessionStore } from '@/stores/session';
import type { BilldRoom, MomentPost, PublicUser } from '@/types/platform';
import { formatRelativeTime } from '@/utils/money';

const route = useRoute();
const router = useRouter();
const session = useSessionStore();
const callStore = useCallStore();

const targetUserId = computed(() => Number(route.params.userId || 0));
const isSelf = computed(() => Boolean(session.user?.id && session.user.id === targetUserId.value));

const activeTab = ref<'about' | 'moments'>('about');
const user = ref<PublicUser | null>(null);
const liveRoom = ref<BilldRoom | null>(null);
const moments = ref<MomentPost[]>([]);
const loading = ref(true);
const coverFailed = ref(false);
const coverSrc = computed(() => resolveApiMediaUrl(`/user/profile-covers/${targetUserId.value}`));

const isBlocked = ref(false);
const blockConfirmOpen = ref(false);
const blockBusy = ref(false);
const isCloseFriend = ref(false);
const outgoingClosePending = ref(false);
const followBusy = ref(false);

const displayCoverUrl = computed(() => {
  if (!coverFailed.value && coverSrc.value) return coverSrc.value;
  return '/assets/qumi_profile_cover.png';
});

const selfAgeGenderBadge = computed(() => {
  if (!isSelf.value || !session.profile) return '';
  const g = session.profile.gender === 'FEMALE' ? '♀' : '♂';
  const a = session.profile.age ? `${session.profile.age}岁` : '';
  return `${g} ${a}`.trim();
});

/** 拉取用户主页详情、直播状态、动态作品与好友关系 */
async function loadProfile() {
  const uid = targetUserId.value;
  if (!uid || !session.token) return;
  loading.value = true;
  coverFailed.value = false;
  try {
    if (!isSelf.value) {
      void platformApi.recordProfileVisit(session.token, uid).catch(() => {});
    }

    const [foundUsers, rooms, momentsRes, cfData, blockedList] = await Promise.all([
      platformApi.searchUsers(session.token, String(uid)).catch(() => []),
      platformApi.liveRooms().catch(() => []),
      platformApi
        .moments(session.token, 'user', { userId: uid })
        .catch(() => ({ moments: [], nextCursor: '' })),
      !isSelf.value
        ? platformApi
            .closeFriends(session.token)
            .catch(() => ({ friends: [], incoming: [], outgoing: [] }))
        : Promise.resolve({ friends: [], incoming: [], outgoing: [] }),
      !isSelf.value ? platformApi.blockedUsers(session.token).catch(() => []) : Promise.resolve([]),
    ]);

    const exact = foundUsers.find((u) => u.id === uid) || null;
    if (exact) {
      user.value = exact;
    } else if (isSelf.value && session.user) {
      user.value = {
        id: session.user.id,
        publicId: session.user.publicId,
        username: session.user.username,
        avatar: session.user.avatar,
        description: null,
        isFollowing: false,
      };
    } else if (momentsRes.moments[0]) {
      const m = momentsRes.moments[0];
      user.value = {
        id: m.userId,
        publicId: m.userId,
        username: m.username,
        avatar: m.avatar,
        description: null,
        isFollowing: m.isFollowing,
      };
    }

    liveRoom.value = rooms.find((r) => r.creatorId === uid) || null;
    cacheMoments(momentsRes.moments);
    moments.value = momentsRes.moments;
    isCloseFriend.value = cfData.friends.some((f) => f.user.id === uid);
    outgoingClosePending.value = cfData.outgoing.some((f) => f.user.id === uid);
    isBlocked.value = blockedList.some((b) => b.user.id === uid);
  } finally {
    loading.value = false;
  }
}

async function toggleFollow() {
  if (!session.token || !user.value || followBusy.value || isSelf.value) return;
  followBusy.value = true;
  try {
    const next = await platformApi.setFollowing(
      session.token,
      user.value.id,
      !user.value.isFollowing,
    );
    user.value = { ...user.value, isFollowing: next };
    session.showToast(next ? '已关注' : '已取消关注');
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '操作失败');
  } finally {
    followBusy.value = false;
  }
}

async function toggleCloseFriend() {
  if (!session.token || !user.value || isSelf.value) return;
  try {
    if (isCloseFriend.value) {
      await platformApi.removeCloseFriend(session.token, user.value.id);
      isCloseFriend.value = false;
      session.showToast('已移出蜜友分组');
    } else if (!outgoingClosePending.value) {
      await platformApi.requestCloseFriend(session.token, user.value.id);
      outgoingClosePending.value = true;
      session.showToast('已发送蜜友邀请');
    }
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '操作失败');
  }
}

/** 屏蔽或解除屏蔽当前用户 */
async function confirmToggleBlock() {
  if (!session.token || !user.value || isSelf.value || blockBusy.value) return;
  blockBusy.value = true;
  try {
    if (isBlocked.value) {
      await platformApi.unblockUser(session.token, user.value.id);
      isBlocked.value = false;
      session.showToast('已解除屏蔽');
    } else {
      await platformApi.blockUser(session.token, user.value.id);
      isBlocked.value = true;
      session.showToast('已加入拉黑列表');
    }
    blockConfirmOpen.value = false;
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '操作失败');
  } finally {
    blockBusy.value = false;
  }
}

async function toggleLikePost(post: MomentPost) {
  if (!session.token) return;
  const next = !post.isLiked;
  post.isLiked = next;
  post.likeCount = Math.max(0, post.likeCount + (next ? 1 : -1));
  cacheMoment(post);
  try {
    await platformApi.likeMoment(session.token, post.id, next);
  } catch {
    post.isLiked = !next;
    post.likeCount = Math.max(0, post.likeCount + (next ? -1 : 1));
  }
}

function startCall(mode: 'voice' | 'video') {
  if (!user.value) return;
  void callStore.requestDial(
    {
      peerId: String(user.value.id),
      peerName: user.value.username,
      peerAvatar: user.value.avatar,
    },
    mode,
  );
}

watch(targetUserId, () => {
  void loadProfile();
});

onMounted(() => {
  void loadProfile();
});
</script>

<template>
  <div class="profile-page" :class="{ 'has-bottom-bar': !isSelf && user }">
    <!-- 对齐 Android QumiPublicProfileScreen 白色顶栏 + 右侧「屏蔽」/「编辑资料」 -->
    <ScreenHeader :title="user?.username || '个人主页'" @back="router.back()">
      <template #right>
        <div v-if="!isSelf" class="header-actions">
          <button
            type="button"
            class="header-text-btn qumi-press"
            @click="blockConfirmOpen = true"
          >
            {{ isBlocked ? '已屏蔽' : '屏蔽' }}
          </button>
          <button
            type="button"
            class="header-icon-btn qumi-press"
            aria-label="举报"
            @click="router.push({ path: '/report', query: { targetUserId: String(targetUserId) } })"
          >
            <Flag :size="16" />
          </button>
        </div>
        <button
          v-else
          type="button"
          class="header-text-btn accent qumi-press"
          @click="router.push('/mine/profile')"
        >
          编辑资料
        </button>
      </template>
    </ScreenHeader>

    <div class="qumi-container">
      <!-- 238dp 封面图 + 左下角 82dp 头像 -->
      <div class="cover-box">
        <img
          :src="displayCoverUrl"
          alt="个人主页封面"
          class="cover-img"
          @error="coverFailed = true"
        />
        <div class="cover-gradient" />

        <div class="avatar-anchor">
          <div class="avatar-ring">
            <UserAvatar :avatar="user?.avatar" :name="user?.username || '用户'" :size="82" />
          </div>
        </div>

        <button
          v-if="liveRoom"
          type="button"
          class="live-floating-pill qumi-press"
          @click="router.push(`/room/${liveRoom.roomId}`)"
        >
          <Radio :size="14" />
          <span>直播中 · {{ liveRoom.title }}</span>
        </button>
      </div>

      <!-- 用户名、ID、勋章与简介 -->
      <section class="identity-sec">
        <h1 class="u-name">
          {{ user?.username || (loading ? '加载中…' : `用户 #${targetUserId}`) }}
        </h1>
        <p class="u-id">ID {{ user?.publicId || targetUserId }}</p>
        <p class="u-bio">{{ user?.description || '这个人很神秘，还没有留下简介。' }}</p>

        <!-- 等级与魅力/财富勋章条 -->
        <div class="badges-strip">
          <span v-if="selfAgeGenderBadge" class="age-chip">{{ selfAgeGenderBadge }}</span>
          <span class="img-chip">
            <img src="/assets/qumi_profile_level.png" alt="等级" />
            <span>Lv.{{ isSelf ? (session.level?.viewerLevel ?? 1) : 1 }}</span>
          </span>
          <span class="img-chip">
            <img src="/assets/qumi_profile_charm.png" alt="魅力" />
            <span>魅力认证</span>
          </span>
          <span class="img-chip">
            <img src="/assets/qumi_profile_wealth.png" alt="守护" />
            <span>荣誉徽章</span>
          </span>
        </div>
      </section>

      <!-- 「关于TA」与「动态」双栏切换 -->
      <div class="profile-tabs">
        <button
          type="button"
          class="ptab-btn qumi-press"
          :class="{ active: activeTab === 'about' }"
          @click="activeTab = 'about'"
        >
          <span>{{ isSelf ? '关于我' : '关于TA' }}</span>
          <i v-if="activeTab === 'about'" class="ptab-line" />
        </button>
        <button
          type="button"
          class="ptab-btn qumi-press"
          :class="{ active: activeTab === 'moments' }"
          @click="activeTab = 'moments'"
        >
          <span>动态 ({{ moments.length }})</span>
          <i v-if="activeTab === 'moments'" class="ptab-line" />
        </button>
      </div>

      <!-- Tab 1：关于 TA 与音视频互动 -->
      <div v-if="activeTab === 'about'" class="tab-panel">
        <section class="qumi-card info-card">
          <h3>档案信息</h3>
          <div class="info-row">
            <span>现场号</span>
            <strong>{{ user?.publicId || targetUserId }}</strong>
          </div>
          <div class="info-row">
            <span>个性签名</span>
            <strong>{{ user?.description || '暂未填写签名' }}</strong>
          </div>
          <div class="info-row">
            <span>公开动态</span>
            <strong>{{ moments.length }} 条作品</strong>
          </div>
        </section>

        <!-- 他人主页展示 1v1 音视频通话与蜜友互动卡片 -->
        <section v-if="!isSelf && user" class="qumi-card social-card">
          <h3>实时互动</h3>
          <div class="social-grid">
            <button type="button" class="social-tile qumi-press" @click="startCall('voice')">
              <img src="/assets/qumi_profile_phone.png" alt="语音通话" class="tile-png" />
              <span>语音通话</span>
            </button>
            <button type="button" class="social-tile qumi-press" @click="startCall('video')">
              <span class="tile-lucide"><Video :size="20" color="#7044D8" /></span>
              <span>视频通话</span>
            </button>
            <button type="button" class="social-tile qumi-press" @click="toggleCloseFriend">
              <img src="/assets/qumi_profile_greeting.png" alt="蜜友" class="tile-png" />
              <span>
                {{ isCloseFriend ? '已是蜜友' : outgoingClosePending ? '蜜友待通过' : '加为蜜友' }}
              </span>
            </button>
          </div>
        </section>
      </div>

      <!-- Tab 2：TA 的动态作品列表 -->
      <div v-else class="tab-panel">
        <div v-if="loading && moments.length === 0" class="qumi-card empty-box">
          正在加载动态…
        </div>
        <div v-else-if="moments.length === 0" class="qumi-card empty-box">
          对方暂时还没有公开发布动态
        </div>
        <div v-else class="moment-list">
          <article
            v-for="m in moments"
            :key="m.id"
            class="qumi-card m-card"
            @click="
              cacheMoment(m);
              router.push(`/moments/${m.id}`);
            "
          >
            <span class="m-time">{{ formatRelativeTime(m.createdAt) }}</span>
            <p v-if="m.content" class="m-text">{{ m.content }}</p>
            <div
              v-if="m.mediaPath"
              class="m-media"
              @click.stop="
                m.mediaKind === 'video'
                  ? undefined
                  : (cacheMoment(m), router.push(`/moments/${m.id}`))
              "
            >
              <AuthedMedia
                :src="m.mediaPath"
                :kind="m.mediaKind === 'video' ? 'video' : 'image'"
                :controls="m.mediaKind === 'video'"
              />
            </div>
            <div class="m-footer">
              <button
                type="button"
                class="m-act"
                :class="{ active: m.isLiked }"
                @click.stop="toggleLikePost(m)"
              >
                <Heart :size="15" :fill="m.isLiked ? 'currentColor' : 'none'" />
                <span>{{ m.likeCount }}</span>
              </button>
              <span class="m-act"><MessageCircle :size="15" /> {{ m.commentCount }}</span>
              <span class="m-act"><Bookmark :size="15" /> {{ m.favoriteCount }}</span>
            </div>
          </article>
        </div>
      </div>
    </div>

    <!-- 底部固定操作栏（对齐 Android QumiPublicProfileScreen 私信 + 关注双按钮） -->
    <footer v-if="!isSelf && user" class="bottom-action-bar">
      <div class="qumi-container bar-inner">
        <button
          type="button"
          class="btn-outline-dm qumi-press"
          @click="router.push(`/messages/chat/${user.id}`)"
        >
          <img src="/assets/qumi_profile_message.png" alt="" class="btn-icon" />
          <span>私信</span>
        </button>

        <button
          type="button"
          class="btn-primary-follow qumi-press"
          :class="{ followed: user.isFollowing }"
          :disabled="followBusy"
          @click="toggleFollow"
        >
          <img
            v-if="!user.isFollowing"
            src="/assets/qumi_profile_follow.png"
            alt=""
            class="btn-icon"
          />
          <span>{{ user.isFollowing ? '已关注' : '+ 关注' }}</span>
        </button>
      </div>
    </footer>

    <!-- 屏蔽确认弹窗（对齐 Android DirectChatProfile） -->
    <ModalDialog
      :open="blockConfirmOpen"
      :title="isBlocked ? `解除屏蔽 ${user?.username || ''}？` : `屏蔽 ${user?.username || ''}？`"
      :message="
        isBlocked
          ? '解除屏蔽后，对方可恢复向您发送私信与互动。'
          : '该用户会加入黑名单，可在「设置 -> 拉黑列表」中随时解除屏蔽。'
      "
      :confirm-label="blockBusy ? '处理中…' : isBlocked ? '解除屏蔽' : '屏蔽'"
      dismiss-label="取消"
      :destructive="!isBlocked"
      :confirm-disabled="blockBusy"
      @confirm="confirmToggleBlock"
      @dismiss="blockConfirmOpen = false"
    />
  </div>
</template>

<style scoped>
.profile-page {
  min-height: 100dvh;
  background: var(--canvas);
  padding-bottom: calc(28px + var(--safe-bottom));
}

.profile-page.has-bottom-bar {
  padding-bottom: calc(84px + var(--safe-bottom));
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 4px;
}

.header-text-btn {
  padding: 6px 10px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 600;
  color: var(--ink-secondary);
}

.header-text-btn.accent {
  color: var(--accent);
  background: var(--accent-soft);
}

.header-icon-btn {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--muted);
}

.cover-box {
  position: relative;
  height: 224px;
  background: #2b1d4a;
}

.cover-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.cover-gradient {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(0, 0, 0, 0.08) 0%, rgba(0, 0, 0, 0.42) 100%);
}

.avatar-anchor {
  position: absolute;
  left: 16px;
  bottom: -26px;
  z-index: 2;
}

.avatar-ring {
  padding: 3px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 6px 16px rgba(17, 24, 39, 0.12);
}

.live-floating-pill {
  position: absolute;
  right: 16px;
  bottom: 14px;
  z-index: 2;
  padding: 6px 12px;
  border-radius: 999px;
  background: var(--live);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 700;
  box-shadow: 0 4px 12px rgba(233, 71, 85, 0.4);
}

.identity-sec {
  background: #ffffff;
  padding: 36px 16px 14px;
}

.u-name {
  margin: 0;
  font-size: 23px;
  font-weight: 700;
  color: var(--ink);
}

.u-id {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--muted);
}

.u-bio {
  margin: 8px 0 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--ink-secondary);
}

.badges-strip {
  margin-top: 10px;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.age-chip {
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(242, 120, 172, 0.14);
  color: #e25590;
  font-size: 11px;
  font-weight: 700;
}

.img-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 9px;
  border-radius: 999px;
  background: #f5f6fa;
  font-size: 11px;
  font-weight: 600;
  color: var(--ink-secondary);
}

.img-chip img {
  width: 15px;
  height: 15px;
  object-fit: contain;
}

.profile-tabs {
  display: flex;
  background: #ffffff;
  border-top: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
  padding: 0 16px;
  gap: 24px;
}

.ptab-btn {
  height: 44px;
  font-size: 14px;
  font-weight: 600;
  color: var(--muted);
  position: relative;
  display: inline-flex;
  align-items: center;
}

.ptab-btn.active {
  color: var(--ink);
  font-weight: 700;
}

.ptab-line {
  position: absolute;
  left: 15%;
  right: 15%;
  bottom: 0;
  height: 3px;
  border-radius: 3px;
  background: var(--accent);
}

.tab-panel {
  padding: 12px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.info-card,
.social-card {
  padding: 15px;
}

.info-card h3,
.social-card h3 {
  margin: 0 0 10px;
  font-size: 14px;
  color: var(--ink);
}

.info-row {
  padding: 9px 0;
  border-bottom: 1px solid var(--line);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
}

.info-row:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.info-row span {
  color: var(--muted);
}

.info-row strong {
  color: var(--ink);
  font-weight: 600;
}

.social-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.social-tile {
  padding: 12px 8px;
  border-radius: 14px;
  background: var(--canvas);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-secondary);
}

.tile-png {
  width: 26px;
  height: 26px;
  object-fit: contain;
}

.tile-lucide {
  width: 26px;
  height: 26px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.empty-box {
  padding: 40px 16px;
  text-align: center;
  font-size: 13px;
  color: var(--muted);
}

.moment-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.m-card {
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  cursor: pointer;
}

.m-time {
  font-size: 12px;
  color: var(--muted);
}

.m-text {
  margin: 0;
  font-size: 14px;
  line-height: 1.55;
  color: var(--ink);
  white-space: pre-wrap;
}

.m-media {
  border-radius: 12px;
  overflow: hidden;
  max-height: 240px;
  background: #12101a;
}

.m-media :deep(img),
.m-media :deep(video) {
  width: 100%;
  max-height: 240px;
  object-fit: cover;
  display: block;
}

.m-footer {
  display: flex;
  align-items: center;
  gap: 18px;
  padding-top: 4px;
}

.m-act {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--muted);
}

.m-act.active {
  color: var(--live);
}

.bottom-action-bar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 25;
  background: #ffffff;
  border-top: 1px solid var(--line);
  padding: 10px 16px calc(10px + var(--safe-bottom));
}

.bar-inner {
  display: grid;
  grid-template-columns: 1fr 1.35fr;
  gap: 12px;
}

.btn-outline-dm {
  height: 44px;
  border-radius: 999px;
  border: 1.2px solid var(--line);
  background: #ffffff;
  color: var(--ink);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 14px;
  font-weight: 700;
}

.btn-primary-follow {
  height: 44px;
  border-radius: 999px;
  background: var(--accent);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 14px;
  font-weight: 700;
}

.btn-primary-follow.followed {
  background: var(--raised);
  color: var(--muted);
}

.btn-icon {
  width: 18px;
  height: 18px;
  object-fit: contain;
}
</style>
