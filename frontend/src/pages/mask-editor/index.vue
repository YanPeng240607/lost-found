<!--
  照片涂抹步骤视图（需求 §5.1.4）。

  02-naming §2 已裁定：本页无独立 URL、不注册路由，作为 `/publish` 流程内的步骤，
  由 `pages/publish/index.vue` 引用。
  这里只做「选图 → 涂抹 → 拿到处理后文件」，不建单、不上传：上传需要 itemId，属 LF-023。
-->
<template>
  <section class="mask-step" data-page="mask-editor">
    <input
      ref="fileInputRef"
      class="mask-step__input"
      type="file"
      accept="image/*"
      :aria-label="MESSAGES.MASK_PICK"
      @change="onFileChange"
    />

    <div v-if="!pickedFile" class="mask-step__pick">
      <button type="button" class="mask-step__pick-button" @click="fileInputRef?.click()">
        {{ MESSAGES.MASK_PICK }}
      </button>
      <p class="mask-step__hint">{{ MESSAGES.MASK_PICK_HINT }}</p>
    </div>

    <template v-else>
      <PhotoMaskEditor
        :file="pickedFile"
        :confirmed="confirmed"
        @update:confirmed="confirmed = $event"
        @masked="onMasked"
      />
      <div class="mask-step__bar">
        <button type="button" class="mask-step__link" @click="fileInputRef?.click()">
          {{ MESSAGES.MASK_REPLACE }}
        </button>
        <span class="mask-step__hint">{{ MESSAGES.MASK_CONFIRM_HINT }}</span>
      </div>
    </template>

    <figure v-if="maskedPhoto && resultUrl" class="mask-step__result">
      <figcaption class="mask-step__result-title">{{ MESSAGES.MASK_RESULT_TITLE }}</figcaption>
      <img class="mask-step__result-img" :src="resultUrl" :alt="MESSAGES.MASK_IMAGE_ALT" />
      <p class="mask-step__result-meta">
        {{ maskedPhoto.fileName }} · {{ formatFileSize(maskedPhoto.blob.size) }}
      </p>
    </figure>
  </section>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import PhotoMaskEditor from '@/components/PhotoMaskEditor.vue'
import type { MaskedPhoto } from '@/api/types'
import { MESSAGES } from '@/constants/messages'
import { toast } from '@/utils/toast'

const BYTES_PER_KB = 1024
const BYTES_PER_MB = BYTES_PER_KB * 1024

const fileInputRef = ref<HTMLInputElement | null>(null)
const pickedFile = ref<File | null>(null)
const confirmed = ref(false)
const maskedPhoto = ref<MaskedPhoto | null>(null)
const resultUrl = ref('')

function clearResult(): void {
  if (resultUrl.value) URL.revokeObjectURL(resultUrl.value)
  resultUrl.value = ''
  maskedPhoto.value = null
}

function onFileChange(event: Event): void {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  // 清空 value，同一张图再选一次也能触发 change
  input.value = ''
  if (!file) return

  if (!file.type.startsWith('image/')) {
    toast.error(MESSAGES.MASK_UNSUPPORTED_TYPE)
    return
  }

  pickedFile.value = file
  confirmed.value = false
  clearResult()
}

function onMasked(photo: MaskedPhoto): void {
  clearResult()
  maskedPhoto.value = photo
  resultUrl.value = URL.createObjectURL(photo.blob)
}

/** 仅本页展示用，跨页面复用再抽 utils（当前只有这一处需要） */
function formatFileSize(bytes: number): string {
  if (bytes < BYTES_PER_KB) return `${bytes} B`
  if (bytes < BYTES_PER_MB) return `${(bytes / BYTES_PER_KB).toFixed(0)} KB`
  return `${(bytes / BYTES_PER_MB).toFixed(1)} MB`
}

onBeforeUnmount(clearResult)
</script>

<style scoped>
.mask-step {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-md);
}

.mask-step__input {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.mask-step__pick {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-sm);
  align-items: center;
  justify-content: center;
  padding: var(--lf-spacing-xl);
  border: 1px dashed var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
}

.mask-step__pick-button {
  height: 40px;
  padding: 0 var(--lf-spacing-lg);
  border: 1px solid var(--lf-color-primary);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-primary);
  color: #fff;
}

.mask-step__pick-button:hover {
  border-color: var(--lf-color-primary-hover);
  background: var(--lf-color-primary-hover);
}

.mask-step__hint {
  margin: 0;
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
}

.mask-step__bar {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lf-spacing-sm);
  align-items: center;
  justify-content: space-between;
}

.mask-step__link {
  padding: 0;
  border: none;
  background: none;
  color: var(--lf-color-primary);
  font-size: var(--lf-font-size-sm);
}

.mask-step__link:hover {
  text-decoration: underline;
}

.mask-step__result {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-sm);
  margin: 0;
  padding: var(--lf-spacing-md);
  border: 1px solid var(--lf-color-success-border);
  border-radius: var(--lf-radius-md);
  background: var(--lf-color-surface);
}

.mask-step__result-title {
  color: var(--lf-color-success);
  font-size: var(--lf-font-size-sm);
}

.mask-step__result-img {
  max-width: 100%;
  max-height: 240px;
  object-fit: contain;
  align-self: flex-start;
  border-radius: var(--lf-radius-sm);
}

.mask-step__result-meta {
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}
</style>
