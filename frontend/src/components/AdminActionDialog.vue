<!--
  后台动作弹层（LF-050）

  后台四种动作（退回 / 下架 / 异常关闭 / 处理举报）都是「选一项 + 写说明 + 提交」，
  共用这一个组件，避免两个页面各写一份弹层与校验。
  组件只做本地校验与展示，提交交给父页面：父页面才知道该调哪个接口、成功后刷新什么。
-->
<template>
  <div class="adm-dlg__mask" role="dialog" aria-modal="true" @click.self="onCancel">
    <div class="adm-dlg__dialog">
      <h2 class="adm-dlg__title">{{ title }}</h2>
      <p class="adm-dlg__desc">{{ desc }}</p>

      <div v-if="options.length > 0" class="adm-dlg__field">
        <label class="adm-dlg__label" for="adm-dlg-action">{{ actionLabel }}</label>
        <select id="adm-dlg-action" v-model="action" class="adm-dlg__input" :disabled="submitting">
          <option value="" disabled>{{ MESSAGES.SELECT_PLACEHOLDER }}</option>
          <option v-for="option in options" :key="option.value" :value="option.value">
            {{ option.label }}
          </option>
        </select>
      </div>

      <div class="adm-dlg__field">
        <label class="adm-dlg__label" for="adm-dlg-reason">
          {{ MESSAGES.ADMIN_REASON_LABEL }}
          <span class="adm-dlg__count">{{ formatCharCount(reason.length, maxLength) }}</span>
        </label>
        <textarea
          id="adm-dlg-reason"
          v-model="reason"
          class="adm-dlg__input adm-dlg__textarea"
          rows="4"
          :maxlength="maxLength"
          :placeholder="MESSAGES.ADMIN_REASON_PLACEHOLDER"
          :disabled="submitting"
        />
      </div>

      <label v-if="needsCustody" class="adm-dlg__desc">
        <input v-model="custody" type="checkbox" :disabled="submitting" />
        {{ MESSAGES.ADMIN_CUSTODY_CHECK }}
      </label>

      <p v-if="shownError" class="adm-dlg__error" role="alert">{{ shownError }}</p>

      <div class="adm-dlg__actions">
        <button class="adm-dlg__btn" type="button" :disabled="submitting" @click="onCancel">
          {{ MESSAGES.ADMIN_CANCEL }}
        </button>
        <button
          class="adm-dlg__btn adm-dlg__btn--primary"
          type="button"
          :disabled="submitting"
          @click="onConfirm"
        >
          {{ submitting ? MESSAGES.ADMIN_SUBMITTING : confirmText }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { ReportHandleAction } from '@/constants/enums'
import { MESSAGES, formatCharCount } from '@/constants/messages'

/** 下拉选项：结构由父页面决定（处理举报时是动作枚举），组件只负责渲染 */
interface DialogOption {
  value: string
  label: string
}

const props = withDefaults(
  defineProps<{
    title: string
    desc: string
    /** 有选项时显示下拉（处理举报选动作）；纯填原因的动作为空数组 */
    options?: DialogOption[]
    actionLabel?: string
    checkCustody?: boolean
    unfreezeOnly?: boolean
    /** 说明字数上限，默认由父页面从配置传入 */
    maxLength: number
    confirmText: string
    /** 父页面提交中：禁用按钮，文案随之变化 */
    submitting?: boolean
    /** 服务端返回的错误：由父页面回传，弹层不吞掉具体原因 */
    errorText?: string
  }>(),
  {
    options: () => [],
    actionLabel: MESSAGES.ADMIN_REPORT_ACTION_LABEL,
    submitting: false,
    errorText: '',
  },
)

const emit = defineEmits<{
  cancel: []
  confirm: [payload: { action?: string; reason: string; custodyConfirmed?: boolean }]
}>()

const action = ref('')
const reason = ref('')
const custody = ref(false)
const needsCustody = computed(() => props.checkCustody &&
  (props.unfreezeOnly || action.value === ReportHandleAction.UNFREEZE_HANDOVER))
const localError = ref('')

/** 本地校验优先，其次才是服务端错误：先让用户看清自己漏填了什么 */
const shownError = computed(() => localError.value || props.errorText)

function onCancel(): void {
  if (props.submitting) return
  emit('cancel')
}

function onConfirm(): void {
  if (props.submitting) return // 防重复提交
  localError.value = ''

  if (props.options.length > 0 && !action.value) {
    localError.value = MESSAGES.ADMIN_REPORT_ACTION_REQUIRED
    return
  }
  const trimmed = reason.value.trim()
  if (!trimmed) {
    localError.value = MESSAGES.ADMIN_REASON_REQUIRED
    return
  }
  if ([...trimmed].length > props.maxLength) {
    localError.value = MESSAGES.ADMIN_REASON_TOO_LONG
    return
  }

  if (needsCustody.value && !custody.value) {
    localError.value = MESSAGES.ADMIN_CUSTODY_MISSING
    return
  }
  emit('confirm', {
    ...(needsCustody.value ? { custodyConfirmed: custody.value } : {}),
    ...(action.value ? { action: action.value } : {}),
    reason: trimmed,
  })
}
</script>

<style scoped>
.adm-dlg__mask {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--lf-spacing-md);
  background: rgb(15 23 42 / 45%);
  z-index: 30;
}

.adm-dlg__dialog {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-sm);
  width: min(480px, 100%);
  padding: var(--lf-spacing-lg);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
  box-shadow: 0 12px 40px rgb(15 23 42 / 22%);
}

.adm-dlg__title {
  margin: 0;
  font-size: var(--lf-font-size-md);
}

.adm-dlg__desc {
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
  line-height: 1.7;
}

.adm-dlg__field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.adm-dlg__label {
  display: flex;
  justify-content: space-between;
  color: var(--lf-color-text);
  font-size: var(--lf-font-size-sm);
}

.adm-dlg__count {
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-xs);
}

.adm-dlg__input {
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font-size: var(--lf-font-size-sm);
}

.adm-dlg__input:disabled {
  background: var(--lf-color-bg);
  color: var(--lf-color-text-muted);
}

.adm-dlg__textarea {
  height: auto;
  line-height: 1.6;
  resize: vertical;
}

.adm-dlg__error {
  margin: 0;
  padding: var(--lf-spacing-sm) 10px;
  border: 1px solid var(--lf-color-danger-border);
  border-radius: var(--lf-radius-sm);
  color: var(--lf-color-danger);
  font-size: var(--lf-font-size-sm);
  line-height: 1.5;
}

.adm-dlg__actions {
  display: flex;
  gap: var(--lf-spacing-sm);
  justify-content: flex-end;
}

.adm-dlg__btn {
  padding: 8px 16px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font-size: var(--lf-font-size-sm);
}

.adm-dlg__btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.adm-dlg__btn--primary {
  border-color: var(--lf-color-primary);
  background: var(--lf-color-primary);
  color: #fff;
}
</style>
