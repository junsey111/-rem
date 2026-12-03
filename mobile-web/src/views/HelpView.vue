<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { ChevronDown, Flag, Headset, HelpCircle, MessageSquare, QrCode } from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import ScreenHeader from '@/components/ScreenHeader.vue';
import SupportQrDialog from '@/components/SupportQrDialog.vue';
import { useSessionStore } from '@/stores/session';

const router = useRouter();
const session = useSessionStore();

const expanded = ref<number | null>(0);
const supportBusy = ref(false);
const qrOpen = ref(false);

const faqs = [
  {
    q: '如何开启自己的直播或语音互动房？',
    a: '请先在「我的 -> 主播后台」提交主播资质申请；审核通过后即可在发现或个人服务入口点击开播，选择单人视频、多人连麦或语音聊天室模式。',
  },
  {
    q: 'iPhone 添加桌面图标后无法打开摄像头或麦克风怎么办？',
    a: 'iOS Safari 与桌面 WebClip 仅允许在 HTTPS 安全域名或 localhost 环境下调用实时音视频硬件采集设备。若您当前通过局域网 HTTP 访问，请使用平台提供的 HTTPS 地址访问后再授权相机和麦克风权限。',
  },
  {
    q: '充值记录、礼物消费和提现进度在哪里核对？',
    a: '可在「我的 -> 余额/钱包」查看金币余额与充值状态，或进入「账单明细」切换查看余额变动、收益入账、充值订单及提现记录，每一笔操作均有唯一单号核对。',
  },
  {
    q: '发起提现和退款有哪些规则？',
    a: '进入「提现 / 退款 / 主播入驻」可按平台实时配置的钻石兑换比、平台手续费基点和最低门槛精确换算人民币。若网络中断未返回结果，系统通过本地单号保护重试不重复提交。',
  },
  {
    q: '发现违规内容或恶意骚扰用户如何举报？',
    a: '点击任意用户主页或动态右上角举报入口，或在下方直接前往「投诉与违规举报」，可上传最多 8MB 凭证图片并追踪处理进度。',
  },
];

/** 连接站内官方客服账号，失败时自动弹出客服二维码兜底 */
async function openSupportChat() {
  if (!session.token || supportBusy.value) return;
  supportBusy.value = true;
  try {
    const res = await platformApi.openImSupport(session.token);
    void router.push(`/messages/chat/${encodeURIComponent(res.userId)}`);
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '官方客服账号暂不可用，请扫码联系');
    qrOpen.value = true;
  } finally {
    supportBusy.value = false;
  }
}
</script>

<template>
  <div class="help-page">
    <ScreenHeader title="常见问题/客服" @back="router.back()" />

    <main class="qumi-container help-body">
      <section class="qumi-card faq-card">
        <div v-for="(item, idx) in faqs" :key="item.q" class="faq-item">
          <button
            type="button"
            class="faq-q"
            @click="expanded = expanded === idx ? null : idx"
          >
            <HelpCircle :size="18" color="#7044D8" />
            <span>{{ item.q }}</span>
            <ChevronDown :size="17" class="chev" :class="{ open: expanded === idx }" />
          </button>
          <p v-if="expanded === idx" class="faq-a">{{ item.a }}</p>
        </div>
      </section>

      <section class="qumi-card action-card">
        <button
          type="button"
          class="primary-btn qumi-press"
          :disabled="supportBusy"
          @click="openSupportChat"
        >
          <MessageSquare :size="17" />
          <span>{{ supportBusy ? '正在连接在线客服…' : '联系在线客服' }}</span>
        </button>

        <div class="sub-actions">
          <button type="button" class="sub-btn qumi-press" @click="qrOpen = true">
            <QrCode :size="16" color="#7044D8" />
            <span>扫码联系客服微信/群</span>
          </button>
          <button type="button" class="sub-btn qumi-press" @click="router.push('/report')">
            <Flag :size="16" color="#E84B8A" />
            <span>投诉与违规举报</span>
          </button>
        </div>
      </section>

      <div class="foot-note">
        <Headset :size="14" />
        <span>人工服务与问题核实均以站内订单与流水凭证为准</span>
      </div>
    </main>

    <SupportQrDialog :open="qrOpen" kind="support" @dismiss="qrOpen = false" />
  </div>
</template>

<style scoped>
.help-page {
  min-height: 100dvh;
  background: var(--canvas);
}

.help-body {
  padding: 14px 16px 32px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.faq-card {
  border-radius: 18px;
  overflow: hidden;
}

.faq-item {
  border-bottom: 1px solid var(--line);
}

.faq-item:last-child {
  border-bottom: none;
}

.faq-q {
  width: 100%;
  padding: 15px 14px;
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
  font-size: 14px;
  font-weight: 600;
  color: var(--ink);
}

.faq-q span {
  flex: 1;
}

.chev {
  color: var(--muted);
  transition: transform 0.2s;
}

.chev.open {
  transform: rotate(180deg);
}

.faq-a {
  margin: 0;
  padding: 0 14px 14px 42px;
  font-size: 13px;
  line-height: 1.65;
  color: var(--ink-secondary);
}

.action-card {
  border-radius: 18px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.primary-btn {
  height: 46px;
  border-radius: 999px;
  background: var(--accent);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  font-size: 15px;
  font-weight: 700;
}

.sub-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.sub-btn {
  height: 42px;
  border-radius: 12px;
  background: var(--canvas);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-secondary);
}

.foot-note {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  font-size: 12px;
  color: var(--muted);
}
</style>
