<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import ModalDialog from '@/components/ModalDialog.vue';
import ScreenHeader from '@/components/ScreenHeader.vue';
import { YouthModeStorage } from '@/services/outbox';
import { useSessionStore } from '@/stores/session';

const router = useRouter();
const session = useSessionStore();

const enabled = ref(false);
const modalMode = ref<'enable' | 'disable' | null>(null);
const pin1 = ref('');
const pin2 = ref('');

function syncState() {
  const uid = session.user?.id || 0;
  enabled.value = YouthModeStorage.load(uid).enabled;
}

function openDialog(mode: 'enable' | 'disable') {
  pin1.value = '';
  pin2.value = '';
  modalMode.value = mode;
}

/** 校验并保存青少年模式 4 位数字密码 */
function submitModal() {
  const uid = session.user?.id || 0;
  const clean1 = pin1.value.replace(/\D/g, '').slice(0, 4);
  if (clean1.length !== 4) {
    session.showToast('请输入 4 位数字密码');
    return;
  }

  if (modalMode.value === 'enable') {
    const clean2 = pin2.value.replace(/\D/g, '').slice(0, 4);
    if (clean1 !== clean2) {
      session.showToast('两次输入的独立密码不一致');
      return;
    }
    YouthModeStorage.enable(uid, clean1);
    syncState();
    modalMode.value = null;
    session.showToast('已开启青少年模式');
  } else {
    const ok = YouthModeStorage.disable(uid, clean1);
    if (!ok) {
      session.showToast('独立密码错误，请重试');
      return;
    }
    syncState();
    modalMode.value = null;
    session.showToast('已关闭青少年模式');
  }
}

onMounted(() => {
  syncState();
});
</script>

<template>
  <div class="youth-page">
    <ScreenHeader title="青少年模式" @back="router.back()" />

    <main class="qumi-container youth-body">
      <section class="qumi-card hero-card">
        <!-- 对齐 Android QumiYouthModeScreen 190dp 护伞插画 -->
        <img
          src="/assets/qumi_youth_umbrella.png"
          alt="青少年守护"
          class="umbrella-img"
        />

        <span v-if="enabled" class="active-pill">守护模式生效中</span>

        <h2>{{ enabled ? '青少年模式已开启' : '青少年模式未开启' }}</h2>

        <p class="desc">
          青少年模式是为促进未成年人健康成长提供的专属守护功能，开启后将限制本客户端充值打赏、私信及付费内容入口，需要验证 4 位独立密码才能解除。
        </p>

        <button
          type="button"
          class="action-btn qumi-press"
          @click="openDialog(enabled ? 'disable' : 'enable')"
        >
          {{ enabled ? '关闭青少年模式' : '开启青少年模式' }}
        </button>

        <span class="sub-note">
          本机保护模式：独立密码仅存储在当前设备本地存储中，不同步至服务端。
        </span>
      </section>
    </main>

    <ModalDialog
      :open="modalMode !== null"
      :title="modalMode === 'enable' ? '设置 4 位独立密码' : '验证独立密码'"
      :confirm-label="modalMode === 'enable' ? '确认开启' : '确认关闭'"
      dismiss-label="取消"
      :destructive="modalMode === 'disable'"
      @confirm="submitModal"
      @dismiss="modalMode = null"
    >
      <div class="pin-form">
        <p>
          {{
            modalMode === 'enable'
              ? '开启后每次退出青少年模式均需核对本密码。'
              : '请输入开启时设置的 4 位数字密码。'
          }}
        </p>
        <input
          v-model="pin1"
          type="password"
          inputmode="numeric"
          maxlength="4"
          placeholder="请输入 4 位数字密码"
        />
        <input
          v-if="modalMode === 'enable'"
          v-model="pin2"
          type="password"
          inputmode="numeric"
          maxlength="4"
          placeholder="请再次确认 4 位数字密码"
        />
      </div>
    </ModalDialog>
  </div>
</template>

<style scoped>
.youth-page {
  min-height: 100dvh;
  background: var(--canvas);
}

.youth-body {
  padding: 20px 16px;
}

.hero-card {
  border-radius: 18px;
  padding: 28px 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 12px;
}

.umbrella-img {
  width: 190px;
  height: 190px;
  object-fit: contain;
}

.active-pill {
  padding: 4px 12px;
  border-radius: 999px;
  background: var(--teal-soft);
  color: var(--teal);
  font-size: 12px;
  font-weight: 700;
}

.hero-card h2 {
  margin: 0;
  font-size: 21px;
  font-weight: 700;
  color: var(--ink);
}

.desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.7;
  color: var(--ink-secondary);
}

.action-btn {
  margin-top: 6px;
  width: 100%;
  height: 46px;
  border-radius: 14px;
  background: var(--accent);
  color: #ffffff;
  font-size: 15px;
  font-weight: 700;
}

.sub-note {
  font-size: 12px;
  line-height: 1.5;
  color: var(--muted);
}

.pin-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.pin-form p {
  margin: 0;
  font-size: 13px;
  color: var(--ink-secondary);
}

.pin-form input {
  height: 44px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--canvas);
  padding: 0 12px;
  font-size: 16px;
  letter-spacing: 4px;
  text-align: center;
  outline: none;
}
</style>
