<template>
  <Teleport to="body">
    <dialog ref="dialog" class="moment-review-dialog" aria-labelledby="moment-review-title" @cancel.prevent="close" @click="backdrop">
      <header><div><small>内容审核 · #{{ row.id }}</small><h2 id="moment-review-title">动态详情</h2></div><button type="button" class="close" aria-label="关闭详情" :disabled="saving" @click="close">×</button></header>
      <div class="detail-body">
        <div class="author"><strong>{{ row.username }}</strong><span>ID {{ row.user_id }} · {{ formatDate(row.created_at) }}</span><b :class="(row.review_status || 'APPROVED').toLowerCase()">{{ statusLabel(row.review_status || 'APPROVED') }}</b></div>
        <p class="full-content">{{ row.content || '这条内容没有文字说明' }}</p>
        <MomentMediaPreview v-if="row.media_kind" :key="row.id" :moment-id="String(row.id)" :kind="row.media_kind" large />
        <p v-if="row.review_reason" class="review-note">审核意见：{{ row.review_reason }}</p>
        <p v-if="!row.visible" class="review-note">该内容已删除。</p>
        <section v-if="row.visible" class="decision-form">
          <label for="review-reason">审核意见 <span>驳回时必填</span></label>
          <textarea id="review-reason" v-model="reason" maxlength="200" rows="3" :disabled="saving || !!pending" placeholder="请写明驳回原因，方便发布者了解问题" />
          <p v-if="error" class="error" role="alert">{{ error }}</p>
          <div class="actions">
            <template v-if="pending"><button :disabled="saving" @click="emit('close')">稍后核实</button><button :disabled="saving" class="approve" @click="submit(pending.decision)">{{ saving ? '正在核实…' : '重试并核实原审核结果' }}</button></template>
            <template v-else><button v-if="row.review_status !== 'REJECTED'" :disabled="saving || !reason.trim()" class="reject" @click="submit('REJECTED')">驳回</button><button v-if="row.review_status !== 'APPROVED'" :disabled="saving" class="approve" @click="submit('APPROVED')">{{ saving ? '提交中…' : '通过审核' }}</button></template>
          </div>
        </section>
        <section class="history"><h3>审核记录</h3><p v-if="historyError">{{ historyError }} <button @click="loadHistory">重试</button></p><p v-else-if="!history.length">{{ historyLoading ? '正在加载…' : '暂无审核记录' }}</p><div v-for="item in history" :key="item.id" class="history-item"><b>{{ statusLabel(item.decision) }}</b><span>管理员 {{ item.operator_id }} · {{ formatDate(item.created_at) }}</span><p>{{ item.reason }}</p></div></section>
      </div>
    </dialog>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue';
import axios from 'axios';
import MomentMediaPreview from './MomentMediaPreview.vue';
import { createRequestId } from '../../utils/request-id';
const props = defineProps<{ row: any }>();
const emit = defineEmits<{ (e: 'close'): void; (e: 'reviewed', value: any): void }>();
const dialog = ref<HTMLDialogElement>(), reason = ref(''), saving = ref(false), error = ref('');
const history = ref<any[]>([]), historyLoading = ref(false), historyError = ref('');
const pending = ref<any>(null);
const statusLabel = (status: string) => ({ PENDING: '待审核', APPROVED: '已通过', REJECTED: '已驳回' }[status] || status);
const formatDate = (date: string) => date ? new Date(date).toLocaleString('zh-CN') : '';
const headers = () => ({ Authorization: `Bearer ${sessionStorage.getItem('live_ops_token') || ''}` });
function close() { if (!saving.value && !pending.value) emit('close'); }
function backdrop(event: MouseEvent) { if (event.target === dialog.value) { const bounds = dialog.value!.getBoundingClientRect(); if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) close(); } }
async function loadHistory() {
  historyLoading.value = true; historyError.value = '';
  try { const response = await axios.get(`/backend/operations/moments/${props.row.id}/reviews`, { headers: headers(), timeout: 15000 }); if (response.data.code !== 200) throw new Error(response.data.message); history.value = response.data.data.actions; }
  catch { historyError.value = '审核记录加载失败'; } finally { historyLoading.value = false; }
}
async function submit(decision: string) {
  if (saving.value) return;
  if (!pending.value && decision === 'REJECTED' && !reason.value.trim()) { error.value = '请填写驳回原因'; return; }
  pending.value ||= { request_id: createRequestId(), expected_version: props.row.review_version || 0, decision, reason: reason.value.trim() };
  saving.value = true; error.value = '';
  try {
    const response = await axios.post(`/backend/operations/moments/${props.row.id}/review`, pending.value, { headers: headers(), timeout: 15000 });
    if (response.data.code !== 200) { pending.value = null; throw new Error(response.data.message || '审核失败'); }
    emit('reviewed', response.data.data); pending.value = null; reason.value = ''; await loadHistory();
  } catch (failure: any) {
    error.value = failure.response?.data?.message || failure.message || '结果未确认，请重试核实';
    if (failure.response?.status >= 400 && failure.response?.status < 500) pending.value = null;
  } finally { saving.value = false; }
}
onMounted(() => { dialog.value?.showModal(); loadHistory(); });
onBeforeUnmount(() => dialog.value?.close());
</script>

<style scoped>
.moment-review-dialog { box-sizing: border-box; width: 660px; max-width: calc(100vw - 24px); max-height: calc(100dvh - 36px); padding: 0; border: 1px solid #ebeef5; border-radius: 6px; color: #303133; background: #fff; box-shadow: 0 12px 32px rgba(0, 0, 0, 0.22); }
.moment-review-dialog::backdrop { background: rgba(0, 0, 0, 0.45); }
header { display: flex; align-items: center; justify-content: space-between; padding: 16px 20px; border-bottom: 1px solid #ebeef5; background: #f8f8f9; } header small { color: #909399; font-size: 12px; } h2 { margin: 4px 0 0; font-size: 17px; color: #303133; }.close { border: 0; background: transparent; border-radius: 4px; color: #909399; font-size: 22px; width: 32px; height: 32px; cursor: pointer; }.close:hover { color: #303133; background: #ebeef5; }
.detail-body { padding: 20px 24px; }.author { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }.author span { font-size: 12px; color: #909399; }.author b { margin-left: auto; font-size: 12px; border-radius: 3px; padding: 3px 9px; font-weight: 500; }.pending { color: #e6a23c; background: #fdf6ec; border: 1px solid #faecd8; }.approved { color: #67c23a; background: #f0f9eb; border: 1px solid #e1f3d8; }.rejected { color: #f56c6c; background: #fef0f0; border: 1px solid #fde2e2; }
.full-content { white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.75; font-size: 14px; margin: 16px 0; padding: 12px; background: #fafafa; border: 1px solid #ebeef5; border-radius: 4px; }.review-note { padding: 10px 12px; background: #fdf6ec; border: 1px solid #faecd8; border-radius: 4px; color: #e6a23c; font-size: 13px; }
.decision-form { border-top: 1px solid #ebeef5; margin-top: 18px; padding-top: 16px; }label { display: block; font-size: 13px; font-weight: 600; color: #606266; }label span { font-weight: 400; font-size: 12px; color: #909399; margin-left: 8px; }textarea { box-sizing: border-box; width: 100%; margin-top: 8px; border: 1px solid #dcdfe6; border-radius: 4px; padding: 10px 12px; resize: vertical; font: inherit; font-size: 13px; }textarea:focus { outline: none; border-color: #409eff; }.actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 14px; }button { cursor: pointer; }button:disabled { opacity: .55; cursor: not-allowed; }.actions button { padding: 8px 18px; border-radius: 4px; font: inherit; font-size: 13px; }.approve { background: #409eff; color: white; border: 1px solid #409eff; }.approve:hover:not(:disabled) { background: #66b1ff; border-color: #66b1ff; }.reject { background: #fef0f0; color: #f56c6c; border: 1px solid #fbc4c4; }.reject:hover:not(:disabled) { background: #f56c6c; color: #fff; border-color: #f56c6c; }.error { color: #f56c6c; font-size: 13px; }
.history { padding-top: 18px; color: #606266; font-size: 12px; }.history h3 { font-size: 14px; color: #303133; margin: 0 0 8px; }.history-item { padding: 10px 0; border-top: 1px solid #ebeef5; }.history-item span { margin-left: 10px; color: #909399; }.history-item p { margin: 6px 0 0; white-space: pre-wrap; overflow-wrap: anywhere; color: #606266; }
@media (max-width: 600px) { header, .detail-body { padding: 14px 16px; }.author b { margin-left: 0; } }
</style>
