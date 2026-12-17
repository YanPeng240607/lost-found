<template>
  <button class="notice-btn" type="button" aria-haspopup="dialog" @click="open">
    {{ MESSAGES.NOTICE_TITLE }}
    <span v-if="unread" class="notice-badge">{{ unread }}</span>
  </button>
  <dialog ref="panel" class="inbox" aria-labelledby="inbox-title">
    <header>
      <h2 id="inbox-title">{{ MESSAGES.NOTICE_TITLE }}</h2>
      <button class="notice-btn" type="button" :disabled="busy || !unread" @click="mark()">
        {{ MESSAGES.NOTICE_READ_ALL }}
      </button>
      <button class="notice-btn" type="button" @click="panel?.close()">{{ MESSAGES.NOTICE_CLOSE }}</button>
    </header>
    <div v-if="errorText" role="alert">
      {{ errorText }}
      <button class="notice-btn" type="button" @click="load(page)">{{ MESSAGES.NOTICE_RETRY }}</button>
    </div>
    <p v-else-if="busy && !list.length" role="status">{{ MESSAGES.ADMIN_LOADING }}</p>
    <p v-else-if="!list.length">{{ MESSAGES.NOTICE_EMPTY }}</p>
    <ol v-else :aria-busy="busy">
      <li v-for="entry in list" :key="entry.id">
        <div>
          <strong>{{ entry.itemTitle || MESSAGES.NOTICE_TITLE }}</strong>
          <time :datetime="entry.createdAt">{{ formatDateTime(entry.createdAt) }}</time>
        </div>
        <p>{{ entry.content }}</p>
        <button v-if="!entry.isRead" class="read" type="button" :disabled="busy" @click="mark(entry.id)">
          {{ MESSAGES.NOTICE_READ }}
        </button>
      </li>
    </ol>
    <footer v-if="pages > 1">
      <button class="notice-btn" type="button" :disabled="busy || page === 1" @click="load(page - 1)">
        {{ MESSAGES.NOTICE_PREV }}
      </button>
      <span>{{ formatPageInfo(page, pages) }}</span>
      <button class="notice-btn" type="button" :disabled="busy || page >= pages" @click="load(page + 1)">
        {{ MESSAGES.NOTICE_NEXT }}
      </button>
    </footer>
  </dialog>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { fetchNotifications, readAllNotifications, readNotification } from '@/api/notifications'
import type { Notice } from '@/api/types'
import { PAGE_SIZE_DEFAULT } from '@/constants/config'
import { formatPageInfo, MESSAGES } from '@/constants/messages'
import { ApiError } from '@/utils/request'
import { formatDateTime } from '@/utils/time'

const panel = ref<HTMLDialogElement>()
const unread = ref(0)
const page = ref(1)
const pages = ref(1)
const list = ref<Notice[]>([])
const errorText = ref('')
const busy = ref(false)

async function load(target: number, read?: number | 'all') {
  if (busy.value) return
  busy.value = true
  errorText.value = ''
  try {
    if (read === 'all') await readAllNotifications()
    else if (read) await readNotification(read)
    const result = await fetchNotifications(target, PAGE_SIZE_DEFAULT)
    list.value = result.list
    page.value = result.page
    pages.value = Math.max(1, Math.ceil(result.total / result.size))
    unread.value = result.unreadCount
  } catch (error) {
    errorText.value = error instanceof ApiError ? error.message : MESSAGES.UNKNOWN_ERROR
  } finally {
    busy.value = false
  }
}

function open() {
  panel.value?.showModal()
  void load(1)
}
function mark(id?: number) {
  void load(page.value, id ?? 'all')
}
onMounted(() => { void load(1) })
</script>

<style scoped>
.notice-btn, .read {
  display: inline-flex;
  align-items: center;
  height: 32px;
  gap: 6px;
  padding: 0 12px;
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font: inherit;
  font-size: var(--lf-font-size-sm);
  cursor: pointer;
}
.notice-btn:hover:not(:disabled), .read { color: var(--lf-color-primary); }
button:disabled { opacity: .54; cursor: default; }
.notice-badge {
  min-width: 20px;
  padding: 2px 5px;
  border-radius: 14px;
  color: white;
  background: var(--lf-color-primary);
  font-size: 12px;
}
.inbox {
  box-sizing: border-box;
  width: min(92vw, 550px);
  max-height: 85dvh;
  padding: 0 18px;
  border: none;
  border-radius: 14px;
  color: var(--lf-color-text);
  font-size: var(--lf-font-size-sm);
  overflow-wrap: anywhere;
}
.inbox::backdrop { background: rgb(20 34 59 / 45%); }
header, footer, li div { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
header, footer { position: sticky; background: var(--lf-color-surface); padding: 14px 0; }
header { top: 0; border-bottom: 1px solid var(--lf-color-border); }
h2 { flex: 1; font-size: var(--lf-font-size-lg); margin: 0; }
ol { list-style: none; margin: 0; padding: 0; }
li { padding: 12px 0; border-bottom: 1px solid var(--lf-color-border); }
time { margin-left: auto; color: var(--lf-color-text-secondary); }
p { margin: 6px 0; line-height: 1.6; }
.read { border: 0; padding: 0; height: 24px; }
footer { bottom: 0; justify-content: center; }
</style>
