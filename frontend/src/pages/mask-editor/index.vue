<!--
  照片涂抹步骤视图（需求 §5.1.3、§5.1.4）。

  02-naming §2 已裁定：本页无独立 URL、不注册路由，作为 `/publish` 与 `/items/:id/edit`
  流程内的步骤视图。本步骤只负责「选图 → 逐张涂抹 → 得到处理后文件」，
  建单、上传、回填路径由宿主页面负责（上传需要 itemId）。

  多图口径：
  · 最多 UPLOAD_MAX_COUNT 张，原图只留内存（File 引用），不转 base64、不写 localStorage；
  · 每张都要过一遍画布；确认勾选由宿主表单统一做一次（PhotoMaskEditor 传 show-confirm=false）；
  · 「重新涂抹」用原图重开画布，替换该张的处理结果，不新增一张。
-->
<template>
  <section class="mask-step" data-page="mask-editor">
    <input
      ref="fileInputRef"
      class="mask-step__input"
      type="file"
      accept="image/*"
      multiple
      :aria-label="MESSAGES.PUBLISH_IMAGE_ADD"
      @change="onFileChange"
    />

    <div class="mask-step__bar">
      <button
        type="button"
        class="mask-step__pick-button"
        :disabled="drafts.length >= maxCount"
        @click="fileInputRef?.click()"
      >
        {{ MESSAGES.PUBLISH_IMAGE_ADD }}
      </button>
      <span class="mask-step__hint">
        {{ MESSAGES.PUBLISH_IMAGE_TIP }} · {{ formatImageLimit(maxCount) }}
      </span>
    </div>

    <ul v-if="drafts.length" class="mask-step__list">
      <li v-for="draft in drafts" :key="draft.id" class="mask-step__item">
        <img class="mask-step__thumb" :src="previewOf(draft)" :alt="MESSAGES.MASK_IMAGE_ALT" />
        <div class="mask-step__meta">
          <span class="mask-step__state" :class="{ 'mask-step__state--done': draft.masked }">
            {{ draft.masked ? MESSAGES.PUBLISH_IMAGE_MASKED : MESSAGES.PUBLISH_IMAGE_PENDING }}
          </span>
          <span class="mask-step__file">{{ draft.masked?.fileName ?? draft.original.name }}</span>
        </div>
        <div class="mask-step__actions">
          <button type="button" class="mask-step__link" @click="startEdit(draft.id)">
            {{ draft.masked ? MESSAGES.PUBLISH_IMAGE_REMASK : MESSAGES.PUBLISH_IMAGE_MASK }}
          </button>
          <button type="button" class="mask-step__link mask-step__link--danger" @click="remove(draft.id)">
            {{ MESSAGES.PUBLISH_IMAGE_DELETE }}
          </button>
        </div>
      </li>
    </ul>

    <p v-else class="mask-step__empty">{{ MESSAGES.MASK_PICK_HINT }}</p>

    <PhotoMaskEditor
      v-if="editingDraft"
      :key="editingDraft.id"
      :file="editingDraft.original"
      :show-confirm="false"
      @masked="onMasked"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import PhotoMaskEditor from '@/components/PhotoMaskEditor.vue'
import type { MaskedPhoto, PhotoDraft } from '@/api/types'
import { UPLOAD_MAX_COUNT } from '@/constants/config'
import { MESSAGES, formatImageLimit } from '@/constants/messages'
import { toast } from '@/utils/toast'

const props = withDefaults(
  defineProps<{
    /** 宿主表单持有的草稿列表；本步骤只改草稿，不碰网络 */
    modelValue: PhotoDraft[]
    maxCount?: number
  }>(),
  { maxCount: UPLOAD_MAX_COUNT },
)

const emit = defineEmits<{
  'update:modelValue': [value: PhotoDraft[]]
}>()

const fileInputRef = ref<HTMLInputElement | null>(null)
const editingId = ref<string | null>(null)
/** 缩略图 ObjectURL，按「草稿 id + 是否已处理」缓存，卸载统一 revoke */
const previews = shallowRef<Record<string, string>>({})

const drafts = computed(() => props.modelValue)
const editingDraft = computed(
  () => drafts.value.find((draft) => draft.id === editingId.value) ?? null,
)

function draftKey(draft: PhotoDraft): string {
  return `${draft.id}:${draft.masked ? 'masked' : 'original'}`
}

function previewOf(draft: PhotoDraft): string {
  return previews.value[draftKey(draft)] ?? ''
}

function createDraftId(): string {
  return `draft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function update(next: PhotoDraft[]): void {
  emit('update:modelValue', next)
}

function onFileChange(event: Event): void {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  // 清空 value，同一张图再选一次也能触发 change
  input.value = ''
  if (!files.length) return

  const images = files.filter((file) => file.type.startsWith('image/'))
  if (images.length !== files.length) toast.error(MESSAGES.MASK_UNSUPPORTED_TYPE)

  const room = Math.max(0, props.maxCount - drafts.value.length)
  if (images.length > room) toast.error(formatImageLimit(props.maxCount))
  const accepted = images.slice(0, room)
  if (!accepted.length) return

  const added: PhotoDraft[] = accepted.map((file) => ({
    id: createDraftId(),
    original: file,
    masked: null,
  }))
  update([...drafts.value, ...added])
  // 新加的图直接进涂抹，避免用户还要再点一次
  editingId.value = added[0]?.id ?? null
}

function startEdit(id: string): void {
  const draft = drafts.value.find((candidate) => candidate.id === id)
  if (!draft) return
  // 重新涂抹：先清掉旧结果，画布会用原图重开
  if (draft.masked) {
    update(drafts.value.map((item) => (item.id === id ? { ...item, masked: null } : item)))
  }
  editingId.value = id
}

function remove(id: string): void {
  if (editingId.value === id) editingId.value = null
  update(drafts.value.filter((draft) => draft.id !== id))
}

function onMasked(photo: MaskedPhoto): void {
  const id = editingId.value
  if (!id) return
  update(drafts.value.map((draft) => (draft.id === id ? { ...draft, masked: photo } : draft)))
  editingId.value = null
}

watch(
  drafts,
  (list) => {
    const next: Record<string, string> = {}
    for (const draft of list) {
      const key = draftKey(draft)
      next[key] =
        previews.value[key] ??
        URL.createObjectURL(draft.masked ? draft.masked.blob : draft.original)
    }
    for (const [key, url] of Object.entries(previews.value)) {
      if (!(key in next)) URL.revokeObjectURL(url)
    }
    previews.value = next
  },
  { immediate: true, deep: true },
)

onBeforeUnmount(() => {
  for (const url of Object.values(previews.value)) URL.revokeObjectURL(url)
  previews.value = {}
})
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

.mask-step__bar {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lf-spacing-sm);
  align-items: center;
}

.mask-step__pick-button {
  height: 40px;
  padding: 0 var(--lf-spacing-lg);
  border: 1px solid var(--lf-color-primary);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-primary);
  color: #fff;
}

.mask-step__pick-button:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.mask-step__pick-button:hover:not(:disabled) {
  border-color: var(--lf-color-primary-hover);
  background: var(--lf-color-primary-hover);
}

.mask-step__hint {
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
}

.mask-step__empty {
  margin: 0;
  padding: var(--lf-spacing-lg);
  border: 1px dashed var(--lf-color-border);
  border-radius: var(--lf-radius-md);
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
  text-align: center;
}

.mask-step__list {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-sm);
  margin: 0;
  padding: 0;
  list-style: none;
}

.mask-step__item {
  display: flex;
  gap: var(--lf-spacing-md);
  align-items: center;
  padding: var(--lf-spacing-sm);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-md);
  background: var(--lf-color-surface);
}

.mask-step__thumb {
  flex: none;
  width: 64px;
  height: 64px;
  object-fit: cover;
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-bg);
}

.mask-step__meta {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.mask-step__state {
  align-self: flex-start;
  padding: 0 var(--lf-spacing-xs);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-bg);
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.mask-step__state--done {
  color: var(--lf-color-success);
}

.mask-step__file {
  overflow: hidden;
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mask-step__actions {
  display: flex;
  flex: none;
  gap: var(--lf-spacing-sm);
}

.mask-step__link {
  padding: 0;
  border: none;
  background: none;
  color: var(--lf-color-primary);
  font-size: var(--lf-font-size-sm);
}

.mask-step__link--danger {
  color: var(--lf-color-danger);
}

.mask-step__link:hover {
  text-decoration: underline;
}
</style>
