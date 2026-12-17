<!--
  我的发布（/my/items，D1）

  为什么要有这一页：大厅右上角一直挂着「我的发布」入口，发布成功、编辑保存成功后也都跳这里，
  但页面长期是占位空壳，用户发完东西落地就是白屏。这里补上真正的列表。

  口径：
  · 只列本人发布的物品，含待审核、已退回、已关闭等不进大厅的状态（03-api §3.2 `GET /items/mine`）；
  · 退回原因只在「已退回」时显示——状态推进后再挂旧原因，会被读成「还能改稿」；
  · 操作按状态给：已退回给「去修改」，认领中/待交接给「查看申请」，待交接另给交接入口；
  · 关闭发布复用 ReportDialog 的 close 模式，与详情页同一个写口，不另写一套原因表单。
-->
<template>
  <main class="page my-items" data-page="my-items">
    <header class="my-items__head">
      <div class="my-items__head-text">
        <h1 class="my-items__title">{{ MESSAGES.MY_ITEMS_TITLE }}</h1>
        <p class="my-items__desc">{{ MESSAGES.MY_ITEMS_DESC }}</p>
      </div>
      <div class="my-items__head-actions">
        <RouterLink class="my-items__link" :to="HALL_ROUTE">{{ MESSAGES.DETAIL_BACK }}</RouterLink>
        <RouterLink class="my-items__btn my-items__btn--primary" :to="PUBLISH_ROUTE">
          {{ MESSAGES.MY_ITEMS_PUBLISH_ENTRY }}
        </RouterLink>
      </div>
    </header>

    <nav class="my-items__filters" aria-label="按状态筛选">
      <button
        v-for="filter in FILTERS"
        :key="filter.key"
        type="button"
        class="my-items__filter"
        :class="{ 'my-items__filter--active': activeFilter === filter.key }"
        :aria-pressed="activeFilter === filter.key"
        @click="selectFilter(filter.key)"
      >
        {{ filter.label }}
      </button>
    </nav>

    <p v-if="loading" class="my-items__state">{{ MESSAGES.MY_ITEMS_LOADING }}</p>

    <div v-else-if="errorText" class="my-items__state my-items__state--error" role="alert">
      <p>{{ errorText }}</p>
      <button class="my-items__btn my-items__btn--primary" type="button" @click="load">
        {{ MESSAGES.HALL_RETRY }}
      </button>
    </div>

    <div v-else-if="list.length === 0" class="my-items__state">
      <p>{{ MESSAGES.MY_ITEMS_EMPTY }}</p>
      <RouterLink class="my-items__btn" :to="PUBLISH_ROUTE">{{ MESSAGES.MY_ITEMS_EMPTY_GO }}</RouterLink>
    </div>

    <template v-else>
      <p class="my-items__total">{{ formatHallTotal(total) }}</p>

      <ul class="my-items__list">
        <li v-for="item in list" :key="item.id" class="my-items__card">
          <div class="my-items__thumb">
            <img
              v-if="item.coverImageUrl && !brokenCovers.has(item.id)"
              class="my-items__img"
              v-item-image="item.coverImageUrl"
              :alt="item.title"
              loading="lazy"
              @error="markCoverBroken(item.id)"
            />
            <span v-else class="my-items__placeholder">{{ MESSAGES.DETAIL_NO_IMAGE }}</span>
          </div>

          <div class="my-items__body">
            <div class="my-items__row">
              <RouterLink class="my-items__name" :to="`/items/${item.id}`">
                {{ item.title }}
              </RouterLink>
              <StatusTag v-if="!needsImages(item)" :status="item.itemStatus" kind="item" />
              <span v-else class="my-items__reason">{{ MESSAGES.PUBLISH_RESUME_TIP }}</span>
            </div>

            <dl class="my-items__meta">
              <div>
                <dt>{{ MESSAGES.FIELD_CATEGORY }}</dt>
                <dd>{{ item.category }}</dd>
              </div>
              <div>
                <dt>{{ MESSAGES.FIELD_PLACE }}</dt>
                <dd>{{ item.pickupPlace }}</dd>
              </div>
              <div>
                <dt>{{ MESSAGES.FIELD_PICKUP_DATE }}</dt>
                <dd>{{ formatDate(item.pickupDate) }}</dd>
              </div>
              <div>
                <dt>{{ MESSAGES.FIELD_CREATED_AT }}</dt>
                <dd>{{ formatDateTime(item.createdAt) }}</dd>
              </div>
            </dl>

            <p class="my-items__text">{{ item.description }}</p>

            <p v-if="item.sendBackReason" class="my-items__reason">
              {{ MESSAGES.MY_ITEMS_SEND_BACK_REASON }}：{{ item.sendBackReason }}
            </p>

            <div class="my-items__actions">
              <RouterLink
                v-if="item.itemStatus === ItemStatus.SENT_BACK || needsImages(item)"
                class="my-items__btn my-items__btn--primary"
                :to="`/items/${item.id}/edit`"
              >
                {{ needsImages(item) ? MESSAGES.PUBLISH_RESUME : MESSAGES.MY_ITEMS_EDIT }}
              </RouterLink>

              <RouterLink
                v-if="hasClaims(item)"
                class="my-items__btn"
                :to="`/my/items/${item.id}/claims`"
              >
                {{ MESSAGES.MY_ITEMS_CLAIMS }}
              </RouterLink>

              <RouterLink
                v-if="item.itemStatus === ItemStatus.PENDING_HANDOVER && item.handoverId"
                class="my-items__btn my-items__btn--primary"
                :to="`/handovers/${item.handoverId}`"
              >
                {{ MESSAGES.MY_ITEMS_HANDOVER }}
              </RouterLink>

              <RouterLink class="my-items__btn" :to="`/items/${item.id}`">
                {{ MESSAGES.MY_ITEMS_DETAIL }}
              </RouterLink>

              <button
                v-if="canClose(item)"
                class="my-items__btn"
                type="button"
                @click="closing = item"
              >
                {{ MESSAGES.CLOSE_ENTRY }}
              </button>
            </div>
          </div>
        </li>
      </ul>

      <div v-if="pageCount > 1" class="my-items__pager">
        <button class="my-items__btn" type="button" :disabled="page <= 1" @click="goPage(page - 1)">
          {{ MESSAGES.HALL_PREV }}
        </button>
        <span class="my-items__pager-info">{{ formatPageInfo(page, pageCount) }}</span>
        <button
          class="my-items__btn"
          type="button"
          :disabled="page >= pageCount"
          @click="goPage(page + 1)"
        >
          {{ MESSAGES.HALL_NEXT }}
        </button>
      </div>
    </template>

    <!-- 关闭发布：与详情页同一个弹层、同一个接口，不另写原因表单 -->
    <ReportDialog
      v-if="closing"
      mode="close"
      :item-id="closing.id"
      @close="closing = null"
      @submitted="onClosed"
    />
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import StatusTag from '@/components/StatusTag.vue'
import ReportDialog from '@/components/ReportDialog.vue'
import { fetchMyItems } from '@/api/items'
import type { MyItemSummary } from '@/api/types'
import { HALL_ROUTE, PAGE_SIZE_DEFAULT, PUBLISH_ROUTE } from '@/constants/config'
import { MESSAGES, formatHallTotal, formatPageInfo } from '@/constants/messages'
import { ITEM_STATUS_LABEL, ITEM_STATUS_TERMINAL, ItemStatus } from '@/constants/status'
import { ApiError } from '@/utils/request'
import { formatDate, formatDateTime } from '@/utils/time'
import { toast } from '@/utils/toast'

function needsImages(item: MyItemSummary): boolean {
  return item.itemStatus === ItemStatus.PENDING_AUDIT && !item.coverImageUrl
}

/**
 * 筛选项：按「审核中 / 可认领 / 认领中 / 待交接 / 已结束」组织。
 * 「已结束」把三个终态合成一项，一次请求取回，避免逐个状态各点一次。
 */
type FilterKey = 'all' | 'audit' | 'sent_back' | 'available' | 'claiming' | 'handover' | 'ended'

interface FilterItem {
  key: FilterKey
  label: string
  /** 逗号分隔多状态；为空表示不筛 */
  status: string
}

const FILTERS: readonly FilterItem[] = [
  { key: 'all', label: MESSAGES.MY_ITEMS_FILTER_ALL, status: '' },
  {
    key: 'audit',
    label: ITEM_STATUS_LABEL[ItemStatus.PENDING_AUDIT],
    status: ItemStatus.PENDING_AUDIT,
  },
  {
    key: 'sent_back',
    label: ITEM_STATUS_LABEL[ItemStatus.SENT_BACK],
    status: ItemStatus.SENT_BACK,
  },
  {
    key: 'available',
    label: ITEM_STATUS_LABEL[ItemStatus.AVAILABLE],
    status: ItemStatus.AVAILABLE,
  },
  {
    key: 'claiming',
    label: ITEM_STATUS_LABEL[ItemStatus.CLAIMING],
    status: ItemStatus.CLAIMING,
  },
  {
    key: 'handover',
    label: ITEM_STATUS_LABEL[ItemStatus.PENDING_HANDOVER],
    status: ItemStatus.PENDING_HANDOVER,
  },
  { key: 'ended', label: MESSAGES.MY_ITEMS_FILTER_ENDED, status: ITEM_STATUS_TERMINAL.join(',') },
]

const activeFilter = ref<FilterKey>('all')
const list = ref<MyItemSummary[]>([])
const total = ref(0)
const page = ref(1)
const loading = ref(false)
const errorText = ref('')
const closing = ref<MyItemSummary | null>(null)
const brokenCovers = ref(new Set<number>())

const pageCount = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE_DEFAULT)))

function markCoverBroken(id: number): void {
  brokenCovers.value = new Set(brokenCovers.value).add(id)
}

/** 有没有收到的申请：认领中、待交接与三个终态都可能留有申请记录 */
function hasClaims(item: MyItemSummary): boolean {
  return (
    item.itemStatus === ItemStatus.AVAILABLE ||
    item.itemStatus === ItemStatus.CLAIMING ||
    item.itemStatus === ItemStatus.PENDING_HANDOVER ||
    item.itemStatus === ItemStatus.RETURNED ||
    item.itemStatus === ItemStatus.CLOSED ||
    item.itemStatus === ItemStatus.CLOSED_ABNORMAL
  )
}

/** 与详情页同口径：只有还能继续推进的状态给关闭入口，终态不复给 */
function canClose(item: MyItemSummary): boolean {
  if (item.handoverDisputed) return false
  return (
    item.itemStatus === ItemStatus.AVAILABLE ||
    item.itemStatus === ItemStatus.CLAIMING ||
    item.itemStatus === ItemStatus.PENDING_HANDOVER
  )
}

async function load(): Promise<void> {
  loading.value = true
  errorText.value = ''
  try {
    const filter = FILTERS.find((entry) => entry.key === activeFilter.value)
    const result = await fetchMyItems(
      {
        ...(filter?.status ? { itemStatus: filter.status } : {}),
        page: page.value,
        size: PAGE_SIZE_DEFAULT,
      },
      { silent: true },
    )
    list.value = result.list
    total.value = result.total
  } catch (error) {
    errorText.value = error instanceof ApiError ? error.message : MESSAGES.MY_ITEMS_LOAD_FAILED
    list.value = []
    total.value = 0
  } finally {
    loading.value = false
  }
}

function selectFilter(key: FilterKey): void {
  if (activeFilter.value === key) return
  activeFilter.value = key
  page.value = 1
  void load()
}

function goPage(target: number): void {
  if (target < 1 || target > pageCount.value || target === page.value) return
  page.value = target
  void load()
}

/** 关闭成功：提示后重拉，让状态与可用按钮跟着变 */
function onClosed(): void {
  closing.value = null
  toast.success(MESSAGES.CLOSE_DONE)
  void load()
}

onMounted(() => {
  void load()
})
</script>

<style scoped>
.my-items {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-lg);
  max-width: 960px;
  margin: 0 auto;
  padding: var(--lf-spacing-lg) var(--lf-spacing-md);
}

.my-items__head {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lf-spacing-md);
  align-items: flex-start;
  justify-content: space-between;
}

.my-items__head-text {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-xs);
}

.my-items__title {
  margin: 0;
  font-size: var(--lf-font-size-xl);
  color: var(--lf-color-text);
}

.my-items__desc {
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.my-items__head-actions {
  display: flex;
  gap: var(--lf-spacing-sm);
  align-items: center;
}

.my-items__link {
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
  text-decoration: none;
}

.my-items__filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lf-spacing-xs);
}

.my-items__filter {
  padding: 6px 12px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text-secondary);
  font: inherit;
  font-size: var(--lf-font-size-sm);
  cursor: pointer;
}

.my-items__filter--active {
  border-color: var(--lf-color-primary);
  background: var(--lf-color-bg);
  color: var(--lf-color-primary);
}

.my-items__total {
  margin: 0;
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
}

.my-items__state {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-sm);
  align-items: flex-start;
  margin: 0;
  padding: var(--lf-spacing-lg);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-md);
  background: var(--lf-color-surface);
  color: var(--lf-color-text-secondary);
}

.my-items__state--error {
  border-color: rgb(176 42 42 / 28%);
  color: var(--lf-color-danger);
}

.my-items__list {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-md);
  margin: 0;
  padding: 0;
  list-style: none;
}

.my-items__card {
  display: flex;
  gap: var(--lf-spacing-md);
  padding: var(--lf-spacing-md);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-md);
  background: var(--lf-color-surface);
}

.my-items__thumb {
  display: flex;
  flex: 0 0 128px;
  align-items: center;
  justify-content: center;
  height: 96px;
  overflow: hidden;
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-bg);
}

.my-items__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.my-items__placeholder {
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-xs);
}

.my-items__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--lf-spacing-xs);
  min-width: 0;
}

.my-items__row {
  display: flex;
  gap: var(--lf-spacing-sm);
  align-items: center;
  justify-content: space-between;
}

.my-items__name {
  color: var(--lf-color-text);
  font-size: var(--lf-font-size-lg);
  font-weight: 600;
  text-decoration: none;
}

.my-items__meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lf-spacing-sm) var(--lf-spacing-lg);
  margin: 0;
  font-size: var(--lf-font-size-sm);
}

.my-items__meta dt {
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-xs);
}

.my-items__meta dd {
  margin: 0;
  color: var(--lf-color-text-secondary);
}

.my-items__text {
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.my-items__reason {
  margin: 0;
  padding: var(--lf-spacing-xs) var(--lf-spacing-sm);
  border-radius: var(--lf-radius-sm);
  background: rgb(176 42 42 / 6%);
  color: var(--lf-color-danger);
  font-size: var(--lf-font-size-sm);
}

.my-items__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lf-spacing-sm);
  margin-top: var(--lf-spacing-xs);
}

.my-items__btn {
  display: inline-flex;
  align-items: center;
  padding: 6px 12px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text-secondary);
  font: inherit;
  font-size: var(--lf-font-size-sm);
  text-decoration: none;
  cursor: pointer;
}

.my-items__btn--primary {
  border-color: var(--lf-color-primary);
  background: var(--lf-color-primary);
  color: #fff;
}

.my-items__btn:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.my-items__pager {
  display: flex;
  gap: var(--lf-spacing-md);
  align-items: center;
  justify-content: center;
}

.my-items__pager-info {
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

@media (max-width: 640px) {
  .my-items__card {
    flex-direction: column;
  }

  .my-items__thumb {
    flex: none;
    width: 100%;
    height: 140px;
  }
}
</style>
