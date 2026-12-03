<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { ArrowLeft, Image as ImageIcon, Play, Plus, Video, X } from 'lucide-vue-next';
import { platformApi } from '@/api/platform';
import ModalDialog from '@/components/ModalDialog.vue';
import { cacheMoment } from '@/stores/momentCache';
import { useSessionStore } from '@/stores/session';
import type { MomentPost } from '@/types/platform';

const props = withDefaults(
  defineProps<{
    open: boolean;
    defaultKind?: 'image' | 'video';
  }>(),
  {
    defaultKind: 'image',
  },
);

const emit = defineEmits<{
  dismiss: [];
  published: [post: MomentPost];
}>();

const session = useSessionStore();
const content = ref('');
const selectedKind = ref<'image' | 'video' | undefined>(undefined);
const selectedFile = ref<File | null>(null);
const previewUrl = ref<string | null>(null);
const publishing = ref(false);
const errorText = ref<string | null>(null);
const pickMenuOpen = ref(false);
const pendingPublishedPost = ref<MomentPost | null>(null);

const imageInputRef = ref<HTMLInputElement | null>(null);
const videoInputRef = ref<HTMLInputElement | null>(null);

const videoOnly = computed(() => props.defaultKind === 'video');
const titleText = computed(() => (videoOnly.value ? '发布视频' : '动态发布'));
const placeholderText = computed(() =>
  videoOnly.value ? '介绍一下你的视频～' : '分享生活中有趣的新鲜事儿～',
);

const canSubmit = computed(() => {
  if (publishing.value) return false;
  if (videoOnly.value) return Boolean(selectedFile.value);
  return content.value.trim().length > 0 || Boolean(selectedFile.value);
});

function clearMedia() {
  if (previewUrl.value) {
    URL.revokeObjectURL(previewUrl.value);
    previewUrl.value = null;
  }
  selectedFile.value = null;
  selectedKind.value = undefined;
}

watch(
  () => props.open,
  (val) => {
    if (!val) {
      clearMedia();
      content.value = '';
      errorText.value = null;
      pickMenuOpen.value = false;
      pendingPublishedPost.value = null;
    }
  },
);

onBeforeUnmount(() => {
  clearMedia();
});

function onClickAddTile() {
  if (publishing.value) return;
  if (videoOnly.value) {
    videoInputRef.value?.click();
  } else {
    pickMenuOpen.value = !pickMenuOpen.value;
  }
}

function onPickImage(event: Event) {
  pickMenuOpen.value = false;
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) {
    errorText.value = '图片不能超过 5MB';
    session.showToast('图片不能超过 5MB');
    return;
  }
  clearMedia();
  errorText.value = null;
  selectedKind.value = 'image';
  selectedFile.value = file;
  previewUrl.value = URL.createObjectURL(file);
}

function onPickVideo(event: Event) {
  pickMenuOpen.value = false;
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  if (file.size > 20 * 1024 * 1024) {
    errorText.value = '视频不能超过 20MB';
    session.showToast('视频不能超过 20MB');
    return;
  }
  clearMedia();
  errorText.value = null;
  selectedKind.value = 'video';
  selectedFile.value = file;
  previewUrl.value = URL.createObjectURL(file);
}

function finishAfterPending() {
  const post = pendingPublishedPost.value;
  pendingPublishedPost.value = null;
  if (post) {
    emit('published', post);
  }
  emit('dismiss');
}

async function handlePublish() {
  if (!session.token || !canSubmit.value) return;
  publishing.value = true;
  errorText.value = null;
  try {
    const post = await platformApi.publishMoment(session.token, {
      content: content.value.trim(),
      kind: selectedKind.value,
      file: selectedFile.value || undefined,
    });
    cacheMoment(post);
    if ((post.reviewStatus || '').toUpperCase() === 'PENDING') {
      pendingPublishedPost.value = post;
    } else {
      session.showToast('已发布');
      emit('published', post);
      emit('dismiss');
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : '发布失败（视频动态需先完成主播认证）';
    errorText.value = msg;
    session.showToast(msg);
  } finally {
    publishing.value = false;
  }
}
</script>

<template>
  <!-- 1:1 对齐 Android QumiMomentComposer.kt 全屏发布页 -->
  <Teleport to="body">
    <Transition name="composer-fade">
      <div v-if="open" class="composer-fullscreen" role="dialog" aria-modal="true">
        <header class="composer-topbar">
          <div class="topbar-inner">
            <button
              type="button"
              class="back-btn qumi-press"
              :disabled="publishing"
              aria-label="返回"
              @click="emit('dismiss')"
            >
              <ArrowLeft :size="26" />
            </button>

            <h2 class="topbar-title">{{ titleText }}</h2>

            <button
              type="button"
              class="submit-pill qumi-press"
              :disabled="!canSubmit"
              @click="handlePublish"
            >
              <span v-if="publishing" class="btn-spinner" />
              <span v-else>提交审核</span>
            </button>
          </div>
        </header>

        <div class="composer-main">
          <div class="editor-card">
            <textarea
              v-model="content"
              maxlength="500"
              :placeholder="placeholderText"
              :disabled="publishing"
              class="editor-textarea"
              @input="errorText = null"
            />

            <div class="media-tiles-row">
              <!-- 已选图片/视频 82x82 缩略框 -->
              <div v-if="previewUrl" class="media-tile preview">
                <img
                  v-if="selectedKind === 'image'"
                  :src="previewUrl"
                  alt="已选图片"
                  class="tile-media"
                />
                <video
                  v-else
                  :src="previewUrl"
                  muted
                  playsinline
                  preload="metadata"
                  class="tile-media"
                />
                <div v-if="selectedKind === 'video'" class="video-play-badge">
                  <Play :size="24" fill="#FFFFFF" color="#FFFFFF" />
                </div>
                <button
                  v-if="!publishing"
                  type="button"
                  class="tile-remove"
                  aria-label="移除媒体"
                  @click="clearMedia"
                >
                  <X :size="13" color="#FFFFFF" />
                </button>
              </div>

              <!-- 82x82 + 添加框与下拉菜单 -->
              <div class="add-tile-anchor">
                <button
                  type="button"
                  class="media-tile add-tile qumi-press"
                  :disabled="publishing"
                  aria-label="添加媒体"
                  @click="onClickAddTile"
                >
                  <Plus :size="30" color="#C4C7CE" />
                </button>

                <div v-if="pickMenuOpen && !videoOnly" class="pick-dropdown">
                  <button
                    type="button"
                    class="dropdown-item"
                    @click="imageInputRef?.click()"
                  >
                    <ImageIcon :size="16" />
                    <span>选择图片</span>
                  </button>
                  <button
                    type="button"
                    class="dropdown-item"
                    @click="videoInputRef?.click()"
                  >
                    <Video :size="16" />
                    <span>选择视频</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <p class="audit-hint">内容审核通过后展示</p>
          <p v-if="errorText" class="composer-error">{{ errorText }}</p>
        </div>

        <input
          ref="imageInputRef"
          type="file"
          accept="image/*"
          class="hidden-file"
          @change="onPickImage"
        />
        <input
          ref="videoInputRef"
          type="file"
          accept="video/*"
          class="hidden-file"
          @change="onPickVideo"
        />

        <!-- 审核中确认弹窗（对齐 QumiMomentComposer.kt:177） -->
        <ModalDialog
          :open="pendingPublishedPost !== null"
          title="已提交，等待审核"
          message="内容将在审核通过后展示。"
          confirm-label="知道了"
          @confirm="finishAfterPending"
          @dismiss="finishAfterPending"
        />
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.composer-fullscreen {
  position: fixed;
  inset: 0;
  z-index: 950;
  background: #f2f3f5;
  display: flex;
  flex-direction: column;
}

.composer-topbar {
  background: #ffffff;
  padding-top: var(--safe-top);
  flex-shrink: 0;
}

.topbar-inner {
  width: 100%;
  max-width: 760px;
  height: 62px;
  margin: 0 auto;
  padding: 0 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  position: relative;
}

.back-btn {
  width: 36px;
  height: 36px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #1d2129;
  margin-left: -4px;
}

.topbar-title {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  margin: 0;
  font-size: 19px;
  font-weight: 500;
  color: #1d2129;
}

.submit-pill {
  border-radius: 7px;
  background: var(--accent);
  color: #ffffff;
  padding: 7px 14px;
  font-size: 13px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 76px;
}

.submit-pill:disabled {
  background: rgba(112, 68, 216, 0.35);
}

.btn-spinner {
  width: 14px;
  height: 14px;
  border: 2px solid rgba(255, 255, 255, 0.35);
  border-top-color: #ffffff;
  border-radius: 50%;
  animation: composer-spin 0.75s linear infinite;
}

@keyframes composer-spin {
  to {
    transform: rotate(360deg);
  }
}

.composer-main {
  width: 100%;
  max-width: 560px;
  margin: 0 auto;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
}

.editor-card {
  background: #ffffff;
  border-radius: 5px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.editor-textarea {
  width: 100%;
  min-height: 140px;
  border: none;
  outline: none;
  resize: none;
  background: transparent;
  font-size: 16px;
  line-height: 22px;
  color: #1d2129;
}

.editor-textarea::placeholder {
  color: #b9bec7;
}

.media-tiles-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.media-tile {
  width: 82px;
  height: 82px;
  border-radius: 5px;
  position: relative;
  overflow: hidden;
  flex-shrink: 0;
}

.media-tile.preview {
  background: #1a1c20;
}

.tile-media {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.video-play-badge {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.25);
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}

.tile-remove {
  position: absolute;
  top: 4px;
  right: 4px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.6);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.add-tile-anchor {
  position: relative;
}

.add-tile {
  background: #f5f6f8;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.pick-dropdown {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 20;
  min-width: 136px;
  background: #ffffff;
  border: 1px solid var(--card-border);
  border-radius: 10px;
  box-shadow: 0 10px 26px rgba(23, 26, 32, 0.14);
  padding: 4px;
  display: flex;
  flex-direction: column;
}

.dropdown-item {
  height: 38px;
  padding: 0 12px;
  border-radius: 7px;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--ink);
}

.dropdown-item:hover,
.dropdown-item:active {
  background: var(--canvas);
}

.audit-hint {
  margin: 10px 0 0;
  padding-left: 4px;
  font-size: 12px;
  color: var(--subtle);
}

.composer-error {
  margin: 8px 0 0;
  padding-left: 4px;
  font-size: 13px;
  color: var(--live);
}

.hidden-file {
  display: none;
}

.composer-fade-enter-active,
.composer-fade-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.composer-fade-enter-from,
.composer-fade-leave-to {
  opacity: 0;
  transform: translateY(12px);
}
</style>
