<!--
  我的认领（/my/claims，LF-025）
  只展示当前登录人的申请，别人看不到；补充材料在原申请内完成，不新建第二条。
  申请内容（遗失日期、地点、未公开特征）属于隐藏信息，列表里只给本人看，不对外公开。
-->
<template>
  <main class="page my-claims" data-page="my-claims">
    <header class="my-claims__head">
      <div>
        <h1 class="my-claims__title">{{ MESSAGES.MY_CLAIMS_TITLE }}</h1>
        <p class="my-claims__desc">{{ MESSAGES.MY_CLAIMS_DESC }}</p>
      </div>
      <RouterLink class="my-claims__link" :to="HALL_ROUTE">{{ MESSAGES.DETAIL_BACK }}</RouterLink>
    </header>

    <p v-if="loading" class="my-claims__state">{{ MESSAGES.MY_CLAIMS_LOADING }}</p>

    <div v-else-if="errorText" class="my-claims__state my-claims__state--error" role="alert">
      <p>{{ errorText }}</p>
      <button class="my-claims__btn my-claims__btn--primary" type="button" @click="load">
        {{ MESSAGES.HALL_RETRY }}
      </button>
    </div>

    <div v-else-if="claims.length === 0" class="my-claims__state">
      <p>{{ MESSAGES.MY_CLAIMS_EMPTY }}</p>
      <RouterLink class="my-claims__btn" :to="HALL_ROUTE">{{ MESSAGES.MY_CLAIMS_EMPTY_GO }}</RouterLink>
    </div>

    <ul v-else class="my-claims__list">
      <li v-for="claim in claims" :key="claim.id" class="my-claims__card">
        <div class="my-claims__main">
          <div class="my-claims__thumb">
            <img
              v-if="claim.itemCoverImageUrl && !brokenCovers.has(claim.id)"
              class="my-claims__img"
              v-item-image="claim.itemCoverImageUrl"
              :alt="claim.itemTitle || ''"
              loading="lazy"
              @error="markCoverBroken(claim.id)"
            />
            <span v-else class="my-claims__placeholder">{{ MESSAGES.DETAIL_NO_IMAGE }}</span>
          </div>

          <div class="my-claims__body">
            <div class="my-claims__row">
              <span v-if="claim.itemStatus && [ItemStatus.CLOSED, ItemStatus.CLOSED_ABNORMAL, ItemStatus.RETURNED].includes(claim.itemStatus) && claim.claimStatus !== ClaimStatus.COMPLETED">
                {{ claim.itemTitle || MESSAGES.MY_CLAIMS_ITEM_GONE }}
              </span>
              <RouterLink v-else class="my-claims__item" :to="`/items/${claim.itemId}`">
                {{ claim.itemTitle || MESSAGES.MY_CLAIMS_ITEM_GONE }}
              </RouterLink>
              <StatusTag :status="claim.claimStatus" kind="claim" />
            </div>

            <p class="my-claims__meta">
              {{ MESSAGES.FIELD_CREATED_AT }}：{{ formatDateTime(claim.createdAt) }}
            </p>

            <dl class="my-claims__detail">
              <div>
                <dt>{{ MESSAGES.CLAIM_LOST_DATE_LABEL }}</dt>
                <dd>{{ claim.lostDate ? formatDate(claim.lostDate) : '—' }}</dd>
              </div>
              <div>
                <dt>{{ MESSAGES.CLAIM_LOST_PLACE_LABEL }}</dt>
                <dd>{{ claim.lostPlace || '—' }}</dd>
              </div>
            </dl>

            <p class="my-claims__text">{{ claim.description }}</p>

            <p v-if="claim.supplementReason" class="my-claims__reason my-claims__reason--ask">
              {{ MESSAGES.MY_CLAIMS_SUPPLEMENT_ASK }}：{{ claim.supplementReason }}
            </p>
            <p v-if="claim.rejectReason" class="my-claims__reason">
              {{ MESSAGES.MY_CLAIMS_REJECT_REASON }}：{{ claim.rejectReason }}
            </p>
            <p v-if="claim.endReason" class="my-claims__reason">
              {{ MESSAGES.MY_CLAIMS_END_REASON }}：{{ claim.endReason }}
            </p>

            <div v-if="claim.claimStatus === ClaimStatus.PENDING_SUPPLEMENT" class="my-claims__actions">
              <button class="my-claims__btn my-claims__btn--primary" type="button" @click="startSupplement(claim)">
                {{ MESSAGES.MY_CLAIMS_SUPPLEMENT_ENTRY }}
              </button>
            </div>
            <!-- 复核：每份被拒申请只有一次机会，已用过就不再给入口 -->
            <div
              v-else-if="claim.claimStatus === ClaimStatus.REJECTED && !claim.appealedAt && (!claim.itemStatus || claim.itemStatus === ItemStatus.AVAILABLE)"
              class="my-claims__actions"
            >
              <button class="my-claims__btn" type="button" @click="startAppeal(claim.id)">
                {{ MESSAGES.MY_CLAIMS_APPEAL }}
              </button>
            </div>
            <!-- 已选定：进入交接预约，时间地点只对双方可见 -->
            <div v-else-if="claim.claimStatus === ClaimStatus.SELECTED" class="my-claims__actions">
              <RouterLink class="my-claims__btn my-claims__btn--primary" :to="`/appointments/${claim.itemId}`">
                {{ MESSAGES.APPOINTMENT_ENTRY }}
              </RouterLink>
            </div>
          </div>
        </div>

        <!-- 补充材料：在原申请内改这三项，提交后回到待核验 -->
        <form
          v-if="supplementingId === claim.id"
          class="my-claims__form"
          novalidate
          @submit.prevent="onSupplement(claim.id)"
        >
          <h2 class="my-claims__form-title">{{ MESSAGES.MY_CLAIMS_SUPPLEMENT_TITLE }}</h2>

          <div class="my-claims__field">
            <label class="my-claims__label" :for="`claim-supplement-date-${claim.id}`">
              {{ MESSAGES.CLAIM_LOST_DATE_LABEL }}
            </label>
            <input
              :id="`claim-supplement-date-${claim.id}`"
              v-model="form.lostDate"
              class="my-claims__input"
              type="date"
              :max="maxDate"
              :disabled="submitting"
            />
          </div>

          <div class="my-claims__field">
            <label class="my-claims__label" :for="`claim-supplement-place-${claim.id}`">
              {{ MESSAGES.CLAIM_LOST_PLACE_LABEL }}
            </label>
            <input
              :id="`claim-supplement-place-${claim.id}`"
              v-model="form.lostPlace"
              class="my-claims__input"
              type="text"
              :maxlength="CLAIM_LOST_PLACE_MAX"
              :placeholder="MESSAGES.CLAIM_LOST_PLACE_PLACEHOLDER"
              :disabled="submitting"
            />
          </div>

          <div class="my-claims__field">
            <label class="my-claims__label" :for="`claim-supplement-desc-${claim.id}`">
              {{ MESSAGES.CLAIM_DESCRIPTION_LABEL }}
            </label>
            <textarea
              :id="`claim-supplement-desc-${claim.id}`"
              v-model="form.description"
              class="my-claims__input my-claims__textarea"
              rows="4"
              :maxlength="CLAIM_DESCRIPTION_MAX"
              :placeholder="MESSAGES.CLAIM_DESCRIPTION_PLACEHOLDER"
              :disabled="submitting"
            />
          </div>

          <p v-if="formError" class="my-claims__error" role="alert">{{ formError }}</p>

          <div class="my-claims__form-actions">
            <button class="my-claims__btn my-claims__btn--primary" type="submit" :disabled="submitting">
              {{ submitting ? MESSAGES.MY_CLAIMS_SUPPLEMENT_SUBMITTING : MESSAGES.MY_CLAIMS_SUPPLEMENT_SUBMIT }}
            </button>
            <button
              class="my-claims__btn"
              type="button"
              :disabled="submitting"
              @click="cancelSupplement"
            >
              {{ MESSAGES.MY_CLAIMS_SUPPLEMENT_CANCEL }}
            </button>
          </div>
        </form>

        <!-- 申请复核：只填理由，提交后转「复核中」，裁定在管理后台 -->
        <form
          v-if="appealingId === claim.id"
          class="my-claims__form"
          novalidate
          @submit.prevent="onAppeal(claim.id)"
        >
          <h2 class="my-claims__form-title">{{ MESSAGES.MY_CLAIMS_APPEAL_TITLE }}</h2>
          <p class="my-claims__meta">{{ MESSAGES.MY_CLAIMS_APPEAL_DESC }}</p>

          <div class="my-claims__field">
            <label class="my-claims__label" :for="`claim-appeal-${claim.id}`">
              {{ MESSAGES.VERIFY_REASON_LABEL }}
            </label>
            <textarea
              :id="`claim-appeal-${claim.id}`"
              v-model="appealReason"
              class="my-claims__input my-claims__textarea"
              rows="3"
              :maxlength="CLAIM_REASON_MAX"
              :placeholder="MESSAGES.MY_CLAIMS_APPEAL_PLACEHOLDER"
              :disabled="submitting"
            />
          </div>

          <p v-if="appealError" class="my-claims__error" role="alert">{{ appealError }}</p>

          <div class="my-claims__form-actions">
            <button class="my-claims__btn my-claims__btn--primary" type="submit" :disabled="submitting">
              {{ submitting ? MESSAGES.MY_CLAIMS_APPEAL_SUBMITTING : MESSAGES.MY_CLAIMS_APPEAL_SUBMIT }}
            </button>
            <button class="my-claims__btn" type="button" :disabled="submitting" @click="cancelAppeal">
              {{ MESSAGES.MY_CLAIMS_SUPPLEMENT_CANCEL }}
            </button>
          </div>
        </form>
      </li>
    </ul>

    <p v-if="total > claims.length" class="my-claims__state">
      {{ MESSAGES.MY_CLAIMS_LIMIT_TIP }}
    </p>
  </main>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import StatusTag from '@/components/StatusTag.vue'
import { fetchMyClaims, appealClaim, supplementClaim } from '@/api/claims'
import type { Claim } from '@/api/types'
import {
  CLAIM_DESCRIPTION_MAX,
  CLAIM_LOST_PLACE_MAX,
  CLAIM_REASON_MAX,
  HALL_ROUTE,
  PAGE_SIZE_MAX,
} from '@/constants/config'
import { MESSAGES } from '@/constants/messages'
import { ClaimStatus, ItemStatus } from '@/constants/status'
import { toast } from '@/utils/toast'
import { ApiError } from '@/utils/request'
import { formatDate, formatDateTime } from '@/utils/time'
import {
  claimToForm,
  toClaimPayload,
  todayString,
  validateClaimForm,
  type ClaimFormValues,
} from '@/utils/claim-form'

const claims = ref<Claim[]>([])
const total = ref(0)
const loading = ref(false)
const errorText = ref('')
/** 图片 404 时按条退回占位，避免整页破图（与 ItemCard 同一处理思路） */
const brokenCovers = ref<ReadonlySet<number>>(new Set())

function markCoverBroken(id: number): void {
  brokenCovers.value = new Set([...brokenCovers.value, id])
}

const supplementingId = ref<number | null>(null)
const form = reactive<ClaimFormValues>({ lostDate: '', lostPlace: '', description: '' })
const formError = ref('')
const submitting = ref(false)
const maxDate = todayString()

/** 复核：只有一次机会，理由必填且不得写隐藏特征以外的猜测内容 */
const appealingId = ref<number | null>(null)
const appealReason = ref('')
const appealError = ref('')

async function load(): Promise<void> {
  loading.value = true
  errorText.value = ''
  try {
    // 本人申请数量有限，一次取满一页，不做翻页；超出时页面底部给出提示
    const result = await fetchMyClaims({ page: 1, size: PAGE_SIZE_MAX }, { silent: true })
    claims.value = result.list
    total.value = result.total
  } catch (error) {
    claims.value = []
    total.value = 0
    errorText.value = error instanceof ApiError ? error.message : MESSAGES.MY_CLAIMS_LOAD_FAILED
  } finally {
    loading.value = false
  }
}

function startSupplement(claim: Claim): void {
  supplementingId.value = claim.id
  Object.assign(form, claimToForm(claim))
  formError.value = ''
  // 两个内联表单互斥，避免同时展开
  appealingId.value = null
  appealError.value = ''
}

function cancelSupplement(): void {
  supplementingId.value = null
  formError.value = ''
}

async function onSupplement(claimId: number): Promise<void> {
  if (submitting.value) return

  const invalid = validateClaimForm(form)
  if (invalid) {
    formError.value = invalid
    return
  }

  formError.value = ''
  submitting.value = true
  try {
    await supplementClaim(claimId, toClaimPayload(form), { silent: true })
    toast.success(MESSAGES.MY_CLAIMS_SUPPLEMENT_DONE)
    supplementingId.value = null
    await load()
  } catch (error) {
    formError.value = error instanceof ApiError ? error.message : MESSAGES.UNKNOWN_ERROR
  } finally {
    submitting.value = false
  }
}

function startAppeal(claimId: number): void {
  appealingId.value = claimId
  appealReason.value = ''
  appealError.value = ''
  supplementingId.value = null
  formError.value = ''
}

function cancelAppeal(): void {
  appealingId.value = null
  appealError.value = ''
}

async function onAppeal(claimId: number): Promise<void> {
  if (submitting.value) return

  const trimmed = appealReason.value.trim()
  if (!trimmed) {
    appealError.value = MESSAGES.VERIFY_REASON_REQUIRED
    return
  }
  if ([...trimmed].length > CLAIM_REASON_MAX) {
    appealError.value = MESSAGES.VERIFY_REASON_TOO_LONG
    return
  }

  appealError.value = ''
  submitting.value = true
  try {
    await appealClaim(claimId, { reason: trimmed }, { silent: true })
    toast.success(MESSAGES.MY_CLAIMS_APPEAL_DONE)
    appealingId.value = null
    await load()
  } catch (error) {
    appealError.value = error instanceof ApiError ? error.message : MESSAGES.UNKNOWN_ERROR
  } finally {
    submitting.value = false
  }
}

onMounted(() => {
  void load()
})
</script>

<style scoped>
.my-claims {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-md);
}

.my-claims__head {
  display: flex;
  gap: var(--lf-spacing-md);
  align-items: flex-start;
  justify-content: space-between;
}

.my-claims__title {
  margin: 0 0 var(--lf-spacing-xs);
  font-size: var(--lf-font-size-xl);
}

.my-claims__desc {
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.my-claims__link {
  flex: none;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.my-claims__link:hover {
  color: var(--lf-color-primary);
}

.my-claims__state {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-sm);
  align-items: flex-start;
  margin: 0;
  padding: var(--lf-spacing-lg);
  border: 1px dashed var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
  color: var(--lf-color-text-secondary);
}

.my-claims__state--error {
  border-color: var(--lf-color-danger-border);
  color: var(--lf-color-danger);
}

.my-claims__list {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-md);
  margin: 0;
  padding: 0;
  list-style: none;
}

.my-claims__card {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-md);
  padding: var(--lf-spacing-lg);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
}

.my-claims__main {
  display: flex;
  gap: var(--lf-spacing-md);
  align-items: flex-start;
}

@media (max-width: 640px) {
  .my-claims__main {
    flex-direction: column;
  }
}

.my-claims__thumb {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 96px;
  height: 72px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-bg);
  overflow: hidden;
}

.my-claims__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.my-claims__placeholder {
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
}

.my-claims__body {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-xs);
  min-width: 0;
  flex: 1;
}

.my-claims__row {
  display: flex;
  gap: var(--lf-spacing-sm);
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
}

.my-claims__item {
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.my-claims__meta {
  margin: 0;
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
}

.my-claims__detail {
  display: flex;
  gap: var(--lf-spacing-lg);
  margin: 0;
  flex-wrap: wrap;
}

.my-claims__detail dt {
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
}

.my-claims__detail dd {
  margin: 0;
}

.my-claims__text {
  margin: 0;
  line-height: 1.7;
  white-space: pre-wrap;
}

.my-claims__reason {
  margin: 0;
  padding: var(--lf-spacing-sm) 10px;
  border-radius: var(--lf-radius-sm);
  background: rgb(192 57 43 / 5%);
  color: var(--lf-color-danger);
  font-size: var(--lf-font-size-sm);
  line-height: 1.6;
}

.my-claims__reason--ask {
  background: rgb(183 121 31 / 8%);
  color: var(--lf-color-warning);
}

.my-claims__actions {
  display: flex;
  gap: var(--lf-spacing-sm);
}

.my-claims__form {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-sm);
  padding: var(--lf-spacing-md);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-md);
  background: var(--lf-color-bg);
}

.my-claims__form-title {
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
  font-weight: 600;
}

.my-claims__field {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-xs);
}

.my-claims__label {
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.my-claims__input {
  width: 100%;
  height: 36px;
  padding: 0 10px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font: inherit;
}

.my-claims__input:focus {
  border-color: var(--lf-color-primary);
  outline: 2px solid rgb(37 99 235 / 18%);
}

.my-claims__textarea {
  height: auto;
  padding: 8px 10px;
  line-height: 1.6;
  resize: vertical;
}

.my-claims__error {
  margin: 0;
  padding: var(--lf-spacing-sm) 10px;
  border: 1px solid var(--lf-color-danger-border);
  border-radius: var(--lf-radius-sm);
  color: var(--lf-color-danger);
  font-size: var(--lf-font-size-sm);
  line-height: 1.5;
}

.my-claims__form-actions {
  display: flex;
  gap: var(--lf-spacing-sm);
}

.my-claims__btn {
  display: inline-block;
  padding: 8px 16px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font-size: var(--lf-font-size-sm);
  /* 同一套样式既给 button 也给 RouterLink，链接要显式去掉下划线 */
  text-decoration: none;
}

.my-claims__btn:hover:not(:disabled) {
  border-color: var(--lf-color-primary);
  color: var(--lf-color-primary);
}

.my-claims__btn--primary {
  border-color: var(--lf-color-primary);
  background: var(--lf-color-primary);
  color: #fff;
}

.my-claims__btn--primary:hover:not(:disabled) {
  background: var(--lf-color-primary-hover);
  color: #fff;
}

.my-claims__btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
</style>
