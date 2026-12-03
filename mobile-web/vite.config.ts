import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { buildMobileConfigXml } from './scripts/generate-mobileconfig.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const apiTarget = process.env.VITE_PROXY_API || 'http://127.0.0.1:4300';
const mediaTarget = process.env.VITE_PROXY_MEDIA || 'http://127.0.0.1:18088';
const livekitTarget = process.env.VITE_PROXY_LIVEKIT || 'http://127.0.0.1:7880';
const openimWsTarget = process.env.VITE_PROXY_OPENIM_WS || 'http://127.0.0.1:10001';
const openimApiTarget = process.env.VITE_PROXY_OPENIM_API || 'http://127.0.0.1:10002';

/**
 * 在开发和预览服务器中按当前访问域名动态返回 .mobileconfig 描述文件，方便真机局域网直测。
 */
function dynamicMobileConfigPlugin() {
  const serveConfig = (req, res, next) => {
    if (!req.url || !req.url.startsWith('/app.mobileconfig')) {
      return next();
    }
    try {
      const iconPath = path.join(__dirname, 'public', 'icons', 'icon-192.png');
      const iconBase64 = fs.readFileSync(iconPath).toString('base64');
      const requestUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      const customTarget = requestUrl.searchParams.get('url');
      const forwardedProto = req.headers['x-forwarded-proto'];
      const proto = typeof forwardedProto === 'string' ? forwardedProto.split(',')[0].trim() : 'http';
      const fallbackUrl = `${proto}://${req.headers.host || 'localhost'}/?source=webclip`;
      const xml = buildMobileConfigXml({
        targetUrl: customTarget || fallbackUrl,
        iconBase64,
      });
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/x-apple-aspen-config; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="xianchang.mobileconfig"');
      res.setHeader('Cache-Control', 'no-store');
      res.end(xml);
    } catch (error) {
      next(error);
    }
  };

  return {
    name: 'xianchang-mobileconfig-middleware',
    configureServer(server) {
      server.middlewares.use(serveConfig);
    },
    configurePreviewServer(server) {
      server.middlewares.use(serveConfig);
    },
  };
}

export default defineConfig({
  plugins: [vue(), dynamicMobileConfigPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@openim/protocol/lib/pb/sdkws/sdkws': path.resolve(__dirname, 'src/shims/openim-sdkws.ts'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api/, ''),
      },
      '/media': {
        target: mediaTarget,
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/media/, ''),
      },
      '/socket.io': {
        target: apiTarget,
        changeOrigin: true,
        ws: true,
      },
      '/livekit': {
        target: livekitTarget,
        changeOrigin: true,
        ws: true,
        rewrite: (p) => p.replace(/^\/livekit/, ''),
      },
      '/openim-ws': {
        target: openimWsTarget,
        changeOrigin: true,
        ws: true,
        rewrite: (p) => p.replace(/^\/openim-ws/, ''),
      },
      '/openim-api': {
        target: openimApiTarget,
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/openim-api/, ''),
      },
    },
  },
});
