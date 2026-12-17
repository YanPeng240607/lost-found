<!--
  关闭发布 / 举报 / 交接异常 的共用弹层（LF-029）

  四种 mode 共用一套字段与校验，避免详情页、交接页、预约页各写一份：
  - close    发布者关闭发布 → POST /items/:id/close
  - report   非发布者举报   → POST /reports（FAKE_PUBLISH / MALICIOUS_DELAY）
  - appeal 核销后申诉 → POST /reports（POST_HANDOVER_APPEAL）
  - abnormal 交接双方上报   → POST /reports（HANDOVER_ABNORMAL，冻结交接单）

  只收集「原因分类 + 情况说明」，不展示也不伪造处理结果：
  提交成功后页面自行重新拉数据，物品状态一律以后端/mock 返回为准。
-->
<template>
  <div class="rpt__mask" role="dialog" aria-modal="true" @click.self="onCancel">
    <div class="rpt__dialog">
      <h2 class="rpt__title">{{ ui.title }}</h2>
      <p class="rpt__desc">{{ ui.desc }}</p>

      <div v-if="props.mode !== 'appeal'" class="rpt__field">
        <label class="rpt__label" for="rpt-reason">{{ ui.reasonLabel }}</label>
        <select id="rpt-reason" v-model="selection" class="rpt__input" :disabled="submitting">
          <option value="" disabled>{{ MESSAGES.SELECT_PLACEHOLDER }}</option>
          <option v-for="option in options" :key="option.value" :value="option.value">
            {{ option.label }}
          </option>
        </select>
      </div>

      <p v-if="showDeclaredTip" class="rpt__tip">{{ MESSAGES.CLOSE_DECLARED_TIP }}</p>

      <div class="rpt__field">
        <label class="rpt__label" for="rpt-note">
          {{ ui.noteLabel }}
          <span class="rpt__count">{{ formatCharCount(note.length, ui.noteMax) }}</span>
        </label>
        <textarea
          id="rpt-note"
          v-model="note"
          class="rpt__input rpt__textarea"
          rows="4"
          :maxlength="ui.noteMax"
          :placeholder="ui.notePlaceholder"
          :disabled="submitting"
        />
        <span v-if="props.mode === 'close'" class="rpt__hint">{{ MESSAGES.CLOSE_NOTE_REQUIRED }}</span>
      </div>

      <p v-if="errorText" class="rpt__error" role="alert">{{ errorText }}</p>

      <div class="rpt__actions">
        <button class="rpt__btn" type="button" :disabled="submitting" @click="onCancel">
          {{ ui.cancel }}
        </button>
        <button
          class="rpt__btn rpt__btn--primary"
          type="button"
          :disabled="submitting"
          @click="submit"
        >
          {{ submitting ? ui.submitting : ui.submit }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { closeItem } from '@/api/items'
import { submitReport } from '@/api/reports'
import type { CreateReportPayload } from '@/api/types'
import { CLOSE_NOTE_MAX, REPORT_DESCRIPTION_MAX } from '@/constants/config'
import {
  HANDOVER_ABNORMAL_REASON_LABEL,
  HANDOVER_ABNORMAL_REASON_OPTIONS,
  ITEM_CLOSE_REASON_LABEL,
  ITEM_CLOSE_REASON_OPTIONS,
  ItemCloseReason,
  REPORT_ENTRY_TYPES,
  REPORT_TYPE_LABEL,
  ReportType,
} from '@/constants/enums'
import { MESSAGES, formatCharCount } from '@/constants/messages'
import { ApiError } from '@/utils/request'
import { toast } from '@/utils/toast'

type ReportDialogMode = 'close' | 'report' | 'abnormal' | 'appeal'

const props = defineProps<{
  mode: ReportDialogMode
  /** close / report 必传；abnormal 可选（mock 会从交接单补） */
  itemId?: number
  /** abnormal 必传 */
  handoverId?: number
}>()

const emit = defineEmits<{ close: []; submitted: [] }>()

const selection = ref('')
const note = ref('')
const errorText = ref('')
const submitting = ref(false)

interface DialogUi {
  title: string
  desc: string
  reasonLabel: string
  reasonRequired: string
  noteLabel: string
  notePlaceholder: string
  noteRequired: string
  noteTooLong: string
  noteMax: number
  submit: string
  submitting: string
  cancel: string
  done: string
}

const ui = computed<DialogUi>(() => {
  if (props.mode === 'close') {
    return {
      title: MESSAGES.CLOSE_TITLE,
      desc: MESSAGES.CLOSE_DESC,
      reasonLabel: MESSAGES.CLOSE_REASON_LABEL,
      reasonRequired: MESSAGES.CLOSE_REASON_REQUIRED,
      noteLabel: MESSAGES.CLOSE_NOTE_LABEL,
      notePlaceholder: MESSAGES.CLOSE_NOTE_PLACEHOLDER,
      noteRequired: MESSAGES.CLOSE_NOTE_REQUIRED,
      noteTooLong: MESSAGES.CLOSE_NOTE_TOO_LONG,
      noteMax: CLOSE_NOTE_MAX,
      submit: MESSAGES.CLOSE_SUBMIT,
      submitting: MESSAGES.CLOSE_SUBMITTING,
      cancel: MESSAGES.CLOSE_CANCEL,
      done: MESSAGES.CLOSE_DONE,
    }
  }
  if (props.mode === 'report' || props.mode === 'appeal') {
    const appeal = props.mode === 'appeal'
    return {
      title: appeal ? MESSAGES.HANDOVER_APPEAL : MESSAGES.REPORT_TITLE,
      desc: appeal ? MESSAGES.HANDOVER_APPEAL_DESC : MESSAGES.REPORT_DESC,
      reasonLabel: MESSAGES.REPORT_TYPE_LABEL,
      reasonRequired: MESSAGES.REPORT_TYPE_REQUIRED,
      noteLabel: MESSAGES.REPORT_DESCRIPTION_LABEL,
      notePlaceholder: appeal ? MESSAGES.HANDOVER_APPEAL_PLACEHOLDER : MESSAGES.REPORT_DESCRIPTION_PLACEHOLDER,
      noteRequired: MESSAGES.REPORT_DESCRIPTION_REQUIRED,
      noteTooLong: MESSAGES.REPORT_DESCRIPTION_TOO_LONG,
      noteMax: REPORT_DESCRIPTION_MAX,
      submit: appeal ? MESSAGES.HANDOVER_APPEAL : MESSAGES.REPORT_SUBMIT,
      submitting: MESSAGES.REPORT_SUBMITTING,
      cancel: MESSAGES.REPORT_CANCEL,
      done: appeal ? MESSAGES.HANDOVER_APPEAL_DONE : MESSAGES.REPORT_DONE,
    }
  }
  return {
    title: MESSAGES.HANDOVER_ABNORMAL_TITLE,
    desc: MESSAGES.HANDOVER_ABNORMAL_DESC,
    reasonLabel: MESSAGES.HANDOVER_ABNORMAL_REASON_LABEL,
    reasonRequired: MESSAGES.HANDOVER_ABNORMAL_REASON_REQUIRED,
    noteLabel: MESSAGES.HANDOVER_ABNORMAL_NOTE_LABEL,
    notePlaceholder: MESSAGES.HANDOVER_ABNORMAL_NOTE_PLACEHOLDER,
    noteRequired: MESSAGES.HANDOVER_ABNORMAL_NOTE_REQUIRED,
    noteTooLong: MESSAGES.REPORT_DESCRIPTION_TOO_LONG,
    noteMax: REPORT_DESCRIPTION_MAX,
    submit: MESSAGES.HANDOVER_ABNORMAL_SUBMIT,
    submitting: MESSAGES.HANDOVER_ABNORMAL_SUBMITTING,
    cancel: MESSAGES.REPORT_CANCEL,
    done: MESSAGES.HANDOVER_ABNORMAL_DONE,
  }
})

const options = computed<{ value: string; label: string }[]>(() => {
  if (props.mode === 'close') {
    return ITEM_CLOSE_REASON_OPTIONS.map((value) => ({ value, label: ITEM_CLOSE_REASON_LABEL[value] }))
  }
  if (props.mode === 'report') {
    return REPORT_ENTRY_TYPES.map((value) => ({ value, label: REPORT_TYPE_LABEL[value] }))
  }
  return HANDOVER_ABNORMAL_REASON_OPTIONS.map((value) => ({
    value,
    label: HANDOVER_ABNORMAL_REASON_LABEL[value],
  }))
})

const showDeclaredTip = computed(
  () => props.mode === 'close' && selection.value === ItemCloseReason.HANDED_TO_OWNER,
)

function onCancel(): void {
  if (submitting.value) return
  emit('close')
}

async function submit(): Promise<void> {
  if (submitting.value) return
  errorText.value = ''

  const chosen = selection.value
  const description = note.value.trim()
  const itemId = props.itemId
  const handoverId = props.handoverId

  if (!chosen && props.mode !== 'appeal') {
    errorText.value = ui.value.reasonRequired
    return
  }
  // 关闭只有选「其他」时说明必填；举报与交接异常一律必填
  const noteRequired = props.mode !== 'close' || chosen === ItemCloseReason.OTHER
  if (noteRequired && !description) {
    errorText.value = ui.value.noteRequired
    return
  }
  if ([...description].length > ui.value.noteMax) {
    errorText.value = ui.value.noteTooLong
    return
  }
  if ((props.mode === 'abnormal' || props.mode === 'appeal') && handoverId === undefined) {
    errorText.value = MESSAGES.HANDOVER_ABNORMAL_NO_TARGET
    return
  }
  if (props.mode !== 'abnormal' && itemId === undefined) {
    errorText.value = MESSAGES.UNKNOWN_ERROR
    return
  }

  submitting.value = true
  try {
    if (props.mode === 'close') {
      await closeItem(
        itemId as number,
        {
          declaration: chosen as ItemCloseReason,
          ...(description ? { reason: description } : {}),
        },
        { silent: true },
      )
    } else if (props.mode === 'appeal') {
      await submitReport({ reportType: ReportType.POST_HANDOVER_APPEAL, handoverId, itemId, description }, { silent: true })
    } else if (props.mode === 'report') {
      const payload: CreateReportPayload = {
        reportType: chosen as ReportType,
        itemId: itemId as number,
        description,
      }
      await submitReport(payload, { silent: true })
    } else {
      const payload: CreateReportPayload = {
        reportType: ReportType.HANDOVER_ABNORMAL,
        handoverId,
        abnormalReason: chosen as CreateReportPayload['abnormalReason'],
        description,
        ...(itemId !== undefined ? { itemId } : {}),
      }
      await submitReport(payload, { silent: true })
    }
    toast.success(ui.value.done)
    emit('submitted')
    emit('close')
  } catch (error) {
    errorText.value = error instanceof ApiError ? error.message : MESSAGES.UNKNOWN_ERROR
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.rpt__mask {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--lf-spacing-md);
  background: rgb(15 23 42 / 45%);
  z-index: 30;
}

.rpt__dialog {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-sm);
  width: min(480px, 100%);
  padding: var(--lf-spacing-lg);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
  box-shadow: 0 12px 40px rgb(15 23 42 / 22%);
}

.rpt__title {
  margin: 0;
  font-size: var(--lf-font-size-md);
}

.rpt__desc {
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
  line-height: 1.7;
}

.rpt__field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.rpt__label {
  display: flex;
  justify-content: space-between;
  color: var(--lf-color-text);
  font-size: var(--lf-font-size-sm);
}

.rpt__count {
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-xs);
}

.rpt__input {
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font-size: var(--lf-font-size-sm);
}

.rpt__input:disabled {
  background: var(--lf-color-bg);
  color: var(--lf-color-text-muted);
}

.rpt__textarea {
  height: auto;
  line-height: 1.6;
  resize: vertical;
}

.rpt__hint,
.rpt__tip {
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-xs);
  line-height: 1.6;
}

.rpt__tip {
  padding: 8px 10px;
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-bg);
}

.rpt__error {
  margin: 0;
  padding: var(--lf-spacing-sm) 10px;
  border: 1px solid var(--lf-color-danger-border);
  border-radius: var(--lf-radius-sm);
  color: var(--lf-color-danger);
  font-size: var(--lf-font-size-sm);
  line-height: 1.5;
}

.rpt__actions {
  display: flex;
  gap: var(--lf-spacing-sm);
  justify-content: flex-end;
}

.rpt__btn {
  padding: 8px 16px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font-size: var(--lf-font-size-sm);
}

.rpt__btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.rpt__btn--primary {
  border-color: var(--lf-color-primary);
  background: var(--lf-color-primary);
  color: #fff;
}
</style>
