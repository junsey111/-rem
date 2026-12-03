<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { BadgeCheck } from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import ScreenHeader from '@/components/ScreenHeader.vue';
import { useSessionStore } from '@/stores/session';
import type { PlatformQualificationInfo } from '@/types/platform';

const router = useRouter();
const session = useSessionStore();

const loading = ref(true);
const info = ref<PlatformQualificationInfo | null>(null);

const rows: {
  key: keyof NonNullable<PlatformQualificationInfo['qualification']>;
  label: string;
}[] = [
  { key: 'platform_name', label: '平台名称' },
  { key: 'subject_name', label: '运营主体名称' },
  { key: 'registration_number', label: '登记注册号/统一社会信用代码' },
  { key: 'icp_record', label: 'ICP 备案号' },
  { key: 'network_culture_license', label: '网络文化经营许可证' },
  { key: 'live_service_license', label: '营业性演出/直播资质许可' },
  { key: 'office_address', label: '办公地址' },
  { key: 'contact_email', label: '合规联系邮箱' },
];

/** 读取平台资质公示配置 */
async function loadData() {
  loading.value = true;
  try {
    info.value = await platformApi.qualification();
  } catch (err) {
    session.showToast(err instanceof Error ? err.message : '资质公示加载失败');
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void loadData();
});
</script>

<template>
  <div class="qual-page">
    <ScreenHeader
      title="平台资质"
      show-refresh
      :loading="loading"
      @back="router.back()"
      @refresh="loadData"
    />

    <main class="qumi-container qual-body">
      <div v-if="loading && !info" class="qumi-card empty-card">正在读取平台资质信息…</div>

      <section v-else-if="!info?.configured || !info.qualification" class="qumi-card empty-card">
        <div class="badge-circle">
          <BadgeCheck :size="28" color="#7044D8" />
        </div>
        <h2>资质信息尚未配置</h2>
        <p>平台主体与许可证资料需要运营方提供并核验后展示。</p>
      </section>

      <section v-else class="qumi-card detail-card">
        <div class="card-head">
          <BadgeCheck :size="20" color="#7044D8" />
          <strong>官方合规资质公示</strong>
        </div>
        <div v-for="r in rows" :key="r.key" class="detail-row">
          <span>{{ r.label }}</span>
          <strong>{{ info.qualification[r.key] || '待补充' }}</strong>
        </div>
      </section>
    </main>
  </div>
</template>

<style scoped>
.qual-page {
  min-height: 100dvh;
  background: var(--canvas);
}

.qual-body {
  padding: 16px;
}

.empty-card {
  border-radius: 18px;
  padding: 40px 20px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.badge-circle {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background: var(--accent-soft);
  display: flex;
  align-items: center;
  justify-content: center;
}

.empty-card h2 {
  margin: 4px 0 0;
  font-size: 17px;
  color: var(--ink);
}

.empty-card p {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--muted);
}

.detail-card {
  border-radius: 18px;
  padding: 16px;
}

.card-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}

.detail-row {
  padding: 11px 0;
  border-bottom: 1px solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.detail-row:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.detail-row span {
  font-size: 12px;
  color: var(--muted);
}

.detail-row strong {
  font-size: 14px;
  color: var(--ink);
  word-break: break-word;
}
</style>
