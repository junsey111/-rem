<script setup lang="ts">
import { ref, watch } from 'vue';
import { platformApi } from '@/api/platform';
import BottomSheet from '@/components/BottomSheet.vue';
import { useSessionStore } from '@/stores/session';

const props = defineProps<{
  open: boolean;
  liveId: string;
  currentPrice: number;
}>();

const emit = defineEmits<{
  dismiss: [];
  saved: [newPrice: number];
}>();

const session = useSessionStore();
const priceInput = ref('0');
const busy = ref(false);
const message = ref<string | null>(null);

watch(
  () => props.open,
  async (val) => {
    if (!val) return;
    message.value = null;
    priceInput.value = String(props.currentPrice || 0);
    // 与 Android HostWatchPriceSheet 一致，尝试拉取服务端最新门票价格
    if (session.token && props.liveId) {
      try {
        const access = await platformApi.watchAccess(session.token, props.liveId);
        priceInput.value = String(access.unlockPriceCoins ?? 0);
      } catch {
        // 读取失败时保留当前传入价格，不阻断编辑
      }
    }
  },
  { immediate: true },
);

async function handleSave() {
  const num = Number(priceInput.value.trim());
  if (!Number.isInteger(num) || num < 0 || num > 1_000_000) {
    message.value = '请输入 0 至 1000000 金币';
    return;
  }
  if (!session.token || busy.value) return;
  busy.value = true;
  message.value = null;
  try {
    await platformApi.updateWatchPrice(session.token, props.liveId, num);
    session.showToast(num === 0 ? '已设为免费直播' : `已设置为 ${num} 金币，观众可试看 60 秒`);
    emit('saved', num);
    emit('dismiss');
  } catch (err) {
    const msg = err instanceof Error ? err.message : '保存失败，请稍后重试';
    message.value = msg;
    session.showToast(msg);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <BottomSheet
    :open="open"
    title="付费观看直播"
    subtitle="观众试看 60 秒后需支付一次才能继续观看"
    badge="门票"
    :dismiss-enabled="!busy"
    dark
    @dismiss="emit('dismiss')"
  >
    <div class="price-sheet">
      <p class="price-desc">
        0 金币为免费直播。设置价格后，每位未解锁的观众可免费试看 60 秒，之后需要支付一次才能继续观看。
      </p>

      <div class="preset-row">
        <button
          v-for="p in [0, 100, 500, 1000]"
          :key="p"
          type="button"
          class="choice-pill qumi-press"
          :class="{ selected: priceInput === String(p) }"
          @click="priceInput = String(p)"
        >
          {{ p === 0 ? '免费' : `${p} 金币` }}
        </button>
      </div>

      <label class="field-wrap">
        <span class="field-label">解锁价格（金币）</span>
        <input
          v-model="priceInput"
          type="number"
          inputmode="numeric"
          min="0"
          max="1000000"
          placeholder="0"
          class="price-input"
        />
      </label>

      <p v-if="message" class="price-msg">{{ message }}</p>

      <div class="sheet-actions">
        <button
          type="button"
          class="save-btn qumi-press"
          :disabled="busy || !priceInput.trim()"
          @click="handleSave"
        >
          {{ busy ? '保存中…' : '保存观看价格' }}
        </button>
        <button
          type="button"
          class="close-btn qumi-press"
          :disabled="busy"
          @click="emit('dismiss')"
        >
          关闭
        </button>
      </div>
    </div>
  </BottomSheet>
</template>

<style scoped>
.price-sheet {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-bottom: 6px;
}

.price-desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
  color: #a09db6;
}

.preset-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.choice-pill {
  padding: 8px 14px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 500;
  color: #a09db6;
  background: #28293a;
  border: 0.7px solid rgba(255, 255, 255, 0.09);
  cursor: pointer;
}

.choice-pill.selected {
  background: linear-gradient(90deg, #9c72ff 0%, #6b42e8 100%);
  border: 1px solid rgba(255, 255, 255, 0.28);
  color: #fff;
  font-weight: 600;
}

.field-wrap {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-label {
  font-size: 12px;
  color: #a09db6;
}

.price-input {
  width: 100%;
  height: 44px;
  padding: 0 14px;
  border-radius: 12px;
  border: 0.8px solid rgba(255, 255, 255, 0.14);
  background: #28293a;
  color: #f6f5fc;
  font-size: 16px;
  font-weight: 600;
  outline: none;
}

.price-msg {
  margin: 0;
  padding: 9px 12px;
  border-radius: 12px;
  background: #3a1e28;
  border: 0.8px solid rgba(255, 117, 136, 0.35);
  color: #ffcbd2;
  font-size: 12px;
}

.sheet-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 2px;
}

.save-btn {
  width: 100%;
  height: 46px;
  border-radius: 999px;
  border: 0.8px solid rgba(255, 255, 255, 0.22);
  background: linear-gradient(90deg, #9c72ff 0%, #6b42e8 100%);
  color: #fff;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
}

.save-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.close-btn {
  width: 100%;
  height: 40px;
  border-radius: 999px;
  border: 0.8px solid rgba(255, 255, 255, 0.14);
  background: #2f3144;
  color: #f6f5fc;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
}
</style>
