<!--
  物品详情（/items/:id，LF-022）
  可见性口径（《规格》§5.1.2）：
  - 任何人都能看到公开字段：类别、图片、大致拾得地点、拾得日期、简要描述；
  - 隐藏核验信息只给发布者本人（管理员走后台，不在前台页面渲染）；
  - 交接时间地点、申请材料后端不返回，这里也就不存在渲染入口。
-->
<template>
  <main class="page detail" data-page="item-detail">
    <RouterLink class="detail__back" :to="HALL_ROUTE">← {{ MESSAGES.DETAIL_BACK }}</RouterLink>

    <div v-if="loading" class="detail__state" aria-busy="true">
      <p class="detail__state-desc">{{ MESSAGES.DETAIL_LOADING }}</p>
    </div>

    <div v-else-if="errorText" class="detail__state" role="alert">
      <p class="detail__state-title">{{ errorText }}</p>
      <div class="detail__state-actions">
        <button v-if="!notFound" class="detail__btn detail__btn--primary" type="button" @click="load">
          {{ MESSAGES.HALL_RETRY }}
        </button>
        <RouterLink class="detail__btn" :to="HALL_ROUTE">{{ MESSAGES.DETAIL_BACK }}</RouterLink>
      </div>
    </div>

    <article v-else-if="detail" class="detail__card">
      <div class="detail__cover">
        <img
          v-if="detail.coverImageUrl && !imageFailed"
          class="detail__img"
          :src="detail.coverImageUrl"
          :alt="detail.title"
          @error="imageFailed = true"
        />
        <span v-else class="detail__placeholder">{{ MESSAGES.DETAIL_NO_IMAGE }}</span>
      </div>

      <div class="detail__body">
        <header class="detail__head">
          <h1 class="detail__title">{{ detail.title }}</h1>
          <div class="detail__tags">
            <StatusTag :status="detail.itemStatus" />
            <span v-if="isPublisher" class="detail__badge">{{ MESSAGES.DETAIL_PUBLISHER_TIP }}</span>
          </div>
        </header>

        <dl class="detail__meta">
          <div class="detail__meta-row">
            <dt>{{ MESSAGES.FIELD_CATEGORY }}</dt>
            <dd>{{ detail.category }}</dd>
          </div>
          <div class="detail__meta-row">
            <dt>{{ MESSAGES.FIELD_PLACE }}</dt>
            <dd>{{ detail.pickupPlace }}</dd>
          </div>
          <div class="detail__meta-row">
            <dt>{{ MESSAGES.FIELD_PICKUP_DATE }}</dt>
            <dd>{{ formatDate(detail.pickupDate) }}</dd>
          </div>
          <div class="detail__meta-row">
            <dt>{{ MESSAGES.FIELD_CREATED_AT }}</dt>
            <dd>{{ formatDateTime(detail.createdAt) }}</dd>
          </div>
        </dl>

        <section class="detail__section">
          <h2 class="detail__section-title">{{ MESSAGES.FIELD_DESCRIPTION }}</h2>
          <p class="detail__text">{{ detail.description }}</p>
        </section>

        <!-- 隐藏核验信息：只在发布者视角出现，且提醒不要在公开场合透露 -->
        <section v-if="isPublisher && detail.hiddenFeature" class="detail__hidden">
          <h2 class="detail__section-title">{{ MESSAGES.DETAIL_HIDDEN_TITLE }}</h2>
          <p class="detail__text">{{ detail.hiddenFeature }}</p>
          <p class="detail__hint">{{ MESSAGES.DETAIL_HIDDEN_HINT }}</p>
        </section>

        <section v-if="isPublisher && detail.sendBackReason" class="detail__reason">
          <h2 class="detail__section-title">{{ MESSAGES.DETAIL_SENT_BACK_REASON }}</h2>
          <p class="detail__text">{{ detail.sendBackReason }}</p>
        </section>

        <section v-if="isPublisher && detail.closeReason" class="detail__reason">
          <h2 class="detail__section-title">{{ MESSAGES.DETAIL_CLOSE_REASON }}</h2>
          <p class="detail__text">{{ detail.closeReason }}</p>
        </section>

        <p v-if="isPublisher && detail.custodyConfirmed" class="detail__hint">
          {{ MESSAGES.DETAIL_CUSTODY_CONFIRMED }}
        </p>

        <!-- 可申请性：只有 AVAILABLE 接受新申请；处理中/待交接可展示但暂停，且不透露预约信息 -->
        <footer class="detail__foot">
          <p class="detail__claim-hint" :class="{ 'detail__claim-hint--paused': !canClaim }">
            {{ claimHint }}
          </p>
          <RouterLink v-if="isPublisher" class="detail__btn" :to="MY_ITEMS_ROUTE">
            {{ MESSAGES.DETAIL_MY_ITEMS }}
          </RouterLink>
          <RouterLink
            v-else-if="canClaim && !loggedIn"
            class="detail__btn detail__btn--primary"
            :to="{ path: STUDENT_LOGIN_ROUTE, query: { redirect: route.fullPath } }"
          >
            {{ MESSAGES.DETAIL_LOGIN_TO_CLAIM }}
          </RouterLink>
        </footer>
      </div>
    </article>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import StatusTag from '@/components/StatusTag.vue'
import { fetchItemDetail } from '@/api/items'
import type { ItemDetail } from '@/api/types'
import { HALL_ROUTE, MY_ITEMS_ROUTE, STUDENT_LOGIN_ROUTE } from '@/constants/config'
import { MESSAGES } from '@/constants/messages'
import { ErrorCode } from '@/constants/error-code'
import { ItemStatus, canSubmitClaim } from '@/constants/status'
import { getSession, isLoggedIn } from '@/utils/session'
import { ApiError } from '@/utils/request'
import { formatDate, formatDateTime } from '@/utils/time'

const route = useRoute()
/** 路由参数可能是 string[]（重复段），统一收敛成单值 */
const itemId = computed(() => {
  const raw = route.params.id
  return Array.isArray(raw) ? (raw[0] ?? '') : raw
})
const detail = ref<ItemDetail | null>(null)
const loading = ref(false)
const errorText = ref('')
const notFound = ref(false)
const imageFailed = ref(false)
const loggedIn = isLoggedIn()

const isPublisher = computed(() => {
  const session = getSession()
  return Boolean(session && detail.value && session.user.id === detail.value.publisherId)
})

const canClaim = computed(() => (detail.value ? canSubmitClaim(detail.value.itemStatus) : false))

/** 按状态给出可申请性说明，禁止页面出现「操作失败」这类笼统文案 */
const claimHint = computed(() => {
  const status = detail.value?.itemStatus
  switch (status) {
    case ItemStatus.AVAILABLE:
      return MESSAGES.DETAIL_CAN_CLAIM
    case ItemStatus.CLAIMING:
      return MESSAGES.DETAIL_CLAIM_PAUSED
    case ItemStatus.PENDING_HANDOVER:
      return MESSAGES.DETAIL_HANDOVER_PAUSED
    case ItemStatus.PENDING_AUDIT:
      return MESSAGES.DETAIL_PENDING_AUDIT_TIP
    case ItemStatus.SENT_BACK:
      return MESSAGES.DETAIL_SENT_BACK_TIP
    case ItemStatus.RETURNED:
      return MESSAGES.DETAIL_RETURNED_TIP
    case ItemStatus.CLOSED:
      return MESSAGES.DETAIL_CLOSED_TIP
    case ItemStatus.CLOSED_ABNORMAL:
      return MESSAGES.DETAIL_ABNORMAL_TIP
    default:
      return MESSAGES.DETAIL_NO_CLAIM_TIP
  }
})

async function load(): Promise<void> {
  loading.value = true
  errorText.value = ''
  notFound.value = false

  try {
    // 先取公开视角：任何人都不该拿到隐藏核验信息
    const publicDetail = await fetchItemDetail(itemId.value, undefined, { silent: true })
    detail.value = publicDetail

    // 发布者本人再取一次发布者视角，拿隐藏核验信息；后端仍会按归属再校验一次
    const session = getSession()
    if (session && publicDetail.publisherId === session.user.id && !publicDetail.hiddenFeature) {
      detail.value = await fetchItemDetail(itemId.value, 'publisher', { silent: true })
    }
  } catch (error) {
    detail.value = null
    if (error instanceof ApiError) {
      notFound.value = error.code === ErrorCode.NOT_FOUND
      errorText.value = error.message
    } else {
      errorText.value = MESSAGES.DETAIL_LOAD_FAILED
    }
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void load()
})
</script>

<style scoped>
.detail {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-md);
}

.detail__back {
  align-self: flex-start;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.detail__back:hover {
  color: var(--lf-color-primary);
}

.detail__state {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-md);
  align-items: flex-start;
  padding: var(--lf-spacing-lg);
  border: 1px dashed var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
}

.detail__state-title {
  margin: 0;
  color: var(--lf-color-danger);
  font-size: var(--lf-font-size-lg);
}

.detail__state-desc {
  margin: 0;
  color: var(--lf-color-text-secondary);
}

.detail__state-actions {
  display: flex;
  gap: var(--lf-spacing-sm);
}

.detail__card {
  display: grid;
  gap: var(--lf-spacing-lg);
  grid-template-columns: minmax(260px, 380px) 1fr;
  align-items: start;
  padding: var(--lf-spacing-lg);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
}

@media (max-width: 720px) {
  .detail__card {
    grid-template-columns: 1fr;
  }
}

.detail__cover {
  display: flex;
  align-items: center;
  justify-content: center;
  aspect-ratio: 4 / 3;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-md);
  background: var(--lf-color-bg);
  overflow: hidden;
}

.detail__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.detail__placeholder {
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
}

.detail__body {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-md);
  min-width: 0;
}

.detail__head {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-sm);
}

.detail__title {
  margin: 0;
  font-size: var(--lf-font-size-xl);
  line-height: 1.4;
}

.detail__tags {
  display: flex;
  gap: var(--lf-spacing-sm);
  align-items: center;
  flex-wrap: wrap;
}

.detail__badge {
  padding: 1px 8px;
  border-radius: 999px;
  background: rgb(37 99 235 / 10%);
  color: var(--lf-color-primary);
  font-size: var(--lf-font-size-sm);
}

.detail__meta {
  display: grid;
  gap: var(--lf-spacing-sm);
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  margin: 0;
  padding: var(--lf-spacing-md);
  border-radius: var(--lf-radius-md);
  background: var(--lf-color-bg);
}

.detail__meta-row {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.detail__meta-row dt {
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
}

.detail__meta-row dd {
  margin: 0;
}

.detail__section {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-xs);
}

.detail__section-title {
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
  font-weight: 600;
}

.detail__text {
  margin: 0;
  line-height: 1.7;
  white-space: pre-wrap;
}

.detail__hidden {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-xs);
  padding: var(--lf-spacing-md);
  border: 1px solid rgb(183 121 31 / 35%);
  border-radius: var(--lf-radius-md);
  background: rgb(183 121 31 / 6%);
}

.detail__reason {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-xs);
  padding: var(--lf-spacing-md);
  border: 1px solid var(--lf-color-danger-border);
  border-radius: var(--lf-radius-md);
  background: rgb(192 57 43 / 5%);
}

.detail__hint {
  margin: 0;
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
}

.detail__foot {
  display: flex;
  gap: var(--lf-spacing-md);
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  padding-top: var(--lf-spacing-sm);
  border-top: 1px solid var(--lf-color-border);
}

.detail__claim-hint {
  margin: 0;
  color: var(--lf-color-success);
  font-size: var(--lf-font-size-sm);
}

.detail__claim-hint--paused {
  color: var(--lf-color-warning);
}

.detail__btn {
  padding: 8px 16px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font-size: var(--lf-font-size-sm);
}

.detail__btn:hover {
  border-color: var(--lf-color-primary);
  color: var(--lf-color-primary);
}

.detail__btn--primary {
  border-color: var(--lf-color-primary);
  background: var(--lf-color-primary);
  color: #fff;
}

.detail__btn--primary:hover {
  background: var(--lf-color-primary-hover);
  color: #fff;
}
</style>
