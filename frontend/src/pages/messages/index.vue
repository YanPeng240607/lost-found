<!--
  站内消息（/messages）

  口径：
  - 登录后从顶栏响铃进入，只看本人收到的认领、预约交接、物品处理通知；
  - 未读消息可单条标已读，也可一键全部已读；
  - 关联物品仍可点标题回到物品详情。
-->
<template>
  <main class="page messages" data-page="messages">
    <header class="messages__head">
      <div>
        <h1 class="messages__title">{{ MESSAGES.NOTICE_TITLE }}</h1>
        <p class="messages__desc">{{ MESSAGES.NOTICE_DESC }}</p>
      </div>
      <RouterLink class="messages__back" :to="HALL_ROUTE">{{ MESSAGES.DETAIL_BACK }}</RouterLink>
    </header>

    <p v-if="loading" class="messages__state">{{ MESSAGES.ADMIN_LOADING }}</p>

    <div v-else-if="errorText" class="messages__state messages__state--error" role="alert">
      <p>{{ errorText }}</p>
      <button class="messages__btn messages__btn--primary" type="button" @click="load()">
        {{ MESSAGES.NOTICE_RETRY }}
      </button>
    </div>

    <div v-else-if="list.length === 0" class="messages__state">
      <p>{{ MESSAGES.NOTICE_EMPTY }}</p>
    </div>

    <template v-else>
      <div class="messages__toolbar">
        <span class="messages__unread">未读 {{ unread }}</span>
        <button class="messages__btn" type="button" :disabled="!unread || loading" @click="mark('all')">
          {{ MESSAGES.NOTICE_READ_ALL }}
        </button>
      </div>

      <ul class="messages__list">
        <li v-for="notice in list" :key="notice.id" class="messages__card" :class="{ 'is-unread': !notice.isRead }">
          <div class="messages__row">
            <RouterLink v-if="notice.itemId" class="messages__item-title" :to="`/items/${notice.itemId}`">
              {{ notice.itemTitle || MESSAGES.NOTICE_TITLE }}
            </RouterLink>
            <strong v-else class="messages__item-title">{{ notice.itemTitle || MESSAGES.NOTICE_TITLE }}</strong>
            <time class="messages__time" :datetime="notice.createdAt">{{ formatDateTime(notice.createdAt) }}</time>
          </div>

          <p class="messages__content">{{ notice.content }}</p>

          <div v-if="!notice.isRead" class="messages__actions">
            <button class="messages__btn" type="button" :disabled="loading" @click="mark(notice.id)">
              {{ MESSAGES.NOTICE_READ }}
            </button>
          </div>
        </li>
      </ul>

      <footer v-if="pages > 1" class="messages__footer">
        <button class="messages__btn" type="button" :disabled="loading || page === 1" @click="load(page - 1)">
          {{ MESSAGES.NOTICE_PREV }}
        </button>
        <span>{{ formatPageInfo(page, pages) }}</span>
        <button class="messages__btn" type="button" :disabled="loading || page >= pages" @click="load(page + 1)">
          {{ MESSAGES.NOTICE_NEXT }}
        </button>
      </footer>
    </template>
  </main>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { fetchNotifications, readAllNotifications, readNotification } from '@/api/notifications'
import type { Notice } from '@/api/types'
import { HALL_ROUTE, PAGE_SIZE_DEFAULT } from '@/constants/config'
import { formatPageInfo, MESSAGES } from '@/constants/messages'
import { ApiError } from '@/utils/request'
import { formatDateTime } from '@/utils/time'

const loading = ref(false)
const errorText = ref('')
const list = ref<Notice[]>([])
const page = ref(1)
const pages = ref(1)
const unread = ref(0)

async function load(target: number = page.value): Promise<void> {
  if (loading.value) return
  loading.value = true
  errorText.value = ''

  try {
    const result = await fetchNotifications(target, PAGE_SIZE_DEFAULT)
    list.value = result.list
    page.value = result.page
    pages.value = Math.max(1, Math.ceil(result.total / result.size))
    unread.value = result.unreadCount
  } catch (error) {
    errorText.value = error instanceof ApiError ? error.message : MESSAGES.UNKNOWN_ERROR
  } finally {
    loading.value = false
  }
}

async function mark(id: number | 'all'): Promise<void> {
  if (loading.value) return
  loading.value = true
  errorText.value = ''

  try {
    if (id === 'all') {
      await readAllNotifications()
      list.value = list.value.map((notice) => ({ ...notice, isRead: true }))
      unread.value = 0
    } else {
      await readNotification(id)
      const notice = list.value.find((item) => item.id === id)
      if (notice && !notice.isRead) {
        notice.isRead = true
        unread.value = Math.max(0, unread.value - 1)
      }
    }
  } catch (error) {
    errorText.value = error instanceof ApiError ? error.message : MESSAGES.UNKNOWN_ERROR
  } finally {
    loading.value = false
  }
}

onMounted(() => { void load(1) })
</script>

<style scoped>
.messages__head {
  display: flex;
  gap: var(--lf-spacing-md);
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
}

.messages__title {
  margin: 0 0 var(--lf-spacing-xs);
  font-size: 22px;
  font-weight: 600;
}

.messages__desc {
  margin: 0;
  color: var(--lf-color-text-muted);
  font-size: 15px;
}

.messages__back {
  flex: none;
  padding: 10px 16px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  color: var(--lf-color-text);
  font-size: 15px;
  text-decoration: none;
}

.messages__state {
  padding: var(--lf-spacing-lg);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font-size: 15px;
  text-align: center;
}

.messages__state--error {
  border-color: var(--lf-color-danger-border);
  color: var(--lf-color-danger);
}

.messages__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--lf-spacing-sm);
  margin: var(--lf-spacing-md) 0;
}

.messages__unread {
  color: var(--lf-color-text-secondary);
  font-size: 15px;
}

.messages__list {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-md);
  margin: 0;
  padding: 0;
  list-style: none;
}

.messages__card {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-xs);
  padding: var(--lf-spacing-md);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
}

.messages__card.is-unread {
  border-color: var(--lf-color-primary-soft);
  background: var(--lf-color-primary-soft);
}

.messages__row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lf-spacing-sm);
  align-items: center;
  justify-content: space-between;
}

.messages__item-title {
  color: var(--lf-color-text);
  font-size: 16px;
  font-weight: 600;
  text-decoration: none;
}

.messages__time {
  color: var(--lf-color-text-muted);
  font-size: 14px;
}

.messages__content {
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: 15px;
  line-height: 1.7;
}

.messages__actions {
  display: flex;
  gap: var(--lf-spacing-sm);
}

.messages__btn {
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
}

.messages__btn--primary {
  border-color: var(--lf-color-primary);
  background: var(--lf-color-primary);
  color: #fff;
}

.messages__btn:disabled {
  opacity: 0.54;
  cursor: not-allowed;
}

.messages__footer {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--lf-spacing-sm);
  margin-top: var(--lf-spacing-md);
}
</style>
