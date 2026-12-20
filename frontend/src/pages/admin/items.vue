<!--
  物品审核（/admin/items，LF-050）

  分工（与 /admin/reports 划清边界）：
  - 这里管「物品本身」：待审核队列、退回、下架、异常关闭；
  - 举报的结案与冻结在 /admin/reports，本页只提供入口链接。

  两条硬规则：
  1. 下架只进「已关闭」、异常关闭只进「异常关闭」，两者都不写「已归还」；
  2. 操作记录只读展示，页面上没有任何编辑或删除入口。
-->
<template>
  <main class="page adm adm-items" data-page="admin-items">
    <header class="adm__head">
      <div>
        <h1 class="adm__title">{{ MESSAGES.ADMIN_ITEMS_TITLE }}</h1>
        <p class="adm__desc">{{ MESSAGES.ADMIN_ITEMS_DESC }}</p>
      </div>
      <nav class="adm__nav">
        <RouterLink class="adm__nav-link adm__nav-link--active" :to="ADMIN_ITEMS_ROUTE">
          {{ MESSAGES.ADMIN_NAV_ITEMS }}
        </RouterLink>
        <RouterLink class="adm__nav-link" :to="ADMIN_REPORTS_ROUTE">
          {{ MESSAGES.ADMIN_NAV_REPORTS }}
        </RouterLink>
        <RouterLink class="adm__nav-link" :to="HALL_ROUTE">{{ MESSAGES.ADMIN_BACK_HALL }}</RouterLink>
      </nav>
    </header>

    <div class="adm__filters">
      <button
        v-for="filter in filters"
        :key="filter.value"
        class="adm__chip"
        :class="{ 'adm__chip--active': statusFilter === filter.value }"
        type="button"
        @click="changeFilter(filter.value)"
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

    <p v-else-if="items.length === 0" class="adm__state">{{ MESSAGES.ADMIN_EMPTY }}</p>

    <ul v-else class="adm__list">
      <li v-for="item in items" :key="item.id" class="adm__card">
        <div class="adm__card-main">
          <div class="adm__thumb">
            <img
              v-if="item.coverImageUrl && !brokenCovers.has(item.id)"
              class="adm__img"
              v-item-image="item.coverImageUrl"
              :alt="item.title"
              loading="lazy"
              @error="markCoverBroken(item.id)"
            />
            <span v-else class="adm__placeholder">{{ MESSAGES.DETAIL_NO_IMAGE }}</span>
          </div>

          <div class="adm__card-body">
            <div class="adm__row">
              <h2 class="adm__item-title">{{ item.title }}</h2>
              <StatusTag :status="item.itemStatus" kind="item" />
            </div>

            <p class="adm__meta">
              {{ MESSAGES.FIELD_CATEGORY }}：{{ item.category }} ·
              {{ MESSAGES.FIELD_PLACE }}：{{ item.pickupPlace }}
            </p>
            <p class="adm__meta">
              {{ MESSAGES.FIELD_PICKUP_DATE }}：{{ formatDate(item.pickupDate) }} ·
              {{ MESSAGES.ADMIN_ITEM_PUBLISHER }}：{{ item.publisherName || formatUserId(item.publisherId) }}
            </p>
            <p class="adm__meta">
              {{ MESSAGES.FIELD_CREATED_AT }}：{{ formatDateTime(item.createdAt) }}
            </p>

            <div class="adm__actions">
              <template v-if="item.itemStatus === ItemStatus.PENDING_AUDIT">
                <button
                  class="adm__btn adm__btn--primary"
                  type="button"
                  :disabled="actingId === item.id"
                  @click="doApprove(item)"
                >
                  {{ actingId === item.id ? MESSAGES.ADMIN_APPROVING : MESSAGES.ADMIN_APPROVE }}
                </button>
                <button class="adm__btn" type="button" @click="openDialog('send-back', item)">
                  {{ MESSAGES.ADMIN_SEND_BACK }}
                </button>
              </template>
              <button class="adm__btn" type="button" @click="toggleDetail(item)">
                {{ expandedId === item.id ? MESSAGES.ADMIN_ITEM_COLLAPSE : MESSAGES.ADMIN_ITEM_DETAIL }}
              </button>
            </div>
          </div>
        </div>

        <!-- 展开区：隐藏核验信息 + 关闭类动作 + 只读操作记录 -->
        <div v-if="expandedId === item.id" class="adm__detail">
          <ItemPhotos :item="item" review />
          <dl class="adm__dl">
            <div>
              <dt>{{ MESSAGES.FIELD_DESCRIPTION }}</dt>
              <dd>{{ item.description }}</dd>
            </div>
            <div>
              <dt>{{ MESSAGES.ADMIN_ITEM_HIDDEN }}</dt>
              <dd>{{ item.hiddenFeature || '—' }}</dd>
            </div>
            <div v-if="item.sendBackReason">
              <dt>{{ MESSAGES.DETAIL_SENT_BACK_REASON }}</dt>
              <dd>{{ item.sendBackReason }}</dd>
            </div>
            <div v-if="item.closeReason">
              <dt>{{ MESSAGES.DETAIL_CLOSE_REASON }}</dt>
              <dd>{{ item.closeReason }}</dd>
            </div>
          </dl>

          <div v-if="canCloseItem(item)" class="adm__detail-actions">
            <button v-if="!item.handoverDisputed" class="adm__btn" type="button" @click="openDialog('takedown', item)">
              {{ MESSAGES.ADMIN_TAKEDOWN }}
            </button>
            <button v-if="item.itemStatus !== ItemStatus.AVAILABLE" class="adm__btn adm__btn--danger" type="button" @click="openDialog('abnormal', item)">
              {{ MESSAGES.ADMIN_CLOSE_ABNORMAL }}
            </button>
          </div>

          <section class="adm__logs">
            <div class="adm__logs-head">
              <h3 class="adm__logs-title">{{ MESSAGES.ADMIN_LOGS_TITLE }}</h3>
            </div>
            <p v-if="logsLoading" class="adm__logs-state">{{ MESSAGES.ADMIN_LOADING }}</p>
            <p v-else-if="logs.length === 0" class="adm__logs-state">{{ MESSAGES.ADMIN_LOGS_EMPTY }}</p>
            <ol v-else class="adm__log-list">
              <li v-for="log in logs" :key="log.id" class="adm__log">
                <time class="adm__log-time">{{ formatDateTime(log.createdAt) }}</time>
                <span class="adm__log-text">
                  {{
                    formatOperationLog(
                      log.fromStatus ? getItemStatusLabel(log.fromStatus) : null,
                      getItemStatusLabel(log.toStatus),
                      log.reason,
                    )
                  }}
                </span>
                <span class="adm__log-operator">
                  {{ log.operatorName || formatUserId(log.operatorId) }}
                </span>
              </li>
            </ol>
          </section>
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

    <!-- 退回 / 下架 / 异常关闭共用弹层：动作不同，字段相同 -->
    <AdminActionDialog
      v-if="dialog"
      :title="dialogUi.title"
      :desc="dialogUi.desc"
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
import ItemPhotos from '@/components/ItemPhotos.vue'
import StatusTag from '@/components/StatusTag.vue'
import AdminActionDialog from '@/components/AdminActionDialog.vue'
import {
  approveItem,
  closeItemAbnormally,
  fetchAdminItems,
  fetchItemLogs,
  sendBackItem,
  takedownItem,
} from '@/api/admin'
import type { ItemDetail, OperationLog } from '@/api/types'
import {
  ADMIN_HOME_ROUTE,
  ADMIN_PAGE_SIZE,
  ADMIN_REASON_MAX,
  HALL_ROUTE,
} from '@/constants/config'
import {
  MESSAGES,
  formatAdminTotal,
  formatOperationLog,
  formatPageInfo,
  formatUserId,
} from '@/constants/messages'
import { ItemStatus, getItemStatusLabel } from '@/constants/status'
import { ApiError } from '@/utils/request'
import { formatDate, formatDateTime } from '@/utils/time'
import { toast } from '@/utils/toast'

/** 后台两个页面的互相导航：路径集中在此，模板不写裸字符串 */
const ADMIN_ITEMS_ROUTE = ADMIN_HOME_ROUTE
const ADMIN_REPORTS_ROUTE = '/admin/reports'

type DialogKind = 'send-back' | 'takedown' | 'abnormal'

const filters: { value: '' | ItemStatus; label: string }[] = [
  { value: '', label: MESSAGES.ADMIN_FILTER_ALL },
  { value: ItemStatus.PENDING_AUDIT, label: MESSAGES.ADMIN_ITEMS_FILTER_PENDING },
  { value: ItemStatus.SENT_BACK, label: MESSAGES.ADMIN_ITEMS_FILTER_BACK },
  { value: ItemStatus.CLOSED, label: MESSAGES.ADMIN_ITEMS_FILTER_CLOSED },
]

const statusFilter = ref<'' | ItemStatus>('')
const page = ref(1)
const items = ref<ItemDetail[]>([])
const total = ref(0)
const loading = ref(false)
const errorText = ref('')

const expandedId = ref(0)
const logs = ref<OperationLog[]>([])
const logsLoading = ref(false)

const actingId = ref(0)
const brokenCovers = ref(new Set<number>())

const dialog = ref<{ kind: DialogKind; item: ItemDetail } | null>(null)
const dialogSubmitting = ref(false)
const dialogError = ref('')

const pageCount = computed(() => Math.max(1, Math.ceil(total.value / ADMIN_PAGE_SIZE)))

const dialogUi = computed(() => {
  const kind = dialog.value?.kind
  if (kind === 'takedown') {
    return { title: MESSAGES.ADMIN_TAKEDOWN_TITLE, desc: MESSAGES.ADMIN_TAKEDOWN_DESC }
  }
  if (kind === 'abnormal') {
    return { title: MESSAGES.ADMIN_CLOSE_ABNORMAL_TITLE, desc: MESSAGES.ADMIN_CLOSE_ABNORMAL_DESC }
  }
  return { title: MESSAGES.ADMIN_SEND_BACK_TITLE, desc: MESSAGES.ADMIN_SEND_BACK_DESC }
})

/** 与 mock 的 canCloseFrom 同口径：只有这三种状态能关，终态不再给按钮 */
function canCloseItem(item: ItemDetail): boolean {
  return (
    item.itemStatus === ItemStatus.AVAILABLE ||
    item.itemStatus === ItemStatus.CLAIMING ||
    item.itemStatus === ItemStatus.PENDING_HANDOVER
  )
}

function markCoverBroken(id: number): void {
  brokenCovers.value.add(id)
}

async function load(): Promise<void> {
  loading.value = true
  errorText.value = ''
  try {
    const result = await fetchAdminItems({
      ...(statusFilter.value ? { itemStatus: statusFilter.value } : {}),
      page: page.value,
      size: ADMIN_PAGE_SIZE,
    })
    items.value = result.list
    total.value = result.total
    // 展开的那条可能已被操作移出当前筛选：收起，避免下方详情指向不存在的行
    if (expandedId.value && !result.list.some((item) => item.id === expandedId.value)) {
      expandedId.value = 0
      logs.value = []
    }
  } catch (error) {
    errorText.value = error instanceof ApiError ? error.message : MESSAGES.UNKNOWN_ERROR
  } finally {
    loading.value = false
  }
}

async function loadLogs(itemId: number): Promise<void> {
  logsLoading.value = true
  try {
    const entries = await fetchItemLogs(itemId)
    if (expandedId.value === itemId) logs.value = entries
  } catch (error) {
    if (expandedId.value !== itemId) return
    logs.value = []
    toast.error(error instanceof ApiError ? error.message : MESSAGES.UNKNOWN_ERROR)
  } finally {
    if (expandedId.value === itemId) logsLoading.value = false
  }
}

function changeFilter(value: '' | ItemStatus): void {
  statusFilter.value = value
  page.value = 1
  expandedId.value = 0
  logs.value = []
  void load()
}

function goPage(target: number): void {
  page.value = target
  expandedId.value = 0
  logs.value = []
  void load()
}

async function toggleDetail(item: ItemDetail): Promise<void> {
  if (expandedId.value === item.id) {
    expandedId.value = 0
    logs.value = []
    return
  }
  expandedId.value = item.id
  logs.value = []
  await loadLogs(item.id)
}

async function doApprove(item: ItemDetail): Promise<void> {
  if (actingId.value) return
  actingId.value = item.id
  try {
    await approveItem(item.id)
    toast.success(MESSAGES.ADMIN_APPROVE_DONE)
    await load()
  } catch (error) {
    toast.error(error instanceof ApiError ? error.message : MESSAGES.UNKNOWN_ERROR)
  } finally {
    actingId.value = 0
  }
}

function openDialog(kind: DialogKind, item: ItemDetail): void {
  dialog.value = { kind, item }
  dialogError.value = ''
}

function closeDialog(): void {
  if (dialogSubmitting.value) return
  dialog.value = null
  dialogError.value = ''
}

async function onDialogConfirm(payload: { action?: string; reason: string }): Promise<void> {
  const target = dialog.value
  if (!target || dialogSubmitting.value) return

  dialogSubmitting.value = true
  dialogError.value = ''
  try {
    let doneText: string = MESSAGES.ADMIN_SEND_BACK_DONE
    if (target.kind === 'send-back') {
      await sendBackItem(target.item.id, payload.reason)
    } else if (target.kind === 'takedown') {
      doneText = MESSAGES.ADMIN_TAKEDOWN_DONE
      await takedownItem(target.item.id, payload.reason)
    } else {
      doneText = MESSAGES.ADMIN_CLOSE_ABNORMAL_DONE
      await closeItemAbnormally(target.item.id, payload.reason)
    }
    toast.success(doneText)
    const expanded = expandedId.value === target.item.id
    dialog.value = null
    await load()
    if (expanded) await loadLogs(target.item.id)
  } catch (error) {
    dialogError.value = error instanceof ApiError ? error.message : MESSAGES.UNKNOWN_ERROR
  } finally {
    dialogSubmitting.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.adm-items {
  --lf-font-size-xs: 14px;
  --lf-font-size-sm: 15px;
  --lf-font-size-base: 16px;
  --lf-font-size-md: 17px;
  --lf-font-size-lg: 18px;
}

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
  padding: var(--lf-spacing-md);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-md);
  background: var(--lf-color-surface);
}

.adm__card-main {
  display: flex;
  gap: var(--lf-spacing-md);
}

.adm__thumb {
  flex: 0 0 108px;
  width: 108px;
  height: 108px;
  overflow: hidden;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-bg);
}

.adm__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.adm__placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-xs);
  text-align: center;
}

.adm__card-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.adm__row {
  display: flex;
  gap: var(--lf-spacing-sm);
  align-items: center;
  justify-content: space-between;
}

.adm__item-title {
  margin: 0;
  font-size: var(--lf-font-size-md);
}

.adm__meta {
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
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

.adm__btn--danger {
  border-color: var(--lf-color-danger-border);
  color: var(--lf-color-danger);
}

.adm__detail {
  margin-top: var(--lf-spacing-md);
  padding-top: var(--lf-spacing-md);
  border-top: 1px dashed var(--lf-color-border);
}

.adm__dl {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: var(--lf-spacing-sm) var(--lf-spacing-md);
  margin: var(--lf-spacing-lg) 0 0;
}

.adm__dl dt {
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-xs);
}

.adm__dl dd {
  margin: 2px 0 0;
  color: var(--lf-color-text);
  font-size: var(--lf-font-size-sm);
  line-height: 1.6;
  word-break: break-word;
}

.adm__detail-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lf-spacing-sm);
  margin-top: var(--lf-spacing-md);
}

.adm__logs {
  margin-top: var(--lf-spacing-md);
  padding: var(--lf-spacing-sm) var(--lf-spacing-md);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-bg);
}

.adm__logs-head {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lf-spacing-sm);
  align-items: baseline;
  justify-content: space-between;
}

.adm__logs-title {
  margin: 0;
  font-size: var(--lf-font-size-sm);
}

.adm__logs-tip {
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-xs);
}

.adm__logs-state {
  margin: var(--lf-spacing-sm) 0 0;
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
}

.adm__log-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: var(--lf-spacing-sm) 0 0;
  padding: 0;
  list-style: none;
}

.adm__log {
  display: flex;
  flex-wrap: wrap;
  gap: 4px var(--lf-spacing-sm);
  padding-bottom: 6px;
  border-bottom: 1px dashed var(--lf-color-border);
  font-size: var(--lf-font-size-sm);
}

.adm__log:last-child {
  padding-bottom: 0;
  border-bottom: none;
}

.adm__log-time {
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-xs);
  white-space: nowrap;
}

.adm__log-text {
  flex: 1;
  min-width: 0;
  color: var(--lf-color-text);
}

.adm__log-operator {
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-xs);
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
