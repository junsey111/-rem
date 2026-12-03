/** 平台会话与用户信息模型 */
export interface UserSession {
  id: number;
  publicId: number;
  username: string;
  token: string;
  avatar: string | null;
}

/** 直播间目录项模型，对应 Billd /live/list 返回结构 */
export interface BilldRoom {
  roomId: string;
  title: string;
  host: string;
  creatorId: number;
  coverPath: string | null;
  roomType: 'SINGLE' | 'MULTI' | 'VOICE';
  welcomeText: string;
  backgroundId: number;
  announcementText: string;
}

export type GiftEffectType = 'none' | 'yyeva' | 'svga' | 'lottie';
export type GiftCategory = 'recommend' | 'heart' | 'party' | 'premium';

/** 礼物目录项模型 */
export interface Gift {
  id: string;
  name: string;
  coinPrice: number;
  diamonds: number;
  effectType: GiftEffectType;
  effectUrl: string;
  effectVideoMode: string;
  effectMd5: string;
  iconUrl: string;
  category: GiftCategory;
}

/** 钱包余额 */
export interface Wallet {
  balance: number;
}

/** 观众与主播等级信息 */
export interface UserLevel {
  viewerLevel: number;
  creatorLevel: number;
  viewerPoints: number;
  creatorPoints: number;
  viewerNextLevelPoints: number;
  creatorNextLevelPoints: number;
}

/** 个人年龄/性别资料 */
export interface UserProfile {
  age: number | null;
  region: string | null;
  source: string;
  gender: 'MALE' | 'FEMALE' | 'UNSPECIFIED' | null;
}

/** 关注/粉丝统计 */
export interface RelationCounts {
  following: number;
  followers: number;
}

/** 公开用户摘要信息 */
export interface PublicUser {
  id: number;
  publicId: number;
  username: string;
  avatar: string | null;
  description: string | null;
  isFollowing: boolean;
}

export type WatchStatus = 'PREVIEW' | 'LOCKED' | 'UNLOCKED' | 'FREE';
export type WatchPhase = 'CHECKING' | 'PREVIEW' | 'OPEN' | 'PAYWALL' | 'SYNCING' | 'UNAVAILABLE';

/** 付费/试看观看状态快照 */
export interface WatchAccess {
  freePreviewSeconds: number;
  watchedUnpaidSeconds: number;
  secondsRemaining: number;
  unlocked: boolean;
  unlockPriceCoins: number | null;
  status: WatchStatus;
}

export interface HeartbeatBatch {
  requestId: string;
  deltaSeconds: number;
}

/** 直播间实时动态行（公屏消息或入场通知） */
export interface RoomActivityLine {
  id: string;
  username: string;
  text: string;
  entry: boolean;
  time: string;
}

/** 直播间实时活跃状态 */
export interface LiveRoomActivity {
  viewers: number | null;
  viewerIds: number[];
  giftCoins: number | null;
  diamonds: number | null;
  lines: RoomActivityLine[];
}

/** 礼物贡献榜成员 */
export interface RoomRankPerson {
  id: number;
  name: string;
  avatar: string | null;
  coins: number;
}

/** 送礼订单回执 */
export interface GiftReceipt {
  giftOrderId: string;
  requestId: string;
  creatorId: number;
  liveSessionId: number;
  matchId: number;
  giftId: string;
  giftName: string;
  quantity: number;
  chargedCoins: number;
  status: string;
  rejectCode: string;
  createdAt: string;
}

export interface GiftHistory {
  orders: GiftReceipt[];
  nextCursor: string;
}

/** 待核实/幂等送礼草稿（用于网络异常后核查，不重扣金币） */
export interface PendingGift {
  payload: string;
  giftName: string;
  coins: number;
  hostName: string;
}

/** 充值记录 */
export interface RechargeOrder {
  id: string;
  coins: number;
  amountFen: number;
  status: string;
  createdAt: string;
  balanceAfter?: number;
  source?: string;
}

/** Socket.IO 房间礼物广播 */
export interface RoomGiftBroadcast {
  roomId: string;
  requestId: string;
  giftId: string;
  viewerId: number;
  quantity: number;
}

/** 演播室演示预览房间 */
export interface DemoPreviewRoom {
  id: string;
  title: string;
  host: string;
  videoUrl: string;
  posterUrl: string;
  viewers: number;
  welcome: string;
  multi?: boolean;
}

/** 直播场次统计数据（主播视角） */
export interface LiveStats {
  giftCoins: number;
  rewardDiamonds: number;
  peakViewers?: number;
}

/** 直播结束结算汇总 */
export interface LiveSettlement {
  liveSessionId: number;
  giftCoins: number;
  rewardDiamonds: number;
  watchUnlockCoins: number;
  durationSeconds: number;
  startedAt: string;
  endedAt: string;
  supportersCount: number;
}

export type CohostMode = 'AUDIO' | 'VIDEO';

/** 连麦申请/在线连麦成员 */
export interface CohostRow {
  id: number;
  userId: number;
  username: string;
  avatar: string | null;
  mode: CohostMode;
  status: string;
  muted: boolean;
}

/** 直播 PK 实时比分 */
export interface LiveMatchScore {
  matchId: number;
  status: string;
  durationMinutes: number;
  startsAt: string;
  endsAt: string;
  initiatorLiveId: number;
  initiatorCreatorId: number;
  opponentLiveId: number;
  opponentCreatorId: number;
  initiatorDiamonds: number;
  opponentDiamonds: number;
  winnerCreatorId: number | null;
}

/** 收到的 PK 邀请 */
export interface MatchInvitation {
  id: string;
  initiatorLiveId: number;
  initiatorCreatorId: number;
  opponentLiveId: number;
  opponentCreatorId: number;
  durationMinutes: number;
  status: string;
  matchId: number | null;
  createdAt: string;
}

/** 动态条目 */
export interface MomentPost {
  id: string;
  userId: number;
  username: string;
  avatar: string | null;
  content: string;
  mediaKind: 'image' | 'video' | null;
  mediaPath: string | null;
  reviewStatus: string;
  reviewReason?: string | null;
  hidden: boolean;
  likeCount: number;
  commentCount: number;
  favoriteCount: number;
  isLiked: boolean;
  isFavorited: boolean;
  isFollowing: boolean;
  createdAt: string;
}

/** 动态评论与二级回复 */
export interface MomentComment {
  id: string;
  parentId: string | null;
  userId: number;
  username: string;
  avatar: string | null;
  content: string;
  mediaPath: string | null;
  replyCount: number;
  replyToUsername: string | null;
  isMine: boolean;
  createdAt: string;
}

/** 动态互动通知（点赞/评论/回复） */
export interface MomentInteraction {
  id: string;
  type: 'like' | 'comment' | 'reply' | string;
  actorId: number;
  actorName: string;
  actorAvatar: string | null;
  content: string | null;
  createdAt: string;
  moment: {
    id: string;
    userId: number;
    content: string;
    authorName: string;
    authorAvatar: string | null;
    mediaKind: string | null;
    mediaPath: string | null;
    commentCount: number;
  };
}

/** 今日动态互动任务进度 */
export interface MomentDailyProgress {
  published: number;
  liked: number;
  commented: number;
}

/** 每日签到状态 */
export interface DailyCheckinStatus {
  today: string;
  checkedIn: boolean;
  streakDays: number;
  rewardConfigured: boolean;
}

/** 联系人分页列表 */
export interface RelationsPage {
  users: Array<PublicUser & { isFollower?: boolean }>;
  nextCursor: string;
}

/** 访客条目 */
export interface ProfileVisitor {
  user: PublicUser;
  lastSeenAt: string;
}

/** 蜜友分组 */
export interface CloseFriendsData {
  friends: Array<{ user: PublicUser; createdAt: string }>;
  incoming: Array<{ user: PublicUser; createdAt: string }>;
  outgoing: Array<{ user: PublicUser; createdAt: string }>;
}

/** 拉黑用户条目 */
export interface BlockedUserItem {
  user: PublicUser;
  blockedAt: string;
}

/** 平台公告条目 */
export interface PlatformAnnouncement {
  id: string;
  title: string;
  summary: string;
  content: string;
  createdAt: string;
  readAt: string | null;
}

/** 系统通知条目 */
export interface UserNotificationItem {
  id: string;
  kind: string;
  actorId: string | null;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

/** 消息提醒偏好开关 */
export interface NotificationPreferences {
  messages: boolean;
  visitors: boolean;
  announcements: boolean;
  marketing: boolean;
}

/** OpenIM 登录会话凭证 */
export interface OpenImCredentials {
  userId: string;
  token: string;
  wsUrl: string;
  apiUrl: string;
  platformId: number;
  supportUserId: string;
  supportUsername: string;
}

/** 私信小视频元信息 */
export interface DmVideoMeta {
  videoId: string;
  senderId: string;
  recipientId: string;
  title: string;
  priceCoins: number;
  durationSec: number;
  unlocked: boolean;
  playable: boolean;
  status: string;
  createdAt: string;
}

export type DmCallMode = 'video' | 'voice';

/** LiveKit 1v1 音视频通话状态 */
export interface DmCallSession {
  callId: string;
  peerId: string;
  peerName: string;
  peerAvatar: string | null;
  mode: DmCallMode;
  direction: 'outgoing' | 'incoming';
  status: string;
  priceCoins: number;
  livekitUrl: string;
  livekitToken: string;
  roomName: string;
}

/** 主播入驻申请 */
export interface CreatorApplicationRow {
  reviewId: string;
  status: string;
  content: string;
  evidenceReference: string;
  decisionReason: string;
  createdAt: string;
}

/** 主播数据中心汇总 */
export interface CreatorDashboard {
  availableDiamonds: number;
  pendingDiamonds: number;
  lifetimeDiamonds: number;
  totalSessions: number;
  totalGiftCoins: number;
}

/** 提现收益兑换规则 */
export interface CreatorMoneyRules {
  withdrawalsEnabled: boolean;
  diamondUnits: number;
  fiatFen: number;
  platformFeeBps: number;
  minimumDiamonds: number;
  payoutMethods: string[];
}

/** 主播收益明细 */
export interface CreatorIncomeRow {
  id: string;
  source: string;
  diamonds: number;
  coins: number;
  description: string;
  createdAt: string;
}

/** 主播场次记录 */
export interface CreatorSessionRow {
  liveSessionId: number;
  startedAt: string;
  endedAt: string | null;
  durationSeconds: number;
  giftCoins: number;
  rewardDiamonds: number;
  peakViewers: number;
}

/** 主播守护支持者（近7日） */
export interface CreatorSupporter {
  userId: number;
  username: string;
  avatar: string | null;
  coins: number;
  gifts: number;
}

/** 排行榜条目 */
export interface RankingEntry {
  userId: number;
  username?: string;
  avatar?: string | null;
  value: number;
  gifts: number;
}

/** 实名认证状态 */
export interface IdentityVerificationStatus {
  enabled: boolean;
  status: string;
  requestId?: string;
}

/** 邀请好友概览 */
export interface ReferralProfile {
  code: string;
  redeemedCode: string | null;
  invitedCount: number;
  rewardCoins: number;
}

export interface ReferralRewardRow {
  id: string;
  inviteeId: number;
  coins: number;
  createdAt: string;
}

/** 贵族等级配置与我的贵族 */
export interface NobleLevelItem {
  level: number;
  name: string;
  description: string;
  priceCoins: number;
  durationDays: number;
  enabled: boolean;
}

export interface NobleMembershipInfo {
  id: string;
  level: number;
  status: string;
  expiresAt: string | null;
  levelInfo: NobleLevelItem | null;
}

/** 装扮商城项 */
export interface CostumeItemInfo {
  id: string;
  category: string;
  name: string;
  description: string;
  assetUrl: string;
  priceCoins: number;
}

export interface UserCostumeInfo {
  id: string;
  costumeId: string;
  equipped: boolean;
  costume: CostumeItemInfo;
}

/** 公会概览 */
export interface GuildInfo {
  id: string;
  ownerId: number;
  name: string;
  description: string;
  status: string;
  memberCount: number;
  owner: { id: number; username: string; avatar: string | null } | null;
}

/** 平台资质公开信息 */
export interface PlatformQualificationInfo {
  configured: boolean;
  qualification: {
    platform_name: string | null;
    subject_name: string | null;
    registration_number: string | null;
    office_address: string | null;
    contact_email: string | null;
    icp_record: string | null;
    network_culture_license: string | null;
    live_service_license: string | null;
  } | null;
}

/** 运营概览与运营工作台数据 */
export interface OperationsSummary {
  users: number;
  disabledUsers: number;
  listedRooms: number;
  pendingOrders: number;
  creditedOrders: number;
  observedAt: string;
}

export interface OperationsUserRow {
  id: number;
  publicId: number;
  username: string;
  avatar: string | null;
  status: number;
  createdAt: string;
}

export interface ModerationLive {
  id: string;
  creatorId: string;
  startedAt: string;
}

export interface ModerationAction {
  id: string;
  liveId: string;
  operatorId: string;
  reason: string;
  requestId: string;
  createdAt: string;
}

export interface OpsMomentRow {
  id: string;
  userId: number;
  username: string;
  content: string;
  mediaKind: string | null;
  reviewStatus: string;
  reviewVersion: number;
  reviewReason: string;
  visible: boolean;
  hidden: boolean;
  createdAt: string;
}
