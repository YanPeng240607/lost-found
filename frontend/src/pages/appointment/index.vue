<!--
  交接预约、改约与取消（/appointments/:id，LF-027）

  路由里的 :id 是 **物品 id**：一物品同时只允许一份待回复方案，按物品取一页最省事；
  接口本身也是物品维度（POST/GET /items/:id/appointments），两边口径一致。

  口径（《规格》§5.1.8）：
  - 时间地点只对双方与管理员可见，大厅与公开详情都拿不到；
  - 由发布者先提出；对方接受才生效，改约同样要对方接受；
  - 同时只保留一份待回复方案，改约会把旧的待回复方案置为失效；
  - 24 小时只是建议时限：只提示、不做倒计时，超时不取消认领；
  - 预约失效不等于认领结束，物品状态由服务端决定，页面只反映结果。
-->
<template>
  <main class="page appt" data-page="appointment">
    <header class="appt__head">
      <div>
        <h1 class="appt__title">{{ MESSAGES.APPOINTMENT_TITLE }}</h1>
        <p class="appt__desc">{{ MESSAGES.APPOINTMENT_DESC }}</p>
      </div>
    </header>

    <p v-if="loading" class="appt__state">{{ MESSAGES.APPOINTMENT_LOADING }}</p>

    <div v-else-if="errorText" class="appt__state appt__state--error" role="alert">
      <p>{{ errorText }}</p>
      <button class="appt__btn appt__btn--primary" type="button" @click="load">
        {{ MESSAGES.HALL_RETRY }}
      </button>
    </div>

    <template v-else>
      <!-- 物品行：预约页不再重复展示认领材料，只留标题与当前物品状态 -->
      <section class="appt__item">
        <div class="appt__item-row">
          <RouterLink class="appt__item-title" :to="`/items/${itemId}`">
            {{ itemTitle || MESSAGES.APPOINTMENT_ITEM_GONE }}
          </RouterLink>
          <StatusTag v-if="item" :status="item.itemStatus" />
        </div>
        <p v-if="!arrangeable && !current" class="appt__locked">{{ MESSAGES.APPOINTMENT_LOCKED }}</p>
      </section>

      <!-- 状态条：一行说清「现在等谁」 -->
      <p v-if="banner" class="appt__banner" :class="`appt__banner--${banner.tone}`">
        {{ banner.text }}
      </p>

      <!-- 当前方案 -->
      <section class="appt__section">
        <h2 class="appt__section-title">{{ MESSAGES.APPOINTMENT_SECTION_CURRENT }}</h2>

        <div v-if="!current" class="appt__state">
          <p>{{ MESSAGES.APPOINTMENT_EMPTY }}</p>
          <p v-if="myRole === 'finder'" class="appt__hint">{{ MESSAGES.APPOINTMENT_WAIT_PUBLISHER }}</p>
        </div>

        <article v-else class="appt__card appt__card--current">
          <div class="appt__card-head">
            <strong class="appt__when">{{ formatDateTimeRange(current.startAt, current.endAt) }}</strong>
            <StatusTag :status="current.appointmentStatus" kind="appointment" />
          </div>

          <dl class="appt__detail">
            <div>
              <dt>{{ MESSAGES.APPOINTMENT_PLACE_LABEL }}</dt>
              <dd>{{ current.place }}</dd>
            </div>
            <div>
              <dt>{{ MESSAGES.APPOINTMENT_PROPOSER }}</dt>
              <dd>{{ roleLabelOf(current.proposerId) }}</dd>
            </div>
            <div v-if="current.note">
              <dt>{{ MESSAGES.APPOINTMENT_NOTE_LABEL }}</dt>
              <dd>{{ current.note }}</dd>
            </div>
          </dl>

          <p v-if="current.appointmentStatus === AppointmentStatus.PENDING_REPLY" class="appt__tip">
            {{ formatAppointmentReplyHint(APPOINTMENT_REPLY_HOURS) }}
          </p>
        </article>
      </section>

      <!-- 操作区：按角色与状态给，规则都在 mock/后端再校验一次 -->
      <footer class="appt__footer">
        <div v-if="actions.length > 0 || formOpen || canReportAbnormal" class="appt__actions">
          <button
            v-if="actions.includes('propose')"
            class="appt__btn appt__btn--primary"
            type="button"
            @click="openForm('propose')"
          >
            {{ MESSAGES.APPOINTMENT_FORM_PROPOSE }}
          </button>
          <button
            v-if="actions.includes('reschedule')"
            class="appt__btn"
            type="button"
            @click="openForm('reschedule')"
          >
            {{ MESSAGES.APPOINTMENT_FORM_RESCHEDULE }}
          </button>
          <button
            v-if="actions.includes('accept')"
            class="appt__btn appt__btn--primary"
            type="button"
            @click="openDialog('accept')"
          >
            {{ MESSAGES.APPOINTMENT_ACCEPT }}
          </button>
          <button
            v-if="actions.includes('cancel')"
            class="appt__btn appt__btn--danger"
            type="button"
            @click="openDialog('cancel')"
          >
            {{ MESSAGES.APPOINTMENT_CANCEL_ACTION }}
          </button>
          <button
            v-if="actions.includes('abandon')"
            class="appt__btn appt__btn--danger"
            type="button"
            @click="openDialog('abandon')"
          >
            {{ MESSAGES.APPOINTMENT_ABANDON_ACTION }}
          </button>
          <!-- 已生效：进入现场交接；时间地点在预约页已经看过，交接页会再带一次 -->
          <RouterLink
            v-if="handoverEntry"
            class="appt__btn appt__btn--primary"
            :to="`/handovers/${handoverEntry}`"
          >
            {{ MESSAGES.HANDOVER_ENTRY }}
          </RouterLink>
          <!-- LF-029：交接双方也能从预约页上报异常，提交后本单与预约一并冻结 -->
          <button
            v-if="canReportAbnormal"
            class="appt__btn appt__btn--warning"
            type="button"
            @click="reportDialog = true"
          >
            {{ MESSAGES.HANDOVER_ABNORMAL_ENTRY }}
          </button>
        </div>
        <RouterLink class="appt__btn appt__btn--back" :to="backRoute">
          {{ backText }}
        </RouterLink>
      </footer>

      <!-- 表单：提出与改约共用，改约时用当前方案回填 -->
      <section v-if="formOpen" class="appt__form">
        <h2 class="appt__form-title">
          {{ formMode === 'reschedule' ? MESSAGES.APPOINTMENT_FORM_RESCHEDULE : MESSAGES.APPOINTMENT_FORM_PROPOSE }}
        </h2>
        <p class="appt__form-desc">{{ MESSAGES.APPOINTMENT_FORM_DESC }}</p>

        <div class="appt__grid">
          <label class="appt__field">
            <span class="appt__label">{{ MESSAGES.APPOINTMENT_DATE_LABEL }}</span>
            <input
              v-model="form.date"
              class="appt__input"
              type="date"
              :min="getTodayDate()"
              :disabled="submitting"
            />
          </label>

          <div class="appt__field">
            <span class="appt__label">{{ MESSAGES.APPOINTMENT_TIME_LABEL }}</span>
            <div class="appt__time">
              <select v-model="form.startTime" class="appt__input" :disabled="submitting">
                <option v-for="hour in hourOptions" :key="`s-${hour}`" :value="hour">{{ hour }}</option>
              </select>
              <span class="appt__time-sep">–</span>
              <select v-model="form.endTime" class="appt__input" :disabled="submitting">
                <option v-for="hour in hourOptions" :key="`e-${hour}`" :value="hour">{{ hour }}</option>
              </select>
            </div>
          </div>
        </div>

        <label class="appt__field">
          <span class="appt__label">{{ MESSAGES.APPOINTMENT_PLACE_LABEL }}</span>
          <input
            v-model="form.place"
            class="appt__input"
            type="text"
            :maxlength="APPOINTMENT_PLACE_MAX"
            :placeholder="MESSAGES.APPOINTMENT_PLACE_PLACEHOLDER"
            :disabled="submitting"
          />
        </label>

        <label class="appt__field">
          <span class="appt__label">
            {{ MESSAGES.APPOINTMENT_NOTE_LABEL }}
            <span class="appt__count">{{ formatCharCount(form.note.length, APPOINTMENT_NOTE_MAX) }}</span>
          </span>
          <textarea
            v-model="form.note"
            class="appt__input appt__textarea"
            rows="2"
            :maxlength="APPOINTMENT_NOTE_MAX"
            :placeholder="MESSAGES.APPOINTMENT_NOTE_PLACEHOLDER"
            :disabled="submitting"
          />
        </label>

        <p v-if="formError" class="appt__error">{{ formError }}</p>

        <div class="appt__form-actions">
          <button class="appt__btn" type="button" :disabled="submitting" @click="closeForm">
            {{ MESSAGES.APPOINTMENT_FORM_CANCEL }}
          </button>
          <button
            class="appt__btn appt__btn--primary"
            type="button"
            :disabled="submitting"
            @click="submitForm"
          >
            {{ submitting ? MESSAGES.APPOINTMENT_FORM_SUBMITTING : MESSAGES.APPOINTMENT_FORM_SUBMIT }}
          </button>
        </div>
      </section>

      <!-- 历史方案：只读留痕，说明「上次约的是什么、为什么没了」 -->
      <section v-if="history.length > 0" class="appt__section">
        <h2 class="appt__section-title">{{ MESSAGES.APPOINTMENT_SECTION_HISTORY }}</h2>
        <ul class="appt__history">
          <li v-for="record in history" :key="record.id" class="appt__card">
            <div class="appt__card-head">
              <strong class="appt__when">{{ formatDateTimeRange(record.startAt, record.endAt) }}</strong>
              <StatusTag :status="record.appointmentStatus" kind="appointment" />
            </div>
            <p class="appt__meta">{{ record.place }}</p>
            <p class="appt__meta">
              {{ MESSAGES.APPOINTMENT_PROPOSER }}：{{ roleLabelOf(record.proposerId) }}
            </p>
            <p v-if="record.cancelReason" class="appt__reason">{{ record.cancelReason }}</p>
          </li>
        </ul>
      </section>
    </template>

    <!-- 弹层：接受二次确认；取消与放弃必须填原因 -->
    <div v-if="dialog" class="appt__mask" role="dialog" aria-modal="true" @click.self="closeDialog">
      <div class="appt__dialog">
        <h2 class="appt__dialog-title">{{ dialogTitle }}</h2>
        <p class="appt__dialog-text">{{ dialogDesc }}</p>

        <div v-if="dialog !== 'accept'" class="appt__field">
          <label class="appt__label" for="appt-reason">{{ reasonLabel }}</label>
          <textarea
            id="appt-reason"
            v-model="reason"
            class="appt__input appt__textarea"
            rows="3"
            :maxlength="APPOINTMENT_REASON_MAX"
            :placeholder="reasonPlaceholder"
            :disabled="submitting"
          />
          <span class="appt__hint">
            {{ MESSAGES.APPOINTMENT_REASON_REQUIRED }}
            <span class="appt__count">{{ formatCharCount(reason.length, APPOINTMENT_REASON_MAX) }}</span>
          </span>
        </div>

        <p v-if="dialogError" class="appt__error">{{ dialogError }}</p>

        <div class="appt__dialog-actions">
          <button class="appt__btn" type="button" :disabled="submitting" @click="closeDialog">
            {{ MESSAGES.APPOINTMENT_CONFIRM_CANCEL }}
          </button>
          <button
            class="appt__btn appt__btn--primary"
            type="button"
            :disabled="submitting"
            @click="confirmDialog"
          >
            {{ MESSAGES.APPOINTMENT_SUBMIT }}
          </button>
        </div>
      </div>
    </div>

    <!-- 提交交接异常：与上面的二次确认弹层互不干扰，不会同时打开 -->
    <ReportDialog
      v-if="reportDialog && abnormalHandoverId"
      mode="abnormal"
      :handover-id="abnormalHandoverId"
      :item-id="Number(itemId)"
      @close="reportDialog = false"
      @submitted="onReported"
    />
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import StatusTag from '@/components/StatusTag.vue'
import ReportDialog from '@/components/ReportDialog.vue'
import {
  abandonAppointment,
  acceptAppointment,
  cancelAppointment,
  createAppointment,
  fetchAppointments,
  rescheduleAppointment,
} from '@/api/appointments'
import { cancelClaim } from '@/api/claims'
import { fetchItemDetail } from '@/api/items'
import type { Appointment, ItemDetail } from '@/api/types'
import {
  MY_CLAIMS_ROUTE,
  APPOINTMENT_NOTE_MAX,
  APPOINTMENT_PLACE_MAX,
  APPOINTMENT_REASON_MAX,
  APPOINTMENT_REPLY_HOURS,
  USE_MOCK,
} from '@/constants/config'
import { MESSAGES, formatAppointmentReplyHint, formatCharCount } from '@/constants/messages'
import { AppointmentStatus, ClaimStatus, ItemStatus } from '@/constants/status'
import {
  appointmentHourOptions,
  buildAppointmentPayload,
  createEmptyAppointmentForm,
  fillFormFromAppointment,
  validateAppointmentForm,
} from '@/utils/appointment-form'
import { ApiError } from '@/utils/request'
import { sessionState } from '@/utils/session'
import { formatDateTimeRange, getTodayDate } from '@/utils/time'
import { toast } from '@/utils/toast'

type FormMode = 'propose' | 'reschedule'
type DialogKind = 'accept' | 'cancel' | 'abandon'
type Action = 'propose' | 'reschedule' | 'accept' | 'cancel' | 'abandon'

const route = useRoute()
const router = useRouter()
/** 路由参数可能是 string[]（重复段），统一收敛成单值 */
const itemId = computed(() => {
  const raw = route.params.id
  return Array.isArray(raw) ? (raw[0] ?? '') : raw
})

const item = ref<ItemDetail | null>(null)
const list = ref<Appointment[]>([])
const loading = ref(false)
const errorText = ref('')

const submitting = ref(false)
const formOpen = ref(false)
const formMode = ref<FormMode>('propose')
const form = reactive(createEmptyAppointmentForm())
const formError = ref('')

const dialog = ref<DialogKind | null>(null)
const reason = ref('')
const dialogError = ref('')
/** 提交交接异常弹层（LF-029）；与 accept/cancel/abandon 的二次确认互不干扰 */
const reportDialog = ref(false)

const hourOptions = appointmentHourOptions()

const myId = computed(() => sessionState.value?.user.id ?? 0)

/** 当前方案：待回复或已生效的那一份；其余都进历史 */
const current = computed(
  () =>
    list.value.find(
      (record) =>
        record.appointmentStatus === AppointmentStatus.PENDING_REPLY ||
        record.appointmentStatus === AppointmentStatus.CONFIRMED,
    ) ?? null,
)

const history = computed(() => list.value.filter((record) => record !== current.value))

/** 列表与单条都带标题，取第一条即可（同物品标题一致） */
const itemTitle = computed(() => list.value[0]?.itemTitle ?? item.value?.title ?? '')

/** 只有「认领处理中」「待交接」能谈预约；物品没取到时不拦，交给服务端判定 */
const arrangeable = computed(() => {
  const status = item.value?.itemStatus
  if (!status) return true
  return status === ItemStatus.CLAIMING || status === ItemStatus.PENDING_HANDOVER
})

/** 我在这笔预约里是发布者还是寻找者（管理员两栏都不算） */
const myRole = computed<'publisher' | 'finder' | 'other'>(() => {
  const reference = current.value ?? list.value[0]
  if (reference) {
    if (reference.publisherId === myId.value) return 'publisher'
    if (reference.applicantId === myId.value) return 'finder'
    return 'other'
  }
  // 还没提出任何方案时，只能靠物品归属与「被选定的申请」判断身份，
  // 否则发布者第一次进来会看不到「提出预约」按钮
  if (item.value?.publisherId === myId.value) return 'publisher'
  if (item.value?.myClaim?.claimStatus === ClaimStatus.SELECTED) return 'finder'
  return 'other'
})

/** 返回入口：寻找者回我的认领，发布者/管理员回认领核验申请页 */
const backRoute = computed(() =>
  myRole.value === 'finder' ? MY_CLAIMS_ROUTE : `/my/items/${itemId.value}/claims`,
)
const backText = computed(() =>
  myRole.value === 'finder' ? MESSAGES.APPOINTMENT_BACK_MY_CLAIMS : MESSAGES.APPOINTMENT_BACK,
)

/** 提出预约只给发布者，且当前没有待回复方案（有的话应走改约） */
const canPropose = computed(
  () => myRole.value === 'publisher' && !current.value && arrangeable.value,
)

/** 争议冻结：一方提交交接异常后，改约/取消/放弃等写操作全部停，只留查看 */
const disputed = computed(() => Boolean(item.value?.handoverDisputed))

/** 异常上报指向的交接单；改约期间新方案还没带 handoverId，回退到已生效那份 */
const abnormalHandoverId = computed(
  () =>
    current.value?.handoverId ??
    list.value.find(
      (record) =>
        record.appointmentStatus === AppointmentStatus.CONFIRMED && Boolean(record.handoverId),
    )?.handoverId ??
    0,
)

/** 只给双方、且已有交接单、且未提交异常时显示入口 */
const canReportAbnormal = computed(
  () => arrangeable.value && myRole.value !== 'other' && abnormalHandoverId.value > 0 && !disputed.value,
)

/** 按角色与状态给出可用操作；服务端仍会再校验一次，这里只负责不显示无效按钮 */
const actions = computed<Action[]>(() => {
  if (myRole.value === 'other' || disputed.value) return []
  const result: Action[] = []
  const state = current.value?.appointmentStatus

  if (canPropose.value) result.push('propose')
  if (!USE_MOCK && !current.value && myRole.value === 'finder' && item.value?.myClaim?.claimStatus === ClaimStatus.SELECTED) {
    result.push('abandon')
  }

  if (current.value && (state === AppointmentStatus.PENDING_REPLY || state === AppointmentStatus.CONFIRMED)) {
    // 改约：双方都能提，新方案要对方接受才生效
    result.push('reschedule')
    // 接受：只给非提出人（《规格》§5.1.8 第 2 条）
    if (state === AppointmentStatus.PENDING_REPLY && current.value.proposerId !== myId.value) {
      result.push('accept')
    }
    result.push('cancel')
    if (myRole.value === 'finder') result.push('abandon')
  }

  return result
})

/**
 * 预约已生效才有交接单：id 由服务端在接受时生成（03-api §3.5），
 * 没这个字段就说明还没生效，不给入口。
 */
const handoverEntry = computed(() => {
  const record = list.value.find((row) => row.appointmentStatus === AppointmentStatus.CONFIRMED && row.handoverId)
  if (!record?.handoverId) return 0
  if (record.appointmentStatus !== AppointmentStatus.CONFIRMED) return 0
  // 核销后物品已归还，交接单只剩记录，不再给「去交接」的入口
  if (item.value?.itemStatus !== ItemStatus.PENDING_HANDOVER) return 0
  return myRole.value === 'other' ? 0 : record.handoverId
})

/** 顶部状态条：说清现在在等谁 */const banner = computed<{ text: string; tone: 'info' | 'success' | 'muted' } | null>(() => {
  // 争议提示优先于「现在等谁」：冻结期间不该再给出指向双方的行动指引
  if (disputed.value) return { text: MESSAGES.APPOINTMENT_DISPUTED_TIP, tone: 'muted' }
  const record = current.value
  if (!record) return null

  // 管理员能看时间地点但不参与操作：别给「等你回复」这种指向双方的提示
  if (myRole.value === 'other') {
    return { text: MESSAGES.APPOINTMENT_ADMIN_READONLY, tone: 'muted' }
  }

  if (record.appointmentStatus === AppointmentStatus.CONFIRMED) {
    return { text: MESSAGES.APPOINTMENT_CONFIRMED_TIP, tone: 'success' }
  }
  if (record.proposerId === myId.value) {
    return { text: MESSAGES.APPOINTMENT_WAIT_REPLY, tone: 'info' }
  }
  return { text: MESSAGES.APPOINTMENT_WAIT_MINE, tone: 'info' }
})

function roleLabelOf(proposerId: number): string {
  const publisherId = current.value?.publisherId ?? list.value[0]?.publisherId ?? item.value?.publisherId
  return proposerId === publisherId
    ? MESSAGES.APPOINTMENT_ROLE_PUBLISHER
    : MESSAGES.APPOINTMENT_ROLE_FINDER
}

const dialogTitle = computed(() => {
  if (dialog.value === 'accept') return MESSAGES.APPOINTMENT_ACCEPT_CONFIRM_TITLE
  if (dialog.value === 'cancel') return MESSAGES.APPOINTMENT_CANCEL_TITLE
  return MESSAGES.APPOINTMENT_ABANDON_TITLE
})

const dialogDesc = computed(() => {
  if (dialog.value === 'accept') return MESSAGES.APPOINTMENT_ACCEPT_CONFIRM_DESC
  if (dialog.value === 'cancel') return MESSAGES.APPOINTMENT_CANCEL_DESC
  return MESSAGES.APPOINTMENT_ABANDON_DESC
})

const reasonLabel = computed(() =>
  dialog.value === 'abandon'
    ? MESSAGES.APPOINTMENT_ABANDON_REASON_LABEL
    : MESSAGES.APPOINTMENT_CANCEL_REASON_LABEL,
)

const reasonPlaceholder = computed(() =>
  dialog.value === 'abandon'
    ? MESSAGES.APPOINTMENT_ABANDON_PLACEHOLDER
    : MESSAGES.APPOINTMENT_CANCEL_PLACEHOLDER,
)

async function load(): Promise<void> {
  loading.value = true
  errorText.value = ''
  try {
    // 物品详情用来判断还能不能谈预约；取不到不影响看已有方案
    const [detail, records] = await Promise.all([
      fetchItemDetail(itemId.value, undefined, { silent: true }).catch(() => null),
      fetchAppointments(itemId.value, { silent: true }),
    ])
    item.value = detail
    list.value = records
  } catch (error) {
    errorText.value = error instanceof ApiError ? error.message : MESSAGES.APPOINTMENT_LOAD_FAILED
  } finally {
    loading.value = false
  }
}

/** 异常提交成功：重拉详情与预约，disputed 到位后操作区原地进入冻结态 */
async function onReported(): Promise<void> {
  await load()
}

function openForm(mode: FormMode): void {
  formMode.value = mode
  formOpen.value = true
  formError.value = ''
  const base =
    mode === 'reschedule' && current.value
      ? fillFormFromAppointment(current.value)
      : createEmptyAppointmentForm()
  Object.assign(form, base)
}

function closeForm(): void {
  if (submitting.value) return
  formOpen.value = false
  formError.value = ''
}

/** 校验与服务端同一套规则：前端只做提前拦截，不替代后端 */
async function submitForm(): Promise<void> {
  const invalid = validateAppointmentForm(form)
  if (invalid) {
    formError.value = invalid
    return
  }

  const payload = buildAppointmentPayload(form)
  const target = current.value
  if (formMode.value === 'reschedule' && !target) {
    formError.value = MESSAGES.APPOINTMENT_EMPTY
    return
  }

  submitting.value = true
  formError.value = ''
  try {
    if (formMode.value === 'reschedule' && target) {
      await rescheduleAppointment(target.id, payload, { silent: true })
      toast.success(MESSAGES.APPOINTMENT_RESCHEDULED)
    } else {
      await createAppointment(itemId.value, payload, { silent: true })
      toast.success(MESSAGES.APPOINTMENT_PROPOSED)
    }
    formOpen.value = false
    // 改约会让旧方案转失效、可能新增一条记录，整体重拉最稳
    await load()
  } catch (error) {
    formError.value = error instanceof ApiError ? error.message : MESSAGES.APPOINTMENT_LOAD_FAILED
  } finally {
    submitting.value = false
  }
}

function openDialog(kind: DialogKind): void {
  dialog.value = kind
  reason.value = ''
  dialogError.value = ''
}

function closeDialog(): void {
  if (submitting.value) return
  dialog.value = null
  reason.value = ''
  dialogError.value = ''
}

async function confirmDialog(): Promise<void> {
  const kind = dialog.value
  const target = current.value
  if (!kind || (!target && kind !== 'abandon')) return

  if (kind !== 'accept') {
    const trimmed = reason.value.trim()
    if (!trimmed) {
      dialogError.value = MESSAGES.APPOINTMENT_REASON_REQUIRED
      return
    }
    if ([...trimmed].length > APPOINTMENT_REASON_MAX) {
      dialogError.value = MESSAGES.APPOINTMENT_REASON_TOO_LONG
      return
    }
  }

  submitting.value = true
  dialogError.value = ''
  try {
    if (kind === 'abandon') {
      const payload = { reason: reason.value.trim() }
      if (target) await abandonAppointment(target.id, payload, { silent: true })
      else if (item.value?.myClaim) await cancelClaim(item.value.myClaim.id, payload, { silent: true })
      else return
      toast.success(MESSAGES.APPOINTMENT_ABANDON_DONE)
      dialog.value = null
      await router.replace(MY_CLAIMS_ROUTE)
      return
    }
    if (!target) return
    if (kind === 'accept') {
      await acceptAppointment(target.id, { silent: true })
      toast.success(MESSAGES.APPOINTMENT_ACCEPTED)
    } else if (kind === 'cancel') {
      await cancelAppointment(target.id, { reason: reason.value.trim() }, { silent: true })
      toast.success(MESSAGES.APPOINTMENT_CANCEL_DONE)
    }
    dialog.value = null
    reason.value = ''
    // 接受会改物品状态、放弃会改认领与物品，重新拉一遍才对得上
    await load()
  } catch (error) {
    dialogError.value = error instanceof ApiError ? error.message : MESSAGES.APPOINTMENT_LOAD_FAILED
  } finally {
    submitting.value = false
  }
}

onMounted(() => {
  void load()
})
</script>

<style scoped>
.appt {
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

.appt__head {
  display: flex;
  gap: var(--lf-spacing-md);
  align-items: flex-start;
  justify-content: space-between;
}

.appt__title {
  margin: 0 0 var(--lf-spacing-xs);
  font-size: var(--lf-font-size-xl);
}

.appt__desc {
  margin: 0;
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
  line-height: 1.6;
}

.appt__footer {
  display: flex;
  gap: var(--lf-spacing-sm);
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  margin-top: var(--lf-spacing-sm);
}

.appt__actions {
  justify-self: center;
}

.appt__btn--back {
  text-decoration: none;
}

.appt__state {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-sm);
  padding: var(--lf-spacing-lg);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
  text-align: center;
}

.appt__state--error {
  border-color: var(--lf-color-danger-border);
  color: var(--lf-color-danger);
}

.appt__state p {
  margin: 0;
}

.appt__item {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-sm);
  padding: var(--lf-spacing-md);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
}

.appt__item-row {
  display: flex;
  gap: var(--lf-spacing-sm);
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
}

.appt__item-title {
  font-weight: 600;
}

.appt__locked {
  margin: 0;
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
}

.appt__banner {
  margin: 0;
  padding: var(--lf-spacing-sm) var(--lf-spacing-md);
  border: 1px solid transparent;
  border-radius: var(--lf-radius-sm);
  font-size: var(--lf-font-size-sm);
  line-height: 1.7;
}

.appt__banner--info {
  border-color: rgb(37 99 235 / 22%);
  background: rgb(37 99 235 / 6%);
  color: var(--lf-color-primary);
}

.appt__banner--success {
  border-color: rgb(31 122 77 / 22%);
  background: rgb(31 122 77 / 6%);
  color: var(--lf-color-success);
}

.appt__banner--muted {
  border-color: var(--lf-color-border);
  background: var(--lf-color-bg);
  color: var(--lf-color-text-secondary);
}

.appt__section {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-sm);
}

.appt__section-title {
  margin: 0;
  font-size: var(--lf-font-size-md);
}

.appt__card {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-xs);
  padding: var(--lf-spacing-md);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
}

.appt__card--current {
  border-color: rgb(37 99 235 / 28%);
}

.appt__card-head {
  display: flex;
  gap: var(--lf-spacing-sm);
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
}

.appt__when {
  font-size: var(--lf-font-size-md);
}

.appt__detail {
  display: flex;
  gap: var(--lf-spacing-lg);
  margin: 0;
  flex-wrap: wrap;
}

.appt__detail dt {
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
}

.appt__detail dd {
  margin: 0;
  line-height: 1.7;
}

.appt__meta {
  margin: 0;
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
}

.appt__reason {
  margin: 0;
  padding: var(--lf-spacing-sm) 10px;
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-bg);
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
  line-height: 1.6;
}

.appt__tip {
  margin: 0;
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
  line-height: 1.6;
}

.appt__hint {
  margin: 0;
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
}

.appt__actions {
  display: flex;
  gap: var(--lf-spacing-sm);
  flex-wrap: wrap;
}

.appt__btn {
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

.appt__btn:hover:not(:disabled) {
  border-color: var(--lf-color-primary);
  color: var(--lf-color-primary);
}

.appt__btn--primary {
  border-color: var(--lf-color-primary);
  background: var(--lf-color-primary);
  color: #fff;
}

.appt__btn--primary:hover:not(:disabled) {
  background: var(--lf-color-primary-hover);
  color: #fff;
}

.appt__btn--danger {
  border-color: var(--lf-color-danger-border);
  color: var(--lf-color-danger);
}

.appt__btn--danger:hover:not(:disabled) {
  border-color: var(--lf-color-danger);
  color: var(--lf-color-danger);
}

.appt__btn--warning {
  border-color: var(--lf-color-warning);
  background: var(--lf-color-warning);
  color: #fff;
}

.appt__btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.appt__form {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-sm);
  padding: var(--lf-spacing-lg);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
}

.appt__form-title {
  margin: 0;
  font-size: var(--lf-font-size-md);
}

.appt__form-desc {
  margin: 0;
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
  line-height: 1.6;
}

.appt__grid {
  display: grid;
  gap: var(--lf-spacing-md);
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
}

.appt__field {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-xs);
}

.appt__label {
  display: flex;
  gap: var(--lf-spacing-sm);
  justify-content: space-between;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.appt__count {
  flex: none;
  color: var(--lf-color-text-muted);
}

.appt__input {
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font: inherit;
  line-height: 1.6;
}

.appt__input:focus {
  border-color: var(--lf-color-primary);
  outline: 2px solid rgb(37 99 235 / 18%);
}

.appt__textarea {
  resize: vertical;
}

.appt__time {
  display: flex;
  gap: var(--lf-spacing-xs);
  align-items: center;
}

.appt__time-sep {
  color: var(--lf-color-text-muted);
}

.appt__error {
  margin: 0;
  padding: var(--lf-spacing-sm) 10px;
  border: 1px solid var(--lf-color-danger-border);
  border-radius: var(--lf-radius-sm);
  color: var(--lf-color-danger);
  font-size: var(--lf-font-size-sm);
  line-height: 1.5;
}

.appt__form-actions {
  display: flex;
  gap: var(--lf-spacing-sm);
  justify-content: flex-end;
}

.appt__history {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-sm);
  margin: 0;
  padding: 0;
  list-style: none;
}

.appt__mask {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--lf-spacing-md);
  background: rgb(15 23 42 / 45%);
  z-index: 30;
}

.appt__dialog {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-sm);
  width: min(480px, 100%);
  padding: var(--lf-spacing-lg);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
  box-shadow: 0 12px 40px rgb(15 23 42 / 22%);
}

.appt__dialog-title {
  margin: 0;
  font-size: var(--lf-font-size-md);
}

.appt__dialog-text {
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
  line-height: 1.7;
}

.appt__dialog-actions {
  display: flex;
  gap: var(--lf-spacing-sm);
  justify-content: flex-end;
}

@media (max-width: 640px) {
  .appt__head {
    flex-direction: column;
  }
}
</style>
