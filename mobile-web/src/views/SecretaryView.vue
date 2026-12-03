<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  ArrowLeft,
  ChevronRight,
  CirclePlus,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  MoreHorizontal,
  PhoneCall,
  Smartphone,
  Smile,
  Sparkles,
  Star,
  Trophy,
  UserPlus,
  Video,
} from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import ModalDialog from '@/components/ModalDialog.vue';
import { useSessionStore } from '@/stores/session';

const router = useRouter();
const session = useSessionStore();

// 子页面状态：聊天页 / 设置页 / 个人主页（对齐 QumiSecretaryChatScreen / Settings / Profile）
const subview = ref<'chat' | 'settings' | 'profile'>('chat');

const DEFAULT_SECRETARY_MSG =
  '严禁用户以承诺见面、交换微信、做女朋友等理由索要礼物，一经发现严格处罚。同时也希望各位嘉宾理性消费，切勿借钱、转账或者发红包、现金给未见面的男女嘉宾或主播。谨防诈骗! 用户可在视频交友，私聊中通过语音播报，自由交换联系方式。平台没有语音屏蔽功能，没有需要消费才能解锁交换联系方式的限制。平台没有任何刷单充值返现活动，一切以刷单充值返现为理由要求充值的都是诈骗!';

const loading = ref(true);
const following = ref<boolean | null>(null);
const contentValue = ref<Record<string, unknown> | null>(null);
const busyFollow = ref(false);

// 聊天输入与底部托盘状态
const draft = ref('');
const tray = ref<'emoji' | 'media' | 'video' | null>(null);
const noticeMessage = ref<string | null>(null);

// 个人主页与系统账号举报弹窗状态（对齐 QumiSecretaryProfileScreen & QumiSystemReportDialog）
const profileDynamicTab = ref(false);
const profileMoreSheetOpen = ref(false);
const systemReportOpen = ref(false);
const reportCategories = ['其他', '传播谣言', '盗用版权', '政治暴恐', '诈骗', '恶意骚扰'];
const selectedReportCat = ref(0);
const systemReportContent = ref('');
const systemReportError = ref<string | null>(null);

const stickerEmojis = [
  { src: '/assets/emoji_grin.png', char: '😀' },
  { src: '/assets/emoji_smile.png', char: '😊' },
  { src: '/assets/emoji_joy.png', char: '😂' },
  { src: '/assets/emoji_wink.png', char: '😉' },
  { src: '/assets/emoji_heart_eyes.png', char: '😍' },
];
const fullEmojis =
  '😀 😃 😄 😁 😆 😅 😂 🤣 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😗 😙 😚 😋 😛 😝 😜 🤪 🤨 🧐 🤓 😎 🥳 😏 😒 😞 😔 😟 😕 🙁 ☹️ 😣 😖 😫 😩 🥺 😢 😭 😤 😠 😡 🤯 😳 🥵 🥶 😱 😨 😰 😥 😓 🤗 🤔 🤭 🤫 🤥 😶 😐 😑 😬 🙄 😯 😦 😧 😮 😲 🥱 😴 🤤 😪 😵 🤐 🥴 🤢 🤮 🤧 😷 🤒 🤕 👍 👎 👏 🙌 👐 🤝 🙏 💪 👋 ✌️ 🤟 ❤️ 💜 💛 💕 💖 💗 💓 💞 💯 🔥 🎉 🎁 🌹 🌸 🌙 ⭐ ☀️ 🍀'
    .split(' ')
    .filter(Boolean);

const secretaryMessage = computed(() => {
  const custom = contentValue.value?.message || contentValue.value?.summary || contentValue.value?.description;
  if (typeof custom === 'string' && custom.trim()) return custom.trim();
  return DEFAULT_SECRETARY_MSG;
});

const extraBulletinLines = computed(() => {
  const raw = contentValue.value?.items || contentValue.value?.notices;
  if (Array.isArray(raw)) {
    return raw
      .map((item) => (typeof item === 'string' ? item : JSON.stringify(item)))
      .filter(Boolean);
  }
  return [];
});

async function loadData() {
  loading.value = true;
  try {
    const [content, followState] = await Promise.all([
      platformApi.platformContent('secretary').catch(() => ({ version: 0, configured: false, value: null })),
      session.token ? platformApi.secretaryFollowing(session.token).catch(() => false) : Promise.resolve(false),
    ]);
    contentValue.value = content.value;
    following.value = followState;
  } finally {
    loading.value = false;
  }
}

async function toggleFollow(forceFollow?: boolean) {
  if (!session.token || busyFollow.value) return;
  busyFollow.value = true;
  const nextTarget = typeof forceFollow === 'boolean' ? forceFollow : !following.value;
  try {
    following.value = await platformApi.secretaryFollowing(session.token, nextTarget);
  } catch {
    noticeMessage.value = '关注失败，请重试';
  } finally {
    busyFollow.value = false;
  }
}

function toggleTray(next: 'emoji' | 'media') {
  tray.value = tray.value === next ? null : next;
}

function appendEmoji(char: string) {
  draft.value = (draft.value + char).slice(0, 300);
}

function openSystemReport() {
  profileMoreSheetOpen.value = false;
  systemReportError.value = null;
  systemReportOpen.value = true;
}

function submitSystemReport() {
  systemReportError.value = '小秘书为系统展示账号，没有可举报的平台用户 ID。';
}

onMounted(() => {
  void loadData();
});
</script>

<template>
  <div class="secretary-root">
    <!-- ==================== 1. 现场小秘书聊天页 (QumiSecretaryChatScreen) ==================== -->
    <div v-if="subview === 'chat'" class="sec-chat-screen">
      <div class="sec-shell">
        <!-- 56px 顶部栏 -->
        <header class="sec-topbar">
          <button type="button" class="top-ic-btn qumi-press" aria-label="返回" @click="router.back()">
            <ArrowLeft :size="22" />
          </button>
          <h1>现场小秘书</h1>
          <button type="button" class="top-ic-btn qumi-press" aria-label="设置" @click="subview = 'settings'">
            <MoreHorizontal :size="22" />
          </button>
        </header>

        <!-- 40px #6045E9 关注横幅 -->
        <div class="sec-follow-bar">
          <Heart :size="18" class="follow-heart" />
          <span class="follow-text">关注TA成为好友，随时畅聊</span>
          <button
            type="button"
            class="follow-action-pill qumi-press"
            :disabled="busyFollow"
            @click="toggleFollow(true)"
          >
            {{ busyFollow ? '处理中' : following ? '已关注' : '关注' }}
          </button>
        </div>

        <!-- 顶部反诈安全提醒文案 -->
        <p class="sec-safety-banner">
          安全提醒:请勿透漏验证码等个人信息，若有涉及加 qq/微信、帮注册账号、转账、视频、下载软件等，请提高警惕谨防诈骗
        </p>

        <!-- 消息滚动区 -->
        <main class="sec-msg-scroll">
          <div class="sec-time-label">今天10:00</div>

          <div class="sec-msg-item">
            <img
              src="/assets/qumi_secretary_avatar.png"
              alt="现场小秘书"
              class="sec-avatar-40 qumi-press"
              @click="subview = 'profile'"
            />
            <div class="sec-bubble">
              <p>{{ secretaryMessage }}</p>
            </div>
          </div>

          <!-- 后台额外配置的通知条目（如有） -->
          <div v-for="(line, idx) in extraBulletinLines" :key="idx" class="sec-msg-item extra">
            <img
              src="/assets/qumi_secretary_avatar.png"
              alt="现场小秘书"
              class="sec-avatar-40"
            />
            <div class="sec-bubble">
              <p>{{ line }}</p>
            </div>
          </div>
        </main>

        <!-- 右下角快捷“🌹 红玫瑰”胶囊 -->
        <div class="rose-row">
          <button
            type="button"
            class="rose-pill qumi-press"
            @click="noticeMessage = '系统小秘书暂不支持收礼，请在用户私信中使用。'"
          >
            <span class="rose-emoji">🌹</span>
            <span class="rose-label">红玫瑰</span>
          </button>
        </div>

        <!-- 输入框行（42px #F6F6F6 圆角 10px + #6045E9 发送按钮） -->
        <div class="sec-input-wrap">
          <div class="sec-input-box">
            <input
              v-model="draft"
              type="text"
              maxlength="300"
              placeholder="发送消息…"
              @keydown.enter.prevent="noticeMessage = '系统小秘书暂不支持回复，请在用户私信中发送消息。'"
            />
            <button
              type="button"
              class="sec-send-btn qumi-press"
              @click="noticeMessage = '系统小秘书暂不支持回复，请在用户私信中发送消息。'"
            >
              发送
            </button>
          </div>
        </div>

        <!-- 底部 5 枚圆形工具按钮 -->
        <div class="sec-tools-row">
          <button
            type="button"
            class="sec-tool-circle voice qumi-press"
            aria-label="语音通话"
            @click="noticeMessage = '系统小秘书暂不支持语音通话，请在用户私信中使用。'"
          >
            <PhoneCall :size="20" />
          </button>

          <button
            type="button"
            class="sec-tool-circle video qumi-press"
            aria-label="视频通话"
            @click="noticeMessage = '系统小秘书暂不支持视频通话，请在用户私信中使用。'"
          >
            <Video :size="20" />
          </button>

          <button
            type="button"
            class="sec-gift-img-btn qumi-press"
            aria-label="赠送礼物"
            @click="noticeMessage = '系统小秘书暂不支持收礼，请在用户私信中使用。'"
          >
            <img src="/assets/qumi_chat_gift.png" alt="赠送礼物" />
          </button>

          <button
            type="button"
            class="sec-tool-circle neutral qumi-press"
            aria-label="表情"
            @click="toggleTray('emoji')"
          >
            <Smile :size="20" />
          </button>

          <button
            type="button"
            class="sec-tool-circle neutral qumi-press"
            aria-label="更多"
            @click="toggleTray('media')"
          >
            <CirclePlus :size="20" />
          </button>
        </div>

        <!-- 底部展开面板：表情 / 媒体 / 视频类型 -->
        <div v-if="tray === 'emoji'" class="sec-tray emoji-tray">
          <div class="sticker-row">
            <button
              v-for="item in stickerEmojis"
              :key="item.src"
              type="button"
              class="sticker-cell qumi-press"
              @click="appendEmoji(item.char)"
            >
              <img :src="item.src" :alt="item.char" />
            </button>
          </div>
          <div class="emoji-grid">
            <button
              v-for="e in fullEmojis"
              :key="e"
              type="button"
              class="emoji-cell qumi-press"
              @click="appendEmoji(e)"
            >
              {{ e }}
            </button>
          </div>
        </div>

        <div v-else-if="tray === 'media'" class="sec-tray media-tray">
          <button
            type="button"
            class="media-tile qumi-press"
            @click="noticeMessage = '系统小秘书暂不支持收图，请在用户私信中使用。'"
          >
            <span class="media-tile-box green"><ImageIcon :size="28" /></span>
            <span class="media-tile-label">图片</span>
          </button>
          <button type="button" class="media-tile qumi-press" @click="tray = 'video'">
            <span class="media-tile-box blue"><Video :size="28" /></span>
            <span class="media-tile-label">视频</span>
          </button>
        </div>

        <div v-else-if="tray === 'video'" class="sec-tray media-tray">
          <button
            type="button"
            class="media-tile qumi-press"
            @click="noticeMessage = '系统小秘书暂不支持收视频，请在用户私信中使用。'"
          >
            <span class="media-tile-box blue"><Video :size="28" /></span>
            <span class="media-tile-label">免费视频</span>
          </button>
          <button
            type="button"
            class="media-tile qumi-press"
            @click="noticeMessage = '审核通过的主播可在用户私信中发送付费视频。'"
          >
            <span class="media-tile-box purple"><Video :size="28" /></span>
            <span class="media-tile-label">付费视频</span>
          </button>
        </div>
      </div>
    </div>

    <!-- ==================== 2. 聊天设置页 (QumiSecretarySettingsScreen) ==================== -->
    <div v-else-if="subview === 'settings'" class="sec-settings-screen">
      <div class="sec-shell">
        <header class="sec-topbar border-b">
          <button type="button" class="top-ic-btn qumi-press" aria-label="返回" @click="subview = 'chat'">
            <ArrowLeft :size="22" />
          </button>
          <h1>设置</h1>
          <span class="top-ic-placeholder" />
        </header>

        <!-- 112px 个人主页入口行 -->
        <button type="button" class="settings-profile-row qumi-press" @click="subview = 'profile'">
          <img src="/assets/qumi_secretary_avatar.png" alt="现场小秘书" class="settings-avatar-48" />
          <span class="settings-name">现场小秘书</span>
          <span class="settings-home-txt">主页</span>
          <ChevronRight :size="20" />
        </button>

        <div class="settings-band" />

        <div class="settings-item">
          <span>置顶聊天</span>
          <span class="disabled-switch" aria-disabled="true"><i /></span>
        </div>
        <div class="settings-divider" />

        <button
          type="button"
          class="settings-item clickable qumi-press"
          @click="session.showToast('系统安全提醒不支持清除')"
        >
          <span>清除聊天记录</span>
          <ChevronRight :size="20" />
        </button>
        <div class="settings-divider" />

        <button type="button" class="settings-item clickable qumi-press" @click="openSystemReport">
          <span>举报</span>
          <ChevronRight :size="20" />
        </button>
        <div class="settings-divider" />

        <div class="settings-item">
          <span>拉黑</span>
          <span class="disabled-switch" aria-disabled="true"><i /></span>
        </div>
      </div>
    </div>

    <!-- ==================== 3. 现场小秘书个人主页 (QumiSecretaryProfileScreen) ==================== -->
    <div v-else-if="subview === 'profile'" class="sec-profile-screen">
      <div class="sec-shell profile-shell">
        <div class="profile-scroll">
          <!-- 260px 封面图 + 渐变遮罩 + 左下 74px 圆形头像 -->
          <div class="profile-hero">
            <img src="/assets/qumi_secretary_avatar.png" alt="封面" class="profile-cover" />
            <div class="profile-scrim" />
            <img src="/assets/qumi_secretary_avatar.png" alt="头像" class="profile-avatar-74" />

            <!-- 悬浮顶部导航栏 -->
            <header class="profile-float-bar">
              <button
                type="button"
                class="float-circle-btn qumi-press"
                aria-label="返回"
                @click="subview = 'settings'"
              >
                <ArrowLeft :size="18" />
              </button>
              <strong>现场小秘书的主页</strong>
              <button
                type="button"
                class="float-circle-btn qumi-press"
                aria-label="更多"
                @click="profileMoreSheetOpen = true"
              >
                <MoreHorizontal :size="18" />
              </button>
            </header>
          </div>

          <!-- 账号名称与 3 枚等级勋章卡 -->
          <section class="profile-summary-block">
            <h2>现场小秘书</h2>
            <p class="sys-tag">系统账号</p>
            <div class="level-cards-row">
              <div class="level-tile gold">
                <Trophy :size="18" class="lvl-ic gold" />
                <div class="lvl-copy">
                  <span>土豪等级</span>
                  <strong>平民级</strong>
                </div>
              </div>
              <div class="level-tile pink">
                <Heart :size="18" class="lvl-ic pink" />
                <div class="lvl-copy">
                  <span>魅力等级</span>
                  <strong>新秀级</strong>
                </div>
              </div>
              <div class="level-tile cyan">
                <Star :size="18" class="lvl-ic cyan" />
                <div class="lvl-copy">
                  <span>个人等级</span>
                  <strong>1级</strong>
                </div>
              </div>
            </div>
          </section>

          <!-- 关于TA / 动态 标签栏 -->
          <div class="profile-tabs-bar">
            <button
              type="button"
              class="p-tab"
              :class="{ active: !profileDynamicTab }"
              @click="profileDynamicTab = false"
            >
              <span>关于TA</span>
              <i class="p-tab-bar" />
            </button>
            <button
              type="button"
              class="p-tab"
              :class="{ active: profileDynamicTab }"
              @click="profileDynamicTab = true"
            >
              <span>动态</span>
              <i class="p-tab-bar" />
            </button>
          </div>

          <!-- 动态为空提示 -->
          <section v-if="profileDynamicTab" class="profile-empty-dynamic">
            <Sparkles :size="36" class="empty-ic" />
            <p>动态服务暂未接入</p>
          </section>

          <!-- 关于TA 详情块 -->
          <section v-else class="profile-about-block">
            <h3>认证信息</h3>
            <div class="phone-cert-pill">
              <Smartphone :size="18" class="cert-ic" />
              <span>手机认证</span>
            </div>

            <h3>个人信息</h3>
            <div class="info-pair-grid">
              <div><span>现居：暂无</span><span>星座：暂无</span></div>
              <div><span>身高：暂无</span><span>体重：暂无</span></div>
              <div><span>职业：暂无</span><span>年收入：暂无</span></div>
              <div><span>婚姻：保密</span><span /></div>
            </div>

            <h3>我的标签</h3>
            <p class="about-desc">系统默认安全与公告指引助手</p>

            <h3>交友心声</h3>
            <p class="about-desc">安全使用平台功能，遇到异常请及时举报反馈。</p>
          </section>
        </div>

        <!-- 底部操作栏：关注 + 私信 + 返回聊天（#E94755 胶囊） -->
        <footer class="profile-bottom-bar">
          <button type="button" class="p-action-col qumi-press" @click="toggleFollow()">
            <UserPlus :size="20" class="live-tint" />
            <span>{{ following ? '已关注' : '关注' }}</span>
          </button>
          <button type="button" class="p-action-col qumi-press" @click="subview = 'chat'">
            <MessageCircle :size="20" class="live-tint" />
            <span>私信</span>
          </button>
          <button type="button" class="p-back-chat-pill qumi-press" @click="subview = 'chat'">
            <Smile :size="20" />
            <span>返回聊天</span>
          </button>
        </footer>
      </div>
    </div>

    <!-- 个人主页右上角“更多”底部弹出菜单（对齐 QumiProfileMoreDialog） -->
    <div v-if="profileMoreSheetOpen" class="more-sheet-mask" @click.self="profileMoreSheetOpen = false">
      <div class="more-sheet-box">
        <button type="button" class="more-sheet-item" @click="openSystemReport">举报</button>
        <div class="more-sheet-gap" />
        <button type="button" class="more-sheet-item muted" @click="profileMoreSheetOpen = false">取消</button>
      </div>
    </div>

    <!-- 系统账号举报全屏弹窗（1:1 对齐 QumiSystemReportDialog & QumiReportScreen） -->
    <div v-if="systemReportOpen" class="sys-report-overlay">
      <div class="sec-shell sys-report-shell">
        <header class="sec-topbar white-bg">
          <button type="button" class="top-ic-btn qumi-press" aria-label="返回" @click="systemReportOpen = false">
            <ArrowLeft :size="22" />
          </button>
          <h1>举报</h1>
          <span class="top-ic-placeholder" />
        </header>

        <div class="sys-report-body">
          <p class="sys-r-label">请选择你要举报的类型</p>
          <div class="sys-r-grid">
            <button
              v-for="(cat, idx) in reportCategories"
              :key="cat"
              type="button"
              class="sys-r-cat"
              :class="{ active: selectedReportCat === idx }"
              @click="selectedReportCat = idx"
            >
              {{ cat }}
            </button>
          </div>

          <textarea
            v-model="systemReportContent"
            maxlength="500"
            class="sys-r-textarea"
            placeholder="详细说明举报内容"
          />

          <p class="sys-r-label">上传截图，最多1张（选填）</p>
          <div class="sys-r-upload-box">+</div>
        </div>

        <footer class="sys-report-footer">
          <p v-if="systemReportError" class="sys-r-err">{{ systemReportError }}</p>
          <button type="button" class="sys-r-submit qumi-press" @click="submitSystemReport">
            提交
          </button>
        </footer>
      </div>
    </div>

    <!-- 温馨提示弹窗 -->
    <ModalDialog
      :open="Boolean(noticeMessage)"
      title="温馨提示"
      :message="noticeMessage || ''"
      confirm-label="知道了"
      @confirm="noticeMessage = null"
      @dismiss="noticeMessage = null"
    />
  </div>
</template>

<style scoped>
.secretary-root {
  min-height: 100dvh;
  background: #ffffff;
  display: flex;
  justify-content: center;
}

.sec-chat-screen,
.sec-settings-screen,
.sec-profile-screen {
  width: 100%;
  min-height: 100dvh;
  display: flex;
  justify-content: center;
}

.sec-shell {
  width: 100%;
  max-width: 640px;
  min-height: 100dvh;
  background: #ffffff;
  display: flex;
  flex-direction: column;
}

/* 顶部栏 */
.sec-topbar {
  height: 56px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 4px;
  flex-shrink: 0;
}

.sec-topbar.border-b {
  border-bottom: 1px solid #eeeeee;
}

.sec-topbar.white-bg {
  background: #ffffff;
}

.sec-topbar h1 {
  margin: 0;
  font-size: 20px;
  font-weight: 500;
  color: #000000;
  text-align: center;
}

.top-ic-btn {
  width: 48px;
  height: 48px;
  background: transparent;
  color: #000000;
  display: grid;
  place-items: center;
}

.top-ic-placeholder {
  width: 48px;
  height: 48px;
}

/* 40px #6045E9 关注横幅 */
.sec-follow-bar {
  height: 40px;
  background: #6045e9;
  padding: 0 16px;
  display: flex;
  align-items: center;
  color: #ffffff;
  flex-shrink: 0;
}

.follow-heart {
  flex-shrink: 0;
}

.follow-text {
  flex: 1;
  margin-left: 8px;
  font-size: 14px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.follow-action-pill {
  padding: 3px 11px;
  border-radius: 12px;
  background: #ffffff;
  color: #6045e9;
  font-size: 12px;
  font-weight: 600;
}

.sec-safety-banner {
  margin: 0;
  padding: 10px 16px;
  color: #777777;
  font-size: 13px;
  line-height: 20px;
}

.sec-msg-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 0 16px 16px;
}

.sec-time-label {
  padding: 12px 0;
  text-align: center;
  color: #77777f;
  font-size: 13px;
}

.sec-msg-item {
  display: flex;
  align-items: flex-start;
  gap: 7px;
}

.sec-msg-item.extra {
  margin-top: 12px;
}

.sec-avatar-40 {
  width: 40px;
  height: 40px;
  margin-top: 4px;
  border-radius: 999px;
  object-fit: cover;
  flex-shrink: 0;
  cursor: pointer;
}

.sec-bubble {
  flex: 1;
  background: #eeeeee;
  border-radius: 15px;
  padding: 13px 12px;
}

.sec-bubble p {
  margin: 0;
  color: #000000;
  font-size: 12px;
  line-height: 21px;
}

.rose-row {
  padding: 5px 15px 9px;
  display: flex;
  justify-content: flex-end;
}

.rose-pill {
  border-radius: 28px;
  background: #f7f7f7;
  padding: 11px 15px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.rose-emoji {
  font-size: 18px;
}

.rose-label {
  font-size: 15px;
  color: #b1b1b1;
}

.sec-input-wrap {
  padding: 0 13px;
}

.sec-input-box {
  height: 42px;
  border-radius: 10px;
  background: #f6f6f6;
  padding: 0 12px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.sec-input-box input {
  flex: 1;
  border: none;
  background: transparent;
  outline: none;
  font-size: 16px;
  color: var(--ink);
}

.sec-input-box input::placeholder {
  color: #85858c;
}

.sec-send-btn {
  border-radius: 8px;
  background: #6045e9;
  color: #ffffff;
  padding: 7px 12px;
  font-size: 15px;
}

.sec-tools-row {
  min-height: 52px;
  padding: 7px 24px calc(7px + var(--safe-bottom));
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.sec-tool-circle {
  width: 38px;
  height: 38px;
  border-radius: 999px;
  display: grid;
  place-items: center;
}

.sec-tool-circle.voice {
  background: #efeaff;
  color: #6347e9;
}

.sec-tool-circle.video {
  background: #e9f0ff;
  color: #3b6be8;
}

.sec-tool-circle.neutral {
  background: #f4f2f9;
  color: #6f628d;
}

.sec-gift-img-btn {
  width: 38px;
  height: 38px;
  border-radius: 999px;
  padding: 0;
  background: #ffeef1;
  display: grid;
  place-items: center;
}

.sec-gift-img-btn img {
  width: 24px;
  height: 24px;
  object-fit: contain;
}

.sec-tray {
  padding: 10px 16px 16px;
  max-height: 220px;
  overflow-y: auto;
}

.sticker-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
}

.sticker-cell {
  width: 44px;
  height: 44px;
  border-radius: 10px;
  background: #f8f6ff;
  display: grid;
  place-items: center;
}

.sticker-cell img {
  width: 32px;
  height: 32px;
  object-fit: contain;
}

.emoji-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 4px;
}

.emoji-cell {
  height: 42px;
  border-radius: 9px;
  background: #f8f6ff;
  font-size: 24px;
  display: grid;
  place-items: center;
}

.media-tray {
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 10px 24px;
}

.media-tile {
  background: transparent;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.media-tile-box {
  width: 58px;
  height: 58px;
  border-radius: 15px;
  background: #f5f5f8;
  display: grid;
  place-items: center;
}

.media-tile-box.green {
  color: #45c66b;
}

.media-tile-box.blue {
  color: #5d75e8;
}

.media-tile-box.purple {
  color: #6045e9;
}

.media-tile-label {
  font-size: 12px;
  color: var(--subtle);
}

/* 设置页样式 */
.settings-profile-row {
  width: 100%;
  height: 112px;
  padding: 0 18px;
  background: #ffffff;
  display: flex;
  align-items: center;
  color: #000000;
}

.settings-avatar-48 {
  width: 48px;
  height: 48px;
  border-radius: 999px;
  object-fit: cover;
}

.settings-name {
  flex: 1;
  margin-left: 14px;
  text-align: left;
  font-size: 18px;
}

.settings-home-txt {
  font-size: 18px;
  margin-right: 4px;
}

.settings-band {
  height: 11px;
  background: #f5f5f5;
}

.settings-item {
  width: 100%;
  height: 66px;
  padding: 0 14px;
  background: #ffffff;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 18px;
  color: #000000;
}

.settings-divider {
  height: 1px;
  background: #eeeeee;
  margin: 0 14px;
}

.disabled-switch {
  width: 46px;
  height: 26px;
  border-radius: 999px;
  background: #e4e4e7;
  padding: 3px;
  display: inline-flex;
  align-items: center;
  opacity: 0.6;
}

.disabled-switch i {
  width: 20px;
  height: 20px;
  border-radius: 999px;
  background: #ffffff;
}

/* 个人主页样式 */
.profile-shell {
  background: var(--canvas);
}

.profile-scroll {
  flex: 1;
  overflow-y: auto;
}

.profile-hero {
  position: relative;
  height: 260px;
  width: 100%;
}

.profile-cover {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.profile-scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(0, 0, 0, 0.32) 0%, transparent 50%, rgba(0, 0, 0, 0.45) 100%);
}

.profile-avatar-74 {
  position: absolute;
  left: 18px;
  bottom: 16px;
  width: 74px;
  height: 74px;
  border-radius: 999px;
  object-fit: cover;
  border: 2px solid rgba(255, 255, 255, 0.85);
}

.profile-float-bar {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 56px;
  padding: 0 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: #ffffff;
}

.profile-float-bar strong {
  font-size: 17px;
  font-weight: 600;
}

.float-circle-btn {
  width: 32px;
  height: 32px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.32);
  color: #ffffff;
  display: grid;
  place-items: center;
}

.profile-summary-block {
  background: #ffffff;
  padding: 18px;
  margin-bottom: 10px;
}

.profile-summary-block h2 {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  color: var(--ink);
}

.sys-tag {
  margin: 6px 0 12px;
  font-size: 14px;
  color: var(--muted);
}

.level-cards-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
}

.level-tile {
  border-radius: 12px;
  padding: 10px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.level-tile.gold {
  background: #fff7df;
}

.level-tile.pink {
  background: #fcebfa;
}

.level-tile.cyan {
  background: #e9fafb;
}

.lvl-ic.gold {
  color: #e6a23c;
}

.lvl-ic.pink {
  color: #e85d9a;
}

.lvl-ic.cyan {
  color: #26a6b5;
}

.lvl-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.lvl-copy span {
  font-size: 11px;
  color: var(--muted);
}

.lvl-copy strong {
  font-size: 13px;
  color: var(--ink);
}

.profile-tabs-bar {
  background: #ffffff;
  height: 48px;
  padding: 0 20px;
  display: flex;
  align-items: center;
  gap: 32px;
  border-bottom: 1px solid var(--line);
}

.p-tab {
  background: transparent;
  padding: 6px 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  color: var(--muted);
  font-size: 15px;
  font-weight: 500;
}

.p-tab.active {
  color: var(--ink);
  font-size: 16px;
  font-weight: 700;
}

.p-tab-bar {
  width: 22px;
  height: 3px;
  border-radius: 999px;
  background: transparent;
}

.p-tab.active .p-tab-bar {
  background: var(--accent);
}

.profile-empty-dynamic {
  background: #ffffff;
  padding: 48px 18px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  color: var(--muted);
}

.empty-ic {
  color: var(--subtle);
}

.profile-about-block {
  background: #ffffff;
  padding: 20px 18px 28px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.profile-about-block h3 {
  margin: 4px 0 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--ink);
}

.phone-cert-pill {
  align-self: flex-start;
  border-radius: 10px;
  background: #fff5e7;
  padding: 10px 12px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #cc8212;
  font-size: 13px;
  font-weight: 500;
}

.cert-ic {
  color: #ffb22d;
}

.info-pair-grid {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.info-pair-grid > div {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  font-size: 14px;
  color: var(--muted);
}

.about-desc {
  margin: 0;
  font-size: 14px;
  line-height: 20px;
  color: var(--muted);
}

.profile-bottom-bar {
  background: #ffffff;
  padding: 12px 24px calc(12px + var(--safe-bottom));
  display: flex;
  align-items: center;
  gap: 24px;
  border-top: 1px solid var(--line);
}

.p-action-col {
  background: transparent;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  font-size: 12px;
  color: var(--muted);
}

.live-tint {
  color: var(--live);
}

.p-back-chat-pill {
  flex: 1;
  height: 44px;
  border-radius: 999px;
  background: var(--live);
  color: #ffffff;
  font-size: 15px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

/* 底部更多弹出框 */
.more-sheet-mask {
  position: fixed;
  inset: 0;
  z-index: 910;
  background: rgba(0, 0, 0, 0.45);
  display: flex;
  align-items: flex-end;
  justify-content: center;
}

.more-sheet-box {
  width: 100%;
  max-width: 640px;
  background: #ffffff;
  border-radius: 14px 14px 0 0;
  overflow: hidden;
  padding-bottom: var(--safe-bottom);
}

.more-sheet-item {
  width: 100%;
  height: 56px;
  background: #ffffff;
  font-size: 16px;
  color: var(--ink);
}

.more-sheet-item.muted {
  color: var(--muted);
}

.more-sheet-gap {
  height: 8px;
  background: var(--canvas);
}

/* 系统举报弹窗（对齐 QumiReportScreen） */
.sys-report-overlay {
  position: fixed;
  inset: 0;
  z-index: 920;
  background: var(--canvas);
  display: flex;
  justify-content: center;
}

.sys-report-shell {
  background: var(--canvas);
}

.sys-report-body {
  flex: 1;
  padding: 16px 14px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.sys-r-label {
  margin: 0;
  font-size: 15px;
  color: var(--muted);
}

.sys-r-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
}

.sys-r-cat {
  height: 42px;
  border-radius: 6px;
  background: #ffffff;
  color: var(--ink);
  font-size: 14px;
}

.sys-r-cat.active {
  background: #7044d8;
  color: #ffffff;
  font-weight: 600;
}

.sys-r-textarea {
  height: 150px;
  border-radius: 8px;
  border: none;
  background: #ffffff;
  padding: 12px;
  font-size: 14px;
  resize: none;
  outline: none;
}

.sys-r-upload-box {
  width: 76px;
  height: 76px;
  border-radius: 8px;
  background: #ffffff;
  color: var(--subtle);
  font-size: 32px;
  display: grid;
  place-items: center;
}

.sys-report-footer {
  background: #ffffff;
  padding: 12px 14px calc(12px + var(--safe-bottom));
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sys-r-err {
  margin: 0;
  font-size: 13px;
  color: #c84040;
}

.sys-r-submit {
  height: 52px;
  border-radius: 8px;
  background: #7044d8;
  color: #ffffff;
  font-size: 16px;
  font-weight: 600;
}
</style>
