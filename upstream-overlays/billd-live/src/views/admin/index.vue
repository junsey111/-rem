<template>
  <AdminLogin
    v-if="!authorized"
    v-model:username="credentials.username"
    v-model:password="credentials.password"
    :saving="saving"
    :error="error"
    @submit="login"
  />
  <div v-else class="ruoyi-layout">
    <!-- 移动端遮罩层 -->
    <button
      v-if="menuOpen"
      type="button"
      class="sidebar-backdrop"
      aria-label="关闭菜单"
      @click="menuOpen = false"
    ></button>

    <!-- 左侧深色导航栏（RuoYi 标准风格） -->
    <aside :class="['ruoyi-sidebar', { 'is-collapsed': sidebarCollapsed, 'mobile-open': menuOpen }]">
      <div class="sidebar-logo" @click="selectTab('overview')">
        <span class="logo-mark">现</span>
        <span v-if="!sidebarCollapsed" class="logo-title">现场运营管理系统</span>
      </div>

      <div class="sidebar-scroll">
        <div v-for="group in menuGroups" :key="group.title" class="menu-group">
          <button
            type="button"
            class="menu-group-title"
            @click="toggleGroup(group.title)"
          >
            <span class="group-icon">{{ group.icon }}</span>
            <span v-if="!sidebarCollapsed" class="group-text">{{ group.title }}</span>
            <span v-if="!sidebarCollapsed" class="group-arrow">
              {{ collapsedGroups[group.title] ? '▸' : '▾' }}
            </span>
          </button>

          <div v-show="!collapsedGroups[group.title] || sidebarCollapsed" class="menu-items">
            <button
              v-for="item in group.items"
              :key="item.key"
              type="button"
              :class="['menu-item', { active: active === item.key }]"
              :title="item.label"
              @click="selectTab(item.key)"
            >
              <span class="item-dot"></span>
              <span v-if="!sidebarCollapsed" class="item-text">{{ item.label }}</span>
            </button>
          </div>
        </div>
      </div>

      <div class="sidebar-footer">
        <span class="status-indicator" :class="{ 'is-error': !!error }"></span>
        <span v-if="!sidebarCollapsed" class="status-text">
          {{ loading ? '数据同步中…' : error ? '存在待处理提示' : '服务运行正常' }}
        </span>
      </div>
    </aside>

    <!-- 右侧主工作区 -->
    <div class="ruoyi-main">
      <!-- 顶部导航条 Navbar -->
      <header class="ruoyi-navbar">
        <div class="navbar-left">
          <button
            type="button"
            class="hamburger-btn"
            title="折叠/展开侧边栏"
            @click="toggleSidebar"
          >
            ☰
          </button>
          <nav class="breadcrumb" aria-label="面包屑导航">
            <span class="crumb-link" @click="selectTab('overview')">首页</span>
            <span class="crumb-sep">/</span>
            <span class="crumb-group">{{ currentGroupTitle }}</span>
            <span class="crumb-sep">/</span>
            <strong class="crumb-current">{{ current.label }}</strong>
          </nav>
        </div>

        <div class="navbar-right">
          <div class="menu-quick-search">
            <input
              v-model.trim="quickMenuKeyword"
              placeholder="快速搜索功能菜单…"
              maxlength="20"
            />
            <div v-if="quickMenuResults.length" class="quick-search-dropdown">
              <button
                v-for="item in quickMenuResults"
                :key="item.key"
                type="button"
                class="quick-search-item"
                @click="selectTab(item.key); quickMenuKeyword = ''"
              >
                <span>{{ item.label }}</span>
                <small>{{ item.groupTitle }}</small>
              </button>
            </div>
          </div>

          <button
            type="button"
            class="btn btn-default btn-sm"
            :disabled="loading"
            @click="refresh"
          >
            ↻ 刷新
          </button>
          <button
            type="button"
            class="btn btn-danger-plain btn-sm"
            @click="logout"
          >
            退出登录
          </button>
        </div>
      </header>

      <!-- RuoYi 多页签导航栏 TagsView -->
      <div class="ruoyi-tags-view" role="tablist" aria-label="已打开页面标签">
        <div class="tags-scroll">
          <button
            v-for="tag in visitedTabs"
            :key="tag.key"
            type="button"
            role="tab"
            :aria-selected="active === tag.key"
            :class="['tag-item', { active: active === tag.key }]"
            @click="selectTab(tag.key)"
          >
            <span v-if="active === tag.key" class="tag-dot"></span>
            <span>{{ tag.label }}</span>
            <span
              v-if="tag.key !== 'overview'"
              class="tag-close"
              title="关闭标签"
              @click.stop="closeVisitedTab(tag.key)"
            >
              ×
            </span>
          </button>
        </div>
        <button
          v-if="visitedTabs.length > 2"
          type="button"
          class="tags-clean-btn"
          @click="closeOtherTabs"
        >
          关闭其他
        </button>
      </div>

      <!-- 主内容滚动区 AppMain -->
      <main class="ruoyi-app-main">
        <!-- 全局反馈提示 -->
        <div v-if="error" class="ruoyi-alert is-error" role="alert">
          <span class="alert-icon">✕</span>
          <span class="alert-text">{{ error }}</span>
          <button type="button" class="alert-close" @click="error = ''">×</button>
        </div>
        <div v-if="notice" class="ruoyi-alert is-success" role="status">
          <span class="alert-icon">✓</span>
          <span class="alert-text">{{ notice }}</span>
          <button type="button" class="alert-close" @click="notice = ''">×</button>
        </div>

        <!-- 幂等未决命令重试横幅 -->
        <div v-if="pendingCommand" class="ruoyi-alert is-warning" role="alert">
          <div class="alert-text">
            <strong>有一笔操作尚未确认结果</strong>（单号：<code class="mono">{{ pendingCommand.data.request_id }}</code>）。
            请用原单号重试确认，系统保证幂等不会重复扣款或重复审核。
          </div>
          <div class="row-actions">
            <button type="button" class="btn btn-primary btn-sm" :disabled="saving" @click="sendCommand">
              {{ saving ? '核实中…' : '用原单号核实' }}
            </button>
            <button type="button" class="btn btn-default btn-sm" :disabled="saving" @click="clearPendingCommand">
              放弃未决单号
            </button>
          </div>
        </div>

        <!-- ==================== 1. 运营总览 ==================== -->
        <section v-if="active === 'overview'" class="page-section">
          <ExtendedAdmin active="overview" @inspect-user="openWalletModalById" />

          <div class="ruoyi-card table-card">
            <div class="card-toolbar">
              <div class="toolbar-left">
                <span class="toolbar-title">当前在线直播间监控</span>
                <span class="ruoyi-tag tag-success">在线 {{ lives.length }} 场</span>
              </div>
              <div class="toolbar-right">
                <button type="button" class="btn btn-default" :disabled="loading" @click="refresh">
                  刷新直播间
                </button>
                <button type="button" class="btn btn-primary" @click="selectTab('lives')">
                  进入直播管理
                </button>
              </div>
            </div>

            <div class="table-wrap">
              <table class="ruoyi-table">
                <thead>
                  <tr>
                    <th>直播场次 ID</th>
                    <th>主播用户 ID</th>
                    <th>开播时间</th>
                    <th style="width: 240px">操作</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="live in lives" :key="live.live_session_id">
                    <td class="mono"><strong>#{{ live.live_session_id }}</strong></td>
                    <td class="mono">主播 {{ live.creator_id }}</td>
                    <td class="mono">{{ formatDate(live.started_at) }}</td>
                    <td>
                      <div class="row-actions">
                        <button
                          type="button"
                          class="link-btn is-primary"
                          @click="editWatchPrice(live.live_session_id)"
                        >
                          收费设置
                        </button>
                        <button
                          type="button"
                          class="link-btn is-primary"
                          @click="jumpToRoomChat(live.live_session_id)"
                        >
                          查看公屏
                        </button>
                        <button
                          type="button"
                          class="link-btn is-danger"
                          @click="closeLive(live.live_session_id)"
                        >
                          强制下播
                        </button>
                      </div>
                    </td>
                  </tr>
                  <tr v-if="!lives.length">
                    <td colspan="4" class="empty">当前暂无正在开播的直播间</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <!-- ==================== 2. ExtendedAdmin 托管视图 ==================== -->
        <ExtendedAdmin
          v-else-if="extendedViews.includes(active)"
          :active="active"
          :preset-user-id="presetUserId"
          @inspect-user="openWalletModalById"
        />

        <!-- ==================== 3. 用户管理 ==================== -->
        <section v-else-if="active === 'users'" class="page-section">
          <div class="ruoyi-card search-card">
            <form class="filter-row" @submit.prevent="userPage = 1; refresh()">
              <div class="filter-item">
                <label>关键词搜索</label>
                <input
                  v-model.trim="userSearch"
                  placeholder="输入用户 ID、公开号或用户名"
                  maxlength="40"
                />
              </div>
              <div class="filter-item">
                <label>状态筛选</label>
                <select v-model="userStatusFilter">
                  <option value="ALL">全部状态</option>
                  <option value="NORMAL">正常账号</option>
                  <option value="DISABLED">已禁用账号</option>
                </select>
              </div>
              <div class="filter-actions">
                <button type="submit" class="btn btn-primary" :disabled="loading">
                  搜索
                </button>
                <button
                  type="button"
                  class="btn btn-default"
                  :disabled="loading"
                  @click="userSearch = ''; userStatusFilter = 'ALL'; userPage = 1; refresh()"
                >
                  重置
                </button>
              </div>
            </form>
          </div>

          <div class="ruoyi-card table-card">
            <div class="card-toolbar">
              <div class="toolbar-left">
                <span class="toolbar-title">平台注册用户列表</span>
                <span class="ruoyi-tag tag-info">总计 {{ userTotal }} 个账号</span>
              </div>
              <div class="toolbar-right">
                <button
                  type="button"
                  class="btn btn-primary"
                  @click="openManualRechargeModal('')"
                >
                  + 人工充值入账
                </button>
                <button type="button" class="btn btn-default" :disabled="loading" @click="refresh">
                  刷新列表
                </button>
              </div>
            </div>

            <div class="table-wrap">
              <table class="ruoyi-table">
                <thead>
                  <tr>
                    <th style="width: 100px">用户 ID</th>
                    <th style="width: 120px">公开号</th>
                    <th>用户名</th>
                    <th style="width: 110px">账号状态</th>
                    <th style="width: 180px">注册时间</th>
                    <th style="width: 300px">操作</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="user in filteredUsers" :key="user.id">
                    <td class="mono"><strong>{{ user.id }}</strong></td>
                    <td class="mono">{{ user.public_id || user.id }}</td>
                    <td><strong>{{ user.username }}</strong></td>
                    <td>
                      <span :class="['ruoyi-tag', user.status === 2 ? 'tag-danger' : 'tag-success']">
                        {{ user.status === 2 ? '已禁用' : '正常' }}
                      </span>
                    </td>
                    <td class="mono">{{ formatDate(user.created_at) }}</td>
                    <td>
                      <div class="row-actions">
                        <button
                          type="button"
                          class="link-btn is-primary"
                          @click="openWalletModal(user)"
                        >
                          查看余额 / 调账
                        </button>
                        <button
                          type="button"
                          class="link-btn is-primary"
                          @click="openManualRechargeModal(String(user.id))"
                        >
                          人工充值
                        </button>
                        <button
                          type="button"
                          class="link-btn is-primary"
                          @click="jumpToUserTransactions(user.id)"
                        >
                          查看流水
                        </button>
                        <button
                          type="button"
                          :class="['link-btn', user.status === 2 ? 'is-primary' : 'is-danger']"
                          :disabled="!!pendingCommand"
                          @click="reviewAccount(user)"
                        >
                          {{ user.status === 2 ? '解禁账号' : '禁用账号' }}
                        </button>
                      </div>
                    </td>
                  </tr>
                  <tr v-if="!filteredUsers.length">
                    <td colspan="6" class="empty">
                      {{ loading ? '正在加载用户列表…' : '暂无符合条件的用户数据' }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div class="pagination-bar">
              <span class="pagination-info">
                第 {{ userPage }} 页 / 共 {{ Math.max(1, Math.ceil(userTotal / 25)) }} 页（共 {{ userTotal }} 条）
              </span>
              <div class="pagination-btns">
                <button
                  type="button"
                  class="btn btn-default btn-sm"
                  :disabled="loading || userPage <= 1"
                  @click="userPage--; refresh()"
                >
                  上一页
                </button>
                <button
                  type="button"
                  class="btn btn-default btn-sm"
                  :disabled="loading || userPage * 25 >= userTotal"
                  @click="userPage++; refresh()"
                >
                  下一页
                </button>
              </div>
            </div>
          </div>
        </section>

        <!-- ==================== 4. 直播管理 ==================== -->
        <section v-else-if="active === 'lives'" class="page-section">
          <div class="ruoyi-card search-card">
            <div class="filter-row">
              <div class="filter-item">
                <label>快速筛选</label>
                <input
                  v-model.trim="liveKeyword"
                  placeholder="输入直播场次 ID 或主播 ID"
                  maxlength="30"
                />
              </div>
              <div class="filter-actions">
                <button type="button" class="btn btn-primary" :disabled="loading" @click="refresh">
                  刷新在线直播
                </button>
                <button
                  v-if="liveKeyword"
                  type="button"
                  class="btn btn-default"
                  @click="liveKeyword = ''"
                >
                  重置
                </button>
              </div>
            </div>
          </div>

          <div class="ruoyi-card table-card">
            <div class="card-toolbar">
              <div class="toolbar-left">
                <span class="toolbar-title">开放中的直播间列表</span>
                <span class="ruoyi-tag tag-success">共 {{ filteredLives.length }} 场</span>
              </div>
              <span class="toolbar-note">可配置单场门票解锁价格、查看公屏弹幕或执行强制下播</span>
            </div>

            <div class="table-wrap">
              <table class="ruoyi-table">
                <thead>
                  <tr>
                    <th>直播场次 ID</th>
                    <th>主播用户 ID</th>
                    <th>开播时间</th>
                    <th style="width: 280px">操作</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="live in filteredLives" :key="live.live_session_id">
                    <td class="mono"><strong>#{{ live.live_session_id }}</strong></td>
                    <td class="mono">
                      主播 {{ live.creator_id }}
                    </td>
                    <td class="mono">{{ formatDate(live.started_at) }}</td>
                    <td>
                      <div class="row-actions">
                        <button
                          type="button"
                          class="link-btn is-primary"
                          :disabled="loading || saving || !!pendingCommand"
                          @click="editWatchPrice(live.live_session_id)"
                        >
                          收费设置
                        </button>
                        <button
                          type="button"
                          class="link-btn is-primary"
                          @click="jumpToRoomChat(live.live_session_id)"
                        >
                          管理公屏
                        </button>
                        <button
                          type="button"
                          class="link-btn is-primary"
                          @click="openWalletModalById(Number(live.creator_id))"
                        >
                          主播钱包
                        </button>
                        <button
                          type="button"
                          class="link-btn is-danger"
                          @click="closeLive(live.live_session_id)"
                        >
                          强制下播
                        </button>
                      </div>
                    </td>
                  </tr>
                  <tr v-if="!filteredLives.length">
                    <td colspan="4" class="empty">
                      {{ loading ? '正在加载直播间…' : '当前暂无开放中的直播间' }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div v-if="nextCursor" class="table-footer">
              <button type="button" class="btn btn-default" :disabled="loading" @click="loadMore">
                加载更多直播间
              </button>
            </div>
          </div>
        </section>

        <!-- ==================== 5. 主播审核 / 举报处理 ==================== -->
        <section v-else-if="active === 'creators' || active === 'reports'" class="page-section">
          <div class="ruoyi-card search-card">
            <div class="filter-row">
              <div class="filter-item">
                <label>审核状态</label>
                <select v-model="reviewStatusFilter">
                  <option value="ALL">全部状态</option>
                  <option value="PENDING">待处理 (PENDING)</option>
                  <option value="DONE">已处理</option>
                </select>
              </div>
              <div class="filter-actions">
                <button type="button" class="btn btn-primary" :disabled="loading" @click="refresh">
                  刷新列表
                </button>
                <button
                  v-if="active === 'creators'"
                  type="button"
                  class="btn btn-default"
                  @click="showAdmissionModal = true"
                >
                  ⚙ 开播准入规则设置（当前：{{ admission.require_approval ? '需审核通过' : '免审开播' }}）
                </button>
              </div>
            </div>
          </div>

          <div class="ruoyi-card table-card">
            <div class="card-toolbar">
              <div class="toolbar-left">
                <span class="toolbar-title">{{ active === 'creators' ? '主播入驻审核列表' : '违规举报核查列表' }}</span>
                <span class="ruoyi-tag tag-info">共 {{ filteredReviewRows.length }} 条记录</span>
              </div>
              <span class="toolbar-note">
                {{
                  active === 'creators'
                    ? '核实材料后审批主播入驻资格；审核通过后授予开播权限'
                    : '核查用户提交的违规举报并记录结论'
                }}
              </span>
            </div>

            <div class="table-wrap">
              <table class="ruoyi-table">
                <thead>
                  <tr>
                    <th>单号 / 申请人</th>
                    <th>{{ active === 'creators' ? '申请人姓名/说明' : '被举报对象与内容' }}</th>
                    <th>{{ active === 'creators' ? '联系方式/材料编号' : '证据材料引用' }}</th>
                    <th>提交时间</th>
                    <th>状态与结论</th>
                    <th style="width: 190px">操作</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in filteredReviewRows" :key="row.review_id">
                    <td class="mono">
                      <strong>#{{ row.review_id }}</strong>
                      <small>用户 ID: {{ row.user_id }}</small>
                    </td>
                    <td v-if="active === 'creators'">{{ row.content }}</td>
                    <td v-else>
                      <span class="ruoyi-tag tag-info">{{ row.target_type }} · #{{ row.target_id }}</span>
                      <small>{{ row.content }}</small>
                    </td>
                    <td>{{ row.evidence_reference || '—' }}</td>
                    <td class="mono">{{ formatDate(row.created_at) }}</td>
                    <td>
                      <span :class="['ruoyi-tag', statusTagClass(row.status)]">
                        {{ statusLabel(row.status) }}
                      </span>
                      <small v-if="row.decision_reason">{{ row.decision_reason }}</small>
                    </td>
                    <td>
                      <div class="row-actions">
                        <template v-if="row.status === 'PENDING'">
                          <button
                            type="button"
                            class="link-btn is-primary"
                            :disabled="!!pendingCommand"
                            @click="reviewRequest(row, active === 'creators' ? 'APPROVED' : 'RESOLVED')"
                          >
                            {{ active === 'creators' ? '通过审核' : '标记已处理' }}
                          </button>
                          <button
                            type="button"
                            class="link-btn is-danger"
                            :disabled="!!pendingCommand"
                            @click="reviewRequest(row, active === 'creators' ? 'REJECTED' : 'DISMISSED')"
                          >
                            {{ active === 'creators' ? '驳回申请' : '不予处理' }}
                          </button>
                        </template>
                        <button
                          type="button"
                          class="link-btn is-primary"
                          @click="openWalletModalById(Number(row.user_id))"
                        >
                          查看用户
                        </button>
                      </div>
                    </td>
                  </tr>
                  <tr v-if="!filteredReviewRows.length">
                    <td colspan="6" class="empty">
                      {{ loading ? '正在加载记录…' : '暂无符合条件的申请单据' }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div v-if="nextCursor" class="table-footer">
              <button type="button" class="btn btn-default" :disabled="loading" @click="loadMore">
                加载更多记录
              </button>
            </div>
          </div>
        </section>

        <!-- ==================== 6. 礼物商城管理 ==================== -->
        <section v-else-if="active === 'gifts'" class="page-section">
          <div class="ruoyi-card search-card">
            <div class="filter-row">
              <div class="filter-item">
                <label>前台分类</label>
                <select v-model="giftCategoryFilter">
                  <option value="ALL">全部分类</option>
                  <option value="recommend">推荐</option>
                  <option value="heart">心意</option>
                  <option value="party">派对</option>
                  <option value="premium">典藏</option>
                </select>
              </div>
              <div class="filter-item">
                <label>上架状态</label>
                <select v-model="giftStatusFilter">
                  <option value="ALL">全部状态</option>
                  <option value="ENABLED">已上架</option>
                  <option value="DISABLED">已下架</option>
                </select>
              </div>
              <div class="filter-item">
                <label>礼物搜索</label>
                <input v-model.trim="giftKeyword" placeholder="标识或礼物名称" maxlength="32" />
              </div>
              <div class="filter-actions">
                <button
                  type="button"
                  class="btn btn-default"
                  @click="giftCategoryFilter = 'ALL'; giftStatusFilter = 'ALL'; giftKeyword = ''"
                >
                  重置筛选
                </button>
              </div>
            </div>
          </div>

          <div class="ruoyi-card table-card">
            <div class="card-toolbar">
              <div class="toolbar-left">
                <span class="toolbar-title">礼物目录管理</span>
                <span class="ruoyi-tag tag-info">共 {{ filteredGifts.length }} 款礼物</span>
              </div>
              <div class="toolbar-right">
                <button
                  type="button"
                  class="btn btn-primary"
                  :disabled="!!pendingCommand"
                  @click="editGift()"
                >
                  + 新增礼物
                </button>
                <button type="button" class="btn btn-default" :disabled="loading" @click="refresh">
                  刷新
                </button>
              </div>
            </div>

            <div class="table-wrap">
              <table class="ruoyi-table">
                <thead>
                  <tr>
                    <th>礼物图标 / 标识 / 名称</th>
                    <th>前台分类</th>
                    <th>金币价格</th>
                    <th>主播钻石奖励</th>
                    <th>PK 积分加成</th>
                    <th>动效类型</th>
                    <th>状态</th>
                    <th style="width: 120px">操作</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="gift in filteredGifts" :key="gift.gift_id">
                    <td>
                      <div class="gift-table-name">
                        <img
                          :src="gift.icon_url ? giftIconSrc(gift.icon_url) : giftSampleIcon(gift.gift_id)"
                          alt=""
                        />
                        <div>
                          <strong>{{ gift.display_name }}</strong>
                          <small class="mono">{{ gift.gift_id }}</small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span class="ruoyi-tag tag-primary">{{ giftCategoryLabel(gift.category) }}</span>
                    </td>
                    <td class="mono"><strong>{{ gift.coin_price }}</strong> 金币</td>
                    <td class="mono">{{ gift.diamond_reward }} 钻石</td>
                    <td class="mono">{{ gift.match_points }} 分</td>
                    <td>
                      <span class="ruoyi-tag tag-info">{{ gift.effect_type || 'none' }}</span>
                    </td>
                    <td>
                      <span :class="['ruoyi-tag', gift.enabled ? 'tag-success' : 'tag-info']">
                        {{ gift.enabled ? '已上架' : '已下架' }}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        class="link-btn is-primary"
                        :disabled="!!pendingCommand"
                        @click="editGift(gift)"
                      >
                        编辑礼物
                      </button>
                    </td>
                  </tr>
                  <tr v-if="!filteredGifts.length">
                    <td colspan="8" class="empty">
                      {{ loading ? '正在加载礼物目录…' : '暂无符合条件的礼物' }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <!-- ==================== 7. 提现审核 / 退款审核 ==================== -->
        <section v-else-if="active === 'withdrawals' || active === 'refunds'" class="page-section">
          <div class="ruoyi-card search-card">
            <div class="filter-row">
              <div class="filter-item">
                <label>单据状态</label>
                <select v-model="financeStatusFilter">
                  <option value="ALL">全部状态</option>
                  <option value="PENDING">待审核 (PENDING)</option>
                  <option value="APPROVED">待打款 (APPROVED)</option>
                  <option value="PAID">已打款 (PAID)</option>
                  <option value="REJECTED">已驳回 (REJECTED)</option>
                </select>
              </div>
              <div class="filter-actions">
                <button type="button" class="btn btn-primary" :disabled="loading" @click="refresh">
                  刷新单据
                </button>
                <button
                  v-if="financeStatusFilter !== 'ALL'"
                  type="button"
                  class="btn btn-default"
                  @click="financeStatusFilter = 'ALL'"
                >
                  重置
                </button>
              </div>
            </div>
          </div>

          <div class="ruoyi-card table-card">
            <div class="card-toolbar">
              <div class="toolbar-left">
                <span class="toolbar-title">
                  {{ active === 'withdrawals' ? '主播提现申请审核' : '用户充值退款审核' }}
                </span>
                <span class="ruoyi-tag tag-info">共 {{ filteredFinanceRows.length }} 笔</span>
              </div>
              <div class="toolbar-right">
                <button
                  v-if="active === 'withdrawals'"
                  type="button"
                  class="btn btn-primary"
                  :disabled="saving"
                  @click="exportWithdrawals"
                >
                  ↓ 导出 Excel CSV
                </button>
              </div>
            </div>

            <div class="table-wrap">
              <table class="ruoyi-table">
                <thead>
                  <tr>
                    <th>单号 / 申请时间</th>
                    <th>申请人 / 收款或原订单信息</th>
                    <th>申请金额 / 明细</th>
                    <th>当前状态 / 回执号</th>
                    <th style="width: 220px">操作</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in filteredFinanceRows" :key="row.withdrawal_id || row.refund_id">
                    <td class="mono">
                      <strong>#{{ row.withdrawal_id || row.refund_id }}</strong>
                      <small>{{ formatDate(row.created_at) }}</small>
                    </td>
                    <td>
                      <strong>用户 ID: {{ row.user_id }}</strong>
                      <small v-if="row.payout_method">
                        {{ row.payout_method }} · {{ row.payout_name }} · {{ row.payout_account }}
                      </small>
                      <small v-else>
                        原充值单：{{ row.recharge_request_id }} · 原因：{{ row.reason }}
                      </small>
                    </td>
                    <td class="mono">
                      <strong class="positive">
                        {{ money(active === 'withdrawals' ? row.payout_fen : row.amount_fen) }}
                      </strong>
                      <small v-if="row.diamonds">
                        消耗 {{ row.diamonds }} 钻石 · 平台分成 {{ money(row.fee_fen) }}
                      </small>
                    </td>
                    <td>
                      <span :class="['ruoyi-tag', statusTagClass(row.status)]">
                        {{ statusLabel(row.status) }}
                      </span>
                      <small v-if="row.payment_ref" class="mono">回执：{{ row.payment_ref }}</small>
                    </td>
                    <td>
                      <div class="row-actions">
                        <button
                          v-if="row.status === 'PENDING'"
                          type="button"
                          class="link-btn is-primary"
                          :disabled="!!pendingCommand"
                          @click="startReview(row, 'APPROVE')"
                        >
                          通过审核
                        </button>
                        <button
                          v-if="row.status === 'PENDING'"
                          type="button"
                          class="link-btn is-danger"
                          :disabled="!!pendingCommand"
                          @click="startReview(row, 'REJECT')"
                        >
                          驳回申请
                        </button>
                        <button
                          v-if="row.status === 'APPROVED'"
                          type="button"
                          class="link-btn is-primary"
                          :disabled="!!pendingCommand"
                          @click="startReview(row, 'PAID')"
                        >
                          登记人工打款
                        </button>
                        <button
                          type="button"
                          class="link-btn is-primary"
                          @click="openWalletModalById(Number(row.user_id))"
                        >
                          查看钱包
                        </button>
                      </div>
                    </td>
                  </tr>
                  <tr v-if="!filteredFinanceRows.length">
                    <td colspan="5" class="empty">
                      {{ loading ? '正在加载单据…' : error ? '加载失败，请重试' : '暂无符合条件的单据' }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div v-if="nextCursor" class="table-footer">
              <button type="button" class="btn btn-default" :disabled="loading" @click="loadMore">
                加载更多单据
              </button>
            </div>
          </div>
        </section>

        <!-- ==================== 8. 人工充值入账 ==================== -->
        <section v-else-if="active === 'orders'" class="page-section">
          <div class="ruoyi-card table-card">
            <div class="card-toolbar">
              <div class="toolbar-left">
                <span class="toolbar-title">人工充值入账记录</span>
                <span class="ruoyi-tag tag-info">当前展示 {{ rows.length }} 条</span>
              </div>
              <div class="toolbar-right">
                <button
                  type="button"
                  class="btn btn-primary"
                  @click="openManualRechargeModal('')"
                >
                  + 新增人工充值入账
                </button>
                <button type="button" class="btn btn-default" :disabled="loading" @click="refresh">
                  刷新记录
                </button>
              </div>
            </div>

            <div class="table-wrap">
              <table class="ruoyi-table">
                <thead>
                  <tr>
                    <th>操作请求单号</th>
                    <th>充值用户 ID</th>
                    <th>入账金币</th>
                    <th>入账后余额</th>
                    <th>操作管理员 / 入账原因</th>
                    <th>入账时间</th>
                    <th style="width: 120px">操作</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in rows" :key="row.request_id">
                    <td class="mono">{{ row.request_id }}</td>
                    <td class="mono"><strong>{{ row.user_id }}</strong></td>
                    <td class="mono positive"><strong>+{{ row.coins }}</strong> 金币</td>
                    <td class="mono">{{ row.balance_after }} 金币</td>
                    <td>
                      <span>管理员 #{{ row.operator_id }}</span>
                      <small>{{ row.reason }}</small>
                    </td>
                    <td class="mono">{{ formatDate(row.created_at) }}</td>
                    <td>
                      <button
                        type="button"
                        class="link-btn is-primary"
                        @click="openWalletModalById(Number(row.user_id))"
                      >
                        查看钱包
                      </button>
                    </td>
                  </tr>
                  <tr v-if="!rows.length">
                    <td colspan="7" class="empty">
                      {{ loading ? '正在加载记录…' : error ? '加载失败，请重试' : '暂无人工充值入账记录' }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div v-if="nextCursor" class="table-footer">
              <button type="button" class="btn btn-default" :disabled="loading" @click="loadMore">
                加载更多记录
              </button>
            </div>
          </div>
        </section>

        <!-- ==================== 9. 公屏管理 ==================== -->
        <section v-else-if="active === 'chat'" class="page-section">
          <div class="ruoyi-card search-card">
            <form class="filter-row" @submit.prevent="loadChat()">
              <div class="filter-item">
                <label>直播间编号</label>
                <input
                  v-model.trim="chatRoomId"
                  inputmode="numeric"
                  pattern="[1-9][0-9]{0,15}"
                  placeholder="请输入正整数直播间 ID"
                  required
                />
              </div>
              <div class="filter-actions">
                <button type="submit" class="btn btn-primary" :disabled="loading">
                  查询公屏消息
                </button>
                <button
                  type="button"
                  class="btn btn-default"
                  :disabled="loading"
                  @click="chatRoomId = ''; chatMessages = []; chatActions = []"
                >
                  清空
                </button>
              </div>
            </form>
          </div>

          <div class="ruoyi-card table-card">
            <div class="card-toolbar">
              <div class="toolbar-left">
                <span class="toolbar-title">
                  直播间公屏弹幕记录 {{ chatRoomId ? `（房间 #${chatRoomId}）` : '' }}
                </span>
                <span class="ruoyi-tag tag-info">{{ chatMessages.length }} 条消息</span>
              </div>
              <span class="toolbar-note">隐藏后客户端自动撤回展示；可对违规发言用户执行禁言</span>
            </div>

            <div class="table-wrap">
              <table class="ruoyi-table">
                <thead>
                  <tr>
                    <th style="width: 160px">消息ID / 时间</th>
                    <th style="width: 150px">发言用户</th>
                    <th>发言内容</th>
                    <th style="width: 100px">状态</th>
                    <th style="width: 210px">操作</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="message in chatMessages" :key="message.id">
                    <td class="mono">
                      <strong>#{{ message.id }}</strong>
                      <small>{{ formatDate(message.created_at) }}</small>
                    </td>
                    <td>
                      <strong>{{ message.username }}</strong>
                      <small class="mono">ID: {{ message.user_id }}</small>
                    </td>
                    <td>{{ message.text }}</td>
                    <td>
                      <span :class="['ruoyi-tag', message.hidden ? 'tag-danger' : 'tag-success']">
                        {{ message.hidden ? '已隐藏' : '正常可见' }}
                      </span>
                    </td>
                    <td>
                      <div class="row-actions">
                        <button
                          type="button"
                          class="link-btn is-danger"
                          :disabled="!!pendingCommand || message.hidden"
                          @click="reviewChat(message, 'HIDE')"
                        >
                          隐藏消息
                        </button>
                        <button
                          type="button"
                          class="link-btn is-danger"
                          :disabled="!!pendingCommand"
                          @click="reviewChat(message, 'MUTE')"
                        >
                          禁言用户
                        </button>
                        <button
                          type="button"
                          class="link-btn is-primary"
                          :disabled="!!pendingCommand"
                          @click="reviewChat(message, 'UNMUTE')"
                        >
                          解除禁言
                        </button>
                      </div>
                    </td>
                  </tr>
                  <tr v-if="!chatMessages.length">
                    <td colspan="5" class="empty">
                      {{ chatRoomId ? '该直播间暂无公屏发言记录' : '请在上方输入直播间编号后点击「查询公屏消息」' }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div v-if="chatBefore" class="table-footer">
              <button type="button" class="btn btn-default" :disabled="loading" @click="loadChat(true)">
                加载更早消息
              </button>
            </div>
          </div>

          <div class="ruoyi-card table-card">
            <div class="card-toolbar">
              <span class="toolbar-title">该房间最近公屏处置记录</span>
            </div>
            <div class="table-wrap">
              <table class="ruoyi-table">
                <thead>
                  <tr>
                    <th>处置时间</th>
                    <th>操作管理员 / 目标用户</th>
                    <th>处置动作</th>
                    <th>处置原因</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="action in chatActions" :key="action.id">
                    <td class="mono">{{ formatDate(action.created_at) }}</td>
                    <td class="mono">管理员 #{{ action.operator_id }} → 用户 #{{ action.user_id }}</td>
                    <td>
                      <span class="ruoyi-tag tag-warning">{{ statusLabel(action.command.action) }}</span>
                    </td>
                    <td>{{ action.command.reason }}</td>
                  </tr>
                  <tr v-if="!chatActions.length">
                    <td colspan="4" class="empty">暂无该房间的公屏处置记录</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <!-- ==================== 10. 公会组织管理（新增补齐模块） ==================== -->
        <section v-else-if="active === 'guilds'" class="page-section">
          <div class="ruoyi-card table-card">
            <div class="card-toolbar">
              <div class="toolbar-left">
                <span class="toolbar-title">主播公会管理与入会审批</span>
                <span class="ruoyi-tag tag-info">共 {{ guilds.length }} 个公会</span>
              </div>
              <button type="button" class="btn btn-default" :disabled="loading" @click="refresh">
                刷新公会列表
              </button>
            </div>

            <div class="table-wrap">
              <table class="ruoyi-table">
                <thead>
                  <tr>
                    <th>公会 ID</th>
                    <th>公会名称 / 简介</th>
                    <th>会长用户 ID</th>
                    <th>正式成员数</th>
                    <th>待审入会申请</th>
                    <th>状态</th>
                    <th style="width: 260px">操作</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="g in guilds" :key="g.id">
                    <td class="mono"><strong>#{{ g.id }}</strong></td>
                    <td>
                      <strong>{{ g.name }}</strong>
                      <small>{{ g.description || '暂无简介' }}</small>
                    </td>
                    <td class="mono">用户 #{{ g.founder_id }}</td>
                    <td class="mono">{{ g.member_count }} 人</td>
                    <td>
                      <span :class="['ruoyi-tag', g.pending_application_count > 0 ? 'tag-warning' : 'tag-info']">
                        {{ g.pending_application_count }} 条待审
                      </span>
                    </td>
                    <td>
                      <span :class="['ruoyi-tag', g.status === 'ACTIVE' ? 'tag-success' : g.status === 'SUSPENDED' ? 'tag-warning' : 'tag-danger']">
                        {{ guildStatusLabel(g.status) }}
                      </span>
                    </td>
                    <td>
                      <div class="row-actions">
                        <button
                          type="button"
                          class="link-btn is-primary"
                          @click="openGuildDetail(g.id)"
                        >
                          成员与入会审批
                        </button>
                        <button
                          v-if="g.status !== 'ACTIVE'"
                          type="button"
                          class="link-btn is-primary"
                          :disabled="saving"
                          @click="updateGuildStatus(g.id, 'ACTIVE')"
                        >
                          恢复正常
                        </button>
                        <button
                          v-if="g.status === 'ACTIVE'"
                          type="button"
                          class="link-btn is-danger"
                          :disabled="saving"
                          @click="updateGuildStatus(g.id, 'SUSPENDED')"
                        >
                          暂停公会
                        </button>
                        <button
                          v-if="g.status !== 'CLOSED'"
                          type="button"
                          class="link-btn is-danger"
                          :disabled="saving"
                          @click="updateGuildStatus(g.id, 'CLOSED')"
                        >
                          关闭
                        </button>
                      </div>
                    </td>
                  </tr>
                  <tr v-if="!guilds.length">
                    <td colspan="7" class="empty">
                      {{ loading ? '正在加载公会列表…' : '当前暂无已创建的公会组织' }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <!-- ==================== 11. 贵族等级定价目录（新增补齐模块） ==================== -->
        <section v-else-if="active === 'nobles'" class="page-section">
          <div class="ruoyi-card table-card">
            <div class="card-toolbar">
              <div class="toolbar-left">
                <span class="toolbar-title">贵族商城等级定价配置</span>
                <span class="ruoyi-tag tag-info">共 {{ nobleLevels.length }} 个等级项</span>
              </div>
              <div class="toolbar-right">
                <button type="button" class="btn btn-primary" @click="openNobleEditor()">
                  + 新增/配置贵族等级
                </button>
                <button type="button" class="btn btn-default" :disabled="loading" @click="refresh">
                  刷新
                </button>
              </div>
            </div>

            <div class="table-wrap">
              <table class="ruoyi-table">
                <thead>
                  <tr>
                    <th>等级序号</th>
                    <th>贵族名称</th>
                    <th>特权说明</th>
                    <th>开通价格（金币）</th>
                    <th>有效期（天）</th>
                    <th>状态</th>
                    <th style="width: 120px">操作</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="item in nobleLevels" :key="item.level">
                    <td class="mono"><strong>Lv.{{ item.level }}</strong></td>
                    <td><strong>{{ item.name }}</strong></td>
                    <td>{{ item.description || '—' }}</td>
                    <td class="mono"><strong>{{ item.price_coins }}</strong> 金币</td>
                    <td class="mono">{{ item.duration_days }} 天</td>
                    <td>
                      <span :class="['ruoyi-tag', item.enabled ? 'tag-success' : 'tag-info']">
                        {{ item.enabled ? '已启用' : '已停用' }}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        class="link-btn is-primary"
                        @click="openNobleEditor(item)"
                      >
                        编辑定价
                      </button>
                    </td>
                  </tr>
                  <tr v-if="!nobleLevels.length">
                    <td colspan="7" class="empty">
                      {{ loading ? '正在加载贵族等级…' : '暂未配置贵族等级定价，可点击右上角新增' }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <!-- ==================== 12. 装扮商城目录（新增补齐模块） ==================== -->
        <section v-else-if="active === 'costumes'" class="page-section">
          <div class="ruoyi-card table-card">
            <div class="card-toolbar">
              <div class="toolbar-left">
                <span class="toolbar-title">个性装扮商城管理</span>
                <span class="ruoyi-tag tag-info">共 {{ costumeItems.length }} 件装扮</span>
              </div>
              <div class="toolbar-right">
                <button type="button" class="btn btn-primary" @click="openCostumeEditor()">
                  + 新增装扮商品
                </button>
                <button type="button" class="btn btn-default" :disabled="loading" @click="refresh">
                  刷新
                </button>
              </div>
            </div>

            <div class="table-wrap">
              <table class="ruoyi-table">
                <thead>
                  <tr>
                    <th>装扮 ID</th>
                    <th>装扮分类</th>
                    <th>装扮名称 / 描述</th>
                    <th>资源地址</th>
                    <th>售价（金币）</th>
                    <th>状态</th>
                    <th style="width: 120px">操作</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="item in costumeItems" :key="item.id">
                    <td class="mono"><strong>#{{ item.id }}</strong></td>
                    <td><span class="ruoyi-tag tag-primary">{{ item.category }}</span></td>
                    <td>
                      <strong>{{ item.name }}</strong>
                      <small>{{ item.description || '—' }}</small>
                    </td>
                    <td class="mono"><small>{{ item.asset_url || '—' }}</small></td>
                    <td class="mono"><strong>{{ item.price_coins }}</strong> 金币</td>
                    <td>
                      <span :class="['ruoyi-tag', item.enabled ? 'tag-success' : 'tag-info']">
                        {{ item.enabled ? '已上架' : '已下架' }}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        class="link-btn is-primary"
                        @click="openCostumeEditor(item)"
                      >
                        编辑装扮
                      </button>
                    </td>
                  </tr>
                  <tr v-if="!costumeItems.length">
                    <td colspan="7" class="empty">
                      {{ loading ? '正在加载装扮目录…' : '暂无装扮商品，点击右上角「+ 新增装扮商品」创建' }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <!-- ==================== 13. 邀请奖励规则 ==================== -->
        <section v-else-if="active === 'referrals'" class="page-section">
          <div class="ruoyi-card form-card">
            <div class="card-toolbar">
              <div class="toolbar-left">
                <span class="toolbar-title">邀请分成奖励规则设置</span>
                <span :class="['ruoyi-tag', referral.configured ? 'tag-success' : 'tag-info']">
                  {{ referral.configured ? '自定义配置生效中' : '默认规则' }} · 版本 v{{ referral.version }}
                </span>
              </div>
              <button type="button" class="btn btn-default" :disabled="loading" @click="refresh">
                刷新规则
              </button>
            </div>

            <form class="ruoyi-form" @submit.prevent="saveReferrals">
              <label class="switch-row">
                <input v-model="referral.enabled" type="checkbox" />
                <strong>启用下级充值与提现邀请奖励</strong>
              </label>

              <div class="form-grid">
                <label class="form-field">
                  <span>下级充值返利比例（%） <em class="required">*</em></span>
                  <input
                    v-model.number="rechargePercent"
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    required
                  />
                </label>
                <label class="form-field">
                  <span>下级提现奖励比例（%） <em class="required">*</em></span>
                  <input
                    v-model.number="withdrawalPercent"
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    required
                  />
                </label>
              </div>

              <p class="ruoyi-hint">
                说明：奖励在下级充值到账或提现完成时自动计入邀请人的平台消费金币余额，不可直接提现。变更仅对后续新产生订单生效。
              </p>

              <label class="form-field">
                <span>修改原因 <em class="required">*</em></span>
                <input
                  v-model="referral.reason"
                  required
                  maxlength="200"
                  placeholder="请填写本次修改邀请规则的原因"
                />
              </label>

              <div class="form-actions">
                <button
                  type="submit"
                  class="btn btn-primary"
                  :disabled="saving || loading || !referralLoaded || !!pendingCommand"
                >
                  {{ saving ? '保存中…' : '保存邀请奖励规则' }}
                </button>
              </div>
            </form>
          </div>
        </section>

        <!-- ==================== 14. 等级达成条件 ==================== -->
        <section v-else-if="active === 'levels'" class="page-section">
          <div class="ruoyi-card form-card">
            <div class="card-toolbar">
              <div class="toolbar-left">
                <span class="toolbar-title">用户与主播等级升级门槛</span>
                <span class="ruoyi-tag tag-info">版本 v{{ levels.version }}</span>
              </div>
              <button type="button" class="btn btn-default" :disabled="loading" @click="refresh">
                刷新门槛
              </button>
            </div>

            <form class="ruoyi-form" @submit.prevent="saveLevels">
              <p class="ruoyi-hint">
                用户按累计消费金币升级，主播按累计获得钻石升级。Lv.1 为初始等级无门槛，最高为 Lv.6。
              </p>

              <div v-for="(_, index) in levels.viewer_thresholds" :key="index" class="form-grid">
                <label class="form-field">
                  <span>用户 Lv.{{ index + 2 }} 所需累计金币 <em class="required">*</em></span>
                  <input
                    v-model.number="levels.viewer_thresholds[index]"
                    type="number"
                    min="1"
                    max="1000000000000"
                    step="1"
                    required
                  />
                </label>
                <label class="form-field">
                  <span>主播 Lv.{{ index + 2 }} 所需累计钻石 <em class="required">*</em></span>
                  <input
                    v-model.number="levels.creator_thresholds[index]"
                    type="number"
                    min="1"
                    max="1000000000000"
                    step="1"
                    required
                  />
                </label>
              </div>

              <label class="form-field">
                <span>修改原因 <em class="required">*</em></span>
                <input
                  v-model="levels.reason"
                  required
                  maxlength="200"
                  placeholder="请填写本次修改等级门槛的原因"
                />
              </label>

              <div class="form-actions">
                <button
                  type="submit"
                  class="btn btn-primary"
                  :disabled="saving || loading || !levelsLoaded || !!pendingCommand"
                >
                  {{ saving ? '保存中…' : '保存等级条件' }}
                </button>
              </div>
            </form>
          </div>
        </section>

        <!-- ==================== 15. 平台资金规则 ==================== -->
        <section v-else-if="active === 'finance'" class="page-section">
          <div class="ruoyi-card form-card">
            <div class="card-toolbar">
              <div class="toolbar-left">
                <span class="toolbar-title">平台提现与结算资金规则</span>
                <span :class="['ruoyi-tag', settings.configured ? 'tag-success' : 'tag-warning']">
                  {{ settings.configured ? '已配置' : '待首次配置' }} · 版本 v{{ settings.version }}
                </span>
              </div>
              <button type="button" class="btn btn-default" :disabled="loading" @click="refresh">
                刷新规则
              </button>
            </div>

            <form class="ruoyi-form" @submit.prevent="saveSettings">
              <p class="ruoyi-hint">
                未配置前不会向主播开放提现功能。兑换金额与平台分成均向下取整至分（人民币），规则变更仅影响之后提交的新提现单。
              </p>

              <label class="switch-row">
                <input v-model="settings.rules.withdrawals_enabled" type="checkbox" />
                <strong>开放主播钻石提现申请</strong>
              </label>

              <div class="form-grid">
                <label class="form-field">
                  <span>兑换基准：钻石单位数 <em class="required">*</em></span>
                  <input v-model.number="settings.rules.diamond_units" type="number" min="1" required />
                </label>
                <label class="form-field">
                  <span>对应兑换金额（人民币：分） <em class="required">*</em></span>
                  <input v-model.number="settings.rules.fiat_fen" type="number" min="1" required />
                </label>
                <label class="form-field">
                  <span>平台抽成比例（基点 bps，100 = 1%） <em class="required">*</em></span>
                  <input
                    v-model.number="settings.rules.platform_fee_bps"
                    type="number"
                    min="0"
                    max="10000"
                    required
                  />
                </label>
                <label class="form-field">
                  <span>单次最低提现钻石数 <em class="required">*</em></span>
                  <input
                    v-model.number="settings.rules.minimum_withdraw_diamonds"
                    type="number"
                    min="1"
                    required
                  />
                </label>
              </div>

              <label class="form-field">
                <span>允许的收款方式标识（英文逗号分隔，如 bank,alipay,wechat） <em class="required">*</em></span>
                <input v-model="payoutMethods" placeholder="bank,alipay" required />
              </label>

              <label class="switch-row">
                <input v-model="settings.rules.refund_consumed_coins_allowed" type="checkbox" />
                <span>允许已消费金币的充值订单申请退款</span>
              </label>

              <label class="form-field">
                <span>操作原因 <em class="required">*</em></span>
                <input
                  v-model="settings.reason"
                  required
                  maxlength="200"
                  placeholder="请填写本次修改资金结算规则的原因（记入资金审计日志）"
                />
              </label>

              <div class="form-actions">
                <button
                  type="submit"
                  class="btn btn-primary"
                  :disabled="saving || !!pendingCommand || loading"
                >
                  {{ saving ? '保存中…' : '保存资金规则' }}
                </button>
              </div>
            </form>
          </div>
        </section>

        <!-- ==================== 16. 平台资质备案（新增补齐模块） ==================== -->
        <section v-else-if="active === 'qualification'" class="page-section">
          <div class="ruoyi-card form-card">
            <div class="card-toolbar">
              <div class="toolbar-left">
                <span class="toolbar-title">平台主体与资质备案公示配置</span>
                <span :class="['ruoyi-tag', qualification.configured ? 'tag-success' : 'tag-info']">
                  {{ qualification.published ? '已对外公示' : '未公示' }}
                </span>
              </div>
              <button type="button" class="btn btn-default" :disabled="loading" @click="refresh">
                刷新配置
              </button>
            </div>

            <form class="ruoyi-form" @submit.prevent="saveQualification">
              <div class="form-grid">
                <label class="form-field">
                  <span>平台名称 <em class="required">*</em></span>
                  <input v-model.trim="qualification.platform_name" maxlength="120" placeholder="例如：现场直播" />
                </label>
                <label class="form-field">
                  <span>运营主体企业名称 <em class="required">*</em></span>
                  <input v-model.trim="qualification.subject_name" maxlength="160" placeholder="请输入营业执照主体全称" />
                </label>
                <label class="form-field">
                  <span>统一社会信用代码 / 注册号 <em class="required">*</em></span>
                  <input v-model.trim="qualification.registration_number" maxlength="64" placeholder="请输入信用代码" />
                </label>
                <label class="form-field">
                  <span>官方联系邮箱</span>
                  <input v-model.trim="qualification.contact_email" type="email" maxlength="160" placeholder="contact@example.com" />
                </label>
                <label class="form-field">
                  <span>ICP 备案号</span>
                  <input v-model.trim="qualification.icp_record" maxlength="120" placeholder="例如：京ICP备XXXXXXXX号-1" />
                </label>
                <label class="form-field">
                  <span>网络文化经营许可证号</span>
                  <input v-model.trim="qualification.network_culture_license" maxlength="120" />
                </label>
                <label class="form-field">
                  <span>信息网络传播视听节目/直播备案号</span>
                  <input v-model.trim="qualification.live_service_license" maxlength="120" />
                </label>
                <label class="form-field">
                  <span>办公/注册地址</span>
                  <input v-model.trim="qualification.office_address" maxlength="240" />
                </label>
              </div>

              <label class="switch-row">
                <input v-model="qualification.published" type="checkbox" />
                <strong>在前台「平台资质」页面对外公示以上信息</strong>
              </label>

              <label class="form-field">
                <span>修改原因 <em class="required">*</em></span>
                <input
                  v-model.trim="qualification.reason"
                  required
                  maxlength="200"
                  placeholder="请填写本次保存资质信息的原因"
                />
              </label>

              <div class="form-actions">
                <button type="submit" class="btn btn-primary" :disabled="saving || loading">
                  {{ saving ? '保存中…' : '保存资质配置' }}
                </button>
              </div>
            </form>
          </div>
        </section>

        <!-- ==================== 17. 客服二维码 & 充值二维码 ==================== -->
        <section v-else-if="active === 'support-qr' || active === 'recharge-qr'" class="page-section">
          <div class="ruoyi-card form-card">
            <div class="card-toolbar">
              <div class="toolbar-left">
                <span class="toolbar-title">
                  {{ active === 'support-qr' ? '官方客服二维码设置' : '线下充值收款二维码设置' }}
                </span>
                <span :class="['ruoyi-tag', qrConfigured ? 'tag-success' : 'tag-warning']">
                  {{ qrConfigured ? '已上传生效' : '尚未设置二维码' }}
                </span>
              </div>
              <div class="toolbar-right">
                <button
                  type="button"
                  :class="['btn', active === 'support-qr' ? 'btn-primary' : 'btn-default']"
                  @click="selectTab('support-qr')"
                >
                  客服二维码
                </button>
                <button
                  type="button"
                  :class="['btn', active === 'recharge-qr' ? 'btn-primary' : 'btn-default']"
                  @click="selectTab('recharge-qr')"
                >
                  充值二维码
                </button>
              </div>
            </div>

            <div class="qr-panel">
              <div class="qr-preview-box">
                <img
                  v-if="qrConfigured"
                  :src="`${apiBase}/qr/${active === 'support-qr' ? 'support' : 'recharge'}?v=${qrVersion}`"
                  alt="当前二维码预览"
                  class="support-qr-preview"
                />
                <div v-else class="qr-empty">当前尚未上传二维码图片</div>
              </div>

              <div class="qr-upload-controls">
                <p class="ruoyi-hint">
                  支持 PNG、JPEG、WebP 格式静态图片，文件大小不超过 3MB。上传成功后客户端打开对应弹窗即可看到最新二维码。
                </p>
                <label class="btn btn-primary upload-btn">
                  {{ saving ? '正在上传…' : qrConfigured ? '重新上传替换二维码' : '选择图片上传二维码' }}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    :disabled="saving"
                    @change="uploadQr"
                  />
                </label>
              </div>
            </div>
          </div>
        </section>

        <!-- ==================== 18. 三方服务接入状态（新增补齐模块） ==================== -->
        <section v-else-if="active === 'integrations'" class="page-section">
          <div class="ruoyi-card table-card">
            <div class="card-toolbar">
              <div class="toolbar-left">
                <span class="toolbar-title">外部支付与实名认证网关接入状态</span>
              </div>
              <button type="button" class="btn btn-default" :disabled="loading" @click="refresh">
                刷新状态
              </button>
            </div>

            <div v-if="integrationsInfo" class="stat-grid">
              <div class="stat-card" :class="integrationsInfo.payments?.enabled ? 'accent-1' : 'accent-2'">
                <div class="stat-header">
                  <span>在线支付与自动打款网关</span>
                  <span class="ruoyi-tag" :class="integrationsInfo.payments?.enabled ? 'tag-success' : 'tag-warning'">
                    {{ integrationsInfo.payments?.enabled ? '已启用' : '离线人工模式' }}
                  </span>
                </div>
                <strong class="stat-value">{{ integrationsInfo.payments?.provider || 'alipay' }}</strong>
                <p class="ruoyi-hint">未启用真实网关时，充值与提现打款均通过后台人工核实登记，不会伪造交易。</p>
              </div>

              <div class="stat-card" :class="integrationsInfo.identity?.enabled ? 'accent-1' : 'accent-2'">
                <div class="stat-header">
                  <span>第三方实名认证网关</span>
                  <span class="ruoyi-tag" :class="integrationsInfo.identity?.enabled ? 'tag-success' : 'tag-warning'">
                    {{ integrationsInfo.identity?.enabled ? '已启用' : '未启用' }}
                  </span>
                </div>
                <strong class="stat-value">{{ integrationsInfo.identity?.provider || 'external_signed_adapter' }}</strong>
                <p class="ruoyi-hint">{{ integrationsInfo.message }}</p>
              </div>
            </div>
          </div>
        </section>

        <!-- ==================== 19. 业务设置变更记录 ==================== -->
        <section v-else-if="active === 'business-actions'" class="page-section">
          <div class="ruoyi-card table-card">
            <div class="card-toolbar">
              <div class="toolbar-left">
                <span class="toolbar-title">业务规则变更审计日志</span>
                <span class="ruoyi-tag tag-info">共展示 {{ rows.length }} 条</span>
              </div>
              <button type="button" class="btn btn-default" :disabled="loading" @click="refresh">
                刷新日志
              </button>
            </div>

            <div class="table-wrap">
              <table class="ruoyi-table">
                <thead>
                  <tr>
                    <th>变更时间 / 请求单号</th>
                    <th>变更模块</th>
                    <th>变更后规则快照</th>
                    <th>操作管理员 / 修改原因</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in rows" :key="row.action_id">
                    <td class="mono">
                      {{ formatDate(row.created_at) }}
                      <small>{{ row.request_id }}</small>
                    </td>
                    <td>
                      <span class="ruoyi-tag tag-primary">
                        {{
                          row.kind === 'REFERRALS'
                            ? '邀请奖励规则'
                            : row.kind === 'LEVELS'
                            ? '等级升级条件'
                            : '直播收费 · #' + row.target_id
                        }}
                      </span>
                    </td>
                    <td>
                      <template v-if="row.kind === 'REFERRALS'">
                        <strong>{{ row.settings.enabled ? '已启用' : '已关闭' }}</strong>
                        <small>
                          充值返利 {{ (row.settings.recharge_bps || 0) / 100 }}% / 提现奖励
                          {{ (row.settings.withdrawal_bps || 0) / 100 }}%
                        </small>
                      </template>
                      <template v-else-if="row.kind === 'LEVELS'">
                        <span>用户与主播 Lv.2–Lv.6 升级门槛</span>
                      </template>
                      <template v-else>
                        <strong>{{ row.settings.unlock_price_coins }} 金币</strong>
                      </template>
                      <small>版本 v{{ row.settings.version }}</small>
                    </td>
                    <td>
                      <strong>管理员 #{{ row.operator_id }}</strong>
                      <small>{{ row.reason }}</small>
                    </td>
                  </tr>
                  <tr v-if="!rows.length">
                    <td colspan="4" class="empty">
                      {{ loading ? '正在加载日志…' : '暂无业务规则变更记录' }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div v-if="nextCursor" class="table-footer">
              <button type="button" class="btn btn-default" :disabled="loading" @click="loadMore">
                加载更多记录
              </button>
            </div>
          </div>
        </section>

        <!-- ==================== 20. 直播处置 / 账号处置 / 资金审计 ==================== -->
        <section v-else-if="['actions', 'account-actions', 'audit'].includes(active)" class="page-section">
          <div class="ruoyi-card table-card">
            <div class="card-toolbar">
              <div class="toolbar-left">
                <span class="toolbar-title">{{ current.label }}</span>
                <span class="ruoyi-tag tag-info">当前页 {{ rows.length }} 条</span>
              </div>
              <button type="button" class="btn btn-default" :disabled="loading" @click="refresh">
                刷新日志
              </button>
            </div>

            <div class="table-wrap">
              <table class="ruoyi-table">
                <thead>
                  <tr>
                    <th>操作请求单号</th>
                    <th>操作管理员 / 目标对象</th>
                    <th>详情 / 状态</th>
                    <th>操作原因</th>
                    <th>记录时间</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in rows" :key="row.request_id">
                    <td class="mono">{{ row.request_id }}</td>
                    <td class="mono">
                      管理员 #{{ row.operator_id }} → 对象 #{{
                        row.live_session_id || row.subject_id || row.user_id || '—'
                      }}
                    </td>
                    <td>
                      <template v-if="active === 'account-actions'">
                        <span :class="['ruoyi-tag', row.disabled ? 'tag-danger' : 'tag-success']">
                          {{ row.disabled ? '禁用账号' : '解禁账号' }}
                        </span>
                        <small>{{ row.synced ? '已同步清退会话' : '同步中' }}</small>
                      </template>
                      <template v-else-if="active === 'audit'">
                        <span class="ruoyi-tag tag-primary">{{ row.kind }} · {{ row.action }}</span>
                        <small v-if="row.payment_ref" class="mono">回执：{{ row.payment_ref }}</small>
                      </template>
                      <template v-else>
                        <span class="ruoyi-tag tag-danger">强制关播</span>
                      </template>
                    </td>
                    <td>{{ row.reason }}</td>
                    <td class="mono">{{ formatDate(row.created_at) }}</td>
                  </tr>
                  <tr v-if="!rows.length">
                    <td colspan="5" class="empty">
                      {{ loading ? '正在加载审计记录…' : error ? '加载失败，请重试' : '暂无审计记录' }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- 游标分页（用于 actions） -->
            <div v-if="active === 'actions' && nextCursor" class="table-footer">
              <button type="button" class="btn btn-default" :disabled="loading" @click="loadMore">
                加载更多处置记录
              </button>
            </div>

            <!-- 页码分页（用于 account-actions 与 audit） -->
            <div v-if="['account-actions', 'audit'].includes(active)" class="pagination-bar">
              <span class="pagination-info">第 {{ recordPage }} 页</span>
              <div class="pagination-btns">
                <button
                  type="button"
                  class="btn btn-default btn-sm"
                  :disabled="loading || recordPage <= 1"
                  @click="recordPage--; refresh()"
                >
                  上一页
                </button>
                <button
                  type="button"
                  class="btn btn-default btn-sm"
                  :disabled="loading || !recordMore"
                  @click="recordPage++; refresh()"
                >
                  下一页
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>

    <!-- =====================================================================
         全局居中弹窗区（遵循 RuoYi 规范，彻底消除页面内联乱跳和原生弹窗）
         ===================================================================== -->
    <Teleport to="body">
      <!-- 弹窗 1：用户钱包余额查询、调账与快捷充值弹窗 -->
      <div
        v-if="walletModalUser"
        class="ruoyi-modal-backdrop"
        @click.self="closeWalletModal"
      >
        <div class="ruoyi-modal modal-lg" role="dialog" aria-modal="true" aria-labelledby="wallet-modal-title">
          <header class="ruoyi-modal-header">
            <div>
              <h3 id="wallet-modal-title">
                用户钱包与账务管理 · {{ walletModalUser.username || `用户 #${walletModalUser.id}` }}
              </h3>
              <small class="mono">用户 ID: {{ walletModalUser.id }}</small>
            </div>
            <button type="button" class="modal-close" :disabled="saving" @click="closeWalletModal">×</button>
          </header>

          <div class="ruoyi-modal-body">
            <!-- 余额概览横幅 -->
            <div class="wallet-summary-card">
              <div>
                <span class="wallet-label">当前可用金币余额</span>
                <strong class="wallet-amount mono">
                  {{ walletLoading ? '读取中…' : walletInfo ? `${walletInfo.balance_coins} 金币` : '—' }}
                </strong>
              </div>
              <div class="row-actions">
                <button
                  type="button"
                  class="btn btn-default btn-sm"
                  :disabled="walletLoading"
                  @click="loadWallet(walletModalUser.id)"
                >
                  ↻ 刷新余额
                </button>
                <button
                  type="button"
                  class="btn btn-default btn-sm"
                  @click="jumpToUserTransactions(walletModalUser.id); closeWalletModal()"
                >
                  查看消费流水
                </button>
              </div>
            </div>

            <!-- 操作模式切换：设置目标余额 vs 人工充值入账 -->
            <div class="modal-tabs">
              <button
                type="button"
                :class="['modal-tab', { active: walletModalTab === 'adjust' }]"
                @click="walletModalTab = 'adjust'"
              >
                直接设置余额（调账）
              </button>
              <button
                type="button"
                :class="['modal-tab', { active: walletModalTab === 'recharge' }]"
                @click="walletModalTab = 'recharge'"
              >
                人工充值入账（+金币）
              </button>
            </div>

            <!-- 子表单 A：设置目标余额 -->
            <form
              v-if="walletModalTab === 'adjust'"
              class="modal-subform"
              @submit.prevent="submitBalanceAdjustment"
            >
              <div class="form-grid">
                <label class="form-field">
                  <span>调整前当前余额（金币）</span>
                  <input :value="balanceEditor.expected_balance" disabled />
                </label>
                <label class="form-field">
                  <span>调整后目标余额（金币） <em class="required">*</em></span>
                  <input
                    v-model.number="balanceEditor.target_balance"
                    type="number"
                    min="0"
                    max="1000000000"
                    required
                    :disabled="!!balanceEditor.request_id"
                  />
                </label>
              </div>
              <label class="form-field">
                <span>调账原因（必填，记入审计流水） <em class="required">*</em></span>
                <input
                  v-model.trim="balanceEditor.reason"
                  maxlength="200"
                  required
                  placeholder="请说明调账原因，如：活动补发、异常扣款修正等"
                  :disabled="!!balanceEditor.request_id"
                />
              </label>
              <p v-if="balanceEditor.request_id" class="ruoyi-hint">
                待核实单号：<code class="mono">{{ balanceEditor.request_id }}</code>
              </p>
              <div class="form-actions">
                <button type="submit" class="btn btn-primary" :disabled="saving || walletLoading">
                  {{
                    saving
                      ? '提交中…'
                      : balanceEditor.request_id
                      ? '用原单号核实调账'
                      : `确认将余额设为 ${balanceEditor.target_balance} 金币`
                  }}
                </button>
              </div>
            </form>

            <!-- 子表单 B：快捷人工充值 -->
            <form
              v-else
              class="modal-subform"
              @submit.prevent="submitManualRecharge"
            >
              <div class="form-grid">
                <label class="form-field">
                  <span>充值用户 ID</span>
                  <input :value="manualRecharge.user_id" disabled />
                </label>
                <label class="form-field">
                  <span>增加金币数量（1 ~ 100000） <em class="required">*</em></span>
                  <input
                    v-model.number="manualRecharge.coins"
                    type="number"
                    min="1"
                    max="100000"
                    required
                    :disabled="!!manualRecharge.request_id"
                  />
                </label>
              </div>
              <label class="form-field">
                <span>入账原因（1~40字） <em class="required">*</em></span>
                <input
                  v-model.trim="manualRecharge.reason"
                  maxlength="40"
                  required
                  placeholder="如：线下收款核实入账"
                  :disabled="!!manualRecharge.request_id"
                />
              </label>
              <div class="form-actions">
                <button type="submit" class="btn btn-primary" :disabled="saving || walletLoading">
                  {{
                    saving
                      ? '入账中…'
                      : manualRecharge.request_id
                      ? '用原单号核实'
                      : `确认充值 +${manualRecharge.coins || 0} 金币`
                  }}
                </button>
              </div>
            </form>

            <!-- 历史余额调整记录表 -->
            <div class="modal-history-section">
              <h4>该用户历史调账记录（共 {{ balanceAdjustments.length }} 条）</h4>
              <div class="table-wrap">
                <table class="ruoyi-table">
                  <thead>
                    <tr>
                      <th>调整前</th>
                      <th>调整后</th>
                      <th>差额</th>
                      <th>操作人</th>
                      <th>调账原因</th>
                      <th>时间</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="row in balanceAdjustments" :key="row.id">
                      <td class="mono">{{ row.old_balance }}</td>
                      <td class="mono"><strong>{{ row.new_balance }}</strong></td>
                      <td :class="['mono', row.new_balance >= row.old_balance ? 'positive' : 'negative']">
                        {{ row.new_balance >= row.old_balance ? '+' : '' }}{{ row.new_balance - row.old_balance }}
                      </td>
                      <td class="mono">#{{ row.operator_id }}</td>
                      <td>{{ row.reason }}</td>
                      <td class="mono">{{ formatDate(row.created_at) }}</td>
                    </tr>
                    <tr v-if="!balanceAdjustments.length">
                      <td colspan="6" class="empty">该用户暂无后台余额调整记录</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <footer class="ruoyi-modal-footer">
            <button type="button" class="btn btn-default" @click="closeWalletModal">关闭窗口</button>
          </footer>
        </div>
      </div>

      <!-- 弹窗 2：通用审核与处置弹窗（替代原页面顶部内联表单） -->
      <div
        v-if="review"
        class="ruoyi-modal-backdrop"
        @click.self="review = null"
      >
        <div class="ruoyi-modal" role="dialog" aria-modal="true" aria-labelledby="review-modal-title">
          <header class="ruoyi-modal-header">
            <h3 id="review-modal-title">{{ review.title }}</h3>
            <button type="button" class="modal-close" :disabled="saving" @click="review = null">×</button>
          </header>
          <form class="ruoyi-modal-body" @submit.prevent="submitReview">
            <label v-if="review.command?.action === 'MUTE'" class="form-field">
              <span>禁言时长（分钟，1 ~ 10080） <em class="required">*</em></span>
              <input
                v-model.number="review.command.minutes"
                type="number"
                min="1"
                max="10080"
                required
              />
            </label>

            <label v-if="review.action === 'PAID'" class="form-field">
              <span>银行或支付渠道回执单号 <em class="required">*</em></span>
              <input
                v-model.trim="review.payment_ref"
                required
                maxlength="128"
                placeholder="请输入真实转账流水号或渠道回执单号"
              />
            </label>

            <p v-if="review.action === 'PAID'" class="ruoyi-hint">
              请务必核实线下或渠道实际付款成功后再登记。此操作会将单据状态确认为「已打款」。
            </p>

            <label class="form-field">
              <span>操作原因 / 审核意见 <em class="required">*</em></span>
              <textarea
                v-model.trim="review.reason"
                rows="3"
                required
                maxlength="200"
                placeholder="请填写本次操作或审核的原因（1~200字，记入后台审计日志）"
              ></textarea>
            </label>

            <footer class="ruoyi-modal-footer">
              <button type="button" class="btn btn-default" :disabled="saving" @click="review = null">
                取消
              </button>
              <button
                type="submit"
                class="btn btn-primary"
                :disabled="saving || !!pendingCommand || !review.reason"
              >
                {{ saving ? '正在提交…' : '确认提交' }}
              </button>
            </footer>
          </form>
        </div>
      </div>

      <!-- 弹窗 3：独立人工充值入账弹窗 -->
      <div
        v-if="showManualRechargeModal"
        class="ruoyi-modal-backdrop"
        @click.self="showManualRechargeModal = false"
      >
        <div class="ruoyi-modal" role="dialog" aria-modal="true" aria-labelledby="manual-recharge-title">
          <header class="ruoyi-modal-header">
            <h3 id="manual-recharge-title">新增人工充值入账</h3>
            <button type="button" class="modal-close" :disabled="saving" @click="showManualRechargeModal = false">×</button>
          </header>
          <form class="ruoyi-modal-body" @submit.prevent="submitManualRecharge">
            <p class="ruoyi-hint">确认线下收款后填写目标用户 ID 与入账金币。提交后用户金币余额立即增加。</p>
            <label class="form-field">
              <span>目标用户账号 ID <em class="required">*</em></span>
              <input
                v-model.trim="manualRecharge.user_id"
                inputmode="numeric"
                required
                placeholder="请输入正整数用户 ID"
                :disabled="!!manualRecharge.request_id"
              />
            </label>
            <label class="form-field">
              <span>入账金币数量（1 ~ 100000） <em class="required">*</em></span>
              <input
                v-model.number="manualRecharge.coins"
                type="number"
                min="1"
                max="100000"
                required
                :disabled="!!manualRecharge.request_id"
              />
            </label>
            <label class="form-field">
              <span>入账原因（1~40字） <em class="required">*</em></span>
              <input
                v-model.trim="manualRecharge.reason"
                maxlength="40"
                required
                placeholder="例如：线下转账核实入账"
                :disabled="!!manualRecharge.request_id"
              />
            </label>
            <p v-if="manualRecharge.request_id" class="ruoyi-hint">
              操作单号：<code class="mono">{{ manualRecharge.request_id }}</code>
            </p>
            <footer class="ruoyi-modal-footer">
              <button
                type="button"
                class="btn btn-default"
                :disabled="saving"
                @click="showManualRechargeModal = false"
              >
                取消
              </button>
              <button type="submit" class="btn btn-primary" :disabled="saving || loading">
                {{ saving ? '入账中…' : manualRecharge.request_id ? '用原单号核实' : '确认充值入账' }}
              </button>
            </footer>
          </form>
        </div>
      </div>

      <!-- 弹窗 4：礼物新增 / 编辑弹窗 -->
      <div
        v-if="giftEditor"
        class="ruoyi-modal-backdrop"
        @click.self="giftEditor = null"
      >
        <div class="ruoyi-modal modal-lg" role="dialog" aria-modal="true" aria-labelledby="gift-modal-title">
          <header class="ruoyi-modal-header">
            <h3 id="gift-modal-title">{{ giftEditor.existing ? `编辑礼物 · ${giftEditor.display_name}` : '新增商城礼物' }}</h3>
            <button type="button" class="modal-close" :disabled="saving" @click="giftEditor = null">×</button>
          </header>
          <form class="ruoyi-modal-body" @submit.prevent="saveGift">
            <div class="form-grid">
              <label class="form-field">
                <span>礼物英文标识 (ID) <em class="required">*</em></span>
                <input
                  v-model.trim="giftEditor.gift_id"
                  :disabled="giftEditor.existing || !!giftEditor.icon_url"
                  pattern="[a-zA-Z0-9_-]{1,32}"
                  required
                  maxlength="32"
                  placeholder="如 ROSE、ROCKET_01"
                />
              </label>
              <label class="form-field">
                <span>礼物展示名称 <em class="required">*</em></span>
                <input
                  v-model.trim="giftEditor.display_name"
                  required
                  maxlength="64"
                  placeholder="请输入前台展示名称"
                />
              </label>
            </div>

            <div class="gift-upload-row">
              <img
                :src="giftEditor.icon_url ? giftIconSrc(giftEditor.icon_url) : giftSampleIcon(giftEditor.gift_id)"
                alt="礼物图标预览"
                class="gift-modal-preview"
              />
              <div>
                <label class="btn btn-default btn-sm upload-btn">
                  {{ iconUploading ? '上传中…' : '上传礼物图片 (PNG/JPG/WebP)' }}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    :disabled="iconUploading || saving || !!pendingCommand"
                    @change="uploadGiftIcon"
                  />
                </label>
                <p class="ruoyi-hint">建议尺寸 512×512，不超过 3MB（上传前请先填写礼物标识）</p>
              </div>
            </div>

            <div class="form-grid">
              <label class="form-field">
                <span>前台分类 <em class="required">*</em></span>
                <select v-model="giftEditor.category" required>
                  <option value="recommend">推荐</option>
                  <option value="heart">心意</option>
                  <option value="party">派对</option>
                  <option value="premium">典藏</option>
                </select>
              </label>
              <label class="form-field">
                <span>金币价格（1 ~ 1000000） <em class="required">*</em></span>
                <input v-model.number="giftEditor.coin_price" type="number" min="1" max="1000000" required />
              </label>
              <label class="form-field">
                <span>主播钻石奖励 <em class="required">*</em></span>
                <input v-model.number="giftEditor.diamond_reward" type="number" min="0" max="1000000" required />
              </label>
              <label class="form-field">
                <span>PK 积分加成 <em class="required">*</em></span>
                <input v-model.number="giftEditor.match_points" type="number" min="0" max="1000000" required />
              </label>
            </div>

            <div class="form-grid">
              <label class="form-field">
                <span>外部特效资源类型</span>
                <select v-model="giftEditor.effect_type">
                  <option value="none">纯代码内置动效 (none)</option>
                  <option value="yyeva">全屏透明 MP4 (yyeva)</option>
                  <option value="svga">SVGA 动画 (svga)</option>
                  <option value="lottie">Lottie 动画 (lottie)</option>
                </select>
              </label>
              <label v-if="giftEditor.effect_type && giftEditor.effect_type !== 'none'" class="form-field">
                <span>特效资源 URL <em class="required">*</em></span>
                <input
                  v-model.trim="giftEditor.effect_url"
                  maxlength="512"
                  placeholder="https://... (.mp4 / .svga / .json)"
                  required
                />
              </label>
            </div>

            <label class="switch-row">
              <input v-model="giftEditor.enabled" type="checkbox" />
              <strong>上架该礼物（勾选后在直播间礼物面板展示）</strong>
            </label>

            <label class="form-field">
              <span>修改原因 <em class="required">*</em></span>
              <input
                v-model.trim="giftEditor.reason"
                required
                maxlength="200"
                placeholder="请填写新增或修改礼物的原因"
              />
            </label>

            <footer class="ruoyi-modal-footer">
              <button type="button" class="btn btn-default" @click="giftEditor = null">取消</button>
              <button
                type="submit"
                class="btn btn-primary"
                :disabled="saving || iconUploading || !!pendingCommand"
              >
                {{ iconUploading ? '图片上传中…' : saving ? '保存中…' : '保存礼物配置' }}
              </button>
            </footer>
          </form>
        </div>
      </div>

      <!-- 弹窗 5：直播收费设置弹窗 -->
      <div
        v-if="priceEditor"
        class="ruoyi-modal-backdrop"
        @click.self="priceEditor = null"
      >
        <div class="ruoyi-modal" role="dialog" aria-modal="true" aria-labelledby="price-modal-title">
          <header class="ruoyi-modal-header">
            <h3 id="price-modal-title">直播间 #{{ priceEditor.live_session_id }} · 门票收费设置</h3>
            <button type="button" class="modal-close" :disabled="saving" @click="priceEditor = null">×</button>
          </header>
          <form class="ruoyi-modal-body" @submit.prevent="saveWatchPrice">
            <p class="ruoyi-hint">
              当前配置版本 v{{ priceEditor.version }}。设为 0 金币表示免费公开观看；修改价格不会撤销已购票观众的观看权益。
            </p>
            <label class="form-field">
              <span>解锁观看价格（金币） <em class="required">*</em></span>
              <input
                v-model.number="priceEditor.unlock_price_coins"
                type="number"
                min="0"
                max="1000000"
                step="1"
                required
              />
            </label>
            <label class="form-field">
              <span>修改原因 <em class="required">*</em></span>
              <input
                v-model.trim="priceEditor.reason"
                required
                maxlength="200"
                placeholder="请填写调整该场直播收费价格的原因"
              />
            </label>
            <footer class="ruoyi-modal-footer">
              <button type="button" class="btn btn-default" :disabled="saving" @click="priceEditor = null">
                取消
              </button>
              <button
                type="submit"
                class="btn btn-primary"
                :disabled="saving || loading || !!pendingCommand"
              >
                {{ saving ? '保存中…' : '保存直播价格' }}
              </button>
            </footer>
          </form>
        </div>
      </div>

      <!-- 弹窗 6：主播开播准入规则弹窗 -->
      <div
        v-if="showAdmissionModal"
        class="ruoyi-modal-backdrop"
        @click.self="showAdmissionModal = false"
      >
        <div class="ruoyi-modal" role="dialog" aria-modal="true" aria-labelledby="admission-modal-title">
          <header class="ruoyi-modal-header">
            <h3 id="admission-modal-title">主播开播准入规则设置</h3>
            <button type="button" class="modal-close" :disabled="saving" @click="showAdmissionModal = false">×</button>
          </header>
          <form class="ruoyi-modal-body" @submit.prevent="saveAdmission">
            <label class="switch-row">
              <input v-model="admission.require_approval" type="checkbox" />
              <strong>要求主播入驻审核通过后才能开播</strong>
            </label>
            <p class="ruoyi-hint">
              开启后将同时撤销未通过入驻审核账号的现有开播推流权限；年龄与账号封禁限制继续独立生效。
            </p>
            <label class="form-field">
              <span>修改原因 <em class="required">*</em></span>
              <input
                v-model.trim="admission.reason"
                required
                maxlength="200"
                placeholder="请填写修改开播准入规则的原因"
              />
            </label>
            <footer class="ruoyi-modal-footer">
              <button type="button" class="btn btn-default" @click="showAdmissionModal = false">取消</button>
              <button
                type="submit"
                class="btn btn-primary"
                :disabled="saving || loading || !!pendingCommand"
              >
                {{ saving ? '保存中…' : '保存准入规则' }}
              </button>
            </footer>
          </form>
        </div>
      </div>

      <!-- 弹窗 7：公会详情与成员/入会申请审批弹窗 -->
      <div
        v-if="guildDetail"
        class="ruoyi-modal-backdrop"
        @click.self="guildDetail = null"
      >
        <div class="ruoyi-modal modal-lg" role="dialog" aria-modal="true" aria-labelledby="guild-modal-title">
          <header class="ruoyi-modal-header">
            <div>
              <h3 id="guild-modal-title">公会详情与入会审批 · {{ guildDetail.guild.name }}</h3>
              <small class="mono">公会 ID: #{{ guildDetail.guild.id }} · 会长 ID: #{{ guildDetail.guild.founder_id }}</small>
            </div>
            <button type="button" class="modal-close" @click="guildDetail = null">×</button>
          </header>
          <div class="ruoyi-modal-body">
            <h4>待审核入会申请（{{ guildDetail.applications.length }} 条）</h4>
            <div class="table-wrap">
              <table class="ruoyi-table">
                <thead>
                  <tr>
                    <th>申请单号</th>
                    <th>申请用户</th>
                    <th>申请说明</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="app in guildDetail.applications" :key="app.id">
                    <td class="mono">#{{ app.id }}</td>
                    <td>
                      <strong>{{ app.user?.username || '用户' }}</strong>
                      <small class="mono">ID: {{ app.user_id }}</small>
                    </td>
                    <td>{{ app.note || '申请加入公会' }}</td>
                    <td>
                      <div class="row-actions">
                        <button
                          type="button"
                          class="link-btn is-primary"
                          :disabled="saving"
                          @click="decideGuildApplication(guildDetail.guild.id, app.id, 'APPROVED')"
                        >
                          同意入会
                        </button>
                        <button
                          type="button"
                          class="link-btn is-danger"
                          :disabled="saving"
                          @click="decideGuildApplication(guildDetail.guild.id, app.id, 'REJECTED')"
                        >
                          拒绝
                        </button>
                      </div>
                    </td>
                  </tr>
                  <tr v-if="!guildDetail.applications.length">
                    <td colspan="4" class="empty">当前暂无待审核的入会申请</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <h4>正式公会成员（{{ guildDetail.members.length }} 人）</h4>
            <div class="table-wrap">
              <table class="ruoyi-table">
                <thead>
                  <tr>
                    <th>成员用户 ID</th>
                    <th>用户名</th>
                    <th>公会角色</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="m in guildDetail.members" :key="m.id">
                    <td class="mono">#{{ m.user_id }}</td>
                    <td><strong>{{ m.user?.username || `用户 #${m.user_id}` }}</strong></td>
                    <td>
                      <span :class="['ruoyi-tag', m.role === 'FOUNDER' ? 'tag-warning' : 'tag-primary']">
                        {{ m.role === 'FOUNDER' ? '会长' : '成员' }}
                      </span>
                    </td>
                  </tr>
                  <tr v-if="!guildDetail.members.length">
                    <td colspan="3" class="empty">暂无公会成员</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          <footer class="ruoyi-modal-footer">
            <button type="button" class="btn btn-default" @click="guildDetail = null">关闭</button>
          </footer>
        </div>
      </div>

      <!-- 弹窗 8：贵族等级定价配置弹窗 -->
      <div
        v-if="nobleEditor"
        class="ruoyi-modal-backdrop"
        @click.self="nobleEditor = null"
      >
        <div class="ruoyi-modal" role="dialog" aria-modal="true" aria-labelledby="noble-modal-title">
          <header class="ruoyi-modal-header">
            <h3 id="noble-modal-title">配置贵族等级定价 · Lv.{{ nobleEditor.level }}</h3>
            <button type="button" class="modal-close" :disabled="saving" @click="nobleEditor = null">×</button>
          </header>
          <form class="ruoyi-modal-body" @submit.prevent="saveNobleLevel">
            <div class="form-grid">
              <label class="form-field">
                <span>贵族等级序号 (1 ~ 100) <em class="required">*</em></span>
                <input v-model.number="nobleEditor.level" type="number" min="1" max="100" required />
              </label>
              <label class="form-field">
                <span>贵族等级名称 <em class="required">*</em></span>
                <input v-model.trim="nobleEditor.name" maxlength="40" required placeholder="如：骑士、公爵、国王" />
              </label>
              <label class="form-field">
                <span>开通价格（金币） <em class="required">*</em></span>
                <input v-model.number="nobleEditor.price_coins" type="number" min="0" max="100000000" required />
              </label>
              <label class="form-field">
                <span>单次开通有效期（天） <em class="required">*</em></span>
                <input v-model.number="nobleEditor.duration_days" type="number" min="1" max="3650" required />
              </label>
            </div>
            <label class="form-field">
              <span>特权简述</span>
              <input v-model.trim="nobleEditor.description" maxlength="255" placeholder="选填，展示在贵族购买卡片上" />
            </label>
            <label class="switch-row">
              <input v-model="nobleEditor.enabled" type="checkbox" />
              <strong>启用该贵族等级售卖</strong>
            </label>
            <footer class="ruoyi-modal-footer">
              <button type="button" class="btn btn-default" @click="nobleEditor = null">取消</button>
              <button type="submit" class="btn btn-primary" :disabled="saving">
                {{ saving ? '保存中…' : '保存等级定价' }}
              </button>
            </footer>
          </form>
        </div>
      </div>

      <!-- 弹窗 9：装扮商城商品新增/编辑弹窗 -->
      <div
        v-if="costumeEditor"
        class="ruoyi-modal-backdrop"
        @click.self="costumeEditor = null"
      >
        <div class="ruoyi-modal" role="dialog" aria-modal="true" aria-labelledby="costume-modal-title">
          <header class="ruoyi-modal-header">
            <h3 id="costume-modal-title">{{ costumeEditor.id ? `编辑装扮 #${costumeEditor.id}` : '新增装扮商品' }}</h3>
            <button type="button" class="modal-close" :disabled="saving" @click="costumeEditor = null">×</button>
          </header>
          <form class="ruoyi-modal-body" @submit.prevent="saveCostumeItem">
            <div class="form-grid">
              <label class="form-field">
                <span>装扮分类 <em class="required">*</em></span>
                <input v-model.trim="costumeEditor.category" maxlength="32" required placeholder="如：frame, badge, mount, bubble" />
              </label>
              <label class="form-field">
                <span>装扮名称 <em class="required">*</em></span>
                <input v-model.trim="costumeEditor.name" maxlength="80" required placeholder="请输入装扮商品名称" />
              </label>
            </div>
            <label class="form-field">
              <span>售价（金币） <em class="required">*</em></span>
              <input v-model.number="costumeEditor.price_coins" type="number" min="0" max="100000000" required />
            </label>
            <label class="form-field">
              <span>装扮资源 URL</span>
              <input v-model.trim="costumeEditor.asset_url" maxlength="512" placeholder="选填，图片或动效资源地址" />
            </label>
            <label class="form-field">
              <span>装扮描述</span>
              <input v-model.trim="costumeEditor.description" maxlength="255" placeholder="选填，装扮权益说明" />
            </label>
            <label class="switch-row">
              <input v-model="costumeEditor.enabled" type="checkbox" />
              <strong>上架售卖该装扮</strong>
            </label>
            <footer class="ruoyi-modal-footer">
              <button type="button" class="btn btn-default" @click="costumeEditor = null">取消</button>
              <button type="submit" class="btn btn-primary" :disabled="saving">
                {{ saving ? '保存中…' : '保存装扮商品' }}
              </button>
            </footer>
          </form>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import axios from 'axios';
import AdminLogin from './AdminLogin.vue';
import ExtendedAdmin from './ExtendedAdmin.vue';

const apiBase = '/backend';
const notice = ref('');
const qrConfigured = ref(false);
const qrVersion = ref(0);
const referralLoaded = ref(false);
const levelsLoaded = ref(false);

const levels = reactive({
  version: 0,
  configured: false,
  viewer_thresholds: [100, 500, 2000, 10000, 50000],
  creator_thresholds: [100, 500, 2000, 10000, 50000],
  reason: '',
});

const referral = reactive({
  version: 0,
  configured: false,
  enabled: false,
  inviter_coins: 0,
  invitee_coins: 0,
  recharge_bps: 500,
  withdrawal_bps: 800,
  reason: '',
});

const rechargePercent = computed({
  get: () => referral.recharge_bps / 100,
  set: (value: number) => {
    referral.recharge_bps = Math.round(Number(value) * 100);
  },
});

const withdrawalPercent = computed({
  get: () => referral.withdrawal_bps / 100,
  set: (value: number) => {
    referral.withdrawal_bps = Math.round(Number(value) * 100);
  },
});

const priceEditor = ref<any>(null);
const showAdmissionModal = ref(false);
const admission = reactive({ version: 0, require_approval: false, reason: '' });

// 新增补齐模块状态：公会、贵族定价、装扮商城、平台资质、三方服务状态
const guilds = ref<any[]>([]);
const guildDetail = ref<any>(null);
const nobleLevels = ref<any[]>([]);
const nobleEditor = ref<any>(null);
const costumeItems = ref<any[]>([]);
const costumeEditor = ref<any>(null);
const integrationsInfo = ref<any>(null);
const qualification = reactive({
  configured: false,
  platform_name: '',
  subject_name: '',
  registration_number: '',
  office_address: '',
  contact_email: '',
  icp_record: '',
  network_culture_license: '',
  live_service_license: '',
  published: false,
  reason: '',
});

// RuoYi 分组菜单定义（覆盖全部 26 个后台功能模块）
const menuGroups = [
  {
    title: '首页与监控',
    icon: '📊',
    items: [
      { key: 'overview', label: '运营总览' },
      { key: 'lives', label: '直播管理' },
    ],
  },
  {
    title: '用户与主播',
    icon: '👥',
    items: [
      { key: 'users', label: '用户管理' },
      { key: 'creators', label: '主播入驻审核' },
      { key: 'creator-list', label: '主播列表与收益' },
    ],
  },
  {
    title: '内容与社区',
    icon: '💬',
    items: [
      { key: 'moments', label: '动态与视频审核' },
      { key: 'chat', label: '公屏弹幕管理' },
      { key: 'reports', label: '违规举报处理' },
      { key: 'guilds', label: '公会组织管理' },
      { key: 'announcements', label: '系统公告发布' },
      { key: 'secretary', label: '官方小秘书' },
    ],
  },
  {
    title: '财务与账本',
    icon: '💰',
    items: [
      { key: 'orders', label: '人工充值入账' },
      { key: 'recharges', label: '充值入账记录' },
      { key: 'transactions', label: '金币消费明细' },
      { key: 'withdrawals', label: '主播提现审核' },
      { key: 'refunds', label: '用户退款审核' },
      { key: 'finance', label: '平台资金规则' },
    ],
  },
  {
    title: '商业化与特权',
    icon: '🎁',
    items: [
      { key: 'gifts', label: '礼物商城管理' },
      { key: 'noble', label: '贵族条件与权益' },
      { key: 'nobles', label: '贵族等级定价' },
      { key: 'costumes', label: '装扮商城目录' },
      { key: 'referrals', label: '邀请奖励规则' },
      { key: 'levels', label: '等级升级条件' },
    ],
  },
  {
    title: '系统与审计',
    icon: '🛡',
    items: [
      { key: 'qualification', label: '平台资质备案' },
      { key: 'support-qr', label: '客服二维码' },
      { key: 'recharge-qr', label: '充值二维码' },
      { key: 'integrations', label: '三方服务状态' },
      { key: 'business-actions', label: '业务设置记录' },
      { key: 'actions', label: '直播处置记录' },
      { key: 'account-actions', label: '账号处置记录' },
      { key: 'audit', label: '资金审计日志' },
    ],
  },
];

const nav = menuGroups.flatMap((group) =>
  group.items.map((item) => ({ ...item, groupTitle: group.title }))
);

const initialView = window.location.pathname.split('/')[2];
const authorized = ref(false);
const loading = ref(false);
const error = ref('');
const saving = ref(false);
const credentials = reactive({ username: '', password: '' });

const extendedViews = [
  'moments',
  'creator-list',
  'transactions',
  'recharges',
  'announcements',
  'secretary',
  'noble',
];

// 侧边栏折叠与多标签页状态
const sidebarCollapsed = ref(false);
const menuOpen = ref(false);
const collapsedGroups = reactive<Record<string, boolean>>({});
const quickMenuKeyword = ref('');
const presetUserId = ref('');

const active = ref(nav.some((item) => item.key === initialView) ? initialView : 'overview');
const visitedTabs = ref<Array<{ key: string; label: string }>>([
  { key: 'overview', label: '运营总览' },
]);

const current = computed(() => nav.find((item) => item.key === active.value) || nav[0]);
const currentGroupTitle = computed(() => current.value.groupTitle || '运营中心');

const quickMenuResults = computed(() => {
  const kw = quickMenuKeyword.value.toLowerCase();
  if (!kw) return [];
  return nav.filter(
    (item) => item.label.toLowerCase().includes(kw) || item.key.toLowerCase().includes(kw)
  );
});

function toggleSidebar() {
  if (window.innerWidth <= 860) {
    menuOpen.value = !menuOpen.value;
  } else {
    sidebarCollapsed.value = !sidebarCollapsed.value;
  }
}

function toggleGroup(title: string) {
  collapsedGroups[title] = !collapsedGroups[title];
}

function selectTab(key: string) {
  const target = nav.find((item) => item.key === key);
  if (!target) return;
  active.value = key;
  menuOpen.value = false;
  if (!visitedTabs.value.some((tab) => tab.key === key)) {
    visitedTabs.value.push({ key: target.key, label: target.label });
  }
}

function closeVisitedTab(key: string) {
  const idx = visitedTabs.value.findIndex((tab) => tab.key === key);
  if (idx === -1 || key === 'overview') return;
  visitedTabs.value.splice(idx, 1);
  if (active.value === key) {
    const fallback = visitedTabs.value[Math.max(0, idx - 1)] || visitedTabs.value[0];
    active.value = fallback.key;
  }
}

function closeOtherTabs() {
  visitedTabs.value = visitedTabs.value.filter(
    (tab) => tab.key === 'overview' || tab.key === active.value
  );
}

// 用户搜索与钱包弹窗状态
const userSearch = ref('');
const userStatusFilter = ref('ALL');
const walletModalUser = ref<any>(null);
const walletModalTab = ref<'adjust' | 'recharge'>('adjust');
const walletLoading = ref(false);
const walletInfo = ref<any>(null);
const balanceAdjustments = ref<any[]>([]);

const balanceEditor = reactive({
  user_id: '',
  expected_balance: 0,
  target_balance: 0,
  reason: '',
  request_id: '',
});
try {
  Object.assign(
    balanceEditor,
    JSON.parse(sessionStorage.getItem('live_ops_balance_adjustment') || '{}')
  );
} catch {
  sessionStorage.removeItem('live_ops_balance_adjustment');
}
watch(
  balanceEditor,
  () => {
    if (balanceEditor.request_id)
      sessionStorage.setItem('live_ops_balance_adjustment', JSON.stringify(balanceEditor));
    else sessionStorage.removeItem('live_ops_balance_adjustment');
  },
  { deep: true }
);

const showManualRechargeModal = ref(false);
const manualRecharge = reactive({ user_id: '', coins: 0, reason: '', request_id: '' });
try {
  Object.assign(
    manualRecharge,
    JSON.parse(sessionStorage.getItem('live_ops_manual_recharge') || '{}')
  );
} catch {
  sessionStorage.removeItem('live_ops_manual_recharge');
}
watch(
  manualRecharge,
  () => {
    if (manualRecharge.request_id)
      sessionStorage.setItem('live_ops_manual_recharge', JSON.stringify(manualRecharge));
    else sessionStorage.removeItem('live_ops_manual_recharge');
  },
  { deep: true }
);

// 各模块前端快捷筛选状态
const liveKeyword = ref('');
const reviewStatusFilter = ref('ALL');
const giftCategoryFilter = ref('ALL');
const giftStatusFilter = ref('ALL');
const giftKeyword = ref('');
const financeStatusFilter = ref('ALL');

const lives = ref<any[]>([]);
const users = ref<any[]>([]);
const financeRows = ref<any[]>([]);
const rows = ref<any[]>([]);
const nextCursor = ref('');
const userPage = ref(1);
const userTotal = ref(0);
const recordPage = ref(1);
const recordMore = ref(false);
const gifts = ref<any[]>([]);
const giftEditor = ref<any>(null);
const iconUploading = ref(false);
const chatRoomId = ref('');
const chatMessages = ref<any[]>([]);
const chatActions = ref<any[]>([]);
const chatBefore = ref('');

const settings = reactive<any>({
  version: 0,
  configured: false,
  rules: {
    withdrawals_enabled: false,
    diamond_units: null,
    fiat_fen: null,
    platform_fee_bps: null,
    minimum_withdraw_diamonds: null,
    payout_methods: [],
    refund_consumed_coins_allowed: false,
  },
  reason: '',
});
const payoutMethods = ref('');
const review = ref<any>(null);
const pendingCommand = ref<any>(null);
try {
  pendingCommand.value = JSON.parse(sessionStorage.getItem('live_ops_pending') || 'null');
} catch {
  sessionStorage.removeItem('live_ops_pending');
}

function clearPendingCommand() {
  pendingCommand.value = null;
  sessionStorage.removeItem('live_ops_pending');
}

// 计算筛选列表
const filteredUsers = computed(() => {
  if (userStatusFilter.value === 'ALL') return users.value;
  if (userStatusFilter.value === 'DISABLED') return users.value.filter((u) => u.status === 2);
  return users.value.filter((u) => u.status !== 2);
});

const filteredLives = computed(() => {
  const kw = liveKeyword.value.trim();
  if (!kw) return lives.value;
  return lives.value.filter(
    (l) => String(l.live_session_id).includes(kw) || String(l.creator_id).includes(kw)
  );
});

const filteredReviewRows = computed(() => {
  if (reviewStatusFilter.value === 'ALL') return rows.value;
  if (reviewStatusFilter.value === 'PENDING')
    return rows.value.filter((r) => r.status === 'PENDING');
  return rows.value.filter((r) => r.status !== 'PENDING');
});

const filteredGifts = computed(() => {
  return gifts.value.filter((g) => {
    if (giftCategoryFilter.value !== 'ALL' && (g.category || 'recommend') !== giftCategoryFilter.value)
      return false;
    if (giftStatusFilter.value === 'ENABLED' && !g.enabled) return false;
    if (giftStatusFilter.value === 'DISABLED' && g.enabled) return false;
    if (giftKeyword.value) {
      const kw = giftKeyword.value.toLowerCase();
      if (
        !String(g.gift_id).toLowerCase().includes(kw) &&
        !String(g.display_name || '').toLowerCase().includes(kw)
      )
        return false;
    }
    return true;
  });
});

const filteredFinanceRows = computed(() => {
  if (financeStatusFilter.value === 'ALL') return financeRows.value;
  return financeRows.value.filter((r) => r.status === financeStatusFilter.value);
});

const request = async (url: string, config: any = {}) => {
  const response = await axios({
    url: apiBase + url,
    timeout: 15000,
    ...config,
    headers: {
      Authorization: `Bearer ${sessionStorage.getItem('live_ops_token') || ''}`,
    },
  });
  if (response.data.code !== 200) throw new Error(response.data.message || '请求失败');
  return response.data.data;
};

const formatDate = (value: string) =>
  value ? new Date(value).toLocaleString('zh-CN') : '—';

const money = (fen: number) =>
  new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY' }).format((fen || 0) / 100);

const statusLabel = (status: string) =>
  ({
    PENDING: '待审核',
    APPROVE: '通过审核',
    REJECT: '驳回申请',
    MARK_PAID: '登记打款',
    MUTE: '禁言用户',
    UNMUTE: '解除禁言',
    HIDE: '隐藏消息',
    APPROVED: '审核通过',
    PAID: '已登记打款',
    RESOLVED: '已处理',
    DISMISSED: '不予处理',
    REJECTED: '已驳回',
    CREDITED: '已到账',
  }[status] || status);

const statusTagClass = (status: string) =>
  ({
    PENDING: 'tag-warning',
    APPROVED: 'tag-primary',
    PAID: 'tag-success',
    RESOLVED: 'tag-success',
    CREDITED: 'tag-success',
    REJECTED: 'tag-danger',
    DISMISSED: 'tag-info',
  }[status] || 'tag-info');

const guildStatusLabel = (status: string) =>
  ({ ACTIVE: '正常运作', SUSPENDED: '已暂停', CLOSED: '已关闭' }[status] || status);

function showError(e: any) {
  error.value = e?.response?.data?.message || e.message || '服务连接失败，请重试';
  if (e?.response?.status === 401) {
    authorized.value = false;
    sessionStorage.removeItem('live_ops_token');
  }
}

async function login() {
  saving.value = true;
  error.value = '';
  try {
    const token = await request('/user/login', {
      method: 'POST',
      data: { username: credentials.username, password: credentials.password },
    });
    sessionStorage.setItem('live_ops_token', token);
    const access = await request('/operations/access');
    if (!access.can_manage) {
      sessionStorage.removeItem('live_ops_token');
      throw new Error('此账号没有运营权限，请由平台管理员授权');
    }
    credentials.password = '';
    authorized.value = true;
    await refresh();
  } catch (e) {
    showError(e);
  } finally {
    saving.value = false;
  }
}

async function logout() {
  try {
    await request('/user/logout', { method: 'POST' });
  } catch {}
  sessionStorage.removeItem('live_ops_token');
  authorized.value = false;
}

async function refresh() {
  if (!authorized.value) return;
  loading.value = true;
  error.value = '';
  nextCursor.value = '';
  const view = active.value;
  try {
    if (view === 'referrals') {
      referralLoaded.value = false;
      const result = await request('/operations/referrals/settings');
      if (active.value !== view) return;
      Object.assign(referral, result);
      referralLoaded.value = true;
    } else if (view === 'levels') {
      levelsLoaded.value = false;
      const result = await request('/operations/levels/settings');
      if (active.value !== view) return;
      Object.assign(levels, result);
      levelsLoaded.value = true;
    } else if (view === 'business-actions') {
      const result = await request('/operations/business-actions');
      if (active.value !== view) return;
      rows.value = result.actions || [];
      nextCursor.value = result.next_before_id || '';
    } else if (view === 'support-qr' || view === 'recharge-qr') {
      const kind = view === 'support-qr' ? 'support' : 'recharge';
      const result = await request(`/operations/qr/${kind}`);
      if (active.value !== view) return;
      qrConfigured.value = result.configured;
      qrVersion.value = Date.now();
    } else if (view === 'overview') {
      const rooms = await request('/operations/lives');
      if (active.value !== view) return;
      lives.value = rooms.lives || [];
    } else if (extendedViews.includes(view)) {
      return;
    } else if (view === 'chat') {
      if (chatRoomId.value) await loadChat();
    } else if (view === 'gifts') {
      const result = await request('/operations/gifts');
      if (active.value !== view) return;
      gifts.value = result.gifts || [];
    } else if (view === 'guilds') {
      const result = await request('/operations/guilds');
      if (active.value !== view) return;
      guilds.value = result.guilds || [];
    } else if (view === 'nobles') {
      const result = await request('/operations/nobles');
      if (active.value !== view) return;
      nobleLevels.value = result.levels || result.nobles || [];
    } else if (view === 'costumes') {
      const result = await request('/operations/costumes');
      if (active.value !== view) return;
      costumeItems.value = result.items || result.costumes || [];
    } else if (view === 'qualification') {
      const result = await request('/operations/qualification');
      if (active.value !== view) return;
      qualification.configured = !!result.configured;
      if (result.qualification) {
        Object.assign(qualification, {
          platform_name: result.qualification.platform_name || '',
          subject_name: result.qualification.subject_name || '',
          registration_number: result.qualification.registration_number || '',
          office_address: result.qualification.office_address || '',
          contact_email: result.qualification.contact_email || '',
          icp_record: result.qualification.icp_record || '',
          network_culture_license: result.qualification.network_culture_license || '',
          live_service_license: result.qualification.live_service_license || '',
          published: Boolean(result.qualification.published),
          reason: '',
        });
      }
    } else if (view === 'integrations') {
      const result = await request('/operations/integrations');
      if (active.value !== view) return;
      integrationsInfo.value = result;
    } else if (view === 'creators' || view === 'reports') {
      if (view === 'creators') {
        const policy = await request('/operations/admission');
        Object.assign(admission, policy);
      }
      const result = await request('/operations/' + view);
      if (active.value !== view) return;
      rows.value = result.reviews || [];
      nextCursor.value = result.next_before_id || '';
    } else if (view === 'users') {
      const result = await request('/operations/users', {
        params: { page: userPage.value, search: userSearch.value },
      });
      if (active.value !== view) return;
      users.value = result.users || [];
      userTotal.value = result.total || 0;
    } else if (view === 'orders') {
      const result = await request('/operations/finance/manual-recharges');
      if (active.value !== view) return;
      rows.value = result.records || [];
      nextCursor.value = result.next_before_id || '';
    } else if (view === 'lives') {
      const result = await request('/operations/lives');
      if (active.value !== view) return;
      lives.value = result.lives || [];
      nextCursor.value = result.next_before_id || '';
    } else if (view === 'withdrawals' || view === 'refunds') {
      const result = await request('/operations/finance/' + view);
      if (active.value !== view) return;
      financeRows.value = result[view] || [];
      nextCursor.value = result.next_before_id || '';
    } else if (view === 'finance') {
      const result = await request('/operations/finance/settings');
      if (active.value !== view) return;
      settings.version = result.version;
      settings.configured = result.configured;
      if (result.rules) Object.assign(settings.rules, result.rules);
      payoutMethods.value = (settings.rules.payout_methods || []).join(',');
    } else {
      const result = await request(
        '/operations/' + (view === 'audit' ? 'finance/' : '') + view,
        view === 'actions' ? {} : { params: { page: recordPage.value } }
      );
      if (active.value !== view) return;
      rows.value = result[view.replace('-', '_')] || [];
      recordMore.value = Boolean(result.has_more || recordPage.value * 25 < (result.total || 0));
      nextCursor.value = result.next_before_id || '';
    }
  } catch (e) {
    showError(e);
  } finally {
    loading.value = false;
  }
}

// 打开用户钱包与调账弹窗
async function openWalletModal(user: { id: number; username?: string }) {
  walletModalUser.value = user;
  walletModalTab.value = 'adjust';
  manualRecharge.user_id = String(user.id);
  manualRecharge.coins = 0;
  manualRecharge.reason = '';
  await loadWallet(user.id);
}

function openWalletModalById(userId: number) {
  if (!userId || userId < 1) return;
  const matched = users.value.find((u) => Number(u.id) === Number(userId));
  openWalletModal(matched || { id: userId, username: `用户 #${userId}` });
}

function closeWalletModal() {
  if (saving.value) return;
  walletModalUser.value = null;
}

function jumpToUserTransactions(userId: number) {
  presetUserId.value = String(userId);
  selectTab('transactions');
}

function jumpToRoomChat(roomId: string) {
  chatRoomId.value = String(roomId);
  selectTab('chat');
  loadChat();
}

function openManualRechargeModal(defaultUserId = '') {
  if (!manualRecharge.request_id) {
    manualRecharge.user_id = defaultUserId;
    manualRecharge.coins = 0;
    manualRecharge.reason = '';
  }
  showManualRechargeModal.value = true;
}

async function loadWallet(id: number) {
  error.value = '';
  walletLoading.value = true;
  try {
    const [wallet, history] = await Promise.all([
      request(`/operations/users/${id}/wallet`),
      request('/operations/finance/balance-adjustments', { params: { user_id: id } }),
    ]);
    walletInfo.value = wallet;
    balanceAdjustments.value = history.adjustments || [];
    if (!balanceEditor.request_id) {
      Object.assign(balanceEditor, {
        user_id: String(wallet.user_id),
        expected_balance: Number(wallet.balance_coins),
        target_balance: Number(wallet.balance_coins),
        reason: '',
        request_id: '',
      });
    }
  } catch (e) {
    showError(e);
  } finally {
    walletLoading.value = false;
  }
}

function clearBalanceEditor() {
  Object.assign(balanceEditor, {
    user_id: '',
    expected_balance: 0,
    target_balance: 0,
    reason: '',
    request_id: '',
  });
}

async function submitBalanceAdjustment() {
  if (saving.value) return;
  if (!balanceEditor.request_id) {
    const target = Number(balanceEditor.target_balance);
    if (
      !Number.isSafeInteger(target) ||
      target < 0 ||
      target > 1000000000 ||
      target === balanceEditor.expected_balance ||
      !balanceEditor.reason.trim() ||
      Array.from(balanceEditor.reason.trim()).length > 200
    ) {
      error.value = '请输入不同于当前余额的目标金币数，并填写调整原因';
      return;
    }
    balanceEditor.request_id = crypto.randomUUID();
  }
  saving.value = true;
  error.value = '';
  notice.value = '';
  try {
    const result = await request('/operations/finance/balance-adjustments', {
      method: 'POST',
      data: {
        user_id: Number(balanceEditor.user_id),
        expected_balance: balanceEditor.expected_balance,
        target_balance: Number(balanceEditor.target_balance),
        reason: balanceEditor.reason.trim(),
        request_id: balanceEditor.request_id,
      },
    });
    const id = Number(balanceEditor.user_id);
    clearBalanceEditor();
    notice.value = `余额调整已确认：${result.old_balance} → ${result.new_balance} 金币`;
    await loadWallet(id);
  } catch (e: any) {
    showError(e);
    if ([400, 404, 409].includes(e?.response?.status)) balanceEditor.request_id = '';
    if (e?.response?.status === 409) {
      const conflictMessage = error.value;
      const id = Number(balanceEditor.user_id);
      clearBalanceEditor();
      await loadWallet(id);
      if (!error.value) error.value = conflictMessage;
    }
  } finally {
    saving.value = false;
  }
}

async function exportWithdrawals() {
  saving.value = true;
  error.value = '';
  try {
    const all: any[] = [];
    let cursor = '';
    do {
      const result = await request('/operations/finance/withdrawals', {
        params: cursor ? { before_id: cursor } : {},
      });
      all.push(...result.withdrawals);
      cursor = result.next_before_id || '';
      if (all.length >= 10000) throw new Error('提现记录超过 10000 条，请联系技术人员分批导出');
    } while (cursor);
    const safe = (value: any) => {
      const text = String(value ?? '').replace(/^[=+\-@\t\r\n]/, "'$&");
      return `"${text.replace(/"/g, '""')}"`;
    };
    const columns = [
      '提现单号',
      '用户 ID',
      '钻石',
      '应付分',
      '状态',
      '收款方式',
      '收款人',
      '收款账号',
      '提交时间',
      '回执号',
    ];
    const lines = all.map((row) =>
      [
        row.withdrawal_id,
        row.user_id,
        row.diamonds,
        row.payout_fen,
        row.status,
        row.payout_method,
        row.payout_name,
        row.payout_account,
        row.created_at,
        row.payment_ref,
      ]
        .map(safe)
        .join(',')
    );
    const url = URL.createObjectURL(
      new Blob(['\uFEFF', columns.map(safe).join(','), '\r\n', lines.join('\r\n')], {
        type: 'text/csv;charset=utf-8',
      })
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `主播提现-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notice.value = `已导出 ${all.length} 条提现记录`;
  } catch (e) {
    showError(e);
  } finally {
    saving.value = false;
  }
}

async function submitManualRecharge() {
  if (saving.value || loading.value) return;
  if (!manualRecharge.request_id) {
    const userId = Number(manualRecharge.user_id);
    const coins = Number(manualRecharge.coins);
    const reason = manualRecharge.reason.trim();
    if (
      !Number.isSafeInteger(userId) ||
      userId < 1 ||
      !Number.isInteger(coins) ||
      coins < 1 ||
      coins > 100000 ||
      !reason ||
      Array.from(reason).length > 40
    ) {
      error.value = '请填写有效的账号、1 至 100000 金币和操作原因';
      return;
    }
    manualRecharge.request_id = crypto.randomUUID();
  }
  saving.value = true;
  error.value = '';
  notice.value = '';
  try {
    const result = await request('/operations/finance/manual-recharges', {
      method: 'POST',
      data: {
        request_id: manualRecharge.request_id,
        user_id: Number(manualRecharge.user_id),
        coins: Number(manualRecharge.coins),
        reason: manualRecharge.reason.trim(),
      },
    });
    const targetUserId = Number(manualRecharge.user_id);
    notice.value = `人工充值已入账：账号 #${result.viewer_id} 当前余额 ${result.new_balance} 金币`;
    Object.assign(manualRecharge, { user_id: '', coins: 0, reason: '', request_id: '' });
    showManualRechargeModal.value = false;
    if (walletModalUser.value && Number(walletModalUser.value.id) === targetUserId) {
      await loadWallet(targetUserId);
    }
    await refresh();
  } catch (e: any) {
    showError(e);
    if ([400, 404].includes(e?.response?.status)) manualRecharge.request_id = '';
  } finally {
    saving.value = false;
  }
}

async function uploadQr(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  error.value = '';
  notice.value = '';
  if (
    !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
    file.size > 3 * 1024 * 1024
  ) {
    error.value = '请选择不超过 3MB 的 PNG、JPEG 或 WebP 图片';
    input.value = '';
    return;
  }
  saving.value = true;
  try {
    const kind = active.value === 'support-qr' ? 'support' : 'recharge';
    const response = await axios.put(apiBase + `/operations/qr/${kind}`, file, {
      timeout: 20000,
      headers: {
        Authorization: `Bearer ${sessionStorage.getItem('live_ops_token') || ''}`,
        'Content-Type': 'application/octet-stream',
      },
    });
    if (response.data.code !== 200) throw new Error(response.data.message || '上传失败');
    notice.value = '二维码图片已更新生效';
    await refresh();
  } catch (e) {
    showError(e);
  } finally {
    saving.value = false;
    input.value = '';
  }
}

function giftIconSrc(value: string): string {
  if (/^\/gift-icons\/[A-Za-z0-9_-]{1,32}(\?v=\d+)?$/.test(value)) return apiBase + value;
  if (/^https?:\/\//.test(value)) return value;
  return '';
}

function giftSampleIcon(giftId: string): string {
  const known = [
    'ROSE',
    'HEART',
    'GG',
    'DONUT',
    'COFFEE',
    'CLOUD',
    'PERFUME',
    'RING',
    'FIREWORK',
    'DRUM',
    'CASTLE',
    'LION',
    'AIRPLANE',
    'ROCKET',
  ];
  return `/gift-samples/${known.includes(giftId) ? giftId : 'GIFT'}.png`;
}

async function uploadGiftIcon(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  const editor = giftEditor.value;
  if (!file || !editor) return;
  error.value = '';
  if (!/^[A-Za-z0-9_-]{1,32}$/.test(editor.gift_id)) {
    error.value = '请先填写有效的礼物英文标识';
    input.value = '';
    return;
  }
  if (
    !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
    file.size > 3 * 1024 * 1024
  ) {
    error.value = '请选择不超过 3MB 的 PNG、JPEG 或 WebP 图片';
    input.value = '';
    return;
  }
  iconUploading.value = true;
  try {
    const response = await axios.put(apiBase + `/operations/gifts/${editor.gift_id}/icon`, file, {
      timeout: 20000,
      headers: {
        Authorization: `Bearer ${sessionStorage.getItem('live_ops_token') || ''}`,
        'Content-Type': 'application/octet-stream',
      },
    });
    if (response.data.code !== 200) throw new Error(response.data.message || '上传失败');
    editor.icon_url = `${response.data.data.icon_url}?v=${response.data.data.updated_at}`;
    notice.value = '礼物图片已上传，请点击保存礼物配置';
  } catch (e) {
    showError(e);
  } finally {
    iconUploading.value = false;
    input.value = '';
  }
}

async function loadMore() {
  if (loading.value || !nextCursor.value) return;
  loading.value = true;
  try {
    const view = active.value;
    const path =
      view === 'orders'
        ? '/operations/finance/manual-recharges'
        : '/operations/' + (['withdrawals', 'refunds'].includes(view) ? 'finance/' : '') + view;
    const result = await request(path, { params: { before_id: nextCursor.value } });
    if (view === 'lives') lives.value.push(...(result.lives || []));
    else if (view === 'orders') rows.value.push(...(result.records || []));
    else if (view === 'actions' || view === 'business-actions')
      rows.value.push(...(result.actions || []));
    else if (view === 'creators' || view === 'reports')
      rows.value.push(...(result.reviews || []));
    else financeRows.value.push(...(result[view] || []));
    nextCursor.value = result.next_before_id || '';
  } catch (e) {
    showError(e);
  } finally {
    loading.value = false;
  }
}

function closeLive(id: string) {
  review.value = {
    title: '强制下播确认 · 直播间 #' + id,
    path: `/operations/lives/${id}/close`,
    reason: '',
    action: 'CLOSE',
    payment_ref: '',
  };
}

function startReview(row: any, action: string) {
  const id = row.withdrawal_id || row.refund_id;
  review.value = {
    title: statusLabel(action) + ' · 单号 #' + id,
    path: `/operations/finance/${active.value}/${id}`,
    reason: '',
    action,
    payment_ref: '',
  };
}

function reviewAccount(user: any) {
  review.value = {
    title:
      (user.status === 2 ? '解禁用户账号' : '禁用用户账号') +
      ` · ${user.username} (ID: ${user.id})`,
    path: `/operations/users/${user.id}/status`,
    reason: '',
    action: 'ACCOUNT',
    disabled: user.status !== 2,
  };
}

function reviewRequest(row: any, decision: string) {
  review.value = {
    title:
      (active.value === 'creators' ? '主播入驻审核' : '违规举报处理') +
      ' · 单号 #' +
      row.review_id,
    path: `/operations/${active.value}/${row.review_id}`,
    reason: '',
    action: 'REVIEW',
    decision,
  };
}

async function submitReview() {
  const r = review.value;
  const data: any = { request_id: crypto.randomUUID(), reason: r.reason };
  if (r.action === 'CHAT') {
    Object.assign(data, r.command);
  } else if (r.action === 'REVIEW') {
    data.decision = r.decision;
  } else if (r.action === 'ACCOUNT') {
    data.disabled = r.disabled;
  } else if (r.action !== 'CLOSE') {
    data.action = r.action;
    data.payment_ref = r.payment_ref;
  }
  await commitCommand({ path: r.path, method: 'POST', data });
}

async function loadChat(older = false) {
  if (!/^[1-9][0-9]{0,15}$/.test(chatRoomId.value)) return;
  loading.value = true;
  try {
    const room = chatRoomId.value;
    const [messages, actions] = await Promise.all([
      request(`/operations/rooms/${room}/messages`, {
        params: older ? { before: chatBefore.value } : {},
      }),
      request(`/operations/rooms/${room}/chat-actions`),
    ]);
    if (chatRoomId.value !== room) return;
    chatMessages.value = older
      ? [...chatMessages.value, ...messages.messages]
      : messages.messages;
    chatBefore.value = messages.next_before || '';
    chatActions.value = actions.actions.map((row: any) => ({
      ...row,
      command: typeof row.command === 'string' ? JSON.parse(row.command) : row.command,
    }));
  } catch (e) {
    showError(e);
  } finally {
    loading.value = false;
  }
}

function reviewChat(message: any, action: string) {
  review.value = {
    title: statusLabel(action) + ` · 用户 ${message.username} (ID: ${message.user_id})`,
    path: `/operations/rooms/${message.room_id}/chat`,
    reason: '',
    action: 'CHAT',
    command: {
      user_id: Number(message.user_id),
      action,
      ...(action === 'MUTE' ? { minutes: 30 } : {}),
      ...(action === 'HIDE' ? { message_id: String(message.id) } : {}),
    },
  };
}

// 公会详情与操作
async function openGuildDetail(guildId: string) {
  loading.value = true;
  error.value = '';
  try {
    guildDetail.value = await request(`/operations/guilds/${guildId}`);
  } catch (e) {
    showError(e);
  } finally {
    loading.value = false;
  }
}

async function updateGuildStatus(guildId: string, status: string) {
  saving.value = true;
  error.value = '';
  try {
    await request(`/operations/guilds/${guildId}/status`, {
      method: 'POST',
      data: { status },
    });
    notice.value = `公会 #${guildId} 状态已更新为 ${guildStatusLabel(status)}`;
    await refresh();
    if (guildDetail.value && String(guildDetail.value.guild.id) === String(guildId)) {
      await openGuildDetail(guildId);
    }
  } catch (e) {
    showError(e);
  } finally {
    saving.value = false;
  }
}

async function decideGuildApplication(guildId: string, applicationId: string, decision: string) {
  saving.value = true;
  error.value = '';
  try {
    await request(`/operations/guilds/${guildId}/applications/${applicationId}`, {
      method: 'POST',
      data: { decision },
    });
    notice.value = decision === 'APPROVED' ? '已同意该成员加入公会' : '已拒绝该入会申请';
    await openGuildDetail(guildId);
    await refresh();
  } catch (e) {
    showError(e);
  } finally {
    saving.value = false;
  }
}

// 贵族等级定价保存
function openNobleEditor(item?: any) {
  nobleEditor.value = item
    ? { ...item }
    : {
        level: nobleLevels.value.length + 1,
        name: '',
        description: '',
        price_coins: 1000,
        duration_days: 30,
        enabled: true,
      };
}

async function saveNobleLevel() {
  if (!nobleEditor.value) return;
  saving.value = true;
  error.value = '';
  try {
    const ed = nobleEditor.value;
    await request(`/operations/nobles/${ed.level}`, {
      method: 'PUT',
      data: {
        name: ed.name,
        description: ed.description || '',
        price_coins: Number(ed.price_coins),
        duration_days: Number(ed.duration_days),
        enabled: Boolean(ed.enabled),
      },
    });
    nobleEditor.value = null;
    notice.value = `贵族等级 Lv.${ed.level} 定价配置已保存`;
    await refresh();
  } catch (e) {
    showError(e);
  } finally {
    saving.value = false;
  }
}

// 装扮商城保存
function openCostumeEditor(item?: any) {
  costumeEditor.value = item
    ? { ...item }
    : {
        id: '',
        category: 'frame',
        name: '',
        description: '',
        asset_url: '',
        price_coins: 500,
        enabled: true,
      };
}

async function saveCostumeItem() {
  if (!costumeEditor.value) return;
  saving.value = true;
  error.value = '';
  try {
    const ed = costumeEditor.value;
    const payload = {
      category: ed.category,
      name: ed.name,
      description: ed.description || '',
      asset_url: ed.asset_url || '',
      price_coins: Number(ed.price_coins),
      enabled: Boolean(ed.enabled),
    };
    if (ed.id) {
      await request(`/operations/costumes/${ed.id}`, { method: 'PUT', data: payload });
    } else {
      await request('/operations/costumes', { method: 'POST', data: payload });
    }
    costumeEditor.value = null;
    notice.value = '装扮商品配置已保存';
    await refresh();
  } catch (e) {
    showError(e);
  } finally {
    saving.value = false;
  }
}

// 平台资质备案保存
async function saveQualification() {
  if (!qualification.reason.trim()) {
    error.value = '请填写修改原因';
    return;
  }
  saving.value = true;
  error.value = '';
  try {
    await request('/operations/qualification', {
      method: 'PUT',
      data: {
        request_id: crypto.randomUUID(),
        reason: qualification.reason.trim(),
        platform_name: qualification.platform_name,
        subject_name: qualification.subject_name,
        registration_number: qualification.registration_number,
        office_address: qualification.office_address,
        contact_email: qualification.contact_email,
        icp_record: qualification.icp_record,
        network_culture_license: qualification.network_culture_license,
        live_service_license: qualification.live_service_license,
        published: Boolean(qualification.published),
      },
    });
    qualification.reason = '';
    notice.value = '平台资质备案信息已保存';
    await refresh();
  } catch (e) {
    showError(e);
  } finally {
    saving.value = false;
  }
}

async function commitCommand(command: any) {
  if (pendingCommand.value) return;
  pendingCommand.value = command;
  sessionStorage.setItem('live_ops_pending', JSON.stringify(command));
  await sendCommand();
}

async function sendCommand() {
  if (!pendingCommand.value || saving.value) return;
  saving.value = true;
  error.value = '';
  notice.value = '';
  try {
    const command = pendingCommand.value;
    await request(command.path, { method: command.method, data: command.data });
    pendingCommand.value = null;
    sessionStorage.removeItem('live_ops_pending');
    review.value = null;
    settings.reason = '';
    giftEditor.value = null;
    referral.reason = '';
    levels.reason = '';
    admission.reason = '';
    showAdmissionModal.value = false;
    priceEditor.value = null;
    notice.value = '操作已确认并保存';
    await refresh();
  } catch (e: any) {
    showError(e);
    if (e.response?.status >= 400 && e.response?.status < 500) {
      pendingCommand.value = null;
      sessionStorage.removeItem('live_ops_pending');
    }
  } finally {
    saving.value = false;
  }
}

async function saveSettings() {
  settings.rules.payout_methods = payoutMethods.value
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  await commitCommand({
    path: '/operations/finance/settings',
    method: 'PUT',
    data: {
      request_id: crypto.randomUUID(),
      expected_version: settings.version,
      reason: settings.reason,
      rules: JSON.parse(JSON.stringify(settings.rules)),
    },
  });
}

async function saveReferrals() {
  await commitCommand({
    path: '/operations/referrals/settings',
    method: 'PUT',
    data: {
      request_id: crypto.randomUUID(),
      expected_version: referral.version,
      enabled: referral.enabled,
      inviter_coins: 0,
      invitee_coins: 0,
      recharge_bps: referral.recharge_bps,
      withdrawal_bps: referral.withdrawal_bps,
      reason: referral.reason,
    },
  });
}

async function saveLevels() {
  await commitCommand({
    path: '/operations/levels/settings',
    method: 'PUT',
    data: {
      request_id: crypto.randomUUID(),
      expected_version: levels.version,
      viewer_thresholds: [...levels.viewer_thresholds],
      creator_thresholds: [...levels.creator_thresholds],
      reason: levels.reason,
    },
  });
}

async function editWatchPrice(id: string) {
  loading.value = true;
  error.value = '';
  try {
    const result = await request(`/operations/lives/${id}/watch-price`);
    priceEditor.value = { ...result, reason: '' };
  } catch (e) {
    showError(e);
  } finally {
    loading.value = false;
  }
}

async function saveWatchPrice() {
  const p = priceEditor.value;
  await commitCommand({
    path: `/operations/lives/${p.live_session_id}/watch-price`,
    method: 'PUT',
    data: {
      request_id: crypto.randomUUID(),
      expected_version: p.version,
      unlock_price_coins: p.unlock_price_coins,
      reason: p.reason,
    },
  });
}

async function saveAdmission() {
  await commitCommand({
    path: '/operations/admission',
    method: 'PUT',
    data: {
      request_id: crypto.randomUUID(),
      expected_version: admission.version,
      require_approval: admission.require_approval,
      reason: admission.reason,
    },
  });
}

function editGift(gift?: any) {
  giftEditor.value = gift
    ? {
        ...gift,
        category: gift.category || 'recommend',
        effect_type: gift.effect_type || 'none',
        reason: '',
        existing: true,
      }
    : {
        gift_id: '',
        display_name: '',
        coin_price: 10,
        diamond_reward: 10,
        match_points: 10,
        enabled: true,
        effect_type: 'none',
        effect_url: '',
        category: 'recommend',
        icon_url: '',
        reason: '',
        existing: false,
      };
}

function giftCategoryLabel(category: string) {
  return (
    ({ recommend: '推荐', heart: '心意', party: '派对', premium: '典藏' } as Record<
      string,
      string
    >)[category] || '推荐'
  );
}

async function saveGift() {
  if (iconUploading.value) return;
  const { existing, ...data } = giftEditor.value;
  await commitCommand({
    path: '/operations/gifts',
    method: 'PUT',
    data: { ...data, request_id: crypto.randomUUID() },
  });
}

watch(active, () => {
  window.history.replaceState(null, '', `/admin/${active.value}`);
  if (!visitedTabs.value.some((tab) => tab.key === active.value)) {
    visitedTabs.value.push({ key: active.value, label: current.value.label });
  }
  notice.value = '';
  priceEditor.value = null;
  review.value = null;
  financeRows.value = [];
  rows.value = [];
  userPage.value = 1;
  recordPage.value = 1;
  refresh();
});

onMounted(async () => {
  if (active.value !== 'overview') {
    visitedTabs.value.push({ key: active.value, label: current.value.label });
  }
  if (!sessionStorage.getItem('live_ops_token')) return;
  try {
    const result = await request('/operations/access');
    authorized.value = !!result.can_manage;
    if (authorized.value) await refresh();
    else error.value = '当前账号没有运营权限';
  } catch (e) {
    showError(e);
  }
});
</script>

<style lang="scss" scoped>
/* ============================================================================
   RuoYi (若依 / Element Plus) 标准后台管理布局样式
   ============================================================================ */
.ruoyi-layout {
  min-height: 100vh;
  display: flex;
  background: #f0f2f5;
  color: #303133;
  font-family: 'Helvetica Neue', Helvetica, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif;
}
.ruoyi-layout * {
  box-sizing: border-box;
}

/* 左侧深色菜单栏 */
.ruoyi-sidebar {
  width: 220px;
  height: 100vh;
  position: sticky;
  top: 0;
  background: #304156;
  color: #bfcbd9;
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  transition: width 0.2s ease;
  z-index: 1001;
  box-shadow: 2px 0 6px rgba(0, 21, 41, 0.18);
}
.ruoyi-sidebar.is-collapsed {
  width: 64px;
}
.sidebar-backdrop {
  display: none;
}

.sidebar-logo {
  height: 50px;
  background: #2b2f3a;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 0 14px;
  cursor: pointer;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}
.logo-mark {
  width: 28px;
  height: 28px;
  border-radius: 6px;
  background: #409eff;
  color: #fff;
  font-weight: 700;
  font-size: 15px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}
.logo-title {
  color: #fff;
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sidebar-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 8px 0;
}
.menu-group {
  margin-bottom: 2px;
}
.menu-group-title {
  width: 100%;
  border: 0;
  background: transparent;
  color: #bfcbd9;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px 18px;
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  text-align: left;
}
.menu-group-title:hover {
  background: #263445;
  color: #fff;
}
.group-icon {
  width: 18px;
  text-align: center;
  flex-shrink: 0;
}
.group-text {
  flex: 1;
  white-space: nowrap;
}
.group-arrow {
  font-size: 11px;
  color: #909399;
}

.menu-items {
  background: #1f2d3d;
}
.menu-item {
  width: 100%;
  border: 0;
  background: transparent;
  color: #bfcbd9;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 18px 10px 36px;
  font: inherit;
  font-size: 13px;
  cursor: pointer;
  text-align: left;
  transition: all 0.15s;
}
.ruoyi-sidebar.is-collapsed .menu-item {
  padding-left: 24px;
}
.item-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
  opacity: 0.55;
  flex-shrink: 0;
}
.menu-item:hover {
  background: #001528;
  color: #fff;
}
.menu-item.active {
  color: #409eff;
  background: #001528;
  font-weight: 600;
  border-right: 3px solid #409eff;
}
.menu-item.active .item-dot {
  background: #409eff;
  opacity: 1;
}

.sidebar-footer {
  height: 40px;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 16px;
  font-size: 12px;
  color: #909399;
}
.status-indicator {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #67c23a;
  flex-shrink: 0;
}
.status-indicator.is-error {
  background: #e6a23c;
}

/* 右侧主容器 */
.ruoyi-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

/* 顶部栏 Navbar */
.ruoyi-navbar {
  height: 50px;
  background: #fff;
  border-bottom: 1px solid #ebeef5;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 18px;
  box-shadow: 0 1px 3px rgba(0, 21, 41, 0.04);
}
.navbar-left,
.navbar-right {
  display: flex;
  align-items: center;
  gap: 12px;
}
.hamburger-btn {
  border: 0;
  background: transparent;
  font-size: 18px;
  color: #5a5e66;
  cursor: pointer;
  padding: 4px 8px;
  border-radius: 4px;
}
.hamburger-btn:hover {
  background: #f5f7fa;
}

.breadcrumb {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: #606266;
}
.crumb-link {
  color: #303133;
  cursor: pointer;
}
.crumb-link:hover {
  color: #409eff;
}
.crumb-sep {
  color: #c0c4cc;
}
.crumb-group {
  color: #909399;
}
.crumb-current {
  color: #303133;
  font-weight: 600;
}

/* 快捷菜单搜索 */
.menu-quick-search {
  position: relative;
}
.menu-quick-search input {
  width: 190px;
  height: 30px;
  padding: 0 10px;
  font-size: 12px;
}
.quick-search-dropdown {
  position: absolute;
  top: 34px;
  right: 0;
  width: 240px;
  background: #fff;
  border: 1px solid #ebeef5;
  border-radius: 4px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12);
  z-index: 1500;
  max-height: 260px;
  overflow-y: auto;
}
.quick-search-item {
  width: 100%;
  border: 0;
  background: transparent;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 12px;
  font: inherit;
  font-size: 13px;
  color: #303133;
  cursor: pointer;
}
.quick-search-item:hover {
  background: #ecf5ff;
  color: #409eff;
}
.quick-search-item small {
  color: #909399;
  font-size: 11px;
}

/* 多页签导航栏 TagsView */
.ruoyi-tags-view {
  height: 34px;
  background: #fff;
  border-bottom: 1px solid #d8dce5;
  box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.04);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 14px;
}
.tags-scroll {
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
}
.tag-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 10px;
  border: 1px solid #d8dce5;
  border-radius: 2px;
  background: #fff;
  color: #495060;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
}
.tag-item.active {
  background: #409eff;
  border-color: #409eff;
  color: #fff;
}
.tag-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #fff;
}
.tag-close {
  display: inline-grid;
  place-items: center;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  font-size: 12px;
}
.tag-close:hover {
  background: rgba(0, 0, 0, 0.18);
}
.tags-clean-btn {
  border: 1px solid #dcdfe6;
  background: #fafafa;
  color: #606266;
  border-radius: 2px;
  font-size: 12px;
  padding: 2px 8px;
  cursor: pointer;
  flex-shrink: 0;
}
.tags-clean-btn:hover {
  color: #409eff;
  border-color: #c6e2ff;
}

/* 主工作区 AppMain */
.ruoyi-app-main {
  flex: 1;
  padding: 18px 20px 32px;
  display: grid;
  align-content: start;
  gap: 16px;
  min-width: 0;
}
.page-section {
  display: grid;
  gap: 16px;
  min-width: 0;
}

/* 通用卡片与表单控件 */
.ruoyi-card {
  background: #fff;
  border: 1px solid #ebeef5;
  border-radius: 4px;
  padding: 16px 20px;
  box-shadow: 0 1px 4px rgba(0, 21, 41, 0.04);
}
.search-card {
  padding: 14px 18px;
}
.form-card {
  max-width: 900px;
}
.filter-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 18px;
}
.filter-item {
  display: flex;
  align-items: center;
  gap: 8px;
}
.filter-item label {
  font-size: 13px;
  font-weight: 600;
  color: #606266;
  white-space: nowrap;
}
.filter-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

input:not([type='checkbox']):not([type='file']),
select,
textarea {
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  padding: 6px 11px;
  font: inherit;
  font-size: 13px;
  color: #303133;
  background: #fff;
  transition: border-color 0.15s;
}
input:not([type='checkbox']):focus,
select:focus,
textarea:focus {
  outline: none;
  border-color: #409eff;
}
textarea {
  width: 100%;
  resize: vertical;
}

/* 按钮体系 */
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 32px;
  padding: 0 14px;
  border-radius: 4px;
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  border: 1px solid #dcdfe6;
  background: #fff;
  color: #606266;
  white-space: nowrap;
  transition: all 0.15s;
}
.btn-sm {
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
}
.btn:hover:not(:disabled) {
  color: #409eff;
  border-color: #c6e2ff;
  background: #ecf5ff;
}
.btn-primary {
  background: #409eff;
  border-color: #409eff;
  color: #fff;
}
.btn-primary:hover:not(:disabled) {
  background: #66b1ff;
  border-color: #66b1ff;
  color: #fff;
}
.btn-danger-plain {
  color: #f56c6c;
  border-color: #fbc4c4;
  background: #fef0f0;
}
.btn-danger-plain:hover:not(:disabled) {
  background: #f56c6c;
  border-color: #f56c6c;
  color: #fff;
}
.btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

/* 表格与工具栏 */
.card-toolbar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
}
.toolbar-left,
.toolbar-right {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.toolbar-title {
  font-size: 15px;
  font-weight: 600;
  color: #303133;
}
.toolbar-note {
  font-size: 12px;
  color: #909399;
}

.table-wrap {
  overflow-x: auto;
  border: 1px solid #ebeef5;
  border-radius: 4px;
}
.ruoyi-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
  font-size: 13px;
}
.ruoyi-table th {
  background: #f8f8f9;
  color: #515a6e;
  font-weight: 600;
  padding: 11px 14px;
  border-bottom: 1px solid #ebeef5;
  white-space: nowrap;
}
.ruoyi-table td {
  padding: 11px 14px;
  border-bottom: 1px solid #ebeef5;
  color: #606266;
  vertical-align: middle;
}
.ruoyi-table tbody tr:hover {
  background: #f5f7fa;
}
.ruoyi-table td small {
  display: block;
  color: #909399;
  font-size: 12px;
  margin-top: 3px;
}
.table-footer {
  display: flex;
  justify-content: center;
  margin-top: 14px;
}

.pagination-bar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-top: 14px;
  font-size: 13px;
  color: #606266;
}
.pagination-btns {
  display: flex;
  gap: 8px;
}

/* 标签 Tag 与文字按钮 */
.ruoyi-tag {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 3px;
  font-size: 12px;
  line-height: 1.5;
  white-space: nowrap;
  border: 1px solid transparent;
}
.tag-primary {
  background: #ecf5ff;
  border-color: #d9ecff;
  color: #409eff;
}
.tag-success {
  background: #f0f9eb;
  border-color: #e1f3d8;
  color: #67c23a;
}
.tag-warning {
  background: #fdf6ec;
  border-color: #faecd8;
  color: #e6a23c;
}
.tag-danger {
  background: #fef0f0;
  border-color: #fde2e2;
  color: #f56c6c;
}
.tag-info {
  background: #f4f4f5;
  border-color: #e9e9eb;
  color: #909399;
}

.row-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
.link-btn {
  border: 0;
  background: transparent;
  padding: 2px 4px;
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
.link-btn.is-primary {
  color: #409eff;
}
.link-btn.is-primary:hover:not(:disabled) {
  color: #66b1ff;
  text-decoration: underline;
}
.link-btn.is-danger {
  color: #f56c6c;
}
.link-btn.is-danger:hover:not(:disabled) {
  color: #f78989;
  text-decoration: underline;
}
.link-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-variant-numeric: tabular-nums;
}
.positive {
  color: #67c23a;
}
.negative {
  color: #f56c6c;
}
.empty {
  text-align: center;
  color: #909399;
  padding: 36px 16px !important;
}
.ruoyi-hint {
  margin: 0;
  color: #909399;
  font-size: 12px;
  line-height: 1.6;
}
.required {
  color: #f56c6c;
  font-style: normal;
}

/* 独立表单布局 */
.ruoyi-form {
  display: grid;
  gap: 16px;
}
.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}
.form-field {
  display: grid;
  gap: 6px;
  font-size: 13px;
  color: #606266;
}
.form-field input,
.form-field select,
.form-field textarea {
  width: 100%;
}
.switch-row {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: #303133;
  cursor: pointer;
}
.form-actions {
  display: flex;
  justify-content: flex-start;
  gap: 10px;
  padding-top: 6px;
}

/* 礼物与二维码展示 */
.gift-table-name {
  display: flex;
  align-items: center;
  gap: 10px;
}
.gift-table-name img {
  width: 38px;
  height: 38px;
  object-fit: contain;
  border-radius: 4px;
  background: #f5f7fa;
  border: 1px solid #ebeef5;
}
.gift-upload-row {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 10px 12px;
  background: #fafafa;
  border: 1px solid #ebeef5;
  border-radius: 4px;
}
.gift-modal-preview {
  width: 56px;
  height: 56px;
  object-fit: contain;
  border-radius: 4px;
  background: #fff;
  border: 1px solid #dcdfe6;
}
.upload-btn {
  position: relative;
  overflow: hidden;
}
.upload-btn input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}

.qr-panel {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 24px;
  padding-top: 8px;
}
.qr-preview-box {
  width: 220px;
  height: 220px;
  border: 1px dashed #dcdfe6;
  border-radius: 4px;
  display: grid;
  place-items: center;
  background: #fafafa;
  padding: 10px;
}
.support-qr-preview {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}
.qr-empty {
  font-size: 13px;
  color: #909399;
}
.qr-upload-controls {
  flex: 1;
  min-width: 240px;
  display: grid;
  gap: 14px;
  justify-items: start;
}

.stat-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 14px;
}
.stat-card {
  background: #fff;
  border: 1px solid #ebeef5;
  border-left: 4px solid #409eff;
  border-radius: 4px;
  padding: 16px 18px;
  display: grid;
  gap: 8px;
}
.stat-card.accent-1 {
  border-left-color: #67c23a;
}
.stat-card.accent-2 {
  border-left-color: #e6a23c;
}
.stat-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 13px;
  color: #606266;
}
.stat-value {
  font-size: 22px;
  color: #303133;
}

/* 顶部提示框 */
.ruoyi-alert {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 4px;
  font-size: 13px;
}
.ruoyi-alert.is-error {
  background: #fef0f0;
  border: 1px solid #fde2e2;
  color: #f56c6c;
}
.ruoyi-alert.is-success {
  background: #f0f9eb;
  border: 1px solid #e1f3d8;
  color: #67c23a;
}
.ruoyi-alert.is-warning {
  background: #fdf6ec;
  border: 1px solid #faecd8;
  color: #e6a23c;
}
.alert-text {
  flex: 1;
}
.alert-close {
  border: 0;
  background: transparent;
  color: inherit;
  font-size: 18px;
  cursor: pointer;
}

/* RuoYi 居中弹窗系统 */
.ruoyi-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2000;
  background: rgba(0, 0, 0, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}
.ruoyi-modal {
  width: 540px;
  max-width: 100%;
  max-height: calc(100vh - 40px);
  background: #fff;
  border-radius: 6px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.22);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.ruoyi-modal.modal-lg {
  width: 720px;
}
.ruoyi-modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 15px 20px;
  border-bottom: 1px solid #ebeef5;
  background: #f8f8f9;
}
.ruoyi-modal-header h3 {
  margin: 0;
  font-size: 16px;
  color: #303133;
}
.ruoyi-modal-header small {
  color: #909399;
  font-size: 12px;
}
.modal-close {
  border: 0;
  background: transparent;
  font-size: 22px;
  color: #909399;
  cursor: pointer;
}
.modal-close:hover {
  color: #303133;
}
.ruoyi-modal-body {
  padding: 18px 20px;
  overflow-y: auto;
  display: grid;
  gap: 14px;
}
.ruoyi-modal-body h4 {
  margin: 4px 0 0;
  font-size: 14px;
  color: #303133;
}
.ruoyi-modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 12px 20px;
  border-top: 1px solid #ebeef5;
  background: #fafafa;
}

/* 用户钱包弹窗内部组件 */
.wallet-summary-card {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  background: #ecf5ff;
  border: 1px solid #d9ecff;
  border-radius: 4px;
}
.wallet-label {
  display: block;
  font-size: 12px;
  color: #606266;
}
.wallet-amount {
  font-size: 24px;
  color: #409eff;
}
.modal-tabs {
  display: flex;
  border-bottom: 1px solid #dcdfe6;
}
.modal-tab {
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  padding: 8px 16px;
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  color: #606266;
  cursor: pointer;
}
.modal-tab.active {
  color: #409eff;
  border-bottom-color: #409eff;
}
.modal-subform {
  display: grid;
  gap: 12px;
  padding: 14px;
  background: #fafafa;
  border: 1px solid #ebeef5;
  border-radius: 4px;
}
.modal-history-section {
  display: grid;
  gap: 8px;
}

@media (max-width: 860px) {
  .ruoyi-sidebar {
    position: fixed;
    left: 0;
    top: 0;
    bottom: 0;
    transform: translateX(-100%);
    transition: transform 0.2s ease;
  }
  .ruoyi-sidebar.mobile-open {
    transform: translateX(0);
    width: 220px;
  }
  .sidebar-backdrop {
    display: block;
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.45);
    border: 0;
    z-index: 1000;
  }
  .form-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .menu-quick-search {
    display: none;
  }
}
</style>
