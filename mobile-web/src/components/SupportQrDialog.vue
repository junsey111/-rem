<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Headset, QrCode } from 'lucide-vue-next';
import ModalDialog from '@/components/ModalDialog.vue';
import { API_BASE } from '@/api/client';

const props = withDefaults(
  defineProps<{
    open: boolean;
    kind?: 'support' | 'recharge';
  }>(),
  {
    kind: 'support',
  },
);

const emit = defineEmits<{
  dismiss: [];
}>();

const reloadNonce = ref(0);
const loading = ref(true);
const loadError = ref(false);

const qrUrl = computed(
  () => `${API_BASE}/qr/${props.kind}?_t=${reloadNonce.value}`,
);

watch(
  () => [props.open, props.kind] as const,
  ([isOpen]) => {
    if (isOpen) {
      loading.value = true;
      loadError.value = false;
      reloadNonce.value++;
    }
  },
);
</script>

<template>
  <!-- 1:1 对齐 Android SupportQrDialog.kt：顶部图标圆章 + 240px 二维码容器 + 充值核对提示 -->
  <ModalDialog
    :open="open"
    :title="kind === 'recharge' ? '充值二维码' : '联系客服'"
    confirm-label="关闭"
    @confirm="emit('dismiss')"
    @dismiss="emit('dismiss')"
  >
    <div class="qr-dialog-content">
      <div class="qr-icon-badge">
        <QrCode v-if="kind === 'recharge'" :size="24" />
        <Headset v-else :size="24" />
      </div>

      <div class="qr-frame">
        <img
          v-show="!loadError && !loading"
          :src="qrUrl"
          :alt="kind === 'recharge' ? '充值二维码' : '联系客服'"
          class="qr-img"
          @load="loading = false"
          @error="
            loading = false;
            loadError = true;
          "
        />
        <div v-if="loading && !loadError" class="qr-spinner" />
        <div v-if="loadError" class="qr-error-box">
          <p class="qr-error-text">二维码暂不可用</p>
          <button
            type="button"
            class="retry-btn qumi-press"
            @click="
              reloadNonce++;
              loadError = false;
              loading = true;
            "
          >
            重试
          </button>
        </div>
      </div>

      <p v-if="kind === 'recharge' && !loadError && !loading" class="qr-hint">
        付款后请联系客服核对到账
      </p>
    </div>
  </ModalDialog>
</template>

<style scoped>
.qr-dialog-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.qr-icon-badge {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background: var(--accent-soft);
  color: var(--accent);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.qr-frame {
  width: 240px;
  height: 240px;
  border-radius: 16px;
  background: var(--canvas);
  border: 1px solid var(--line);
  padding: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.qr-img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  border-radius: 8px;
}

.qr-spinner {
  width: 28px;
  height: 28px;
  border: 2.5px solid rgba(112, 68, 216, 0.2);
  border-top-color: var(--accent);
  border-radius: 50%;
  animation: qr-spin 0.8s linear infinite;
}

@keyframes qr-spin {
  to {
    transform: rotate(360deg);
  }
}

.qr-error-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 16px;
}

.qr-error-text {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
  text-align: center;
}

.retry-btn {
  padding: 6px 16px;
  border-radius: 8px;
  color: var(--accent);
  font-weight: 600;
  font-size: 13px;
}

.qr-hint {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
  text-align: center;
}
</style>
