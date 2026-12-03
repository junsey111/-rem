// 现场 H5 Service Worker：为原生 HLS (<video>) 兜底注入媒体鉴权请求头，不缓存私密接口响应

let authToken = '';
const STATIC_CACHE = 'xianchang-shell-v1';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== STATIC_CACHE).map((key) => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (data && data.type === 'SET_AUTH_TOKEN') {
    authToken = typeof data.token === 'string' ? data.token : '';
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // 仅同源请求受保护媒体路径且无 Authorization 头时注入 Bearer Token，供老版 iOS Safari 原生 HLS/媒体标签兜底使用
  const needsAuthHeader =
    url.pathname.startsWith('/media/') ||
    /^\/api\/(moments\/|openim\/dm-videos\/|operations\/moments\/|live\/covers\/|user\/profile-covers\/)/.test(
      url.pathname,
    );

  if (
    url.origin === self.location.origin &&
    needsAuthHeader &&
    authToken &&
    !req.headers.has('Authorization')
  ) {
    const headers = new Headers(req.headers);
    headers.set('Authorization', `Bearer ${authToken}`);
    const authedRequest = new Request(req, {
      headers,
      mode: 'same-origin',
      credentials: 'same-origin',
    });
    event.respondWith(fetch(authedRequest));
  }
});
