<!--
  发布拾物（`/publish`，需求 §5.1.3、W01）。

  提交时序（A3 已裁定「先建单后传图」）：
  `POST /items`（不带 images，拿到 id）→ 逐张 `POST /items/:id/images` → `PATCH /items/:id` 回填 images。
  建单成功但传图失败时保留 itemId，只重试上传，不重复建单（否则会多出一条待审核单据）。

  涂抹确认按「每条发布勾一次」：图片区逐张涂抹，确认框在表单底部，勾选原文取自 PHOTO_MASK_CONFIRM。
-->
<template>
  <div class="page publish" data-page="publish">
    <header class="publish__head">
      <h1 class="publish__title">{{ MESSAGES.PUBLISH_TITLE }}</h1>
      <p class="publish__desc">{{ MESSAGES.PUBLISH_DESC }}</p>
    </header>

    <form class="publish__form" :inert="submitting" novalidate @submit.prevent="onSubmit">
      <ItemFormFields v-model="fields" :locked="createdId !== null">
        <section class="publish__images">
          <h2 class="publish__images-title">{{ MESSAGES.PUBLISH_SECTION_IMAGE }}</h2>
          <MaskEditorStep v-model="drafts" />
        </section>
      </ItemFormFields>

      <footer class="publish__foot">
        <label class="publish__confirm">
          <input
            v-model="confirmed"
            type="checkbox"
            class="publish__confirm-box"
            :disabled="!allMasked"
          />
          <span>{{ MESSAGES.PHOTO_MASK_CONFIRM }}</span>
        </label>
        <p class="publish__hint">{{ MESSAGES.PUBLISH_SUBMIT_HINT }}</p>
        <button type="submit" class="publish__submit" :disabled="submitting">
          {{ submitLabel }}
        </button>
      </footer>
    </form>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import ItemFormFields from '@/components/ItemFormFields.vue'
import MaskEditorStep from '@/pages/mask-editor/index.vue'
import type { ItemFormFields as ItemFields, PhotoDraft } from '@/api/types'
import { createItem, updateItem, uploadItemImage } from '@/api/items'
import { MY_ITEMS_ROUTE } from '@/constants/config'
import { MESSAGES, formatMaskConfirmRequired } from '@/constants/messages'
import { createEmptyItemFields, toCreatePayload, validateItemFields } from '@/utils/item-form'
import { toast } from '@/utils/toast'

const router = useRouter()

const fields = ref<ItemFields>(createEmptyItemFields())
const drafts = ref<PhotoDraft[]>([])
const confirmed = ref(false)
const submitting = ref(false)

/** 建单成功后记住 id：传图失败重试时只补图，不再建单 */
const createdId = ref<number | null>(null)
const uploadedUrls = new WeakMap<Blob, string>()
const uploadFailed = ref(false)

const allMasked = computed(
  () => drafts.value.length > 0 && drafts.value.every((draft) => draft.masked !== null),
)

const submitLabel = computed(() => {
  if (submitting.value) return MESSAGES.PUBLISH_SUBMITTING
  if (uploadFailed.value) return MESSAGES.PUBLISH_UPLOAD_RETRY
  return MESSAGES.PUBLISH_SUBMIT
})

// 换图/删图后原来勾过的确认不再成立，必须重新看一遍
watch(drafts, () => {
  confirmed.value = false
})

function validate(): string | null {
  const fieldError = validateItemFields(fields.value)
  if (fieldError) return fieldError
  if (!drafts.value.length) return MESSAGES.PUBLISH_IMAGE_REQUIRED
  if (!allMasked.value) return MESSAGES.PUBLISH_IMAGE_INCOMPLETE
  if (!confirmed.value) return formatMaskConfirmRequired()
  return null
}

// 仅回填本次选择的照片。重新涂抹会生成新 Blob，沿用同一草稿编号也要重新上传。
async function uploadPending(itemId: number): Promise<string[]> {
  const urls = new Set<string>()
  for (const { masked } of drafts.value) {
    if (!masked) continue
    let url = uploadedUrls.get(masked.blob)
    if (!url) {
      url = (await uploadItemImage(itemId, masked, true)).url
      uploadedUrls.set(masked.blob, url)
    }
    urls.add(url)
  }
  return [...urls]
}

async function onSubmit(): Promise<void> {
  if (submitting.value) return

  const error = validate()
  if (error) {
    toast.error(error)
    return
  }

  submitting.value = true
  try {
    let itemId = createdId.value
    if (itemId === null) {
      const created = await createItem(toCreatePayload(fields.value, true))
      itemId = created.id
      createdId.value = itemId
    }

    const urls = await uploadPending(itemId)
    // 图片挂在物品 id 上，建单时没有图可填，只能建单后把路径回填
    if (urls.length) {
      try {
        await updateItem(itemId, { images: urls })
      } catch (error) {
        // 临时图已过期时再次上传，后端按图片内容去重。
        for (const draft of drafts.value) {
          if (draft.masked) uploadedUrls.delete(draft.masked.blob)
        }
        throw error
      }
    }

    uploadFailed.value = false
    toast.success(MESSAGES.PUBLISH_SUCCESS)
    void router.push(MY_ITEMS_ROUTE)
  } catch {
    // 建单失败已由 request.ts 提示可读原因；能走到这里说明单据已存在、卡在传图
    if (createdId.value !== null) {
      uploadFailed.value = true
      toast.error(MESSAGES.PUBLISH_UPLOAD_FAILED)
    }
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.publish {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-md);
  max-width: 720px;
  margin: 0 auto;
}

.publish__title {
  margin: 0 0 var(--lf-spacing-xs);
  font-size: var(--lf-font-size-xl);
  line-height: 1.4;
}

.publish__desc {
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
  line-height: 1.6;
}

.publish__form {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-lg);
}

.publish__images {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-md);
  padding: var(--lf-spacing-lg);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
}

.publish__images-title {
  margin: 0;
  font-size: var(--lf-font-size-lg);
  line-height: 1.4;
}

.publish__foot {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lf-spacing-md);
  align-items: center;
  justify-content: space-between;
  padding: var(--lf-spacing-md) var(--lf-spacing-lg);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
}

.publish__confirm {
  display: flex;
  flex: 1;
  gap: var(--lf-spacing-sm);
  align-items: flex-start;
  min-width: 240px;
  font-size: var(--lf-font-size-sm);
  line-height: 1.5;
  cursor: pointer;
}

.publish__confirm-box {
  flex: none;
  width: 16px;
  height: 16px;
  margin-top: 2px;
  accent-color: var(--lf-color-primary);
  cursor: pointer;
}

.publish__hint {
  margin: 0;
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
}

.publish__submit {
  height: 40px;
  padding: 0 var(--lf-spacing-xl);
  border: 1px solid var(--lf-color-primary);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-primary);
  color: #fff;
  font-size: var(--lf-font-size-base);
}

.publish__submit:hover:not(:disabled) {
  border-color: var(--lf-color-primary-hover);
  background: var(--lf-color-primary-hover);
}

.publish__submit:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}
</style>
