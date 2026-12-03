<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ChevronRight, Gavel, ShieldAlert } from 'lucide-vue-next';
import ScreenHeader from '@/components/ScreenHeader.vue';

type DocKey = '用户协议' | '隐私协议' | '平台行为规范' | '直播开通服务协议' | '直播管理规则';

interface LegalSection {
  title: string;
  alertRedline?: boolean;
  paragraphs: string[];
}

const router = useRouter();
const selectedDoc = ref<DocKey | null>(null);

const docItems: DocKey[] = [
  '用户协议',
  '隐私协议',
  '平台行为规范',
  '直播开通服务协议',
  '直播管理规则',
];

// 与 Android QumiLegalAgreements.kt 一致的合规隐私政策章节正文
const privacySections: LegalSection[] = [
  {
    title: '第一部分 适用范围与合规原则',
    paragraphs: [
      '1.1 我们仅在提供直播互动、账户鉴权、钱包账单核实与资料展示所必需的范围内采集并加密传输您的账号信息、设备会话凭证及主动上传的素材。',
    ],
  },
  {
    title: '第二部分 我们如何收集和使用您的个人信息（按场景逐一披露）',
    paragraphs: [
      '2.1 【账号注册、登录验证与身份安全管理】当您使用账号密码注册或登录时，我们会收集您主动填写的「用户名/账号」及加密通道传输的登录凭证；切换邮箱验证码登录时收集「电子邮箱地址」与一次性验证码；申请开通主播资格、提现结算或触发安全核验时，按《网络安全法》后台实名与《反电信网络诈骗法》核验义务收集必要核验凭据。',
      '2.2 【音视频直播开播、多人连麦与 1v1 私信通话】当您发起直播、同意上麦连麦或发起 1v1 通话时，仅在经您单独授权系统相机与麦克风权限后实时采集音视频流用于端侧处理及实时传输。',
      '2.3 【房间封面、个人头像与短视频动态发布】当您主动更换封面、头像或发布视频动态时，仅读取您明确勾选的单个媒体文件上传至媒体服务器用于展示与安全审核，不扫描相册其他无关文件。',
      '2.4 【直播公屏、即时私信（OpenIM）、举报提交与工单反馈】处理与存储您主动发送的文字消息、时间、接收方标识及投诉/提现/主播申请凭证。',
      '2.5 【虚拟礼物打赏、金币钱包与消费记录审计】留存金币余额快照、礼物名称、数量、消费时间、赠与双方 ID、房间编号及防重凭证状态，确保账实准确。',
      '2.6 【软件安全稳定运行与错误排查】请求接口时产生的必要网络日志与设备运行态基础信息仅用于反外挂、故障排查与安全审计。',
    ],
  },
  {
    title: '第三部分 系统权限申请与自主管理清单',
    paragraphs: [
      '3.1 仅在对应触发场景动态请求网络、相机、麦克风与通知权限，绝不捆绑非核心权限。',
      '3.2 您可随时在设备系统设置中撤回对应授权，撤回后立即停止相关硬件采集。',
    ],
  },
  {
    title: '第四部分 本地存储与通信加密说明',
    paragraphs: [
      '4.1 客户端仅在应用私有存储中保存必要登录会话凭据及本地配置，一旦点击「退出登录」，本地会话令牌及隐私缓存立即清除。',
      '4.2 跨公网传输的用户密码、Token、私信、礼物请求及资金接口载荷均按安全策略加密校验处理。',
    ],
  },
  {
    title: '第五部分 【法律强制红线】数据共享与依法协助中国国家机关调查取证',
    alertRedline: true,
    paragraphs: [
      '5.1 【原则上禁止商业出售与非法共享】我们不会将您的个人身份资料与私密通信信息出售、交换或提供给任何无关第三方广告商或数据经纪商。',
      '5.2 【严格依法豁免征得同意之情形】依据《中华人民共和国个人信息保护法》《中华人民共和国网络安全法》《中华人民共和国反电信网络诈骗法》等中国强制性法律规定，涉及国家安全、公共安全、司法机关依法调证或发现涉嫌违法犯罪线索的，平台有权依法固定并向国家有关机关报送必要信息与电子取证数据。',
      '5.3 任何企图利用本平台技术功能从事违法犯罪活动的人员均无法对抗国家刑事侦查与司法调取，违法线索一经核实立即依法移交公安及司法机关。',
    ],
  },
  {
    title: '第六部分 安全防黑产监测与数据合规保护措施',
    alertRedline: true,
    paragraphs: [
      '6.1 平台在内容及交易链路部署全天候安全审核与风险识别机制，对违规文字、封面与异常交易模型进行自动化合规预警拦截。',
      '6.2 已建立权限分级审批、操作日志审计留痕与数据安全应急响应机制。',
    ],
  },
  {
    title: '第七部分 信息存储地点与留存期限',
    paragraphs: [
      '7.1 我们在中华人民共和国境内运营「现场」服务产生的用户信息、账单流水与合规日志均严格存储于中国境内合规数据中心。',
      '7.2 依法按《网络安全法》《电子商务法》《反洗钱法》要求的最低期限留存交易账单与安全日志，到期后依法删除或匿名化处理。',
    ],
  },
  {
    title: '第八部分 您管理个人信息的法定权利',
    paragraphs: [
      '8.1 您可在「我的」与「设置」页随时查阅、更正个人资料，删除自行发布的动态与评论，管理黑名单及通知偏好。',
      '8.2 可通过「我的 -> 设置 -> 常见问题 / 客服」申请注销账号，核验后一般不超过 15 个工作日办结（存在未了结纠纷或司法协查除外）。',
    ],
  },
  {
    title: '第九部分 未成年人个人信息特别保护',
    paragraphs: [
      '9.1 坚决不主动面向未满 18 周岁未成年人提供开播、付费打赏与商业变现服务；如监护人发现未成年人误操作充值，可通过站内客服核实处理，并可在「设置 -> 青少年模式」开启本地保护。',
    ],
  },
  {
    title: '第十部分 政策更新与联络方式',
    paragraphs: [
      '10.1 本政策版本号为 V2.4 合规正式版，最近更新并生效日期为 2026 年 11 月 15 日，受中华人民共和国大陆地区法律管辖。',
    ],
  },
];

// 用户服务协议要点章节
const termsSections: LegalSection[] = [
  {
    title: '一、服务接受与账号规范',
    paragraphs: [
      '欢迎使用「现场」移动实时音视频互动平台。使用本服务即表示您同意遵守社区规范与中国法律法规，妥善保管账号密码及绑定邮箱凭据，并对账号下所有活动承担法律责任。',
    ],
  },
  {
    title: '二、内容合规红线与禁止行为',
    alertRedline: true,
    paragraphs: [
      '严禁利用本平台传播违法违规、低俗色情、网络赌博、电信诈骗、侵权诽谤及危害未成年人身心健康的内容。一经核实，平台有权采取限流、封禁账号并固定证据移交公安司法机关处理。',
    ],
  },
  {
    title: '三、虚拟货币（金币）与打赏消费规则',
    paragraphs: [
      '平台充值所得虚拟金币仅限站内礼物打赏及互动消费使用，一经消费恕不退还；涉及异常交易或订单争议请通过「钱包 / 账单明细」唯一凭证单号联系在线客服核查。',
    ],
  },
];

const isStandalone = computed(() => {
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    Boolean(nav.standalone) ||
    window.matchMedia('(display-mode: standalone)').matches
  );
});

const swSupported = computed(() => 'serviceWorker' in navigator);

const currentSections = computed<LegalSection[] | null>(() => {
  if (selectedDoc.value === '用户协议') return termsSections;
  if (selectedDoc.value === '隐私协议') return privacySections;
  return null;
});

function handleBack() {
  if (selectedDoc.value) {
    selectedDoc.value = null;
    return;
  }
  if (window.history.length > 1) router.back();
  else void router.replace('/mine');
}
</script>

<template>
  <div class="about-page">
    <ScreenHeader :title="selectedDoc || '关于我们'" @back="handleBack" />

    <!-- 协议正文阅读视图 -->
    <main v-if="selectedDoc" class="about-body qumi-container">
      <template v-if="currentSections">
        <section class="redline-banner">
          <Gavel :size="16" color="#B51B31" class="banner-icon" />
          <div>
            <strong>严守中华人民共和国法律法规 · 绝对不许违法</strong>
            <p>使用本平台直播、动态、私信及交易功能，须严格遵守国家法律法规与合规红线。</p>
          </div>
        </section>

        <section
          v-for="sec in currentSections"
          :key="sec.title"
          class="doc-card"
          :class="{ redline: sec.alertRedline }"
        >
          <h2 class="doc-heading">
            <ShieldAlert v-if="sec.alertRedline" :size="15" />
            <span>{{ sec.title }}</span>
          </h2>
          <p v-for="(p, idx) in sec.paragraphs" :key="idx" class="doc-para">{{ p }}</p>
        </section>
      </template>

      <!-- 未配置正式文本的协议对齐 Android 「正式内容尚未发布」占位卡片 -->
      <section v-else class="qumi-card empty-doc-card">
        <strong>正式内容尚未发布</strong>
        <p>《{{ selectedDoc }}》正式文本正在由运营方校对补充中，发布后将在此页面展示。</p>
      </section>
    </main>

    <!-- 关于我们主列表视图（对齐 Android QumiAboutScreen） -->
    <main v-else class="about-body qumi-container">
      <section class="brand-header">
        <img src="/assets/qumi_about_logo.png" alt="现场" class="about-logo" />
        <h1>现场</h1>
        <p class="ver">v1.0.0 · 移动客户端</p>
      </section>

      <section class="qumi-card links-card">
        <button
          v-for="doc in docItems"
          :key="doc"
          type="button"
          class="link-row qumi-press"
          @click="selectedDoc = doc"
        >
          <span>{{ doc }}</span>
          <ChevronRight :size="17" class="arrow" />
        </button>
      </section>

      <section class="qumi-card env-card">
        <div class="env-row">
          <span>运行形态</span>
          <strong>{{ isStandalone ? '桌面独立全屏 (WebClip/PWA)' : '移动浏览器模式' }}</strong>
        </div>
        <div class="env-row">
          <span>媒体引擎</span>
          <strong>{{ swSupported ? 'Service Worker + HLS 已就绪' : '标准 HLS 播放' }}</strong>
        </div>
      </section>
    </main>
  </div>
</template>

<style scoped>
.about-page {
  min-height: 100dvh;
  background: var(--canvas);
}

.about-body {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.brand-header {
  padding: 18px 16px 6px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.about-logo {
  width: 76px;
  height: 76px;
  border-radius: 18px;
  object-fit: cover;
  margin-bottom: 10px;
  box-shadow: 0 8px 18px rgba(112, 68, 216, 0.14);
}

.brand-header h1 {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  color: var(--ink);
}

.ver {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--muted);
}

.links-card,
.env-card {
  border-radius: 18px;
  overflow: hidden;
}

.link-row {
  width: 100%;
  padding: 15px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid var(--line);
  font-size: 14px;
  font-weight: 600;
  color: var(--ink);
  text-align: left;
}

.link-row:last-child {
  border-bottom: none;
}

.arrow {
  color: var(--subtle);
}

.env-row {
  padding: 13px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  border-bottom: 1px solid var(--line);
  font-size: 13px;
}

.env-row:last-child {
  border-bottom: none;
}

.env-row span {
  color: var(--muted);
}

.env-row strong {
  color: var(--ink);
  font-size: 12px;
}

.redline-banner {
  border-radius: 14px;
  background: #fff1f3;
  border: 1px solid rgba(233, 71, 85, 0.35);
  padding: 12px 14px;
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.banner-icon {
  flex-shrink: 0;
  margin-top: 2px;
}

.redline-banner strong {
  display: block;
  font-size: 13px;
  color: #b51b31;
}

.redline-banner p {
  margin: 4px 0 0;
  font-size: 12px;
  line-height: 1.5;
  color: #5d212a;
}

.doc-card {
  border-radius: 14px;
  background: #ffffff;
  border: 1px solid var(--line);
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.doc-card.redline {
  background: #fff7f8;
  border-color: rgba(233, 71, 85, 0.28);
}

.doc-heading {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  font-weight: 700;
  color: var(--ink);
}

.doc-card.redline .doc-heading {
  color: #b51b31;
}

.doc-para {
  margin: 0;
  font-size: 13px;
  line-height: 1.7;
  color: var(--ink-secondary);
}

.empty-doc-card {
  border-radius: 18px;
  padding: 40px 20px;
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.empty-doc-card strong {
  font-size: 16px;
  color: var(--ink);
}

.empty-doc-card p {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--muted);
}
</style>
