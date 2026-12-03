<script setup lang="ts">
import { onMounted, watch } from 'vue';
import { RouterView } from 'vue-router';
import DirectCallOverlay from '@/components/DirectCallOverlay.vue';
import ToastNotice from '@/components/ToastNotice.vue';
import { useOpenImStore } from '@/services/openImService';
import { useCallStore } from '@/stores/callStore';
import { syncTokenToServiceWorker, useSessionStore } from '@/stores/session';

const session = useSessionStore();
const openim = useOpenImStore();
const callStore = useCallStore();

function syncRealtimeServices(authenticated: boolean) {
  if (authenticated) {
    syncTokenToServiceWorker(session.token);
    void openim.connect();
    callStore.startIncomingPolling();
  } else {
    void openim.disconnect();
    callStore.stopIncomingPolling();
  }
}

watch(
  () => session.isAuthenticated,
  (authed) => {
    syncRealtimeServices(authed);
  },
);

onMounted(() => {
  if (session.isAuthenticated) {
    void session.hydrateAccount();
    syncRealtimeServices(true);
  }
});
</script>

<template>
  <RouterView />
  <DirectCallOverlay />
  <ToastNotice :message="session.toastMessage" />
</template>
