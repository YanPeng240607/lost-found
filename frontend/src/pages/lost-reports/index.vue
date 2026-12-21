<!--
  我的寻物提醒（/my/lost-reports，LF-080）

  口径：
  - 学生登记遗失物品的类别、楼栋、关键词与遗失日期；命中达标物品后后端推送 MATCH_FOUND；
  - 仅本人可见可改；生效中订阅有数量上限，关闭后不再参与匹配，可重新开启；
  - 类别与楼栋选项复用 shared 字典（categories.json / locations.json），不另写清单。
-->
<template>
  <main class="page reports" data-page="lost-reports">
    <header class="reports__head">
      <div>
        <h1 class="reports__title">{{ MESSAGES.LOST_REPORTS_TITLE }}</h1>
        <p class="reports__desc">{{ MESSAGES.LOST_REPORTS_DESC }}</p>
      </div>
      <RouterLink class="reports__back" :to="HALL_ROUTE">{{ MESSAGES.DETAIL_BACK }}</RouterLink>
    </header>

    <div class="reports__toolbar">
      <button
        class="reports__btn reports__btn--primary"
        type="button"
        :disabled="loading || activeCount >= LOST_REPORT_ACTIVE_LIMIT"
        @click="startCreate"
      >
        {{ MESSAGES.LOST_REPORT_NEW }}
      </button>
      <span v-if="activeCount >= LOST_REPORT_ACTIVE_LIMIT" class="reports__limit-tip">
        {{ MESSAGES.LOST_REPORT_LIMIT_TIP }}
      </span>
    </div>

    <!-- 新建 / 编辑表单 -->
    <form
      v-if="formOpen"
      class="reports__form"
      novalidate
      @submit.prevent="onSubmit"
    >
      <h2 class="reports__form-title">
        {{ editingId == null ? MESSAGES.LOST_REPORT_FORM_TITLE_NEW : MESSAGES.LOST_REPORT_FORM_TITLE_EDIT }}
      </h2>

      <div class="reports__field">
        <label class="reports__label" for="report-category">{{ MESSAGES.FIELD_CATEGORY }}</label>
        <select id="report-category" v-model="form.category" class="reports__input" :disabled="submitting">
          <option value="">{{ MESSAGES.SELECT_PLACEHOLDER }}</option>
          <option v-for="category in ITEM_CATEGORIES" :key="category" :value="category">
            {{ category }}
          </option>
        </select>
      </div>

      <div class="reports__field">
        <label class="reports__label" for="report-location">{{ MESSAGES.FIELD_LOCATION }}</label>
        <select id="report-location" v-model="form.locationCode" class="reports__input" :disabled="submitting">
          <option value="">{{ MESSAGES.SELECT_PLACEHOLDER }}</option>
          <optgroup v-for="group in LOCATION_GROUPS" :key="group.zone" :label="group.label">
            <option v-for="option in group.children" :key="option.code" :value="option.code">
              {{ option.name }}
            </option>
          </optgroup>
          <option :value="OTHER_LOCATION_CODE">{{ OTHER_LOCATION.name }}</option>
        </select>
      </div>

      <div class="reports__field">
        <label class="reports__label" for="report-keywords">{{ MESSAGES.FIELD_KEYWORDS }}</label>
        <input
          id="report-keywords"
          v-model="form.keywordsText"
          class="reports__input"
          type="text"
          :placeholder="MESSAGES.LOST_REPORT_KEYWORDS_PLACEHOLDER"
          :disabled="submitting"
        />
      </div>

      <div class="reports__field">
        <label class="reports__label" for="report-date">{{ MESSAGES.FIELD_LOST_DATE }}</label>
        <input
          id="report-date"
          v-model="form.lostDate"
          class="reports__input"
          type="date"
          :max="maxDate"
          :placeholder="MESSAGES.LOST_REPORT_LOST_DATE_PLACEHOLDER"
          :disabled="submitting"
        />
      </div>

      <p v-if="formError" class="reports__error" role="alert">{{ formError }}</p>

      <div class="reports__form-actions">
        <button class="reports__btn reports__btn--primary" type="submit" :disabled="submitting">
          {{ submitting ? MESSAGES.LOST_REPORT_SUBMITTING : MESSAGES.LOST_REPORT_SUBMIT }}
        </button>
        <button class="reports__btn" type="button" :disabled="submitting" @click="cancelForm">
          {{ MESSAGES.LOST_REPORT_CANCEL }}
        </button>
      </div>
    </form>

    <p v-if="loading" class="reports__state">{{ MESSAGES.LOST_REPORTS_LOADING }}</p>

    <div v-else-if="errorText" class="reports__state reports__state--error" role="alert">
      <p>{{ errorText }}</p>
      <button class="reports__btn reports__btn--primary" type="button" @click="load">
        {{ MESSAGES.HALL_RETRY }}
      </button>
    </div>

    <div v-else-if="reports.length === 0" class="reports__state">
      <p>{{ MESSAGES.LOST_REPORTS_EMPTY }}</p>
      <RouterLink class="reports__btn" :to="LOST_REPORTS_ROUTE">{{ MESSAGES.LOST_REPORTS_EMPTY_GO }}</RouterLink>
    </div>

    <ul v-else class="reports__list">
      <li v-for="report in reports" :key="report.id" class="reports__card" :class="{ 'is-closed': report.status === CLOSED }">
        <div class="reports__row">
          <span class="reports__category">{{ report.category || MESSAGES.FIELD_KEYWORDS }}</span>
          <span class="reports__status" :class="report.status === CLOSED ? 'reports__status--closed' : ''">
            {{ report.status === CLOSED ? MESSAGES.LOST_REPORT_CLOSED_TAG : MESSAGES.LOST_REPORT_ACTIVE_TAG }}
          </span>
        </div>

        <dl class="reports__detail">
          <div>
            <dt>{{ MESSAGES.FIELD_LOCATION }}</dt>
            <dd>{{ locationName(report.locationCode) }}</dd>
          </div>
          <div>
            <dt>{{ MESSAGES.FIELD_KEYWORDS }}</dt>
            <dd>{{ report.keywords || '—' }}</dd>
          </div>
          <div>
            <dt>{{ MESSAGES.FIELD_LOST_DATE }}</dt>
            <dd>{{ report.lostDate ? formatDate(report.lostDate) : '—' }}</dd>
          </div>
        </dl>

        <p v-if="report.status === CLOSED" class="reports__closed-tip">{{ MESSAGES.LOST_REPORT_CLOSED_TIP }}</p>

        <div class="reports__actions">
          <template v-if="report.status === ACTIVE">
            <button class="reports__btn" type="button" :disabled="submitting" @click="startEdit(report)">
              {{ MESSAGES.LOST_REPORT_EDIT }}
            </button>
            <button class="reports__btn" type="button" :disabled="submitting" @click="onClose(report)">
              {{ MESSAGES.LOST_REPORT_CLOSE }}
            </button>
          </template>
          <button v-else class="reports__btn reports__btn--primary" type="button" :disabled="submitting" @click="onReopen(report)">
            {{ MESSAGES.LOST_REPORT_REOPEN }}
          </button>
        </div>
      </li>
    </ul>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import {
  closeLostReport,
  createLostReport,
  fetchLostReports,
  reopenLostReport,
  updateLostReport,
} from '@/api/lost-reports'
import type { LostReport } from '@/api/types'
import type { LostReportFormValues } from '@/utils/lost-report-form'
import {
  createEmptyReportForm,
  reportToForm,
  toReportPayload,
  validateReportForm,
} from '@/utils/lost-report-form'
import {
  HALL_ROUTE,
  LOST_REPORTS_ROUTE,
  LOST_REPORT_ACTIVE_LIMIT,
  PAGE_SIZE_MAX,
} from '@/constants/config'
import { ITEM_CATEGORIES } from '@/constants/categories'
import {
  LOCATION_GROUPS,
  OTHER_LOCATION,
  OTHER_LOCATION_CODE,
  getLocationName,
} from '@/constants/locations'
import { LostReportStatus } from '@/constants/enums'
import { MESSAGES } from '@/constants/messages'
import { ApiError } from '@/utils/request'
import { formatDate, getTodayDate } from '@/utils/time'
import { toast } from '@/utils/toast'

const ACTIVE = LostReportStatus.ACTIVE
const CLOSED = LostReportStatus.CLOSED

const reports = ref<LostReport[]>([])
const loading = ref(false)
const errorText = ref('')
const submitting = ref(false)

const formOpen = ref(false)
const editingId = ref<number | null>(null)
const form = reactive<LostReportFormValues>(createEmptyReportForm())
const formError = ref('')
const maxDate = getTodayDate()

const activeCount = computed(
  () => reports.value.filter((report) => report.status === ACTIVE).length,
)

function locationName(code: string | null): string {
  return code ? getLocationName(code) : '—'
}

async function load(): Promise<void> {
  loading.value = true
  errorText.value = ''
  try {
    // 本人订阅数量有限，一次取满一页，不做翻页
    const result = await fetchLostReports({ page: 1, size: PAGE_SIZE_MAX }, { silent: true })
    reports.value = result.list
  } catch (error) {
    reports.value = []
    errorText.value = error instanceof ApiError ? error.message : MESSAGES.LOST_REPORTS_LOAD_FAILED
  } finally {
    loading.value = false
  }
}

function startCreate(): void {
  editingId.value = null
  Object.assign(form, createEmptyReportForm())
  formError.value = ''
  formOpen.value = true
}

function startEdit(report: LostReport): void {
  editingId.value = report.id
  Object.assign(form, reportToForm(report))
  formError.value = ''
  formOpen.value = true
}

function cancelForm(): void {
  formOpen.value = false
  editingId.value = null
  formError.value = ''
}

async function onSubmit(): Promise<void> {
  if (submitting.value) return

  const invalid = validateReportForm(form)
  if (invalid) {
    formError.value = invalid
    return
  }

  formError.value = ''
  submitting.value = true
  try {
    const payload = toReportPayload(form)
    if (editingId.value == null) {
      await createLostReport(payload, { silent: true })
    } else {
      await updateLostReport(editingId.value, payload, { silent: true })
    }
    toast.success(MESSAGES.LOST_REPORT_SAVED)
    cancelForm()
    await load()
  } catch (error) {
    formError.value = error instanceof ApiError ? error.message : MESSAGES.UNKNOWN_ERROR
  } finally {
    submitting.value = false
  }
}

async function onClose(report: LostReport): Promise<void> {
  if (submitting.value) return
  submitting.value = true
  try {
    await closeLostReport(report.id, { silent: true })
    toast.success(MESSAGES.LOST_REPORT_CLOSED_DONE)
    await load()
  } catch (error) {
    errorText.value = error instanceof ApiError ? error.message : MESSAGES.UNKNOWN_ERROR
  } finally {
    submitting.value = false
  }
}

async function onReopen(report: LostReport): Promise<void> {
  if (submitting.value) return
  submitting.value = true
  try {
    await reopenLostReport(report.id, { silent: true })
    toast.success(MESSAGES.LOST_REPORT_REOPENED_DONE)
    await load()
  } catch (error) {
    errorText.value = error instanceof ApiError ? error.message : MESSAGES.UNKNOWN_ERROR
  } finally {
    submitting.value = false
  }
}

onMounted(() => { void load() })
</script>

<style scoped>
.reports {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-md);
}

.reports__head {
  display: flex;
  gap: var(--lf-spacing-md);
  align-items: flex-start;
  justify-content: space-between;
}

.reports__title {
  margin: 0 0 var(--lf-spacing-xs);
  font-size: var(--lf-font-size-xl);
}

.reports__desc {
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.reports__back {
  flex: none;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
  text-decoration: none;
}

.reports__back:hover {
  color: var(--lf-color-primary);
}

.reports__toolbar {
  display: flex;
  align-items: center;
  gap: var(--lf-spacing-sm);
  flex-wrap: wrap;
}

.reports__limit-tip {
  color: var(--lf-color-warning);
  font-size: var(--lf-font-size-sm);
}

.reports__form {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-sm);
  padding: var(--lf-spacing-md);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-md);
  background: var(--lf-color-bg);
}

.reports__form-title {
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
  font-weight: 600;
}

.reports__field {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-xs);
}

.reports__label {
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.reports__input {
  width: 100%;
  height: 36px;
  padding: 0 10px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font: inherit;
}

.reports__input:focus {
  border-color: var(--lf-color-primary);
  outline: 2px solid rgb(37 99 235 / 18%);
}

.reports__error {
  margin: 0;
  padding: var(--lf-spacing-sm) 10px;
  border: 1px solid var(--lf-color-danger-border);
  border-radius: var(--lf-radius-sm);
  color: var(--lf-color-danger);
  font-size: var(--lf-font-size-sm);
  line-height: 1.5;
}

.reports__form-actions {
  display: flex;
  gap: var(--lf-spacing-sm);
}

.reports__state {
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

.reports__state--error {
  border-color: var(--lf-color-danger-border);
  color: var(--lf-color-danger);
}

.reports__list {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-md);
  margin: 0;
  padding: 0;
  list-style: none;
}

.reports__card {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-sm);
  padding: var(--lf-spacing-lg);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
}

.reports__card.is-closed {
  opacity: 0.82;
}

.reports__row {
  display: flex;
  gap: var(--lf-spacing-sm);
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
}

.reports__category {
  font-weight: 600;
}

.reports__status {
  flex: none;
  padding: 1px 9px;
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-primary-soft);
  color: var(--lf-color-primary);
  font-size: 12px;
}

.reports__status--closed {
  background: var(--lf-color-bg);
  color: var(--lf-color-text-muted);
}

.reports__detail {
  display: flex;
  gap: var(--lf-spacing-lg);
  margin: 0;
  flex-wrap: wrap;
}

.reports__detail dt {
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
}

.reports__detail dd {
  margin: 0;
}

.reports__closed-tip {
  margin: 0;
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
}

.reports__actions {
  display: flex;
  gap: var(--lf-spacing-sm);
}

.reports__btn {
  display: inline-flex;
  align-items: center;
  height: 32px;
  padding: 0 12px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font: inherit;
  font-size: 14px;
  cursor: pointer;
  text-decoration: none;
}

.reports__btn:hover:not(:disabled) {
  border-color: var(--lf-color-primary);
  color: var(--lf-color-primary);
}

.reports__btn--primary {
  border-color: var(--lf-color-primary);
  background: var(--lf-color-primary);
  color: #fff;
}

.reports__btn--primary:hover:not(:disabled) {
  background: var(--lf-color-primary-hover);
  color: #fff;
}

.reports__btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
</style>
