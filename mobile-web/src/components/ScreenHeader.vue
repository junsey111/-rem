<script setup lang="ts">
import { getCurrentInstance } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowLeft, RefreshCw } from 'lucide-vue-next';

const props = withDefaults(
  defineProps<{
    title: string;
    dark?: boolean;
    showRefresh?: boolean;
    loading?: boolean;
    fallbackTo?: string;
  }>(),
  {
    dark: false,
    showRefresh: false,
    loading: false,
    fallbackTo: '',
  },
);

const emit = defineEmits<{
  back: [];
  refresh: [];
}>();

const router = useRouter();
const instance = getCurrentInstance();

// 统一返回处理：若父组件显式监听 @back 则交由父组件处理，否则按历史记录或 fallbackTo 兜底跳转
function handleBack() {
  const vnodeProps = instance?.vnode.props;
  const hasBackListener = Boolean(vnodeProps && ('onBack' in vnodeProps || 'onOnBack' in vnodeProps));
  emit('back');
  if (!hasBackListener) {
    if (window.history.length > 1) {
      router.back();
    } else if (props.fallbackTo) {
      void router.replace(props.fallbackTo);
    } else {
      void router.replace('/discover');
    }
  }
}
</script>

<template>
  <header class="screen-header" :class="{ dark }">
    <div class="header-inner qumi-container">
      <button type="button" class="icon-btn qumi-press" aria-label="返回" @click="handleBack">
        <ArrowLeft :size="22" />
      </button>
      <h1 class="header-title">{{ title }}</h1>
      <div class="header-right">
        <slot name="right">
          <button
            v-if="showRefresh"
            type="button"
            class="icon-btn qumi-press"
            aria-label="刷新"
            :disabled="loading"
            @click="emit('refresh')"
          >
            <RefreshCw :size="20" :class="{ spin: loading }" />
          </button>
          <span v-else class="spacer" />
        </slot>
      </div>
    </div>
  </header>
</template>

<style scoped>
/* 对齐 Android QumiScreenHeader：56px 高，底部 0.8px 细线，左右 44px 触控区 */
.screen-header {
  position: sticky;
  top: 0;
  z-index: 20;
  background: var(--surface);
  color: var(--ink);
  border-bottom: 0.8px solid rgba(230, 233, 239, 0.7);
  padding-top: var(--safe-top);
}

.screen-header.dark {
  background: transparent;
  color: #ffffff;
  border-bottom: none;
}

.header-inner {
  height: 56px;
  display: flex;
  align-items: center;
  padding-inline: 6px;
}

.icon-btn {
  width: 44px;
  height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
}

.header-title {
  flex: 1;
  margin: 0;
  text-align: center;
  font-size: 17px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.header-right {
  min-width: 44px;
  display: flex;
  align-items: center;
  justify-content: flex-end;
}

.spacer {
  width: 44px;
  display: inline-block;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.spin {
  animation: spin 0.9s linear infinite;
}
</style>
