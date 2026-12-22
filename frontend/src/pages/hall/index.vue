<!--
  失物大厅（/，LF-022）
  只展示公开字段：类别、图片、大致拾得地点、拾得日期、简要描述；
  隐藏核验信息、交接时间地点、申请材料一律不渲染（接口本身也不返回）。
  左侧筛选由 AppSidebar 承担，主区顶部为校园横幅，下面是卡片列表。
-->
<template>
  <div class="hall-body">
    <AppSidebar v-if="viewMode === 'list'" :binding="binding" />

    <!-- 地图模式：左物品栏，与右侧主区并排；横幅在主区右上，地图舞台在右下 -->
    <MapDrawer
      v-if="viewMode === 'map'"
      :items="mapDrawerItems"
      :count="mapDrawerCount"
      :active="mapActive"
      @close="closeMapDrawer"
    />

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

      <!-- 列表 / 地图切换 -->
      <div class="hall__view-switch" role="tablist" aria-label="大厅视图切换">
        <button
          class="hall__view-btn"
          :class="{ 'is-active': viewMode === 'list' }"
          type="button"
          role="tab"
          :aria-selected="viewMode === 'list'"
          @click="setView('list')"
        >
          {{ MESSAGES.MAP_VIEW_LIST }}
        </button>
        <button
          class="hall__view-btn"
          :class="{ 'is-active': viewMode === 'map' }"
          type="button"
          role="tab"
          :aria-selected="viewMode === 'map'"
          @click="setView('map')"
        >
          {{ MESSAGES.MAP_VIEW_MAP }}
        </button>
      </div>

      <MapStage
        v-if="viewMode === 'map'"
        :groups="mapGroups"
        :other-group="mapOther"
        :active="mapActive"
        :loading="mapLoading"
        :error-text="mapError"
        :total-count="mapTotalCount"
        @select="selectMapGroup"
        @clear="closeMapDrawer"
        @reload="loadMap"
      />

      <!-- 加载态：占位卡片，避免列表高度跳动 -->
      <template v-else>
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
      </template>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppSidebar from '@/components/AppSidebar.vue'
import MapDrawer from '@/components/MapDrawer.vue'
import MapStage from '@/components/MapStage.vue'
import ItemCard from '@/components/ItemCard.vue'
import { fetchCampusMap, fetchItemList } from '@/api/items'
import type { ItemSummary, MapLocationGroup } from '@/api/types'
import { ItemStatus } from '@/constants/status'
import { HALL_PAGE_SIZE } from '@/constants/config'
import { formatPageInfo, MESSAGES } from '@/constants/messages'
import { ApiError } from '@/utils/request'
import type { HallSidebarBinding, HallSidebarFilters } from '@/components/layout-keys'
import bannerBuilding from '@/assets/decor/banner-building.webp'
import paperPlane from '@/assets/decor/paper-plane.webp'

const route = useRoute()
const router = useRouter()

/** 筛选条件：只在侧栏点「筛选」时提交，避免每次输入都打请求 */
const filters = reactive<HallSidebarFilters>({
  keyword: '',
  category: '',
  location: '',
  itemStatus: ItemStatus.AVAILABLE,
  pickupDateFrom: '',
  pickupDateTo: '',
})

/** 大厅视图：列表 / 地图一键切换，状态写入 URL query，刷新返回保持 */
const viewMode = ref<'list' | 'map'>('list')

/** 从 URL query 还原筛选：刷新、返回、外链带条件时保持现场（NF-R6） */
function initFiltersFromQuery(): void {
  const q = route.query
  filters.keyword = typeof q.keyword === 'string' ? q.keyword : ''
  filters.category = typeof q.category === 'string' ? q.category : ''
  filters.location = typeof q.location === 'string' ? q.location : ''
  filters.itemStatus = typeof q.itemStatus === 'string' && q.itemStatus ? q.itemStatus : ItemStatus.AVAILABLE
  filters.pickupDateFrom = typeof q.pickupDateFrom === 'string' ? q.pickupDateFrom : ''
  filters.pickupDateTo = typeof q.pickupDateTo === 'string' ? q.pickupDateTo : ''
  viewMode.value = q.view === 'map' ? 'map' : 'list'
}

/** 把当前筛选写回 URL：空条件省略，保证刷新/返回不丢条件 */
function syncQuery(): void {
  const query: Record<string, string> = {}
  if (filters.keyword) query.keyword = filters.keyword
  if (filters.category) query.category = filters.category
  if (filters.location) query.location = filters.location
  if (filters.itemStatus) query.itemStatus = filters.itemStatus
  if (filters.pickupDateFrom) query.pickupDateFrom = filters.pickupDateFrom
  if (filters.pickupDateTo) query.pickupDateTo = filters.pickupDateTo
  if (viewMode.value === 'map') query.view = 'map'
  void router.replace({ query })
}

function setView(mode: 'list' | 'map'): void {
  if (viewMode.value === mode) return
  viewMode.value = mode
  syncQuery()
  // 切回列表时重新拉一次，避免地图期间列表数据过期；切到地图则加载地图
  if (mode === 'list') void load()
  else void loadMap()
}

const list = ref<ItemSummary[]>([])
const total = ref(0)
const page = ref(1)
const size = HALL_PAGE_SIZE
const loading = ref(false)
const errorText = ref('')

const pageCount = computed(() => Math.max(1, Math.ceil(total.value / size)))

/* ---------------- 地图模式状态 ---------------- */
const mapGroups = ref<MapLocationGroup[]>([])
const mapOther = ref<MapLocationGroup | null>(null)
const mapActive = ref<MapLocationGroup | null>(null)
const mapLoading = ref(false)
const mapError = ref('')

const mapTotalCount = computed(
  () => mapGroups.value.reduce((sum, g) => sum + g.count, 0) + (mapOther.value?.count ?? 0),
)

/** 全部待认领物品：平铺各楼栋与兜底分组，按物品 id 去重 */
const mapAllItems = computed<ItemSummary[]>(() => {
  const seen = new Set<number>()
  const result: ItemSummary[] = []
  for (const g of [...mapGroups.value, ...(mapOther.value ? [mapOther.value] : [])]) {
    for (const item of g.items) {
      if (!seen.has(item.id)) {
        seen.add(item.id)
        result.push(item)
      }
    }
  }
  return result
})

/** 抽屉当前展示：选中楼栋用该组物品，否则用全部物品 */
const mapDrawerItems = computed(() => mapActive.value?.items ?? mapAllItems.value)
const mapDrawerCount = computed(() => mapActive.value?.count ?? mapAllItems.value.length)

async function loadMap(): Promise<void> {
  mapLoading.value = true
  mapError.value = ''
  try {
    const result = await fetchCampusMap(
      {
        keyword: filters.keyword.trim() || undefined,
        category: filters.category || undefined,
        location: filters.location || undefined,
        itemStatus: filters.itemStatus || undefined,
        pickupDateFrom: filters.pickupDateFrom || undefined,
        pickupDateTo: filters.pickupDateTo || undefined,
      },
      { silent: true },
    )
    mapGroups.value = result.locations
    mapOther.value = result.other
    // 抽屉选中的分组若已不在结果中，收起抽屉避免残留旧物品
    if (mapActive.value) {
      const still = [...mapGroups.value, ...(mapOther.value ? [mapOther.value] : [])]
        .find((g) => g.code === mapActive.value!.code)
      mapActive.value = still ?? null
    }
  } catch (error) {
    mapGroups.value = []
    mapOther.value = null
    mapError.value = error instanceof ApiError ? error.message : MESSAGES.UNKNOWN_ERROR
  } finally {
    mapLoading.value = false
  }
}

function selectMapGroup(group: MapLocationGroup): void {
  mapActive.value = group
}

function closeMapDrawer(): void {
  mapActive.value = null
}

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
        location: filters.location || undefined,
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
  syncQuery()
  void load()
}

function resetFilters(): void {
  filters.keyword = ''
  filters.category = ''
  filters.location = ''
  filters.itemStatus = ItemStatus.AVAILABLE
  filters.pickupDateFrom = ''
  filters.pickupDateTo = ''
  page.value = 1
  syncQuery()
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
  initFiltersFromQuery()
  if (viewMode.value === 'map') void loadMap()
  else void load()
})

/** 筛选条件变化时，地图模式联动刷新（列表模式由筛选栏提交后触发） */
watch(
  () => filters,
  () => {
    if (viewMode.value === 'map') void loadMap()
  },
  { deep: true },
)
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
  flex: 1 1 auto;
  min-width: 0;
  gap: var(--lf-spacing-md);
  grid-template-columns: repeat(4, minmax(0, 1fr));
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

.hall__view-switch {
  display: inline-flex;
  gap: 4px;
  align-self: center;
  padding: 4px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
}

.hall__view-btn {
  height: 28px;
  padding: 0 16px;
  border: none;
  border-radius: calc(var(--lf-radius-sm) - 2px);
  background: transparent;
  color: var(--lf-color-text-secondary);
  font: inherit;
  font-size: var(--lf-font-size-sm);
  cursor: pointer;
}

.hall__view-btn.is-active {
  background: var(--lf-color-primary);
  color: #fff;
}

.hall__view-btn:hover:not(.is-active) {
  color: var(--lf-color-primary);
}

@media (max-width: 1100px) {
  .hall__grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 900px) {
  .hall-body {
    flex-direction: column;
  }

  .hall {
    width: 100%;
  }
}

@media (max-width: 600px) {
  .hall__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--lf-spacing-sm);
  }

  .hall__banner {
    align-items: center;
    padding: 0;
  }

  .hall__banner-title {
    font-size: clamp(22px, 7vw, 32px);
  }

  .hall__banner-title-line {
    margin-left: 0;
    white-space: normal;
  }

  .hall__banner-art {
    flex: 1 1 35%;
    height: 92px;
  }

  .hall__banner-plane {
    width: min(56px, 70%);
  }
}
</style>
