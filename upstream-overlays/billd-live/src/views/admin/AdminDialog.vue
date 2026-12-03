<template>
  <Teleport to="body">
    <div class="admin-dialog-backdrop" @mousedown.self="emit('close')">
      <section
        class="admin-dialog"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="titleId"
        @keydown.esc="emit('close')"
      >
        <header class="admin-dialog-header">
          <h2 :id="titleId">{{ title }}</h2>
          <button
            type="button"
            class="admin-dialog-close"
            aria-label="关闭弹窗"
            title="关闭"
            @click="emit('close')"
          >
            <span aria-hidden="true">&times;</span>
          </button>
        </header>
        <div class="admin-dialog-body">
          <slot />
        </div>
        <footer v-if="$slots.footer" class="admin-dialog-footer">
          <slot name="footer" />
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<script lang="ts" setup>
import { onBeforeUnmount, onMounted } from 'vue';

defineProps<{ title: string }>();
const emit = defineEmits<{ close: [] }>();
const titleId = `admin-dialog-title-${Math.random().toString(36).slice(2)}`;

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close');
}

onMounted(() => window.addEventListener('keydown', handleKeydown));
onBeforeUnmount(() => window.removeEventListener('keydown', handleKeydown));
</script>

<style scoped>
.admin-dialog-backdrop {
  position: fixed;
  z-index: 100;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(20, 27, 39, .52);
}

.admin-dialog {
  width: min(680px, 100%);
  max-height: min(760px, calc(100vh - 48px));
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: #fff;
  color: #1f2d3d;
  border: 1px solid #d9e2ec;
  border-radius: 14px;
  box-shadow: 0 24px 70px rgba(18, 30, 48, .24);
}

.admin-dialog-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 20px 24px 16px;
  border-bottom: 1px solid #edf1f5;
}

.admin-dialog-header h2 {
  margin: 0;
  font-size: 20px;
  line-height: 1.25;
}

.admin-dialog-close {
  width: 40px;
  height: 40px;
  display: grid;
  place-items: center;
  flex: 0 0 40px;
  padding: 0;
  border: 1px solid #d9e2ec;
  border-radius: 8px;
  background: #fff;
  color: #5b6b7e;
  font-size: 24px;
  line-height: 1;
  cursor: pointer;
}

.admin-dialog-close:hover {
  background: #f4f7fa;
  color: #1f2d3d;
}

.admin-dialog-body {
  min-height: 0;
  overflow: auto;
  padding: 22px 24px 24px;
}

.admin-dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 16px 24px 20px;
  border-top: 1px solid #edf1f5;
}

@media (max-width: 680px) {
  .admin-dialog-backdrop {
    align-items: end;
    padding: 12px;
  }

  .admin-dialog {
    max-height: calc(100vh - 24px);
    border-radius: 14px 14px 10px 10px;
  }

  .admin-dialog-header,
  .admin-dialog-body,
  .admin-dialog-footer {
    padding-left: 18px;
    padding-right: 18px;
  }
}
</style>
