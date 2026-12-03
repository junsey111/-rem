import { detectDevice, resolveHttpUrl } from './platform.mjs';

const $ = id => document.getElementById(id);
const device = detectDevice(navigator);
let selected = device.platform === 'ios' ? 'ios' : 'android';
let config = {};
let release = null;
let releaseState = 'loading';
let noticeTimer;

function setLink(element, url) {
  if (url) { element.href = url; element.removeAttribute('aria-disabled'); element.removeAttribute('tabindex'); }
  else { element.removeAttribute('href'); element.setAttribute('aria-disabled', 'true'); element.tabIndex = -1; }
}

function render() {
  document.querySelectorAll('[data-platform]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.platform === selected)));
  const ios = selected === 'ios';
  const webclip = config.iosType === 'webclip';
  $('download-title').textContent = ios ? webclip ? 'iPhone / iPad 桌面版' : 'iPhone / iPad 客户端' : 'Android 客户端';
  const iosUrl = resolveHttpUrl(config.iosUrl, location.href);
  setLink($('download-button'), ios ? iosUrl : release?.url);
  $('download-label').textContent = ios
    ? iosUrl ? webclip ? '下载 iOS 桌面入口' : config.iosDownloadLabel || '下载 iOS 版' : 'iOS 版暂未开放下载'
    : release ? '下载 Android 版' : releaseState === 'loading' ? '正在获取安装包…' : '安装包暂不可用';
  $('download-meta').textContent = ios
    ? iosUrl ? webclip ? '网页版桌面入口 · 使用 Safari 安装' : '适用于 iPhone 和 iPad' : '你仍然可以使用下方的网页版'
    : release ? `Android 8.0 及以上${release.version ? ` · v${release.version}` : ''}`
      : releaseState === 'loading' ? '正在获取最新版本…' : '暂时无法获取最新版本';
  $('download-note').textContent = ios
    ? iosUrl ? webclip ? '下载的是网页版桌面图标，非原生 iOS 安装包。' : '按页面提示完成安装，也可以直接使用网页版。' : '尚未提供 iOS 安装地址；网页版无需安装。'
    : release ? '下载后打开 APK，按系统提示完成安装。' : releaseState === 'loading'
      ? '安装前，请确认设备有足够的存储空间。' : '请重新获取，或先前往网页版。';
  $('retry-download').hidden = ios || releaseState !== 'error';
  const webUrl = resolveHttpUrl(config.webUrl, location.href);
  setLink($('web-button'), webUrl);
  $('web-note').textContent = webUrl ? ios ? '可在 Safari 中通过“分享 → 添加到主屏幕”保存入口。' : '使用浏览器登录你的现场账号。' : '网页版入口暂未开放。';
  $('install-help-copy').replaceChildren();
  const help = ios ? [
    webclip ? '请在 Safari 中下载桌面入口，再打开系统“设置 → 已下载描述文件”，核对内容为现场的网页快捷方式后完成安装。' : '网页版无需下载 APK。使用 Safari 打开后，点击“分享”，选择“添加到主屏幕”，即可保存桌面入口。',
    '桌面入口打开的是网页版，功能以网页版实际支持情况为准。',
  ] : [
    '请使用系统浏览器下载。下载完成后，在下载列表中打开 APK，并按系统提示允许本次安装。',
    '更新时保留原应用直接安装。如果提示签名不兼容，请先联系管理员确认安装包，避免卸载造成数据丢失。',
  ];
  help.forEach(text => { const p = document.createElement('p'); p.textContent = text; $('install-help-copy').append(p); });
}

async function fetchJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, { cache: 'no-store', signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally { clearTimeout(timer); }
}

async function loadRelease() {
  releaseState = 'loading'; render();
  try {
    const manifestUrl = resolveHttpUrl(config.manifestUrl, location.href);
    if (!manifestUrl) throw new Error('Missing update manifest');
    const manifest = await fetchJson(manifestUrl);
    const url = resolveHttpUrl(manifest.apkUrl, manifestUrl);
    if (!url) throw new Error('Missing APK URL');
    release = { url, version: typeof manifest.versionName === 'string' ? manifest.versionName.match(/^\d+\.\d+\.\d+/)?.[0] || manifest.versionName : '' };
    releaseState = 'ready';
  } catch { release = null; releaseState = 'error'; }
  render();
}

$('device-label').textContent = device.platform === 'ios' ? '已识别 iPhone / iPad，打开方式由你选择' : device.platform === 'android' ? '已识别 Android，已为你选择安卓版本' : '手机、平板或电脑，都有适合的打开方式';
$('browser-guide').hidden = !device.embedded;
$('browser-guide-copy').textContent = device.platform === 'ios'
  ? '点击右上角菜单，选择在 Safari 中打开，再选择下载或网页版。'
  : '点击右上角菜单，选择在浏览器中打开，再下载安装包。网页版也可以直接使用。';
document.querySelectorAll('[data-platform]').forEach(button => button.addEventListener('click', () => { selected = button.dataset.platform; render(); }));
$('retry-download').addEventListener('click', loadRelease);
$('copy-link').addEventListener('click', async () => {
  const url = location.href;
  try { await navigator.clipboard.writeText(url); $('notice').textContent = '链接已复制，请在系统浏览器中打开'; }
  catch { $('notice').textContent = `请长按地址栏复制本页链接：${url}`; }
  $('notice').hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { $('notice').hidden = true; }, 4500);
});

render();
try { config = await fetchJson(new URL('./config.json', import.meta.url)); }
catch { config = { manifestUrl: '/version.json', webUrl: '' }; }
await loadRelease();
