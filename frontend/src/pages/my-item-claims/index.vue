<!--
  发布者核验申请（/my/items/:id/claims，LF-026）

  口径：
  - 只有该物品的发布者（或管理员）能进；后端按归属再校验一次，不依赖前端隐藏；
  - 状态白名单照 04-status.md §4：待核验 → 要求补充 / 通过 / 拒绝，待补充 → 只能拒绝；
  - 通过是事务操作：物品转「认领处理中」，其余待核验/待补充自动转「暂挂」，不可撤销，
    所以必须二次确认；
  - 拒绝原因会发给申请人，页面明确提示不得写入隐藏特征（否则等于把答案告诉对方）。
-->
<template>
  <main class="page verify" data-page="my-item-claims">
    <header class="verify__head">
      <div>
        <h1 class="verify__title">{{ MESSAGES.VERIFY_TITLE }}</h1>
        <p class="verify__desc">{{ MESSAGES.VERIFY_DESC }}</p>
      </div>
    </header>

    <p v-if="loading" class="verify__state">{{ MESSAGES.VERIFY_LOADING }}</p>

    <div v-else-if="errorText" class="verify__state verify__state--error" role="alert">
      <p>{{ errorText }}</p>
      <button class="verify__btn verify__btn--primary" type="button" @click="load">
        {{ MESSAGES.HALL_RETRY }}
      </button>
    </div>

    <template v-else>
      <!-- 核验依据：物品本身的隐藏特征，只有发布者看得到 -->
      <section v-if="item" class="verify__item">
        <div class="verify__item-row">
          <RouterLink class="verify__item-title" :to="`/items/${item.id}`">{{ item.title }}</RouterLink>
          <StatusTag :status="item.itemStatus" />
        </div>
        <p v-if="item.hiddenFeature" class="verify__hidden">
          <span class="verify__hidden-label">{{ MESSAGES.DETAIL_HIDDEN_TITLE }}</span>
          <span class="verify__hidden-scope">{{ MESSAGES.DETAIL_HIDDEN_SCOPE }}</span>
          <span class="verify__hidden-text">{{ item.hiddenFeature }}</span>
        </p>
        <p v-if="!canOperate" class="verify__locked">{{ lockedTip }}</p>
        <!-- 已选定认领人：从这里去约定交接，核验页不再重复预约表单 -->
        <RouterLink
          v-if="canArrange"
          class="verify__btn verify__btn--primary verify__appt"
          :to="`/appointments/${item.id}`"
        >
          {{ MESSAGES.APPOINTMENT_ENTRY }}
        </RouterLink>
      </section>

      <div v-if="claimsOfItem.length === 0" class="verify__state">
        <p>{{ MESSAGES.VERIFY_EMPTY }}</p>
      </div>

      <ul v-else class="verify__list">
        <li v-for="claim in claimsOfItem" :key="claim.id" class="verify__card">
          <div class="verify__card-head">
            <strong class="verify__applicant">
              {{ MESSAGES.VERIFY_APPLICANT }}：{{ claim.applicantName || MESSAGES.VERIFY_UNKNOWN_APPLICANT }}
            </strong>
            <StatusTag :status="claim.claimStatus" kind="claim" />
          </div>

          <p class="verify__meta">
            {{ MESSAGES.FIELD_CREATED_AT }}：{{ formatDateTime(claim.createdAt) }}
          </p>

          <dl class="verify__detail">
            <div>
              <dt>{{ MESSAGES.VERIFY_LOST_DATE }}</dt>
              <dd>{{ claim.lostDate ? formatDate(claim.lostDate) : '—' }}</dd>
            </div>
            <div>
              <dt>{{ MESSAGES.VERIFY_LOST_PLACE }}</dt>
              <dd>{{ claim.lostPlace || '—' }}</dd>
            </div>
          </dl>

          <div class="verify__answer">
            <span class="verify__answer-label">{{ MESSAGES.VERIFY_DESCRIPTION }}</span>
            <p class="verify__answer-text">{{ claim.description || '—' }}</p>
          </div>

          <p v-if="claim.supplementReason" class="verify__reason verify__reason--ask">
            {{ MESSAGES.VERIFY_SUPPLEMENT_ASKED }}：{{ claim.supplementReason }}
          </p>
          <p v-if="claim.rejectReason" class="verify__reason">
            {{ MESSAGES.VERIFY_REJECT_REASON }}：{{ claim.rejectReason }}
          </p>

          <div v-if="actionsFor(claim).length > 0" class="verify__actions">
            <button
              v-if="actionsFor(claim).includes('cancel')"
              class="verify__btn verify__btn--danger"
              type="button"
              @click="openDialog('cancel', claim)"
            >
              {{ MESSAGES.VERIFY_CANCEL_CLAIM }}
            </button>
            <button
              v-if="actionsFor(claim).includes('supplement')"
              class="verify__btn"
              type="button"
              @click="openDialog('supplement', claim)"
            >
              {{ MESSAGES.VERIFY_ACTION_SUPPLEMENT }}
            </button>
            <button
              v-if="actionsFor(claim).includes('approve')"
              class="verify__btn verify__btn--primary"
              type="button"
              @click="openDialog('approve', claim)"
            >
              {{ MESSAGES.VERIFY_ACTION_APPROVE }}
            </button>
            <button
              v-if="actionsFor(claim).includes('reject')"
              class="verify__btn verify__btn--danger"
              type="button"
              @click="openDialog('reject', claim)"
            >
              {{ MESSAGES.VERIFY_ACTION_REJECT }}
            </button>
          </div>
        </li>
      </ul>

      <div class="verify__footer">
        <RouterLink class="verify__link" :to="MY_ITEMS_ROUTE">{{ MESSAGES.VERIFY_BACK }}</RouterLink>
      </div>
    </template>

    <!-- 弹层：要求补充 / 拒绝填原因，通过二次确认 -->
    <div v-if="dialog" class="verify__mask" role="dialog" aria-modal="true" @click.self="closeDialog">
      <div class="verify__dialog">
        <h2 class="verify__dialog-title">{{ dialogTitle }}</h2>

        <template v-if="dialog.kind === 'approve'">
          <p class="verify__dialog-text">{{ MESSAGES.VERIFY_CONFIRM_APPROVE_DESC }}</p>
          <p class="verify__dialog-applicant">
            {{ MESSAGES.VERIFY_APPLICANT }}：{{ dialog.claim.applicantName || MESSAGES.VERIFY_UNKNOWN_APPLICANT }}
          </p>
        </template>

        <template v-else>
          <div class="verify__field">
            <label class="verify__label" for="verify-reason">{{ MESSAGES.VERIFY_REASON_LABEL }}</label>
            <textarea
              id="verify-reason"
              v-model="reason"
              class="verify__textarea"
              rows="3"
              :maxlength="CLAIM_REASON_MAX"
              :placeholder="dialog.kind === 'cancel' ? MESSAGES.VERIFY_CANCEL_REASON : dialog.kind === 'supplement'
                ? MESSAGES.VERIFY_SUPPLEMENT_PLACEHOLDER
                : MESSAGES.VERIFY_REJECT_PLACEHOLDER"
              :disabled="submitting"
            />
            <span class="verify__hint">
              {{ MESSAGES.VERIFY_REASON_HINT }}
              <span class="verify__count">{{ formatCharCount(reason.length, CLAIM_REASON_MAX) }}</span>
            </span>
          </div>
          <label v-if="dialog.kind === 'cancel'" class="verify__dialog-text">
            <input v-model="custody" type="checkbox" :disabled="submitting" />
            {{ MESSAGES.VERIFY_CANCEL_CONFIRM }}
          </label>
        </template>
        <p v-if="reasonError" class="verify__error" role="alert">{{ reasonError }}</p>

        <div class="verify__dialog-actions">
          <button class="verify__btn" type="button" :disabled="submitting" @click="closeDialog">
            {{ MESSAGES.VERIFY_CANCEL }}
          </button>
          <button
            class="verify__btn verify__btn--primary"
            type="button"
            :disabled="submitting"
            @click="onConfirm"
          >
            {{ submitting ? MESSAGES.VERIFY_SUBMITTING : confirmText }}
          </button>
        </div>
      </div>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import StatusTag from '@/components/StatusTag.vue'
import { approveClaim, cancelClaim, fetchItemClaims, rejectClaim, requestClaimSupplement } from '@/api/claims'
import { fetchItemDetail } from '@/api/items'
import type { Claim, ItemDetail } from '@/api/types'
import { CLAIM_REASON_MAX, MY_ITEMS_ROUTE, USE_MOCK } from '@/constants/config'
import { MESSAGES, formatCharCount } from '@/constants/messages'
import { ItemStatus, ClaimStatus } from '@/constants/status'
import { ApiError } from '@/utils/request'
import { formatDate, formatDateTime } from '@/utils/time'
import { toast } from '@/utils/toast'

type DialogKind = 'supplement' | 'approve' | 'reject' | 'cancel'

interface DialogState {
  kind: DialogKind
  claim: Claim
}

const route = useRoute()
/** 路由参数可能是 string[]（重复段），统一收敛成单值 */
const itemId = computed(() => {
  const raw = route.params.id
  return Array.isArray(raw) ? (raw[0] ?? '') : raw
})

const item = ref<ItemDetail | null>(null)
const claimsOfItem = ref<Claim[]>([])
const loading = ref(false)
const errorText = ref('')

const dialog = ref<DialogState | null>(null)
const reason = ref('')
const custody = ref(false)
const reasonError = ref('')
const submitting = ref(false)

/** 物品仍待认领才能核验：进入处理中/交接后，白名单里没有从别的状态再加申请的边 */
const canOperate = computed(() => item.value?.itemStatus === ItemStatus.AVAILABLE)

/**
 * 锁住的提示按阶段区分：待交接时已经不是「在处理认领」，而是选定了人、等线下交接，
 * 沿用「认领处理中」会被读成「还在核验，等一会儿就能改判」。
 */
const lockedTip = computed(() =>
  item.value?.itemStatus === ItemStatus.PENDING_HANDOVER
    ? MESSAGES.VERIFY_ACTION_LOCKED_HANDOVER
    : MESSAGES.VERIFY_ACTION_LOCKED,
)

/** 认领处理中/待交接才谈得上预约，其余状态不给入口，免得点进去被服务端拦 */
const canArrange = computed(
  () =>
    item.value?.itemStatus === ItemStatus.CLAIMING ||
    item.value?.itemStatus === ItemStatus.PENDING_HANDOVER,
)

/** 三颗按钮按 04-status.md §4 的白名单给，不在这里自由发挥 */
function actionsFor(claim: Claim): DialogKind[] {
  if (!USE_MOCK && canArrange.value && !item.value?.handoverDisputed && claim.claimStatus === ClaimStatus.SELECTED) {
    return ['cancel']
  }
  if (!canOperate.value) return []
  if (claim.claimStatus === ClaimStatus.PENDING_VERIFY) return ['supplement', 'approve', 'reject']
  // 待补充必须先补充回到待核验才能通过，这里只留「拒绝」
  if (claim.claimStatus === ClaimStatus.PENDING_SUPPLEMENT) return ['reject']
  return []
}

const dialogTitle = computed(() => {
  if (!dialog.value) return ''
  if (dialog.value.kind === 'cancel') return MESSAGES.VERIFY_CANCEL_CLAIM
  if (dialog.value.kind === 'approve') return MESSAGES.VERIFY_CONFIRM_APPROVE_TITLE
  if (dialog.value.kind === 'supplement') return MESSAGES.VERIFY_SUPPLEMENT_TITLE
  return MESSAGES.VERIFY_REJECT_TITLE
})

const confirmText = computed(() => {
  if (!dialog.value) return MESSAGES.VERIFY_SUBMIT
  return dialog.value.kind === 'approve' ? MESSAGES.VERIFY_CONFIRM_APPROVE_OK : MESSAGES.VERIFY_SUBMIT
})

async function load(): Promise<void> {
  loading.value = true
  errorText.value = ''
  try {
    // 发布者视角取详情，才带 hiddenFeature；非发布者后端会拦在前面
    const [detail, list] = await Promise.all([
      fetchItemDetail(itemId.value, 'publisher', { silent: true }),
      fetchItemClaims(itemId.value, { silent: true }),
    ])
    item.value = detail
    claimsOfItem.value = list
  } catch (error) {
    errorText.value =
      error instanceof ApiError ? error.message : MESSAGES.VERIFY_LOAD_FAILED
  } finally {
    loading.value = false
  }
}

function openDialog(kind: DialogKind, claim: Claim): void {
  dialog.value = { kind, claim }
  custody.value = false
  reason.value = ''
  reasonError.value = ''
}

function closeDialog(): void {
  if (submitting.value) return
  dialog.value = null
  reason.value = ''
  reasonError.value = ''
}

/** 原因校验走服务端同一口径：前端只做一次提前拦截，不替代后端 */
async function onConfirm(): Promise<void> {
  if (!dialog.value) return
  const current = dialog.value
  if (current.kind === 'cancel' && !custody.value) {
    reasonError.value = '请先核实物品仍在手中。若可能已经交出，请上报交接异常。'
    return
  }

  if (current.kind !== 'approve') {
    const trimmed = reason.value.trim()
    if (!trimmed) {
      reasonError.value = MESSAGES.VERIFY_REASON_REQUIRED
      return
    }
    if ([...trimmed].length > CLAIM_REASON_MAX) {
      reasonError.value = MESSAGES.VERIFY_REASON_TOO_LONG
      return
    }
  }

  submitting.value = true
  reasonError.value = ''
  try {
    if (current.kind === 'cancel') {
      await cancelClaim(current.claim.id, { reason: reason.value.trim(), custodyConfirmed: custody.value }, { silent: true })
      toast.success(MESSAGES.VERIFY_CANCEL_DONE)
    } else if (current.kind === 'approve') {
      const updated = await approveClaim(current.claim.id, { silent: true })
      applyUpdated(updated)
      toast.success(MESSAGES.VERIFY_APPROVED)
    } else if (current.kind === 'supplement') {
      const updated = await requestClaimSupplement(
        current.claim.id,
        { reason: reason.value.trim() },
        { silent: true },
      )
      applyUpdated(updated)
      toast.success(MESSAGES.VERIFY_SUPPLEMENT_DONE)
    } else {
      const updated = await rejectClaim(
        current.claim.id,
        { reason: reason.value.trim() },
        { silent: true },
      )
      applyUpdated(updated)
      toast.success(MESSAGES.VERIFY_REJECTED)
    }
    dialog.value = null
    reason.value = ''
    // 通过会连带改物品状态与其他申请状态，重新拉一遍最稳
    await load()
  } catch (error) {
    reasonError.value = error instanceof ApiError ? error.message : MESSAGES.VERIFY_LOAD_FAILED
  } finally {
    submitting.value = false
  }
}

/** 先就地更新，再整体刷新；网络慢时按钮态不会闪回 */
function applyUpdated(updated: Claim): void {
  const index = claimsOfItem.value.findIndex((claim) => claim.id === updated.id)
  if (index >= 0) claimsOfItem.value[index] = { ...claimsOfItem.value[index], ...updated }
}

onMounted(() => {
  void load()
})
</script>

<style scoped>
.verify {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-lg);
  max-width: 880px;
  margin: 0 auto;
  padding: var(--lf-spacing-lg) var(--lf-spacing-md);
}

.verify__head {
  display: flex;
  gap: var(--lf-spacing-md);
  align-items: flex-start;
  justify-content: space-between;
}

.verify__title {
  margin: 0 0 var(--lf-spacing-sm);
  font-size: 24px;
  font-weight: 600;
  line-height: 1.4;
}

.verify__desc {
  margin: 0;
  color: var(--lf-color-text-muted);
  font-size: 16px;
  line-height: 1.6;
}

.verify__footer {
  display: flex;
  justify-content: center;
  margin-top: var(--lf-spacing-lg);
}

.verify__link {
  flex: none;
  padding: 12px 22px;
  border: 1px solid var(--lf-color-primary);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-primary);
  color: #fff;
  font-size: 16px;
  line-height: 1.4;
  text-decoration: none;
}

.verify__link:hover {
  background: var(--lf-color-primary-hover);
  border-color: var(--lf-color-primary-hover);
}

.verify__state {
  padding: var(--lf-spacing-lg);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font-size: 16px;
  text-align: center;
}

.verify__state--error {
  border-color: var(--lf-color-danger-border);
  color: var(--lf-color-danger);
}

.verify__item {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-sm);
  padding: var(--lf-spacing-md);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
}

.verify__item-row {
  display: flex;
  gap: var(--lf-spacing-sm);
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
}

.verify__item-title {
  font-size: 20px;
  font-weight: 600;
}

.verify__hidden {
  display: block;
  margin: 0;
  padding: var(--lf-spacing-sm) 12px;
  border-radius: var(--lf-radius-sm);
  background: rgb(183 121 31 / 8%);
  color: var(--lf-color-text-secondary);
  font-size: 17px;
  line-height: 1.7;
}

.verify__hidden-label {
  display: inline;
  margin-right: 6px;
  color: var(--lf-color-warning);
  font-weight: 600;
}

.verify__hidden-scope {
  display: inline;
  margin-right: 8px;
  color: var(--lf-color-warning);
  font-size: 17px;
}

.verify__hidden-text {
  display: inline;
  color: var(--lf-color-text);
  font-size: 18px;
  font-weight: 400;
  line-height: 1.6;
}

.verify__locked {
  margin: 0;
  color: var(--lf-color-text-muted);
  font-size: 16px;
}

/* RouterLink 用按钮样式时去掉下划线，与相邻 button 视觉一致 */
.verify__appt {
  align-self: flex-start;
  text-decoration: none;
}

.verify__list {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-md);
  margin: 0;
  padding: 0;
  list-style: none;
}

.verify__card {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-xs);
  padding: var(--lf-spacing-lg);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
}

.verify__card-head {
  display: flex;
  gap: var(--lf-spacing-sm);
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
}

.verify__applicant {
  font-size: 17px;
}

.verify__meta {
  margin: 0;
  color: var(--lf-color-text-muted);
  font-size: 16px;
}

.verify__detail {
  display: flex;
  gap: var(--lf-spacing-lg);
  margin: 0;
  flex-wrap: wrap;
}

.verify__detail dt {
  color: var(--lf-color-text-muted);
  font-size: 16px;
}

.verify__detail dd {
  margin: 0;
  color: var(--lf-color-text);
  font-size: 17px;
}

.verify__answer {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: var(--lf-spacing-sm) 10px;
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-bg);
}

.verify__answer-label {
  color: var(--lf-color-text-muted);
  font-size: 16px;
}

.verify__answer-text {
  margin: 0;
  color: var(--lf-color-text);
  font-size: 17px;
  line-height: 1.7;
  white-space: pre-wrap;
}

.verify__reason {
  margin: 0;
  padding: var(--lf-spacing-sm) 10px;
  border-radius: var(--lf-radius-sm);
  background: rgb(192 57 43 / 5%);
  color: var(--lf-color-danger);
  font-size: 16px;
  line-height: 1.6;
}

.verify__reason--ask {
  background: rgb(183 121 31 / 8%);
  color: var(--lf-color-warning);
}

.verify__actions {
  display: flex;
  gap: var(--lf-spacing-sm);
  margin-top: var(--lf-spacing-xs);
  flex-wrap: wrap;
}

.verify__btn {
  padding: 12px 20px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font-size: 16px;
  line-height: 1.4;
  cursor: pointer;
}

.verify__btn:hover:not(:disabled) {
  border-color: var(--lf-color-primary);
  color: var(--lf-color-primary);
}

.verify__btn--primary {
  border-color: var(--lf-color-primary);
  background: var(--lf-color-primary);
  color: #fff;
}

.verify__btn--primary:hover:not(:disabled) {
  background: var(--lf-color-primary-hover);
  color: #fff;
}

.verify__btn--danger {
  border-color: var(--lf-color-danger-border);
  color: var(--lf-color-danger);
}

.verify__btn--danger:hover:not(:disabled) {
  border-color: var(--lf-color-danger);
  color: var(--lf-color-danger);
}

.verify__btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.verify__mask {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--lf-spacing-md);
  background: rgb(15 23 42 / 45%);
  z-index: 30;
}

.verify__dialog {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-sm);
  width: min(480px, 100%);
  padding: var(--lf-spacing-lg);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
  box-shadow: 0 12px 40px rgb(15 23 42 / 22%);
}

.verify__dialog-title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
}

.verify__dialog-text {
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: 16px;
  line-height: 1.7;
}

.verify__dialog-applicant {
  margin: 0;
  font-weight: 600;
  font-size: 17px;
}

.verify__field {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-xs);
}

.verify__label {
  color: var(--lf-color-text-secondary);
  font-size: 16px;
}

.verify__textarea {
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font: inherit;
  line-height: 1.6;
  resize: vertical;
}

.verify__textarea:focus {
  border-color: var(--lf-color-primary);
  outline: 2px solid rgb(37 99 235 / 18%);
}

.verify__hint {
  display: flex;
  gap: var(--lf-spacing-sm);
  justify-content: space-between;
  color: var(--lf-color-text-muted);
  font-size: 16px;
  line-height: 1.5;
}

.verify__count {
  flex: none;
}

.verify__error {
  margin: 0;
  padding: var(--lf-spacing-sm) 10px;
  border: 1px solid var(--lf-color-danger-border);
  border-radius: var(--lf-radius-sm);
  color: var(--lf-color-danger);
  font-size: 16px;
  line-height: 1.5;
}

.verify__dialog-actions {
  display: flex;
  gap: var(--lf-spacing-sm);
  justify-content: flex-end;
}

@media (max-width: 640px) {
  .verify__head {
    flex-direction: column;
  }
}
</style>
