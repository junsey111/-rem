<script setup lang="ts">
import { CheckCircle2 } from 'lucide-vue-next';

defineProps<{
  message: string | null;
}>();
</script>

<template>
  <Transition name="qumi-toast">
    <div v-if="message" class="qumi-toast-wrap" role="status" aria-live="polite">
      <div class="qumi-toast-pill">
        <CheckCircle2 :size="16" color="#8C63F6" />
        <span>{{ message }}</span>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.qumi-toast-wrap {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  padding: 24px;
}

.qumi-toast-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  border-radius: 999px;
  background: rgba(28, 25, 42, 0.92);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.14);
  color: #ffffff;
  font-size: 13px;
  font-weight: 500;
  box-shadow: 0 10px 28px rgba(17, 12, 32, 0.35);
}

.qumi-toast-enter-active,
.qumi-toast-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.qumi-toast-enter-from,
.qumi-toast-leave-to {
  opacity: 0;
  transform: scale(0.92);
}
</style>
