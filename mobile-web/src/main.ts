import { createPinia } from 'pinia';
import { createApp } from 'vue';
import App from '@/App.vue';
import router from '@/router';
import { syncTokenToServiceWorker, useSessionStore } from '@/stores/session';
import '@/styles/theme.css';

const pinia = createPinia();
const app = createApp(App);

app.use(pinia);
app.use(router);
app.mount('#app');

// 注册 Service Worker 并在激活后同步当前鉴权 Token（用于 Safari 原生 HLS 鉴权）
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .then((reg) => {
        const session = useSessionStore(pinia);
        if (session.token) {
          syncTokenToServiceWorker(session.token);
        }
        reg.addEventListener('updatefound', () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'activated' && session.token) {
              syncTokenToServiceWorker(session.token);
            }
          });
        });
      })
      .catch(() => {
        // 非 HTTPS 环境下的局域网 IP 调试允许跳过 SW，走 hls.js XHR 鉴权
      });
  });
}
