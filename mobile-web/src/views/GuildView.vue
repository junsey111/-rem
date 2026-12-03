<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Building2, LogOut, ShieldCheck, Star, Trophy, Users } from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import ModalDialog from '@/components/ModalDialog.vue';
import ScreenHeader from '@/components/ScreenHeader.vue';
import UserAvatar from '@/components/UserAvatar.vue';
import { useSessionStore } from '@/stores/session';
import type { GuildInfo } from '@/types/platform';

interface GuildApplicationRow {
  id: string;
  user_id: number;
  message: string;
  created_at: string;
  user?: { id: number; username: string; avatar: string | null } | null;
}

const router = useRouter();
const session = useSessionStore();

const loading = ref(true);
const busy = ref(false);
const showRank = ref(false);
const showRecommended = ref(false);
const myGuild = ref<GuildInfo | null>(null);
const myRole = ref<string | null>(null);
const guilds = ref<GuildInfo[]>([]);
const nextCursor = ref('');
const loadingMore = ref(false);
const pendingApplications = ref<GuildApplicationRow[]>([]);

const createOpen = ref(false);
const newGuildName = ref('');
const newGuildDesc = ref('');
const applyTarget = ref<GuildInfo | null>(null);
const applyMessage = ref('');
const leaveConfirmOpen = ref(false);

const canReviewApplications = computed(
  () => Boolean(myGuild.value) && (myRole.value === 'OWNER' || myRole.value === 'ADMIN'),
);

async function loadData(append = false) {
  if (!session.token) return;
  if (append) {
    if (!nextCursor.value || loadingMore.value) return;
    loadingMore.value = true;
  } else {
    loading.value = true;
  }
  try {
    if (!append) {
      const [meRes, listRes] = await Promise.all([
        platformApi.myGuild(session.token),
        platformApi.guilds(session.token),
      ]);
      myGuild.value = meRes.guild;
      myRole.value = meRes.role;
      guilds.value = listRes.guilds;
      nextCursor.value = listRes.nextCursor;

      if (meRes.guild && (meRes.role === 'OWNER' || meRes.role === 'ADMIN')) {
        const appRes = await platformApi
          .businessRequest(session.token, `/guilds/${encodeURIComponent(meRes.guild.id)}/applications`)
          .catch(() => ({}));
        const appsRaw = (appRes as { applications?: GuildApplicationRow[] }).applications;
        pendingApplications.value = Array.isArray(appsRaw) ? appsRaw : [];
      } else {
        pendingApplications.value = [];
      }
    } else {
      const listRes = await platformApi.guilds(session.token, nextCursor.value);
      const seen = new Set(guilds.value.map((g) => g.id));
      guilds.value = [...guilds.value, ...listRes.guilds.filter((g) => !seen.has(g.id))];
      nextCursor.value = listRes.nextCursor;
    }
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '公会广场加载失败');
  } finally {
    loading.value = false;
    loadingMore.value = false;
  }
}

async function handleCreateGuild() {
  if (!session.token || busy.value) return;
  if (!newGuildName.value.trim()) {
    session.showToast('请输入公会名称');
    return;
  }
  busy.value = true;
  try {
    await platformApi.createGuild(session.token, newGuildName.value, newGuildDesc.value);
    createOpen.value = false;
    newGuildName.value = '';
    newGuildDesc.value = '';
    session.showToast('公会已创建');
    await loadData(false);
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '创建失败');
  } finally {
    busy.value = false;
  }
}

async function handleApplyJoin() {
  if (!session.token || !applyTarget.value || busy.value) return;
  busy.value = true;
  try {
    await platformApi.applyGuild(session.token, applyTarget.value.id, applyMessage.value);
    applyTarget.value = null;
    applyMessage.value = '';
    session.showToast('入会申请已发送，请等待公会管理员审批');
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '申请失败');
  } finally {
    busy.value = false;
  }
}

async function handleLeaveGuild() {
  if (!session.token || !myGuild.value || busy.value) return;
  busy.value = true;
  try {
    await platformApi.leaveGuild(session.token, myGuild.value.id);
    leaveConfirmOpen.value = false;
    session.showToast('已退出当前公会');
    await loadData(false);
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '退会失败');
  } finally {
    busy.value = false;
  }
}

async function handleDecision(applicationId: string, decision: 'APPROVED' | 'REJECTED') {
  if (!session.token || !myGuild.value || busy.value) return;
  busy.value = true;
  try {
    await platformApi.businessRequest(
      session.token,
      `/guilds/${encodeURIComponent(myGuild.value.id)}/applications/${encodeURIComponent(applicationId)}/decision`,
      'POST',
      { decision },
    );
    session.showToast(decision === 'APPROVED' ? '已同意入会' : '已婉拒申请');
    await loadData(false);
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '审批失败');
  } finally {
    busy.value = false;
  }
}

onMounted(() => {
  void loadData(false);
});
</script>

<template>
  <div class="guild-page">
    <img src="/assets/qumi_guild_background.png" alt="" class="guild-bg" />

    <div class="guild-layer">
      <ScreenHeader
        :title="showRank ? '公会榜' : '公会广场'"
        dark
        show-refresh
        :loading="loading"
        @back="showRank ? (showRank = false) : router.back()"
        @refresh="loadData(false)"
      />

      <main class="qumi-container guild-body">
        <!-- 公会榜子视图（对齐 Android QumiGuildScreen showRank） -->
        <template v-if="showRank">
          <button type="button" class="rank-back-card qumi-press" @click="showRank = false">
            <Trophy :size="34" color="#FFD783" />
            <span class="rank-back-title">公会榜</span>
            <span class="rank-back-link">返回广场</span>
          </button>

          <div class="rank-empty">
            <Trophy :size="56" color="#B69355" />
            <strong>暂无公会榜单</strong>
            <span>公会排名服务暂未接入</span>
          </div>
        </template>

        <!-- 公会广场主视图 -->
        <template v-else>
          <button type="button" class="rank-entry-card qumi-press" @click="showRank = true">
            <Trophy :size="42" color="#FFCE60" />
            <span class="rank-entry-title">公会榜</span>
            <span class="rank-entry-arrow">›</span>
          </button>

          <button
            type="button"
            class="rec-pill qumi-press"
            @click="showRecommended = !showRecommended"
          >
            <Star :size="18" color="#FFD783" />
            <span>推荐公会</span>
            <Star :size="18" color="#FFD783" />
          </button>

          <p v-if="showRecommended && guilds.length === 0" class="rec-empty">暂无推荐公会</p>

          <!-- 我的公会卡片（含审批队列） -->
          <section v-if="myGuild" class="my-guild-card">
            <div class="mg-head">
              <Building2 :size="24" color="#FFD783" />
              <div class="mg-meta">
                <strong>{{ myGuild.name }}</strong>
                <span>身份：{{ myRole === 'OWNER' ? '会长' : myRole === 'ADMIN' ? '管理员' : '正式成员' }} · {{ myGuild.memberCount }} 名成员</span>
              </div>
              <button
                v-if="myRole !== 'OWNER'"
                type="button"
                class="leave-btn qumi-press"
                @click="leaveConfirmOpen = true"
              >
                <LogOut :size="14" /> 退出
              </button>
            </div>
            <p class="mg-desc">{{ myGuild.description || '欢迎加入公会共同成长' }}</p>

            <div v-if="canReviewApplications && pendingApplications.length > 0" class="app-queue">
              <h4>
                <ShieldCheck :size="14" /> 待审批入会申请（{{ pendingApplications.length }}）
              </h4>
              <div v-for="app in pendingApplications" :key="app.id" class="app-row">
                <UserAvatar :avatar="app.user?.avatar ?? null" :name="app.user?.username || `用户 ${app.user_id}`" :size="34" />
                <div class="app-info">
                  <strong>{{ app.user?.username || `用户 ${app.user_id}` }}</strong>
                  <span>{{ app.message || '申请加入公会' }}</span>
                </div>
                <div class="app-ops">
                  <button type="button" class="ok-btn" :disabled="busy" @click="handleDecision(app.id, 'APPROVED')">通过</button>
                  <button type="button" class="no-btn" :disabled="busy" @click="handleDecision(app.id, 'REJECTED')">驳回</button>
                </div>
              </div>
            </div>
          </section>

          <!-- 活跃/推荐公会列表 -->
          <div v-if="guilds.length > 0" class="guild-list">
            <article v-for="g in guilds" :key="g.id" class="guild-card">
              <div class="g-top">
                <div>
                  <h3>{{ g.name }}</h3>
                  <span class="g-sub">
                    <Users :size="12" /> {{ g.memberCount }} 人 · 会长 {{ g.owner?.username || `ID ${g.ownerId}` }}
                  </span>
                </div>
                <button
                  v-if="!myGuild"
                  type="button"
                  class="join-btn qumi-press"
                  @click="applyTarget = g"
                >
                  申请加入
                </button>
                <span v-else-if="myGuild.id === g.id" class="joined-pill">已加入</span>
              </div>
              <p class="g-desc">{{ g.description || '公会暂无简介' }}</p>
            </article>

            <button
              v-if="nextCursor"
              type="button"
              class="more-btn qumi-press"
              :disabled="loadingMore"
              @click="loadData(true)"
            >
              {{ loadingMore ? '正在加载更多…' : '加载更多公会' }}
            </button>
          </div>
          <p v-else-if="!loading && !myGuild && !showRecommended" class="rec-empty">
            暂无活跃公会，可点击下方按钮创建公会
          </p>

          <div class="bottom-spacer" />
          <button
            v-if="!myGuild"
            type="button"
            class="create-cta qumi-press"
            @click="createOpen = true"
          >
            ＋ 创建公会
          </button>
        </template>
      </main>
    </div>

    <!-- 创建公会弹窗 -->
    <ModalDialog
      :open="createOpen"
      title="创建新公会"
      confirm-label="立即创建"
      dismiss-label="取消"
      :confirm-disabled="busy"
      @confirm="handleCreateGuild"
      @dismiss="createOpen = false"
    >
      <div class="dialog-form">
        <input v-model="newGuildName" type="text" maxlength="40" placeholder="公会名称（最多 40 字）" />
        <textarea v-model="newGuildDesc" rows="3" maxlength="200" placeholder="公会宣言与招募简介（选填）" />
      </div>
    </ModalDialog>

    <!-- 申请加入弹窗 -->
    <ModalDialog
      :open="applyTarget !== null"
      :title="`申请加入「${applyTarget?.name ?? ''}」`"
      confirm-label="发送申请"
      dismiss-label="取消"
      :confirm-disabled="busy"
      @confirm="handleApplyJoin"
      @dismiss="applyTarget = null"
    >
      <div class="dialog-form">
        <textarea v-model="applyMessage" rows="3" maxlength="200" placeholder="介绍一下自己的才艺或开播安排（选填）" />
      </div>
    </ModalDialog>

    <ModalDialog
      :open="leaveConfirmOpen"
      title="退出公会"
      :message="`确定退出「${myGuild?.name ?? ''}」吗？`"
      confirm-label="确认退出"
      dismiss-label="取消"
      destructive
      :confirm-disabled="busy"
      @confirm="handleLeaveGuild"
      @dismiss="leaveConfirmOpen = false"
    />
  </div>
</template>

<style scoped>
.guild-page {
  position: relative;
  min-height: 100dvh;
  background: #17120d;
  color: #fff0d0;
  overflow-x: hidden;
}

.guild-bg {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0.7;
  pointer-events: none;
  z-index: 0;
}

.guild-layer {
  position: relative;
  z-index: 1;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
}

.guild-body {
  flex: 1;
  width: 100%;
  padding: 0 16px calc(20px + var(--safe-bottom));
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.rank-entry-card {
  margin-top: 36px;
  width: 100%;
  border-radius: 20px;
  background: rgba(33, 24, 13, 0.93);
  padding: 22px 18px;
  display: flex;
  align-items: center;
  text-align: left;
}

.rank-entry-title {
  flex: 1;
  padding-left: 14px;
  color: #ffe89d;
  font-size: 21px;
  font-weight: 700;
}

.rank-entry-arrow {
  color: #ffffff;
  font-size: 26px;
  line-height: 1;
}

.rec-pill {
  margin-top: 10px;
  align-self: center;
  border-radius: 12px;
  background: rgba(33, 24, 13, 0.8);
  padding: 14px 24px;
  display: inline-flex;
  align-items: center;
  gap: 9px;
  color: #ffe5a8;
  font-size: 17px;
}

.rec-empty {
  margin: 4px 0 0;
  text-align: center;
  color: #d2c5ae;
  font-size: 14px;
}

.rank-back-card {
  margin-top: 20px;
  width: 100%;
  border-radius: 16px;
  background: rgba(33, 24, 13, 0.8);
  padding: 18px;
  display: flex;
  align-items: center;
  text-align: left;
}

.rank-back-title {
  flex: 1;
  padding-left: 14px;
  color: #ffe5a8;
  font-size: 19px;
  font-weight: 700;
}

.rank-back-link {
  color: rgba(255, 255, 255, 0.82);
  font-size: 14px;
}

.rank-empty {
  flex: 1;
  min-height: 320px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
}

.rank-empty strong {
  color: #ffe5a8;
  font-size: 18px;
  font-weight: 600;
}

.rank-empty span {
  color: #d2c5ae;
  font-size: 14px;
}

.my-guild-card {
  border-radius: 18px;
  background: rgba(33, 24, 13, 0.9);
  border: 1px solid rgba(255, 215, 131, 0.25);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.mg-head {
  display: flex;
  align-items: center;
  gap: 10px;
}

.mg-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.mg-meta strong {
  font-size: 17px;
  color: #ffe8a3;
}

.mg-meta span {
  font-size: 12px;
  color: #d2c5ae;
}

.leave-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  color: #fca5a5;
  font-size: 12px;
}

.mg-desc {
  margin: 0;
  font-size: 13px;
  color: #e2d6c0;
}

.app-queue {
  margin-top: 6px;
  padding-top: 10px;
  border-top: 1px solid rgba(255, 215, 131, 0.16);
}

.app-queue h4 {
  margin: 0 0 8px;
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 13px;
  color: #ffd783;
}

.app-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 0;
}

.app-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.app-info strong {
  font-size: 13px;
}

.app-info span {
  font-size: 11px;
  color: #d2c5ae;
}

.app-ops {
  display: flex;
  gap: 6px;
}

.ok-btn,
.no-btn {
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
}

.ok-btn {
  background: #ffd783;
  color: #3f280e;
}

.no-btn {
  background: rgba(255, 255, 255, 0.12);
  color: #e2d6c0;
}

.guild-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.guild-card {
  border-radius: 16px;
  background: rgba(33, 24, 13, 0.85);
  border: 1px solid rgba(255, 215, 131, 0.16);
  padding: 14px;
}

.g-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.g-top h3 {
  margin: 0;
  font-size: 15px;
  color: #ffe8a3;
}

.g-sub {
  margin-top: 3px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: #d2c5ae;
}

.join-btn {
  padding: 6px 12px;
  border-radius: 999px;
  background: #ffd783;
  color: #3f280e;
  font-size: 12px;
  font-weight: 700;
}

.joined-pill {
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.12);
  color: #d2c5ae;
  font-size: 11px;
}

.g-desc {
  margin: 8px 0 0;
  font-size: 12px;
  color: #d2c5ae;
}

.more-btn {
  height: 40px;
  border-radius: 12px;
  background: rgba(33, 24, 13, 0.85);
  color: #ffd783;
  font-size: 13px;
}

.bottom-spacer {
  flex: 1;
}

.create-cta {
  margin: 8px 16px 20px;
  height: 54px;
  border-radius: 28px;
  background: #ffd994;
  color: #50371b;
  font-size: 17px;
  font-weight: 600;
}

.dialog-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.dialog-form input,
.dialog-form textarea {
  width: 100%;
  border-radius: 10px;
  border: 1px solid var(--line);
  padding: 10px 12px;
  font-size: 14px;
  outline: none;
  font-family: inherit;
}
</style>
