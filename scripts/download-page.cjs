const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
const source = path.join(root, 'download');
const args = process.argv.slice(2);
const option = name => { const index = args.indexOf(`--${name}`); return index < 0 ? undefined : args[index + 1]; };
const output = path.resolve(option('output') || path.join(root, '.local', 'download-site'));
const serve = args.includes('--serve');
const config = JSON.parse(fs.readFileSync(path.join(source, 'config.json'), 'utf8'));
const files = ['index.html', 'styles.css', 'app.mjs', 'platform.mjs', 'assets/app-icon.png'];

async function main() {
  if (!serve && !option('output')) throw new Error('Use --serve for preview, or --output <static-site-root> to prepare deployment.');
  if (!option('web-url')) throw new Error('Set --web-url to the real H5 address; use / only when H5 is hosted at the same origin.');
  config.webUrl = option('web-url');
  config.manifestUrl = option('manifest-url') || config.manifestUrl;
  config.iosUrl = option('ios-url') || config.iosUrl;
  config.iosType = option('ios-type') || config.iosType;
  if (!['native', 'webclip'].includes(config.iosType)) throw new Error('Use --ios-type native or webclip.');
  config.iosDownloadLabel = option('ios-label') || config.iosDownloadLabel;
  for (const key of ['webUrl', 'manifestUrl', 'iosUrl']) {
    if (!config[key]) continue;
    const url = new URL(config[key], 'https://download.invalid/');
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) throw new Error(`Invalid URL: ${key}`);
  }
  const downloadDir = path.join(output, 'download');
  fs.mkdirSync(path.join(downloadDir, 'assets'), { recursive: true });
  for (const file of files) fs.copyFileSync(path.join(source, file), path.join(downloadDir, file));
  fs.writeFileSync(path.join(downloadDir, 'config.json'), `${JSON.stringify(config, null, 2)}\n`);

  if (option('apk')) {
    const versionCode = Number(option('version-code'));
    if (!Number.isSafeInteger(versionCode) || versionCode <= 0) throw new Error('Set --version-code to the APK versionCode.');
    const apk = path.resolve(option('apk'));
    const filename = `live-${versionCode}.apk`;
    const apkDir = path.join(output, 'apk');
    fs.mkdirSync(apkDir, { recursive: true });
    const destination = path.join(apkDir, filename);
    if (apk !== destination) fs.copyFileSync(apk, destination);
    const hash = crypto.createHash('sha256');
    for await (const chunk of fs.createReadStream(destination)) hash.update(chunk);
    const release = { versionCode, versionName: option('version-name') || '', apkUrl: `/apk/${filename}`, sha256: hash.digest('hex') };
    fs.writeFileSync(path.join(output, 'version.json'), `${JSON.stringify(release, null, 2)}\n`);
  }
  console.log(`Download page prepared: ${downloadDir}`);
  if (!serve) return;

  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.apk': 'application/vnd.android.package-archive' };
  const server = http.createServer((request, response) => {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    if (!['GET', 'HEAD'].includes(request.method)) { response.writeHead(405, { Allow: 'GET, HEAD' }).end(); return; }
    if (pathname === '/' || pathname === '/download') { response.writeHead(302, { Location: '/download/' }).end(); return; }
    const relative = pathname === '/download/' ? 'download/index.html' : pathname.slice(1);
    const allowed = relative === 'version.json' || [...files, 'config.json'].some(file => relative === `download/${file}`) || /^apk\/live-\d+\.apk$/.test(relative);
    if (!allowed) { response.writeHead(404).end('Not found'); return; }
    const file = path.join(output, relative);
    if (!fs.existsSync(file)) { response.writeHead(404).end('Not found'); return; }
    const headers = { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Content-Length': fs.statSync(file).size, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin' };
    if (file.endsWith('.apk')) headers['Content-Disposition'] = `attachment; filename="${path.basename(file)}"`;
    response.writeHead(200, headers);
    if (request.method === 'HEAD') response.end();
    else { const stream = fs.createReadStream(file); stream.on('error', () => response.destroy()); response.on('close', () => stream.destroy()); stream.pipe(response); }
  });
  const port = Number(option('port') || 8766);
  server.on('error', error => { console.error(error.message); process.exitCode = 1; });
  server.listen(port, '127.0.0.1', () => console.log(`Preview: http://localhost:${port}/download/`));
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
