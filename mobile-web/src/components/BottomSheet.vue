<script setup lang="ts">
import { X } from 'lucide-vue-next';

withDefaults(
  defineProps<{
    open: boolean;
    title?: string;
    subtitle?: string;
    badge?: string;
    dark?: boolean;
    dismissEnabled?: boolean;
  }>(),
  {
    title: '',
    subtitle: '',
    badge: '',
    dark: false,
    dismissEnabled: true,
  },
);

const emit = defineEmits<{
  dismiss: [];
}>();
</script>

<template>
  <Teleport to="body">
    <Transition name="sheet-slide">
      <div
        v-if="open"
        class="sheet-backdrop"
        @click.self="dismissEnabled && emit('dismiss')"
      >
        <div class="sheet-panel" :class="{ dark }" role="dialog" aria-modal="true">
          <div class="sheet-handle-row" v-if="!dark">
            <span class="sheet-handle" />
          </div>
          <div v-if="title" class="sheet-header">
            <div class="sheet-title-row">
              <span v-if="dark" class="title-accent-bar" />
              <h3 class="sheet-title">{{ title }}</h3>
              <span v-if="badge" class="sheet-badge">{{ badge }}</span>
            </div>
            <button
              type="button"
              class="sheet-close qumi-press"
              :disabled="!dismissEnabled"
              aria-label="关闭"
              @click="emit('dismiss')"
            >
              <X :size="18" />
            </button>
          </div>
          <p v-if="subtitle" class="sheet-subtitle">{{ subtitle }}</p>
          <div v-if="title" class="sheet-divider" />
          <div class="sheet-content">
            <slot />
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.sheet-backdrop {
  position: fixed;
  inset: 0;
  z-index: 900;
  background: rgba(0, 0, 0, 0.56);
  display: flex;
  align-items: flex-end;
  justify-content: center;
}

/* 对齐 Android QumiModalSheet (580dp) 与 QumiLiveSheet (600dp, #232433->#161722) */
.sheet-panel {
  width: 100%;
  max-width: 580px;
  max-height: 85dvh;
  background: var(--sheet-surface);
  color: var(--ink);
  border-radius: 24px 24px 0 0;
  border-top: 1px solid var(--card-border);
  padding: 12px 20px calc(22px + var(--safe-bottom));
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-shadow: 0 -14px 40px rgba(17, 12, 34, 0.22);
}

.sheet-panel.dark {
  max-width: 600px;
  background: linear-gradient(180deg, #232433 0%, #161722 100%);
  color: #f6f5fc;
  border-top: 1px solid rgba(255, 255, 255, 0.10);
  padding-top: 18px;
}

.sheet-handle-row {
  display: flex;
  justify-content: center;
  padding-bottom: 10px;
}

.sheet-handle {
  width: 36px;
  height: 4px;
  border-radius: 999px;
  background: var(--line);
}

.sheet-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.sheet-title-row {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
}

.title-accent-bar {
  width: 4px;
  height: 18px;
  border-radius: 999px;
  background: linear-gradient(180deg, #9c72ff 0%, #53e2c5 100%);
}

.sheet-title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
}

.sheet-badge {
  font-size: 11px;
  font-weight: 600;
  color: #f3c667;
  background: rgba(243, 198, 103, 0.16);
  border: 1px solid rgba(243, 198, 103, 0.32);
  border-radius: 999px;
  padding: 2px 9px;
}

.sheet-close {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--raised);
  color: var(--ink-secondary);
}

.dark .sheet-close {
  background: rgba(255, 255, 255, 0.09);
  border: 1px solid rgba(255, 255, 255, 0.12);
  color: #c5c2d8;
}

.sheet-subtitle {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--muted);
}

.dark .sheet-subtitle {
  color: #a09db6;
  padding-left: 13px;
}

.sheet-divider {
  height: 1px;
  margin: 12px 0;
  background: var(--line);
}

.dark .sheet-divider {
  background: rgba(255, 255, 255, 0.08);
}

.sheet-content {
  overflow-y: auto;
  flex: 1;
}

.sheet-slide-enter-active,
.sheet-slide-leave-active {
  transition: opacity 0.2s ease;
}

.sheet-slide-enter-active .sheet-panel,
.sheet-slide-leave-active .sheet-panel {
  transition: transform 0.22s ease;
}

.sheet-slide-enter-from,
.sheet-slide-leave-to {
  opacity: 0;
}

.sheet-slide-enter-from .sheet-panel,
.sheet-slide-leave-to .sheet-panel {
  transform: translateY(100%);
}
</style>
