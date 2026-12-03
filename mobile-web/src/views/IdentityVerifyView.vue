<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  BadgeCheck,
  ExternalLink,
  MessageCircle,
  Mic,
  ScanFace,
  Smartphone,
} from 'lucide-vue-next';
import { PlatformHttpError, newUuidV4 } from '@/api/client';
import { platformApi } from '@/api/platform';
import ModalDialog from '@/components/ModalDialog.vue';
import ScreenHeader from '@/components/ScreenHeader.vue';
import { LocalOutbox } from '@/services/outbox';
import { useSessionStore } from '@/stores/session';
import type { IdentityVerificationStatus } from '@/types/platform';

interface PendingIdentity {
  requestId: string;
}

const router = useRouter();
const session = useSessionStore();

const loading = ref(true);
const submitting = ref(false);
const errorText = ref<string | null>(null);
const info = ref<IdentityVerificationStatus | null>(null);
const pending = ref<PendingIdentity | null>(null);
const verificationUrl = ref<string | null>(null);
const confirmRealNameOpen = ref(false);
const noticeMessage = ref<string | null>(null);

function outbox() {
  return new LocalOutbox<PendingIdentity>('identity_verify', session.user?.id || 0);
}

/** 实名认证状态文案（对齐 Android QumiIdentityScreen） */
const realNameStatus = computed(() => {
  if (loading.value && !info.value) return '正在读取';
  if (info.value?.status === 'VERIFIED' || info.value?.status === 'APPROVED') return '已认证';
  if (info.value?.status === 'PENDING') return '认证中';
  if (info.value?.status === 'REJECTED') return '未通过';
  if (info.value?.enabled) return '未认证';
  if (info.value) return '服务未启用';
  return '点击重试';
});

/** 五项认证条目（颜色、文案与 Android 1:1 一致） */
const verifyItems = computed(() => [
  {
    key: 'realname',
    title: '实名认证',
    subtitle: '开启直播及更多核心权限',
    bg: '#FF8F8A',
    icon: BadgeCheck,
    status: realNameStatus.value,
    verified: info.value?.status === 'VERIFIED' || info.value?.status === 'APPROVED',
  },
  {
    key: 'wechat',
    title: '微信认证',
    subtitle: '可使用微信进行打款',
    bg: '#18BD19',
    icon: MessageCircle,
    status: '暂未接入',
    verified: false,
  },
  {
    key: 'face',
    title: '真人认证',
    subtitle: '提高交友推荐权重',
    bg: 'var(--teal)',
    icon: ScanFace,
    status: '暂未接入',
    verified: false,
  },
  {
    key: 'voice',
    title: '语音签名',
    subtitle: '丰富个人资料展示',
    bg: '#FFB25E',
    icon: Mic,
    status: '暂未接入',
    verified: false,
  },
  {
    key: 'phone',
    title: '手机认证',
    subtitle: '提高账号安全等级',
    bg: 'var(--live)',
    icon: Smartphone,
    status: '暂未接入',
    verified: false,
  },
]);

async function loadStatus() {
  if (!session.token) return;
  loading.value = true;
  errorText.value = null;
  pending.value = outbox().load();
  try {
    info.value = await platformApi.identityVerification(session.token);
    if (info.value.status === 'VERIFIED' || info.value.status === 'APPROVED') {
      outbox().clear();
      pending.value = null;
    }
  } catch (err) {
    errorText.value = err instanceof Error ? err.message : '实名认证状态加载失败';
    session.showToast(errorText.value);
  } finally {
    loading.value = false;
  }
}

function handleItemClick(key: string, title: string) {
  if (key !== 'realname') {
    noticeMessage.value = `${title}服务暂未接入，当前没有提交任何资料。`;
    return;
  }
  if (info.value?.status === 'VERIFIED' || info.value?.status === 'APPROVED') {
    noticeMessage.value = '该账号已完成实名认证。';
    return;
  }
  if (!info.value) {
    void loadStatus();
    return;
  }
  if (!info.value.enabled) {
    noticeMessage.value = '平台尚未配置实名认证服务，请稍后再试。';
    return;
  }
  confirmRealNameOpen.value = true;
}

/** 发起实名认证（严格使用平台外部认证通道与幂等单号） */
async function startVerification() {
  if (!session.token || submitting.value) return;
  confirmRealNameOpen.value = false;
  if (!info.value?.enabled) {
    noticeMessage.value = '平台尚未配置实名认证服务，请稍后再试。';
    return;
  }
  const box = outbox();
  let cmd = box.load();
  if (!cmd) {
    cmd = { requestId: newUuidV4() };
    box.save(cmd);
    pending.value = cmd;
  }
  submitting.value = true;
  try {
    const res = await platformApi.startIdentityVerification(session.token, cmd.requestId);
    verificationUrl.value = res.verificationUrl;
    session.showToast(`实名认证请求已受理（${res.status}）`);
    await loadStatus();
    if (res.verificationUrl) {
      window.open(res.verificationUrl, '_blank', 'noopener');
    }
  } catch (err) {
    if (err instanceof PlatformHttpError && err.statusCode >= 400 && err.statusCode < 500) {
      box.clear();
      pending.value = null;
    }
    session.showToast(err instanceof Error ? err.message : '发起认证失败，请重试核实');
  } finally {
    submitting.value = false;
  }
}

onMounted(() => {
  void loadStatus();
});
</script>

<template>
  <div class="id-page">
    <ScreenHeader title="我的认证" show-refresh :loading="loading" @back="router.back()" @refresh="loadStatus" />

    <main class="qumi-container id-body">
      <p v-if="errorText" class="err-banner">{{ errorText }}</p>

      <div v-if="pending" class="qumi-card pending-tip">
        <span>有一笔实名认证请求待核实，可点击“实名认证”继续核实（单号：{{ pending.requestId.slice(0, 8) }}…）。</span>
      </div>

      <button
        v-for="item in verifyItems"
        :key="item.key"
        type="button"
        class="qumi-card verify-row qumi-press"
        @click="handleItemClick(item.key, item.title)"
      >
        <span class="badge-box" :style="{ background: item.bg }">
          <component :is="item.icon" :size="24" color="#FFFFFF" />
        </span>
        <div class="row-meta">
          <strong>{{ item.title }}</strong>
          <span>{{ item.subtitle }}</span>
        </div>
        <span class="row-status" :class="{ verified: item.verified }">{{ item.status }}</span>
      </button>

      <a
        v-if="verificationUrl"
        :href="verificationUrl"
        target="_blank"
        rel="noopener"
        class="ext-link qumi-press"
      >
        <span>打开认证授权页面</span>
        <ExternalLink :size="15" />
      </a>
    </main>

    <ModalDialog
      :open="confirmRealNameOpen"
      title="开始实名认证"
      message="将打开平台配置的认证服务。只有在服务商页面继续后才会提交认证资料；本应用不会收集证件信息。"
      :confirm-label="submitting ? '正在连接…' : '继续'"
      :confirm-disabled="submitting"
      dismiss-label="取消"
      @confirm="startVerification"
      @dismiss="confirmRealNameOpen = false"
    />

    <ModalDialog
      :open="Boolean(noticeMessage)"
      title="认证状态"
      :message="noticeMessage || ''"
      confirm-label="知道了"
      @confirm="noticeMessage = null"
      @dismiss="noticeMessage = null"
    />
  </div>
</template>

<style scoped>
.id-page {
  min-height: 100dvh;
  background: var(--canvas);
}

.id-body {
  padding: 14px 16px 28px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.err-banner {
  margin: 0 0 4px;
  color: #b84b52;
  font-size: 13px;
}

.pending-tip {
  padding: 10px 14px;
  font-size: 12px;
  color: var(--accent);
  background: var(--accent-soft);
  border-color: transparent;
}

.verify-row {
  width: 100%;
  height: 78px;
  padding: 0 16px;
  border-radius: var(--radius-large);
  display: flex;
  align-items: center;
  gap: 14px;
  text-align: left;
}

.badge-box {
  width: 46px;
  height: 46px;
  border-radius: 14px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.row-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.row-meta strong {
  font-size: 16px;
  font-weight: 600;
  color: var(--ink);
}

.row-meta span {
  font-size: 13px;
  color: var(--muted);
}

.row-status {
  font-size: 13px;
  font-weight: 500;
  color: var(--muted);
  white-space: nowrap;
}

.row-status.verified {
  color: #289c62;
}

.ext-link {
  margin-top: 4px;
  height: 44px;
  border-radius: 14px;
  background: var(--accent-soft);
  color: var(--accent);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 14px;
  font-weight: 600;
}
</style>
