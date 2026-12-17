<!--
  争议举报处理（/admin/reports，LF-050）

  边界：这里只给举报结案与留结论，不提供「判定物品归属」的动作。
  - 冻结/解冻交接：写/清 handovers.disputedAt，物品状态不动；
  - 标记争议、更正结论、限制账号：只落在举报单上，物品结局去 /admin/items 操作。

  为什么不在处理弹层里顺手改物品状态：同一条争议从两个入口改，
  很容易出现「举报说已解冻、物品却是异常关闭」的互相矛盾结论（04-status §5）。
-->
<template>
  <main class="page adm adm-reports" data-page="admin-reports">
    <header class="adm__head">
      <div>
        <h1 class="adm__title">{{ MESSAGES.ADMIN_REPORTS_TITLE }}</h1>
        <p class="adm__desc">{{ MESSAGES.ADMIN_REPORTS_DESC }}</p>
      </div>
      <nav class="adm__nav">
        <RouterLink class="adm__nav-link" :to="ADMIN_ITEMS_ROUTE">
          {{ MESSAGES.ADMIN_NAV_ITEMS }}
        </RouterLink>
        <RouterLink class="adm__nav-link adm__nav-link--active" :to="ADMIN_REPORTS_ROUTE">
          {{ MESSAGES.ADMIN_NAV_REPORTS }}
        </RouterLink>
        <RouterLink class="adm__nav-link" :to="HALL_ROUTE">{{ MESSAGES.ADMIN_BACK_HALL }}</RouterLink>
      </nav>
    </header>

    <div class="adm__filters">
      <button
        v-for="filter in filters"
        :key="filter.key"
        class="adm__chip"
        :class="{ 'adm__chip--active': handledFilter === filter.key }"
        type="button"
        @click="changeFilter(filter.key)"
      >
        {{ filter.label }}
      </button>
      <span class="adm__total">{{ formatAdminTotal(total) }}</span>
    </div>

    <p v-if="loading" class="adm__state">{{ MESSAGES.ADMIN_LOADING }}</p>

    <div v-else-if="errorText" class="adm__state adm__state--error" role="alert">
      <p>{{ errorText }}</p>
      <button class="adm__btn adm__btn--primary" type="button" @click="load">
        {{ MESSAGES.ADMIN_RETRY }}
      </button>
    </div>

    <p v-else-if="reports.length === 0" class="adm__state">{{ MESSAGES.ADMIN_EMPTY }}</p>

    <ul v-else class="adm__list">
      <li v-for="report in reports" :key="report.id" class="adm__card">
        <div class="adm__row">
          <div class="adm__tags">
            <span class="adm__tag adm__tag--type">{{ REPORT_TYPE_LABEL[report.reportType] }}</span>
            <span class="adm__tag" :class="report.handled ? 'adm__tag--done' : 'adm__tag--open'">
              {{ report.handled ? MESSAGES.ADMIN_REPORT_HANDLED : MESSAGES.ADMIN_REPORT_OPEN }}
            </span>
          </div>
          <time class="adm__time">{{ formatDateTime(report.createdAt) }}</time>
        </div>

        <p class="adm__meta">
          <template v-if="typeof report.itemId === 'number'">
            {{ MESSAGES.ADMIN_REPORT_ITEM }}：
            <RouterLink class="adm__link" :to="`/items/${report.itemId}`">
              #{{ report.itemId }}
            </RouterLink>
          </template>
          <template v-if="typeof report.handoverId === 'number'">
            · {{ MESSAGES.ADMIN_REPORT_HANDOVER }}：
            <RouterLink class="adm__link" :to="`/handovers/${report.handoverId}`">
              #{{ report.handoverId }}
            </RouterLink>
          </template>
          <template v-if="report.reporterId">
            · {{ MESSAGES.ADMIN_REPORT_REPORTER }}：{{
              report.reporterName || formatUserId(report.reporterId)
            }}
          </template>
        </p>

        <p v-if="report.abnormalReason" class="adm__meta">
          {{ MESSAGES.ADMIN_REPORT_ABNORMAL_REASON }}：
          {{ report.abnormalReason ? HANDOVER_ABNORMAL_REASON_LABEL[report.abnormalReason] : '' }}
        </p>

        <p class="adm__text">{{ report.description }}</p>
        <AdminEvidencePanel v-if="!USE_MOCK && report.itemId" :item-id="report.itemId" />

        <!-- 已处理：只展示结论。动作名 + 说明，不改写成「已解决」这种没有信息的说法 -->
        <p v-if="report.handled" class="adm__result">
          {{ MESSAGES.ADMIN_REPORT_RESULT_LABEL }}：
          {{
            formatReportHandleResult(
              report.handleAction ? REPORT_HANDLE_ACTION_LABEL[report.handleAction] : '—',
              report.handleReason || '—',
            )
          }}
        </p>

        <div v-else class="adm__actions">
          <button class="adm__btn adm__btn--primary" type="button" @click="openDialog(report)">
            {{ MESSAGES.ADMIN_REPORT_HANDLE }}
          </button>
        </div>
      </li>
    </ul>

    <div v-if="!loading && pageCount > 1" class="adm__pager">
      <button class="adm__btn" type="button" :disabled="page <= 1" @click="goPage(page - 1)">
        {{ MESSAGES.ADMIN_PREV }}
      </button>
      <span class="adm__pager-info">{{ formatPageInfo(page, pageCount) }}</span>
      <button
        class="adm__btn"
        type="button"
        :disabled="page >= pageCount"
        @click="goPage(page + 1)"
      >
        {{ MESSAGES.ADMIN_NEXT }}
      </button>
    </div>

    <AdminActionDialog
      v-if="dialog"
      :title="reviewing ? MESSAGES.ADMIN_REVIEW_TITLE : MESSAGES.ADMIN_REPORT_HANDLE_TITLE"
      :check-custody="!USE_MOCK"
      :desc="reviewing ? MESSAGES.ADMIN_REVIEW_DESC : MESSAGES.ADMIN_REPORT_HANDLE_DESC"
      :options="dialogOptions"
      :max-length="ADMIN_REASON_MAX"
      :confirm-text="MESSAGES.ADMIN_CONFIRM"
      :submitting="dialogSubmitting"
      :error-text="dialogError"
      @cancel="closeDialog"
      @confirm="onDialogConfirm"
    />
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import AdminEvidencePanel from '@/components/AdminEvidencePanel.vue'
import AdminActionDialog from '@/components/AdminActionDialog.vue'
import { fetchAdminReports, handleReport, reviewClaim } from '@/api/admin'
import type { Report } from '@/api/types'
import {
  ADMIN_HOME_ROUTE,
  ADMIN_PAGE_SIZE,
  ADMIN_REASON_MAX,
  HALL_ROUTE,
  USE_MOCK,
} from '@/constants/config'
import {
  HANDOVER_ABNORMAL_REASON_LABEL,
  REPORT_HANDLE_ACTION_LABEL,
  REPORT_HANDLE_ACTIONS_BY_TYPE,
  REPORT_TYPE_LABEL,
  ReportHandleAction,
  ReportType,
} from '@/constants/enums'
import {
  MESSAGES,
  formatAdminTotal,
  formatPageInfo,
  formatReportHandleResult,
  formatUserId,
} from '@/constants/messages'
import { ApiError } from '@/utils/request'
import { formatDateTime } from '@/utils/time'
import { toast } from '@/utils/toast'

const ADMIN_ITEMS_ROUTE = ADMIN_HOME_ROUTE
const ADMIN_REPORTS_ROUTE = '/admin/reports'

/** 空串表示不过滤：`handled` 是布尔，查询参数只能给 true/false */
type HandledFilter = '' | 'true' | 'false'

const filters: { key: HandledFilter; label: string }[] = [
  { key: 'false', label: MESSAGES.ADMIN_REPORTS_FILTER_OPEN },
  { key: 'true', label: MESSAGES.ADMIN_REPORTS_FILTER_DONE },
  { key: '', label: MESSAGES.ADMIN_FILTER_ALL },
]

const handledFilter = ref<HandledFilter>('false')
const page = ref(1)
const reports = ref<Report[]>([])
const total = ref(0)
const loading = ref(false)
const errorText = ref('')

const dialog = ref<Report | null>(null)
const dialogSubmitting = ref(false)
const dialogError = ref('')

const pageCount = computed(() => Math.max(1, Math.ceil(total.value / ADMIN_PAGE_SIZE)))

/** 弹层下拉选项：与 AdminActionDialog 的 options 结构一致，组件只负责渲染 */
interface DialogOption {
  value: string
  label: string
}

/** 动作按举报类型过滤：交接类才有冻结/解冻，物品类只能标记、改判或限号 */
const reviewing = computed(() => !USE_MOCK && dialog.value?.reportType === ReportType.CLAIM_APPEAL)
const dialogOptions = computed<DialogOption[]>(() => {
  const report = dialog.value
  if (!report) return []
  if (reviewing.value) return [
    { value: 'MAINTAIN_REJECT', label: MESSAGES.ADMIN_REVIEW_UPHOLD },
    { value: 'REOPEN_VERIFY', label: MESSAGES.ADMIN_REVIEW_REOPEN },
  ]
  const actions = REPORT_HANDLE_ACTIONS_BY_TYPE[report.reportType] ?? []
  return actions.map((value) => ({
    value,
    label: value === ReportHandleAction.RESTRICT_ACCOUNT && report.peerId
      ? `限制对方账号（${report.peerName || '学生'} #${report.peerId}）`
      : REPORT_HANDLE_ACTION_LABEL[value],
  }))
})

async function load(): Promise<void> {
  loading.value = true
  errorText.value = ''
  try {
    const result = await fetchAdminReports({
      ...(handledFilter.value ? { handled: handledFilter.value === 'true' } : {}),
      page: page.value,
      size: ADMIN_PAGE_SIZE,
    })
    reports.value = result.list
    total.value = result.total
  } catch (error) {
    errorText.value = error instanceof ApiError ? error.message : MESSAGES.UNKNOWN_ERROR
  } finally {
    loading.value = false
  }
}

function changeFilter(value: HandledFilter): void {
  handledFilter.value = value
  page.value = 1
  void load()
}

function goPage(target: number): void {
  page.value = target
  void load()
}

function openDialog(report: Report): void {
  dialog.value = report
  dialogError.value = ''
}

function closeDialog(): void {
  if (dialogSubmitting.value) return
  dialog.value = null
  dialogError.value = ''
}

async function onDialogConfirm(payload: { action?: string; reason: string; custodyConfirmed?: boolean }): Promise<void> {
  const target = dialog.value
  if (!target || dialogSubmitting.value) return

  dialogSubmitting.value = true
  dialogError.value = ''
  try {
    if (reviewing.value && target.claimId && (payload.action === 'MAINTAIN_REJECT' || payload.action === 'REOPEN_VERIFY')) {
      await reviewClaim(target.claimId, payload.action, payload.reason)
    } else {
      await handleReport(target.id, {
        action: payload.action as ReportHandleAction,
        reason: payload.reason,
        custodyConfirmed: payload.custodyConfirmed,
      })
    }
    toast.success(MESSAGES.ADMIN_REPORT_DONE)
    dialog.value = null
    // 默认筛选「待处理」：处理完这条就从列表消失，重新拉一次才不会留下过期行
    await load()
  } catch (error) {
    dialogError.value = error instanceof ApiError ? error.message : MESSAGES.UNKNOWN_ERROR
  } finally {
    dialogSubmitting.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.adm__head {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lf-spacing-md);
  align-items: flex-start;
  justify-content: space-between;
}

.adm__title {
  margin: 0 0 6px;
  font-size: var(--lf-font-size-lg);
}

.adm__desc {
  margin: 0;
  max-width: 62ch;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
  line-height: 1.7;
}

.adm__nav {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lf-spacing-sm);
}

.adm__nav-link {
  padding: 6px 12px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  color: var(--lf-color-text);
  font-size: var(--lf-font-size-sm);
  text-decoration: none;
}

.adm__nav-link--active {
  border-color: var(--lf-color-primary);
  background: var(--lf-color-primary);
  color: #fff;
}

.adm__filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lf-spacing-sm);
  align-items: center;
  margin-top: var(--lf-spacing-md);
}

.adm__chip {
  padding: 6px 14px;
  border: 1px solid var(--lf-color-border);
  border-radius: 999px;
  background: var(--lf-color-surface);
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.adm__chip--active {
  border-color: var(--lf-color-primary);
  color: var(--lf-color-primary);
  font-weight: 600;
}

.adm__total {
  margin-left: auto;
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
}

.adm__state {
  margin: var(--lf-spacing-lg) 0;
  padding: var(--lf-spacing-lg);
  border: 1px dashed var(--lf-color-border);
  border-radius: var(--lf-radius-md);
  color: var(--lf-color-text-secondary);
  text-align: center;
}

.adm__state--error {
  border-style: solid;
  border-color: var(--lf-color-danger-border);
  color: var(--lf-color-danger);
}

.adm__list {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-md);
  margin: var(--lf-spacing-md) 0 0;
  padding: 0;
  list-style: none;
}

.adm__card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: var(--lf-spacing-md);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-md);
  background: var(--lf-color-surface);
}

.adm__row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lf-spacing-sm);
  align-items: center;
  justify-content: space-between;
}

.adm__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.adm__tag {
  padding: 2px 10px;
  border: 1px solid var(--lf-color-border);
  border-radius: 999px;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-xs);
}

.adm__tag--type {
  border-color: var(--lf-color-primary);
  color: var(--lf-color-primary);
}

.adm__tag--open {
  border-color: var(--lf-color-danger-border);
  color: var(--lf-color-danger);
}

.adm__tag--done {
  border-color: var(--lf-color-success);
  color: var(--lf-color-success);
}

.adm__time {
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-xs);
}

.adm__meta {
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
  line-height: 1.6;
}

.adm__link {
  color: var(--lf-color-primary);
  text-decoration: none;
}

.adm__text {
  margin: 0;
  padding: 8px 10px;
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-bg);
  color: var(--lf-color-text);
  font-size: var(--lf-font-size-sm);
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
}

.adm__result {
  margin: 0;
  color: var(--lf-color-text);
  font-size: var(--lf-font-size-sm);
  line-height: 1.6;
}

.adm__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lf-spacing-sm);
  margin-top: 4px;
}

.adm__btn {
  padding: 6px 14px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font-size: var(--lf-font-size-sm);
}

.adm__btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.adm__btn--primary {
  border-color: var(--lf-color-primary);
  background: var(--lf-color-primary);
  color: #fff;
}

.adm__pager {
  display: flex;
  gap: var(--lf-spacing-sm);
  align-items: center;
  justify-content: center;
  margin-top: var(--lf-spacing-lg);
}

.adm__pager-info {
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}
</style>
