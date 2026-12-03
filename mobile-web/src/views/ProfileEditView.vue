<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowLeft, CheckCircle2, ChevronRight, Info } from 'lucide-vue-next';
import { resolveApiMediaUrl } from '@/api/client';
import { platformApi } from '@/api/platform';
import UserAvatar from '@/components/UserAvatar.vue';
import { useSessionStore } from '@/stores/session';

const router = useRouter();
const session = useSessionStore();

const ageInput = ref('');
const gender = ref<'MALE' | 'FEMALE'>('MALE');
const region = ref('');
const saving = ref(false);

const coverInputRef = ref<HTMLInputElement | null>(null);
const uploadingCover = ref(false);
const coverPreview = ref<string | null>(null);

/** 从会话状态同步初始年龄、性别与地区代码 */
function syncFromStore() {
  if (session.profile) {
    ageInput.value = session.profile.age ? String(session.profile.age) : '';
    gender.value = session.profile.gender === 'FEMALE' ? 'FEMALE' : 'MALE';
    region.value = session.profile.region || '';
  }
}

/** 拉取服务端最新个人资料 */
async function loadProfile() {
  if (!session.token) return;
  try {
    session.profile = await platformApi.profile(session.token);
    syncFromStore();
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '资料加载失败');
  }
}

/** 保存年龄、性别及选填的 2 位大写地区代码（region_code） */
async function handleSave() {
  if (!session.token || saving.value) return;
  const age = Number(ageInput.value.trim());
  if (!Number.isInteger(age) || age < 1 || age > 120) {
    session.showToast('请输入 1 到 120 之间的整数年龄');
    return;
  }

  const cleanRegion = region.value.trim().toUpperCase();
  if (cleanRegion && !/^[A-Z]{2}$/.test(cleanRegion)) {
    session.showToast('地区代码需为 2 位字母，例如 CN、US');
    return;
  }

  saving.value = true;
  try {
    const updated = await platformApi.saveProfile(session.token, age, gender.value, cleanRegion);
    session.profile = updated;
    region.value = updated.region || cleanRegion;
    session.showToast('个人资料已保存');
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '保存资料失败');
  } finally {
    saving.value = false;
  }
}

function triggerCoverPick() {
  coverInputRef.value?.click();
}

/** 上传个人主页背景封面（限制 6MB 以内） */
async function handleCoverSelected(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file || !session.token) return;

  if (file.size > 6 * 1024 * 1024) {
    session.showToast('封面图片不能超过 6MB');
    return;
  }

  uploadingCover.value = true;
  try {
    const coverPath = await platformApi.uploadProfileCover(session.token, file);
    coverPreview.value = resolveApiMediaUrl(coverPath) || URL.createObjectURL(file);
    session.showToast('主页封面上传成功');
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '封面上传失败');
  } finally {
    uploadingCover.value = false;
  }
}

function goBack() {
  if (window.history.length > 1) router.back();
  else void router.replace('/mine');
}

onMounted(() => {
  syncFromStore();
  void loadProfile();
});
</script>

<template>
  <div class="profile-edit-page">
    <!-- 顶部 280dp 极光背景 -->
    <div class="aurora-top" />

    <!-- 透明 56dp 顶栏 -->
    <header class="transparent-header">
      <div class="qumi-container header-inner">
        <button type="button" class="back-btn qumi-press" aria-label="返回" @click="goBack">
          <ArrowLeft :size="20" />
        </button>
        <h1 class="header-title">个人资料</h1>
        <span class="header-spacer" />
      </div>
    </header>

    <main class="profile-body qumi-container">
      <!-- 半透明磨砂身份与主页背景卡片 -->
      <section class="frosted-identity-card">
        <div class="identity-top">
          <UserAvatar
            :avatar="session.user?.avatar"
            :name="session.user?.username || '用户'"
            :size="64"
          />
          <div class="id-meta">
            <span class="archive-tag">个人档案</span>
            <strong class="u-name">{{ session.user?.username || '现场用户' }}</strong>
            <span class="u-id">
              账号 ID {{ session.user?.publicId || session.user?.id || '--' }}
              <template v-if="region"> · 区域 {{ region }}</template>
            </span>
          </div>
        </div>

        <div class="card-divider" />

        <input
          ref="coverInputRef"
          type="file"
          accept="image/*"
          class="hidden-input"
          @change="handleCoverSelected"
        />

        <button
          type="button"
          class="cover-row qumi-press"
          :disabled="uploadingCover"
          @click="triggerCoverPick"
        >
          <div class="cover-texts">
            <strong>设置个人主页</strong>
            <span>{{ uploadingCover ? '正在上传封面图片…' : '更换喜欢的主页背景（6MB 内）' }}</span>
          </div>
          <div class="cover-right">
            <img
              :src="coverPreview || '/assets/qumi_profile_cover.png'"
              alt="主页封面预览"
              class="cover-thumb"
            />
            <ChevronRight :size="18" class="arrow" />
          </div>
        </button>
      </section>

      <!-- 基本资料白色卡片（对齐 Android QumiProfileEditScreen + 保留 regionCode） -->
      <section class="qumi-card basic-card">
        <h2 class="card-title">基本资料</h2>

        <div class="field-group">
          <label class="field-label" for="age-input">年龄</label>
          <div class="age-input-wrap">
            <input
              id="age-input"
              v-model="ageInput"
              type="number"
              inputmode="numeric"
              min="1"
              max="120"
              placeholder="请输入年龄"
              class="age-field"
            />
            <span class="age-suffix">岁</span>
          </div>
        </div>

        <div class="field-group">
          <label class="field-label">性别</label>
          <div class="gender-grid">
            <button
              type="button"
              class="gender-pill male qumi-press"
              :class="{ active: gender === 'MALE' }"
              @click="gender = 'MALE'"
            >
              <span class="g-symbol">♂</span>
              <span class="g-label">男</span>
              <CheckCircle2 v-if="gender === 'MALE'" :size="16" class="g-check" />
            </button>

            <button
              type="button"
              class="gender-pill female qumi-press"
              :class="{ active: gender === 'FEMALE' }"
              @click="gender = 'FEMALE'"
            >
              <span class="g-symbol">♀</span>
              <span class="g-label">女</span>
              <CheckCircle2 v-if="gender === 'FEMALE'" :size="16" class="g-check" />
            </button>
          </div>
        </div>

        <!-- 选填 2 位地区代码（region_code）输入与保存逻辑 -->
        <div class="field-group">
          <label class="field-label" for="region-input">
            地区代码（2 位字母，如 CN、US，选填）
          </label>
          <div class="age-input-wrap">
            <input
              id="region-input"
              v-model="region"
              type="text"
              maxlength="2"
              autocapitalize="characters"
              placeholder="例如：CN"
              class="age-field"
              @input="region = region.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2)"
            />
            <span class="age-suffix">ISO</span>
          </div>
        </div>

        <div class="hint-box">
          <Info :size="15" color="#7044D8" class="hint-icon" />
          <div>
            <strong>资料由本人填写，未经身份核验</strong>
            <span>年龄与性别将展示在个人主页，开播需年满 18 周岁</span>
          </div>
        </div>
      </section>

      <!-- 全宽胶囊渐变保存按钮 -->
      <button
        type="button"
        class="save-pill-btn qumi-press"
        :disabled="saving"
        @click="handleSave"
      >
        {{ saving ? '正在保存…' : '保存资料' }}
      </button>
    </main>
  </div>
</template>

<style scoped>
.profile-edit-page {
  min-height: 100dvh;
  background: #f6f7fb;
  position: relative;
  padding-bottom: calc(var(--safe-bottom) + 32px);
}

.aurora-top {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 280px;
  background: linear-gradient(180deg, #e3ddff 0%, #d7e9ff 52%, #f6f7fb 100%);
  pointer-events: none;
}

.transparent-header {
  position: sticky;
  top: 0;
  z-index: 20;
  padding-top: var(--safe-top);
}

.header-inner {
  height: 56px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 8px;
}

.back-btn {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--ink);
}

.header-title {
  margin: 0;
  font-size: 17px;
  font-weight: 600;
  color: var(--ink);
}

.header-spacer {
  width: 40px;
}

.profile-body {
  position: relative;
  z-index: 1;
  padding: 8px 16px 24px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.frosted-identity-card {
  border-radius: 24px;
  padding: 18px 16px;
  background: rgba(255, 255, 255, 0.86);
  backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.9);
  box-shadow: 0 10px 26px rgba(112, 68, 216, 0.06);
}

.identity-top {
  display: flex;
  align-items: center;
  gap: 14px;
}

.id-meta {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}

.archive-tag {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 11px;
  font-weight: 700;
}

.u-name {
  font-size: 21px;
  font-weight: 700;
  color: var(--ink);
}

.u-id {
  font-size: 12px;
  color: var(--muted);
}

.card-divider {
  height: 1px;
  background: var(--line);
  margin: 14px 0;
}

.hidden-input {
  display: none;
}

.cover-row {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  text-align: left;
}

.cover-texts {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.cover-texts strong {
  font-size: 14px;
  color: var(--ink);
}

.cover-texts span {
  font-size: 12px;
  color: var(--muted);
}

.cover-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.cover-thumb {
  width: 48px;
  height: 34px;
  border-radius: 8px;
  object-fit: cover;
  border: 1px solid var(--line);
}

.arrow {
  color: var(--subtle);
}

.basic-card {
  border-radius: 20px;
  padding: 18px 16px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.card-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--ink);
}

.field-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.field-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--ink-secondary);
}

.age-input-wrap {
  height: 46px;
  border-radius: 14px;
  background: #f7f8fc;
  border: 1px solid var(--line);
  padding: 0 14px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.age-field {
  flex: 1;
  border: none;
  background: transparent;
  outline: none;
  font-size: 15px;
  color: var(--ink);
}

.age-suffix {
  font-size: 13px;
  font-weight: 600;
  color: var(--muted);
}

.gender-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.gender-pill {
  height: 46px;
  border-radius: 14px;
  background: #f7f8fc;
  border: 1.5px solid transparent;
  padding: 0 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 14px;
  font-weight: 600;
  color: var(--ink-secondary);
  position: relative;
}

.gender-pill.male.active {
  background: rgba(65, 151, 243, 0.1);
  border-color: #4197f3;
  color: #4197f3;
}

.gender-pill.female.active {
  background: rgba(242, 120, 172, 0.12);
  border-color: #f278ac;
  color: #f278ac;
}

.g-symbol {
  font-size: 16px;
  font-weight: 700;
}

.g-check {
  margin-left: auto;
}

.hint-box {
  padding: 11px 12px;
  border-radius: 14px;
  background: #f7f8fc;
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.hint-icon {
  flex-shrink: 0;
  margin-top: 2px;
}

.hint-box div {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.hint-box strong {
  font-size: 12px;
  color: var(--ink-secondary);
}

.hint-box span {
  font-size: 11px;
  color: var(--muted);
}

.save-pill-btn {
  height: 50px;
  border-radius: 999px;
  background: linear-gradient(90deg, #9569f3 0%, #7044d8 100%);
  color: #ffffff;
  font-size: 15px;
  font-weight: 700;
  box-shadow: 0 8px 20px rgba(112, 68, 216, 0.25);
}
</style>
