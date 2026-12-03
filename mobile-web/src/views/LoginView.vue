<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Check, Eye, EyeOff, Gavel, Shield, Smartphone, X } from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import ModalDialog from '@/components/ModalDialog.vue';
import { useSessionStore } from '@/stores/session';

const router = useRouter();
const route = useRoute();
const session = useSessionStore();

const mode = ref<'login' | 'register'>('login');
const loginMethod = ref<'password' | 'email'>('password');

const username = ref('');
const password = ref('');
const showPassword = ref(false);
const email = ref('');
const emailCode = ref('');
const agreed = ref(false);

const busy = ref(false);
const codeBusy = ref(false);
const cooldown = ref(0);
const errorText = ref<string | null>(null);
const legalDoc = ref<'user' | 'privacy' | null>(null);
// 未勾选协议时点击主按钮弹出的协议提醒弹窗（对齐 QumiLogin.kt:283）
const showAgreementReminder = ref(false);

let cooldownTimer: number | null = null;

onBeforeUnmount(() => {
  if (cooldownTimer !== null) window.clearInterval(cooldownTimer);
});

const canSendCode = computed(() => {
  const target = email.value.trim();
  return !busy.value && !codeBusy.value && cooldown.value === 0 && target.includes('@');
});

const canSubmit = computed(() => {
  if (busy.value) return false;
  if (mode.value === 'login') {
    if (loginMethod.value === 'password') {
      return username.value.trim().length > 0 && password.value.length > 0;
    }
    return email.value.trim().includes('@') && /^\d{6}$/.test(emailCode.value);
  }
  return (
    username.value.trim().length > 0 &&
    password.value.length > 0 &&
    email.value.trim().includes('@') &&
    /^\d{6}$/.test(emailCode.value)
  );
});

function startCooldown() {
  cooldown.value = 60;
  if (cooldownTimer !== null) window.clearInterval(cooldownTimer);
  cooldownTimer = window.setInterval(() => {
    cooldown.value--;
    if (cooldown.value <= 0 && cooldownTimer !== null) {
      window.clearInterval(cooldownTimer);
      cooldownTimer = null;
    }
  }, 1000);
}

async function handleSendCode() {
  if (!canSendCode.value) return;
  codeBusy.value = true;
  errorText.value = null;
  try {
    const purpose = mode.value === 'register' ? 'register' : 'login';
    await platformApi.sendEmailCode(email.value, purpose);
    startCooldown();
    session.showToast('验证码已发送，请查收邮箱');
  } catch (err) {
    errorText.value = err instanceof Error ? err.message : '验证码发送失败';
  } finally {
    codeBusy.value = false;
  }
}

async function handleSubmit() {
  errorText.value = null;
  if (!agreed.value) {
    showAgreementReminder.value = true;
    return;
  }
  busy.value = true;
  try {
    let nextSession;
    if (mode.value === 'login') {
      nextSession =
        loginMethod.value === 'password'
          ? await platformApi.login(username.value, password.value)
          : await platformApi.emailLogin(email.value, emailCode.value);
    } else {
      nextSession = await platformApi.registerAndLogin(
        username.value,
        password.value,
        email.value,
        emailCode.value,
      );
    }
    session.setSession(nextSession);
    void session.hydrateAccount();
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/discover';
    await router.replace(redirect);
  } catch (err) {
    errorText.value = err instanceof Error ? err.message : '请求失败，请检查账号或验证码';
  } finally {
    busy.value = false;
  }
}

interface LegalSection {
  title: string;
  alertRedline?: boolean;
  paragraphs: string[];
}

interface LegalDocument {
  title: string;
  version: string;
  updatedAt: string;
  summaryBanner: string;
  sections: LegalSection[];
}

// 完整法律合规协议文本仓库（1:1 对应 Android QumiLegalAgreements.kt）
const USER_AGREEMENT: LegalDocument = {
  title: '现场用户服务协议',
  version: 'V2.4 合规正式版',
  updatedAt: '2026年11月15日',
  summaryBanner:
    '【核心法律红线特别提示】欢迎使用「现场」音视频直播与社交互动平台。凡注册、登录、浏览、发布动态、开播、连麦、PK、发言、私信、打赏或使用本平台任何功能者，必须无条件严格遵守《中华人民共和国宪法》《中华人民共和国民法典》《中华人民共和国刑法》《中华人民共和国治安管理处罚法》《中华人民共和国网络安全法》《中华人民共和国数据安全法》《中华人民共和国反电信网络诈骗法》《互联网信息服务管理办法》《互联网直播服务管理规定》《网络信息内容生态治理规定》等中华人民共和国全部现行有效法律法规及监管规定。平台对任何违法、犯罪、规避监管、破坏社会秩序或损害国家、集体及他人合法权益的行为实行绝对零容忍：一经发现，立即采取断流、禁言、清退、冻结涉案资产、永久封禁账号及设备等处置措施，并在第一时间固定电子证据向中华人民共和国公安机关、网信、广电及司法机关报案与移交，依法追究民事赔偿、行政处罚及刑事责任！',
  sections: [
    {
      title: '第一章 总则、适用范围与法律优先原则',
      paragraphs: [
        '1.1 本协议全称为《现场用户服务协议》（以下简称「本协议」），是您（以下简称「用户」或「您」）与「现场」软件及配套服务运营方（以下简称「平台方」或「我们」）就下载、安装、注册、登录、访问、浏览、发布内容、发起或观看直播、音视频连麦、PK 对战、即时通讯、虚拟礼物赠送及钱包结算等全部服务所订立的具有完全法律约束力的书面合同。',
        '1.2 本协议所称「现场」平台服务，包括但不限于「现场」Android 客户端应用程序、配套服务端接口、音视频推拉流与实时互动房间（RTMP / HLS / LiveKit）、即时通讯链路（OpenIM）、系统公告、举报与申诉渠道，以及未来随版本迭代新增或调整的各项软件功能。',
        '1.3 【审慎阅读与勾选确认】在您点击「同意并继续」、勾选登录页「已阅读并同意用户协议和隐私协议」或实际使用本平台任一功能之前，您应当逐章、逐条认真阅读并充分理解本协议全部内容，特别是以加粗、警示标识或单独成章形式列明的免除或限制责任条款、账号安全规范、虚拟财产及结算规则、中华人民共和国法律法规强制性禁止条款以及违约与违法追责条款。',
        '1.4 【未成年人禁用与限制原则】依据《中华人民共和国未成年人保护法》《未成年人网络保护条例》及国家广播电视总局关于规范网络直播打赏的相关文件要求，未满十八周岁的未成年人禁止在本平台发起直播、接受打赏、进行充值消费或开通任何主播商业权限。若您未满十八周岁，必须在您的父母或其他法定监护人陪同并充分阅读本协议及《现场隐私保护政策》后，由监护人代为确认或明确禁止使用受限服务；任何伪造年龄、借用成年人身份或绕过青少年保护机制的行为均属严重违约，一经核实平台有权立即终止服务并配合监护人及监管部门依法处理。',
        '1.5 【中华人民共和国法律最高效力原则】本协议的订立、履行、解释、变更与争议解决均无条件适用中华人民共和国大陆地区法律法规（不包含冲突法规则）。无论本协议任何条款表述如何，均不得被解释为授权、默许或容忍任何违反中国法律的行为；本协议内容与现行及后续颁布的中国强制性法律、行政法规、司法解释、部门规章及行业监管规定发生冲突的，无条件以中国法律法规为准，用户不得以「不知情」「平台规则未逐一列举」或「境外习惯」为由抗辩免责。',
      ],
    },
    {
      title: '第二章 账号注册、实名核验与账号安全管理义务',
      paragraphs: [
        '2.1 【真实合法的注册主体资格】您确认在完成账号注册、登录及后续身份核验时，具备与所实施民事法律行为相适应的完全民事权利能力和完全民事行为能力；如为法人或其他组织申请商业或机构账号的，应依法完成登记存续并在中国境内合法经营。不具备上述资格而擅自使用服务所产生的一切民事责任、行政责任及经济损失，均由您本人及您的法定监护人或实际控制人自行承担。',
        '2.2 【后台实名与信息真实原则】根据《中华人民共和国网络安全法》第二十四条、《互联网用户账号信息管理规定》及《互联网直播服务管理规定》第十二条之规定，本平台严格实行「后台实名、前台自愿」原则。您在注册账号、绑定邮箱或申请开通主播直播、连麦、资金结算及提现权限时，应当配合提供真实、准确、完整、有效的身份信息、电子邮箱、银行账户或实名核验材料，不得使用虚假身份、他人证件、虚假邮箱、临时一次性接码渠道、恶意注册脚本或黑灰产账号池进行批量注册、养号或规避封禁。',
        '2.3 【账号名称、头像与简介合规要求】您的用户名、昵称、头像、房间标题、欢迎语、直播间公告及个人主页简介等信息必须遵守《互联网用户账号信息管理规定》，严禁出现以下情形：\n（一）违反宪法及法律法规的政治有害、违禁或极端标识；\n（二）假冒、仿冒、捏造党政军机关、企事业单位、官方新闻媒体、人民团体、社会组织或知名公众人物的名称、徽标、简称、职业身份及关联关系；\n（三）恶意蹭取国家重大活动、突发事件、灾难事故或英烈人物热点进行引流营销；\n（四）含有淫秽色情、低俗暗示、赌博暗语、电信诈骗话术、违禁药品、私下引流联系方式（含变体微信号、QQ号、群二维码、外部涉诈短链等）；\n（五）使用虚假「官方」「客服」「管理员」「巡查员」「公检法」「审核员」等足以误导其他用户信任的称谓。',
        '2.4 【严格禁止账号出租、出借、买卖与非法流转】账号使用权仅限初始实名注册主体本人专有。严禁以任何形式将账号、密码、登录令牌（Token）或绑定身份有偿或无偿转让、出售、出租、出借、抵押、共享或交由他人代播、代充、代打。因违法出租、出借或出售账号导致他人利用该账号实施电信网络诈骗、洗钱、涉黄涉赌、发布违法信息等违法犯罪活动的，原注册及实名主体需依法与实际行为人承担连带法律责任，平台有权一并永久封禁相关实名与设备，并移交公安机关依法惩处。',
        '2.5 【凭证保管与异常挂失义务】您应妥善保管账号密码及绑定邮箱验证码，使用具备足够强度的独立密码并定期更新。任何通过您的正确登录凭证、邮箱验证码或已认证设备发起的操作行为，均视为您的真实意思表示并由您承担相应法律效果；如发现账号被盗、密码泄露、异地异常登录或出现非本人授权的充值、打赏、发言、推流，应立即通过站内客服或官方反馈通道提交核查申请并修改凭证，必要时第一时间向属地公安机关报案。',
      ],
    },
    {
      title: '第三章 【严守底线】绝对禁止违反中华人民共和国法律法规（不许违法总纲）',
      alertRedline: true,
      paragraphs: [
        '3.1 【核心禁令：严禁任何违法行为】本平台立足合法合规、健康清朗的网络视听环境，郑重声明并反复强调：任何用户及主播在使用「现场」平台的全部时间与全部功能场景内，一律不许违法！严禁任何直接或间接违反《中华人民共和国宪法》《中华人民共和国刑法》《中华人民共和国治安管理处罚法》《中华人民共和国网络安全法》《中华人民共和国反电信网络诈骗法》《中华人民共和国保守国家秘密法》《中华人民共和国反恐怖主义法》《中华人民共和国英雄烈士保护法》《互联网信息服务管理办法》及中国其他一切现行法律法规的行为！',
        '3.2 【绝对禁止制作、复制、发布、传播、推流下列违法信息】依据《互联网信息服务管理办法》第十五条、《网络信息内容生态治理规定》第六条及文化广电监管要求，任何直播画面、语音对谈、连麦音频、房间标题与公告、公屏弹幕、私信消息、1v1 通话、短片动态、评论回复及头像封面中，绝对禁止含有以下内容：\n（一）反对宪法所确定的基本原则，否定中国特色社会主义制度的；\n（二）危害国家安全，泄露国家秘密，颠覆国家政权，破坏国家统一、主权和领土完整的；\n（三）损害国家荣誉和利益，恶意歪曲党史、国史、军史及历史定论，侮辱、诽谤、否定英雄烈士事迹与精神的；\n（四）宣扬恐怖主义、极端主义或者煽动实施恐怖活动、极端活动的；\n（五）煽动民族仇恨、民族歧视，破坏民族团结，侮辱少数民族风俗习惯的；\n（六）破坏国家宗教政策，宣扬邪教、非法宗教组织、有害气功及封建迷信的；\n（七）编造、故意传播虚假险情、疫情、灾情、警情及其他虚假信息，扰乱经济秩序和社会秩序、破坏社会稳定的；\n（八）散布淫秽、色情、低俗、暴露隐私部位、性暗示动作、挑逗性声音、涉黄招嫖及性交易信息的；\n（九）散布赌博、博彩、六合彩、外围盘口、暴力、凶杀、自残自杀、恐怖、血腥画面或者教唆他人犯罪、传授犯罪方法的；\n（十）侮辱或者诽谤他人，泄露他人隐私信息，发动「人肉搜索」「网暴开盒」，侵害他人名誉权、肖像权、隐私权、荣誉权或个人信息权益的；\n（十一）煽动、组织、串联非法集会、结社、游行、示威或聚众扰乱公共场所与社会秩序的；\n（十二）以非法民间组织、非法社团名义开展宣传、募捐、发展成员或线下聚集活动的；\n（十三）未经主管部门依法审批，擅自制作或传播时政类视听新闻节目、对重大政治军事经济事件进行违规直播或评论的；\n（十四）展示、炫耀、销售或推广毒品及吸毒工具、制毒原料、管制刀具、枪支弹药、仿真枪、弩具、剧毒化学品及易燃易爆危险品的；\n（十五）含有中华人民共和国法律、行政法规、规章或监管部门规范性文件禁止的其他任何内容的。',
        '3.3 【严禁以暗语、谐音、切屏、变装或第三方引导方式规避监管】任何试图通过谐音字、拼音缩写、符号分隔、手势暗号、屏幕角落二维码、背景挂牌微信号、短时闪现违法画面、故意压低声音、切换小窗或诱导转移至境外通讯工具等方式规避内容审核机制实施违法违规行为的，一经识别，视同直接严重违法，从严顶格处罚并固定完整录屏、信令及后台关联日志报送公安及监管机关。',
        '3.4 【主动守法与抵制举报义务】每位用户均有义务自觉抵制违法信息与违法活动。如您在浏览、观看或互动中发现任何违法犯罪线索（包括但不限于涉诈、涉赌、涉黄、涉毒、涉暴恐、涉侵害未成年人线索），请立即停止参与并使用平台「举报」功能保留证据提交审核，切勿围观起哄、二次传播或盲从参与，否则可能因帮助传播违法有害信息或共同侵权而依法承担相应责任。',
      ],
    },
    {
      title: '第四章 【严厉打击】禁止利用平台从事刑事犯罪与黑灰产违法活动细则',
      alertRedline: true,
      paragraphs: [
        '4.1 【绝对禁止电信网络诈骗及其关联黑灰产】严禁任何个人或团伙利用本平台直播间、私信、1v1 通话、语音房或动态评论实施或协助实施下列诈骗行为：\n（一）冒充党政军机关、公安机关、检察院、法院、海关、税务、市场监管、银行及通信运营商等公职人员或客服实施恐吓、调查、「安全账户转账」类诈骗；\n（二）以情感交友、婚恋相亲、「杀猪盘」、伪装高富帅/白富美、虚假承诺见面或建立男女朋友关系为诱饵，骗取他人充值打赏、大额送礼、私下转账或购买高价礼品；\n（三）发布虚假兼职刷单、点赞返利、高薪日结、虚假网络贷款、征信修复、考试保过、伪造证件公章印章等诈骗及非法服务信息；\n（四）在直播或私信中推销虚假区块链、虚拟货币、空气币、非法外汇期货、非法股票荐股、博彩内幕及保本高息金融理财；\n（五）明知他人利用信息网络实施诈骗或其他犯罪，仍为其提供互联网接入、账户出租、推流协助、刷单引流、洗钱分账、技术开发等《反电信网络诈骗法》严禁的帮助行为。',
        '4.2 【绝对禁止网络赌博、开设赌场及变相博彩活动】严禁以任何名义在平台内组织、参与或推广赌博：\n（一）严禁借助直播间送礼物猜大小、猜单双、押注点数、转盘开箱返现金、实物回兑现金、PK 输赢兑现赌资等形式开设变相赌场；\n（二）严禁在直播画面、语音、弹幕或个人简介中投放境外赌博网站域名、App 下载链接、邀请码、代理招募广告及地下彩「预测」信息；\n（三）严禁主播或观众之间事先约定「刷礼返现」「打赏抽成折现返款」「线下盘口结算」；一经核实，直接冻结钱包全部异常额度、永久封禁涉案账户并依法报公安机关按赌博/开设赌场罪线索移交。',
        '4.3 【绝对禁止洗钱、非法资金结算与非法金融活动】严禁利用本平台充值、送礼、收益结算、退款或提现流程实施资金违法流转：\n（一）严禁将非法集资、网络传销、盗刷银行卡、黑灰产赃款通过购买金币、互刷礼物或代充方式洗白套现；\n（二）严禁使用非本人合法资金、他人盗窃所得银行账户或电信诈骗受害人资金在平台内进行充值；\n（三）严禁开展未经中国人民银行、国家金融监督管理总局及中国证监会批准的非法吸储、非法放贷、「套路贷」、高利转贷或非法证券期货推介活动。',
        '4.4 【绝对禁止侵害公民隐私、网络暴力与敲诈勒索】严禁以直播「情感调解」「曝光黑料」为名偷拍偷录他人私密活动、威胁散布他人私密影像资料或隐私信息进行敲诈勒索（「裸聊敲诈」等）；严禁未经合法授权公开他人身份证号码、住址、电话、工作单位、家庭成员及行踪轨迹信息，或煽动粉丝群体前往他人私信、评论区或现实场所进行辱骂、恐吓、骚扰、诽谤。',
        '4.5 【绝对禁止侵入破坏计算机信息系统与制售外挂作弊】严禁对本平台服务器、CDN、RTMP 推流节点、LiveKit 信令服务器、OpenIM 通信网关、客户端安装包及前后端接口实施：\n（一）未经授权的端口扫描、漏洞探测、SQL 注入、DDoS / CC 拒绝服务攻击或恶意消耗服务器带宽与连接资源；\n（二）对 APK 进行反编译、篡改签名、注入钩子（Hook）、绕过本地安全校验或私自架设盗版分流服务；\n（三）使用自动化机器人脚本、外挂抢房/抢榜/抢麦工具、虚假人气注水软件、模拟器集群刷单刷赞刷礼物；\n（四）恶意窃取、爬取平台数据、用户资料、主播音视频流及礼物资源。依据《中华人民共和国刑法》第二百八十五条、第二百八十六条，情节严重者构成破坏计算机信息系统罪或提供侵入、非法控制计算机信息系统程序罪，平台必将固定服务端访问审计日志报案追刑责。',
      ],
    },
    {
      title: '第五章 直播开播、连麦互动与 PK 对战专项行为规范',
      paragraphs: [
        '5.1 【主播开播准入与全程主体责任】任何在「现场」平台选择「单人间」「多人间」或「语音房」发起开播的用户，均作为该直播间第一安全责任人，应对直播间内由自己呈现的音视频画面、语音言论、房间背景、封面图、标题、欢迎语、公告内容及连麦交互全程承担直接法律责任。',
        '5.2 【特种身份、着装与表演禁忌】根据国家网信办、文旅部、广电总局相关规章及社区管理规定：\n（一）现役军人、人民警察或着制式军警服、国家执法机关制服、特定国家机关工作标志人员，严禁未经组织书面审批开展网络直播，严禁任何人穿戴高仿制式军警制服冒充国家公职人员进行直播、连麦或 PK；\n（二）未经主管部门书面批准，任何机构及个人不得在房间名称、昵称、封面或公告中使用「电视台」「广播电台」「电台」「TV」「融媒体中心」等广播电视专有名称；\n（三）严禁以自残自虐、展示人体畸形或人体变异、虐待动物、危险高空/极限飙车挑衅、涉火涉毒整蛊等极端低俗猎奇方式博取流量与打赏；\n（四）严禁主播衣着暴露、故意作出擦边挑逗姿态、大尺度特写敏感部位、模拟不雅声音或诱导观众进入私密付费「福利群」。',
        '5.3 【连麦互动管理与实时熔断义务】主播使用「连麦管理」功能批准观众或嘉宾连线后，应密切关注连麦对象发言及画面状态。一旦连麦方出现发表违法反动言论、裸露身体、播放涉黄涉暴音频、进行涉诈引流广告或辱骂他人等违规情形，主播必须立即在第一时间执行踢下麦位/断开连麦并举报；因主播放任、包庇、合谋导致违法内容持续播出的，主播与涉事连麦用户将一并从重连带追责。',
        '5.4 【PK 对战与榜单竞争规范】主播发起或接受「邀请 PK」时：\n（一）双方应文明互动、凭才艺交流，严禁开展低俗恶俗惩罚（如自我抽打、吞食异物、侮辱人格尊严、暴露私密部位、骚扰路人或损坏公私财物等）；\n（二）严禁编造虚假人设「卖惨骗礼物」「团队演戏剧本诈骗」、言语羞辱打赏金额较低的观众或胁迫未成年人倾囊刷礼；\n（三）严禁联合外挂、黑产账号刷分或以返现补贴诱导「互刷保级」，破坏公平竞技生态。',
        '5.5 【收费观看房间与试看权益规则】部分合规主播房或特定内容可能依据平台配置采取门票金币付费观看及有限秒数试看机制。付费解锁仅限当前直播场次当前账号实时观看权限，不得以录屏软件、推拉流抓包工具录制后在站外收费贩卖或非法传播。',
      ],
    },
    {
      title: '第六章 视频动态、公屏弹幕、私信与 1v1 音视频通话规则',
      paragraphs: [
        '6.1 【视频动态发布与内容权属承诺】您在「发布视频」或发布图文动态时，应保证所上传视频、音频、配乐、图片封面及文案不侵犯任何第三方著作权、邻接权、商标权、肖像权、隐私权及名誉权；不得搬运、剪辑、洗稿他人原创作品冒充原创，严禁上传盗录院线电影、版权体育赛事直播流或含有涉黄、涉暴、涉政违法片段的视听内容。',
        '6.2 【直播公屏发言规范】您在直播间通过「说点什么」向公屏发送互动文字时，必须恪守中国法律与公序良俗：严禁刷屏霸屏、发布广告招嫖微信号/外链、恶意带节奏引战、散播虚假中奖/返利钓鱼信息、或使用侮辱性词汇对主播及其他观众进行人身攻击。',
        '6.3 【即时私信（OpenIM）与 1v1 音视频通话安全底线】平台提供的好友私信及 1v1 语音/视频通话通道仅用于合法正当的个人社交与沟通：\n（一）严禁通过私信群发垃圾营销短信、涉黄图片视频、涉诈钓鱼链接、木马病毒安装包；\n（二）严禁在 1v1 视频通话中进行淫秽表演、索要或出售色情照片视频，或秘密录制他人裸露影像后实施敲诈勒索（「裸聊敲诈」属严重刑事犯罪，平台发现线索将直报公安机关）；\n（三）严禁通过私信以承诺线下见面、谈恋爱、交易微信号或绕过平台私下大额转账为名索取钱财。凡平台「现场小秘书」及系统公告反复提示的风险行为，因用户自身轻信私下转账造成的全部财产损失，由用户自行向不法分子追索并及时报案。',
        '6.4 【通讯辅助核验权限】为保障公屏、私信及 1v1 互动安全与监管落实，平台依法建立全链条关键词、特征识别与涉诈预警阻断系统；对命中高危违法/涉诈规则的会话或呼叫，平台有权即时拦截下发、冻结会话功能并弹窗提示风险。',
      ],
    },
    {
      title: '第七章 虚拟金币、礼物打赏、钱包充值与结算规则',
      paragraphs: [
        '7.1 【虚拟道具性质与非货币声明】「金币」及平台展示的各类「礼物」道具均属于基于「现场」平台特定数字娱乐场景的在线消耗型虚拟服务权益凭证，不具备人民币或其他国家法定货币的流通属性、不具备证券或投资品属性，不可反向兑换为平台外非合法授权流通物，亦禁止在用户之间私下折价买卖或用于债务清偿、赌资结算。',
        '7.2 【合法充值与自主消费原则】用户应在充分了解自身经济承受能力的基础上理性消费，严禁借贷打赏、挪用公款打赏或使用他人银行卡/微信/支付宝盗刷充值。平台目前仅认可通过官方明确公布并核验的合规充值及入账途径获得的金币权益；任何第三方「低价代充」「黑卡代充」「刷礼物退全款」「刷单返利」均为欺诈或洗钱黑产，平台一经发现立即扣减非法额度、封停涉事账号并追究责任。',
        '7.3 【赠送即消耗与不可随意撤销原则】一旦您在直播间确认点击送出虚拟礼物，对应数量金币即刻扣减，系统即触发直播间礼物特效展示、榜单记录及对应互动积分，视为您已完成对应虚拟娱乐服务消费，除法律法规另有强制规定或确属平台系统重复扣费故障外，不支持单方以「后悔」「未获期望回应」为由要求任意撤销或无故退款。',
        '7.4 【主播收益结算与依法纳税义务】符合平台准入及实名认证要求的主播，在遵守全部中国法律法规及平台规则的前提下，可按平台公布的比例及账期申请收益核对与合规结算提现。主播应严格遵守《中华人民共和国个人所得税法》等税法规定，配合平台依法履行代扣代缴义务或自行如实申报缴纳全部应纳税款，严禁通过拆单分账、借用他人账户收款等方式偷逃税款。',
        '7.5 【涉案涉违资金止付与司法划扣协助】如平台发现或经公安/司法机关协查确认某一充值、打赏或提现流水涉嫌电信诈骗赃款、盗刷资金、网络赌博资金或洗钱犯罪所得，或主播严重违反本协议第三章/第四章违法红线的，平台有权立即暂时冻结或永久终止对应钱包额度与待结算收益，全力配合法院、检察院或公安机关依法冻结、扣划或原路退赔受害人，用户及主播无权就此主张违约赔偿。',
        '7.6 【未成年人及无民事行为能力人充值退费特别程序】如确系未满十八周岁未成年人未经法定监护人同意擅自充值打赏，监护人可通过平台客服或反馈通道提交本人及未成年人身份证明、法定监护关系证明及消费凭据、家庭监护失职及异常消费核验说明，平台依法审核核实后予以妥善处理；成年人冒充未成年人恶意申诉退费（俗称「恶意退单薅羊毛」）构成诈骗或民事欺诈的，平台将封禁账号并保留追究法律责任的权利。',
      ],
    },
    {
      title: '第八章 贵族爵位权益与平台增值功能规范',
      paragraphs: [
        '8.1 【爵位权益范围与开通核验】平台展示的骑士、子爵、伯爵、公爵、国王等贵族等级徽章、进场座驾/尊贵标识等增值身份权益，仅作为平台内部荣誉标识与礼遇体验服务，严格按照平台当时有效的消费累计或核验规则开通并享有对应有效期。',
        '8.2 【违法违规者权益取消不退原则】享有贵族或高等级荣誉标识的用户更应当发挥文明守法表率作用。任何贵族用户如触犯本协议第三章、第四章违法犯罪红线，或存在利用「身份光环」实施交友诈骗、胁迫他人、辱骂挑衅、倒卖黑产行为的，平台有权立即剥夺并清零其全部贵族权益与徽章展示且不予任何折算退费。',
      ],
    },
    {
      title: '第九章 【违者零容忍】内容审核、举报处置与依法配合执法机制',
      alertRedline: true,
      paragraphs: [
        '9.1 【常态化全量安全审核与巡查机制】依据《互联网直播服务管理规定》及国家网络安全治理要求，平台已建立覆盖「先审后发/实时流监测/机器识别+人工7×24小时主动巡查+用户有奖/快捷举报+黑名单防回流」的全方位内容安全与风控体系。',
        '9.2 【分层分类违规违法处置措施清单】对于违反法律法规或本协议的用户及主播，平台有权视违法行为性质、危害后果、主观恶意及配合态度，独立或合并采取下列一种或多种处罚措施，且无义务提前通知：\n（一）内容处置：立即静音、屏蔽、删除、下架违规视频/动态/评论/弹幕/头像昵称封面，强制重置非法房间信息；\n（二）实时断流与直播封控：立刻切断正在进行的 RTMP / LiveKit 直播推流信号、解散连麦及 PK 对战、冻结开播资格 24 小时至永久；\n（三）功能限制：全局禁言、禁止公屏发言、限制私信与 1v1 音视频呼叫、限制提现、冻结钱包余额或关闭直播间入场权益；\n（四）账户与设备封禁：对违规账号施以警告、7日封停、30日封停直至永久注销封禁，并对关联实名身份信息、设备硬件标识（Device ID）及高频违法 IP 段实行联合阻断限制；\n（五）收益扣缴与违约扣除：扣除通过刷单、作弊、赌博、欺诈或违法低俗引流所获的全部非法收益与虚拟权益。',
        '9.3 【涉嫌违法犯罪必报案与电子证据固定移交机制】对于涉及危害国家安全、宣扬恐怖极端、淫秽色情传播、网络赌博、电信网络诈骗、制毒贩毒吸毒、侵害未成年人权益、敲诈勒索、洗钱、侵犯公民个人信息、网络攻击破坏计算机系统等涉嫌违反《治安管理处罚法》或触犯《中华人民共和国刑法》的行为，平台坚决不姑息、不隐瞒、不护短：平台技术与安全合规团队将在第一时间自动或人工固化保存完整电子证据链（包括但不限于实名核验资料、操作日志、登录与推流 IP 地址、设备指纹、涉事音视频切片录像、聊天通讯明文/密文索引及资金往来账单），主动向中华人民共和国公安机关（网安、刑侦、反诈等部门）、国家互联网信息办公室、文化和旅游及广播电视行政主管机关报案并全量移交！',
        '9.4 【举报与核查机制】所有用户在发现平台内存在违法违规或侵害自身权益的行为时，均可随时通过「举报」页或房间内举报通道提交被举报用户 ID、违规分类与详细文字/截屏说明。平台将在接收举报后快速立案复核并将核实后的处置结论按规定反馈或执行；严禁利用举报通道恶意诬告、栽赃陷害其他合法用户。',
        '9.5 【申诉与复核通道】如您认为自身账号或内容被错误处罚，可在收到通知之日起七日内通过站内客服或人工申诉入口提供合法有效的说明材料与原始证明，平台合规部门将在核查后予以维持或纠正处置；经查确属涉法涉案或公安机关依法冻结的，仅接受法定机关书面解封文书处理。',
      ],
    },
    {
      title: '第十章 知识产权声明与内容授权规则',
      paragraphs: [
        '10.1 【平台专有权利声明】「现场」平台及其所包含的全部软件客户端程序代码、后台架构设计、界面视觉系统、字体版式、自定义图标、礼物动效与声音素材、美颜算法调参工程、「现场」商标及标识等，其著作权、商标权、专利权及商业秘密等全部知识产权均归平台运营方及合法授权人依法享有，未经书面许可任何人不得复制、修改、反编译、出租、售卖或用于竞品搭设。',
        '10.2 【用户发布内容的合法授权与承诺】用户在「现场」主动发布并公开展现的直播片段、视频动态、图文评论及头像资料，其原有著作权仍归属于原合法权利人所有；为使上述内容得以在平台上安全存储、编码转码、多端分发展示及安全合规审计留存，您同意授予平台一项全球范围内、免费、非独家、可转授权给必要技术合作方用于本服务运营与维权合规目的的使用许可。',
        '10.3 【侵权通知与反通知处理】依据《中华人民共和国民法典》第一千一百九十五条至第一千一百九十七条规定，如第三方权利人认为平台内用户发布或直播的内容侵犯其合法知识产权或人格权的，可向平台官方维权受理通道提交书面权利证明与构成侵权的初步证据，平台在核验后将依法及时采取删除、屏蔽、断开连接或停播等必要措施。',
      ],
    },
    {
      title: '第十一章 服务变更、系统维护、不可抗力与责任限制',
      paragraphs: [
        '11.1 【系统升级与合规调整】为持续提升音视频传输稳定性及落实最新国家监管政策，平台有权不定期对客户端及服务端进行版本升级（含线上版本清单核验与安装包更新下发）、安全加固、功能下线、域名/接口迁徙或系统停机维护；因上述合理运维行为给您带来短暂服务中断的，平台将尽量提前公告但无须就此承担违约损害赔偿。',
        '11.2 【不可抗力免责范围】对于因自然灾害（地震、台风、洪水等）、火灾、战争、动乱、罢工、重大公共卫生事件、基础电信运营商主干网络瘫痪、电力供应中断、政府依法监管指令或黑客大规模恶意攻击等平台无法预见、无法避免且无法克服的不可抗力因素导致的服务中断、延迟或数据短暂无法读取，平台免于承担违约责任，但会尽最大合理努力配合抢修恢复。',
        '11.3 【第三方及用户自身过错免责】平台作为网络信息服务与实时互动技术平台，无法对每位用户线下行为或私下承诺作出保证。任何因用户违背本协议私自脱离平台线下见面、线下金钱往来、轻信他人兼职刷单/高息理财/色情诱惑而遭受的经济或人身损失，均由不法实施者及用户过错方自行承担法律责任；平台有权向因违法违约而导致平台遭受行政罚款、司法扣划、品牌声誉损害或第三方索赔的涉事用户主张全额民事追偿（含罚款、赔偿金、律师费、公证费与维权差旅费）。',
      ],
    },
    {
      title: '第十二章 未成年人保护特别合规条款',
      paragraphs: [
        '12.1 依据《中华人民共和国未成年人保护法》《未成年人网络保护条例》之规定，本平台坚决反对一切危害未成年人身心健康的网络内容与诱导消费行为。',
        '12.2 本平台严格禁止为未成年人提供主播认证及直播推流服务；禁止主播及用户在直播间、语音房、评论或私信中发布危害未成年人的暴力、低俗、软色情、校园霸凌示范、诱导盲目攀比打赏、诱骗未成年人拍摄隐私视频或离家出走的信息。',
        '12.3 任何用户一旦利用平台直接或间接针对未成年人实施猥亵、隔空猥亵、诈骗、欺凌、传播有害信息或教唆犯罪的，无论情节轻重，一律永久封禁全部身份并即刻移交公安机关依法严惩！',
      ],
    },
    {
      title: '第十三章 协议变更、终止与账号注销规定',
      paragraphs: [
        '13.1 【协议修订与告知方式】随着业务功能调整及中国国家法律法规更新，平台有权依法修订本协议内容，并通过登录界面协议弹窗更新、系统公告、站内通知等显著方式予以公示。修订内容自公示届满或明确标注生效日期起自动取代旧版条款；如您不接受修改后的协议，应当立即停止使用本平台并可申请注销账号；如您在更新后继续登录或使用平台服务，即视为已充分阅读并自愿接受全部修订条款约束。',
        '13.2 【主动注销与条件限制】您可通过应用内「我的」->「设置」或站内客服/反馈途径申请永久注销您的平台账号。在您提交注销前，必须确认满足以下全部前提条件：\n（一）账号处于正常使用状态，不存在因涉嫌违法犯罪、严重违规、违约被封停、调查或司法冻结情形；\n（二）账号下不存在未完结的充值、退款、提现申请、仲裁诉讼或未核实完结的举报纠纷；\n（三）您知悉账号一旦成功注销即不可逆恢复，剩余未消耗虚拟权益如未在注销前按规范处理完毕，视为主动放弃。',
        '13.3 【协议终止后的法定义务存续】无论因用户主动注销还是平台因违规违法强制终止服务，账号终止后平台仍将依据《网络安全法》《电子商务法》及司法协助规定在法定不少于规定年限的期限内留存涉及违法记录、交易日志及身份核验存证，您的历史违法或违约侵权责任不因账号注销而当然消灭。',
      ],
    },
    {
      title: '第十四章 法律适用、争议解决、送达条款与生效说明',
      paragraphs: [
        '14.1 【准据法与管辖法院】本协议之全部条款均适用中华人民共和国大陆地区法律。凡因履行本协议发生争议的，双方应首先本着诚实信用原则友好协商或通过平台官方客服申诉协商；协商不成的，任何一方均有权依法向本平台实际运营主体所在地或协议签订地有管辖权的人民法院提起民事诉讼。若相关行为同时涉嫌刑事犯罪或违反行政治安法规的，直接由有管辖权的公安机关及司法机关优先管辖处置。',
        '14.2 【电子文书送达效力】平台通过您在账号中绑定的电子邮箱、站内「系统公告」「现场小秘书」及弹窗提示向您发送的各类通知、整改提醒、违约封禁决定或诉讼协查告知文书，自系统成功发出之时起即视为合法有效送达；因您提供的邮箱虚假或长期未查看站内消息导致未能及时知悉的，相应不利后果由您自行承担。',
        '14.3 【条款可分性】若本协议中任何个别条款因与新颁布的中国强制性法律相抵触而被裁定无效或不可执行，该无效部分不影响本协议其余条款（特别是第三章、第四章及第九章等禁止违法条款）的完全持续法律效力。',
        '14.4 【协议更新日期与最终确认】本协议版本为 V2.4 合规正式版，最近更新并生效于 2026 年 11 月 15 日。请再次确认：本人已完整阅读、理解上述所有条款，承诺在使用「现场」平台期间严格遵守中华人民共和国宪法和全部法律法规，绝不实施任何违法犯罪或危害社会公序良俗的行为，并自愿承担违约与违法法律后果。',
      ],
    },
  ],
};

const PRIVACY_POLICY: LegalDocument = {
  title: '现场隐私保护政策',
  version: 'V2.4 合规正式版',
  updatedAt: '2026年11月15日',
  summaryBanner:
    '【隐私保护与依法守法特别声明】「现场」深知个人信息安全的重要性，我们将严格依照《中华人民共和国个人信息保护法》《中华人民共和国网络安全法》《中华人民共和国数据安全法》《常见类型移动互联网应用程序必要个人信息范围规定》等中国现行法律法规，按照「合法、正当、必要、诚信」原则收集、存储、使用和保护您的个人信息。同时特别提示：任何用户均不得以隐私保护或匿名通信为掩护从事违反中国法律法规的违法犯罪活动；依据中国法律强制规定，当发生危害国家安全、公共安全、电信网络诈骗、洗钱、涉黄涉赌涉毒、侵犯他人合法权益等涉嫌违法犯罪情形时，平台将依法固定留存电子证据并无条件配合中国公安机关、司法机关及法定监管部门依法调取与核验！',
  sections: [
    {
      title: '第一部分 引言、适用边界与合规总原则',
      paragraphs: [
        '1.1 本《现场隐私保护政策》（以下简称「本政策」）旨在以清晰透明的方式向您全面说明，在您下载、安装、注册、登录及使用「现场」Android 客户端及全部相关网络服务（统称「本服务」）过程中，我们如何收集、存储、使用、加工、传输、提供、公开与保护您的个人信息，以及您如何行使查阅、复制、更正、删除、撤回授权与注销账号等法定权利。',
        '1.2 本政策与《现场用户服务协议》共同构成对您和「现场」平台均具有完全法律约束力的契约文件。请您在登录或注册页面点击勾选同意前仔细阅读全篇。若您不同意本政策核心必要内容，我们将无法为您提供完整的账号登录、直播互动或即时通信等核心在线业务功能，您可选择暂不登录或立即卸载软件。',
        '1.3 我们坚决遵循中华人民共和国《个人信息保护法》确立的最小必要原则，绝不收集与实现平台合法业务功能无关的敏感个人生物识别底库，亦绝不向任何黑灰产组织出售、出租或非法倒卖用户个人身份信息、联系方式及行为数据。',
      ],
    },
    {
      title: '第二部分 我们如何收集和使用您的个人信息（按场景逐一披露）',
      paragraphs: [
        '2.1 【账号注册、登录验证与身份安全管理】\n（一）当您使用账号密码注册或登录时，我们会收集您主动填写的「用户名/账号」及经不可逆安全摘要或加密通道传输的「登录密码」；\n（二）当您注册新账号或切换「邮箱验证码」登录时，我们需要收集您输入的「电子邮箱地址」及「6位一次性邮箱验证码」以完成真实性与安全性校验，防止恶意批量撞库注册；\n（三）当您依法申请开通主播资格、提现结算或触发安全核验时，为贯彻《网络安全法》后台实名与《反电信网络诈骗法》核验义务，您可能需要按平台业务单据要求填写必要的真实身份核验、联系或结算凭据。',
        '2.2 【音视频直播开播、多人连麦、PK 对战与 1v1 私信通话】\n（一）当您发起「单人间」/「多人间」视频直播、同意上麦连麦或发起 1v1 视频通话时，在经您单独授权开启「相机（CAMERA）」权限后，我们会实时采集您的摄像头视频画面用于端侧美颜处理及通过 RTMP / LiveKit 实时传输链路推送至房间参与者；\n（二）当您开播、语音房连麦或语音通话时，在经您单独授权开启「麦克风（RECORD_AUDIO）」权限后，我们会实时采集您的音频流进行编码传播与实时安全监听巡检；\n（三）需要特别说明的是：美颜参数（磨皮、美白、滤镜等）均直接在您的设备本地图形管线中实时计算生效，我们不会提取或长期留存您的人脸特征识别模板用于他途；但在法律法规或合规审计要求范围内，直播画面及语音可能接入实时合规巡检与短期安全留痕机制。',
        '2.3 【房间封面、个人头像与短视频动态发布】\n当您在「创建房间」点击更换封面、修改个人头像或点击「发布视频」上传动态短片及封面图片时，我们会调起 Android 系统内置媒体选择器，仅读取您明确勾选的单个图片或视频文件并上传至平台媒体存储服务器用于展示及内容安全审核，不会在后台私自全盘扫描您的相册目录或无关本地文件。',
        '2.4 【直播公屏、即时私信（OpenIM）、举报提交与工单反馈】\n（一）当您在直播间使用「说点什么」向公屏发送消息，或在消息页发起点对点私信会话时，我们会处理与存储您输入的文字文本、发送时间、接收方用户标识及对话双方未读/在线状态，以实现消息精准送达、历史消息漫游同步、垃圾广告阻断及涉诈内容预警；\n（二）当您提交「举报」「退款」「提现」「主播申请」或人工问题反馈时，我们会收集您填写的被举报用户 ID、举报分类、文字描述、金额/证据引用及相关附件记录，用于核查处理违法违规行为与交易纠纷核验。',
        '2.5 【虚拟礼物打赏、金币钱包与消费记录审计】\n当您在房间购买、赠送礼物或查看我的钱包、充值与消费账单时，系统会生成并留存您的金币余额快照、礼物名称、数量、单价、消费时间、赠与双方 ID、所属房间流编号及防重复/待核实本地补偿队列状态（PendingGift），以确保虚拟资产账实严密准确及落实国家反洗钱财务流水留存义务。',
        '2.6 【软件安全稳定运行、崩溃排查与版本更新保障】\n在您开启及运行应用过程中，为防止外挂入侵、排查客户端闪退及完成合规在线更新检查，客户端在请求接口及检测版本清单（version.json）时会自动在网络通信日志及设备基础运行态中产生以下必要技术信息：设备型号、操作系统版本号、应用当前版本号（VersionCode / VersionName）、IP 地址、网络链路可达状态及客户端错误日志；当您主动点击下载更新版本并确认安装时，需借助系统「安装未知应用（REQUEST_INSTALL_PACKAGES）」授权调用 Android FileProvider 完成合规安全包安装。',
      ],
    },
    {
      title: '第三部分 Android 系统权限申请与自主管理清单',
      paragraphs: [
        '3.1 本客户端在 AndroidManifest 中声明并在对应触发场景动态请求以下系统权限，绝不采取「不给非核心权限即闪退霸王条款」强制捆绑：\n（一）访问网络状态（INTERNET）：应用连接主站 API、LiveKit 信令、SRS 媒体流与 OpenIM 长连接必需的基础网络通信权限；\n（二）相机权限（CAMERA）：仅在您主动点击开播「单人间」「多人间」、开启连麦视频或 1v1 视频通话、扫码/拍照上传头像封面前询问申请，用于采集实时视频画面，关闭后仅影响视频上镜，不影响观看直播与文字聊天；\n（三）麦克风录音权限（RECORD_AUDIO）：仅在您开播、语音房互动、上麦发言或 1v1 音视频通话时申请，用于音频推流采集，关闭后不影响静默浏览与打赏；\n（四）发送通知权限（POST_NOTIFICATIONS，Android 13+）：用于在征得您允许后推送新私信、系统违规警告、主播开播或重要安全公告提醒；\n（五）应用包安装权限（REQUEST_INSTALL_PACKAGES）：仅当您在版本更新弹窗中明确同意下载新版 APK 后用于调起系统安装器完成自升级，绝不会在后台静默偷偷安装任何第三方软件。',
        '3.2 您可随时前往手机或平板设备「系统设置 -> 应用管理 -> 现场 -> 权限」中随时逐项撤回相机、麦克风或通知授权；撤回后客户端将立即停止相应权限的继续调用，同时不再为您开启依赖该硬件权限的对应新流程。',
      ],
    },
    {
      title: '第四部分 本地存储、通信加密与防异常重传技术说明',
      paragraphs: [
        '4.1 为保障您在切换标签页或临时断网重启应用时保持正常登录与消费数据一致性，客户端仅在应用沙箱私有存储空间（allowBackup 已严格配置为 false，防止被第三方非法提取备份）中保存必要的登录会话凭据（UserSession）、当前未决补偿队列及本地界面基础配置，不会写入或读取其他第三方软件沙箱数据。',
        '4.2 所有跨公网传输的用户密码、登录凭证 Token、私信、礼物请求及资金接口载荷均按服务端安全策略加密校验处理；一旦您点击「退出登录」或注销账号，本地持久化存储的登录会话令牌及隐私缓存将被立即清除。',
      ],
    },
    {
      title: '第五部分 【法律强制红线】数据共享、委托处理与依法协助中国国家机关调查取证',
      alertRedline: true,
      paragraphs: [
        '5.1 【原则上禁止商业出售与非法共享】除法律法规明确规定、司法执法强制要求或为实现您主动请求的即时通讯/音视频传播核心链路所必需之外，我们不会将您的个人身份资料与通信私密信息出售、交换或提供给任何第三方广告商、数据经纪商或无关机构。',
        '5.2 【必要核心链路数据流转说明】为保障实时高清直播、低延迟连麦互动及即时通讯正常运行，您发送的实时音视频流、房间聊天内容及私信消息需经由「现场」服务端集群（主站网关、LiveKit SFU 信令与媒体中转节点、SRS 音视频流媒体节点、OpenIM 通信集群）完成路由分发与安全审计；当您在公开房间发表弹幕、打赏上榜或公开发布视频动态时，您的用户名、头像及公开互动内容将按产品页面设计向对应房间观众或发现页访客展示。',
        '5.3 【严格依法豁免征得同意之情形——绝对配合中国司法与监管机关严打违法犯罪】依据《中华人民共和国个人信息保护法》第十三条及《中华人民共和国网络安全法》《中华人民共和国反电信网络诈骗法》《中华人民共和国刑事诉讼法》《最高人民法院 最高人民检察院关于办理信息网络实施诽谤等刑事案件适用法律若干问题的解释》等全部中华人民共和国强制性法律规定，如存在以下任意情形，平台有权直接处理、保留、核验并向有关国家机关报送您的全部必要个人信息及电子取证数据，无需另行事先取得您的授权或同意：\n（一）与国家安全、国防安全、国家主权、反恐怖主义直接相关的；\n（二）与公共安全、公共卫生、重大公共利益或防灾救灾抢险直接相关的；\n（三）平台安全检测、人工巡查或用户举报发现您涉嫌利用本平台实施或协助实施违反中华人民共和国法律的行为（包括但不限于涉政危害国家安全、涉黄涉淫秽、网络赌博、电信网络诈骗、敲诈勒索、洗钱、涉毒、涉枪爆、侵犯未成年人、网络暴力诽谤、侵犯公民个人信息、破坏计算机信息系统罪等）的；\n（四）公安机关、国家安全机关、检察院、法院、网信部门、广电部门、文旅部门、税务机关、市场监督管理部门依法定职责权限及程序向平台出具协查、调证、冻结或执行法律文书的；\n（五）为维护平台、其他合法用户或社会公众的生命财产重大合法权益免遭不法侵害，且情况紧急难以事先征得本人同意的；\n（六）法律、行政法规明确规定的其他应当依法提供配合的情形。',
        '5.4 我们再次严正声明：任何企图利用本平台技术功能规避法律监管从事违法犯罪活动的人员，均无法享有「匿名庇护权」或以本《隐私保护政策》对抗国家刑事侦查与司法调取！平台坚决站位法律红线一侧，违法线索一经核实，立即固定账号关联实名资料、登录 IP、设备信息、音视频违规录像切片与全部交易账目移交中国公安及司法机关！',
      ],
    },
    {
      title: '第六部分 安全防黑产监测与数据合规保护措施',
      alertRedline: true,
      paragraphs: [
        '6.1 为守护绿色清朗、守法合规的平台生态，平台在信息内容及交易链路中依法部署了全天候安全审核与风险风控识别机制，对直播间视频流关键帧、公屏文字、动态封面、私信风险引导词、短时间高频异常刷单或疑似涉诈黑卡充值模型进行自动化合规识别与预警拦截。',
        '6.2 对于被依法或依据《现场用户服务协议》认定实施严重违法违规行为的主体，平台有权对其设备标识、身份核验索引及异常网络特征实施风险标识并写入平台安全联防黑名单，依法阻止其反复注册「小号」回流再次实施违法侵害。',
        '6.3 我们已构建行业合规级数据安全防线，包括但不限于权限分级审批、操作日志审计留痕、敏感凭证加盐哈希、高危权限最小化管控及数据泄漏安全应急响应机制；如不幸发生可能影响您个人信息权益的数据安全事件，我们将按照法定要求第一时间启动应急处置并及时向网信/公安监管部门报告及通过公告或私信通知您。',
      ],
    },
    {
      title: '第七部分 信息存储地点、存储期限与超期处置原则',
      paragraphs: [
        '7.1 【中国境内存储原则】我们在中华人民共和国境内运营「现场」服务过程中收集、产生的全部用户个人信息、音视频流安全备份、账单流水及合规操作日志，均严格存储在中华人民共和国境内服务器及境内合规托管数据中心内，不会擅自向境外非法传输或出境。',
        '7.2 【法定与合理留存期限】我们仅在实现您正常使用平台服务所必需的期限及中国法律法规强制规定的最短期限内保存您的信息：\n（一）依据《网络安全法》及相关规定，网络日志留存时间不少于六个月；\n（二）依据《电子商务法》《反洗钱法》及相关财税要求，涉及金币充值、虚拟礼物赠送消费、主播收益结算与订单争议交易信息留存时间不少于自交易完成之日起三年或法定更长期限；\n（三）如涉及已被平台封禁的严重违法违规账号、正在进行的举报/申诉案件或公安司法机关依法出具协查保全要求的电子证据记录，我们将在依法移交办结及诉讼/追诉时效届满前持续安全封存；\n（四）除上述法定必存信息外，在您主动注销账号或数据超过必要留存期限后，我们将依法进行彻底删除或不可逆匿名化处理。',
      ],
    },
    {
      title: '第八部分 您管理个人信息的法定权利与实操路径',
      paragraphs: [
        '8.1 【查阅与复制个人信息】您可随时登录账号，在底部「我的」页面中直接查看您的用户名、个人头像、关注/粉丝、发布视频及动态作品、钱包金币余额与消费订单、消息历史及近期访客记录；如需获取难以通过界面导出的法定范围内信息副本，可通过「我的 -> 设置 -> 意见反馈 / 客服」提出合规申请。',
        '8.2 【更正与补充个人信息】当您发现您的个人昵称、头像、个人简介或绑定联系途径存在错误或不完整时，可通过「我的 -> 编辑资料 / 设置」自行合规修改。',
        '8.3 【删除内容与管理互动权限】您可自主删除由您个人发布的动态评论或作品，在私信与观众主页管理黑名单屏蔽骚扰对象，并在系统消息/推送设置中调整通知开关偏好；您也可以随时在设备系统设置中关闭相机、麦克风、通知等动态权限。',
        '8.4 【申请注销账号与例外限制】您可通过「我的 -> 设置」或站内在线客服通道发起永久注销账号申请，我们在核验您的操作本人身份后，一般将在不超过十五个工作日内完成核查处理。\n【特别提示】若您的账号目前正处于涉及违法犯罪举报核查中、因触犯中国法律法规被行政/公安/司法机关冻结协查中、或尚存在未了结的纠纷及资金债权债务清偿过程，依据法定职责义务，我们将在上述法定事项彻底办结前依法暂缓或拒绝您的销号/删除数据请求，以防不法分子借注销逃避法律责任追究。',
      ],
    },
    {
      title: '第九部分 未成年人个人信息特别保护政策',
      paragraphs: [
        '9.1 「现场」高度重视对未成年人（特别是未满十四周岁儿童及十四至十八周岁未成年人）的法律保护，依据《未成年人保护法》《儿童个人信息网络保护规定》及《未成年人网络保护条例》构建专项保护底线。',
        '9.2 我们坚决不主动面向未满十八周岁未成年人提供账号开播、网络直播间付费打赏与商业变现服务。若监护人发现被监护未成年人在未经明确同意情况下错误注册了账号、开启了权限或进行了异常充值，请立即通过站内客服或人工举报通道联系我们并提交法定监护证明，我们核实后将第一时间依法冻结清退该未成年人账号并清理其非必要敏感信息、依规办理涉未成年误操作善后事宜。',
        '9.3 若在运营与安全审核过程中发现任何涉嫌收集、传播未成年人敏感隐私信息或对未成年人实施违法侵害的行为线索，平台将即刻封控全部涉事节点并直报公安及网信部门严厉追究责任。',
      ],
    },
    {
      title: '第十部分 政策更新通知、举报联络与附则',
      paragraphs: [
        '10.1 【本政策的修订与通知】随着国家数据安全、个人信息保护法律法规进一步细化以及平台版本功能的合法演进，我们可能适时对本政策进行修订升级。未经您明确同意，我们不会擅自削减您依中国法律及本政策应享有的核心权利；涉及信息收集范围、用途或第三方依法交互规则发生重大实质变更的，我们将通过登录弹窗重申、应用内系统公告或显著提示弹窗向您充分告知并重新获取确认。',
        '10.2 【违规举报、隐私咨询与维权联系渠道】如果您对本《隐私保护政策》存在任何疑问、意见建议，或需要申请个人数据核验与删改，以及举报任何违反中国法律法规或侵害个人隐私权益的线索，均可通过以下站内官方渠道联系我们：\n（一）登录前：点击登录页底部「用户协议」/「隐私协议」阅读全部条款原文；\n（二）登录后：进入「消息 -> 系统公告 / 客服聊天」或「我的 -> 设置 -> 意见反馈 / 常见问题与客服」提交详细描述；\n（三）违法举报专项入口：通过直播间、动态详情或用户主页右上角「举报」提交违规账户 ID、类别及证据说明，合规安全团队原则上将在收到有效工单或举报后十五个工作日内完成审理答复，高危违法线索即时处置。',
        '10.3 【生效时间与法律效力】本政策版本号为 V2.4 合规正式版，最近更新并生效日期为 2026 年 11 月 15 日。本政策全部术语与释义受中华人民共和国大陆地区法律管辖和约束，仅以规范简体中文版本作为唯一权威解释依据。',
      ],
    },
  ],
};

const activeLegalDocument = computed<LegalDocument | null>(() => {
  if (legalDoc.value === 'user') return USER_AGREEMENT;
  if (legalDoc.value === 'privacy') return PRIVACY_POLICY;
  return null;
});

const activeLegalCharCount = computed(() => {
  const doc = activeLegalDocument.value;
  if (!doc) return 0;
  return (
    doc.summaryBanner.length +
    doc.sections.reduce(
      (sum, sec) => sum + sec.title.length + sec.paragraphs.reduce((pSum, p) => pSum + p.length, 0),
      0,
    )
  );
});

function agreeFromLegalModal() {
  agreed.value = true;
  legalDoc.value = null;
}
</script>

<template>
  <div class="login-page">
    <!-- 全屏实景底图 + 深紫舞台渐变遮罩（1:1 对齐 QumiLoginFrame） -->
    <img src="/assets/qumi_login_background.jpg" alt="" class="login-bg" />
    <div class="login-scrim" />

    <div class="login-frame" :class="{ registering: mode === 'register' }">
      <div class="spacer-top" />

      <div class="brand-block">
        <h1 class="brand-title">现场</h1>
        <p class="brand-subtitle">遇见此刻</p>
      </div>

      <div class="spacer-mid" />

      <h2 class="welcome-title">{{ mode === 'register' ? '创建账号' : '欢迎回来' }}</h2>

      <!-- 登录方式切换：账号密码 / 邮箱验证码 -->
      <div v-if="mode === 'login'" class="method-switch">
        <button
          type="button"
          class="method-tab qumi-press"
          :class="{ active: loginMethod === 'password' }"
          @click="
            loginMethod = 'password';
            errorText = null;
          "
        >
          账号密码
        </button>
        <button
          type="button"
          class="method-tab qumi-press"
          :class="{ active: loginMethod === 'email' }"
          @click="
            loginMethod = 'email';
            errorText = null;
          "
        >
          邮箱验证码
        </button>
      </div>

      <form class="form-fields" @submit.prevent="handleSubmit">
        <!-- 注册模式：用户名 -> 邮箱 -> 验证码 -> 密码 -->
        <template v-if="mode === 'register'">
          <label class="input-pill">
            <span class="pill-label">用户名</span>
            <input
              v-model="username"
              type="text"
              autocomplete="username"
              maxlength="40"
              placeholder="输入用户名"
              :disabled="busy"
              @input="errorText = null"
            />
          </label>

          <label class="input-pill">
            <span class="pill-label">邮箱</span>
            <input
              v-model="email"
              type="email"
              autocomplete="email"
              maxlength="254"
              placeholder="输入邮箱地址"
              :disabled="busy"
              @input="errorText = null"
            />
          </label>

          <div class="input-pill">
            <span class="pill-label">验证码</span>
            <input
              v-model="emailCode"
              type="text"
              inputmode="numeric"
              maxlength="6"
              placeholder="6位数字"
              :disabled="busy"
              @input="
                emailCode = emailCode.replace(/\D/g, '').slice(0, 6);
                errorText = null;
              "
            />
            <button
              type="button"
              class="code-inline-btn"
              :disabled="!canSendCode"
              @click="handleSendCode"
            >
              {{ codeBusy ? '发送中' : cooldown > 0 ? `${cooldown}s` : '获取验证码' }}
            </button>
          </div>

          <div class="input-pill">
            <span class="pill-label">密码</span>
            <input
              v-model="password"
              :type="showPassword ? 'text' : 'password'"
              autocomplete="new-password"
              maxlength="128"
              placeholder="输入密码"
              :disabled="busy"
              @input="errorText = null"
            />
            <button
              type="button"
              class="eye-btn"
              :aria-label="showPassword ? '隐藏密码' : '显示密码'"
              @click="showPassword = !showPassword"
            >
              <Eye v-if="showPassword" :size="19" />
              <EyeOff v-else :size="19" />
            </button>
          </div>
        </template>

        <!-- 登录模式：账号密码 或 邮箱验证码 -->
        <template v-else>
          <template v-if="loginMethod === 'password'">
            <label class="input-pill">
              <span class="pill-label">账号</span>
              <input
                v-model="username"
                type="text"
                autocomplete="username"
                maxlength="40"
                placeholder="输入用户名"
                :disabled="busy"
                @input="errorText = null"
              />
            </label>

            <div class="input-pill">
              <span class="pill-label">密码</span>
              <input
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="current-password"
                maxlength="128"
                placeholder="输入密码"
                :disabled="busy"
                @input="errorText = null"
              />
              <button
                type="button"
                class="eye-btn"
                :aria-label="showPassword ? '隐藏密码' : '显示密码'"
                @click="showPassword = !showPassword"
              >
                <Eye v-if="showPassword" :size="19" />
                <EyeOff v-else :size="19" />
              </button>
            </div>
          </template>

          <template v-else>
            <label class="input-pill">
              <span class="pill-label">邮箱</span>
              <input
                v-model="email"
                type="email"
                autocomplete="email"
                maxlength="254"
                placeholder="输入已绑定的邮箱"
                :disabled="busy"
                @input="errorText = null"
              />
            </label>

            <div class="input-pill">
              <span class="pill-label">验证码</span>
              <input
                v-model="emailCode"
                type="text"
                inputmode="numeric"
                maxlength="6"
                placeholder="6位数字"
                :disabled="busy"
                @input="
                  emailCode = emailCode.replace(/\D/g, '').slice(0, 6);
                  errorText = null;
                "
              />
              <button
                type="button"
                class="code-inline-btn"
                :disabled="!canSendCode"
                @click="handleSendCode"
              >
                {{ codeBusy ? '发送中' : cooldown > 0 ? `${cooldown}s` : '获取验证码' }}
              </button>
            </div>
          </template>
        </template>

        <p v-if="errorText" class="error-text">{{ errorText }}</p>

        <button type="submit" class="submit-btn qumi-press" :disabled="!canSubmit">
          <span v-if="busy" class="submit-spinner" />
          <span v-else>{{ mode === 'register' ? '注册并登录' : '登录' }}</span>
        </button>
      </form>

      <button
        type="button"
        class="switch-mode-btn"
        :disabled="busy"
        @click="
          mode = mode === 'login' ? 'register' : 'login';
          errorText = null;
        "
      >
        {{ mode === 'register' ? '已有账号？登录' : '创建新账号' }}
      </button>

      <div class="spacer-bottom" />

      <!-- 底部协议勾选行 -->
      <div class="agreement-row">
        <button
          type="button"
          class="agree-box qumi-press"
          :class="{ checked: agreed }"
          role="checkbox"
          :aria-checked="agreed"
          @click="
            agreed = !agreed;
            errorText = null;
          "
        >
          <Check v-if="agreed" :size="14" color="#FFFFFF" :stroke-width="3" />
        </button>
        <span class="agreement-text">
          <span class="agree-label" @click="agreed = !agreed">已阅读并同意</span>
          <button type="button" class="link-inline" @click.stop="legalDoc = 'user'">
            《用户协议》
          </button>
          <span class="agree-label">和</span>
          <button type="button" class="link-inline" @click.stop="legalDoc = 'privacy'">
            《隐私协议》
          </button>
        </span>
      </div>

      <!-- 底部低调原生暗色磨砂玻璃胶囊：iPhone 安装引导 -->
      <button type="button" class="install-pill qumi-press" @click="router.push('/install')">
        <Smartphone :size="14" />
        <span>iPhone 免签名添加到主屏幕教程</span>
      </button>
    </div>

    <!-- 未勾选协议提醒弹窗（对齐 QumiLogin.kt:283） -->
    <ModalDialog
      :open="showAgreementReminder"
      title="请先同意协议"
      :message="`请先阅读并勾选页面底部的用户协议和隐私协议，再继续${mode === 'register' ? '注册' : '登录'}。`"
      confirm-label="查看用户协议"
      cancel-label="知道了"
      @confirm="
        showAgreementReminder = false;
        legalDoc = 'user';
      "
      @dismiss="showAgreementReminder = false"
    />

    <!-- 长篇法律合规协议弹窗（1:1 对齐 QumiLegalAgreementDialog） -->
    <Teleport to="body">
      <Transition name="legal-fade">
        <div
          v-if="activeLegalDocument"
          class="legal-backdrop"
          @click.self="legalDoc = null"
        >
          <div class="legal-dialog" role="dialog" aria-modal="true">
            <div class="legal-head">
              <div class="legal-title-row">
                <span class="legal-accent-bar" />
                <h3 class="legal-title">{{ activeLegalDocument.title }}</h3>
                <span class="legal-badge">合规范本</span>
                <button
                  type="button"
                  class="legal-close qumi-press"
                  aria-label="关闭协议"
                  @click="legalDoc = null"
                >
                  <X :size="16" />
                </button>
              </div>
              <p class="legal-meta">
                {{ activeLegalDocument.version }} · 更新及生效日期：{{ activeLegalDocument.updatedAt }} · 全文共
                {{ activeLegalCharCount }} 字 · 共 {{ activeLegalDocument.sections.length }} 章
              </p>
            </div>

            <div class="legal-divider" />

            <div class="legal-scroll">
              <div class="redline-banner">
                <div class="redline-head">
                  <Gavel :size="16" />
                  <span>严守中华人民共和国法律法规 · 绝对不许违法</span>
                </div>
                <p class="redline-text">{{ activeLegalDocument.summaryBanner }}</p>
              </div>

              <div
                v-for="section in activeLegalDocument.sections"
                :key="section.title"
                class="legal-section-card"
                :class="{ redline: section.alertRedline }"
              >
                <div class="section-heading">
                  <Shield v-if="section.alertRedline" :size="15" class="section-icon" />
                  <h4>{{ section.title }}</h4>
                </div>
                <p
                  v-for="(para, idx) in section.paragraphs"
                  :key="idx"
                  class="section-para"
                >
                  {{ para }}
                </p>
              </div>
            </div>

            <div class="legal-divider" />

            <div class="legal-foot">
              <button
                type="button"
                class="legal-btn secondary qumi-press"
                @click="legalDoc = null"
              >
                暂不接受 / 返回
              </button>
              <button
                type="button"
                class="legal-btn primary qumi-press"
                @click="agreeFromLegalModal"
              >
                已阅读并同意继续
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.login-page {
  position: relative;
  min-height: 100dvh;
  background: var(--stage);
  color: #ffffff;
  overflow-x: hidden;
}

.login-bg {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  z-index: 0;
}

/* 1:1 对齐 QumiLogin.kt 垂直三段暗紫渐变遮罩 */
.login-scrim {
  position: fixed;
  inset: 0;
  z-index: 1;
  background: linear-gradient(
    180deg,
    rgba(23, 11, 44, 0.62) 0%,
    rgba(23, 11, 44, 0.40) 38%,
    rgba(20, 25, 29, 0.95) 100%
  );
}

.login-frame {
  position: relative;
  z-index: 2;
  width: 100%;
  max-width: 460px;
  min-height: 100dvh;
  margin: 0 auto;
  padding: calc(12px + var(--safe-top)) 24px calc(16px + var(--safe-bottom));
  display: flex;
  flex-direction: column;
}

.spacer-top {
  flex: 0.9 1 28px;
}

.login-frame.registering .spacer-top {
  flex: 0.5 1 16px;
}

.spacer-mid {
  flex: 1.4 1 36px;
}

.login-frame.registering .spacer-mid {
  flex: 0.6 1 20px;
}

.spacer-bottom {
  flex: 0.35 1 12px;
}

.brand-block {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}

.brand-title {
  margin: 0;
  font-size: 38px;
  font-weight: 700;
  color: #ffffff;
  line-height: 1.15;
}

.brand-subtitle {
  margin: 4px 0 0;
  font-size: 16px;
  color: rgba(255, 255, 255, 0.85);
}

.welcome-title {
  margin: 0 0 20px;
  font-size: 28px;
  font-weight: 700;
  color: #ffffff;
  line-height: 1.25;
}

/* 暗色磨砂玻璃登录方式切换条（48px 高，14px 圆角） */
.method-switch {
  height: 48px;
  border-radius: 14px;
  background: rgba(34, 40, 44, 0.78);
  border: 1px solid rgba(255, 255, 255, 0.16);
  padding: 4px;
  margin-bottom: 12px;
  display: grid;
  grid-template-columns: 1fr 1fr;
}

.method-tab {
  height: 100%;
  border-radius: 10px;
  font-size: 14px;
  font-weight: 400;
  color: rgba(255, 255, 255, 0.65);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.method-tab.active {
  background: var(--accent-gradient);
  color: #ffffff;
  font-weight: 600;
}

.form-fields {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* 1:1 对齐 QumiInputPill：60px 高，14px 圆角，68px 固定左标签 */
.input-pill {
  height: 60px;
  border-radius: 14px;
  background: rgba(34, 40, 44, 0.80);
  border: 1px solid rgba(255, 255, 255, 0.14);
  padding: 0 18px;
  display: flex;
  align-items: center;
  transition: background 0.16s ease, border-color 0.16s ease;
}

.input-pill:focus-within {
  background: rgba(34, 40, 44, 0.94);
  border-color: rgba(255, 255, 255, 0.36);
}

.pill-label {
  width: 68px;
  flex-shrink: 0;
  font-size: 14px;
  color: rgba(255, 255, 255, 0.72);
}

.input-pill input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  font-size: 17px;
  color: #ffffff;
  caret-color: #ffffff;
}

.input-pill input::placeholder {
  font-size: 16px;
  color: rgba(255, 255, 255, 0.50);
}

.eye-btn {
  color: rgba(255, 255, 255, 0.68);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 6px;
  margin-right: -6px;
}

.code-inline-btn {
  flex-shrink: 0;
  padding: 6px 4px;
  font-size: 13px;
  font-weight: 600;
  color: #d5beff;
  white-space: nowrap;
}

.code-inline-btn:disabled {
  color: rgba(255, 255, 255, 0.34);
}

.error-text {
  margin: -2px 0 0;
  padding-top: 2px;
  font-size: 13px;
  color: #ffc5cb;
  line-height: 1.45;
}

/* 主提交按钮：54px 高，14px 圆角，#7044D8 实色 */
.submit-btn {
  margin-top: 6px;
  width: 100%;
  height: 54px;
  border-radius: 14px;
  background: var(--accent);
  color: #ffffff;
  font-size: 16px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.submit-btn:disabled {
  background: rgba(112, 68, 216, 0.40);
  color: rgba(255, 255, 255, 0.65);
}

.submit-spinner {
  width: 20px;
  height: 20px;
  border: 2px solid rgba(255, 255, 255, 0.35);
  border-top-color: #ffffff;
  border-radius: 50%;
  animation: login-spin 0.75s linear infinite;
}

@keyframes login-spin {
  to {
    transform: rotate(360deg);
  }
}

.switch-mode-btn {
  margin-top: 6px;
  align-self: center;
  padding: 8px 14px;
  font-size: 14px;
  color: #ffffff;
}

/* 底部协议勾选行：20x20px 圆角 5px 勾选框 */
.agreement-row {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 6px 0 4px;
}

.agree-box {
  width: 20px;
  height: 20px;
  border-radius: 5px;
  border: 1.5px solid rgba(255, 255, 255, 0.40);
  background: transparent;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  margin-right: 10px;
}

.agree-box.checked {
  border-color: var(--accent);
  background: var(--accent);
}

.agreement-text {
  font-size: 13px;
  color: rgba(255, 255, 255, 0.68);
  line-height: 1.4;
}

.agree-label {
  cursor: pointer;
}

.link-inline {
  color: #d8c4ff;
  font-size: 13px;
  font-weight: 600;
}

.install-pill {
  margin-top: 8px;
  align-self: center;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 14px;
  border-radius: 999px;
  background: rgba(34, 40, 44, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.14);
  color: rgba(255, 255, 255, 0.78);
  font-size: 12px;
}

/* 长协议暗色合规弹窗（对齐 QumiLegalAgreementDialog） */
.legal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 120;
  background: rgba(8, 7, 15, 0.72);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px 18px;
}

.legal-dialog {
  width: 100%;
  max-width: 720px;
  height: min(82dvh, 760px);
  min-height: min(420px, 82dvh);
  border-radius: 22px;
  background: linear-gradient(180deg, #232433 0%, #161722 100%);
  border: 1px solid rgba(255, 255, 255, 0.10);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
}

.legal-head {
  padding: 16px 18px 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.legal-title-row {
  display: flex;
  align-items: center;
}

.legal-accent-bar {
  width: 4px;
  height: 18px;
  border-radius: 999px;
  background: linear-gradient(90deg, #9c72ff 0%, #6b42e8 100%);
  margin-right: 9px;
  flex-shrink: 0;
}

.legal-title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  color: #f6f5fc;
}

.legal-badge {
  margin-left: 8px;
  padding: 2px 8px;
  border-radius: 999px;
  background: #3a1e28;
  border: 1px solid rgba(255, 117, 136, 0.38);
  color: #ffb2bd;
  font-size: 11px;
  font-weight: 600;
}

.legal-close {
  margin-left: auto;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.14);
  color: #c5c2d8;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.legal-meta {
  margin: 0;
  padding-left: 13px;
  font-size: 12px;
  line-height: 17px;
  color: #a09db6;
}

.legal-divider {
  height: 1px;
  background: rgba(255, 255, 255, 0.08);
  flex-shrink: 0;
}

.legal-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.redline-banner {
  border-radius: 14px;
  background: #331b26;
  border: 1px solid rgba(255, 117, 136, 0.45);
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.redline-head {
  display: flex;
  align-items: center;
  gap: 7px;
  color: #ffb2bd;
  font-size: 13px;
  font-weight: 700;
}

.redline-text {
  margin: 0;
  color: #f6d9df;
  font-size: 12.5px;
  line-height: 19px;
}

.legal-section-card {
  border-radius: 14px;
  background: #212232;
  border: 1px solid #2f3144;
  padding: 13px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.legal-section-card.redline {
  background: #281924;
  border-color: rgba(255, 117, 136, 0.38);
}

.section-heading {
  display: flex;
  align-items: center;
  gap: 7px;
  color: #f6f5fc;
}

.legal-section-card.redline .section-heading {
  color: #ffb8c2;
}

.section-icon {
  flex-shrink: 0;
}

.section-heading h4 {
  margin: 0;
  font-size: 14.5px;
  font-weight: 700;
  line-height: 20px;
}

.section-para {
  margin: 0;
  color: #cdc9e0;
  font-size: 13.5px;
  line-height: 22px;
  white-space: pre-line;
}

.legal-foot {
  padding: 13px 18px;
  display: flex;
  align-items: center;
  gap: 12px;
}

.legal-btn {
  height: 44px;
  border-radius: 999px;
  font-size: 14px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.legal-btn.secondary {
  flex: 1;
  background: #322e4a;
  border: 1px solid rgba(255, 255, 255, 0.14);
  color: #f6f5fc;
}

.legal-btn.primary {
  flex: 1.35;
  background: linear-gradient(90deg, #9c72ff 0%, #6b42e8 100%);
  color: #ffffff;
}

.legal-fade-enter-active,
.legal-fade-leave-active {
  transition: opacity 0.18s ease;
}

.legal-fade-enter-from,
.legal-fade-leave-to {
  opacity: 0;
}
</style>
