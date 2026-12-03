<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  Bell,
  Headphones,
  MessageCircleMore,
  Trash2,
  UserRound,
} from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import ModalDialog from '@/components/ModalDialog.vue';
import UserAvatar from '@/components/UserAvatar.vue';
import MainTabLayout from '@/layouts/MainTabLayout.vue';
import { previewConversationLatestMsg, useOpenImStore } from '@/services/openImService';
import { useSessionStore } from '@/stores/session';
import { formatRelativeTime } from '@/utils/money';

const router = useRouter();
const session = useSessionStore();
const openim = useOpenImStore();

// 动态系统消息摘要与未读角标状态
const announcementPreview = ref('绿色直播文明公约');
const secretaryPreview = ref('严禁用户以承诺见面、交换微信、');
const announcementUnread = ref(0);
const notificationUnread = ref(0);
const interactionUnread = ref(0);

// 1v1 通话接听价目弹窗状态
const callPriceModalOpen = ref(false);
const callPriceInput = ref('0');
const savingPrice = ref(false);

const INTERACTION_SEEN_KEY = 'xianchang:interactions_seen_at';

const showDemoRow = computed(() => openim.sortedConversations.length === 0);

/** 加载系统公告、小秘书文案及通知/互动未读数 */
async function loadMessageSummaries() {
  if (!session.token) return;

  const [annContentRes, secContentRes, annListRes, notifRes, interRes] = await Promise.allSettled([
    platformApi.platformContent('announcements'),
    platformApi.platformContent('secretary'),
    platformApi.announcements(session.token),
    platformApi.notifications(session.token),
    platformApi.momentInteractions(session.token, '', 30),
  ]);

  if (annContentRes.status === 'fulfilled') {
    const items = (annContentRes.value.value as { items?: Array<{ published?: boolean; title?: string }> } | null)?.items;
    const firstPublished = Array.isArray(items) ? items.find((row) => row?.published && row?.title) : null;
    if (firstPublished?.title) {
      announcementPreview.value = firstPublished.title;
    }
  }

  if (secContentRes.status === 'fulfilled') {
    const msg = (secContentRes.value.value as { message?: string } | null)?.message;
    if (typeof msg === 'string' && msg.trim()) {
      secretaryPreview.value = msg.trim();
    }
  }

  if (annListRes.status === 'fulfilled') {
    const list = annListRes.value;
    announcementUnread.value = list.filter((item) => !item.readAt).length;
    if (list[0]?.title) {
      announcementPreview.value = list[0].title;
    }
  }

  if (notifRes.status === 'fulfilled') {
    notificationUnread.value = notifRes.value.unreadCount || 0;
  }

  if (interRes.status === 'fulfilled') {
    const lastSeen = localStorage.getItem(INTERACTION_SEEN_KEY) || '';
    const rows = interRes.value.interactions;
    if (!lastSeen) {
      interactionUnread.value = Math.min(rows.length, 99);
    } else {
      interactionUnread.value = rows.filter((r) => r.createdAt > lastSeen).length;
    }
  }
}

/** 打开官方客服私信对话 */
async function openSupportChat() {
  if (!session.token) return;
  try {
    const info = await platformApi.openImSupport(session.token);
    if (!info.userId) {
      session.showToast('暂未配置客服账号');
      return;
    }
    await router.push({
      path: `/messages/chat/${info.userId}`,
      query: { name: info.name || '官方客服' },
    });
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '暂时无法联系客服');
  }
}

/** 打开 1v1 通话接听价目设置 */
async function openCallPriceSetting() {
  callPriceModalOpen.value = true;
  if (!session.token) return;
  try {
    const price = await platformApi.myCallPrice(session.token);
    callPriceInput.value = String(price);
  } catch {
    callPriceInput.value = '0';
  }
}

/** 保存 1v1 通话接听价目 */
async function saveCallPrice() {
  const num = Number(callPriceInput.value.trim());
  if (!Number.isInteger(num) || num < 0 || num > 100_000) {
    session.showToast('请输入 0 至 100000 的整数金币');
    return;
  }
  if (!session.token || savingPrice.value) return;
  savingPrice.value = true;
  try {
    await platformApi.updateCallPrice(session.token, num);
    session.showToast(num === 0 ? '已设为免费接听 1v1 通话' : `已设置 1v1 通话接听价格：${num} 金币`);
    callPriceModalOpen.value = false;
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '保存通话价格失败');
  } finally {
    savingPrice.value = false;
  }
}

/** 删除单聊会话 */
async function removeConversation(convId: string) {
  try {
    await openim.deleteConversation(convId);
    session.showToast('会话已删除');
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '删除失败');
  }
}

/** 打开互动消息前记录查看时间，同步清除红点 */
function openInteractions() {
  interactionUnread.value = 0;
  localStorage.setItem(INTERACTION_SEEN_KEY, new Date().toISOString());
  void router.push('/messages/interactions');
}

onMounted(() => {
  void openim.connect();
  void loadMessageSummaries();
});
</script>

<template>
  <MainTabLayout>
    <div class="messages-page">
      <!-- 顶部极光渐变背景（对齐 Android 160dp headerAuroraBrush） -->
      <div class="aurora-backdrop" aria-hidden="true" />

      <div class="messages-shell">
        <!-- 顶部导航栏：标题“消息” + 34px 白色圆形联系人按钮 -->
        <header class="msg-topbar">
          <h1>消息</h1>
          <button
            type="button"
            class="contacts-circle-btn qumi-press"
            aria-label="联系人"
            @click="router.push('/mine/relations')"
          >
            <UserRound :size="19" />
          </button>
        </header>

        <!-- 顶部 24px 大圆角白色消息面板（对齐 Android LazyColumn Sheet） -->
        <section class="msg-sheet">
          <!-- 系统公告 -->
          <button type="button" class="msg-row qumi-press" @click="router.push('/messages/announcements')">
            <img src="/assets/qumi_message_announcement.png" alt="系统公告" class="row-artwork" />
            <div class="row-copy">
              <strong>系统公告</strong>
              <p>{{ announcementPreview }}</p>
            </div>
            <span v-if="announcementUnread > 0" class="unread-pill" :class="{ wide: announcementUnread > 99 }">
              {{ announcementUnread > 99 ? '99+' : announcementUnread }}
            </span>
          </button>

          <!-- 最近访客 -->
          <button type="button" class="msg-row qumi-press" @click="router.push('/messages/visitors')">
            <img src="/assets/qumi_message_visitors.png" alt="最近访客" class="row-artwork" />
            <div class="row-copy">
              <strong>最近访客</strong>
              <p>查看近期主页访问记录</p>
            </div>
          </button>

          <!-- 互动消息 -->
          <button type="button" class="msg-row qumi-press" @click="openInteractions">
            <span class="row-icon-circle violet">
              <MessageCircleMore :size="24" />
            </span>
            <div class="row-copy">
              <strong>互动消息</strong>
              <p>赞、评论和回复</p>
            </div>
            <span v-if="interactionUnread > 0" class="unread-pill" :class="{ wide: interactionUnread > 99 }">
              {{ interactionUnread > 99 ? '99+' : interactionUnread }}
            </span>
          </button>

          <!-- 系统通知（保留 H5 站内通知入口，样式统一 76px 行高） -->
          <button type="button" class="msg-row qumi-press" @click="router.push('/messages/notifications')">
            <span class="row-icon-circle teal">
              <Bell :size="24" />
            </span>
            <div class="row-copy">
              <strong>系统通知</strong>
              <p>账户审核、收益与系统提醒</p>
            </div>
            <span v-if="notificationUnread > 0" class="unread-pill" :class="{ wide: notificationUnread > 99 }">
              {{ notificationUnread > 99 ? '99+' : notificationUnread }}
            </span>
          </button>

          <!-- 现场小秘书 -->
          <button type="button" class="msg-row qumi-press" @click="router.push('/messages/secretary')">
            <img src="/assets/qumi_secretary_avatar.png" alt="现场小秘书" class="row-artwork" />
            <div class="row-copy">
              <strong>现场小秘书</strong>
              <p>{{ secretaryPreview }}</p>
            </div>
            <span class="row-tag-muted">安全提醒</span>
          </button>

          <!-- 官方客服 -->
          <button type="button" class="msg-row qumi-press" @click="openSupportChat">
            <span class="row-icon-circle teal">
              <Headphones :size="24" />
            </span>
            <div class="row-copy">
              <strong>{{ openim.supportContact.name || '官方在线客服' }}</strong>
              <p>平台客服</p>
            </div>
          </button>

          <!-- 无真实会话时展示 Android 对齐的“安然”演示会话行 -->
          <button
            v-if="showDemoRow"
            type="button"
            class="msg-row qumi-press"
            @click="router.push({ path: '/messages/chat/demo', query: { name: '安然', avatar: '/assets/qumi_demo_live_51287.jpg' } })"
          >
            <div class="avatar-presence">
              <img src="/assets/qumi_demo_live_51287.jpg" alt="安然" class="row-artwork-44" />
              <span class="online-dot" />
            </div>
            <div class="row-copy">
              <div class="title-with-tags">
                <strong>安然</strong>
                <span class="online-chip">在线</span>
                <span class="demo-chip">演示</span>
              </div>
              <p>嗨，刚才在直播间看到你，今晚有空连麦聊聊吗？</p>
            </div>
          </button>

          <!-- OpenIM 真实私信会话列表 -->
          <div
            v-for="conv in openim.sortedConversations"
            :key="conv.conversationID"
            class="msg-row conv-item qumi-press"
            @click="router.push({ path: `/messages/chat/${conv.userID}`, query: { name: conv.showName } })"
          >
            <div class="avatar-presence">
              <UserAvatar :avatar="conv.faceURL" :name="conv.showName || conv.userID" :size="44" />
              <span v-if="openim.onlineMap[conv.userID]" class="online-dot" />
            </div>

            <div class="row-copy">
              <div class="title-with-tags">
                <strong>{{ conv.showName || `用户 ${conv.userID}` }}</strong>
                <span v-if="openim.onlineMap[conv.userID]" class="online-chip">在线</span>
              </div>
              <p>{{ previewConversationLatestMsg(conv.latestMsg) }}</p>
            </div>

            <div class="conv-trailing">
              <span v-if="conv.latestMsgSendTime" class="conv-time">
                {{ formatRelativeTime(new Date(conv.latestMsgSendTime).toISOString()) }}
              </span>
              <div class="conv-actions">
                <span v-if="conv.unreadCount > 0" class="unread-pill" :class="{ wide: conv.unreadCount > 99 }">
                  {{ conv.unreadCount > 99 ? '99+' : conv.unreadCount }}
                </span>
                <button
                  type="button"
                  class="del-conv-btn"
                  aria-label="删除会话"
                  @click.stop="removeConversation(conv.conversationID)"
                >
                  <Trash2 :size="14" />
                </button>
              </div>
            </div>
          </div>

          <!-- OpenIM 连接失败/离线时的重连按钮（对齐 Android 底部的重试提示） -->
          <button
            v-if="openim.status !== 'ready'"
            type="button"
            class="retry-link"
            :disabled="openim.status === 'connecting'"
            @click="openim.connect(true)"
          >
            {{ openim.status === 'connecting' ? '正在连接消息服务…' : '消息服务暂不可用 · 点击重试' }}
          </button>

          <!-- 保留 1v1 通话接听价目入口 -->
          <div class="sheet-footer-actions">
            <button type="button" class="footer-setting-link" @click="openCallPriceSetting">
              设置我的 1v1 通话接听价目
            </button>
          </div>
        </section>
      </div>

      <!-- 1v1 通话接听价格设置弹窗 -->
      <ModalDialog
        :open="callPriceModalOpen"
        title="我的 1v1 通话价目"
        message="设置别人向你发起语音/视频私聊通话时的付费门槛（0 表示免费接听）。"
        :confirm-label="savingPrice ? '保存中…' : '保存价格'"
        :confirm-disabled="savingPrice"
        dismiss-label="取消"
        @confirm="saveCallPrice"
        @dismiss="callPriceModalOpen = false"
      >
        <div class="price-modal-body">
          <div class="preset-row">
            <button
              v-for="p in [0, 50, 200, 500]"
              :key="p"
              type="button"
              class="preset-chip"
              :class="{ active: callPriceInput === String(p) }"
              @click="callPriceInput = String(p)"
            >
              {{ p === 0 ? '免费' : `${p}币` }}
            </button>
          </div>
          <input
            v-model="callPriceInput"
            type="number"
            min="0"
            max="100000"
            class="price-input"
            placeholder="输入金币价格"
          />
        </div>
      </ModalDialog>
    </div>
  </MainTabLayout>
</template>

<style scoped>
.messages-page {
  position: relative;
  min-height: 100%;
  background: var(--canvas);
  display: flex;
  flex-direction: column;
}

.aurora-backdrop {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 160px;
  background: var(--header-aurora);
  pointer-events: none;
}

.messages-shell {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 640px;
  margin: 0 auto;
  flex: 1;
  display: flex;
  flex-direction: column;
}

.msg-topbar {
  height: 64px;
  padding: 0 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.msg-topbar h1 {
  margin: 0;
  font-size: 24px;
  font-weight: 700;
  color: var(--ink);
  line-height: 1.2;
}

.contacts-circle-btn {
  width: 34px;
  height: 34px;
  border-radius: 999px;
  background: #ffffff;
  color: var(--ink);
  display: grid;
  place-items: center;
  box-shadow: 0 2px 8px rgba(23, 26, 32, 0.06);
}

.msg-sheet {
  flex: 1;
  background: #ffffff;
  border-radius: var(--radius-sheet) var(--radius-sheet) 0 0;
  padding: 8px 18px 24px;
  display: flex;
  flex-direction: column;
}

.msg-row {
  width: 100%;
  min-height: 76px;
  display: flex;
  align-items: center;
  gap: 12px;
  text-align: left;
  background: transparent;
  padding: 8px 0;
  cursor: pointer;
}

.conv-item {
  min-height: 74px;
}

.row-artwork {
  width: 46px;
  height: 46px;
  border-radius: 999px;
  object-fit: cover;
  flex-shrink: 0;
}

.row-artwork-44 {
  width: 44px;
  height: 44px;
  border-radius: 999px;
  object-fit: cover;
  display: block;
}

.row-icon-circle {
  width: 46px;
  height: 46px;
  border-radius: 999px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}

.row-icon-circle.violet {
  background: rgba(112, 68, 216, 0.13);
  color: #7044d8;
}

.row-icon-circle.teal {
  background: rgba(8, 127, 120, 0.13);
  color: #087f78;
}

.avatar-presence {
  position: relative;
  width: 44px;
  height: 44px;
  flex-shrink: 0;
}

.online-dot {
  position: absolute;
  top: 0;
  right: 0;
  width: 11px;
  height: 11px;
  border-radius: 999px;
  background: #35c778;
  border: 2px solid #ffffff;
}

.row-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.row-copy strong {
  font-size: 16px;
  font-weight: 600;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.row-copy p {
  margin: 0;
  font-size: 14px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.title-with-tags {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.online-chip {
  flex-shrink: 0;
  padding: 1px 5px;
  border-radius: 4px;
  background: #e8f8ee;
  color: #2ab56b;
  font-size: 10px;
  line-height: 12px;
}

.demo-chip {
  flex-shrink: 0;
  font-size: 11px;
  color: var(--accent);
}

.row-tag-muted {
  flex-shrink: 0;
  font-size: 12px;
  color: var(--muted);
}

.unread-pill {
  flex-shrink: 0;
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  border-radius: 11px;
  background: var(--live);
  color: #ffffff;
  font-size: 11px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.unread-pill.wide {
  min-width: 34px;
}

.conv-trailing {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
  flex-shrink: 0;
}

.conv-time {
  font-size: 12px;
  color: var(--muted);
}

.conv-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.del-conv-btn {
  width: 24px;
  height: 24px;
  border-radius: 8px;
  background: transparent;
  color: var(--subtle);
  display: grid;
  place-items: center;
}

.del-conv-btn:hover {
  background: #ffe9ec;
  color: var(--live);
}

.retry-link {
  margin-top: 8px;
  width: 100%;
  padding: 10px;
  background: transparent;
  color: var(--muted);
  font-size: 13px;
  text-align: center;
}

.sheet-footer-actions {
  margin-top: auto;
  padding-top: 12px;
  display: flex;
  justify-content: center;
}

.footer-setting-link {
  background: transparent;
  color: var(--subtle);
  font-size: 12px;
  padding: 6px 12px;
}

.price-modal-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.preset-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}

.preset-chip {
  height: 34px;
  border-radius: 10px;
  background: #f4f2f8;
  color: var(--ink);
  font-size: 12px;
  font-weight: 600;
}

.preset-chip.active {
  background: var(--accent-soft);
  color: var(--accent);
}

.price-input {
  height: 42px;
  border-radius: 10px;
  border: 1px solid var(--line);
  padding: 0 12px;
  font-size: 14px;
  outline: none;
}

.price-input:focus {
  border-color: var(--accent);
}
</style>
