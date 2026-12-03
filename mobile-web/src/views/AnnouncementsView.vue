<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowLeft, ChevronRight } from 'lucide-vue-next';
import { resolveApiMediaUrl } from '@/api/client';
import { platformApi } from '@/api/platform';
import { useSessionStore } from '@/stores/session';

interface RichRun {
  text?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
}

interface RichBlock {
  type?: string;
  url?: string;
  level?: number;
  align?: string;
  runs?: RichRun[];
}

interface UnifiedAnnouncement {
  key: string;
  apiId: string | null;
  title: string;
  date: string;
  coverUrl: string;
  isRead: boolean;
  paragraphs: string[];
  blocks: RichBlock[];
}

const router = useRouter();
const session = useSessionStore();

const loading = ref(true);
const notices = ref<UnifiedAnnouncement[]>([]);
const activeItem = ref<UnifiedAnnouncement | null>(null);

// Android QumiAccountScreens.kt L629-689 原文兜底内容
const COVENANT_PARAGRAPHS = [
  '为保障社区用户的良好体验，维护平台的正常秩序，根据《计算机信息网络国际联网安全保护管理办法》、《互联网信息服务管理办法》、《互联网电子公告服务管理规定》、《全国人民代表大会常务委员会关于维护互联网安全的决定》、《互联网新闻信息服务管理规定》、《文化部关于加强网络表演管理工作的通知》《关于加强网络视听节目直播服务管理有关问题的通知》等相关法律规定，以及《服务条款》和《隐私政策》等相关协议和政策，特制定本公约。',
  '官方提供视频直播服务以及围绕视频直播展开的社区化服务，旨在为用户创建公平、快乐、自由、健康的网络社区。',
  '以下条款适用于平台所有主播及用户，适用于所有直播形式。',
  '用户说明：',
  '一、凡接受《服务条款》、《用户隐私政策》和本公约并成功注册的，都是官方用户。',
  '二、用户的尊严、自由和权利受社区平等保护。',
  '三、用户的经验值和其他虚拟财产受社区保护。',
  '四、用户有依社区规则在社区内活动和发表言论的权利。',
  '五、用户的个人隐私受社区保护，社区须采取严格措施，确保用户隐私信息不被泄露。',
  '六、用户须妥善保管账号和密码；不应将账号、密码转让、出租、出借、赠与或以其他形式转移给他人使用。',
  '七、用户依社区管理规则规范产生的行为，受社区保护。用户从事违反法律法规及社区管理规则规范的行为活动将受到相应处罚。',
  '八、用户的任何权利，以不影响其他用户的相同权利为限。社区规则可以对这些限制做出具体的规定。',
  '九、禁止军人直播或利用人体缺陷或者以展示人体变异等方式招徕用户。',
  '十、未经批准，任何机构和个人不得在平台使用“电视台”“广播电台”“电台”“TV”等广播电视专有名称开展直播。',
  '十一、任何机构和个人不得通过平台对重大政治、军事、经济、社会、文化、等活动或事件进行音视频直播。',
  '十二、平台禁止讨论涉及中央领导人和亲属的违规营销信息',
  '言论规则：',
  '一、用户在社区内的言论(包括但不限于文字、图片、音频、视频)不得违反国家的法律法规。根据《互联网信息服务管理办法》，用户的言论不得含有下列内容：',
  '1）违反宪法确定的基本原则的；',
  '2）危害国家安全，泄露国家秘密，颠覆国家政权，破坏国家统一的；',
  '3）损害国家荣誉和利益的；',
  '4）煽动民族仇恨、民族歧视、破坏民族团结的；',
  '5）破坏国家宗教政策，宣扬邪教和封建迷信的；',
  '6）散布谣言，扰乱社会秩序，破坏社会稳定的；',
  '7）散布淫秽、色情、赌博、暴力、凶杀、恐怖或者教唆犯罪的，含有任何性或性暗示的；',
  '8）侮辱或者诽谤他人，侵害他人合法权益的，含有辱骂、恐吓、威胁内容的；',
  '9）煽动非法集会、结社、游行、示威、聚众扰乱社会秩序的；',
  '10）其他可能引起或已经引起不良影响的政治话题；',
  '11）非法民间组织的名义活动；',
  '12）发送骚扰、垃圾广告、恶意诋毁、诱骗信息的；',
  '13）干扰本服务正常运营和侵犯其他用户或第三方合法权益内容的信息；',
  '14）严禁通过任何方式传播毒品、展示枪支、管制刀具等；',
  '15）含有法律、行政法规禁止的其他内容的信息；',
  '二、用户的言论应符合社区规则规定，发言前应了解相关规定，不发表与社区规则相违背的言论。',
  '三、用户应遵守社区秩序和网络道德，杜绝污言秽语，杜绝刷屏、恶意连麦等影响他人正常使用的行为。',
  '四、用户应尊重他人隐私，除非危及公众利益或经当事人同意，不得公开他人姓名、住址、电话等个人资料及其他隐私信息。',
  '五、未经社区许可，禁止发布广告或其他以获取商业利益为目的的内容。',
  '六、用户在社区内发表违规言论的，社区管理人员有权删除其全部或部分言论，并视情节和危害结果，对其给予适当处罚。',
  '七、用户对自己的言论承担全部责任。',
  '社区管理：',
  '存在以上严禁行为的，平台有权视情节轻重，作出严格的处罚，包括但不限于禁言、删除信息、警告、处以7天、30天或永久封号的处理。',
  '情节内容特别严重的平台将上报公安机关进行处罚。平台用户可使用“举报”功能对违规的主播、用户进行举报。直播平台核实后会立即对违规行为进行处理。平台将采取技术审核过滤、人工主动巡查、用户投诉等方式进行集中处置。',
  '在平台开通直播功能的用户，有义务配合社区营造一个文明向上的社区生态环境，直播用户应自觉维护好直播间的气氛，引导直播间的用户合法合规参与直播间互动。',
  '本公约的效力仅限于虚拟社区内部，不得解释为可以对用户或他人的现实权利和义务产生影响。本公约的各项条款，以符合国家法律法规为基本原则，若有不一致之处，以国家的法律法规为解释准则。用户因使用社区服务产生的现实权利和义务受国家法律法规、《服务条款》、《用户隐私政策》的保护和制约。',
  '本公约解释权归官方所有。官方有义务将之不断完善并及时公示。',
  '社区其他任何规定、条例与本公约冲突时，以本公约为准。',
  '官方运营团队',
  '2025年4月',
];

const TRADING_PARAGRAPHS = [
  '现场一直以来致力于给用户提供一个绿色、健康的直播交友环境，打造一个真实直播交友平台。',
  '坚决反对任何违规交易虚拟礼物，包括但不限于如下等行为：',
  '1、以任何形式自行或诱导、撮合、帮助、教唆他人进行违规交易或赌博的行为;',
  '2、以任何形式发布、传播与违规交易或赌博相关的违法信息；',
  '3、以任何形式任何理由在平台内进行刷礼返现行为;',
  '4、其他违反法律法规及平台规则涉嫌违规交易、赌博的行为。',
  '请广大用户自觉维护平台秩序，共同创造良好社交环境！任何人不得以任何形式、手段违规交易本平台的虚拟礼物及其他权益、资产等，或利用虚拟礼物及其他利益、资产实施违法违规行为；',
  '现场将在全站范围内进一步开展打击违规交易行为的专项合规巡查行动，如发现任何用户存在相关违规行为，一经查实一律从严处罚(包括但不限于封停账号、限制相关功能、扣除收益等)或移交司法机关追究相关法律责任!',
  '官方运营团队',
  '2025年4月',
];

const DEFAULT_FALLBACK_NOTICES: UnifiedAnnouncement[] = [
  {
    key: 'fallback-covenant',
    apiId: null,
    title: '绿色直播文明公约',
    date: '2025-09-28',
    coverUrl: '/assets/qumi_announcement_covenant.png',
    isRead: true,
    paragraphs: COVENANT_PARAGRAPHS,
    blocks: [],
  },
  {
    key: 'fallback-trading',
    apiId: null,
    title: '严厉打击违规交易',
    date: '2025-09-28',
    coverUrl: '/assets/qumi_announcement_trading.png',
    isRead: true,
    paragraphs: TRADING_PARAGRAPHS,
    blocks: [],
  },
];

function defaultCoverByTitle(title: string, index: number): string {
  if (title.includes('交易') || index % 2 === 1) {
    return '/assets/qumi_announcement_trading.png';
  }
  return '/assets/qumi_announcement_covenant.png';
}

function splitParagraphs(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/** 合并用户公告接口与 CMS 配置公告内容，空时展示 Android 对齐的两条默认公约公告 */
async function loadData() {
  loading.value = true;
  try {
    const [apiRes, cmsRes] = await Promise.allSettled([
      session.token ? platformApi.announcements(session.token) : Promise.resolve([]),
      platformApi.platformContent('announcements'),
    ]);

    const merged: UnifiedAnnouncement[] = [];
    const seenTitles = new Set<string>();

    if (apiRes.status === 'fulfilled' && apiRes.value.length > 0) {
      apiRes.value.forEach((row, idx) => {
        seenTitles.add(row.title);
        const bodyText = row.content || row.summary || '';
        merged.push({
          key: `api-${row.id}`,
          apiId: row.id,
          title: row.title,
          date: String(row.createdAt || '').slice(0, 10) || '2025-09-28',
          coverUrl: defaultCoverByTitle(row.title, idx),
          isRead: Boolean(row.readAt),
          paragraphs: splitParagraphs(bodyText),
          blocks: [],
        });
      });
    }

    if (cmsRes.status === 'fulfilled') {
      const items = (cmsRes.value.value as { items?: Array<Record<string, unknown>> } | null)?.items;
      if (Array.isArray(items)) {
        items.forEach((raw, idx) => {
          if (!raw || raw.published === false) return;
          const title = String(raw.title || '').trim();
          if (!title || seenTitles.has(title)) return;
          seenTitles.add(title);
          const coverPath = String(raw.cover_path || '').trim();
          const coverUrl =
            (coverPath ? resolveApiMediaUrl(coverPath) : null) || defaultCoverByTitle(title, idx);
          const blocks = Array.isArray(raw.blocks) ? (raw.blocks as RichBlock[]) : [];
          const bodyStr = String(raw.body || '').trim();
          merged.push({
            key: `cms-${idx}-${title}`,
            apiId: null,
            title,
            date: String(raw.published_at || '').slice(0, 10) || '2025-09-28',
            coverUrl,
            isRead: true,
            paragraphs: splitParagraphs(bodyStr),
            blocks,
          });
        });
      }
    }

    notices.value = merged.length > 0 ? merged : DEFAULT_FALLBACK_NOTICES;
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '公告加载失败');
    if (notices.value.length === 0) {
      notices.value = DEFAULT_FALLBACK_NOTICES;
    }
  } finally {
    loading.value = false;
  }
}

/** 打开公告详情页并在后台标记已读 */
async function openItem(item: UnifiedAnnouncement) {
  activeItem.value = item;
  if (item.apiId && !item.isRead && session.token) {
    try {
      await platformApi.markAnnouncementRead(session.token, item.apiId);
      item.isRead = true;
    } catch {
      // 忽略单条已读标记异常
    }
  }
}

/** 全部公告标记已读 */
async function markAllRead() {
  if (!session.token) return;
  try {
    await platformApi.markAllAnnouncementsRead(session.token);
    notices.value = notices.value.map((a) => ({ ...a, isRead: true }));
    session.showToast('全部公告已读');
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '操作失败');
  }
}

function hasUnread(): boolean {
  return notices.value.some((n) => !n.isRead);
}

onMounted(() => {
  void loadData();
});
</script>

<template>
  <div class="ann-root">
    <!-- ==================== 公告详情页 (1:1 对齐 QumiAnnouncementDetailScreen) ==================== -->
    <div v-if="activeItem" class="detail-screen">
      <div class="ann-shell white">
        <header class="ann-topbar">
          <button type="button" class="top-ic-btn qumi-press" aria-label="返回" @click="activeItem = null">
            <ArrowLeft :size="22" />
          </button>
          <h1>{{ activeItem.title }}</h1>
          <span class="top-spacer" />
        </header>

        <main class="detail-scroll">
          <h2 class="detail-main-title">{{ activeItem.title }}</h2>

          <!-- CMS 富文本 blocks 渲染 -->
          <template v-if="activeItem.blocks.length > 0">
            <div v-for="(block, bIdx) in activeItem.blocks" :key="bIdx" class="rich-block">
              <img
                v-if="block.type === 'image' && block.url"
                :src="resolveApiMediaUrl(block.url) || block.url"
                alt="公告图片"
                class="rich-img"
              />
              <p
                v-else
                class="rich-p"
                :class="{
                  heading: block.type === 'heading',
                  h3: block.type === 'heading' && block.level === 3,
                }"
                :style="{ textAlign: block.align === 'center' ? 'center' : block.align === 'right' ? 'right' : 'left' }"
              >
                <span v-if="block.type === 'bullet'">• &nbsp;</span>
                <span
                  v-for="(run, rIdx) in block.runs || []"
                  :key="rIdx"
                  :style="{
                    fontWeight: block.type === 'heading' || run.bold ? 700 : 400,
                    fontStyle: run.italic ? 'italic' : 'normal',
                    textDecoration: run.underline ? 'underline' : 'none',
                  }"
                >
                  {{ run.text }}
                </span>
              </p>
            </div>
          </template>

          <!-- 普通段落正文渲染 -->
          <template v-else>
            <p v-for="(para, pIdx) in activeItem.paragraphs" :key="pIdx" class="detail-para">
              {{ para }}
            </p>
            <p v-if="activeItem.paragraphs.length === 0" class="detail-para">
              公告暂不可用，请稍后再试
            </p>
          </template>
        </main>
      </div>
    </div>

    <!-- ==================== 平台活动/公告列表页 (1:1 对齐 QumiAnnouncementListScreen) ==================== -->
    <div v-else class="list-screen">
      <div class="ann-shell gray">
        <header class="ann-topbar white-bg">
          <button type="button" class="top-ic-btn qumi-press" aria-label="返回" @click="router.back()">
            <ArrowLeft :size="22" />
          </button>
          <h1>平台活动</h1>
          <button v-if="hasUnread()" type="button" class="mark-all-btn" @click="markAllRead">
            全部已读
          </button>
          <span v-else class="top-spacer" />
        </header>

        <main class="list-scroll">
          <div v-if="loading && notices.length === 0" class="loading-box">
            正在加载平台公告…
          </div>

          <div v-else class="notices-stack">
            <div v-for="item in notices" :key="item.key" class="notice-group">
              <div class="notice-date">{{ item.date }}</div>

              <article class="notice-card qumi-press" @click="openItem(item)">
                <img :src="item.coverUrl" :alt="item.title" class="notice-cover" />
                <div class="notice-title-row">
                  <span v-if="!item.isRead" class="unread-dot" />
                  <h3>{{ item.title }}</h3>
                </div>
                <div class="notice-divider" />
                <div class="notice-more-row">
                  <span>查看详情</span>
                  <ChevronRight :size="20" class="more-chevron" />
                </div>
              </article>
            </div>
          </div>
        </main>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ann-root {
  min-height: 100dvh;
  background: #f5f5f6;
  display: flex;
  justify-content: center;
}

.list-screen,
.detail-screen {
  width: 100%;
  min-height: 100dvh;
  display: flex;
  justify-content: center;
}

.ann-shell {
  width: 100%;
  max-width: 640px;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
}

.ann-shell.gray {
  background: #f5f5f6;
}

.ann-shell.white {
  background: #ffffff;
}

.ann-topbar {
  height: 56px;
  padding: 0 4px;
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.ann-topbar.white-bg {
  background: #ffffff;
}

.top-ic-btn {
  width: 48px;
  height: 48px;
  background: transparent;
  color: var(--ink);
  display: grid;
  place-items: center;
  flex-shrink: 0;
}

.ann-topbar h1 {
  flex: 1;
  margin: 0;
  font-size: 20px;
  font-weight: 500;
  color: var(--ink);
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.top-spacer {
  width: 48px;
  flex-shrink: 0;
}

.mark-all-btn {
  padding: 6px 10px;
  background: transparent;
  color: var(--accent);
  font-size: 12px;
  font-weight: 600;
  flex-shrink: 0;
}

.list-scroll {
  flex: 1;
  padding: 0 14px 32px;
}

.loading-box {
  padding: 48px 16px;
  text-align: center;
  color: var(--muted);
  font-size: 14px;
}

.notices-stack {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.notice-date {
  padding: 18px 0;
  text-align: center;
  color: #99999d;
  font-size: 16px;
}

.notice-card {
  background: #ffffff;
  border-radius: 12px;
  padding: 12px 16px 0;
  cursor: pointer;
}

.notice-cover {
  width: 100%;
  height: 112px;
  border-radius: 9px;
  object-fit: cover;
  display: block;
}

.notice-title-row {
  padding: 14px 6px 12px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.unread-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: var(--live);
  flex-shrink: 0;
}

.notice-title-row h3 {
  margin: 0;
  font-size: 18px;
  font-weight: 400;
  color: var(--ink);
}

.notice-divider {
  height: 1px;
  background: var(--line);
}

.notice-more-row {
  height: 52px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.notice-more-row span {
  color: #b0b0b3;
  font-size: 18px;
}

.more-chevron {
  color: var(--ink);
}

/* 详情页正文样式 */
.detail-scroll {
  flex: 1;
  padding: 24px 18px 40px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.detail-main-title {
  margin: 0 0 8px;
  color: #000000;
  font-size: 25px;
  font-weight: 500;
  text-align: center;
}

.detail-para {
  margin: 0;
  color: #222222;
  font-size: 16px;
  line-height: 27px;
}

.rich-block {
  width: 100%;
}

.rich-img {
  width: 100%;
  border-radius: 9px;
  object-fit: contain;
}

.rich-p {
  margin: 0;
  color: #302a3d;
  font-size: 16px;
  line-height: 27px;
}

.rich-p.heading {
  font-size: 22px;
  line-height: 31px;
}

.rich-p.heading.h3 {
  font-size: 19px;
}
</style>
