<template>
  <section class="extended-admin">
    <!-- 顶部反馈提示条 -->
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

    <!-- 1. 运营总览看板 -->
    <template v-if="active === 'overview'">
      <div class="ruoyi-card search-card">
        <div class="filter-row">
          <div class="filter-item">
            <label>开始日期</label>
            <input v-model="dates.start" type="date" />
          </div>
          <div class="filter-item">
            <label>结束日期</label>
            <input v-model="dates.end" type="date" />
          </div>
          <div class="filter-actions">
            <button type="button" class="btn btn-primary" :disabled="loading" @click="load">
              {{ loading ? '查询中…' : '搜索' }}
            </button>
            <button type="button" class="btn btn-default" :disabled="loading" @click="setDatePreset(0)">
              今日
            </button>
            <button type="button" class="btn btn-default" :disabled="loading" @click="setDatePreset(6)">
              近7天
            </button>
            <button type="button" class="btn btn-default" :disabled="loading" @click="setDatePreset(29)">
              近30天
            </button>
          </div>
        </div>
      </div>

      <div v-if="dashboard" class="stat-grid">
        <div
          v-for="(item, idx) in stats"
          :key="item.label"
          :class="['stat-card', `accent-${idx % 4}`]"
        >
          <div class="stat-header">
            <span class="stat-label">{{ item.label }}</span>
            <span class="stat-unit">{{ item.unit }}</span>
          </div>
          <strong class="stat-value">{{ item.value }}</strong>
        </div>
      </div>
      <p class="ruoyi-hint">
        统计说明：礼物流水按已接受礼物的金币流水统计，人民币充值另计。下载统计：{{ dashboard?.download_note || '尚未接入真实下载计数' }}。
      </p>
    </template>

    <!-- 2. 动态与视频审核 -->
    <template v-else-if="active === 'moments'">
      <div class="ruoyi-card search-card">
        <div class="filter-row">
          <div class="filter-item">
            <label>审核状态</label>
            <div class="radio-group" role="group" aria-label="审核状态">
              <button
                v-for="filter in reviewFilters"
                :key="filter.value"
                type="button"
                :class="['radio-btn', { active: momentReviewStatus === filter.value }]"
                :disabled="loading"
                @click="momentReviewStatus = filter.value; load()"
              >
                {{ filter.label }}
              </button>
            </div>
          </div>
          <div class="filter-item">
            <label>关键词过滤</label>
            <input
              v-model.trim="momentKeyword"
              placeholder="筛选正文、用户名或用户ID"
              maxlength="40"
            />
          </div>
          <div class="filter-actions">
            <button type="button" class="btn btn-primary" :disabled="loading" @click="load">
              刷新列表
            </button>
            <button
              v-if="momentKeyword || momentReviewStatus !== 'ALL'"
              type="button"
              class="btn btn-default"
              :disabled="loading"
              @click="momentKeyword = ''; momentReviewStatus = 'ALL'; load()"
            >
              重置
            </button>
          </div>
        </div>
      </div>

      <div class="ruoyi-card table-card">
        <div class="card-toolbar">
          <div class="toolbar-left">
            <span class="toolbar-title">动态与视频审核列表</span>
            <span class="ruoyi-tag tag-info">共显示 {{ filteredMoments.length }} 条</span>
          </div>
          <span class="toolbar-note">新动态与视频审核通过后才对其他用户展示</span>
        </div>

        <div class="table-wrap">
          <table class="ruoyi-table">
            <thead>
              <tr>
                <th style="width: 84px">动态ID</th>
                <th style="width: 80px">类型</th>
                <th>内容与媒体预览</th>
                <th style="width: 150px">发布者</th>
                <th style="width: 130px">互动数据</th>
                <th style="width: 165px">发布时间</th>
                <th style="width: 120px">状态</th>
                <th style="width: 170px">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in filteredMoments" :key="row.id">
                <td class="mono">#{{ row.id }}</td>
                <td>
                  <span :class="['ruoyi-tag', row.media_kind === 'video' ? 'tag-warning' : row.media_kind === 'image' ? 'tag-primary' : 'tag-info']">
                    {{ row.media_kind === 'video' ? '视频' : row.media_kind === 'image' ? '图片' : '文字' }}
                  </span>
                </td>
                <td class="moment-cell">
                  <p class="moment-text">{{ row.content || '（无文字说明）' }}</p>
                  <MomentMediaPreview
                    v-if="row.media_kind"
                    :moment-id="String(row.id)"
                    :kind="row.media_kind"
                    @open="momentDetail = row"
                  />
                </td>
                <td>
                  <strong>{{ row.username }}</strong>
                  <small class="mono">ID: {{ row.user_id }}</small>
                </td>
                <td>
                  <span>点赞 {{ row.like_count }}</span>
                  <small>评论 {{ row.comment_count }}</small>
                </td>
                <td class="mono">{{ formatDate(row.created_at) }}</td>
                <td>
                  <span :class="['ruoyi-tag', reviewTagClass(row.review_status || 'APPROVED')]">
                    {{ reviewLabel(row.review_status || 'APPROVED') }}
                  </span>
                  <small>
                    {{
                      row.visible
                        ? row.review_status && row.review_status !== 'APPROVED'
                          ? '未对外展示'
                          : row.hidden
                          ? '作者已隐藏'
                          : '正常展示中'
                        : '已被后台删除'
                    }}
                  </small>
                </td>
                <td>
                  <div class="row-actions">
                    <button type="button" class="link-btn is-primary" @click="momentDetail = row">
                      详情/审核
                    </button>
                    <button
                      v-if="row.visible"
                      type="button"
                      class="link-btn is-danger"
                      :disabled="saving"
                      @click="openRemoveMomentModal(row)"
                    >
                      删除
                    </button>
                  </div>
                </td>
              </tr>
              <tr v-if="!filteredMoments.length">
                <td colspan="8" class="empty">
                  {{ loading ? '正在加载动态数据…' : '暂无符合条件的动态记录' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="momentCursor" class="table-footer">
          <button type="button" class="btn btn-default" :disabled="loading" @click="loadMoreMoments">
            {{ loading ? '加载中…' : '加载更多动态' }}
          </button>
        </div>
      </div>

      <!-- 动态详情与审核弹窗 -->
      <MomentReviewDialog
        v-if="momentDetail"
        :row="momentDetail"
        @close="momentDetail = null"
        @reviewed="updateMomentReview"
      />

      <!-- 删除动态确认弹窗（替代原生的 window.prompt） -->
      <Teleport to="body">
        <div
          v-if="removingMoment"
          class="ruoyi-modal-backdrop"
          @click.self="closeRemoveMomentModal"
        >
          <div class="ruoyi-modal" role="dialog" aria-modal="true" aria-labelledby="remove-moment-title">
            <header class="ruoyi-modal-header">
              <h3 id="remove-moment-title">删除动态确认 · #{{ removingMoment.id }}</h3>
              <button type="button" class="modal-close" :disabled="saving" @click="closeRemoveMomentModal">×</button>
            </header>
            <form class="ruoyi-modal-body" @submit.prevent="confirmRemoveMoment">
              <div class="modal-info-box">
                <p><strong>发布者：</strong>{{ removingMoment.username }}（ID: {{ removingMoment.user_id }}）</p>
                <p><strong>内容摘要：</strong>{{ removingMoment.content || '（无文字说明）' }}</p>
              </div>
              <label class="modal-field">
                <span><em class="required">*</em> 删除原因</span>
                <textarea
                  v-model.trim="removeReason"
                  rows="3"
                  maxlength="200"
                  required
                  placeholder="请输入删除该条动态的原因（必填，将记入后台审计日志）"
                ></textarea>
              </label>
              <footer class="ruoyi-modal-footer">
                <button type="button" class="btn btn-default" :disabled="saving" @click="closeRemoveMomentModal">
                  取消
                </button>
                <button type="submit" class="btn btn-danger" :disabled="saving || !removeReason">
                  {{ saving ? '正在删除…' : '确认删除' }}
                </button>
              </footer>
            </form>
          </div>
        </div>
      </Teleport>
    </template>

    <!-- 3. 主播列表与收益 -->
    <template v-else-if="active === 'creator-list'">
      <div class="ruoyi-card search-card">
        <div class="filter-row">
          <div class="filter-item">
            <label>开始日期</label>
            <input v-model="dates.start" type="date" />
          </div>
          <div class="filter-item">
            <label>结束日期</label>
            <input v-model="dates.end" type="date" />
          </div>
          <div class="filter-item">
            <label>主播 ID</label>
            <input v-model.trim="creatorFilterId" placeholder="筛选主播 ID" maxlength="20" />
          </div>
          <div class="filter-actions">
            <button type="button" class="btn btn-primary" :disabled="loading" @click="load">
              {{ loading ? '查询中…' : '搜索' }}
            </button>
            <button type="button" class="btn btn-default" :disabled="loading" @click="creatorFilterId = ''; setDatePreset(0)">
              重置
            </button>
            <button type="button" class="btn btn-default" :disabled="loading" @click="setDatePreset(6)">
              近7天
            </button>
            <button type="button" class="btn btn-default" :disabled="loading" @click="setDatePreset(29)">
              近30天
            </button>
          </div>
        </div>
      </div>

      <div class="ruoyi-card table-card">
        <div class="card-toolbar">
          <div class="toolbar-left">
            <span class="toolbar-title">认证主播收益统计</span>
            <span class="ruoyi-tag tag-primary">共 {{ filteredCreators.length }} 位主播</span>
            <span class="ruoyi-tag tag-success">合计礼物：{{ totalCreatorCoins }} 金币</span>
            <span class="ruoyi-tag tag-warning">合计奖励：{{ totalCreatorDiamonds }} 钻石</span>
          </div>
          <span class="toolbar-note">仅统计所选日期区间内已接受礼物的金币与钻石</span>
        </div>

        <div class="table-wrap">
          <table class="ruoyi-table">
            <thead>
              <tr>
                <th>主播用户 ID</th>
                <th>认证通过时间</th>
                <th>区间收礼流水（金币）</th>
                <th>区间钻石奖励（钻石）</th>
                <th style="width: 140px">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in filteredCreators" :key="row.user_id">
                <td class="mono"><strong>{{ row.user_id }}</strong></td>
                <td class="mono">{{ formatDate(row.approved_at) }}</td>
                <td class="mono positive">{{ row.gift_coins }} 金币</td>
                <td class="mono">{{ row.reward_diamonds }} 钻石</td>
                <td>
                  <button
                    type="button"
                    class="link-btn is-primary"
                    @click="emit('inspect-user', Number(row.user_id))"
                  >
                    查看用户钱包
                  </button>
                </td>
              </tr>
              <tr v-if="!filteredCreators.length">
                <td colspan="5" class="empty">
                  {{ loading ? '正在加载主播数据…' : '暂无已认证主播记录' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>

    <!-- 4. 余额使用记录 -->
    <template v-else-if="active === 'transactions'">
      <div class="ruoyi-card search-card">
        <div class="filter-row">
          <div class="filter-item">
            <label>用户 ID</label>
            <input
              v-model.trim="transactionUser"
              inputmode="numeric"
              placeholder="留空查询全部用户"
              @keyup.enter="load"
            />
          </div>
          <div class="filter-item">
            <label>流水类型</label>
            <select v-model="transactionTypeFilter">
              <option value="ALL">全部类型</option>
              <option value="RECHARGE">充值入账</option>
              <option value="GIFT_DEBIT">直播打赏</option>
              <option value="REFERRAL_REWARD">邀请奖励</option>
              <option value="ADMIN_ADJUST">后台余额调整</option>
            </select>
          </div>
          <div class="filter-actions">
            <button type="button" class="btn btn-primary" :disabled="loading" @click="load">
              搜索明细
            </button>
            <button
              type="button"
              class="btn btn-default"
              :disabled="loading"
              @click="transactionUser = ''; transactionTypeFilter = 'ALL'; load()"
            >
              重置
            </button>
          </div>
        </div>
      </div>

      <div class="ruoyi-card table-card">
        <div class="card-toolbar">
          <div class="toolbar-left">
            <span class="toolbar-title">金币账本变动流水</span>
            <span class="ruoyi-tag tag-info">显示 {{ filteredTransactions.length }} 条</span>
          </div>
          <span class="toolbar-note">正数为入账，负数为消费或扣减（最多展示最近 100 条）</span>
        </div>

        <div class="table-wrap">
          <table class="ruoyi-table">
            <thead>
              <tr>
                <th>流水编号</th>
                <th>用户 ID</th>
                <th>业务类型</th>
                <th>金币变动</th>
                <th>关联请求单号</th>
                <th>发生时间</th>
                <th style="width: 120px">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in filteredTransactions" :key="row.tx_id">
                <td class="mono">#{{ row.tx_id }}</td>
                <td class="mono"><strong>{{ row.user_id }}</strong></td>
                <td>
                  <span :class="['ruoyi-tag', row.coin_change >= 0 ? 'tag-success' : 'tag-warning']">
                    {{ transactionLabel(row.type) }}
                  </span>
                </td>
                <td :class="['mono', row.coin_change < 0 ? 'negative' : 'positive']">
                  <strong>{{ row.coin_change > 0 ? '+' : '' }}{{ row.coin_change }}</strong> 金币
                </td>
                <td class="mono"><small>{{ row.request_id || '—' }}</small></td>
                <td class="mono">{{ formatDate(row.created_at) }}</td>
                <td>
                  <button
                    type="button"
                    class="link-btn is-primary"
                    @click="emit('inspect-user', Number(row.user_id))"
                  >
                    查看钱包
                  </button>
                </td>
              </tr>
              <tr v-if="!filteredTransactions.length">
                <td colspan="7" class="empty">
                  {{ loading ? '正在加载流水记录…' : '暂无符合条件的金币流水' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>

    <!-- 5. 充值记录 -->
    <template v-else-if="active === 'recharges'">
      <div class="ruoyi-card search-card">
        <div class="filter-row">
          <div class="filter-item">
            <label>用户 ID</label>
            <input
              v-model.trim="rechargeUser"
              inputmode="numeric"
              placeholder="留空查询全部用户"
              @keyup.enter="load"
            />
          </div>
          <div class="filter-item">
            <label>入账方式</label>
            <select v-model="rechargeSourceFilter">
              <option value="ALL">全部方式</option>
              <option value="MANUAL">人工入账</option>
              <option value="ONLINE">在线充值</option>
            </select>
          </div>
          <div class="filter-actions">
            <button type="button" class="btn btn-primary" :disabled="loading" @click="load">
              搜索充值
            </button>
            <button
              type="button"
              class="btn btn-default"
              :disabled="loading"
              @click="rechargeUser = ''; rechargeSourceFilter = 'ALL'; load()"
            >
              重置
            </button>
          </div>
        </div>
      </div>

      <div class="ruoyi-card table-card">
        <div class="card-toolbar">
          <div class="toolbar-left">
            <span class="toolbar-title">已入账充值记录</span>
            <span class="ruoyi-tag tag-info">当前展示 {{ filteredRecharges.length }} 条</span>
          </div>
          <span class="toolbar-note">包含后台人工充值入账与历史在线充值订单</span>
        </div>

        <div class="table-wrap">
          <table class="ruoyi-table">
            <thead>
              <tr>
                <th>充值请求单号</th>
                <th>用户 ID</th>
                <th>入账方式</th>
                <th>入账金币</th>
                <th>入账后余额</th>
                <th>入账时间</th>
                <th style="width: 120px">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in filteredRecharges" :key="row.tx_id">
                <td class="mono">{{ row.request_id }}</td>
                <td class="mono"><strong>{{ row.user_id }}</strong></td>
                <td>
                  <span :class="['ruoyi-tag', row.source === 'MANUAL' ? 'tag-warning' : 'tag-primary']">
                    {{ row.source === 'MANUAL' ? '人工入账' : '在线充值' }}
                  </span>
                </td>
                <td class="mono positive"><strong>+{{ row.coins }}</strong> 金币</td>
                <td class="mono">{{ row.balance_after }} 金币</td>
                <td class="mono">{{ formatDate(row.created_at) }}</td>
                <td>
                  <button
                    type="button"
                    class="link-btn is-primary"
                    @click="emit('inspect-user', Number(row.user_id))"
                  >
                    查看钱包
                  </button>
                </td>
              </tr>
              <tr v-if="!filteredRecharges.length">
                <td colspan="7" class="empty">
                  {{ loading ? '正在加载充值记录…' : error ? '加载失败，请重试' : '暂无充值记录' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="rechargeCursor" class="table-footer">
          <button type="button" class="btn btn-default" :disabled="loading" @click="loadMoreRecharges">
            {{ loading ? '加载中…' : '加载更多充值记录' }}
          </button>
        </div>
      </div>
    </template>

    <!-- 6. 系统公告管理 -->
    <template v-else-if="active === 'announcements'">
      <div class="ruoyi-card table-card">
        <div class="card-toolbar">
          <div class="toolbar-left">
            <span class="toolbar-title">系统公告配置</span>
            <span :class="['ruoyi-tag', contentConfigured ? 'tag-success' : 'tag-info']">
              {{ contentConfigured ? `已配置 · 版本 v${contentVersion}` : '默认状态（未覆盖）' }}
            </span>
          </div>
          <div class="toolbar-right">
            <button
              type="button"
              class="btn btn-primary"
              @click="announcements.push({ title: '', body: '', blocks: [], cover_path: '', published_at: today, published: true })"
            >
              + 新增公告条目
            </button>
            <button type="button" class="btn btn-default" :disabled="loading" @click="load">
              重新加载
            </button>
          </div>
        </div>

        <div v-if="!announcements.length" class="empty-block">
          <p>当前暂无公告条目，点击右上角「+ 新增公告条目」开始编写。</p>
        </div>

        <div class="announcement-list">
          <div v-for="(item, index) in announcements" :key="announcementKey(item)" class="editor-card">
            <div class="editor-card-header">
              <div class="editor-card-title">
                <span class="ruoyi-tag tag-primary">公告 #{{ index + 1 }}</span>
                <strong>{{ item.title || '未命名公告' }}</strong>
              </div>
              <div class="editor-card-actions">
                <label class="switch-label">
                  <input v-model="item.published" type="checkbox" />
                  <span>{{ item.published ? '已勾选发布' : '草稿未发布' }}</span>
                </label>
                <button type="button" class="btn btn-danger-plain" @click="announcements.splice(index, 1)">
                  移除此条
                </button>
              </div>
            </div>

            <div class="form-grid-2">
              <label>
                <span>公告标题 <em class="required">*</em></span>
                <input v-model="item.title" maxlength="80" placeholder="请输入公告标题（80字以内）" />
              </label>
              <label>
                <span>展示日期 <em class="required">*</em></span>
                <input v-model="item.published_at" type="date" />
              </label>
            </div>

            <div class="cover-setting">
              <span class="field-label">公告封面图（选填）</span>
              <div class="cover-row">
                <img v-if="item.cover_path" :src="'/backend' + item.cover_path" alt="公告封面预览" />
                <div class="cover-actions">
                  <label class="btn btn-default upload-btn">
                    {{ coverUploading ? '上传中…' : item.cover_path ? '更换封面图' : '上传封面图' }}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      :disabled="coverUploading"
                      @change="uploadAnnouncementCover($event, item)"
                    />
                  </label>
                  <button
                    v-if="item.cover_path"
                    type="button"
                    class="btn btn-danger-plain"
                    @click="item.cover_path = ''"
                  >
                    清除封面
                  </button>
                  <small>建议使用横向图片，支持 JPG、PNG、WebP，最大 3MB。</small>
                </div>
              </div>
            </div>

            <div class="editor-body-wrap">
              <span class="field-label">图文正文 <em class="required">*</em></span>
              <AnnouncementEditor
                :blocks="item.blocks"
                :body="item.body"
                @change="Object.assign(item, $event)"
                @busy="editorUploading = $event"
              />
            </div>
          </div>
        </div>

        <div class="save-bar">
          <label class="save-reason">
            <span>修改原因 <em class="required">*</em></span>
            <input v-model="reason" maxlength="200" placeholder="请填写本次保存公告的原因（记入审计日志）" />
          </label>
          <button
            type="button"
            class="btn btn-primary"
            :disabled="saving || loading || coverUploading || editorUploading"
            @click="saveContent"
          >
            {{ saving ? '保存中…' : '保存系统公告' }}
          </button>
        </div>
      </div>
    </template>

    <!-- 7. 小秘书消息配置 -->
    <template v-else-if="active === 'secretary'">
      <div class="ruoyi-card table-card">
        <div class="card-toolbar">
          <div class="toolbar-left">
            <span class="toolbar-title">官方小秘书消息设置</span>
            <span :class="['ruoyi-tag', contentConfigured ? 'tag-success' : 'tag-info']">
              {{ contentConfigured ? `已生效 · 版本 v${contentVersion}` : '使用默认欢迎语' }}
            </span>
          </div>
          <button type="button" class="btn btn-default" :disabled="loading" @click="load">
            刷新内容
          </button>
        </div>

        <div class="form-section">
          <p class="ruoyi-hint">应用内消息页「官方小秘书」会话将向用户展示此消息内容。</p>
          <label class="full-field">
            <span>小秘书消息正文 <em class="required">*</em>（{{ Array.from(secretaryMessage || '').length }} / 3000 字）</span>
            <textarea
              v-model="secretaryMessage"
              rows="9"
              maxlength="3000"
              placeholder="请输入向所有用户展示的小秘书通知或欢迎语内容…"
            ></textarea>
          </label>
        </div>

        <div class="save-bar">
          <label class="save-reason">
            <span>修改原因 <em class="required">*</em></span>
            <input v-model="reason" maxlength="200" placeholder="请填写本次修改小秘书消息的原因" />
          </label>
          <button type="button" class="btn btn-primary" :disabled="saving || loading" @click="saveContent">
            {{ saving ? '保存中…' : '保存小秘书内容' }}
          </button>
        </div>
      </div>
    </template>

    <!-- 8. 贵族条件与权益矩阵 -->
    <template v-else-if="active === 'noble'">
      <div class="ruoyi-card table-card">
        <div class="card-toolbar">
          <div class="toolbar-left">
            <span class="toolbar-title">贵族等级条件与权益矩阵</span>
            <span :class="['ruoyi-tag', contentConfigured ? 'tag-success' : 'tag-info']">
              版本 v{{ contentVersion }}
            </span>
          </div>
          <button type="button" class="btn btn-default" :disabled="loading" @click="load">
            重置未保存修改
          </button>
        </div>

        <div class="form-section">
          <p class="ruoyi-hint">配置 6 个贵族等级的达成条件及每个等级享有的专属特权勾选组合。</p>
          <div class="tier-grid">
            <div v-for="(tier, index) in noble.tiers" :key="index" class="editor-card">
              <div class="editor-card-header">
                <strong>{{ tierNames[index] }}</strong>
                <div class="tier-quick-btns">
                  <span class="ruoyi-tag tag-primary">已选 {{ tier.privilege_ids.length }} / 15 项</span>
                  <button
                    type="button"
                    class="link-btn is-primary"
                    @click="tier.privilege_ids = Array.from({ length: 15 }, (_, i) => i + 1)"
                  >
                    全选
                  </button>
                  <button
                    type="button"
                    class="link-btn is-danger"
                    @click="tier.privilege_ids = []"
                  >
                    清空
                  </button>
                </div>
              </div>
              <label>
                <span>达成条件</span>
                <input v-model="tier.condition" maxlength="200" />
              </label>
              <label>
                <span>特权说明</span>
                <input v-model="tier.detail" maxlength="200" />
              </label>
              <fieldset class="perk-options">
                <legend>勾选拥有的权益</legend>
                <label v-for="(perk, perkIndex) in noble.privileges" :key="perkIndex" class="perk-option">
                  <input v-model="tier.privilege_ids" type="checkbox" :value="perkIndex + 1" />
                  <span>{{ perk.title }}</span>
                </label>
              </fieldset>
            </div>
          </div>

          <h3 class="sub-heading">15 项基础权益字典定义</h3>
          <div class="perk-grid">
            <div v-for="(perk, index) in noble.privileges" :key="index" class="editor-card perk-card">
              <span class="ruoyi-tag tag-info">权益 #{{ index + 1 }}</span>
              <label>
                <span>权益名称</span>
                <input v-model="perk.title" maxlength="40" />
              </label>
              <label>
                <span>权益简述</span>
                <input v-model="perk.description" maxlength="120" />
              </label>
            </div>
          </div>
        </div>

        <div class="save-bar">
          <label class="save-reason">
            <span>修改原因 <em class="required">*</em></span>
            <input v-model="reason" maxlength="200" placeholder="请填写本次修改贵族条件与权益的原因" />
          </label>
          <button type="button" class="btn btn-primary" :disabled="saving || loading" @click="saveContent">
            {{ saving ? '保存中…' : '保存贵族规则' }}
          </button>
        </div>
      </div>
    </template>
  </section>
</template>

<script lang="ts" setup>
import { computed, reactive, ref, watch, onMounted } from 'vue';
import axios from 'axios';
import AnnouncementEditor from './AnnouncementEditor.vue';
import MomentMediaPreview from './MomentMediaPreview.vue';
import MomentReviewDialog from './MomentReviewDialog.vue';

const props = defineProps<{
  active: string;
  presetUserId?: string;
}>();

const emit = defineEmits<{
  (e: 'inspect-user', userId: number): void;
}>();

// 格式化上海时区日期 YYYY-MM-DD
function formatYmd(date: Date) {
  return date.toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' });
}

const today = formatYmd(new Date());
const dates = reactive({ start: today, end: today });
const loading = ref(false);
const saving = ref(false);
const error = ref('');
const notice = ref('');

const dashboard = ref<any>(null);
const moments = ref<any[]>([]);
const creators = ref<any[]>([]);
const transactions = ref<any[]>([]);
const recharges = ref<any[]>([]);

const momentCursor = ref('');
const momentKeyword = ref('');
const creatorFilterId = ref('');
const transactionUser = ref('');
const transactionTypeFilter = ref('ALL');
const rechargeUser = ref('');
const rechargeSourceFilter = ref('ALL');
const rechargeCursor = ref('');

const momentReviewStatus = ref('ALL');
const momentDetail = ref<any>(null);

// 删除动态弹窗状态（替代原生 window.prompt）
const removingMoment = ref<any>(null);
const removeReason = ref('');

const reviewFilters = [
  { value: 'ALL', label: '全部' },
  { value: 'PENDING', label: '待审核' },
  { value: 'APPROVED', label: '已通过' },
  { value: 'REJECTED', label: '已驳回' },
];

const reviewLabel = (status: string) =>
  ({ PENDING: '待审核', APPROVED: '已通过', REJECTED: '已驳回' }[status] || status);

const reviewTagClass = (status: string) =>
  ({ PENDING: 'tag-warning', APPROVED: 'tag-success', REJECTED: 'tag-danger' }[status] || 'tag-info');

// 快捷设置日期区间
function setDatePreset(daysAgo: number) {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - daysAgo);
  dates.start = formatYmd(start);
  dates.end = formatYmd(end);
  load();
}

// 前端关键词过滤动态
const filteredMoments = computed(() => {
  const kw = momentKeyword.value.toLowerCase();
  if (!kw) return moments.value;
  return moments.value.filter(
    (row) =>
      String(row.id).includes(kw) ||
      String(row.user_id).includes(kw) ||
      String(row.username || '').toLowerCase().includes(kw) ||
      String(row.content || '').toLowerCase().includes(kw)
  );
});

// 前端筛选主播列表与合计
const filteredCreators = computed(() => {
  const kw = creatorFilterId.value.trim();
  if (!kw) return creators.value;
  return creators.value.filter((row) => String(row.user_id).includes(kw));
});
const totalCreatorCoins = computed(() =>
  filteredCreators.value.reduce((sum, row) => sum + Number(row.gift_coins || 0), 0)
);
const totalCreatorDiamonds = computed(() =>
  filteredCreators.value.reduce((sum, row) => sum + Number(row.reward_diamonds || 0), 0)
);

// 前端筛选金币流水类型
const filteredTransactions = computed(() => {
  if (transactionTypeFilter.value === 'ALL') return transactions.value;
  return transactions.value.filter((row) => row.type === transactionTypeFilter.value);
});

// 前端筛选充值来源
const filteredRecharges = computed(() => {
  if (rechargeSourceFilter.value === 'ALL') return recharges.value;
  return recharges.value.filter((row) => row.source === rechargeSourceFilter.value);
});

function updateMomentReview(result: any) {
  const row = moments.value.find((item) => String(item.id) === String(result.id));
  if (row) Object.assign(row, result);
  notice.value =
    result.review_status === 'APPROVED'
      ? '动态审核已通过，内容可在前台展示'
      : '动态已驳回，不会在前台展示';
}

const announcements = ref<any[]>([]);
const secretaryMessage = ref('');
const contentVersion = ref(0);
const contentConfigured = ref(false);
const reason = ref('');
const coverUploading = ref(false);
const editorUploading = ref(false);

const announcementKeys = new WeakMap<object, string>();
function announcementKey(item: object) {
  if (!announcementKeys.has(item)) announcementKeys.set(item, crypto.randomUUID());
  return announcementKeys.get(item);
}

async function uploadAnnouncementCover(event: Event, item: any) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  coverUploading.value = true;
  error.value = '';
  try {
    if (file.size > 3 * 1024 * 1024) throw new Error('图片不能超过 3MB');
    const response = await axios.post('/backend/operations/content-images', file, {
      timeout: 20000,
      headers: {
        Authorization: `Bearer ${sessionStorage.getItem('live_ops_token') || ''}`,
        'Content-Type': 'application/octet-stream',
      },
    });
    if (response.data.code !== 200) throw new Error(response.data.message || '上传失败');
    item.cover_path = response.data.data.image_path;
    notice.value = '公告封面已上传，请点击底部「保存系统公告」生效';
  } catch (failure) {
    handleError(failure);
  } finally {
    coverUploading.value = false;
    input.value = '';
  }
}

const tierNames = ['骑士', '子爵', '侯爵', '伯爵', '公爵', '国王'];
const perkNames = [
  '贵族勋章', '开通/续费广播', '贵族名片', '入场特效', '贵宾席',
  '专属头饰', '开通特效', '贵族礼物', '升级加速', '贵族弹幕',
  '发言气泡', '豪华座驾', '榜单隐身', '进场隐身', '防踢功能',
];
const perkDescriptions = [
  '尊贵身份象征', '进房间通知', '专属贵族礼物', '直播间、聊天室特效', '优先展示',
  '彰显与众不同', '贵族等级特效', '可赠送贵族礼物', '送礼经验值+12%', '专属弹幕样式',
  '专属发言气泡', '专属豪华座驾', '可设置榜单隐身', '以神秘身份观看', '直播间防踢',
];

const noble = reactive({
  tiers: [
    '98元 / 有效期30天',
    '398元 / 有效期30天',
    '998元 / 有效期30天',
    '2888元 / 有效期30天',
    '充值2万元获得公爵30天',
    '充值5万元获得国王30天',
  ].map((condition, index) => ({
    condition,
    detail: `开通${tierNames[index]}贵族立享专属特权`,
    privilege_ids: Array.from({ length: [5, 7, 10, 13, 14, 15][index] }, (_, i) => i + 1),
  })),
  privileges: perkNames.map((title, index) => ({ title, description: perkDescriptions[index] })),
});

const stats = computed(() =>
  dashboard.value
    ? [
        { label: '今日新增用户', value: dashboard.value.users.today, unit: '人' },
        { label: '本周新增用户', value: dashboard.value.users.week, unit: '人' },
        { label: '累计注册用户', value: dashboard.value.users.total, unit: '人' },
        { label: '区间新增用户', value: dashboard.value.users.selected, unit: '人' },
        { label: '今日礼物流水', value: dashboard.value.gift_coins.today, unit: '金币' },
        { label: '本周礼物流水', value: dashboard.value.gift_coins.week, unit: '金币' },
        { label: '累计礼物流水', value: dashboard.value.gift_coins.total, unit: '金币' },
        { label: '区间礼物流水', value: dashboard.value.gift_coins.selected, unit: '金币' },
        { label: '区间在线充值', value: (dashboard.value.selected_recharge_fen / 100).toFixed(2), unit: '元' },
        { label: '今日安装包下载', value: dashboard.value.downloads?.today ?? '—', unit: '次' },
        { label: '本周安装包下载', value: dashboard.value.downloads?.week ?? '—', unit: '次' },
        { label: '累计安装包下载', value: dashboard.value.downloads?.total ?? '—', unit: '次' },
        { label: '区间安装包下载', value: dashboard.value.downloads?.selected ?? '—', unit: '次' },
      ]
    : []
);

const request = async (path: string, options: any = {}) => {
  const response = await axios({
    url: '/backend' + path,
    timeout: 15000,
    ...options,
    headers: { Authorization: `Bearer ${sessionStorage.getItem('live_ops_token') || ''}` },
  });
  if (response.data.code !== 200) throw new Error(response.data.message || '请求失败');
  return response.data.data;
};

const formatDate = (date: string) => (date ? new Date(date).toLocaleString('zh-CN') : '—');
const transactionLabel = (type: string) =>
  ({
    RECHARGE: '充值入账',
    GIFT_DEBIT: '直播打赏',
    REFERRAL_REWARD: '邀请奖励',
    ADMIN_ADJUST: '后台调账',
  }[type] || type);

function handleError(e: any) {
  error.value = e?.response?.data?.message || e?.message || '加载失败';
}

function queryDates() {
  if (!dates.start || !dates.end || dates.start > dates.end) {
    throw new Error('开始日期不能晚于结束日期');
  }
  return { start: dates.start, end: dates.end };
}

async function load() {
  loading.value = true;
  error.value = '';
  notice.value = '';
  try {
    if (props.active === 'overview') {
      dashboard.value = await request('/operations/dashboard', { params: queryDates() });
    } else if (props.active === 'moments') {
      const data = await request('/operations/moments', {
        params: { review_status: momentReviewStatus.value },
      });
      moments.value = data.moments || [];
      momentCursor.value = data.next_before_id || '';
    } else if (props.active === 'creator-list') {
      creators.value =
        (await request('/operations/insights/creators', { params: queryDates() })).creators || [];
    } else if (props.active === 'transactions') {
      if (transactionUser.value && !/^[1-9][0-9]*$/.test(transactionUser.value)) {
        throw new Error('请输入有效的正整数用户 ID');
      }
      transactions.value =
        (
          await request('/operations/insights/transactions', {
            params: transactionUser.value ? { user_id: transactionUser.value } : {},
          })
        ).transactions || [];
    } else if (props.active === 'recharges') {
      if (rechargeUser.value && !/^[1-9][0-9]*$/.test(rechargeUser.value)) {
        throw new Error('请输入有效的正整数用户 ID');
      }
      const data = await request('/operations/finance/recharges', {
        params: rechargeUser.value ? { user_id: rechargeUser.value } : {},
      });
      recharges.value = data.records || [];
      rechargeCursor.value = data.next_before_id || '';
    } else if (['announcements', 'secretary', 'noble'].includes(props.active)) {
      const key = props.active;
      const data = await request(`/operations/content/${key}`);
      contentVersion.value = data.version;
      contentConfigured.value = data.configured;
      if (data.value) {
        if (key === 'announcements') announcements.value = data.value.items || [];
        if (key === 'secretary') secretaryMessage.value = data.value.message || '';
        if (key === 'noble') {
          noble.tiers = data.value.tiers.map((tier: any) => ({
            condition: tier.condition,
            detail: tier.detail,
            privilege_ids: Array.isArray(tier.privilege_ids)
              ? tier.privilege_ids
              : Array.from({ length: tier.privilege_count || 0 }, (_, i) => i + 1),
          }));
          noble.privileges = data.value.privileges;
        }
      }
    }
  } catch (e) {
    handleError(e);
  } finally {
    loading.value = false;
  }
}

async function loadMoreMoments() {
  if (!momentCursor.value) return;
  loading.value = true;
  error.value = '';
  try {
    const data = await request('/operations/moments', {
      params: { before_id: momentCursor.value, review_status: momentReviewStatus.value },
    });
    moments.value.push(...(data.moments || []));
    momentCursor.value = data.next_before_id || '';
  } catch (e) {
    handleError(e);
  } finally {
    loading.value = false;
  }
}

async function loadMoreRecharges() {
  if (!rechargeCursor.value) return;
  loading.value = true;
  error.value = '';
  try {
    const data = await request('/operations/finance/recharges', {
      params: {
        ...(rechargeUser.value ? { user_id: rechargeUser.value } : {}),
        before_id: rechargeCursor.value,
      },
    });
    recharges.value.push(...(data.records || []));
    rechargeCursor.value = data.next_before_id || '';
  } catch (e) {
    handleError(e);
  } finally {
    loading.value = false;
  }
}

// 打开删除动态弹窗
function openRemoveMomentModal(row: any) {
  removingMoment.value = row;
  removeReason.value = '';
  error.value = '';
}

function closeRemoveMomentModal() {
  if (saving.value) return;
  removingMoment.value = null;
  removeReason.value = '';
}

// 确认删除动态
async function confirmRemoveMoment() {
  if (!removingMoment.value || !removeReason.value.trim()) return;
  const target = removingMoment.value;
  saving.value = true;
  error.value = '';
  try {
    await request(`/operations/moments/${target.id}/hide`, {
      method: 'POST',
      data: { reason: removeReason.value.trim(), request_id: crypto.randomUUID() },
    });
    target.visible = false;
    removingMoment.value = null;
    removeReason.value = '';
    notice.value = `动态 #${target.id} 已从应用中移除`;
  } catch (e) {
    handleError(e);
  } finally {
    saving.value = false;
  }
}

async function saveContent() {
  if (!reason.value.trim()) {
    error.value = '请填写修改原因';
    return;
  }
  const key = props.active;
  const value =
    key === 'announcements'
      ? { items: announcements.value }
      : key === 'secretary'
      ? { message: secretaryMessage.value }
      : {
          tiers: noble.tiers.map((tier) => ({
            ...tier,
            privilege_count: tier.privilege_ids.length,
          })),
          privileges: noble.privileges,
        };
  saving.value = true;
  error.value = '';
  notice.value = '';
  try {
    const data = await request(`/operations/content/${key}`, {
      method: 'PUT',
      data: {
        request_id: crypto.randomUUID(),
        expected_version: contentVersion.value,
        reason: reason.value.trim(),
        value,
      },
    });
    contentVersion.value = data.version;
    contentConfigured.value = true;
    reason.value = '';
    notice.value = '配置已保存成功，客户端刷新后生效';
  } catch (e) {
    handleError(e);
  } finally {
    saving.value = false;
  }
}

watch(
  () => [props.active, props.presetUserId],
  () => {
    momentDetail.value = null;
    removingMoment.value = null;
    if (props.presetUserId) {
      if (props.active === 'transactions') transactionUser.value = props.presetUserId;
      if (props.active === 'recharges') rechargeUser.value = props.presetUserId;
    }
    load();
  }
);

onMounted(() => {
  if (props.presetUserId) {
    if (props.active === 'transactions') transactionUser.value = props.presetUserId;
    if (props.active === 'recharges') rechargeUser.value = props.presetUserId;
  }
  load();
});
</script>

<style scoped>
.extended-admin {
  display: grid;
  gap: 16px;
  color: #303133;
  width: 100%;
  min-width: 0;
}

/* RuoYi 卡片容器 */
.ruoyi-card {
  background: #ffffff;
  border: 1px solid #ebeef5;
  border-radius: 4px;
  box-shadow: 0 1px 4px rgba(0, 21, 41, 0.04);
  padding: 16px 20px;
}
.search-card {
  padding: 14px 18px;
}
.filter-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 14px 18px;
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

/* 表单控件 */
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
  box-sizing: border-box;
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
.btn-danger {
  background: #f56c6c;
  border-color: #f56c6c;
  color: #fff;
}
.btn-danger:hover:not(:disabled) {
  background: #f78989;
  border-color: #f78989;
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

/* 状态切换按钮组 */
.radio-group {
  display: inline-flex;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  overflow: hidden;
}
.radio-btn {
  border: 0;
  border-right: 1px solid #dcdfe6;
  background: #fff;
  color: #606266;
  padding: 6px 14px;
  font-size: 13px;
  cursor: pointer;
}
.radio-btn:last-child {
  border-right: 0;
}
.radio-btn.active {
  background: #409eff;
  color: #fff;
}

/* 统计指标卡片 */
.stat-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 14px;
}
.stat-card {
  background: #fff;
  border: 1px solid #ebeef5;
  border-left: 4px solid #409eff;
  border-radius: 4px;
  padding: 16px 18px;
  box-shadow: 0 1px 4px rgba(0, 21, 41, 0.04);
}
.stat-card.accent-1 {
  border-left-color: #67c23a;
}
.stat-card.accent-2 {
  border-left-color: #e6a23c;
}
.stat-card.accent-3 {
  border-left-color: #f56c6c;
}
.stat-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  color: #909399;
  font-size: 12px;
}
.stat-unit {
  background: #f4f4f5;
  color: #606266;
  padding: 2px 6px;
  border-radius: 3px;
}
.stat-value {
  display: block;
  margin-top: 10px;
  font-size: 26px;
  font-weight: 700;
  color: #303133;
  font-variant-numeric: tabular-nums;
}

/* 表格工具栏与表格 */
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

/* 标签与行内按钮 */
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
.link-btn.is-primary:hover {
  color: #66b1ff;
  text-decoration: underline;
}
.link-btn.is-danger {
  color: #f56c6c;
}
.link-btn.is-danger:hover {
  color: #f78989;
  text-decoration: underline;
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
.empty-block {
  text-align: center;
  color: #909399;
  padding: 28px;
  border: 1px dashed #dcdfe6;
  border-radius: 4px;
  margin-bottom: 16px;
}
.ruoyi-hint {
  margin: 0;
  color: #909399;
  font-size: 12px;
  line-height: 1.6;
}

/* 动态内容单元格 */
.moment-cell {
  min-width: 260px;
  max-width: 460px;
}
.moment-text {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  margin: 0 0 6px;
  color: #303133;
  line-height: 1.6;
}

/* 编辑器与配置面板 */
.announcement-list {
  display: grid;
  gap: 16px;
  margin-bottom: 16px;
}
.editor-card {
  display: grid;
  gap: 12px;
  border: 1px solid #ebeef5;
  border-radius: 4px;
  padding: 16px;
  background: #fafafa;
}
.editor-card-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding-bottom: 10px;
  border-bottom: 1px solid #ebeef5;
}
.editor-card-title,
.editor-card-actions,
.tier-quick-btns {
  display: flex;
  align-items: center;
  gap: 10px;
}
.switch-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: #606266;
  cursor: pointer;
}
.form-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}
.form-grid-2 label,
.editor-card label,
.full-field {
  display: grid;
  gap: 6px;
  font-size: 13px;
  color: #606266;
}
.field-label {
  display: block;
  font-size: 13px;
  color: #606266;
  margin-bottom: 6px;
}
.required {
  color: #f56c6c;
  font-style: normal;
}
.cover-setting img {
  width: 280px;
  max-width: 100%;
  aspect-ratio: 3.2;
  object-fit: cover;
  border-radius: 4px;
  border: 1px solid #dcdfe6;
}
.cover-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px;
}
.cover-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
.cover-actions small {
  width: 100%;
  color: #909399;
  font-size: 12px;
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

/* 贵族配置网格 */
.form-section {
  display: grid;
  gap: 14px;
  margin-bottom: 16px;
}
.sub-heading {
  font-size: 15px;
  margin: 8px 0 0;
  color: #303133;
}
.tier-grid,
.perk-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.perk-options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 10px;
  margin: 0;
  padding: 10px 12px;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  background: #fff;
}
.perk-options legend {
  padding: 0 6px;
  font-size: 12px;
  color: #606266;
}
.perk-option {
  display: flex !important;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  cursor: pointer;
}

/* 底部保存工具条 */
.save-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 14px;
  padding-top: 14px;
  border-top: 1px solid #ebeef5;
}
.save-reason {
  flex: 1;
  min-width: 240px;
  display: grid;
  gap: 6px;
  font-size: 13px;
  color: #606266;
}

/* 提示框 */
.ruoyi-alert {
  display: flex;
  align-items: center;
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
.alert-text {
  flex: 1;
}
.alert-close {
  border: 0;
  background: transparent;
  color: inherit;
  font-size: 16px;
  cursor: pointer;
}

/* RuoYi 居中弹窗 */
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
  width: 520px;
  max-width: 100%;
  background: #fff;
  border-radius: 6px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.18);
  overflow: hidden;
}
.ruoyi-modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 15px 20px;
  border-bottom: 1px solid #ebeef5;
}
.ruoyi-modal-header h3 {
  margin: 0;
  font-size: 16px;
  color: #303133;
}
.modal-close {
  border: 0;
  background: transparent;
  font-size: 20px;
  color: #909399;
  cursor: pointer;
}
.ruoyi-modal-body {
  padding: 18px 20px;
  display: grid;
  gap: 14px;
}
.modal-info-box {
  background: #f8f8f9;
  border: 1px solid #ebeef5;
  border-radius: 4px;
  padding: 10px 12px;
  font-size: 13px;
  color: #606266;
}
.modal-info-box p {
  margin: 4px 0;
}
.modal-field {
  display: grid;
  gap: 8px;
  font-size: 13px;
  color: #606266;
}
.ruoyi-modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding-top: 8px;
  border-top: 1px solid #ebeef5;
}

@media (max-width: 1100px) {
  .tier-grid,
  .perk-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 720px) {
  .tier-grid,
  .perk-grid,
  .form-grid-2 {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
