<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Share,
  Smartphone,
} from 'lucide-vue-next';
import ScreenHeader from '@/components/ScreenHeader.vue';

const router = useRouter();

// 处理无历史栈直接访问 /install 时的安全返回路径
function goBack() {
  if (window.history.length > 1) {
    router.back();
  } else {
    void router.replace('/login');
  }
}

const userAgent = ref('');
const isStandalone = ref(false);
const currentOrigin = ref('');

onMounted(() => {
  userAgent.value = navigator.userAgent || '';
  currentOrigin.value = window.location.origin;
  const nav = navigator as Navigator & { standalone?: boolean };
  isStandalone.value =
    Boolean(nav.standalone) || window.matchMedia('(display-mode: standalone)').matches;
});

const platform = computed(() => {
  const ua = userAgent.value;
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  const isAndroid = /Android/i.test(ua);
  const isInAppWebView = /MicroMessenger|QQ\/|Weibo|DingTalk|AlipayClient/i.test(ua);
  const isSafari = isIOS && /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
  return { isIOS, isAndroid, isInAppWebView, isSafari };
});

// 描述文件下载地址：在开发/动态服务下带上当前域名确保可直连，Nginx 静态托管同样可命中 /app.mobileconfig
const mobileConfigHref = computed(() => {
  const base = import.meta.env.BASE_URL;
  if (!currentOrigin.value) return `${base}app.mobileconfig`;
  const target = `${currentOrigin.value}${base}?source=webclip`;
  return `${base}app.mobileconfig?url=${encodeURIComponent(target)}`;
});
</script>

<template>
  <div class="install-page">
    <ScreenHeader title="安装“现场”到桌面" fallback-to="/login" @back="goBack" />

    <div class="install-body qumi-container">
      <!-- 顶部应用名片：无额外外链图标缺失时可稳定回退到 /assets/qumi_logo.png -->
      <section class="app-hero qumi-card">
        <img src="/assets/qumi_logo.png" alt="现场" class="app-icon" />
        <div class="app-meta">
          <div class="app-name-row">
            <h2 class="app-name">现场 iOS 轻量版</h2>
            <span class="zero-fee-tag">免签名 · 零年费</span>
          </div>
          <p class="app-desc">
            无需企业证书或 App Store 审核，直接安装至主屏幕，打开即为独立全屏 App 体验。
          </p>
        </div>
      </section>

      <!-- 当前运行态提示 -->
      <section v-if="isStandalone" class="status-banner success">
        <CheckCircle2 :size="18" />
        <span>当前已以“主屏幕独立全屏模式”运行，无需重复安装。</span>
      </section>

      <section v-else-if="platform.isInAppWebView" class="status-banner warn">
        <AlertTriangle :size="18" />
        <div>
          <strong>检测到当前处于微信/内置浏览器</strong>
          <p class="warn-sub">请点击右上角“···”或分享按钮，选择“在 Safari 浏览器中打开”后再安装桌面图标。</p>
        </div>
      </section>

      <section v-else-if="platform.isIOS && !platform.isSafari" class="status-banner warn">
        <AlertTriangle :size="18" />
        <div>
          <strong>建议使用 iPhone 自带 Safari 浏览器</strong>
          <p class="warn-sub">系统描述文件下载和“添加到主屏幕”仅在 Safari 中受完整支持。</p>
        </div>
      </section>

      <!-- 方案一：iOS 描述文件一键安装（主推） -->
      <section class="guide-card qumi-card">
        <div class="card-head">
          <span class="recommend-badge">方案一 · 推荐</span>
          <h3 class="card-title">一键安装 iOS 桌面应用（WebClip）</h3>
        </div>
        <p class="card-desc">
          通过 Apple 官方描述文件安装桌面图标，支持全屏无浏览器地址栏运行，不掉签、无需重新签名。
        </p>

        <a :href="mobileConfigHref" class="primary-install-btn qumi-press">
          <Download :size="18" />
          <span>下载并安装桌面图标（.mobileconfig）</span>
        </a>

        <ol class="step-list">
          <li>
            <strong>第 1 步：允许下载描述文件</strong>
            <p>点击上方按钮，弹窗选择“允许”，提示“已下载描述文件”。</p>
          </li>
          <li>
            <strong>第 2 步：进入手机“设置”安装</strong>
            <p>打开 iPhone 系统“设置” App，顶部即可看到“已下载描述文件”（或进入 通用 → VPN与设备管理）。</p>
          </li>
          <li>
            <strong>第 3 步：点击右上角“安装”并确认</strong>
            <p>按提示输入锁屏密码后完成安装，返回桌面即可看到“现场”独立图标。</p>
          </li>
        </ol>
      </section>

      <!-- 方案二：Safari 原生 PWA 添加到主屏幕 -->
      <section class="guide-card qumi-card">
        <div class="card-head">
          <span class="secondary-badge">方案二 · 快捷</span>
          <h3 class="card-title">Safari 原生“添加到主屏幕”（PWA）</h3>
        </div>
        <p class="card-desc">
          若不想操作“设置”安装描述文件，也可在 Safari 中直接添加到桌面，同样支持全屏启动。
        </p>

        <ol class="step-list">
          <li>
            <strong>第 1 步：点击 Safari 底部“分享”按钮</strong>
            <p class="inline-icon-tip">
              找到底部工具栏中间的 <Share :size="15" /> 分享图标。
            </p>
          </li>
          <li>
            <strong>第 2 步：下滑找到“添加到主屏幕”</strong>
            <p>点击进入后可核对名称“现场”，点击右上角“添加”即可。</p>
          </li>
        </ol>
      </section>

      <!-- 方案三：安卓 / 直接网页入口 -->
      <section class="guide-card qumi-card">
        <div class="card-head">
          <span class="secondary-badge">网页与安卓</span>
          <h3 class="card-title">直接体验网页版或安装安卓 APK</h3>
        </div>
        <div class="bottom-actions">
          <button type="button" class="outline-btn qumi-press" @click="router.push('/discover')">
            <ExternalLink :size="16" />
            <span>先在当前浏览器使用</span>
          </button>
          <a
            v-if="platform.isAndroid"
            href="/downloads/latest.apk"
            class="outline-btn accent qumi-press"
          >
            <Smartphone :size="16" />
            <span>下载安卓版 APK</span>
          </a>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.install-page {
  min-height: 100dvh;
  background: var(--canvas);
  padding-bottom: calc(32px + var(--safe-bottom));
}

.install-body {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.app-hero {
  padding: 18px;
  display: flex;
  align-items: center;
  gap: 14px;
  background: linear-gradient(135deg, #f3eeff 0%, #ffffff 60%);
}

.app-icon {
  width: 64px;
  height: 64px;
  border-radius: 16px;
  flex-shrink: 0;
  box-shadow: 0 8px 18px rgba(112, 68, 216, 0.2);
}

.app-meta {
  min-width: 0;
  flex: 1;
}

.app-name-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.app-name {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
}

.zero-fee-tag {
  font-size: 11px;
  font-weight: 600;
  color: var(--teal);
  background: var(--teal-soft);
  padding: 2px 8px;
  border-radius: 999px;
}

.app-desc {
  margin: 6px 0 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--muted);
}

.status-banner {
  padding: 12px 14px;
  border-radius: var(--radius-card);
  display: flex;
  align-items: flex-start;
  gap: 10px;
  font-size: 13px;
  line-height: 1.5;
}

.status-banner.success {
  background: var(--teal-soft);
  color: var(--teal);
}

.status-banner.warn {
  background: var(--gold-soft);
  color: var(--gold);
}

.warn-sub {
  margin: 3px 0 0;
  font-size: 12px;
}

.guide-card {
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.card-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.recommend-badge {
  font-size: 11px;
  font-weight: 700;
  color: #ffffff;
  background: var(--accent-gradient);
  padding: 3px 9px;
  border-radius: 999px;
}

.secondary-badge {
  font-size: 11px;
  font-weight: 600;
  color: var(--accent);
  background: var(--accent-soft);
  padding: 3px 9px;
  border-radius: 999px;
}

.card-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
}

.card-desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
  color: var(--muted);
}

.primary-install-btn {
  height: 48px;
  border-radius: 14px;
  background: var(--accent-gradient);
  color: #ffffff;
  font-size: 15px;
  font-weight: 700;
  text-decoration: none;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  box-shadow: 0 10px 22px rgba(112, 68, 216, 0.25);
}

.step-list {
  margin: 2px 0 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.step-list li {
  font-size: 13px;
  color: var(--ink);
}

.step-list li p {
  margin: 3px 0 0;
  color: var(--muted);
  line-height: 1.5;
}

.inline-icon-tip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.bottom-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.outline-btn {
  flex: 1;
  min-width: 140px;
  height: 44px;
  padding: 0 14px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink);
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

.outline-btn.accent {
  border-color: var(--accent);
  color: var(--accent);
}
</style>
