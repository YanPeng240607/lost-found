<!--
  现场交接与确认领取（/handovers/:id，LF-028）

  路由里的 :id 是 **交接单 id**（预约被接受时由服务端生成，随预约返回 handoverId）。
  单据状态不存枚举，按事实推导：未开始 / 待核销 / 已核销（04-status §10）。

  口径（《规格》§5.1.9、§5.3.4）：
  - 交接码只对发布者展示明文，寻找者与管理员都拿不到；
  - 过期或输错由发布者重新生成，旧码立即失效；限制尝试次数，成功后不能重复核销；
  - 寻找者确认领取前必须二次确认，文案说明「确认表示已实际收到物品，请勿提前操作」；
  - 页面卡住先刷新查询结果，重复提交走同一 Idempotency-Key，不产生第二条交接记录；
  - 未核销不得标记已归还：本页只反映服务端结果，不自己做状态推断。
-->
<template>
  <main class="page hdv" data-page="handover">
    <header class="hdv__head">
      <div>
        <h1 class="hdv__title">{{ MESSAGES.HANDOVER_TITLE }}</h1>
        <p class="hdv__desc">{{ MESSAGES.HANDOVER_DESC }}</p>
      </div>
    </header>

    <p v-if="loading" class="hdv__state">{{ MESSAGES.HANDOVER_LOADING }}</p>

    <div v-else-if="errorText" class="hdv__state hdv__state--error" role="alert">
      <p>{{ errorText }}</p>
      <button class="hdv__btn hdv__btn--primary" type="button" @click="load">
        {{ MESSAGES.HALL_RETRY }}
      </button>
    </div>

    <template v-else-if="handover">
      <section class="hdv__item">
        <div class="hdv__item-row">
          <RouterLink class="hdv__item-title" :to="`/items/${handover.itemId}`">
            {{ handover.itemTitle || MESSAGES.HANDOVER_ITEM_GONE }}
          </RouterLink>
          <span class="hdv__badge" :class="`hdv__badge--${badgeTone}`">{{ badgeText }}</span>
        </div>
        <p v-if="appointmentText" class="hdv__appointment">
          <span class="hdv__appointment-label">{{ MESSAGES.HANDOVER_APPOINTMENT }}</span>
          {{ appointmentText }}
        </p>
      </section>

      <!-- 争议冻结提示优先于只读提示：冻结期间双方都不能核销或重新生成码 -->
      <p v-if="disputed" class="hdv__banner hdv__banner--warning">
        {{ MESSAGES.HANDOVER_DISPUTED_TIP }}
      </p>
      <p v-else-if="role === 'other'" class="hdv__banner">{{ MESSAGES.HANDOVER_ADMIN_READONLY }}</p>

      <!-- 已核销：双方看到同一结果，码不再展示 -->
      <section v-if="redeemed" class="hdv__done">
        <h2 class="hdv__section-title">{{ MESSAGES.HANDOVER_DONE }}</h2>
        <p class="hdv__hint">{{ MESSAGES.HANDOVER_DONE_DESC }}</p>
        <dl class="hdv__detail">
          <div>
            <dt>{{ MESSAGES.HANDOVER_DONE_AT }}</dt>
            <dd>{{ doneText }}</dd>
          </div>
          <div>
            <dt>{{ MESSAGES.HANDOVER_DONE_ITEM }}</dt>
            <dd>{{ MESSAGES.HANDOVER_REDEEMED_STATUS }}</dd>
          </div>
        </dl>
        <div class="hdv__actions">
          <button
            v-if="role !== 'other' && !USE_MOCK"
            class="hdv__btn"
            type="button"
            @click="reportDialog = true"
          >
            {{ MESSAGES.HANDOVER_APPEAL }}
          </button>
        </div>
      </section>

      <!-- 发布者：开始交接 / 展示交接码 / 重新生成 -->
      <section v-else-if="role === 'publisher'" class="hdv__panel">
        <h2 class="hdv__section-title">{{ MESSAGES.HANDOVER_SECTION_CODE }}</h2>

        <template v-if="showCode">
          <p class="hdv__code" data-testid="handover-code">{{ handover.code }}</p>
          <p class="hdv__hint">{{ MESSAGES.HANDOVER_CODE_HINT }}</p>
          <p class="hdv__meta">{{ MESSAGES.HANDOVER_CODE_EXPIRES_AT }} {{ expiresText }}</p>
          <p v-if="attemptsLeft !== null" class="hdv__meta">
            {{ MESSAGES.HANDOVER_ATTEMPTS_LEFT }}：{{ attemptsLeft }}
            {{ MESSAGES.HANDOVER_ATTEMPTS_UNIT }}
          </p>
          <p v-if="attemptsLeft === 0" class="hdv__error">{{ MESSAGES.HANDOVER_ATTEMPTS_USED }}</p>
        </template>

        <template v-else>
          <p class="hdv__state-text">
            {{ !started ? MESSAGES.HANDOVER_NOT_STARTED : codeExpired ? MESSAGES.HANDOVER_CODE_EXPIRED : '交接已开始，可重新查看当前交接码' }}
          </p>
          <p class="hdv__hint">{{ MESSAGES.HANDOVER_START_HINT }}</p>
          <p v-if="attemptsLeft === 0" class="hdv__error">{{ MESSAGES.HANDOVER_ATTEMPTS_USED }}</p>
        </template>

        <p v-if="panelError" class="hdv__error" role="alert">{{ panelError }}</p>

        <div class="hdv__actions">
          <button
            v-if="!started || (!showCode && !codeExpired && attemptsLeft !== 0)"
            class="hdv__btn hdv__btn--primary"
            type="button"
            :disabled="submitting || disputed"
            @click="doStart"
          >
            {{ submitting ? MESSAGES.HANDOVER_STARTING : started ? '查看当前交接码' : MESSAGES.HANDOVER_START }}
          </button>
          <button
            v-else
            class="hdv__btn"
            type="button"
            :disabled="submitting || disputed"
            @click="doRefresh"
          >
            {{ submitting ? MESSAGES.HANDOVER_CODE_REFRESHING : MESSAGES.HANDOVER_CODE_REFRESH }}
          </button>
        </div>
      </section>

      <!-- 寻找者：输入交接码并确认领取 -->
      <section v-else-if="role === 'finder'" class="hdv__panel">
        <h2 class="hdv__section-title">{{ MESSAGES.HANDOVER_SECTION_REDEEM }}</h2>

        <p v-if="!started" class="hdv__state-text">{{ MESSAGES.HANDOVER_FINDER_WAIT }}</p>

        <template v-else>
          <p class="hdv__hint">{{ MESSAGES.HANDOVER_FINDER_DESC }}</p>
          <p v-if="attemptsLeft !== null" class="hdv__meta">
            {{ MESSAGES.HANDOVER_ATTEMPTS_LEFT }}：{{ attemptsLeft }}
            {{ MESSAGES.HANDOVER_ATTEMPTS_UNIT }}
          </p>
          <p v-if="codeExpired" class="hdv__error">{{ MESSAGES.HANDOVER_CODE_EXPIRED }}</p>
          <p v-if="attemptsLeft === 0" class="hdv__error">{{ MESSAGES.HANDOVER_ATTEMPTS_USED }}</p>

          <label class="hdv__field" for="hdv-code">
            <span class="hdv__label">{{ MESSAGES.HANDOVER_CODE_LABEL }}</span>
            <input
              id="hdv-code"
              v-model="code"
              class="hdv__input hdv__input--code"
              type="text"
              inputmode="numeric"
              autocomplete="one-time-code"
              :maxlength="HANDOVER_CODE_LENGTH"
              :placeholder="MESSAGES.HANDOVER_CODE_PLACEHOLDER"
              :disabled="!canRedeem || submitting"
              @input="onCodeInput"
            />
          </label>

          <p v-if="formError" class="hdv__error" role="alert">{{ formError }}</p>

          <div class="hdv__actions">
            <button
              class="hdv__btn hdv__btn--primary"
              type="button"
              :disabled="!canRedeem || submitting"
              @click="openConfirm"
            >
              {{ submitting ? MESSAGES.HANDOVER_SUBMITTING : MESSAGES.HANDOVER_SUBMIT }}
            </button>
          </div>
        </template>
      </section>

      <footer class="hdv__footer">
        <RouterLink class="hdv__btn hdv__btn--back" :to="`/appointments/${handover.itemId}`">
          {{ MESSAGES.HANDOVER_BACK }}
        </RouterLink>
      </footer>

      <!-- 争议冻结：必须直接展示，不能折叠 -->
      <section v-if="disputed" class="hdv__panel">
        <h2 class="hdv__section-title">{{ MESSAGES.HANDOVER_ABNORMAL_TITLE }}</h2>
        <p class="hdv__hint">{{ MESSAGES.HANDOVER_DISPUTED_TIP }}</p>
        <form v-if="handover.statementReportId" class="hdv__field" @submit.prevent="submitStatement">
          <label for="statement">{{ MESSAGES.STATEMENT_LABEL }}</label>
          <textarea id="statement" v-model="statement" class="hdv__input" :maxlength="REPORT_DESCRIPTION_MAX" rows="3" required />
          <p v-if="statementError" class="hdv__error" role="alert">{{ statementError }}</p>
          <button class="hdv__btn" type="submit" :disabled="submitting || !statement.trim()">
            {{ MESSAGES.STATEMENT_SUBMIT }}
          </button>
        </form>
      </section>

      <!-- 交接异常（LF-029）：双方可提交，默认收起，点击后展开；已完成或旁观者不给入口 -->
      <template v-else-if="(role === 'publisher' || role === 'finder') && !redeemed">
        <div v-if="!showAbnormal" class="hdv__actions hdv__actions--center">
          <button
            class="hdv__btn hdv__btn--warning"
            type="button"
            :disabled="submitting"
            @click="showAbnormal = true"
          >
            {{ MESSAGES.HANDOVER_ABNORMAL_ENTRY }}
          </button>
        </div>
        <section v-else class="hdv__panel">
          <h2 class="hdv__section-title">{{ MESSAGES.HANDOVER_ABNORMAL_TITLE }}</h2>
          <p class="hdv__hint">{{ MESSAGES.HANDOVER_ABNORMAL_DESC }}</p>
          <div class="hdv__actions">
            <button
              class="hdv__btn hdv__btn--warning"
              type="button"
              :disabled="submitting"
              @click="reportDialog = true"
            >
              {{ MESSAGES.HANDOVER_ABNORMAL_ENTRY }}
            </button>
          </div>
          <form v-if="handover.statementReportId" class="hdv__field" @submit.prevent="submitStatement">
            <label for="statement">{{ MESSAGES.STATEMENT_LABEL }}</label>
            <textarea id="statement" v-model="statement" class="hdv__input" :maxlength="REPORT_DESCRIPTION_MAX" rows="3" required />
            <p v-if="statementError" class="hdv__error" role="alert">{{ statementError }}</p>
            <button class="hdv__btn" type="submit" :disabled="submitting || !statement.trim()">
              {{ MESSAGES.STATEMENT_SUBMIT }}
            </button>
          </form>
        </section>
      </template>
    </template>

    <!-- 提交交接异常：与核销二次确认互不干扰，不会同时打开 -->
    <ReportDialog
      v-if="reportDialog && handover"
      :mode="redeemed ? 'appeal' : 'abnormal'"
      :handover-id="handover.id"
      :item-id="handover.itemId"
      @close="reportDialog = false"
      @submitted="onReported"
    />

    <!-- 二次确认：核销不可撤销，先把话说清楚 -->
    <div v-if="dialog" class="hdv__mask" role="dialog" aria-modal="true" @click.self="closeDialog">
      <div class="hdv__dialog">
        <h2 class="hdv__dialog-title">{{ MESSAGES.HANDOVER_CONFIRM_TITLE }}</h2>
        <p class="hdv__dialog-text">{{ MESSAGES.HANDOVER_CONFIRM_DESC }}</p>
        <p v-if="dialogError" class="hdv__error" role="alert">{{ dialogError }}</p>
        <div class="hdv__dialog-actions">
          <button class="hdv__btn" type="button" :disabled="submitting" @click="closeDialog">
            {{ MESSAGES.HANDOVER_CONFIRM_CANCEL }}
          </button>
          <button
            class="hdv__btn hdv__btn--primary"
            type="button"
            :disabled="submitting"
            @click="confirmRedeem"
          >
            {{ MESSAGES.HANDOVER_CONFIRM_OK }}
          </button>
        </div>
      </div>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import {
  HANDOVER_ERROR_MESSAGE,
  fetchHandover,
  redeemHandover,
  refreshHandoverCode,
  startHandover,
} from '@/api/handovers'
import { addStatement } from '@/api/reports'
import type { Handover } from '@/api/types'
import ReportDialog from '@/components/ReportDialog.vue'
import { HANDOVER_CODE_LENGTH, REPORT_DESCRIPTION_MAX, USE_MOCK } from '@/constants/config'
import { MESSAGES } from '@/constants/messages'
import { ApiError } from '@/utils/request'
import { sessionState } from '@/utils/session'
import { formatDateTime, formatDateTimeRange } from '@/utils/time'
import { toast } from '@/utils/toast'

const route = useRoute()
/** 路由参数可能是 string[]（重复段），统一收敛成单值 */
const handoverId = computed(() => {
  const raw = route.params.id
  return Array.isArray(raw) ? (raw[0] ?? '') : raw
})

const handover = ref<Handover | null>(null)
const loading = ref(false)
const errorText = ref('')

const submitting = ref(false)
const panelError = ref('')
const formError = ref('')
const statement = ref('')
const statementError = ref('')
const code = ref('')
const dialog = ref(false)
const dialogError = ref('')
/** 提交交接异常弹层；核销二次确认仍用上面的 dialog */
const reportDialog = ref(false)
/** 非争议异常区默认收起，点击「提交交接异常」后展开 */
const showAbnormal = ref(false)

const myId = computed(() => sessionState.value?.user.id ?? 0)

/** 我在这张交接单里是哪一方（管理员两栏都不算，只读） */
const role = computed<'publisher' | 'finder' | 'other'>(() => {
  const record = handover.value
  if (!record) return 'other'
  if (record.publisherId === myId.value) return 'publisher'
  if (record.applicantId === myId.value) return 'finder'
  return 'other'
})

const started = computed(() => Boolean(handover.value?.startedAt))
const redeemed = computed(() => Boolean(handover.value?.redeemedAt))
/** 一方提交交接异常后服务端写 disputedAt：本单冻结，物品状态不动（04-status §5） */
const disputed = computed(() => Boolean(handover.value?.disputedAt))
const attemptsLeft = computed<number | null>(() => handover.value?.codeAttemptsLeft ?? null)

const now = ref(Date.now())
const tick = window.setInterval(() => { now.value = Date.now() }, 1000)
onUnmounted(() => window.clearInterval(tick))
const codeExpired = computed(() => {
  const expiresAt = handover.value?.codeExpiresAt
  if (!expiresAt) return false
  return Date.parse(expiresAt) <= now.value
})

const showCode = computed(
  () => role.value === 'publisher' && !disputed.value && Boolean(handover.value?.code) && !codeExpired.value,
)

const canRedeem = computed(
  () =>
    role.value === 'finder' &&
    started.value &&
    !redeemed.value &&
    !disputed.value &&
    !codeExpired.value &&
    (attemptsLeft.value ?? 0) > 0,
)

const badgeText = computed(() => {
  if (redeemed.value) return MESSAGES.HANDOVER_STATUS_DONE
  if (disputed.value) return MESSAGES.HANDOVER_DISPUTED_BADGE
  if (started.value) return MESSAGES.HANDOVER_STATUS_PENDING
  return MESSAGES.HANDOVER_STATUS_NOT_STARTED
})

const badgeTone = computed(() => {
  if (redeemed.value) return 'success'
  if (disputed.value) return 'warning'
  if (started.value) return 'info'
  return 'muted'
})

const appointmentText = computed(() => {
  const record = handover.value
  if (!record?.startAt || !record?.endAt) return ''
  const range = formatDateTimeRange(record.startAt, record.endAt)
  return record.place ? `${range} · ${record.place}` : range
})

const expiresText = computed(() =>
  handover.value?.codeExpiresAt ? formatDateTime(handover.value.codeExpiresAt) : '',
)

const doneText = computed(() =>
  handover.value?.redeemedAt ? formatDateTime(handover.value.redeemedAt) : '',
)

async function load(): Promise<void> {
  if (!handoverId.value) {
    errorText.value = MESSAGES.HANDOVER_LOAD_FAILED
    return
  }
  loading.value = true
  errorText.value = ''
  try {
    handover.value = await fetchHandover(handoverId.value, { silent: true })
  } catch (error) {
    errorText.value = error instanceof ApiError ? error.message : MESSAGES.HANDOVER_LOAD_FAILED
  } finally {
    loading.value = false
  }
}

/** 异常提交成功：重拉交接单，disputedAt 到位后页面原地进入冻结态 */
async function onReported(): Promise<void> {
  await load()
}

/** 失败后静默刷新，把剩余次数等状态对齐，不打断页面 */
async function reloadSilently(): Promise<void> {
  try {
    handover.value = await fetchHandover(handoverId.value, { silent: true })
  } catch {
    // 刷新失败不覆盖当前界面，用户可手动点「刷新结果」
  }
}

async function submitStatement() {
  if (submitting.value || !handover.value?.statementReportId) return
  submitting.value = true
  statementError.value = ''
  try {
    await addStatement(handover.value.statementReportId, statement.value.trim())
    statement.value = ''
    toast.success(MESSAGES.STATEMENT_DONE)
    await load()
  } catch (error) {
    statementError.value = error instanceof ApiError ? error.message : MESSAGES.UNKNOWN_ERROR
  } finally {
    submitting.value = false
  }
}

async function doStart(): Promise<void> {
  if (submitting.value) return
  submitting.value = true
  panelError.value = ''
  try {
    handover.value = await startHandover(handoverId.value, { silent: true })
    toast.success(MESSAGES.HANDOVER_STARTED)
  } catch (error) {
    panelError.value = error instanceof ApiError ? error.message : MESSAGES.HANDOVER_LOAD_FAILED
  } finally {
    submitting.value = false
  }
}

async function doRefresh(): Promise<void> {
  if (submitting.value) return
  submitting.value = true
  panelError.value = ''
  try {
    handover.value = await refreshHandoverCode(handoverId.value, { silent: true })
    code.value = ''
    toast.success(MESSAGES.HANDOVER_CODE_REFRESHED)
  } catch (error) {
    panelError.value = error instanceof ApiError ? error.message : MESSAGES.HANDOVER_LOAD_FAILED
  } finally {
    submitting.value = false
  }
}

/** 只收数字：现场输入法可能带空格/字母，直接过滤掉，减少无意义的失败次数 */
function onCodeInput(): void {
  code.value = code.value.replace(/\D/g, '').slice(0, HANDOVER_CODE_LENGTH)
}

function openConfirm(): void {
  formError.value = ''
  if (!code.value) {
    formError.value = MESSAGES.HANDOVER_CODE_REQUIRED
    return
  }
  if (code.value.length !== HANDOVER_CODE_LENGTH) {
    formError.value = MESSAGES.HANDOVER_CODE_FORMAT
    return
  }
  dialogError.value = ''
  dialog.value = true
}

function closeDialog(): void {
  if (submitting.value) return
  dialog.value = false
  dialogError.value = ''
}

async function confirmRedeem(): Promise<void> {
  const record = handover.value
  if (!record || submitting.value) return

  submitting.value = true
  dialogError.value = ''
  try {
    handover.value = await redeemHandover(
      { handoverId: record.id, code: code.value, confirmedReceived: true },
      { silent: true },
    )
    code.value = ''
    dialog.value = false
    toast.success(MESSAGES.HANDOVER_DONE)
  } catch (error) {
    if (error instanceof ApiError) {
      dialogError.value = error.message || HANDOVER_ERROR_MESSAGE[error.code] || ''
    } else {
      dialogError.value = MESSAGES.HANDOVER_LOAD_FAILED
    }
    // 码错误会扣次数、已核销要转完成态：都靠重新查询对齐
    await reloadSilently()
    if (redeemed.value) {
      code.value = ''
      dialog.value = false
      dialogError.value = ''
    }
  } finally {
    submitting.value = false
  }
}

onMounted(() => {
  void load()
})
</script>

<style scoped>
.hdv {
  --lf-font-size-xs: 14px;
  --lf-font-size-sm: 15px;
  --lf-font-size-base: 16px;
  --lf-font-size-md: 17px;
  --lf-font-size-lg: 18px;
  --lf-font-size-xl: 24px;
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-lg);
  max-width: 880px;
  margin: 0 auto;
  padding: var(--lf-spacing-lg) var(--lf-spacing-md);
}

.hdv__head {
  display: flex;
  gap: var(--lf-spacing-md);
  align-items: flex-start;
  justify-content: space-between;
}

.hdv__title {
  margin: 0 0 var(--lf-spacing-xs);
  font-size: var(--lf-font-size-xl);
}

.hdv__desc {
  margin: 0;
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
  line-height: 1.6;
}

.hdv__footer {
  display: flex;
  justify-content: center;
  margin-top: var(--lf-spacing-xs);
}

.hdv__actions--center {
  justify-content: center;
}

.hdv__btn--back {
  text-decoration: none;
}

.hdv__state {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-sm);
  padding: var(--lf-spacing-lg);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
  text-align: center;
}

.hdv__state--error {
  border-color: var(--lf-color-danger-border);
  color: var(--lf-color-danger);
}

.hdv__state p {
  margin: 0;
}

.hdv__item {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-sm);
  padding: var(--lf-spacing-md);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
}

.hdv__item-row {
  display: flex;
  gap: var(--lf-spacing-sm);
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
}

.hdv__item-title {
  font-size: 19px;
  font-weight: 600;
}

.hdv__badge {
  padding: 2px 10px;
  border: 1px solid var(--lf-color-border);
  border-radius: 999px;
  background: var(--lf-color-bg);
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-xs);
}

.hdv__badge--info {
  border-color: rgb(37 99 235 / 22%);
  background: rgb(37 99 235 / 6%);
  color: var(--lf-color-primary);
}

.hdv__badge--success {
  border-color: rgb(31 122 77 / 22%);
  background: rgb(31 122 77 / 6%);
  color: var(--lf-color-success);
}

.hdv__badge--warning {
  border-color: var(--lf-color-warning);
  background: var(--lf-color-bg);
  color: var(--lf-color-warning);
}

.hdv__appointment {
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-base);
}

.hdv__appointment-label {
  margin-right: 6px;
  color: var(--lf-color-text-muted);
}

.hdv__banner {
  margin: 0;
  padding: var(--lf-spacing-sm) var(--lf-spacing-md);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-bg);
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.hdv__banner--warning {
  border-color: var(--lf-color-warning);
  color: var(--lf-color-warning);
}

.hdv__panel,
.hdv__done {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-sm);
  padding: var(--lf-spacing-lg);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
}

.hdv__section-title {
  margin: 0;
  font-size: var(--lf-font-size-md);
}

.hdv__code {
  margin: 0;
  padding: var(--lf-spacing-md) var(--lf-spacing-sm);
  border: 1px dashed var(--lf-color-primary);
  border-radius: var(--lf-radius-md);
  background: rgb(37 99 235 / 4%);
  color: var(--lf-color-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 36px;
  font-weight: 600;
  letter-spacing: 8px;
  text-align: center;
}

.hdv__hint,
.hdv__meta,
.hdv__state-text {
  margin: 0;
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
  line-height: 1.6;
}

.hdv__state-text {
  color: var(--lf-color-text-secondary);
}

.hdv__detail {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lf-spacing-md);
  margin: 0;
}

.hdv__detail div {
  min-width: 180px;
}

.hdv__detail dt {
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-xs);
}

.hdv__detail dd {
  margin: 2px 0 0;
  font-size: var(--lf-font-size-sm);
}

.hdv__field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.hdv__label {
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.hdv__input {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font: inherit;
  line-height: 1.6;
}

.hdv__input--code {
  max-width: 260px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 22px;
  letter-spacing: 6px;
}

.hdv__input:disabled {
  background: var(--lf-color-bg);
  color: var(--lf-color-text-muted);
}

.hdv__error {
  margin: 0;
  color: var(--lf-color-danger);
  font-size: var(--lf-font-size-sm);
}

.hdv__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lf-spacing-sm);
}

.hdv__btn {
  padding: 12px 20px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font-size: var(--lf-font-size-sm);
  line-height: 1.4;
  cursor: pointer;
  text-decoration: none;
}

.hdv__btn--primary {
  border-color: var(--lf-color-primary);
  background: var(--lf-color-primary);
  color: #fff;
}

.hdv__btn--warning {
  border-color: var(--lf-color-warning);
  background: var(--lf-color-warning);
  color: #fff;
}

.hdv__btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.hdv__mask {
  position: fixed;
  inset: 0;
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--lf-spacing-md);
  background: rgb(15 23 42 / 45%);
}

.hdv__dialog {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-sm);
  width: min(480px, 100%);
  padding: var(--lf-spacing-lg);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
  box-shadow: 0 12px 40px rgb(15 23 42 / 22%);
}

.hdv__dialog-title {
  margin: 0;
  font-size: var(--lf-font-size-md);
}

.hdv__dialog-text {
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
  line-height: 1.7;
}

.hdv__dialog-actions {
  display: flex;
  gap: var(--lf-spacing-sm);
  justify-content: flex-end;
}
</style>
