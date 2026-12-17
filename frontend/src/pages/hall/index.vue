<!--
  失物大厅（/，LF-022）
  只展示公开字段：类别、图片、大致拾得地点、拾得日期、简要描述；
  隐藏核验信息、交接时间地点、申请材料一律不渲染（接口本身也不返回）。
-->
<template>
  <main class="page hall" data-page="hall">
    <header class="hall__head">
      <div>
        <h1 class="hall__title">{{ MESSAGES.HALL_TITLE }}</h1>
        <p class="hall__subtitle">{{ subtitle }}</p>
      </div>

      <!-- 右上角账号区：未登录给登录/注册，已登录给个人入口与退出 -->
      <nav class="hall__account" :aria-label="MESSAGES.HALL_TITLE">
        <template v-if="logged">
          <template v-if="sessionState?.user.role === UserRole.STUDENT">
            <RouterLink class="hall__account-btn hall__account-btn--primary" :to="PUBLISH_ROUTE">
              {{ MESSAGES.MY_ITEMS_PUBLISH_ENTRY }}
            </RouterLink>
            <RouterLink class="hall__account-btn" :to="MY_ITEMS_ROUTE">{{ MESSAGES.HALL_MY_ITEMS }}</RouterLink>
            <RouterLink class="hall__account-btn" :to="MY_CLAIMS_ROUTE">{{ MESSAGES.HALL_MY_CLAIMS }}</RouterLink>
          </template>
          <RouterLink v-else class="hall__account-btn" :to="ADMIN_HOME_ROUTE">
            {{ MESSAGES.ADMIN_NAV_ITEMS }}
          </RouterLink>
          <NotificationCenter v-if="!USE_MOCK" />
          <button
            class="hall__account-btn hall__account-btn--plain"
            type="button"
            :disabled="loggingOut"
            @click="onLogout"
          >
            {{ MESSAGES.HALL_LOGOUT }}
          </button>
        </template>
        <template v-else>
          <RouterLink class="hall__account-btn" :to="STUDENT_LOGIN_ROUTE">
            {{ MESSAGES.HALL_LOGIN }}
          </RouterLink>
          <RouterLink class="hall__account-btn hall__account-btn--primary" :to="STUDENT_REGISTER_ROUTE">
            {{ MESSAGES.HALL_REGISTER }}
          </RouterLink>
        </template>
      </nav>
    </header>

    <form class="hall__filters" @submit.prevent="applyFilters">
      <input
        v-model="filters.keyword"
        class="hall__input hall__input--search"
        type="search"
        name="keyword"
        :placeholder="MESSAGES.HALL_SEARCH_PLACEHOLDER"
        :aria-label="MESSAGES.HALL_SEARCH_PLACEHOLDER"
      />

      <select v-model="filters.category" class="hall__input" name="category" :aria-label="MESSAGES.FIELD_CATEGORY">
        <option value="">{{ MESSAGES.HALL_CATEGORY_ALL }}</option>
        <option v-for="category in ITEM_CATEGORIES" :key="category" :value="category">{{ category }}</option>
      </select>

      <label class="hall__date">
        <span>{{ MESSAGES.HALL_DATE_FROM }}</span>
        <input v-model="filters.pickupDateFrom" class="hall__input" type="date" name="pickupDateFrom" />
      </label>
      <label class="hall__date">
        <span>{{ MESSAGES.HALL_DATE_TO }}</span>
        <input v-model="filters.pickupDateTo" class="hall__input" type="date" name="pickupDateTo" />
      </label>

      <div class="hall__actions">
        <button class="hall__btn hall__btn--primary" type="submit">{{ MESSAGES.HALL_SEARCH }}</button>
        <button class="hall__btn" type="button" @click="resetFilters">{{ MESSAGES.HALL_RESET }}</button>
      </div>
    </form>

    <p v-if="!loading && !errorText" class="hall__total">{{ formatHallTotal(total) }}</p>

    <!-- 加载态：占位卡片，避免列表高度跳动 -->
    <div v-if="loading" class="hall__grid" aria-busy="true">
      <div v-for="n in 6" :key="n" class="hall__skeleton" />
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
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import NotificationCenter from '@/components/NotificationCenter.vue'
import { UserRole } from '@/constants/enums'
import ItemCard from '@/components/ItemCard.vue'
import { logout } from '@/api/auth'
import { fetchItemList } from '@/api/items'
import type { ItemSummary } from '@/api/types'
import { ITEM_CATEGORIES } from '@/constants/categories'
import {
  HALL_ROUTE,
  ADMIN_HOME_ROUTE,
  PUBLISH_ROUTE,
  MY_CLAIMS_ROUTE,
  MY_ITEMS_ROUTE,
  PAGE_SIZE_DEFAULT,
  STUDENT_LOGIN_ROUTE,
  STUDENT_REGISTER_ROUTE,
  USE_MOCK,
} from '@/constants/config'
import {
  formatHallGreeting,
  formatHallTotal,
  formatPageInfo,
  MESSAGES,
} from '@/constants/messages'
import { clearSession, sessionState } from '@/utils/session'
import { toast } from '@/utils/toast'
import { ApiError } from '@/utils/request'

/** 筛选条件：只在点「筛选」时提交，避免每次输入都打请求 */
const filters = reactive({
  keyword: '',
  category: '',
  pickupDateFrom: '',
  pickupDateTo: '',
})

const list = ref<ItemSummary[]>([])
const total = ref(0)
const page = ref(1)
const size = PAGE_SIZE_DEFAULT
const loading = ref(false)
const errorText = ref('')
const loggingOut = ref(false)
const router = useRouter()

/** 登录态读响应式镜像：登录 / 退出后右上角立即切换，不用刷新页面 */
const logged = computed(() => sessionState.value !== null)
const subtitle = computed(() => {
  const user = sessionState.value?.user
  return user ? formatHallGreeting(user.nickname) : MESSAGES.HALL_LOGIN_TIP
})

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
  filters.pickupDateFrom = ''
  filters.pickupDateTo = ''
  page.value = 1
  void load()
}

function goToPage(target: number): void {
  if (target < 1 || target > pageCount.value || target === page.value) return
  page.value = target
  void load()
}

/**
 * 退出登录：先通知服务端失效会话，失败也照清本地——
 * 网络断了必须还能退出，否则用户被困在登录态里。
 * 退出后回到大厅（可能正停在需登录页，不能留在原地）。
 */
async function onLogout(): Promise<void> {
  if (loggingOut.value) return
  loggingOut.value = true

  try {
    await logout({ silent: true })
  } catch {
    // 服务端不可达不阻塞退出，本地会话照清
  } finally {
    clearSession()
    loggingOut.value = false
  }

  toast.success(MESSAGES.HALL_LOGOUT_SUCCESS)
  if (router.currentRoute.value.path !== HALL_ROUTE) {
    void router.replace(HALL_ROUTE)
  }
}

onMounted(() => {
  void load()
})
</script>

<style scoped>
.hall {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-lg);
}

.hall__head {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lf-spacing-md);
  align-items: flex-start;
  justify-content: space-between;
}

.hall__title {
  margin: 0;
  font-size: var(--lf-font-size-xl);
}

.hall__subtitle {
  margin: var(--lf-spacing-xs) 0 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

/* 右上角账号区：未登录「登录 / 注册」，已登录「我的发布 / 我的认领 / 退出登录」 */
.hall__account {
  display: flex;
  max-width: 100%;
  flex: 0 1 auto;
  flex-wrap: wrap;
  gap: var(--lf-spacing-xs);
  align-items: center;
  justify-content: flex-end;
}

.hall__account-btn {
  display: inline-flex;
  align-items: center;
  height: 32px;
  padding: 0 14px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font: inherit;
  font-size: var(--lf-font-size-sm);
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
}

.hall__account-btn:hover:not(:disabled) {
  border-color: var(--lf-color-primary);
  color: var(--lf-color-primary);
}

.hall__account-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.hall__account-btn--primary {
  border-color: var(--lf-color-primary);
  background: var(--lf-color-primary);
  color: #fff;
}

.hall__account-btn--primary:hover:not(:disabled) {
  border-color: var(--lf-color-primary-hover);
  background: var(--lf-color-primary-hover);
  color: #fff;
}

.hall__filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lf-spacing-sm);
  align-items: flex-end;
  padding: var(--lf-spacing-md);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
}

.hall__input {
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font: inherit;
}

.hall__input:focus {
  border-color: var(--lf-color-primary);
  outline: 2px solid rgb(37 99 235 / 18%);
}

.hall__input--search {
  min-width: 220px;
  flex: 1 1 220px;
}

.hall__date {
  display: flex;
  flex-direction: column;
  gap: 2px;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.hall__actions {
  display: flex;
  gap: var(--lf-spacing-sm);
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

.hall__total {
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.hall__grid {
  display: grid;
  gap: var(--lf-spacing-md);
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  margin: 0;
  padding: 0;
  list-style: none;
}

.hall__skeleton {
  height: 320px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: linear-gradient(90deg, #eef2f7, #f7f9fc, #eef2f7);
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
