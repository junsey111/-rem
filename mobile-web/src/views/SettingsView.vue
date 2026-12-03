<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ChevronRight, Download, Info, KeyRound, Mail, Trash2 } from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import ModalDialog from '@/components/ModalDialog.vue';
import ScreenHeader from '@/components/ScreenHeader.vue';
import SettingsExtraSection from '@/components/SettingsExtraSection.vue';
import { useSessionStore } from '@/stores/session';

const router = useRouter();
const session = useSessionStore();

const boundEmail = ref<string | null>(null);
const loadingEmail = ref(false);

const bindModalOpen = ref(false);
const emailInput = ref('');
const codeInput = ref('');
const sendingCode = ref(false);
const bindingBusy = ref(false);
const cooldown = ref(0);
let cooldownTimer: number | null = null;

const clearConfirmOpen = ref(false);
const clearingCache = ref(false);
const logoutConfirmOpen = ref(false);

/** 获取当前已绑定的安全邮箱 */
async function fetchEmailBinding() {
  if (!session.token) return;
  loadingEmail.value = true;
  try {
    boundEmail.value = await platformApi.boundEmail(session.token);
  } catch {
    boundEmail.value = null;
  } finally {
    loadingEmail.value = false;
  }
}

function startCooldown(seconds = 60) {
  cooldown.value = seconds;
  if (cooldownTimer !== null) window.clearInterval(cooldownTimer);
  cooldownTimer = window.setInterval(() => {
    cooldown.value -= 1;
    if (cooldown.value <= 0 && cooldownTimer !== null) {
      window.clearInterval(cooldownTimer);
      cooldownTimer = null;
      cooldown.value = 0;
    }
  }, 1000);
}

/** 发送 6 位邮箱绑定验证码 */
async function sendBindCode() {
  const email = emailInput.value.trim();
  if (!email || !email.includes('@')) {
    session.showToast('请输入正确的邮箱地址');
    return;
  }
  if (!session.token || sendingCode.value || cooldown.value > 0) return;
  sendingCode.value = true;
  try {
    await platformApi.sendEmailCode(email, 'bind', session.token);
    startCooldown(60);
    session.showToast('验证码已发送到您的邮箱');
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '发送验证码失败');
  } finally {
    sendingCode.value = false;
  }
}

/** 提交绑定安全邮箱 */
async function confirmBindEmail() {
  const email = emailInput.value.trim();
  const code = codeInput.value.trim();
  if (!email || !code) {
    session.showToast('请填写邮箱和验证码');
    return;
  }
  if (!session.token || bindingBusy.value) return;
  bindingBusy.value = true;
  try {
    await platformApi.bindEmail(session.token, email, code);
    boundEmail.value = email;
    bindModalOpen.value = false;
    emailInput.value = '';
    codeInput.value = '';
    session.showToast('安全邮箱绑定成功');
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '绑定邮箱失败');
  } finally {
    bindingBusy.value = false;
  }
}

/** 清理离线缓存资源 */
async function handleClearCache() {
  if (clearingCache.value) return;
  clearingCache.value = true;
  try {
    if ('caches' in window) {
      const names = await caches.keys();
      await Promise.all(names.map((name) => caches.delete(name)));
    }
    clearConfirmOpen.value = false;
    session.showToast('缓存已清理');
  } catch {
    clearConfirmOpen.value = false;
    session.showToast('缓存清理完成');
  } finally {
    clearingCache.value = false;
  }
}

async function confirmLogout() {
  await session.logout(true);
  logoutConfirmOpen.value = false;
  await router.replace('/login');
}

function goBack() {
  if (window.history.length > 1) router.back();
  else void router.replace('/mine');
}

onMounted(() => {
  void fetchEmailBinding();
});

onBeforeUnmount(() => {
  if (cooldownTimer !== null) window.clearInterval(cooldownTimer);
});
</script>

<template>
  <div class="settings-page">
    <ScreenHeader title="设置" @back="goBack" />

    <main class="settings-body qumi-container">
      <!-- 分组 1：账户与安全（修改密码 + 绑定邮箱） -->
      <section class="qumi-card group">
        <button type="button" class="row qumi-press" @click="router.push('/mine/password')">
          <span class="row-icon violet"><KeyRound :size="17" /></span>
          <span class="row-title">账户与安全 · 修改密码</span>
          <ChevronRight :size="18" class="arrow" />
        </button>

        <button type="button" class="row qumi-press" @click="bindModalOpen = true">
          <span class="row-icon teal"><Mail :size="17" /></span>
          <span class="row-title">绑定邮箱</span>
          <span class="row-value">
            {{ loadingEmail ? '查询中…' : boundEmail || '未绑定' }}
          </span>
          <ChevronRight :size="18" class="arrow" />
        </button>
      </section>

      <!-- 分组 2：消息、黑名单、青少年模式、资质与帮助 -->
      <SettingsExtraSection />

      <!-- 分组 3：更新、清缓存与关于我们 -->
      <section class="qumi-card group">
        <button type="button" class="row qumi-press" @click="router.push('/install')">
          <span class="row-icon violet"><Download :size="17" /></span>
          <span class="row-title">检查更新 / 桌面安装</span>
          <span class="row-value">v1.0.0</span>
          <ChevronRight :size="18" class="arrow" />
        </button>

        <button
          type="button"
          class="row qumi-press"
          :disabled="clearingCache"
          @click="clearConfirmOpen = true"
        >
          <span class="row-icon slate"><Trash2 :size="17" /></span>
          <span class="row-title">清除缓存</span>
          <span class="row-value">{{ clearingCache ? '清理中…' : '释放本地空间' }}</span>
          <ChevronRight :size="18" class="arrow" />
        </button>

        <button type="button" class="row qumi-press" @click="router.push('/mine/about')">
          <span class="row-icon teal"><Info :size="17" /></span>
          <span class="row-title">关于我们</span>
          <ChevronRight :size="18" class="arrow" />
        </button>
      </section>

      <!-- 分组 4：独立退出登录卡片 -->
      <button type="button" class="logout-btn qumi-card qumi-press" @click="logoutConfirmOpen = true">
        退出登录
      </button>
    </main>

    <!-- 绑定邮箱弹窗 -->
    <ModalDialog
      :open="bindModalOpen"
      :title="boundEmail ? '更换绑定邮箱' : '绑定安全邮箱'"
      message="绑定后支持使用邮箱验证码快速登录当前账号。"
      :confirm-label="bindingBusy ? '提交中…' : '确认绑定'"
      dismiss-label="取消"
      :confirm-disabled="bindingBusy"
      @confirm="confirmBindEmail"
      @dismiss="bindModalOpen = false"
    >
      <div class="bind-form">
        <input
          v-model="emailInput"
          type="email"
          placeholder="请输入邮箱地址"
          class="bind-input"
        />
        <div class="code-row">
          <input
            v-model="codeInput"
            type="text"
            inputmode="numeric"
            maxlength="8"
            placeholder="邮箱验证码"
            class="bind-input code-field"
          />
          <button
            type="button"
            class="code-btn qumi-press"
            :disabled="sendingCode || cooldown > 0"
            @click="sendBindCode"
          >
            {{ cooldown > 0 ? `${cooldown}s` : sendingCode ? '发送中' : '获取验证码' }}
          </button>
        </div>
      </div>
    </ModalDialog>

    <ModalDialog
      :open="clearConfirmOpen"
      title="清除缓存"
      message="将清理本地缓存的静态资源，不会影响账号数据与关注关系。"
      confirm-label="确认清除"
      dismiss-label="取消"
      :confirm-disabled="clearingCache"
      @confirm="handleClearCache"
      @dismiss="clearConfirmOpen = false"
    />

    <ModalDialog
      :open="logoutConfirmOpen"
      title="退出登录"
      message="退出后需要重新输入密码或邮箱验证码登录。"
      confirm-label="确认退出"
      dismiss-label="取消"
      destructive
      @confirm="confirmLogout"
      @dismiss="logoutConfirmOpen = false"
    />
  </div>
</template>

<style scoped>
.settings-page {
  min-height: 100dvh;
  background: var(--canvas);
}

.settings-body {
  padding: 14px 16px 32px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.group {
  border-radius: 18px;
  overflow: hidden;
}

.row {
  width: 100%;
  padding: 14px 16px;
  display: flex;
  align-items: center;
  gap: 12px;
  border-bottom: 1px solid var(--line);
  text-align: left;
}

.row:last-child {
  border-bottom: none;
}

.row-icon {
  width: 32px;
  height: 32px;
  border-radius: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.row-icon.violet {
  background: var(--accent-soft);
  color: var(--accent);
}

.row-icon.teal {
  background: var(--teal-soft);
  color: var(--teal);
}

.row-icon.slate {
  background: var(--raised);
  color: var(--ink-secondary);
}

.row-title {
  flex: 1;
  font-size: 14px;
  font-weight: 600;
  color: var(--ink);
}

.row-value {
  font-size: 12px;
  color: var(--muted);
  max-width: 135px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.arrow {
  color: var(--subtle);
}

.logout-btn {
  height: 52px;
  width: 100%;
  border-radius: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 15px;
  font-weight: 700;
  color: var(--live);
}

.bind-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.bind-input {
  height: 42px;
  border-radius: 11px;
  border: 1px solid var(--line);
  background: var(--canvas);
  padding: 0 12px;
  font-size: 14px;
  outline: none;
}

.code-row {
  display: flex;
  gap: 8px;
}

.code-field {
  flex: 1;
  min-width: 0;
}

.code-btn {
  padding: 0 12px;
  height: 42px;
  border-radius: 11px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
}
</style>
