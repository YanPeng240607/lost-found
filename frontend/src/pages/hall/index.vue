<!--
  失物大厅（/，LF-022）
  只展示公开字段：类别、图片、大致拾得地点、拾得日期、简要描述；
  隐藏核验信息、交接时间地点、申请材料一律不渲染（接口本身也不返回）。
  左侧筛选由 AppSidebar 承担，主区顶部为校园横幅，下面是卡片列表。
-->
<template>
  <div class="hall-body">
    <AppSidebar :binding="binding" />

    <main class="hall" data-page="hall">
      <section class="hall__banner">
        <div class="hall__banner-text">
          <h1 class="hall__banner-title">
            {{ MESSAGES.HALL_BANNER_TITLE_A }}<br /><span class="hall__banner-title-line">{{ MESSAGES.HALL_BANNER_TITLE_B }}</span>
          </h1>
          <p class="hall__banner-subtitle">{{ MESSAGES.HALL_BANNER_SUBTITLE }}</p>
        </div>
        <div class="hall__banner-art" aria-hidden="true">
          <img class="hall__banner-building" :src="bannerBuilding" alt="" />
          <img class="hall__banner-plane" :src="paperPlane" alt="" />
        </div>
      </section>

      <!-- 加载态：占位卡片，避免列表高度跳动 -->
      <div v-if="loading" class="hall__grid" aria-busy="true">
        <div v-for="n in 8" :key="n" class="hall__skeleton" />
      </div>

      <!-- 失败态：展示可读原因 + 重试，不留白屏 -->
      <div v-else-if="errorText" class="hall__state" role="alert">
        <p class="hall__state-title">{{ MESSAGES.HALL_LOAD_FAILED }}</p>
        <p class="hall__state-desc">{{ errorText }}</p>
        <button class="hall__btn hall__btn--primary" type="button" @click="load">{{ MESSAGES.HALL_RETRY }}</button>
      </div>

      <!-- 空态 -->
      <div v-else-if="list.length === 0" class="hall__state">
        <p class="hall__state-title">{{ MESSAGES.HALL_EMPTY_TITLE }}</p>
        <p class="hall__state-desc">{{ MESSAGES.HALL_EMPTY_DESC }}</p>
        <button class="hall__btn" type="button" @click="resetFilters">{{ MESSAGES.HALL_RESET }}</button>
      </div>

      <template v-else>
        <ul class="hall__grid">
          <li v-for="item in list" :key="item.id">
            <ItemCard :item="item" />
          </li>
        </ul>

        <nav v-if="pageCount > 1" class="hall__pager" :aria-label="MESSAGES.HALL_TITLE">
          <button
            class="hall__btn"
            type="button"
            :disabled="page <= 1"
            @click="goToPage(page - 1)"
          >
            {{ MESSAGES.HALL_PREV }}
          </button>
          <span class="hall__pager-info">{{ formatPageInfo(page, pageCount) }}</span>
          <button
            class="hall__btn"
            type="button"
            :disabled="page >= pageCount"
            @click="goToPage(page + 1)"
          >
            {{ MESSAGES.HALL_NEXT }}
          </button>
        </nav>
      </template>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import AppSidebar from '@/components/AppSidebar.vue'
import ItemCard from '@/components/ItemCard.vue'
import { fetchItemList } from '@/api/items'
import type { ItemSummary } from '@/api/types'
import { ItemStatus } from '@/constants/status'
import { HALL_PAGE_SIZE } from '@/constants/config'
import { formatPageInfo, MESSAGES } from '@/constants/messages'
import { ApiError } from '@/utils/request'
import type { HallSidebarBinding } from '@/components/layout-keys'
import bannerBuilding from '@/assets/decor/banner-building.webp'
import paperPlane from '@/assets/decor/paper-plane.webp'

/** 筛选条件：只在侧栏点「筛选」时提交，避免每次输入都打请求 */
const filters = reactive({
  keyword: '',
  category: '',
  itemStatus: ItemStatus.AVAILABLE,
  pickupDateFrom: '',
  pickupDateTo: '',
})

const list = ref<ItemSummary[]>([])
const total = ref(0)
const page = ref(1)
const size = HALL_PAGE_SIZE
const loading = ref(false)
const errorText = ref('')

const pageCount = computed(() => Math.max(1, Math.ceil(total.value / size)))

async function load(): Promise<void> {
  loading.value = true
  errorText.value = ''

  try {
    // 传 silent：失败原因由页面呈现，不再重复弹全局提示
    const result = await fetchItemList(
      {
        page: page.value,
        size,
        keyword: filters.keyword.trim() || undefined,
        category: filters.category || undefined,
        itemStatus: filters.itemStatus || undefined,
        pickupDateFrom: filters.pickupDateFrom || undefined,
        pickupDateTo: filters.pickupDateTo || undefined,
      },
      { silent: true },
    )
    list.value = result.list
    total.value = result.total

    // 筛选后条数变少，当前页可能越界：退回最后一页再取一次
    if (list.value.length === 0 && page.value > 1 && result.total > 0) {
      page.value = pageCount.value
      await load()
    }
  } catch (error) {
    list.value = []
    total.value = 0
    errorText.value = error instanceof ApiError ? error.message : MESSAGES.UNKNOWN_ERROR
  } finally {
    loading.value = false
  }
}

function applyFilters(): void {
  page.value = 1
  void load()
}

function resetFilters(): void {
  filters.keyword = ''
  filters.category = ''
  filters.itemStatus = ItemStatus.AVAILABLE
  filters.pickupDateFrom = ''
  filters.pickupDateTo = ''
  page.value = 1
  void load()
}

function goToPage(target: number): void {
  if (target < 1 || target > pageCount.value || target === page.value) return
  page.value = target
  void load()
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

const binding: HallSidebarBinding = { filters, apply: applyFilters, reset: resetFilters }

onMounted(() => {
  void load()
})
</script>

<style scoped>
.hall-body {
  display: flex;
  gap: var(--lf-spacing-lg);
  align-items: flex-start;
}

.hall {
  display: flex;
  min-width: 0;
  flex: 1 1 auto;
  flex-direction: column;
  gap: var(--lf-spacing-md);
}

/* 顶部横幅：左侧标语，右侧校园插画；不做边框卡片，只留淡彩底色，宽度收窄 */
.hall__banner {
  position: relative;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--lf-spacing-md);
  width: 100%;
  max-width: 900px;
  margin: 0 auto;
  padding: var(--lf-spacing-sm) var(--lf-spacing-lg) 0;
  background: transparent;
}

.hall__banner-text {
  position: relative;
  z-index: 1;
}

.hall__banner-title {
  margin: 0;
  font-family: var(--lf-font-family-serif);
  font-size: 40px;
  font-weight: 500;
  line-height: 1.5;
  letter-spacing: 0.02em;
  color: #2f5a4d;
}

.hall__banner-title-line {
  display: inline-block;
  margin-left: 0.8em;
  white-space: nowrap;
}

.hall__banner-subtitle {
  margin: var(--lf-spacing-sm) 0 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
  letter-spacing: 0.08em;
}

.hall__banner-art {
  position: relative;
  flex: 0 1 100%;
  height: 150px;
}

.hall__banner-building {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: right center;
  opacity: 0.9;
  mask-image: linear-gradient(90deg, transparent 0%, rgb(0 0 0 / 85%) 26%);
  -webkit-mask-image: linear-gradient(90deg, transparent 0%, rgb(0 0 0 / 85%) 26%);
}

.hall__banner-plane {
  position: absolute;
  top: 16px;
  left: 10%;
  width: 84px;
  opacity: 0.7;
}

.hall__grid {
  display: grid;
  gap: var(--lf-spacing-md);
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  margin: 0;
  padding: 0;
  list-style: none;
}

.hall__skeleton {
  height: 286px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: linear-gradient(90deg, #efece4, #f8f5ee, #efece4);
  background-size: 200% 100%;
  animation: hall-skeleton 1.2s ease-in-out infinite;
}

@keyframes hall-skeleton {
  from {
    background-position: 200% 0;
  }

  to {
    background-position: -200% 0;
  }
}

.hall__state {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-sm);
  align-items: center;
  padding: var(--lf-spacing-xl);
  border: 1px dashed var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
  text-align: center;
}

.hall__state-title {
  margin: 0;
  font-size: var(--lf-font-size-lg);
}

.hall__state-desc {
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.hall__btn {
  height: 34px;
  padding: 0 14px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
}

.hall__btn:hover:not(:disabled) {
  border-color: var(--lf-color-primary);
  color: var(--lf-color-primary);
}

.hall__btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.hall__btn--primary {
  border-color: var(--lf-color-primary);
  background: var(--lf-color-primary);
  color: #fff;
}

.hall__btn--primary:hover:not(:disabled) {
  background: var(--lf-color-primary-hover);
  color: #fff;
}

.hall__pager {
  display: flex;
  gap: var(--lf-spacing-md);
  align-items: center;
  justify-content: center;
}

.hall__pager-info {
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}
</style>
