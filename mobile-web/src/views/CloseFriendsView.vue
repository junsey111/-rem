<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowLeft, Heart, RefreshCw, Search, UserPlus } from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import ModalDialog from '@/components/ModalDialog.vue';
import UserAvatar from '@/components/UserAvatar.vue';
import { useSessionStore } from '@/stores/session';
import type { CloseFriendsData } from '@/types/platform';

const router = useRouter();
const session = useSessionStore();

const data = ref<CloseFriendsData>({ friends: [], incoming: [], outgoing: [] });
const loading = ref(true);
const busy = ref(false);
const targetPublicId = ref('');
const rulesOpen = ref(false);
const removeTarget = ref<{ id: number; username: string } | null>(null);

/** 读取蜜友与待确认邀请 */
async function loadData() {
  if (!session.token) return;
  loading.value = true;
  try {
    data.value = await platformApi.closeFriends(session.token);
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '蜜友关系加载失败');
  } finally {
    loading.value = false;
  }
}

/** 通过 6 位以上现场号搜索并发起蜜友邀请 */
async function sendInvite() {
  if (!session.token || busy.value) return;
  const code = targetPublicId.value.replace(/\D/g, '');
  if (!/^[1-9][0-9]{5,}$/.test(code)) {
    session.showToast('请输入有效的用户现场号');
    return;
  }
  if (String(session.user?.publicId || '') === code) {
    session.showToast('不能给自己发送蜜友邀请');
    return;
  }
  busy.value = true;
  try {
    const matched = await platformApi.searchUsers(session.token, code);
    const peer = matched.find((u) => String(u.publicId) === code || String(u.id) === code);
    if (!peer) {
      session.showToast('未找到该现场号对应的用户');
      return;
    }
    await platformApi.requestCloseFriend(session.token, peer.id);
    targetPublicId.value = '';
    session.showToast(`已向 ${peer.username} 发送蜜友邀请`);
    await loadData();
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '邀请发送失败');
  } finally {
    busy.value = false;
  }
}

async function handleAccept(userId: number) {
  if (!session.token || busy.value) return;
  busy.value = true;
  try {
    await platformApi.acceptCloseFriend(session.token, userId);
    session.showToast('已建立蜜友关系');
    await loadData();
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '接受失败');
  } finally {
    busy.value = false;
  }
}

async function handleRemove(userId: number) {
  if (!session.token || busy.value) return;
  busy.value = true;
  try {
    await platformApi.removeCloseFriend(session.token, userId);
    session.showToast('已更新关系状态');
    removeTarget.value = null;
    await loadData();
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '操作失败');
  } finally {
    busy.value = false;
  }
}

onMounted(() => {
  void loadData();
});
</script>

<template>
  <div class="cf-page">
    <!-- 对齐 Android QumiCloseFriendsScreen 330dp 顶部主视觉插画与透明顶栏 -->
    <section class="hero-stage">
      <img src="/assets/qumi_friends_hero.png" alt="我的蜜友" class="hero-art" />
      <div class="hero-scrim" />

      <header class="hero-topbar">
        <div class="qumi-container topbar-inner">
          <button
            type="button"
            class="glass-circle qumi-press"
            aria-label="返回"
            @click="router.back()"
          >
            <ArrowLeft :size="19" />
          </button>

          <h1 class="topbar-title">我的蜜友</h1>

          <div class="topbar-right">
            <button
              type="button"
              class="glass-pill qumi-press"
              :disabled="loading"
              @click="loadData"
            >
              <RefreshCw :size="13" :class="{ spin: loading }" />
              <span>刷新</span>
            </button>
            <button type="button" class="glass-pill qumi-press" @click="rulesOpen = true">
              <span>规则</span>
            </button>
          </div>
        </div>
      </header>
    </section>

    <!-- 重叠式 24dp 圆角 #FFF8F6 亲密关系面板 -->
    <main class="qumi-container cf-sheet">
      <section class="invite-panel">
        <div class="panel-head">
          <div>
            <h2>亲密关系</h2>
            <p>账号 {{ session.user?.publicId ?? '--' }}</p>
          </div>
          <button type="button" class="search-user-btn qumi-press" @click="router.push('/search')">
            <Search :size="13" />
            <span>搜索用户</span>
          </button>
        </div>

        <form class="invite-form" @submit.prevent="sendInvite">
          <input
            v-model="targetPublicId"
            type="tel"
            maxlength="20"
            placeholder="输入对方 6 位现场号发起蜜友邀请"
            class="invite-input"
          />
          <button
            type="submit"
            class="invite-btn qumi-press"
            :disabled="busy || !targetPublicId.trim()"
          >
            <UserPlus :size="15" />
            <span>{{ busy ? '提交中' : '邀请' }}</span>
          </button>
        </form>
      </section>

      <!-- 待处理收到的邀请 -->
      <section class="qumi-card sec-card">
        <h3>待处理邀请（{{ data.incoming.length }}）</h3>
        <div v-if="data.incoming.length === 0" class="empty-tip">暂无待处理的蜜友邀请</div>
        <div v-else class="user-list">
          <div v-for="item in data.incoming" :key="item.user.id" class="cf-row">
            <UserAvatar
              :avatar="item.user.avatar"
              :name="item.user.username"
              :size="42"
              @click="router.push(`/user/${item.user.id}`)"
            />
            <div class="cf-meta" @click="router.push(`/user/${item.user.id}`)">
              <strong>{{ item.user.username }}</strong>
              <span>ID {{ item.user.publicId }}</span>
            </div>
            <div class="cf-actions">
              <button
                type="button"
                class="btn-accept qumi-press"
                :disabled="busy"
                @click="handleAccept(item.user.id)"
              >
                接受
              </button>
              <button
                type="button"
                class="btn-ignore qumi-press"
                :disabled="busy"
                @click="handleRemove(item.user.id)"
              >
                忽略
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- 已建立的蜜友 -->
      <section class="qumi-card sec-card">
        <h3>我的蜜友（{{ data.friends.length }}）</h3>
        <div v-if="loading && data.friends.length === 0" class="empty-tip">加载中…</div>
        <div v-else-if="data.friends.length === 0" class="empty-tip">还没有建立蜜友关系</div>
        <div v-else class="user-list">
          <div v-for="item in data.friends" :key="item.user.id" class="cf-row">
            <UserAvatar
              :avatar="item.user.avatar"
              :name="item.user.username"
              :size="42"
              @click="router.push(`/user/${item.user.id}`)"
            />
            <div class="cf-meta" @click="router.push(`/user/${item.user.id}`)">
              <strong>
                <Heart :size="13" color="#E84B8A" fill="#E84B8A" />
                {{ item.user.username }}
              </strong>
              <span>ID {{ item.user.publicId }}</span>
            </div>
            <button
              type="button"
              class="btn-ignore qumi-press"
              :disabled="busy"
              @click="removeTarget = { id: item.user.id, username: item.user.username }"
            >
              解除
            </button>
          </div>
        </div>
      </section>

      <!-- 已发出的邀请 -->
      <section class="qumi-card sec-card">
        <h3>已发送邀请（{{ data.outgoing.length }}）</h3>
        <div v-if="data.outgoing.length === 0" class="empty-tip">暂无待确认的发出邀请</div>
        <div v-else class="user-list">
          <div v-for="item in data.outgoing" :key="item.user.id" class="cf-row">
            <UserAvatar
              :avatar="item.user.avatar"
              :name="item.user.username"
              :size="42"
              @click="router.push(`/user/${item.user.id}`)"
            />
            <div class="cf-meta" @click="router.push(`/user/${item.user.id}`)">
              <strong>{{ item.user.username }}</strong>
              <span>ID {{ item.user.publicId }} · 等待对方确认</span>
            </div>
            <button
              type="button"
              class="btn-ignore qumi-press"
              :disabled="busy"
              @click="handleRemove(item.user.id)"
            >
              撤回
            </button>
          </div>
        </div>
      </section>
    </main>

    <ModalDialog
      :open="rulesOpen"
      title="蜜友关系说明"
      message="蜜友关系由双方自愿建立。发送邀请后，对方接受才会建立关系；任一方都可以随时解除。当前不收费，也不额外附带付费或等级特权。"
      confirm-label="我知道了"
      @confirm="rulesOpen = false"
      @dismiss="rulesOpen = false"
    />

    <ModalDialog
      :open="removeTarget !== null"
      title="解除蜜友关系"
      :message="`确定解除与 ${removeTarget?.username ?? ''} 的蜜友关系吗？`"
      confirm-label="确认解除"
      dismiss-label="取消"
      destructive
      :confirm-disabled="busy"
      @confirm="removeTarget && handleRemove(removeTarget.id)"
      @dismiss="removeTarget = null"
    />
  </div>
</template>

<style scoped>
.cf-page {
  min-height: 100dvh;
  background: #ffe6ef;
  padding-bottom: calc(var(--safe-bottom) + 28px);
}

.hero-stage {
  position: relative;
  height: 310px;
  overflow: hidden;
  background: #f9cbd9;
}

.hero-art {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.hero-scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(23, 26, 32, 0.36) 0%, rgba(255, 230, 239, 0.08) 65%);
}

.hero-topbar {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 10;
  padding-top: var(--safe-top);
}

.topbar-inner {
  height: 56px;
  padding: 0 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.glass-circle {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.82);
  color: #171a20;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.topbar-title {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  color: #ffffff;
  text-shadow: 0 2px 8px rgba(159, 60, 89, 0.45);
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: 6px;
}

.glass-pill {
  height: 30px;
  padding: 0 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.84);
  color: #9f3c59;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  font-weight: 700;
}

.cf-sheet {
  position: relative;
  z-index: 5;
  margin-top: -28px;
  border-radius: 24px 24px 0 0;
  background: #fff8f6;
  padding: 18px 16px 24px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.invite-panel {
  border-radius: 18px;
  padding: 15px;
  background: #ffffff;
  border: 1px solid rgba(159, 60, 89, 0.14);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.panel-head h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  color: #9f3c59;
}

.panel-head p {
  margin: 2px 0 0;
  font-size: 12px;
  color: rgba(159, 60, 89, 0.72);
}

.search-user-btn {
  padding: 6px 11px;
  border-radius: 999px;
  background: #ffe6ef;
  color: #9f3c59;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  font-weight: 700;
}

.invite-form {
  display: flex;
  gap: 8px;
}

.invite-input {
  flex: 1;
  min-width: 0;
  height: 42px;
  border-radius: 12px;
  border: 1px solid rgba(159, 60, 89, 0.2);
  background: #fff8f6;
  color: var(--ink);
  padding: 0 12px;
  font-size: 13px;
  outline: none;
}

.invite-btn {
  height: 42px;
  padding: 0 16px;
  border-radius: 12px;
  background: #e84b8a;
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 13px;
  font-weight: 700;
}

.sec-card {
  padding: 14px;
  background: #ffffff;
}

.sec-card h3 {
  margin: 0 0 10px;
  font-size: 14px;
  color: #9f3c59;
}

.empty-tip {
  padding: 16px 0;
  font-size: 13px;
  color: var(--muted);
  text-align: center;
}

.user-list {
  display: flex;
  flex-direction: column;
}

.cf-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 0;
  border-bottom: 1px solid var(--line);
}

.cf-row:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.cf-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
  cursor: pointer;
}

.cf-meta strong {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 14px;
  color: var(--ink);
}

.cf-meta span {
  font-size: 12px;
  color: var(--muted);
}

.cf-actions {
  display: flex;
  gap: 6px;
}

.btn-accept {
  padding: 6px 12px;
  border-radius: 999px;
  background: #e84b8a;
  color: #ffffff;
  font-size: 12px;
  font-weight: 600;
}

.btn-ignore {
  padding: 6px 12px;
  border-radius: 999px;
  background: var(--raised);
  color: var(--ink-secondary);
  font-size: 12px;
  font-weight: 600;
}

.spin {
  animation: spin 0.9s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
