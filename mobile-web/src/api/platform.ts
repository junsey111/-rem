import {
  newUuidV4,
  PlatformHttpError,
  postBinaryWithMeta,
  requestObject,
  requestValue,
  resolveHttpProxyUrl,
  resolveWsProxyUrl,
  uploadBinary,
} from '@/api/client';
import {
  parseGiftRow,
  parseLiveDirectory,
  parseWatchAccess,
} from '@/services/parsers';
import type {
  BilldRoom,
  BlockedUserItem,
  CloseFriendsData,
  CohostMode,
  CohostRow,
  CostumeItemInfo,
  CreatorApplicationRow,
  CreatorDashboard,
  CreatorIncomeRow,
  CreatorMoneyRules,
  CreatorSessionRow,
  CreatorSupporter,
  DailyCheckinStatus,
  DmCallMode,
  DmVideoMeta,
  Gift,
  GiftHistory,
  GiftReceipt,
  GuildInfo,
  IdentityVerificationStatus,
  LiveMatchScore,
  LiveRoomActivity,
  LiveSettlement,
  LiveStats,
  MatchInvitation,
  ModerationAction,
  ModerationLive,
  MomentComment,
  MomentDailyProgress,
  MomentInteraction,
  MomentPost,
  NobleLevelItem,
  NobleMembershipInfo,
  NotificationPreferences,
  OpenImCredentials,
  OperationsSummary,
  OperationsUserRow,
  OpsMomentRow,
  PendingGift,
  PlatformAnnouncement,
  PlatformQualificationInfo,
  ProfileVisitor,
  PublicUser,
  RankingEntry,
  RechargeOrder,
  ReferralProfile,
  ReferralRewardRow,
  RelationCounts,
  RelationsPage,
  RoomActivityLine,
  RoomRankPerson,
  UserCostumeInfo,
  UserLevel,
  UserNotificationItem,
  UserProfile,
  UserSession,
  Wallet,
  WatchAccess,
} from '@/types/platform';

function parsePublicUser(raw: Record<string, unknown>): PublicUser {
  const id = Number(raw.id || 0);
  const rawPublicId = Number(raw.public_id || 0);
  return {
    id,
    publicId: rawPublicId >= 100000 && rawPublicId <= 999999 ? rawPublicId : id,
    username: String(raw.username || ''),
    avatar: typeof raw.avatar === 'string' && raw.avatar.trim() ? raw.avatar : null,
    description: typeof raw.desc === 'string' && raw.desc.trim() ? raw.desc : null,
    isFollowing: Boolean(raw.is_following),
  };
}

function parseGiftReceipt(data: Record<string, unknown>): GiftReceipt {
  return {
    giftOrderId: String(data.gift_order_id || ''),
    requestId: String(data.request_id || ''),
    creatorId: Number(data.creator_id || 0),
    liveSessionId: Number(data.live_session_id || 0),
    matchId: Number(data.match_id || 0),
    giftId: String(data.gift_id || ''),
    giftName: String(data.gift_name || ''),
    quantity: Number(data.quantity || 1),
    chargedCoins: Number(data.charged_coins || 0),
    status: String(data.status || ''),
    rejectCode: String(data.reject_code || ''),
    createdAt: String(data.created_at || ''),
  };
}

export const platformApi = {
  /** 获取当前登录用户信息（补齐 id / publicId / avatar） */
  async me(token: string): Promise<UserSession> {
    const data = await requestObject('/user/me', { token });
    const id = Number(data.id || 0);
    if (id <= 0) throw new PlatformHttpError(500, '登录状态有效，但服务端没有返回账号 ID');
    const rawPublicId = Number(data.public_id || 0);
    return {
      id,
      publicId: rawPublicId >= 100000 && rawPublicId <= 999999 ? rawPublicId : id,
      username: String(data.username || ''),
      token,
      avatar: typeof data.avatar === 'string' && data.avatar.trim() ? data.avatar : null,
    };
  },

  /** 用户名密码登录 */
  async login(username: string, password: string): Promise<UserSession> {
    const token = await requestValue<string>('/user/login', {
      method: 'POST',
      body: { username: username.trim(), password },
      allowUnauthorizedCallback: false,
    });
    if (typeof token !== 'string' || !token.trim()) {
      throw new PlatformHttpError(500, '服务端未返回登录凭证');
    }
    return this.me(token);
  },

  /** 发送邮箱验证码（register | login | bind） */
  async sendEmailCode(email: string, purpose: 'register' | 'login' | 'bind', token?: string) {
    await requestValue('/user/email/code', {
      method: 'POST',
      token,
      body: { email: email.trim(), purpose },
      allowUnauthorizedCallback: purpose === 'bind',
    });
  },

  /** 邮箱验证码登录 */
  async emailLogin(email: string, code: string): Promise<UserSession> {
    const token = await requestValue<string>('/user/email/login', {
      method: 'POST',
      body: { email: email.trim(), code: code.trim() },
      allowUnauthorizedCallback: false,
    });
    if (typeof token !== 'string' || !token.trim()) {
      throw new PlatformHttpError(500, '服务端未返回登录凭证');
    }
    return this.me(token);
  },

  /** 邮箱验证码注册并自动登录返回完整会话 */
  async registerAndLogin(
    username: string,
    password: string,
    email: string,
    code: string,
  ): Promise<UserSession> {
    await requestObject('/user/create', {
      method: 'POST',
      body: {
        username: username.trim(),
        password,
        email: email.trim(),
        code: code.trim(),
      },
      allowUnauthorizedCallback: false,
    });
    return this.login(username, password);
  },

  /** 退出登录 */
  async logout(token: string) {
    await requestValue('/user/logout', { method: 'POST', token, body: {} });
  },

  /** 修改密码 */
  async changePassword(token: string, oldPassword: string, newPassword: string) {
    await requestValue('/user/password', {
      method: 'POST',
      token,
      body: { oldpwd: oldPassword, newpwd: newPassword },
    });
  },

  /** 查询已绑定邮箱 */
  async boundEmail(token: string): Promise<string | null> {
    const data = await requestObject('/user/email/binding', { token });
    return typeof data.email === 'string' && data.email.trim() ? data.email.trim() : null;
  },

  /** 绑定邮箱 */
  async bindEmail(token: string, email: string, code: string) {
    await requestValue('/user/email/bind', {
      method: 'POST',
      token,
      body: { email: email.trim(), code: code.trim() },
    });
  },

  /** 检查是否有运营工作台权限 */
  async canManageOperations(token: string): Promise<boolean> {
    try {
      const data = await requestObject('/operations/access', { token });
      return Boolean(data.can_manage);
    } catch {
      return false;
    }
  },

  /** 获取在线直播间列表 */
  async liveRooms(): Promise<BilldRoom[]> {
    const data = await requestObject('/live/list');
    return parseLiveDirectory(data);
  },

  /** 获取直播间实时动态（观众数、进入提示、公屏评论） */
  async roomActivity(token: string, roomId: string, isHost = false): Promise<LiveRoomActivity> {
    const data = await requestObject(`/rooms/${encodeURIComponent(roomId)}/activity`, { token });
    const rawMessages = Array.isArray(data.messages) ? data.messages : [];
    const rawEntries = Array.isArray(data.entries) ? data.entries : [];
    const rawViewers = Array.isArray(data.viewers) ? data.viewers : [];

    const lines: RoomActivityLine[] = [];
    for (const row of rawMessages) {
      if (!row || typeof row !== 'object') continue;
      const m = row as Record<string, unknown>;
      lines.push({
        id: `message-${String(m.id || '')}`,
        username: String(m.username || '观众'),
        text: String(m.text || ''),
        entry: false,
        time: String(m.created_at || ''),
      });
    }
    for (const row of rawEntries) {
      if (!row || typeof row !== 'object') continue;
      const e = row as Record<string, unknown>;
      lines.push({
        id: String(e.id || `entry-${e.username || ''}`),
        username: String(e.username || '新观众'),
        text: '进入直播间',
        entry: true,
        time: String(e.created_at || ''),
      });
    }
    lines.sort((a, b) => a.time.localeCompare(b.time));

    let giftCoins: number | null = null;
    let diamonds: number | null = null;
    if (isHost) {
      try {
        const stats = await requestObject(`/revenue/lives/${encodeURIComponent(roomId)}/stats`, { token });
        giftCoins = Number(stats.gift_coins ?? 0);
        diamonds = Number(stats.reward_diamonds ?? 0);
      } catch {
        // 统计接口异常不阻断房间观看
      }
    }

    const viewerIds = rawViewers
      .map((v) => Number((v as Record<string, unknown>)?.user_id || 0))
      .filter((id) => id > 0);

    return {
      viewers: typeof data.viewer_count === 'number' ? data.viewer_count : viewerIds.length,
      viewerIds,
      giftCoins,
      diamonds,
      lines: lines.slice(-30),
    };
  },

  /** 发送直播间公屏发言 */
  async sendRoomMessage(token: string, roomId: string, text: string) {
    await requestObject(`/rooms/${encodeURIComponent(roomId)}/messages`, {
      method: 'POST',
      token,
      body: { request_id: newUuidV4(), text: text.trim() },
    });
  },

  /** 查询直播间礼物贡献榜 */
  async roomContributors(
    token: string,
    roomId: string,
    period: 'daily' | 'weekly' | 'monthly' = 'daily',
    limit = 30,
  ): Promise<RoomRankPerson[]> {
    const data = await requestObject(
      `/revenue/lives/${encodeURIComponent(roomId)}/contributors?limit=${limit}&period=${period}`,
      { token },
    );
    const contributors = Array.isArray(data.contributors) ? data.contributors : [];
    const results: RoomRankPerson[] = [];
    for (const row of contributors) {
      if (!row || typeof row !== 'object') continue;
      const item = row as Record<string, unknown>;
      const id = Number(item.viewer_id || 0);
      const coins = Number(item.coins || 0);
      let name = `用户 ${id}`;
      let avatar: string | null = null;
      try {
        const users = await this.searchUsers(token, String(id));
        const match = users.find((u) => u.id === id);
        if (match) {
          name = match.username;
          avatar = match.avatar;
        }
      } catch {
        // 搜索资料失败保留兜底展示名
      }
      results.push({ id, name, avatar, coins });
    }
    return results;
  },

  /** 批量查询房间内在线观众资料 */
  async roomViewerProfiles(token: string, viewerIds: number[]): Promise<PublicUser[]> {
    const users: PublicUser[] = [];
    const uniqueIds = Array.from(new Set(viewerIds)).slice(0, 30);
    await Promise.all(
      uniqueIds.map(async (id) => {
        try {
          const found = await this.searchUsers(token, String(id));
          const exact = found.find((u) => u.id === id);
          if (exact) users.push(exact);
        } catch {
          // 忽略单个用户检索失败
        }
      }),
    );
    return users;
  },

  /** 查询观看权限/试看状态 */
  async watchAccess(token: string, liveId: string): Promise<WatchAccess> {
    const data = await requestObject(`/revenue/lives/${encodeURIComponent(liveId)}/watch-access`, {
      token,
    });
    return parseWatchAccess(data);
  },

  /** 上报观看试看心跳（幂等） */
  async watchHeartbeat(
    token: string,
    liveId: string,
    requestId: string,
    deltaSeconds: number,
  ): Promise<WatchAccess> {
    const data = await requestObject(`/revenue/lives/${encodeURIComponent(liveId)}/watch-heartbeat`, {
      method: 'POST',
      token,
      body: { request_id: requestId, delta_seconds: deltaSeconds },
    });
    return parseWatchAccess(data);
  },

  /** 解锁付费直播间（幂等） */
  async watchUnlock(token: string, liveId: string, requestId: string): Promise<WatchAccess> {
    const data = await requestObject(`/revenue/lives/${encodeURIComponent(liveId)}/watch-unlock`, {
      method: 'POST',
      token,
      body: { request_id: requestId },
    });
    return parseWatchAccess(data);
  },

  /** 礼物目录（公开） */
  async giftCatalog(): Promise<Gift[]> {
    const data = await requestObject('/revenue/gifts');
    const rows = Array.isArray(data.gifts) ? data.gifts : [];
    return rows
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      .map(parseGiftRow);
  },

  /** 钱包余额 */
  async wallet(token: string): Promise<Wallet> {
    const data = await requestObject('/revenue/wallet', { token });
    return { balance: Number(data.balance ?? 0) };
  },

  /** 发送礼物 */
  async sendGift(token: string, submission: PendingGift): Promise<Wallet> {
    const body = JSON.parse(submission.payload) as Record<string, unknown>;
    const data = await requestObject('/revenue/gifts/send', {
      method: 'POST',
      token,
      body,
    });
    if (!data.accepted || data.new_balance === undefined) {
      throw new PlatformHttpError(500, '送礼结果尚未确认，请点击核实');
    }
    return { balance: Number(data.new_balance) };
  },

  /** 按 requestId 核实礼物订单 */
  async giftReceipt(token: string, requestId: string): Promise<GiftReceipt | null> {
    try {
      const data = await requestObject(`/revenue/gift-orders/${encodeURIComponent(requestId)}`, {
        token,
      });
      return parseGiftReceipt(data);
    } catch (err) {
      if (err instanceof PlatformHttpError && err.statusCode === 404) return null;
      throw err;
    }
  },

  /** 历史送礼记录 */
  async giftHistory(token: string, before = ''): Promise<GiftHistory> {
    const qs = before ? `?before_id=${encodeURIComponent(before)}` : '';
    const data = await requestObject(`/revenue/gift-orders${qs}`, { token });
    const rows = Array.isArray(data.orders) ? data.orders : [];
    return {
      orders: rows
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
        .map(parseGiftReceipt),
      nextCursor: String(data.next_before_id || ''),
    };
  },

  /** 创建支付宝 H5 充值订单并获取跳转链接 */
  async alipayRechargeUrl(token: string, coins: number): Promise<{ payUrl: string; requestId: string }> {
    const data = await requestObject(`/alipay/recharge?coins=${coins}`, { token });
    return {
      payUrl: String(data.payUrl || ''),
      requestId: String(data.requestId || ''),
    };
  },

  /** 查询已入账金币充值记录 */
  async rechargeOrders(token: string): Promise<RechargeOrder[]> {
    const data = await requestObject('/revenue/recharges', { token });
    const rows = Array.isArray(data.records) ? data.records : [];
    return rows
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      .map((row) => ({
        id: String(row.request_id || ''),
        coins: Number(row.coins || 0),
        amountFen: Number(row.coins || 0),
        status: 'CREDITED',
        createdAt: String(row.created_at || ''),
        balanceAfter: Number(row.balance_after ?? 0),
        source: String(row.source || ''),
      }));
  },

  /** 观众与主播等级 */
  async userLevel(token: string): Promise<UserLevel> {
    const data = await requestObject('/revenue/level', { token });
    return {
      viewerLevel: Number(data.viewer_level ?? 0),
      creatorLevel: Number(data.creator_level ?? 0),
      viewerPoints: Number(data.viewer_points ?? 0),
      creatorPoints: Number(data.creator_points ?? 0),
      viewerNextLevelPoints: Number(data.viewer_next_level_points ?? 0),
      creatorNextLevelPoints: Number(data.creator_next_level_points ?? 0),
    };
  },

  /** 读取个人年龄/性别资料 */
  async profile(token: string): Promise<UserProfile> {
    const data = await requestObject('/revenue/profile', { token });
    const rawGender = typeof data.gender === 'string' ? data.gender.toUpperCase() : null;
    return {
      age: data.age_years === null || data.age_years === undefined ? null : Number(data.age_years),
      region: data.region_code === null || data.region_code === undefined ? null : String(data.region_code),
      source: String(data.source || ''),
      gender: rawGender === 'MALE' || rawGender === 'FEMALE' ? rawGender : 'UNSPECIFIED',
    };
  },

  /** 更新年龄、性别与可选地区代码 */
  async saveProfile(
    token: string,
    age: number,
    gender: 'MALE' | 'FEMALE',
    regionCode?: string,
  ): Promise<UserProfile> {
    const cleanRegion = regionCode?.trim().toUpperCase();
    const data = await requestObject('/revenue/profile', {
      method: 'PUT',
      token,
      body: {
        age_years: age,
        gender,
        ...(cleanRegion ? { region_code: cleanRegion } : {}),
      },
    });
    const rawGender = typeof data.gender === 'string' ? data.gender.toUpperCase() : null;
    return {
      age: data.age_years === null || data.age_years === undefined ? null : Number(data.age_years),
      region: data.region_code === null || data.region_code === undefined ? null : String(data.region_code),
      source: String(data.source || ''),
      gender: rawGender === 'MALE' || rawGender === 'FEMALE' ? rawGender : 'UNSPECIFIED',
    };
  },

  /** 上传个人主页背景封面 */
  async uploadProfileCover(token: string, file: Blob): Promise<string> {
    const data = await uploadBinary('/user/profile-cover', token, file);
    return String(data.cover_path || '');
  },

  /** 关注与粉丝总数 */
  async relationCounts(token: string): Promise<RelationCounts> {
    const data = await requestObject('/user/relation-counts', { token });
    return {
      following: Number(data.following ?? 0),
      followers: Number(data.followers ?? 0),
    };
  },

  /** 搜索用户 */
  async searchUsers(token: string, query: string): Promise<PublicUser[]> {
    const data = await requestObject('/user/search', {
      method: 'POST',
      token,
      body: { query },
    });
    const rows = Array.isArray(data.users) ? data.users : [];
    return rows
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      .map(parsePublicUser);
  },

  /** 推荐交友用户 */
  async recommendedUsers(
    token: string,
    filters: { gender?: 'MALE' | 'FEMALE'; ageMin?: number; ageMax?: number; sameRegion?: boolean } = {},
  ): Promise<PublicUser[]> {
    const params = new URLSearchParams();
    if (filters.gender) params.set('gender', filters.gender);
    if (filters.ageMin !== undefined) params.set('age_min', String(filters.ageMin));
    if (filters.ageMax !== undefined) params.set('age_max', String(filters.ageMax));
    if (filters.sameRegion) params.set('region', 'same');
    const qs = params.toString();
    const data = await requestObject(`/user/recommendations${qs ? `?${qs}` : ''}`, { token });
    const rows = Array.isArray(data.users) ? data.users : [];
    return rows
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      .map(parsePublicUser);
  },

  /** 关注 / 取消关注用户 */
  async setFollowing(token: string, targetUserId: number, follow: boolean): Promise<boolean> {
    const data = await requestObject(follow ? '/user/follow' : '/user/unfollow', {
      method: 'POST',
      token,
      body: { user_id: targetUserId },
    });
    return Boolean(data.is_following);
  },

  // ==================== 开播、封面、连麦、PK、结案 ====================

  /** 读取我已上传的开播封面路径 */
  async myLiveCover(token: string): Promise<string | null> {
    const data = await requestObject('/live/cover/me', { token });
    return typeof data.cover_path === 'string' && data.cover_path.trim() ? data.cover_path : null;
  },

  /** 上传直播间封面（3MB 以内静态图） */
  async uploadLiveCover(token: string, file: Blob): Promise<string> {
    const data = await uploadBinary('/live/cover', token, file, { method: 'PUT' });
    return String(data.cover_path || '');
  },

  /** 申请新的服务端 live_session_id 开始直播 */
  async startLiveSession(token: string, campaignId?: number | null): Promise<number> {
    const data = await requestObject('/revenue/lives/start', {
      method: 'POST',
      token,
      body: campaignId ? { campaign_id: campaignId } : {},
    });
    const id = Number(data.live_session_id || 0);
    if (!id) throw new PlatformHttpError(500, '未能创建直播场次');
    return id;
  },

  /** 调整本场直播收费门槛（0 表示免费） */
  async updateWatchPrice(token: string, liveId: string, unlockPriceCoins: number): Promise<void> {
    await requestObject(`/revenue/lives/${encodeURIComponent(liveId)}/watch-price`, {
      method: 'PUT',
      token,
      body: { unlock_price_coins: unlockPriceCoins },
    });
  },

  /** 查询直播间统计 */
  async liveStats(token: string, liveId: string): Promise<LiveStats> {
    const data = await requestObject(`/revenue/lives/${encodeURIComponent(liveId)}/stats`, {
      token,
    });
    return {
      giftCoins: Number(data.gift_coins ?? 0),
      rewardDiamonds: Number(data.reward_diamonds ?? 0),
      peakViewers: data.peak_viewers !== undefined ? Number(data.peak_viewers) : undefined,
    };
  },

  /** 主播主动下播 */
  async closeLiveSession(token: string, liveId: string): Promise<void> {
    await requestObject(`/revenue/lives/${encodeURIComponent(liveId)}/close`, {
      method: 'POST',
      token,
      body: {},
    });
  },

  /** 获取下播结算账单 */
  async liveSettlement(token: string, liveId: string): Promise<LiveSettlement> {
    const data = await requestObject(`/revenue/lives/${encodeURIComponent(liveId)}/settlement`, {
      token,
    });
    return {
      liveSessionId: Number(data.live_session_id ?? liveId),
      giftCoins: Number(data.gift_coins ?? data.total_gift_coins ?? 0),
      rewardDiamonds: Number(data.reward_diamonds ?? data.total_diamonds ?? 0),
      watchUnlockCoins: Number(data.watch_unlock_coins ?? 0),
      durationSeconds: Number(data.duration_seconds ?? 0),
      startedAt: String(data.started_at || ''),
      endedAt: String(data.ended_at || ''),
      supportersCount: Number(data.supporters_count ?? data.gift_contributors ?? 0),
    };
  },

  /** 获取 LiveKit 媒体房 Token（自动走同源 /livekit 代理以兼容 HTTPS） */
  async liveKitToken(
    token: string,
    liveSessionId: string,
    matchId?: number | null,
  ): Promise<{ url: string; token: string }> {
    const data = await requestObject('/livekit/token', {
      method: 'POST',
      token,
      body: {
        live_session_id: liveSessionId,
        ...(matchId ? { match_id: matchId } : {}),
      },
    });
    return {
      url: resolveWsProxyUrl(String(data.url || ''), '/livekit'),
      token: String(data.token || ''),
    };
  },

  /** 读取连麦列表与开关 */
  async cohostRequests(
    token: string,
    liveId: string,
  ): Promise<{ enabled: boolean; requests: CohostRow[] }> {
    const data = await requestObject(`/revenue/cohosts/${encodeURIComponent(liveId)}`, { token });
    const rows = Array.isArray(data.requests) ? data.requests : [];
    return {
      enabled: data.enabled !== false,
      requests: rows
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
        .map((r) => ({
          id: Number(r.id || r.cohost_id || 0),
          userId: Number(r.user_id || 0),
          username: String(r.username || `用户${r.user_id || ''}`),
          avatar: typeof r.avatar === 'string' && r.avatar.trim() ? r.avatar : null,
          mode: String(r.mode || 'AUDIO').toUpperCase() === 'VIDEO' ? 'VIDEO' : 'AUDIO',
          status: String(r.status || 'PENDING').toUpperCase(),
          muted: Boolean(r.muted || String(r.status || '').toUpperCase() === 'MUTED'),
        })),
    };
  },

  /** 观众发起连麦申请 */
  async applyCohost(
    token: string,
    liveId: string,
    requestId: string,
    mode: CohostMode,
  ): Promise<void> {
    await requestObject(`/revenue/cohosts/${encodeURIComponent(liveId)}`, {
      method: 'POST',
      token,
      body: { request_id: requestId, mode },
    });
  },

  /** 主播/参与者执行连麦动作（ACCEPT / REJECT / MUTE / UNMUTE / REMOVE / LEAVE） */
  async cohostAction(
    token: string,
    liveId: string,
    cohostId: number,
    requestId: string,
    action: 'ACCEPT' | 'REJECT' | 'MUTE' | 'UNMUTE' | 'REMOVE' | 'LEAVE',
  ): Promise<void> {
    await requestObject(`/revenue/cohosts/${encodeURIComponent(liveId)}/${cohostId}`, {
      method: 'POST',
      token,
      body: { request_id: requestId, action },
    });
  },

  /** 解析直播 PK 比分对象 */
  parseMatch(raw: Record<string, unknown>): LiveMatchScore {
    return {
      matchId: Number(raw.match_id || 0),
      status: String(raw.status || ''),
      durationMinutes: Number(raw.duration_minutes || 5),
      startsAt: String(raw.starts_at || ''),
      endsAt: String(raw.ends_at || ''),
      initiatorLiveId: Number(raw.live_session_id || raw.initiator_live_session_id || 0),
      initiatorCreatorId: Number(raw.creator_id || raw.initiator_creator_id || 0),
      opponentLiveId: Number(raw.opponent_live_session_id || 0),
      opponentCreatorId: Number(raw.opponent_creator_id || 0),
      initiatorDiamonds: Number(raw.creator_diamonds ?? raw.initiator_diamonds ?? 0),
      opponentDiamonds: Number(raw.opponent_diamonds ?? 0),
      winnerCreatorId:
        raw.winner_creator_id === null || raw.winner_creator_id === undefined
          ? null
          : Number(raw.winner_creator_id),
    };
  },

  /** 获取当前直播所在 PK 状态 */
  async liveMatch(token: string, liveId: string): Promise<LiveMatchScore | null> {
    try {
      const data = await requestObject(`/revenue/lives/${encodeURIComponent(liveId)}/match`, {
        token,
      });
      if (!data.match_id) return null;
      return this.parseMatch(data);
    } catch {
      return null;
    }
  },

  /** 查询 PK 实时比分 */
  async matchScore(token: string, matchId: number): Promise<LiveMatchScore> {
    const data = await requestObject(`/revenue/matches/${matchId}/score`, { token });
    return this.parseMatch(data);
  },

  /** 提前结束 PK */
  async closeMatch(token: string, matchId: number): Promise<void> {
    await requestObject(`/revenue/matches/${matchId}/close`, {
      method: 'POST',
      token,
      body: {},
    });
  },

  /** 读取待处理 PK 邀请 */
  async matchInvitations(token: string): Promise<MatchInvitation[]> {
    const data = await requestObject('/revenue/match-invitations', { token });
    const rows = Array.isArray(data.invitations) ? data.invitations : [];
    return rows
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      .map((r) => ({
        id: String(r.invitation_id || r.id || ''),
        initiatorLiveId: Number(r.live_session_id || r.initiator_live_session_id || 0),
        initiatorCreatorId: Number(r.creator_id || r.initiator_creator_id || 0),
        opponentLiveId: Number(r.opponent_live_session_id || 0),
        opponentCreatorId: Number(r.opponent_creator_id || 0),
        durationMinutes: Number(r.duration_minutes || 5),
        status: String(r.status || 'PENDING'),
        matchId: r.match_id ? Number(r.match_id) : null,
        createdAt: String(r.created_at || ''),
      }));
  },

  /** 发起 PK 邀请 */
  async sendMatchInvitation(
    token: string,
    liveSessionId: number,
    opponentLiveSessionId: number,
    durationMinutes = 5,
  ): Promise<void> {
    await requestObject('/revenue/match-invitations', {
      method: 'POST',
      token,
      body: {
        live_session_id: liveSessionId,
        opponent_live_session_id: opponentLiveSessionId,
        duration_minutes: durationMinutes,
      },
    });
  },

  /** 响应 PK 邀请（接受或拒绝） */
  async respondMatchInvitation(token: string, invitationId: string, accept: boolean): Promise<void> {
    await requestObject(`/revenue/match-invitations/${encodeURIComponent(invitationId)}/respond`, {
      method: 'POST',
      token,
      body: { accept },
    });
  },

  // ==================== 动态、短视频、评论与互动 ====================

  parseMomentRow(row: Record<string, unknown>): MomentPost {
    const author =
      row.author && typeof row.author === 'object'
        ? (row.author as Record<string, unknown>)
        : {};
    const mediaKindRaw = row.media_kind;
    const mediaKind =
      mediaKindRaw === 'image' || mediaKindRaw === 'video' ? mediaKindRaw : null;
    return {
      id: String(row.id || ''),
      userId: Number(row.user_id || author.id || 0),
      username: String(author.username || row.username || '用户'),
      avatar:
        typeof author.avatar === 'string' && author.avatar.trim() ? author.avatar : null,
      content: String(row.content || ''),
      mediaKind,
      mediaPath:
        typeof row.media_path === 'string' && row.media_path.trim() ? row.media_path : null,
      reviewStatus: String(row.review_status || row.status || 'APPROVED'),
      reviewReason:
        typeof row.review_reason === 'string' && row.review_reason.trim()
          ? row.review_reason
          : null,
      hidden: Boolean(row.hidden),
      likeCount: Number(row.like_count ?? 0),
      commentCount: Number(row.comment_count ?? 0),
      favoriteCount: Number(row.favorite_count ?? 0),
      isLiked: Boolean(row.is_liked),
      isFavorited: Boolean(row.is_favorited),
      isFollowing: Boolean(row.is_following),
      createdAt: String(row.created_at || ''),
    };
  },

  /** 拉取动态 / 小视频 / 我的作品与收藏列表 */
  async moments(
    token: string,
    scope:
      | 'all'
      | 'following'
      | 'mine'
      | 'mine_post'
      | 'mine_video'
      | 'liked_post'
      | 'liked_video'
      | 'favorite_video'
      | 'user'
      | 'video',
    options: { beforeId?: string; userId?: number } = {},
  ): Promise<{ moments: MomentPost[]; nextCursor: string }> {
    const params = new URLSearchParams({ scope });
    if (options.beforeId) params.set('before_id', options.beforeId);
    if (scope === 'user' && options.userId) params.set('user_id', String(options.userId));
    const data = await requestObject(`/moments?${params.toString()}`, { token });
    const rows = Array.isArray(data.moments) ? data.moments : [];
    return {
      moments: rows
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
        .map((r) => this.parseMomentRow(r)),
      nextCursor: String(data.next_before_id || ''),
    };
  },

  /** 发布文字、图片或小视频动态 */
  async publishMoment(
    token: string,
    params: { content: string; kind?: 'image' | 'video'; file?: Blob },
  ): Promise<MomentPost> {
    if (params.file && params.kind) {
      const data = await postBinaryWithMeta(
        '/moments',
        token,
        params.file,
        'X-Moment-Meta',
        { kind: params.kind, content: params.content.trim() },
        120_000,
      );
      return this.parseMomentRow(data);
    }
    const data = await requestObject('/moments', {
      method: 'POST',
      token,
      body: { content: params.content.trim() },
    });
    return this.parseMomentRow(data);
  },

  async deleteMoment(token: string, id: string): Promise<void> {
    await requestObject(`/moments/${encodeURIComponent(id)}`, { method: 'DELETE', token });
  },

  async setMomentHidden(token: string, id: string, hidden: boolean): Promise<void> {
    await requestObject(`/moments/${encodeURIComponent(id)}/hidden`, {
      method: 'PUT',
      token,
      body: { hidden },
    });
  },

  async likeMoment(token: string, id: string, liked: boolean): Promise<void> {
    await requestObject(`/moments/${encodeURIComponent(id)}/like`, {
      method: liked ? 'PUT' : 'DELETE',
      token,
    });
  },

  async favoriteMoment(token: string, id: string, favorited: boolean): Promise<void> {
    await requestObject(`/moments/${encodeURIComponent(id)}/favorite`, {
      method: favorited ? 'PUT' : 'DELETE',
      token,
    });
  },

  parseMomentComment(row: Record<string, unknown>): MomentComment {
    const author =
      row.author && typeof row.author === 'object'
        ? (row.author as Record<string, unknown>)
        : {};
    return {
      id: String(row.id || ''),
      parentId: row.parent_id ? String(row.parent_id) : null,
      userId: Number(row.user_id || author.id || 0),
      username: String(author.username || '用户'),
      avatar:
        typeof author.avatar === 'string' && author.avatar.trim() ? author.avatar : null,
      content: String(row.content || ''),
      mediaPath:
        typeof row.media_path === 'string' && row.media_path.trim() ? row.media_path : null,
      replyCount: Number(row.reply_count ?? 0),
      replyToUsername:
        typeof row.reply_to_username === 'string' && row.reply_to_username.trim()
          ? row.reply_to_username
          : null,
      isMine: Boolean(row.is_mine),
      createdAt: String(row.created_at || ''),
    };
  },

  async momentComments(
    token: string,
    momentId: string,
    beforeId = '',
  ): Promise<{ comments: MomentComment[]; nextCursor: string }> {
    const qs = beforeId ? `?before_id=${encodeURIComponent(beforeId)}` : '';
    const data = await requestObject(`/moments/${encodeURIComponent(momentId)}/comments${qs}`, {
      token,
    });
    const rows = Array.isArray(data.comments) ? data.comments : [];
    return {
      comments: rows
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
        .map((r) => this.parseMomentComment(r)),
      nextCursor: String(data.next_before_id || ''),
    };
  },

  async momentCommentReplies(
    token: string,
    momentId: string,
    commentId: string,
    afterId = '',
  ): Promise<{ replies: MomentComment[]; nextCursor: string }> {
    const qs = afterId ? `?after_id=${encodeURIComponent(afterId)}` : '';
    const data = await requestObject(
      `/moments/${encodeURIComponent(momentId)}/comments/${encodeURIComponent(commentId)}/replies${qs}`,
      { token },
    );
    const rows = Array.isArray(data.replies) ? data.replies : [];
    return {
      replies: rows
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
        .map((r) => this.parseMomentComment(r)),
      nextCursor: String(data.next_after_id || ''),
    };
  },

  async postMomentComment(
    token: string,
    momentId: string,
    content: string,
    options: { replyToCommentId?: string | null; imageFile?: Blob } = {},
  ): Promise<MomentComment> {
    if (options.imageFile) {
      const data = await postBinaryWithMeta(
        `/moments/${encodeURIComponent(momentId)}/comments`,
        token,
        options.imageFile,
        'X-Moment-Meta',
        {
          kind: 'image',
          content: content.trim(),
          ...(options.replyToCommentId
            ? { reply_to_comment_id: options.replyToCommentId }
            : {}),
        },
        45_000,
      );
      return this.parseMomentComment((data.comment || data) as Record<string, unknown>);
    }
    const data = await requestObject(`/moments/${encodeURIComponent(momentId)}/comments`, {
      method: 'POST',
      token,
      body: {
        content: content.trim(),
        ...(options.replyToCommentId ? { reply_to_comment_id: options.replyToCommentId } : {}),
      },
    });
    return this.parseMomentComment((data.comment || data) as Record<string, unknown>);
  },

  async deleteMomentComment(token: string, momentId: string, commentId: string): Promise<void> {
    await requestObject(
      `/moments/${encodeURIComponent(momentId)}/comments/${encodeURIComponent(commentId)}`,
      { method: 'DELETE', token },
    );
  },

  async momentInteractions(
    token: string,
    before = '',
    limit: 30 | 100 = 30,
  ): Promise<{ interactions: MomentInteraction[]; nextBefore: string }> {
    const params = new URLSearchParams({ limit: String(limit) });
    if (before) params.set('before', before);
    const data = await requestObject(`/moments/interactions?${params.toString()}`, { token });
    const rows = Array.isArray(data.interactions) ? data.interactions : [];
    return {
      interactions: rows
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
        .map((r) => {
          const actor = (r.actor || {}) as Record<string, unknown>;
          const moment = (r.moment || {}) as Record<string, unknown>;
          const author = (moment.author || {}) as Record<string, unknown>;
          return {
            id: String(r.id || ''),
            type: String(r.type || ''),
            actorId: Number(actor.id || 0),
            actorName: String(actor.username || '用户'),
            actorAvatar:
              typeof actor.avatar === 'string' && actor.avatar.trim() ? actor.avatar : null,
            content: typeof r.content === 'string' ? r.content : null,
            createdAt: String(r.created_at || ''),
            moment: {
              id: String(moment.id || ''),
              userId: Number(moment.user_id || author.id || 0),
              content: String(moment.content || ''),
              authorName: String(author.username || '用户'),
              authorAvatar:
                typeof author.avatar === 'string' && author.avatar.trim() ? author.avatar : null,
              mediaKind: typeof moment.media_kind === 'string' ? moment.media_kind : null,
              mediaPath: typeof moment.media_path === 'string' ? moment.media_path : null,
              commentCount: Number(moment.comment_count ?? 0),
            },
          };
        }),
      nextBefore: String(data.next_before || ''),
    };
  },

  async dailyCheckin(token: string): Promise<DailyCheckinStatus> {
    const data = await requestObject('/moments/tasks/checkin', { token });
    return {
      today: String(data.today || ''),
      checkedIn: Boolean(data.checked_in),
      streakDays: Number(data.streak_days ?? 0),
      rewardConfigured: Boolean(data.reward_configured),
    };
  },

  async submitDailyCheckin(token: string): Promise<DailyCheckinStatus> {
    const data = await requestObject('/moments/tasks/checkin', {
      method: 'POST',
      token,
      body: {},
    });
    return {
      today: String(data.today || ''),
      checkedIn: Boolean(data.checked_in),
      streakDays: Number(data.streak_days ?? 0),
      rewardConfigured: Boolean(data.reward_configured),
    };
  },

  async momentDailyProgress(token: string): Promise<MomentDailyProgress> {
    const data = await requestObject('/moments/tasks/today', { token });
    return {
      published: Number(data.published ?? 0),
      liked: Number(data.liked ?? 0),
      commented: Number(data.commented ?? 0),
    };
  },

  /** 上传举报凭证图片（8MB 内），返回 reference 字符串 */
  async uploadReportEvidence(
    token: string,
    file: Blob,
  ): Promise<{ reference: string; path: string }> {
    const data = await uploadBinary('/moments/report-evidence', token, file, {
      method: 'POST',
      timeoutMs: 45_000,
    });
    const evidence = (data.evidence || {}) as Record<string, unknown>;
    return {
      reference: String(data.reference || ''),
      path: String(evidence.path || ''),
    };
  },

  // ==================== 联系人、访客、蜜友、黑名单、消息设置 ====================

  async relations(
    token: string,
    type: 'following' | 'followers' | 'friends',
    beforeId = '',
  ): Promise<RelationsPage> {
    const params = new URLSearchParams({ type });
    if (beforeId) params.set('before_id', beforeId);
    const data = await requestObject(`/user/relations?${params.toString()}`, { token });
    const rows = Array.isArray(data.users) ? data.users : [];
    return {
      users: rows
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
        .map((r) => ({
          ...parsePublicUser(r),
          isFollower: Boolean(r.is_follower),
        })),
      nextCursor: String(data.next_before_id || ''),
    };
  },

  async recordProfileVisit(token: string, userId: number): Promise<void> {
    await requestObject('/user/visits', {
      method: 'POST',
      token,
      body: { user_id: userId },
    });
  },

  async profileVisitors(token: string): Promise<ProfileVisitor[]> {
    const data = await requestObject('/user/visitors', { token });
    const rows = Array.isArray(data.visitors) ? data.visitors : [];
    return rows
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      .map((r) => ({
        user: parsePublicUser((r.user || {}) as Record<string, unknown>),
        lastSeenAt: String(r.last_seen_at || ''),
      }))
      .filter((v) => v.user.id > 0);
  },

  async closeFriends(token: string): Promise<CloseFriendsData> {
    const data = await requestObject('/close-friends', { token });
    const mapList = (arr: unknown) =>
      (Array.isArray(arr) ? arr : [])
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
        .map((r) => ({
          user: parsePublicUser((r.user || {}) as Record<string, unknown>),
          createdAt: String(r.created_at || ''),
        }))
        .filter((x) => x.user.id > 0);
    return {
      friends: mapList(data.friends),
      incoming: mapList(data.incoming),
      outgoing: mapList(data.outgoing),
    };
  },

  async requestCloseFriend(token: string, userId: number): Promise<void> {
    await requestObject('/close-friends', { method: 'POST', token, body: { user_id: userId } });
  },

  async acceptCloseFriend(token: string, userId: number): Promise<void> {
    await requestObject(`/close-friends/${userId}/accept`, {
      method: 'POST',
      token,
      body: {},
    });
  },

  async removeCloseFriend(token: string, userId: number): Promise<void> {
    await requestObject(`/close-friends/${userId}`, { method: 'DELETE', token });
  },

  async blockedUsers(token: string): Promise<BlockedUserItem[]> {
    const data = await requestObject('/user/blocks', { token });
    const rows = Array.isArray(data.users) ? data.users : [];
    return rows
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      .map((r) => ({
        user: parsePublicUser((r.user || {}) as Record<string, unknown>),
        blockedAt: String(r.blocked_at || ''),
      }))
      .filter((x) => x.user.id > 0);
  },

  async blockUser(token: string, userId: number): Promise<void> {
    await requestObject('/user/blocks', { method: 'POST', token, body: { user_id: userId } });
  },

  async unblockUser(token: string, userId: number): Promise<void> {
    await requestObject(`/user/blocks/${userId}`, { method: 'DELETE', token });
  },

  async announcements(token: string): Promise<PlatformAnnouncement[]> {
    const data = await requestObject('/user/announcements', { token });
    const rows = Array.isArray(data.announcements) ? data.announcements : [];
    return rows
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      .map((r) => ({
        id: String(r.id || ''),
        title: String(r.title || ''),
        summary: String(r.summary || ''),
        content: String(r.content || ''),
        createdAt: String(r.created_at || ''),
        readAt: typeof r.read_at === 'string' && r.read_at ? r.read_at : null,
      }));
  },

  async markAnnouncementRead(token: string, id: string): Promise<void> {
    await requestObject(`/user/announcements/${encodeURIComponent(id)}/read`, {
      method: 'POST',
      token,
      body: {},
    });
  },

  async markAllAnnouncementsRead(token: string): Promise<void> {
    await requestObject('/user/announcements/read-all', { method: 'POST', token, body: {} });
  },

  async notifications(
    token: string,
    beforeId = '',
  ): Promise<{ notifications: UserNotificationItem[]; unreadCount: number; nextCursor: string }> {
    const qs = beforeId ? `?before_id=${encodeURIComponent(beforeId)}` : '';
    const data = await requestObject(`/user/notifications${qs}`, { token });
    const rows = Array.isArray(data.notifications) ? data.notifications : [];
    return {
      notifications: rows
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
        .map((r) => ({
          id: String(r.id || ''),
          kind: String(r.kind || ''),
          actorId: r.actor_id ? String(r.actor_id) : null,
          title: String(r.title || ''),
          body: String(r.body || ''),
          readAt: typeof r.read_at === 'string' && r.read_at ? r.read_at : null,
          createdAt: String(r.created_at || ''),
        })),
      unreadCount: Number(data.unread_count ?? 0),
      nextCursor: String(data.next_before_id || ''),
    };
  },

  async markNotificationRead(token: string, id: string): Promise<void> {
    await requestObject(`/user/notifications/${encodeURIComponent(id)}/read`, {
      method: 'POST',
      token,
      body: {},
    });
  },

  async markAllNotificationsRead(token: string): Promise<void> {
    await requestObject('/user/notifications/read-all', { method: 'POST', token, body: {} });
  },

  async notificationPreferences(token: string): Promise<NotificationPreferences> {
    const data = await requestObject('/user/notification-preferences', { token });
    const prefs = (data.preferences || {}) as Record<string, unknown>;
    return {
      messages: prefs.messages !== false,
      visitors: prefs.visitors !== false,
      announcements: prefs.announcements !== false,
      marketing: Boolean(prefs.marketing),
    };
  },

  async saveNotificationPreferences(
    token: string,
    prefs: Partial<NotificationPreferences>,
  ): Promise<NotificationPreferences> {
    const data = await requestObject('/user/notification-preferences', {
      method: 'PUT',
      token,
      body: prefs,
    });
    const res = (data.preferences || {}) as Record<string, unknown>;
    return {
      messages: res.messages !== false,
      visitors: res.visitors !== false,
      announcements: res.announcements !== false,
      marketing: Boolean(res.marketing),
    };
  },

  async platformContent(
    key: 'announcements' | 'secretary' | 'noble',
  ): Promise<{ version: number; configured: boolean; value: Record<string, unknown> | null }> {
    const data = await requestObject(`/platform-content/${key}`);
    return {
      version: Number(data.version ?? 0),
      configured: Boolean(data.configured),
      value:
        data.value && typeof data.value === 'object'
          ? (data.value as Record<string, unknown>)
          : null,
    };
  },

  async secretaryFollowing(token: string, follow?: boolean): Promise<boolean> {
    const method = follow === undefined ? 'GET' : follow ? 'PUT' : 'DELETE';
    const data = await requestObject('/platform-content/secretary/follow', { method, token });
    return Boolean(data.following);
  },

  // ==================== OpenIM 私信、私信礼物、私信视频、LiveKit 1v1 通话 ====================

  async openImSession(token: string): Promise<OpenImCredentials> {
    const data = await requestObject('/openim/session', { method: 'POST', token, body: {} });
    const imToken = String(data.im_token || data.token || '');
    let platformId = Number(data.platform_id || 0);
    if (!platformId && imToken) {
      try {
        const part = imToken.split('.')[1];
        if (part) {
          const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
          const padded = b64 + (b64.length % 4 ? '='.repeat(4 - (b64.length % 4)) : '');
          const claims = JSON.parse(atob(padded)) as Record<string, unknown>;
          platformId = Number(claims.PlatformID ?? claims.platformID ?? 1) || 1;
        }
      } catch {
        platformId = 1;
      }
    }
    const support = (data.support || {}) as Record<string, unknown>;
    return {
      userId: String(data.user_id || ''),
      token: imToken,
      wsUrl: resolveWsProxyUrl(String(data.ws_url || ''), '/openim-ws'),
      apiUrl: resolveHttpProxyUrl(String(data.api_url || ''), '/openim-api'),
      platformId: platformId || 1,
      supportUserId: String(support.user_id || data.support_user_id || ''),
      supportUsername: String(support.name || data.support_name || '官方客服'),
    };
  },

  async openImSupport(token: string): Promise<{ userId: string; name: string }> {
    const data = await requestObject('/openim/support', { token });
    return {
      userId: String(data.user_id || ''),
      name: String(data.name || '官方客服'),
    };
  },

  async resolveRoomRecipient(token: string, roomId: string): Promise<{ userId: string; name: string }> {
    const data = await requestObject(`/openim/rooms/${encodeURIComponent(roomId)}/recipient`, {
      method: 'POST',
      token,
      body: {},
    });
    return {
      userId: String(data.user_id || ''),
      name: String(data.name || '主播'),
    };
  },

  async checkDmPeerAccess(token: string, userId: string): Promise<{ allowed: boolean; name: string }> {
    const data = await requestObject(`/openim/peer-access/${encodeURIComponent(userId)}`, {
      token,
    });
    return {
      allowed: Boolean(data.allowed),
      name: String(data.name || '用户'),
    };
  },

  async sendDmGift(
    token: string,
    requestId: string,
    recipientId: string,
    giftId: string,
    quantity = 1,
  ): Promise<{
    imCustom: string;
    imExtension: string;
    imDescription: string;
    newBalance: number | null;
  }> {
    const data = await requestObject('/openim/dm-gifts', {
      method: 'POST',
      token,
      body: {
        request_id: requestId,
        recipient_id: recipientId,
        gift_id: giftId,
        quantity,
      },
    });
    return {
      imCustom:
        typeof data.im_custom === 'string'
          ? data.im_custom
          : data.im_custom
            ? JSON.stringify(data.im_custom)
            : '',
      imExtension: String(data.im_extension || 'dm_gift'),
      imDescription: String(data.im_description || '[礼物]'),
      newBalance: data.new_balance !== undefined ? Number(data.new_balance) : null,
    };
  },

  async dmGiftReceipt(
    token: string,
    requestId: string,
  ): Promise<Record<string, unknown> | null> {
    try {
      return await requestObject(`/openim/dm-gifts/${encodeURIComponent(requestId)}`, { token });
    } catch (e) {
      if (e instanceof PlatformHttpError && e.statusCode === 404) return null;
      throw e;
    }
  },

  async uploadDmVideo(
    token: string,
    file: Blob,
    meta: {
      requestId: string;
      recipientId: string;
      title: string;
      priceCoins: number;
      durationSec: number;
    },
  ): Promise<{
    videoId: string;
    imCustom: string;
    imExtension: string;
    imDescription: string;
  }> {
    const data = await postBinaryWithMeta(
      '/openim/dm-videos',
      token,
      file,
      'X-Dm-Video',
      {
        request_id: meta.requestId,
        recipient_id: meta.recipientId,
        title: meta.title,
        price_coins: meta.priceCoins,
        duration_sec: meta.durationSec,
      },
      120_000,
    );
    return {
      videoId: String(data.video_id || ''),
      imCustom:
        typeof data.im_custom === 'string'
          ? data.im_custom
          : data.im_custom
            ? JSON.stringify(data.im_custom)
            : '',
      imExtension: String(data.im_extension || 'dm_video'),
      imDescription: String(data.im_description || '[私密视频]'),
    };
  },

  async dmVideoMeta(token: string, videoId: string): Promise<DmVideoMeta> {
    const data = await requestObject(`/openim/dm-videos/${encodeURIComponent(videoId)}`, { token });
    return {
      videoId: String(data.video_id || videoId),
      senderId: String(data.sender_id || ''),
      recipientId: String(data.recipient_id || ''),
      title: String(data.title || '私信视频'),
      priceCoins: Number(data.price_coins ?? 0),
      durationSec: Number(data.duration_sec ?? 0),
      unlocked: Boolean(data.unlocked),
      playable: Boolean(data.playable),
      status: String(data.status || ''),
      createdAt: String(data.created_at || ''),
    };
  },

  async unlockDmVideo(
    token: string,
    videoId: string,
    requestId: string,
  ): Promise<{ unlocked: boolean; playable: boolean; newBalance: number | null }> {
    const data = await requestObject(`/openim/dm-videos/${encodeURIComponent(videoId)}/unlock`, {
      method: 'POST',
      token,
      body: { request_id: requestId },
    });
    return {
      unlocked: Boolean(data.unlocked ?? true),
      playable: Boolean(data.playable ?? true),
      newBalance: data.new_balance !== undefined ? Number(data.new_balance) : null,
    };
  },

  async peerCallPrice(token: string, userId: string): Promise<number> {
    const data = await requestObject(`/livekit/call-prices/${encodeURIComponent(userId)}`, {
      token,
    });
    return Number(data.price_coins ?? 0);
  },

  async myCallPrice(token: string): Promise<number> {
    const data = await requestObject('/livekit/call-price', { token });
    return Number(data.price_coins ?? 0);
  },

  async updateCallPrice(token: string, priceCoins: number): Promise<number> {
    const data = await requestObject('/livekit/call-price', {
      method: 'PUT',
      token,
      body: { price_coins: priceCoins },
    });
    return Number(data.price_coins ?? priceCoins);
  },

  async startDmCall(
    token: string,
    params: {
      peerId: string;
      mode: DmCallMode;
      acceptedPriceCoins: number;
      offeredPriceCoins?: number;
    },
  ): Promise<{
    callId: string;
    mode: DmCallMode;
    room: string;
    url: string;
    token: string;
    priceCoins: number;
  }> {
    const data = await requestObject('/livekit/calls', {
      method: 'POST',
      token,
      body: {
        peer_id: params.peerId,
        mode: params.mode,
        accepted_price_coins: params.acceptedPriceCoins,
        ...(params.offeredPriceCoins !== undefined
          ? { offered_price_coins: params.offeredPriceCoins }
          : {}),
      },
    });
    return {
      callId: String(data.call_id || ''),
      mode: String(data.mode || params.mode) === 'voice' ? 'voice' : 'video',
      room: String(data.room || ''),
      url: resolveWsProxyUrl(String(data.url || ''), '/livekit'),
      token: String(data.token || ''),
      priceCoins: Number(data.price_coins ?? params.acceptedPriceCoins),
    };
  },

  async joinDmCall(
    token: string,
    callId: string,
    acceptedPriceCoins: number,
  ): Promise<{
    callId: string;
    mode: DmCallMode;
    room: string;
    url: string;
    token: string;
    priceCoins: number;
    callerId: string;
    peerId: string;
  }> {
    const data = await requestObject('/livekit/calls/join', {
      method: 'POST',
      token,
      body: { call_id: callId, accepted_price_coins: acceptedPriceCoins },
    });
    return {
      callId: String(data.call_id || callId),
      mode: String(data.mode || 'video') === 'voice' ? 'voice' : 'video',
      room: String(data.room || ''),
      url: resolveWsProxyUrl(String(data.url || ''), '/livekit'),
      token: String(data.token || ''),
      priceCoins: Number(data.price_coins ?? acceptedPriceCoins),
      callerId: String(data.caller_id || ''),
      peerId: String(data.peer_id || ''),
    };
  },

  async markDmCallConnected(token: string, callId: string): Promise<void> {
    await requestObject('/livekit/calls/connected', {
      method: 'POST',
      token,
      body: { call_id: callId },
    });
  },

  async incomingDmCall(token: string): Promise<{
    callId: string;
    callerId: string;
    callerName: string;
    callerAvatar: string | null;
    mode: DmCallMode;
    priceCoins: number;
  } | null> {
    const data = await requestObject('/livekit/calls/incoming', { token });
    const call = data.call as Record<string, unknown> | null | undefined;
    if (!call || !call.call_id) return null;
    return {
      callId: String(call.call_id || ''),
      callerId: String(call.caller_id || ''),
      callerName: String(call.caller_name || `用户 ${call.caller_id || ''}`),
      callerAvatar:
        typeof call.caller_avatar === 'string' && call.caller_avatar.trim()
          ? call.caller_avatar
          : null,
      mode: String(call.mode || 'video') === 'voice' ? 'voice' : 'video',
      priceCoins: Number(call.price_coins ?? 0),
    };
  },

  async dmCallDetail(token: string, callId: string): Promise<Record<string, unknown>> {
    return requestObject(`/livekit/calls/${encodeURIComponent(callId)}`, { token });
  },

  async endDmCall(
    token: string,
    callId: string,
    reason: 'ended' | 'rejected' = 'ended',
  ): Promise<void> {
    await requestObject('/livekit/calls/end', {
      method: 'POST',
      token,
      body: { call_id: callId, reason },
    });
  },

  // ==================== 主播后台、提现/退款/举报、实名、榜单、邀请、贵族、装扮、公会 ====================

  async creatorApplications(token: string): Promise<CreatorApplicationRow[]> {
    const data = await requestObject('/revenue/creator-applications', { token });
    const rows = Array.isArray(data.reviews) ? data.reviews : [];
    return rows
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      .map((r) => ({
        reviewId: String(r.review_id || r.id || ''),
        status: String(r.status || 'PENDING'),
        content: String(r.content || ''),
        evidenceReference: String(r.evidence_reference || ''),
        decisionReason: String(r.decision_reason || ''),
        createdAt: String(r.created_at || ''),
      }));
  },

  async creatorDashboard(token: string): Promise<CreatorDashboard> {
    const data = await requestObject('/revenue/dashboard', { token });
    return {
      availableDiamonds: Number(data.available_diamonds ?? 0),
      pendingDiamonds: Number(data.pending_diamonds ?? 0),
      lifetimeDiamonds: Number(data.lifetime_diamonds ?? 0),
      totalSessions: Number(data.total_sessions ?? 0),
      totalGiftCoins: Number(data.total_gift_coins ?? 0),
    };
  },

  async creatorSessions(token: string): Promise<CreatorSessionRow[]> {
    const data = await requestObject('/revenue/sessions', { token });
    const rows = Array.isArray(data.sessions) ? data.sessions : [];
    return rows
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      .map((r) => ({
        liveSessionId: Number(r.live_session_id || r.id || 0),
        startedAt: String(r.started_at || ''),
        endedAt: r.ended_at ? String(r.ended_at) : null,
        durationSeconds: Number(r.duration_seconds ?? 0),
        giftCoins: Number(r.gift_coins ?? 0),
        rewardDiamonds: Number(r.reward_diamonds ?? 0),
        peakViewers: Number(r.peak_viewers ?? 0),
      }));
  },

  async creatorIncome(
    token: string,
    source = '',
    before = '',
  ): Promise<{ items: CreatorIncomeRow[]; nextBefore: string }> {
    const params = new URLSearchParams();
    if (source) params.set('source', source);
    if (before) params.set('before', before);
    const qs = params.toString();
    const data = await requestObject(`/revenue/income${qs ? `?${qs}` : ''}`, { token });
    const rows = Array.isArray(data.records || data.items)
      ? ((data.records || data.items) as unknown[])
      : [];
    return {
      items: rows
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
        .map((r) => ({
          id: String(r.id || r.entry_id || r.created_at || ''),
          source: String(r.source || 'GIFT'),
          diamonds: Number(r.diamonds ?? r.delta_diamonds ?? 0),
          coins: Number(r.coins ?? r.gift_coins ?? 0),
          description: String(r.description || r.title || r.source || ''),
          createdAt: String(r.created_at || ''),
        })),
      nextBefore: String(data.next_before || data.next_before_id || ''),
    };
  },

  async creatorSupporters(token: string): Promise<CreatorSupporter[]> {
    const data = await requestObject('/revenue/supporters', { token });
    const rows = Array.isArray(data.supporters) ? data.supporters : [];
    return rows
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      .map((r) => ({
        userId: Number(r.viewer_id || r.user_id || 0),
        username: String(r.username || `用户 ${r.viewer_id || r.user_id || ''}`),
        avatar: typeof r.avatar === 'string' && r.avatar.trim() ? r.avatar : null,
        coins: Number(r.coins ?? 0),
        gifts: Number(r.gifts ?? r.gift_count ?? 0),
      }));
  },

  async creatorWithdrawable(token: string): Promise<number | null> {
    const data = await requestObject('/revenue/withdrawable', { token });
    const raw = data.available_diamonds;
    return raw === null || raw === undefined ? null : Number(raw);
  },

  async financeRules(token: string): Promise<CreatorMoneyRules | null> {
    const data = await requestObject('/revenue/finance-rules', { token });
    const rules = (data.rules || null) as Record<string, unknown> | null;
    if (!rules) return null;
    const units = Number(rules.diamond_units ?? 0);
    const fen = Number(rules.fiat_fen ?? 0);
    const fee = Number(rules.platform_fee_bps ?? -1);
    const minDiamonds = Number(rules.minimum_withdraw_diamonds ?? 0);
    if (units < 1 || fen < 1 || fee < 0 || fee > 10_000 || minDiamonds < 1) return null;
    const methods = Array.isArray(rules.payout_methods)
      ? rules.payout_methods.map(String).filter(Boolean)
      : [];
    return {
      withdrawalsEnabled: Boolean(rules.withdrawals_enabled),
      diamondUnits: units,
      fiatFen: fen,
      platformFeeBps: fee,
      minimumDiamonds: minDiamonds,
      payoutMethods: methods,
    };
  },

  async businessRequest(
    token: string,
    path: string,
    method: 'GET' | 'POST' = 'GET',
    body?: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    return requestObject(path, { method, token, body });
  },

  async rankings(
    token: string,
    type: 'creators' | 'contributors',
    period: 'daily' | 'weekly' | 'monthly',
  ): Promise<RankingEntry[]> {
    const data = await requestObject(
      `/revenue/rankings/${type}?period=${encodeURIComponent(period)}`,
      { token },
    );
    const rows = Array.isArray(data.rankings) ? data.rankings : [];
    const idKey = type === 'creators' ? 'creator_id' : 'viewer_id';
    const valKey = type === 'creators' ? 'diamonds' : 'coins';
    return rows
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      .map((r) => ({
        userId: Number(r[idKey] || r.user_id || 0),
        username: typeof r.username === 'string' ? r.username : undefined,
        avatar: typeof r.avatar === 'string' && r.avatar.trim() ? r.avatar : null,
        value: Number(r[valKey] ?? 0),
        gifts: Number(r.gifts ?? r.gift_count ?? 0),
      }));
  },

  async identityVerification(token: string): Promise<IdentityVerificationStatus> {
    const data = await requestObject('/verification/me', { token });
    const v = (data.verification || {}) as Record<string, unknown>;
    return {
      enabled: Boolean(data.enabled),
      status: String(v.status || 'UNVERIFIED'),
      requestId: v.request_id ? String(v.request_id) : undefined,
    };
  },

  async startIdentityVerification(
    token: string,
    requestId: string,
  ): Promise<{ status: string; verificationUrl: string | null }> {
    const data = await requestObject('/verification/start', {
      method: 'POST',
      token,
      body: { request_id: requestId },
    });
    return {
      status: String(data.status || 'PENDING'),
      verificationUrl:
        typeof data.verification_url === 'string' && data.verification_url.trim()
          ? data.verification_url
          : null,
    };
  },

  async referralProfile(token: string): Promise<ReferralProfile> {
    const data = await requestObject('/revenue/referrals/me', { token });
    return {
      code: String(data.referral_code || data.code || ''),
      redeemedCode:
        typeof data.redeemed_code === 'string' && data.redeemed_code.trim()
          ? data.redeemed_code
          : null,
      invitedCount: Number(data.invited_count ?? data.invitee_count ?? 0),
      rewardCoins: Number(data.total_reward_coins ?? data.reward_coins ?? 0),
    };
  },

  async referralRewards(
    token: string,
    beforeId = '',
  ): Promise<{ rewards: ReferralRewardRow[]; nextCursor: string }> {
    const qs = beforeId ? `?before_id=${encodeURIComponent(beforeId)}` : '';
    const data = await requestObject(`/revenue/referrals/rewards${qs}`, { token });
    const rows = Array.isArray(data.rewards) ? data.rewards : [];
    return {
      rewards: rows
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
        .map((r) => ({
          id: String(r.id || r.reward_id || ''),
          inviteeId: Number(r.invitee_id || 0),
          coins: Number(r.coins ?? r.reward_coins ?? 0),
          createdAt: String(r.created_at || ''),
        })),
      nextCursor: String(data.next_before_id || ''),
    };
  },

  async redeemReferral(token: string, requestId: string, code: string): Promise<void> {
    await requestObject('/revenue/referrals/redeem', {
      method: 'POST',
      token,
      body: { request_id: requestId, code: code.trim().toUpperCase() },
    });
  },

  async nobleLevels(): Promise<NobleLevelItem[]> {
    const data = await requestObject('/nobles/levels');
    const rows = Array.isArray(data.levels) ? data.levels : [];
    return rows
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      .map((r) => ({
        level: Number(r.level || 0),
        name: String(r.name || ''),
        description: String(r.description || ''),
        priceCoins: Number(r.price_coins ?? 0),
        durationDays: Number(r.duration_days ?? 30),
        enabled: r.enabled !== false,
      }));
  },

  async myNoble(token: string): Promise<NobleMembershipInfo | null> {
    const data = await requestObject('/nobles/me', { token });
    const m = data.membership as Record<string, unknown> | null | undefined;
    if (!m) return null;
    const lvl = (m.level && typeof m.level === 'object' ? m.level : null) as Record<
      string,
      unknown
    > | null;
    return {
      id: String(m.id || ''),
      level: Number(typeof m.level === 'number' ? m.level : lvl?.level || 0),
      status: String(m.status || 'ACTIVE'),
      expiresAt: m.expires_at ? String(m.expires_at) : null,
      levelInfo: lvl
        ? {
            level: Number(lvl.level || 0),
            name: String(lvl.name || ''),
            description: String(lvl.description || ''),
            priceCoins: Number(lvl.price_coins ?? 0),
            durationDays: Number(lvl.duration_days ?? 30),
            enabled: lvl.enabled !== false,
          }
        : null,
    };
  },

  async purchaseNoble(token: string, level: number, requestId: string): Promise<void> {
    await requestObject(`/nobles/${level}/purchase`, {
      method: 'POST',
      token,
      body: { request_id: requestId },
    });
  },

  async costumeCatalog(category = ''): Promise<CostumeItemInfo[]> {
    const qs = category ? `?category=${encodeURIComponent(category)}` : '';
    const data = await requestObject(`/costumes/catalog${qs}`);
    const rows = Array.isArray(data.items) ? data.items : [];
    return rows
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      .map((r) => ({
        id: String(r.id || ''),
        category: String(r.category || ''),
        name: String(r.name || ''),
        description: String(r.description || ''),
        assetUrl: String(r.asset_url || ''),
        priceCoins: Number(r.price_coins ?? 0),
      }));
  },

  async myCostumes(token: string): Promise<UserCostumeInfo[]> {
    const data = await requestObject('/costumes/me', { token });
    const rows = Array.isArray(data.items) ? data.items : [];
    return rows
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      .map((r) => {
        const c = (r.costume || {}) as Record<string, unknown>;
        return {
          id: String(r.id || ''),
          costumeId: String(r.costume_id || c.id || ''),
          equipped: Boolean(r.equipped),
          costume: {
            id: String(c.id || r.costume_id || ''),
            category: String(c.category || ''),
            name: String(c.name || ''),
            description: String(c.description || ''),
            assetUrl: String(c.asset_url || ''),
            priceCoins: Number(c.price_coins ?? 0),
          },
        };
      });
  },

  async purchaseCostume(token: string, costumeId: string, requestId: string): Promise<void> {
    await requestObject(`/costumes/${encodeURIComponent(costumeId)}/purchase`, {
      method: 'POST',
      token,
      body: { request_id: requestId },
    });
  },

  async equipCostume(token: string, costumeId: string): Promise<void> {
    await requestObject(`/costumes/${encodeURIComponent(costumeId)}/equip`, {
      method: 'POST',
      token,
      body: {},
    });
  },

  async guilds(
    token: string,
    beforeId = '',
  ): Promise<{ guilds: GuildInfo[]; nextCursor: string }> {
    const qs = beforeId ? `?before_id=${encodeURIComponent(beforeId)}` : '';
    const data = await requestObject(`/guilds${qs}`, { token });
    const rows = Array.isArray(data.guilds) ? data.guilds : [];
    const parseGuild = (r: Record<string, unknown>): GuildInfo => {
      const owner =
        r.owner && typeof r.owner === 'object' ? (r.owner as Record<string, unknown>) : null;
      return {
        id: String(r.id || ''),
        ownerId: Number(r.owner_id || 0),
        name: String(r.name || ''),
        description: String(r.description || ''),
        status: String(r.status || 'ACTIVE'),
        memberCount: Number(r.member_count ?? 0),
        owner: owner
          ? {
              id: Number(owner.id || 0),
              username: String(owner.username || ''),
              avatar: typeof owner.avatar === 'string' && owner.avatar ? owner.avatar : null,
            }
          : null,
      };
    };
    return {
      guilds: rows
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
        .map(parseGuild),
      nextCursor: String(data.next_before_id || ''),
    };
  },

  async myGuild(
    token: string,
  ): Promise<{ guild: GuildInfo | null; role: string | null }> {
    const data = await requestObject('/guilds/me', { token });
    const rawGuild = data.guild as Record<string, unknown> | null | undefined;
    const membership = data.membership as Record<string, unknown> | null | undefined;
    if (!rawGuild) return { guild: null, role: null };
    const owner =
      rawGuild.owner && typeof rawGuild.owner === 'object'
        ? (rawGuild.owner as Record<string, unknown>)
        : null;
    return {
      guild: {
        id: String(rawGuild.id || ''),
        ownerId: Number(rawGuild.owner_id || 0),
        name: String(rawGuild.name || ''),
        description: String(rawGuild.description || ''),
        status: String(rawGuild.status || 'ACTIVE'),
        memberCount: Number(rawGuild.member_count ?? 0),
        owner: owner
          ? {
              id: Number(owner.id || 0),
              username: String(owner.username || ''),
              avatar: typeof owner.avatar === 'string' && owner.avatar ? owner.avatar : null,
            }
          : null,
      },
      role: membership?.role ? String(membership.role) : null,
    };
  },

  async createGuild(token: string, name: string, description: string): Promise<void> {
    await requestObject('/guilds', {
      method: 'POST',
      token,
      body: { name: name.trim(), description: description.trim() },
    });
  },

  async applyGuild(token: string, guildId: string, message = ''): Promise<void> {
    await requestObject(`/guilds/${encodeURIComponent(guildId)}/applications`, {
      method: 'POST',
      token,
      body: { message: message.trim() },
    });
  },

  async leaveGuild(token: string, guildId: string): Promise<void> {
    await requestObject(`/guilds/${encodeURIComponent(guildId)}/leave`, {
      method: 'POST',
      token,
      body: {},
    });
  },

  async qualification(): Promise<PlatformQualificationInfo> {
    const data = await requestObject('/qualification');
    return {
      configured: Boolean(data.configured),
      qualification:
        data.qualification && typeof data.qualification === 'object'
          ? (data.qualification as PlatformQualificationInfo['qualification'])
          : null,
    };
  },

  // ==================== 运营工作台 ====================

  async operationsSummary(token: string): Promise<OperationsSummary> {
    const data = await requestObject('/operations/summary', { token });
    return {
      users: Number(data.users ?? 0),
      disabledUsers: Number(data.disabled_users ?? 0),
      listedRooms: Number(data.listed_rooms ?? 0),
      pendingOrders: Number(data.pending_orders ?? 0),
      creditedOrders: Number(data.credited_orders ?? 0),
      observedAt: String(data.observed_at || ''),
    };
  },

  async operationsUsers(
    token: string,
    page = 1,
    search = '',
  ): Promise<{ users: OperationsUserRow[]; total: number; page: number }> {
    const params = new URLSearchParams({ page: String(page) });
    if (search.trim()) params.set('search', search.trim());
    const data = await requestObject(`/operations/users?${params.toString()}`, { token });
    const rows = Array.isArray(data.users) ? data.users : [];
    return {
      users: rows
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
        .map((r) => ({
          id: Number(r.id || 0),
          publicId: Number(r.public_id || r.id || 0),
          username: String(r.username || ''),
          avatar: typeof r.avatar === 'string' && r.avatar ? r.avatar : null,
          status: Number(r.status ?? 1),
          createdAt: String(r.created_at || ''),
        })),
      total: Number(data.total ?? 0),
      page: Number(data.page ?? page),
    };
  },

  async moderateUserStatus(
    token: string,
    userId: number,
    disabled: boolean,
    requestId: string,
    reason: string,
  ): Promise<void> {
    await requestObject(`/operations/users/${userId}/status`, {
      method: 'POST',
      token,
      body: { disabled, request_id: requestId, reason: reason.trim() },
    });
  },

  async moderationLives(
    token: string,
    beforeId = '',
  ): Promise<{ lives: ModerationLive[]; nextCursor: string }> {
    const qs = beforeId ? `?before_id=${encodeURIComponent(beforeId)}` : '';
    const data = await requestObject(`/operations/lives${qs}`, { token });
    const rows = Array.isArray(data.lives) ? data.lives : [];
    return {
      lives: rows
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
        .map((r) => ({
          id: String(r.live_session_id || r.id || ''),
          creatorId: String(r.creator_id || ''),
          startedAt: String(r.started_at || ''),
        })),
      nextCursor: String(data.next_before_id || ''),
    };
  },

  async moderationActions(
    token: string,
    beforeId = '',
  ): Promise<{ actions: ModerationAction[]; nextCursor: string }> {
    const qs = beforeId ? `?before_id=${encodeURIComponent(beforeId)}` : '';
    const data = await requestObject(`/operations/actions${qs}`, { token });
    const rows = Array.isArray(data.actions) ? data.actions : [];
    return {
      actions: rows
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
        .map((r) => ({
          id: String(r.action_id || r.id || ''),
          liveId: String(r.live_session_id || r.live_id || ''),
          operatorId: String(r.operator_id || ''),
          reason: String(r.reason || ''),
          requestId: String(r.request_id || ''),
          createdAt: String(r.created_at || ''),
        })),
      nextCursor: String(data.next_before_id || ''),
    };
  },

  async moderationReceipt(token: string, requestId: string): Promise<ModerationAction | null> {
    try {
      const data = await requestObject(`/operations/actions/${encodeURIComponent(requestId)}`, {
        token,
      });
      return {
        id: String(data.action_id || data.id || ''),
        liveId: String(data.live_session_id || data.live_id || ''),
        operatorId: String(data.operator_id || ''),
        reason: String(data.reason || ''),
        requestId: String(data.request_id || requestId),
        createdAt: String(data.created_at || ''),
      };
    } catch (e) {
      if (e instanceof PlatformHttpError && e.statusCode === 404) return null;
      throw e;
    }
  },

  async forceCloseLive(
    token: string,
    liveId: string,
    requestId: string,
    reason: string,
  ): Promise<ModerationAction> {
    const data = await requestObject(`/operations/lives/${encodeURIComponent(liveId)}/close`, {
      method: 'POST',
      token,
      body: { request_id: requestId, reason: reason.trim() },
    });
    return {
      id: String(data.action_id || data.id || ''),
      liveId: String(data.live_session_id || data.live_id || liveId),
      operatorId: String(data.operator_id || ''),
      reason: String(data.reason || reason),
      requestId: String(data.request_id || requestId),
      createdAt: String(data.created_at || ''),
    };
  },

  async operationsMoments(
    token: string,
    reviewStatus: 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED' = 'PENDING',
    beforeId = '',
  ): Promise<{ moments: OpsMomentRow[]; nextCursor: string }> {
    const params = new URLSearchParams({ review_status: reviewStatus });
    if (beforeId) params.set('before_id', beforeId);
    const data = await requestObject(`/operations/moments?${params.toString()}`, { token });
    const rows = Array.isArray(data.moments) ? data.moments : [];
    return {
      moments: rows
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
        .map((r) => ({
          id: String(r.id || ''),
          userId: Number(r.user_id || 0),
          username: String(r.username || ''),
          content: String(r.content || ''),
          mediaKind: typeof r.media_kind === 'string' ? r.media_kind : null,
          reviewStatus: String(r.review_status || 'PENDING'),
          reviewVersion: Number(r.review_version ?? r.version ?? 0),
          reviewReason: String(r.review_reason || ''),
          visible: r.visible !== false,
          hidden: Boolean(r.hidden),
          createdAt: String(r.created_at || ''),
        })),
      nextCursor: String(data.next_before_id || ''),
    };
  },

  async reviewOperationMoment(
    token: string,
    momentId: string,
    decision: 'APPROVED' | 'REJECTED',
    expectedVersion: number,
    requestId: string,
    reason: string,
  ): Promise<void> {
    await requestObject(`/operations/moments/${encodeURIComponent(momentId)}/review`, {
      method: 'POST',
      token,
      body: {
        decision,
        expected_version: expectedVersion,
        request_id: requestId,
        reason: reason.trim(),
      },
    });
  },

  async hideOperationMoment(
    token: string,
    momentId: string,
    requestId: string,
    reason: string,
  ): Promise<void> {
    await requestObject(`/operations/moments/${encodeURIComponent(momentId)}/hide`, {
      method: 'POST',
      token,
      body: { request_id: requestId, reason: reason.trim() },
    });
  },
};
