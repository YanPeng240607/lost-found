<!--
  退回后修改发布（`/items/:id/edit`，需求 §5.1.3、V01）。

  只有 `SENT_BACK` 可编辑文字。`PENDING_AUDIT` 且未回填处理图时，允许继续传图。
  流转：`PATCH /items/:id` 保存 → `POST /items/:id/resubmit` 重新提交，回到待审核。

  涂抹确认口径：只是改文字不要求重新勾选；本次有新增/替换图片才要求重新勾选，
  因为换了图就意味着新的图上可能带姓名、学号、电话。
-->
<template>
  <div class="page item-edit" data-page="item-edit">
    <section v-if="loadState === 'loading'" class="item-edit__state" aria-busy="true">
      <p class="item-edit__state-desc">{{ MESSAGES.DETAIL_LOADING }}</p>
    </section>

    <section v-else-if="loadState === 'error'" class="item-edit__state">
      <h1 class="item-edit__title">{{ MESSAGES.EDIT_TITLE }}</h1>
      <p class="item-edit__state-desc">{{ loadError }}</p>
      <div class="item-edit__state-actions">
        <button type="button" class="item-edit__ghost" @click="load">{{ MESSAGES.HALL_RETRY }}</button>
        <RouterLink class="item-edit__link" :to="HALL_ROUTE">{{ MESSAGES.DETAIL_BACK }}</RouterLink>
      </div>
    </section>

    <section v-else-if="!isSentBack && !resumePhotos" class="item-edit__state">
      <h1 class="item-edit__title">{{ MESSAGES.EDIT_TITLE }}</h1>
      <p class="item-edit__state-desc">{{ MESSAGES.EDIT_NOT_ALLOWED }}</p>
      <RouterLink class="item-edit__link" :to="detailRoute">{{ MESSAGES.EDIT_BACK_DETAIL }}</RouterLink>
    </section>

    <template v-else>
      <header class="item-edit__head">
        <h1 class="item-edit__title">{{ resumePhotos ? MESSAGES.PUBLISH_RESUME : MESSAGES.EDIT_TITLE }}</h1>
        <p v-if="resumePhotos" class="item-edit__hint">{{ MESSAGES.PUBLISH_RESUME_TIP }}</p>
      </header>

      <aside v-if="sendBackReason" class="item-edit__banner" role="status">
        <p class="item-edit__banner-label">{{ MESSAGES.DETAIL_SENT_BACK_REASON }}</p>
        <p class="item-edit__banner-text">{{ sendBackReason }}</p>
      </aside>

      <form class="item-edit__form" :inert="busy" novalidate @submit.prevent="save(resumePhotos)">
        <ItemFormFields v-model="fields" :locked="resumePhotos">
          <section class="item-edit__images">
            <h2 class="item-edit__images-title">{{ MESSAGES.PUBLISH_SECTION_IMAGE }}</h2>
            <p class="item-edit__hint">{{ MESSAGES.EDIT_IMAGE_TIP }}</p>

            <ul v-if="keptImages.length" class="item-edit__uploaded">
              <li v-for="url in keptImages" :key="url" class="item-edit__uploaded-item">
                <img class="item-edit__thumb" v-item-image="url" :alt="MESSAGES.MASK_IMAGE_ALT" />
                <button type="button" class="item-edit__link item-edit__link--danger" @click="removeImage(url)">
                  {{ MESSAGES.PUBLISH_IMAGE_DELETE }}
                </button>
              </li>
            </ul>
            <p v-else class="item-edit__hint">{{ MESSAGES.EDIT_EXISTING_IMAGE }}：{{ MESSAGES.DETAIL_NO_IMAGE }}</p>

            <MaskEditorStep v-model="newDrafts" :max-count="remainingSlots" />
          </section>
        </ItemFormFields>

        <footer class="item-edit__foot">
          <label v-if="requiresConfirm" class="item-edit__confirm">
            <input v-model="confirmed" type="checkbox" class="item-edit__confirm-box" />
            <span>{{ MESSAGES.PHOTO_MASK_CONFIRM }}</span>
          </label>
          <p v-else class="item-edit__hint">{{ MESSAGES.EDIT_IMAGE_TIP }}</p>

          <div class="item-edit__actions">
            <button v-if="!resumePhotos" type="submit" class="item-edit__ghost" :disabled="busy">
              {{ busy ? MESSAGES.EDIT_SAVING : MESSAGES.EDIT_SAVE }}
            </button>
            <button type="button" class="item-edit__submit" :disabled="busy" @click="save(true)">
              {{ busy ? MESSAGES.EDIT_SAVING : resumePhotos ? MESSAGES.PUBLISH_SUBMIT : MESSAGES.EDIT_RESUBMIT }}
            </button>
          </div>
        </footer>
      </form>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import ItemFormFields from '@/components/ItemFormFields.vue'
import MaskEditorStep from '@/pages/mask-editor/index.vue'
import type { ItemDetail, ItemFormFields as ItemFields, PhotoDraft, UpdateItemPayload } from '@/api/types'
import { fetchItemDetail, resubmitItem, updateItem, uploadItemImage } from '@/api/items'
import { HALL_ROUTE, MY_ITEMS_ROUTE, UPLOAD_MAX_COUNT } from '@/constants/config'
import { ErrorCode } from '@/constants/error-code'
import { MESSAGES } from '@/constants/messages'
import { ItemStatus } from '@/constants/status'
import { createEmptyItemFields, splitPickupPlace, validateItemFields, buildPickupPlace } from '@/utils/item-form'
import { ApiError } from '@/utils/request'
import { toast } from '@/utils/toast'

const route = useRoute()
const router = useRouter()

const itemId = computed(() => String(route.params.id ?? ''))
const detailRoute = computed(() => `/items/${itemId.value}`)

const loadState = ref<'loading' | 'ready' | 'error'>('loading')
const loadError = ref<string>(MESSAGES.DETAIL_LOAD_FAILED)
const detail = ref<ItemDetail | null>(null)
const fields = ref<ItemFields>(createEmptyItemFields())
/** 已上传且本次保留的图片；删掉的会被移除，提交时回填剩余路径 */
const keptImages = ref<string[]>([])
const newDrafts = ref<PhotoDraft[]>([])
const confirmed = ref(false)
const busy = ref(false)
const pickupPlace = computed(() => {
  const saved = detail.value
  const edited = fields.value
  if (saved) {
    const place = splitPickupPlace(saved.pickupPlace, saved.locationCode)
    if (place.locationCode === edited.locationCode && place.detailText === edited.pickupPlace.trim()) {
      return saved.pickupPlace
    }
  }
  return buildPickupPlace(edited.locationCode, edited.pickupPlace)
})

const isSentBack = computed(() => detail.value?.itemStatus === ItemStatus.SENT_BACK)
// 若上次建单后中断，仅补交图片。原单未回填前不在管理员审核列表中。
const resumePhotos = computed(() =>
  detail.value?.itemStatus === ItemStatus.PENDING_AUDIT &&
  !!detail.value.hiddenFeature && !detail.value.coverImageUrl && !detail.value.images?.length,
)
watch(newDrafts, () => { confirmed.value = false })
const sendBackReason = computed(() => detail.value?.sendBackReason ?? '')
/** 已有图占名额，新增图不能超过总上限 */
const remainingSlots = computed(() => Math.max(0, UPLOAD_MAX_COUNT - keptImages.value.length))
/** 只有换了图才需要重新勾选涂抹确认 */
const requiresConfirm = computed(() => newDrafts.value.length > 0)

async function load(): Promise<void> {
  loadState.value = 'loading'
  try {
    const item = await fetchItemDetail(itemId.value, 'publisher', { silent: true })
    detail.value = item
    const place = splitPickupPlace(item.pickupPlace, item.locationCode)
    fields.value = {
      title: item.title,
      category: item.category,
      pickupPlace: place.detailText,
      locationCode: place.locationCode,
      pickupDate: item.pickupDate,
      description: item.description,
      hiddenFeature: item.hiddenFeature ?? '',
    }
    keptImages.value = item.images ?? (item.coverImageUrl ? [item.coverImageUrl] : [])
    loadState.value = 'ready'
  } catch (error) {
    loadError.value =
      error instanceof ApiError && error.message
        ? error.message
        : error instanceof ApiError && error.code === ErrorCode.NOT_FOUND
          ? MESSAGES.DETAIL_NOT_FOUND
          : MESSAGES.DETAIL_LOAD_FAILED
    loadState.value = 'error'
  }
}

function removeImage(url: string): void {
  keptImages.value = keptImages.value.filter((candidate) => candidate !== url)
}

function validate(): string | null {
  const fieldError = validateItemFields(fields.value, pickupPlace.value)
  if (fieldError) return fieldError
  if (!keptImages.value.length && !newDrafts.value.length) return MESSAGES.PUBLISH_IMAGE_REQUIRED
  if (newDrafts.value.some((draft) => !draft.masked)) return MESSAGES.PUBLISH_IMAGE_INCOMPLETE
  if (requiresConfirm.value && !confirmed.value) return MESSAGES.EDIT_RECHECK_REQUIRED
  return null
}

async function save(resubmit: boolean): Promise<void> {
  if (busy.value || !detail.value) return

  const error = validate()
  if (error) {
    toast.error(error)
    return
  }

  busy.value = true
  try {
    const id = detail.value.id
    const images = [...keptImages.value]
    for (const draft of newDrafts.value) {
      if (!draft.masked) continue
      const { url } = await uploadItemImage(id, draft.masked, true)
      if (!images.includes(url)) images.push(url)
    }

    if (resumePhotos.value) {
      await updateItem(id, { images })
      toast.success(MESSAGES.PUBLISH_SUCCESS)
      void router.push(MY_ITEMS_ROUTE)
      return
    }
    const payload: UpdateItemPayload = {
      title: fields.value.title.trim(),
      category: fields.value.category,
      pickupPlace: pickupPlace.value,
      locationCode: fields.value.locationCode || undefined,
      pickupDate: fields.value.pickupDate,
      description: fields.value.description.trim(),
      hiddenFeature: fields.value.hiddenFeature.trim(),
      images,
    }
    detail.value = await updateItem(id, payload)
    keptImages.value = images
    newDrafts.value = []

    if (!resubmit) {
      toast.success(MESSAGES.EDIT_SAVED)
      return
    }

    await resubmitItem(id)
    toast.success(MESSAGES.EDIT_RESUBMITTED)
    void router.push(MY_ITEMS_ROUTE)
  } catch {
    // 失败原因已由 request.ts 按后端 message 提示
  } finally {
    busy.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.item-edit {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-md);
  max-width: 720px;
  margin: 0 auto;
}

.item-edit__title {
  margin: 0 0 var(--lf-spacing-xs);
  font-size: var(--lf-font-size-xl);
  line-height: 1.4;
}

.item-edit__state {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-md);
  align-items: flex-start;
  padding: var(--lf-spacing-xl);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
}

.item-edit__state-desc {
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-base);
  line-height: 1.6;
}

.item-edit__state-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lf-spacing-md);
  align-items: center;
}

.item-edit__banner {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-xs);
  padding: var(--lf-spacing-md) var(--lf-spacing-lg);
  border: 1px solid var(--lf-color-danger-border);
  border-radius: var(--lf-radius-md);
  background: var(--lf-color-surface);
}

.item-edit__banner-label {
  margin: 0;
  color: var(--lf-color-danger);
  font-size: var(--lf-font-size-sm);
}

.item-edit__banner-text {
  margin: 0;
  color: var(--lf-color-text);
  font-size: var(--lf-font-size-base);
  line-height: 1.6;
}

.item-edit__form {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-lg);
}

.item-edit__images {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-md);
  padding: var(--lf-spacing-lg);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
}

.item-edit__images-title {
  margin: 0;
  font-size: var(--lf-font-size-lg);
  line-height: 1.4;
}

.item-edit__uploaded {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lf-spacing-md);
  margin: 0;
  padding: 0;
  list-style: none;
}

.item-edit__uploaded-item {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-xs);
  align-items: flex-start;
}

.item-edit__thumb {
  width: 96px;
  height: 96px;
  object-fit: cover;
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-bg);
}

.item-edit__foot {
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

.item-edit__confirm {
  display: flex;
  flex: 1;
  gap: var(--lf-spacing-sm);
  align-items: flex-start;
  min-width: 240px;
  font-size: var(--lf-font-size-sm);
  line-height: 1.5;
  cursor: pointer;
}

.item-edit__confirm-box {
  flex: none;
  width: 16px;
  height: 16px;
  margin-top: 2px;
  accent-color: var(--lf-color-primary);
  cursor: pointer;
}

.item-edit__actions {
  display: flex;
  gap: var(--lf-spacing-sm);
}

.item-edit__hint {
  flex: 1;
  margin: 0;
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
  line-height: 1.6;
}

.item-edit__ghost {
  height: 40px;
  padding: 0 var(--lf-spacing-lg);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font-size: var(--lf-font-size-base);
}

.item-edit__submit {
  height: 40px;
  padding: 0 var(--lf-spacing-lg);
  border: 1px solid var(--lf-color-primary);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-primary);
  color: #fff;
  font-size: var(--lf-font-size-base);
}

.item-edit__submit:hover:not(:disabled) {
  border-color: var(--lf-color-primary-hover);
  background: var(--lf-color-primary-hover);
}

.item-edit__ghost:disabled,
.item-edit__submit:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.item-edit__link {
  color: var(--lf-color-primary);
  font-size: var(--lf-font-size-sm);
}

.item-edit__link--danger {
  color: var(--lf-color-danger);
}
</style>
