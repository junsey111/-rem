<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { Eye, EyeOff, ShieldCheck } from 'lucide-vue-next';
import { PlatformHttpError } from '@/api/client';
import { platformApi } from '@/api/platform';
import ScreenHeader from '@/components/ScreenHeader.vue';
import { useSessionStore } from '@/stores/session';

const router = useRouter();
const session = useSessionStore();

const oldPwd = ref('');
const newPwd = ref('');
const confirmPwd = ref('');

const showOld = ref(false);
const showNew = ref(false);
const showConfirm = ref(false);

const busy = ref(false);
const errorText = ref<string | null>(null);
const uncertain = ref(false);

/** 校验并提交修改密码请求 */
async function submit() {
  errorText.value = null;
  uncertain.value = false;
  if (!oldPwd.value) {
    errorText.value = '请输入原密码';
    return;
  }
  if (newPwd.value.length < 8 || newPwd.value.length > 64) {
    errorText.value = '新密码长度需在 8 到 64 位之间';
    return;
  }
  if (newPwd.value !== confirmPwd.value) {
    errorText.value = '两次输入的新密码不一致';
    return;
  }
  if (newPwd.value === oldPwd.value) {
    errorText.value = '新密码不能与原密码相同';
    return;
  }
  if (!session.token || busy.value) return;

  busy.value = true;
  try {
    await platformApi.changePassword(session.token, oldPwd.value, newPwd.value);
    session.showToast('密码已更新，请使用新密码重新登录');
    await session.logout(false);
    await router.replace('/login');
  } catch (err) {
    if (err instanceof PlatformHttpError) {
      errorText.value = err.message || '修改密码失败';
    } else {
      uncertain.value = true;
      errorText.value = '网络异常导致结果暂未确认，可尝试返回登录页使用新密码核实';
    }
  } finally {
    busy.value = false;
  }
}

async function returnLoginToVerify() {
  await session.logout(false);
  await router.replace('/login');
}

function goBack() {
  if (window.history.length > 1) router.back();
  else void router.replace('/mine/settings');
}
</script>

<template>
  <div class="pwd-page">
    <ScreenHeader title="修改密码" @back="goBack" />

    <main class="pwd-body qumi-container">
      <!-- 对齐 Android PasswordScreen 安全提示横幅 -->
      <section class="safety-banner">
        <ShieldCheck :size="18" color="#7044D8" class="banner-icon" />
        <span>为了保障账号安全，密码修改成功后当前登录态将失效，需要重新登录。</span>
      </section>

      <form class="qumi-card pwd-form" @submit.prevent="submit">
        <div class="field-item">
          <label for="old-pwd">原密码</label>
          <div class="input-box">
            <input
              id="old-pwd"
              v-model="oldPwd"
              :type="showOld ? 'text' : 'password'"
              placeholder="请输入当前原密码"
              autocomplete="current-password"
            />
            <button type="button" class="eye-btn" @click="showOld = !showOld">
              <EyeOff v-if="showOld" :size="17" />
              <Eye v-else :size="17" />
            </button>
          </div>
        </div>

        <div class="field-item">
          <label for="new-pwd">新密码（8-64位）</label>
          <div class="input-box">
            <input
              id="new-pwd"
              v-model="newPwd"
              :type="showNew ? 'text' : 'password'"
              placeholder="请设置新密码"
              autocomplete="new-password"
            />
            <button type="button" class="eye-btn" @click="showNew = !showNew">
              <EyeOff v-if="showNew" :size="17" />
              <Eye v-else :size="17" />
            </button>
          </div>
        </div>

        <div class="field-item">
          <label for="confirm-pwd">确认新密码</label>
          <div class="input-box">
            <input
              id="confirm-pwd"
              v-model="confirmPwd"
              :type="showConfirm ? 'text' : 'password'"
              placeholder="请再次输入新密码"
              autocomplete="new-password"
            />
            <button type="button" class="eye-btn" @click="showConfirm = !showConfirm">
              <EyeOff v-if="showConfirm" :size="17" />
              <Eye v-else :size="17" />
            </button>
          </div>
        </div>

        <p v-if="errorText" class="err-msg">{{ errorText }}</p>

        <button type="submit" class="submit-btn qumi-press" :disabled="busy">
          {{ busy ? '正在提交…' : '确认修改并重新登录' }}
        </button>

        <button
          v-if="uncertain"
          type="button"
          class="verify-btn qumi-press"
          @click="returnLoginToVerify"
        >
          返回登录并核实
        </button>
      </form>
    </main>
  </div>
</template>

<style scoped>
.pwd-page {
  min-height: 100dvh;
  background: var(--canvas);
}

.pwd-body {
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.safety-banner {
  border-radius: 16px;
  background: var(--accent-soft);
  padding: 12px 14px;
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--accent);
  font-weight: 500;
}

.banner-icon {
  flex-shrink: 0;
  margin-top: 2px;
}

.pwd-form {
  border-radius: 18px;
  padding: 18px 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.field-item {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.field-item label {
  font-size: 13px;
  font-weight: 600;
  color: var(--ink-secondary);
}

.input-box {
  height: 46px;
  border-radius: 14px;
  border: 1px solid var(--line);
  background: var(--canvas);
  display: flex;
  align-items: center;
  padding: 0 10px 0 12px;
}

.input-box input {
  flex: 1;
  border: none;
  background: transparent;
  outline: none;
  font-size: 14px;
  color: var(--ink);
}

.eye-btn {
  width: 32px;
  height: 32px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--muted);
}

.err-msg {
  margin: 0;
  font-size: 12px;
  color: var(--live);
}

.submit-btn {
  margin-top: 4px;
  height: 48px;
  border-radius: 16px;
  background: var(--accent);
  color: #ffffff;
  font-size: 15px;
  font-weight: 700;
}

.verify-btn {
  height: 42px;
  border-radius: 14px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 13px;
  font-weight: 700;
}
</style>
