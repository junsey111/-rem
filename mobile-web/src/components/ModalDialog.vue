<script setup lang="ts">
import { computed } from 'vue';

const props = withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    message?: string;
    confirmLabel?: string;
    dismissLabel?: string | null;
    cancelLabel?: string | null;
    confirmDisabled?: boolean;
    dismissEnabled?: boolean;
    destructive?: boolean;
  }>(),
  {
    message: '',
    confirmLabel: '知道了',
    dismissLabel: null,
    cancelLabel: null,
    confirmDisabled: false,
    dismissEnabled: true,
    destructive: false,
  },
);

const emit = defineEmits<{
  dismiss: [];
  confirm: [];
}>();

// 兼容 dismiss-label 与 cancel-label 两种调用属性名
const effectiveDismissLabel = computed(() => props.dismissLabel ?? props.cancelLabel);
</script>

<template>
  <Teleport to="body">
    <Transition name="dialog-fade">
      <div
        v-if="open"
        class="qumi-dialog-backdrop"
        @click.self="dismissEnabled && emit('dismiss')"
      >
        <div class="qumi-dialog-card" role="dialog" aria-modal="true">
          <h3 class="dialog-title">{{ title }}</h3>
          <p v-if="message" class="dialog-message">{{ message }}</p>
          <div class="dialog-body">
            <slot />
          </div>
          <div class="dialog-actions">
            <button
              v-if="effectiveDismissLabel"
              type="button"
              class="dialog-btn ghost qumi-press"
              :disabled="!dismissEnabled"
              @click="emit('dismiss')"
            >
              {{ effectiveDismissLabel }}
            </button>
            <button
              type="button"
              class="dialog-btn primary qumi-press"
              :class="{ destructive }"
              :disabled="confirmDisabled"
              @click="emit('confirm')"
            >
              {{ confirmLabel }}
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
/* 对齐 Android QumiDialog：最大宽 400px，外边距 24px，22px 圆角，#FDFCFF 面板 */
.qumi-dialog-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba(12, 10, 22, 0.56);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}

.qumi-dialog-card {
  width: 100%;
  max-width: 400px;
  background: var(--dialog-surface);
  border: 1px solid var(--card-border);
  border-radius: var(--radius-dialog);
  padding: 22px 22px 18px;
  box-shadow: 0 20px 50px rgba(17, 12, 34, 0.25);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.dialog-title {
  margin: 0;
  color: var(--ink);
  font-size: 18px;
  font-weight: 700;
}

.dialog-message {
  margin: 0;
  color: var(--muted);
  font-size: 14px;
  line-height: 1.55;
  white-space: pre-line;
}

.dialog-body:empty {
  display: none;
}

.dialog-actions {
  display: flex;
  gap: 10px;
  margin-top: 4px;
}

.dialog-btn {
  flex: 1;
  height: 44px;
  border-radius: 12px;
  font-size: 14px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.dialog-btn.ghost {
  border: 1px solid var(--line);
  color: var(--ink-secondary);
  background: transparent;
}

.dialog-btn.primary {
  background: var(--accent);
  color: #ffffff;
}

.dialog-btn.primary.destructive {
  background: var(--live);
}

.dialog-btn:disabled {
  opacity: 0.5;
}

.dialog-fade-enter-active,
.dialog-fade-leave-active {
  transition: opacity 0.18s ease;
}

.dialog-fade-enter-from,
.dialog-fade-leave-to {
  opacity: 0;
}
</style>
