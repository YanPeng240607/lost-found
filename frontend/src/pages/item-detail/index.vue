<!--
  物品详情（/items/:id，LF-022）
  可见性口径（《规格》§5.1.2）：
  - 任何人都能看到公开字段：类别、图片、大致拾得地点、拾得日期、简要描述；
  - 隐藏核验信息只给发布者本人（管理员走后台，不在前台页面渲染）；
  - 交接时间地点、申请材料后端不返回，这里也就不存在渲染入口。
-->
<template>
  <main class="page detail" data-page="item-detail">
    <RouterLink class="detail__back" :to="HALL_ROUTE">← {{ MESSAGES.DETAIL_BACK }}</RouterLink>

    <div v-if="loading" class="detail__state" aria-busy="true">
      <p class="detail__state-desc">{{ MESSAGES.DETAIL_LOADING }}</p>
    </div>

    <div v-else-if="errorText" class="detail__state" role="alert">
      <p class="detail__state-title">{{ errorText }}</p>
      <div class="detail__state-actions">
        <button v-if="!notFound" class="detail__btn detail__btn--primary" type="button" @click="load">
          {{ MESSAGES.HALL_RETRY }}
        </button>
        <RouterLink class="detail__btn" :to="HALL_ROUTE">{{ MESSAGES.DETAIL_BACK }}</RouterLink>
      </div>
    </div>

    <article v-else-if="detail" class="detail__card">
      <div class="detail__cover">
        <img
          v-if="detail.coverImageUrl && !imageFailed"
          class="detail__img"
          :src="detail.coverImageUrl"
          :alt="detail.title"
          @error="imageFailed = true"
        />
        <span v-else class="detail__placeholder">{{ MESSAGES.DETAIL_NO_IMAGE }}</span>
      </div>

      <div class="detail__body">
        <header class="detail__head">
          <h1 class="detail__title">{{ detail.title }}</h1>
          <div class="detail__tags">
            <StatusTag :status="detail.itemStatus" />
            <span v-if="isPublisher" class="detail__badge">{{ MESSAGES.DETAIL_PUBLISHER_TIP }}</span>
          </div>
        </header>

        <dl class="detail__meta">
          <div class="detail__meta-row">
            <dt>{{ MESSAGES.FIELD_CATEGORY }}</dt>
            <dd>{{ detail.category }}</dd>
          </div>
          <div class="detail__meta-row">
            <dt>{{ MESSAGES.FIELD_PLACE }}</dt>
            <dd>{{ detail.pickupPlace }}</dd>
          </div>
          <div class="detail__meta-row">
            <dt>{{ MESSAGES.FIELD_PICKUP_DATE }}</dt>
            <dd>{{ formatDate(detail.pickupDate) }}</dd>
          </div>
          <div class="detail__meta-row">
            <dt>{{ MESSAGES.FIELD_CREATED_AT }}</dt>
            <dd>{{ formatDateTime(detail.createdAt) }}</dd>
          </div>
        </dl>

        <section class="detail__section">
          <h2 class="detail__section-title">{{ MESSAGES.FIELD_DESCRIPTION }}</h2>
          <p class="detail__text">{{ detail.description }}</p>
        </section>

        <!-- 隐藏核验信息：只在发布者视角出现，且提醒不要在公开场合透露 -->
        <section v-if="isPublisher && detail.hiddenFeature" class="detail__hidden">
          <h2 class="detail__section-title">{{ MESSAGES.DETAIL_HIDDEN_TITLE }}</h2>
          <p class="detail__text">{{ detail.hiddenFeature }}</p>
          <p class="detail__hint">{{ MESSAGES.DETAIL_HIDDEN_HINT }}</p>
        </section>

        <section v-if="isPublisher && detail.sendBackReason" class="detail__reason">
          <h2 class="detail__section-title">{{ MESSAGES.DETAIL_SENT_BACK_REASON }}</h2>
          <p class="detail__text">{{ detail.sendBackReason }}</p>
        </section>

        <section v-if="isPublisher && detail.closeReason" class="detail__reason">
          <h2 class="detail__section-title">{{ MESSAGES.DETAIL_CLOSE_REASON }}</h2>
          <p class="detail__text">{{ detail.closeReason }}</p>
        </section>

        <p v-if="isPublisher && detail.custodyConfirmed" class="detail__hint">
          {{ MESSAGES.DETAIL_CUSTODY_CONFIRMED }}
        </p>

        <!--
          申请认领：内联展开，不跳页（LF-025）。
          只收遗失日期、遗失地点、未公开特征三项，发布者据此核验；材料图片本轮不做。
        -->
        <section v-if="formOpen" class="detail__claim">
          <header class="detail__claim-head">
            <h2 class="detail__section-title">{{ MESSAGES.CLAIM_FORM_TITLE }}</h2>
            <p class="detail__hint">{{ MESSAGES.CLAIM_FORM_DESC }}</p>
          </header>

          <div class="detail__claim-field">
            <label class="detail__claim-label" for="claim-lost-date">
              {{ MESSAGES.CLAIM_LOST_DATE_LABEL }}
            </label>
            <input
              id="claim-lost-date"
              v-model="form.lostDate"
              class="detail__claim-input"
              type="date"
              :max="maxDate"
              :disabled="submitting"
            />
          </div>

          <div class="detail__claim-field">
            <label class="detail__claim-label" for="claim-lost-place">
              {{ MESSAGES.CLAIM_LOST_PLACE_LABEL }}
            </label>
            <input
              id="claim-lost-place"
              v-model="form.lostPlace"
              class="detail__claim-input"
              type="text"
              :maxlength="CLAIM_LOST_PLACE_MAX"
              :placeholder="MESSAGES.CLAIM_LOST_PLACE_PLACEHOLDER"
              :disabled="submitting"
            />
          </div>

          <div class="detail__claim-field">
            <label class="detail__claim-label" for="claim-description">
              {{ MESSAGES.CLAIM_DESCRIPTION_LABEL }}
            </label>
            <textarea
              id="claim-description"
              v-model="form.description"
              class="detail__claim-input detail__claim-textarea"
              rows="4"
              :maxlength="CLAIM_DESCRIPTION_MAX"
              :placeholder="MESSAGES.CLAIM_DESCRIPTION_PLACEHOLDER"
              :disabled="submitting"
            />
            <span class="detail__hint">{{ MESSAGES.CLAIM_FORM_DESC_PRIVATE }}</span>
          </div>

          <p v-if="formError" class="detail__claim-error" role="alert">{{ formError }}</p>

          <div class="detail__claim-actions">
            <button
              class="detail__btn detail__btn--primary"
              type="button"
              :disabled="submitting"
              @click="onSubmit"
            >
              {{ submitting ? MESSAGES.CLAIM_SUBMITTING : MESSAGES.CLAIM_SUBMIT }}
            </button>
            <button class="detail__btn" type="button" :disabled="submitting" @click="closeForm">
              {{ MESSAGES.CLAIM_CANCEL }}
            </button>
          </div>
        </section>

        <!-- 可申请性：只有 AVAILABLE 接受新申请；处理中/待交接可展示但暂停，且不透露预约信息 -->
        <footer class="detail__foot">
          <p class="detail__claim-hint" :class="{ 'detail__claim-hint--paused': !canClaim && !myClaim }">
            {{ claimHint }}
          </p>
          <!-- 进入交接环节：待交接直接去核销页；处理中去预约页谈时间地点 -->
          <RouterLink
            v-if="handoverLink"
            class="detail__btn detail__btn--primary"
            :to="{ path: `/handovers/${handoverLink}` }"
          >
            {{ MESSAGES.HANDOVER_ENTRY }}
          </RouterLink>
          <RouterLink
            v-else-if="canArrange && (isPublisher || myClaim)"
            class="detail__btn detail__btn--primary"
            :to="{ path: `/appointments/${detail.id}` }"
          >
            {{ MESSAGES.APPOINTMENT_ENTRY }}
          </RouterLink>

          <!-- 发布者：核验申请入口放在首位，其次才是自己的发布列表 -->
          <template v-if="isPublisher">
            <RouterLink
              class="detail__btn"
              :class="{ 'detail__btn--primary': !canArrange }"
              :to="{ path: `/my/items/${detail.id}/claims` }"
            >
              {{ MESSAGES.DETAIL_VIEW_CLAIMS }}
            </RouterLink>
            <RouterLink class="detail__btn" :to="MY_ITEMS_ROUTE">
              {{ MESSAGES.DETAIL_MY_ITEMS }}
            </RouterLink>
          </template>

          <!-- 已有有效申请：不再给第二个入口，只指路我的认领 -->
          <RouterLink v-else-if="myClaim" class="detail__btn" :to="MY_CLAIMS_ROUTE">
            {{ MESSAGES.CLAIM_APPLIED_GO }}
          </RouterLink>

          <RouterLink
            v-else-if="canClaim && !loggedIn"
            class="detail__btn detail__btn--primary"
            :to="{ path: STUDENT_LOGIN_ROUTE, query: { redirect: route.fullPath } }"
          >
            {{ MESSAGES.DETAIL_LOGIN_TO_CLAIM }}
          </RouterLink>

          <!-- 表单已展开时由表单内的「提交/收起」负责，footer 不再重复给一个按钮 -->
          <button
            v-else-if="canClaim && !formOpen"
            class="detail__btn detail__btn--primary"
            type="button"
            @click="toggleForm"
          >
            {{ MESSAGES.CLAIM_ENTRY }}
          </button>

          <!-- LF-029：发布者关闭、非发布者举报；终态不给入口，避免点了才发现不能提交 -->
          <button
            v-if="canClose"
            class="detail__btn"
            type="button"
            @click="reportDialog = 'close'"
          >
            {{ MESSAGES.CLOSE_ENTRY }}
          </button>
          <button
            v-if="canReport"
            class="detail__btn"
            type="button"
            @click="reportDialog = 'report'"
          >
            {{ MESSAGES.REPORT_ENTRY }}
          </button>
        </footer>
      </div>
    </article>

    <ReportDialog
      v-if="reportDialog"
      :mode="reportDialog"
      :item-id="Number(itemId)"
      @close="reportDialog = null"
      @submitted="onReported"
    />
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import StatusTag from '@/components/StatusTag.vue'
import ReportDialog from '@/components/ReportDialog.vue'
import { fetchItemDetail } from '@/api/items'
import { submitClaim } from '@/api/claims'
import type { ItemDetail } from '@/api/types'
import { UserRole } from '@/constants/enums'
import {
  CLAIM_DESCRIPTION_MAX,
  CLAIM_LOST_PLACE_MAX,
  HALL_ROUTE,
  MY_CLAIMS_ROUTE,
  MY_ITEMS_ROUTE,
  STUDENT_LOGIN_ROUTE,
} from '@/constants/config'
import { MESSAGES } from '@/constants/messages'
import { ErrorCode } from '@/constants/error-code'
import { ItemStatus, canSubmitClaim } from '@/constants/status'
import { getSession, sessionState } from '@/utils/session'
import { ApiError } from '@/utils/request'
import { toast } from '@/utils/toast'
import { formatDate, formatDateTime } from '@/utils/time'
import {
  emptyClaimForm,
  toClaimPayload,
  todayString,
  validateClaimForm,
  type ClaimFormValues,
} from '@/utils/claim-form'

const route = useRoute()
/** 路由参数可能是 string[]（重复段），统一收敛成单值 */
const itemId = computed(() => {
  const raw = route.params.id
  return Array.isArray(raw) ? (raw[0] ?? '') : raw
})
const detail = ref<ItemDetail | null>(null)
const loading = ref(false)
const errorText = ref('')
const notFound = ref(false)
const imageFailed = ref(false)
/** 登录态读响应式镜像：从详情页登录回来时「申请认领」按钮立即出现，不用刷新 */
const loggedIn = computed(() => sessionState.value !== null)

const isPublisher = computed(() => {
  const session = sessionState.value
  return Boolean(session && detail.value && session.user.id === detail.value.publisherId)
})

const canClaim = computed(() => (detail.value ? canSubmitClaim(detail.value.itemStatus) : false))

/**
 * 能谈预约：物品进入「认领处理中」或「待交接」。
 * 只给双方看入口，其他人点进去服务端也会拦，但没必要让他先看到按钮。
 */
const canArrange = computed(() => {
  const status = detail.value?.itemStatus
  return status === ItemStatus.CLAIMING || status === ItemStatus.PENDING_HANDOVER
})

/** 当前登录人在这件物品上的有效申请：有则不重复给申请入口 */
const myClaim = computed(() => detail.value?.myClaim ?? null)

/**
 * 待交接时的交接单入口：id 只对双方返回（03-api §3.5），
 * 服务端不给就别显示，避免点到空页。
 */
const handoverLink = computed(() => {
  const record = detail.value
  if (!record || record.itemStatus !== ItemStatus.PENDING_HANDOVER) return 0
  if (!record.handoverId) return 0
  return isPublisher.value || myClaim.value ? record.handoverId : 0
})

/* ---------- 关闭发布 / 举报（LF-029） ---------- */
const reportDialog = ref<'close' | 'report' | null>(null)

/** 只有大厅可见的三种状态能关闭；终态不重复给入口（服务端仍会幂等兜底） */
const canClose = computed(() => {
  if (!isPublisher.value || !detail.value) return false
  const status = detail.value.itemStatus
  return (
    status === ItemStatus.AVAILABLE ||
    status === ItemStatus.CLAIMING ||
    status === ItemStatus.PENDING_HANDOVER
  )
})

/** 非发布者、非管理员、已登录才能举报；管理员的举报处理在后台 */
const canReport = computed(() => {
  if (!loggedIn.value || isPublisher.value || !detail.value) return false
  if (sessionState.value?.user.role === UserRole.ADMIN) return false
  const status = detail.value.itemStatus
  return (
    status === ItemStatus.AVAILABLE ||
    status === ItemStatus.CLAIMING ||
    status === ItemStatus.PENDING_HANDOVER
  )
})

/** 弹层提交成功后原地刷新：关闭后状态、举报后提示都以服务端返回为准 */
async function onReported(): Promise<void> {
  await load()
}

/* ---------- 申请表单 ---------- */
const formOpen = ref(false)
const form = reactive<ClaimFormValues>(emptyClaimForm())
const formError = ref('')
const submitting = ref(false)
/** 遗失日期不能晚于今天，与校验口径一致 */
const maxDate = todayString()

function toggleForm(): void {
  formOpen.value = !formOpen.value
  if (!formOpen.value) return
  formError.value = ''
}

function closeForm(): void {
  formOpen.value = false
  formError.value = ''
}

async function onSubmit(): Promise<void> {
  if (submitting.value) return

  const invalid = validateClaimForm(form)
  if (invalid) {
    formError.value = invalid
    return
  }

  formError.value = ''
  submitting.value = true
  try {
    await submitClaim(itemId.value, toClaimPayload(form), { silent: true })
    toast.success(MESSAGES.CLAIM_SUBMITTED)
    formOpen.value = false
    Object.assign(form, emptyClaimForm())
    // 重新取详情，带回 myClaim，页面原地变成「已申请」
    await load()
  } catch (error) {
    // 业务错误（重复申请、物品已不可申请等）直接展示后端 message
    formError.value = error instanceof ApiError ? error.message : MESSAGES.UNKNOWN_ERROR
  } finally {
    submitting.value = false
  }
}

/** 按状态给出可申请性说明，禁止页面出现「操作失败」这类笼统文案 */
const claimHint = computed(() => {
  const status = detail.value?.itemStatus
  // 终态先说结果：归还/关闭后若先命中「你已申请」，会被读成「还在等核验」
  // 两种「归还」必须分开说（06 §4）：平台核销 vs 发布者线下声明，后者不是归还凭证
  if (status === ItemStatus.RETURNED) return MESSAGES.DETAIL_PLATFORM_RETURNED
  if (status === ItemStatus.CLOSED) {
    return detail.value?.publisherDeclaredReturned
      ? MESSAGES.DETAIL_DECLARED_RETURNED
      : MESSAGES.DETAIL_CLOSED_TIP
  }
  if (status === ItemStatus.CLOSED_ABNORMAL) return MESSAGES.DETAIL_ABNORMAL_TIP

  // 已有申请时先说自己的申请，避免「该物品可申请」造成误导
  if (myClaim.value) return MESSAGES.CLAIM_APPLIED_TIP

  switch (status) {
    case ItemStatus.AVAILABLE:
      return MESSAGES.DETAIL_CAN_CLAIM
    case ItemStatus.CLAIMING:
      return MESSAGES.DETAIL_CLAIM_PAUSED
    case ItemStatus.PENDING_HANDOVER:
      return MESSAGES.DETAIL_HANDOVER_PAUSED
    case ItemStatus.PENDING_AUDIT:
      return MESSAGES.DETAIL_PENDING_AUDIT_TIP
    case ItemStatus.SENT_BACK:
      return MESSAGES.DETAIL_SENT_BACK_TIP
    default:
      return MESSAGES.DETAIL_NO_CLAIM_TIP
  }
})

async function load(): Promise<void> {
  loading.value = true
  errorText.value = ''
  notFound.value = false

  try {
    // 先取公开视角：任何人都不该拿到隐藏核验信息
    const publicDetail = await fetchItemDetail(itemId.value, undefined, { silent: true })
    detail.value = publicDetail

    // 发布者本人再取一次发布者视角，拿隐藏核验信息；后端仍会按归属再校验一次
    const session = getSession()
    if (session && publicDetail.publisherId === session.user.id && !publicDetail.hiddenFeature) {
      detail.value = await fetchItemDetail(itemId.value, 'publisher', { silent: true })
    }
  } catch (error) {
    detail.value = null
    if (error instanceof ApiError) {
      notFound.value = error.code === ErrorCode.NOT_FOUND
      errorText.value = error.message
    } else {
      errorText.value = MESSAGES.DETAIL_LOAD_FAILED
    }
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void load()
})
</script>

<style scoped>
.detail {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-md);
}

.detail__back {
  align-self: flex-start;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.detail__back:hover {
  color: var(--lf-color-primary);
}

.detail__state {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-md);
  align-items: flex-start;
  padding: var(--lf-spacing-lg);
  border: 1px dashed var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
}

.detail__state-title {
  margin: 0;
  color: var(--lf-color-danger);
  font-size: var(--lf-font-size-lg);
}

.detail__state-desc {
  margin: 0;
  color: var(--lf-color-text-secondary);
}

.detail__state-actions {
  display: flex;
  gap: var(--lf-spacing-sm);
}

.detail__card {
  display: grid;
  gap: var(--lf-spacing-lg);
  grid-template-columns: minmax(260px, 380px) 1fr;
  align-items: start;
  padding: var(--lf-spacing-lg);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
}

@media (max-width: 720px) {
  .detail__card {
    grid-template-columns: 1fr;
  }
}

.detail__cover {
  display: flex;
  align-items: center;
  justify-content: center;
  aspect-ratio: 4 / 3;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-md);
  background: var(--lf-color-bg);
  overflow: hidden;
}

.detail__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.detail__placeholder {
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
}

.detail__body {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-md);
  min-width: 0;
}

.detail__head {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-sm);
}

.detail__title {
  margin: 0;
  font-size: var(--lf-font-size-xl);
  line-height: 1.4;
}

.detail__tags {
  display: flex;
  gap: var(--lf-spacing-sm);
  align-items: center;
  flex-wrap: wrap;
}

.detail__badge {
  padding: 1px 8px;
  border-radius: 999px;
  background: rgb(37 99 235 / 10%);
  color: var(--lf-color-primary);
  font-size: var(--lf-font-size-sm);
}

.detail__meta {
  display: grid;
  gap: var(--lf-spacing-sm);
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  margin: 0;
  padding: var(--lf-spacing-md);
  border-radius: var(--lf-radius-md);
  background: var(--lf-color-bg);
}

.detail__meta-row {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.detail__meta-row dt {
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
}

.detail__meta-row dd {
  margin: 0;
}

.detail__section {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-xs);
}

.detail__section-title {
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
  font-weight: 600;
}

.detail__text {
  margin: 0;
  line-height: 1.7;
  white-space: pre-wrap;
}

.detail__hidden {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-xs);
  padding: var(--lf-spacing-md);
  border: 1px solid rgb(183 121 31 / 35%);
  border-radius: var(--lf-radius-md);
  background: rgb(183 121 31 / 6%);
}

.detail__reason {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-xs);
  padding: var(--lf-spacing-md);
  border: 1px solid var(--lf-color-danger-border);
  border-radius: var(--lf-radius-md);
  background: rgb(192 57 43 / 5%);
}

.detail__hint {
  margin: 0;
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
}

/* ---------- 内联认领申请表单 ---------- */
.detail__claim {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-md);
  padding: var(--lf-spacing-md);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-md);
  background: var(--lf-color-bg);
}

.detail__claim-head {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-xs);
}

.detail__claim-field {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-xs);
}

.detail__claim-label {
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.detail__claim-input {
  width: 100%;
  height: 36px;
  padding: 0 10px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font: inherit;
}

.detail__claim-input:focus {
  border-color: var(--lf-color-primary);
  outline: 2px solid rgb(37 99 235 / 18%);
}

.detail__claim-input:disabled {
  background: var(--lf-color-bg);
  color: var(--lf-color-text-muted);
}

.detail__claim-textarea {
  height: auto;
  padding: 8px 10px;
  line-height: 1.6;
  resize: vertical;
}

.detail__claim-error {
  margin: 0;
  padding: var(--lf-spacing-sm) 10px;
  border: 1px solid var(--lf-color-danger-border);
  border-radius: var(--lf-radius-sm);
  color: var(--lf-color-danger);
  font-size: var(--lf-font-size-sm);
  line-height: 1.5;
}

.detail__claim-actions {
  display: flex;
  gap: var(--lf-spacing-sm);
}

.detail__claim-actions .detail__btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.detail__foot {
  display: flex;
  gap: var(--lf-spacing-md);
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  padding-top: var(--lf-spacing-sm);
  border-top: 1px solid var(--lf-color-border);
}

.detail__claim-hint {
  margin: 0;
  color: var(--lf-color-success);
  font-size: var(--lf-font-size-sm);
}

.detail__claim-hint--paused {
  color: var(--lf-color-warning);
}

.detail__btn {
  padding: 8px 16px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font-size: var(--lf-font-size-sm);
}

.detail__btn:hover {
  border-color: var(--lf-color-primary);
  color: var(--lf-color-primary);
}

.detail__btn--primary {
  border-color: var(--lf-color-primary);
  background: var(--lf-color-primary);
  color: #fff;
}

.detail__btn--primary:hover {
  background: var(--lf-color-primary-hover);
  color: #fff;
}
</style>
