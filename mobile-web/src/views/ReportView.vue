<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ArrowLeft, Plus } from 'lucide-vue-next';
import { newUuidV4, PlatformHttpError } from '@/api/client';
import { platformApi } from '@/api/platform';
import { LocalOutbox } from '@/services/outbox';
import { useSessionStore } from '@/stores/session';

const route = useRoute();
const router = useRouter();
const session = useSessionStore();

// 与 Android QumiReportScreen 完全一致的两行三列举报分类
const categoryRows = [
  ['其他', '传播谣言', '盗用版权'],
  ['政治暴恐', '诈骗', '恶意骚扰'],
] as const;

const selectedCategory = ref<string>('其他');
const targetUserInput = ref('');
const hasPrefilledTarget = ref(false);
const content = ref('');
const evidenceReference = ref('');
const previewUrl = ref<string | null>(null);
const uploading = ref(false);
const busy = ref(false);
const errorText = ref<string | null>(null);
const fileInputRef = ref<HTMLInputElement | null>(null);

interface PendingReportCmd {
  path: string;
  body: Record<string, unknown>;
}

const pendingReport = ref<PendingReportCmd | null>(null);
let outbox: LocalOutbox<PendingReportCmd> | null = null;

const prefilledMomentId = computed(() => String(route.query.momentId || '').trim());

onMounted(() => {
  const qTarget = String(route.query.targetUserId || '').trim();
  if (/^\d+$/.test(qTarget)) {
    targetUserInput.value = qTarget;
    hasPrefilledTarget.value = true;
  }
  if (prefilledMomentId.value) {
    content.value = `动态编号 #${prefilledMomentId.value} 存在违规内容：`;
  }
  if (session.user?.id) {
    outbox = new LocalOutbox<PendingReportCmd>('report', session.user.id);
    pendingReport.value = outbox.load();
  }
});

onBeforeUnmount(() => {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value);
});

/** 上传举报证据图片 */
async function onPickImage(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file || !session.token) return;
  if (file.size > 8 * 1024 * 1024) {
    session.showToast('证据图片不能超过 8MB');
    return;
  }
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value);
  previewUrl.value = URL.createObjectURL(file);
  uploading.value = true;
  errorText.value = null;
  try {
    const res = await platformApi.uploadReportEvidence(session.token, file);
    evidenceReference.value = res.reference;
    session.showToast('图片证据已安全上传');
  } catch (err) {
    errorText.value = err instanceof Error ? err.message : '证据图片上传失败';
  } finally {
    uploading.value = false;
  }
}

/** 提交或重试待确认的举报单据（LocalOutbox 幂等防重） */
async function sendCommand(cmd: PendingReportCmd) {
  if (!session.token || busy.value) return;
  busy.value = true;
  errorText.value = null;
  try {
    await platformApi.businessRequest(session.token, cmd.path, 'POST', cmd.body);
    outbox?.clear();
    pendingReport.value = null;
    session.showToast('举报已提交，平台将核实你提供的内容');
    router.back();
  } catch (err) {
    if (err instanceof PlatformHttpError && err.statusCode >= 400 && err.statusCode < 500 && err.statusCode !== 429) {
      outbox?.clear();
      pendingReport.value = null;
      errorText.value = err.message || '举报内容未通过校验';
    } else {
      errorText.value = err instanceof Error ? `网络状态待确认：${err.message}` : '结果尚未确认，请使用原单号重试';
    }
  } finally {
    busy.value = false;
  }
}

/** 校验表单并提交举报 */
async function handleSubmit() {
  if (!session.token || !session.user) return;
  if (pendingReport.value) {
    await sendCommand(pendingReport.value);
    return;
  }
  const targetId = Number(targetUserInput.value.trim());
  if (!Number.isSafeInteger(targetId) || targetId <= 0) {
    errorText.value = '请填写有效的被举报用户数字 ID';
    return;
  }
  const trimmed = content.value.trim();
  if (!trimmed) {
    errorText.value = '详细说明举报内容';
    return;
  }

  if (!outbox) outbox = new LocalOutbox<PendingReportCmd>('report', session.user.id);
  const cmd: PendingReportCmd = {
    path: '/revenue/reports',
    body: {
      request_id: newUuidV4(),
      target_type: 'USER',
      target_id: targetId,
      content: `【${selectedCategory.value}】${trimmed}`,
      evidence_reference: evidenceReference.value.trim(),
    },
  };
  try {
    outbox.save(cmd);
    pendingReport.value = cmd;
    await sendCommand(cmd);
  } catch (err) {
    errorText.value = err instanceof Error ? err.message : '保存举报单据失败';
  }
}
</script>

<template>
  <div class="report-page">
    <div class="report-shell">
      <!-- 56px 白色顶部导航栏（对齐 QumiReportScreen.kt） -->
      <header class="report-header">
        <button type="button" class="back-btn qumi-press" :disabled="busy" aria-label="返回" @click="router.back()">
          <ArrowLeft :size="22" />
        </button>
        <h1>举报</h1>
        <span class="header-spacer" />
      </header>

      <main class="report-scroll">
        <!-- 举报类型 3x2 网格 -->
        <section class="field-block">
          <h2 class="field-title">举报类型</h2>
          <div class="cat-rows">
            <div v-for="(row, rIdx) in categoryRows" :key="rIdx" class="cat-row">
              <button
                v-for="label in row"
                :key="label"
                type="button"
                class="cat-chip qumi-press"
                :class="{ active: selectedCategory === label }"
                :disabled="busy || Boolean(pendingReport)"
                @click="selectedCategory = label"
              >
                {{ label }}
              </button>
            </div>
          </div>
        </section>

        <!-- 无 query 预填时保留数字 ID 输入，便于直接从链接进入举报 -->
        <section v-if="!hasPrefilledTarget" class="field-block">
          <label class="field-title" for="report-target">被举报用户 ID</label>
          <input
            id="report-target"
            v-model="targetUserInput"
            type="number"
            min="1"
            :disabled="busy || Boolean(pendingReport)"
            placeholder="输入对方的平台数字 ID"
            class="target-input"
          />
        </section>

        <!-- 150px 白色圆角 8px 举报内容文本域 -->
        <section class="field-block">
          <label class="field-title" for="report-content">举报内容</label>
          <textarea
            id="report-content"
            v-model="content"
            maxlength="900"
            :disabled="busy || Boolean(pendingReport)"
            placeholder="详细说明举报内容"
            class="report-textarea"
          />
        </section>

        <!-- 76px 白色圆角 8px 图片上传方块 -->
        <section class="field-block">
          <h2 class="field-title">图片</h2>
          <button
            type="button"
            class="upload-box qumi-press"
            :disabled="busy || uploading || Boolean(pendingReport)"
            aria-label="添加举报图片"
            @click="fileInputRef?.click()"
          >
            <img v-if="previewUrl" :src="previewUrl" alt="证据预览" class="evidence-thumb" />
            <span v-else-if="evidenceReference" class="uploaded-text">已添加<br />图片证据</span>
            <Plus v-else :size="24" class="plus-ic" />
          </button>
          <p v-if="uploading" class="upload-tip">正在上传图片证据…</p>
          <p v-else-if="evidenceReference" class="upload-tip">图片证据已安全上传</p>
          <input ref="fileInputRef" type="file" accept="image/*" class="hidden-file" @change="onPickImage" />
        </section>
      </main>

      <!-- 底部固定白色提交区 -->
      <footer class="report-footer">
        <p v-if="errorText" class="err-msg">{{ errorText }}</p>
        <p v-if="pendingReport" class="pending-msg">有申请待核实，将使用原单号确认结果。</p>
        <button
          type="button"
          class="submit-btn qumi-press"
          :disabled="busy || uploading"
          @click="handleSubmit"
        >
          {{ busy ? '提交中…' : pendingReport ? '核实原申请' : '提交' }}
        </button>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.report-page {
  min-height: 100dvh;
  background: var(--canvas);
  display: flex;
  justify-content: center;
}

.report-shell {
  width: 100%;
  max-width: 640px;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  background: var(--canvas);
}

.report-header {
  height: 56px;
  background: var(--surface);
  display: flex;
  align-items: center;
  padding: 0 4px;
  flex-shrink: 0;
}

.back-btn {
  width: 48px;
  height: 48px;
  background: transparent;
  color: var(--ink);
  display: grid;
  place-items: center;
}

.report-header h1 {
  flex: 1;
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--ink);
  text-align: center;
}

.header-spacer {
  width: 48px;
}

.report-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 24px 16px 32px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.field-block {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.field-title {
  margin: 0;
  font-size: 16px;
  font-weight: 400;
  color: var(--ink);
}

.cat-rows {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.cat-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.cat-chip {
  height: 42px;
  border-radius: 6px;
  background: var(--surface);
  color: var(--ink);
  font-size: 13px;
}

.cat-chip.active {
  background: var(--accent);
  color: #ffffff;
}

.target-input {
  height: 46px;
  border-radius: 8px;
  border: none;
  background: var(--surface);
  padding: 0 14px;
  font-size: 15px;
  color: var(--ink);
  outline: none;
}

.report-textarea {
  width: 100%;
  height: 150px;
  border-radius: 8px;
  border: none;
  background: var(--surface);
  padding: 14px;
  font-size: 15px;
  line-height: 22px;
  color: var(--ink);
  resize: none;
  outline: none;
}

.report-textarea::placeholder {
  color: var(--muted);
}

.upload-box {
  width: 76px;
  height: 76px;
  border-radius: 8px;
  background: var(--surface);
  display: grid;
  place-items: center;
  overflow: hidden;
  padding: 0;
}

.plus-ic {
  color: var(--muted);
}

.evidence-thumb {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.uploaded-text {
  font-size: 12px;
  line-height: 1.3;
  color: var(--accent);
  text-align: center;
}

.upload-tip {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}

.hidden-file {
  display: none;
}

.report-footer {
  background: var(--surface);
  padding: 12px 16px calc(12px + var(--safe-bottom));
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.err-msg {
  margin: 0;
  font-size: 13px;
  color: var(--live);
}

.pending-msg {
  margin: 0;
  font-size: 13px;
  color: var(--muted);
}

.submit-btn {
  width: 100%;
  height: 52px;
  border-radius: 8px;
  background: var(--accent);
  color: #ffffff;
  font-size: 16px;
  font-weight: 500;
}

.submit-btn:disabled {
  opacity: 0.5;
}
</style>
