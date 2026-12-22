<template>
  <header class="app-header">
    <div class="app-header__inner">
      <RouterLink class="app-header__brand" :to="HALL_ROUTE">
        <img class="app-header__brand-mark" :src="brandIcon" alt="" aria-hidden="true" />
        <span class="app-header__brand-text">
          <span class="app-header__brand-name">{{ MESSAGES.BRAND_NAME }}</span>
          <span class="app-header__brand-tagline">{{ MESSAGES.BRAND_TAGLINE }}</span>
        </span>
      </RouterLink>

      <nav class="app-header__nav" aria-label="主导航">
        <RouterLink
          v-for="item in navItems"
          :key="item.to"
          class="app-header__link"
          :class="{ 'is-active': isActive(item.to) }"
          :to="item.to"
        >
          {{ item.label }}
        </RouterLink>
      </nav>

      <div class="app-header__account">
        <template v-if="logged">
          <RouterLink
            class="app-header__bell"
            :to="MESSAGES_ROUTE"
            :aria-label="MESSAGES.NOTICE_TITLE"
            :title="MESSAGES.NOTICE_TITLE"
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
              <path d="M12 22a2.5 2.5 0 0 0 2.45-2H9.55A2.5 2.5 0 0 0 12 22Z" />
              <path d="M18 16.2V11a6 6 0 0 0-4.5-5.82V4.5a1.5 1.5 0 0 0-3 0v.68A6 6 0 0 0 6 11v5.2L4.6 17.8a1 1 0 0 0 .75 1.65h13.3a1 1 0 0 0 .75-1.65L18 16.2Z" />
            </svg>
            <span v-if="unreadCount" class="app-header__bell-badge">{{ unreadCount }}</span>
          </RouterLink>
          <RouterLink v-if="sessionState?.user.role === UserRole.ADMIN" class="app-header__account-btn" :to="ADMIN_HOME_ROUTE">
            {{ MESSAGES.ADMIN_NAV_ITEMS }}
          </RouterLink>
          <span class="app-header__nick">{{ nickname }}</span>
          <button
            class="app-header__account-btn app-header__account-btn--plain"
            type="button"
            :disabled="loggingOut"
            @click="onLogout"
          >
            {{ MESSAGES.HALL_LOGOUT }}
          </button>
        </template>
        <template v-else>
          <RouterLink class="app-header__account-btn" :to="STUDENT_LOGIN_ROUTE">
            {{ MESSAGES.HALL_LOGIN }}
          </RouterLink>
          <RouterLink class="app-header__account-btn app-header__account-btn--primary" :to="STUDENT_REGISTER_ROUTE">
            {{ MESSAGES.HALL_REGISTER }}
          </RouterLink>
        </template>
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import brandIcon from '@/assets/lf.svg'
import { UserRole } from '@/constants/enums'
import { logout } from '@/api/auth'
import {
  ADMIN_HOME_ROUTE,
  HALL_ROUTE,
  LOST_REPORTS_ROUTE,
  MESSAGES_ROUTE,
  MY_CLAIMS_ROUTE,
  MY_ITEMS_ROUTE,
  PUBLISH_ROUTE,
  STUDENT_LOGIN_ROUTE,
  STUDENT_REGISTER_ROUTE,
} from '@/constants/config'
import { MESSAGES } from '@/constants/messages'
import { clearSession, sessionState } from '@/utils/session'
import { resetUnread, refreshUnread, unreadCount } from '@/utils/notification-badge'
import { toast } from '@/utils/toast'

const route = useRoute()
const router = useRouter()
const loggingOut = ref(false)

const logged = computed(() => sessionState.value !== null)
const nickname = computed(() => sessionState.value?.user.nickname ?? '')

const navItems = computed(() => [
  { to: HALL_ROUTE, label: MESSAGES.HALL_TITLE },
  { to: PUBLISH_ROUTE, label: MESSAGES.NAV_PUBLISH },
  { to: MY_ITEMS_ROUTE, label: MESSAGES.HALL_MY_ITEMS },
  { to: MY_CLAIMS_ROUTE, label: MESSAGES.HALL_MY_CLAIMS },
  { to: LOST_REPORTS_ROUTE, label: MESSAGES.LOST_REPORTS_NAV },
])

function isActive(to: string): boolean {
  if (to === HALL_ROUTE) return route.path === HALL_ROUTE
  return route.path.startsWith(to)
}

async function onLogout(): Promise<void> {
  if (loggingOut.value) return
  loggingOut.value = true

  try {
    await logout({ silent: true })
  } catch {
    // 服务端不可达不阻塞退出，本地会话照清
  } finally {
    clearSession()
    resetUnread()
    loggingOut.value = false
  }

  toast.success(MESSAGES.HALL_LOGOUT_SUCCESS)
  if (router.currentRoute.value.path !== HALL_ROUTE) {
    void router.replace(HALL_ROUTE)
  }
}

// 进入前台壳与切换页面时拉取未读数；通知页标已读后会回写共享计数，这里不重复覆盖
onMounted(() => { void refreshUnread() })
watch(() => route.path, () => { if (logged.value) void refreshUnread() })
</script>

<style scoped>
.app-header {
  position: sticky;
  top: 0;
  z-index: 30;
  border-bottom: 1px solid var(--lf-color-border);
  background: var(--lf-color-surface);
  box-shadow: var(--lf-shadow-soft);
}

.app-header__inner {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lf-spacing-md);
  align-items: center;
  max-width: 1280px;
  margin: 0 auto;
  padding: var(--lf-spacing-sm) var(--lf-spacing-lg);
}

.app-header__brand {
  display: inline-flex;
  align-items: center;
  gap: var(--lf-spacing-sm);
  color: var(--lf-color-text);
  text-decoration: none;
}

.app-header__brand-mark {
  width: 28px;
  height: 28px;
  border-radius: 8px;
}

.app-header__brand-text {
  display: flex;
  flex-direction: column;
  line-height: 1.2;
}

.app-header__brand-name {
  font-family: var(--lf-font-family-serif);
  font-size: 25px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: #2f5a4d;
}

.app-header__brand-tagline {
  color: var(--lf-color-text-muted);
  font-size: 12px;
}

.app-header__nav {
  display: flex;
  flex: 1 1 auto;
  flex-wrap: wrap;
  gap: var(--lf-spacing-md);
  align-items: center;
  margin-left: var(--lf-spacing-lg);
}

.app-header__link {
  display: inline-flex;
  align-items: center;
  height: 34px;
  padding: 0 var(--lf-spacing-sm);
  border-radius: var(--lf-radius-sm);
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-base);
  text-decoration: none;
}

.app-header__link:hover {
  color: var(--lf-color-primary);
}

.app-header__link.is-active {
  color: var(--lf-color-primary);
  background: var(--lf-color-primary-soft);
}

.app-header__account {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lf-spacing-xs);
  align-items: center;
  margin-left: auto;
}

.app-header__bell {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: var(--lf-radius-sm);
  color: var(--lf-color-primary);
  text-decoration: none;
}

.app-header__bell:hover {
  background: var(--lf-color-primary-soft);
}

.app-header__bell-badge {
  position: absolute;
  top: 4px;
  right: 2px;
  min-width: 16px;
  padding: 0 4px;
  border-radius: 10px;
  background: var(--lf-color-primary);
  color: #fff;
  font-size: 11px;
  line-height: 16px;
  text-align: center;
}

.app-header__bell {
  position: relative;
}

.app-header__nick {
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.app-header__account-btn {
  display: inline-flex;
  align-items: center;
  height: 32px;
  padding: 0 12px;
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

.app-header__account-btn:hover:not(:disabled) {
  border-color: var(--lf-color-primary);
  color: var(--lf-color-primary);
}

.app-header__account-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.app-header__account-btn--primary {
  border-color: var(--lf-color-primary);
  background: var(--lf-color-primary);
  color: #fff;
}

.app-header__account-btn--primary:hover:not(:disabled) {
  border-color: var(--lf-color-primary-hover);
  background: var(--lf-color-primary-hover);
  color: #fff;
}

.app-header__account-btn--plain {
  border-color: transparent;
  background: transparent;
}

@media (max-width: 600px) {
  .app-header__inner {
    gap: var(--lf-spacing-xs) var(--lf-spacing-sm);
    padding: var(--lf-spacing-sm);
  }

  .app-header__brand-name {
    font-size: 21px;
  }

  .app-header__nav {
    order: 1;
    width: 100%;
    gap: 4px;
    margin: 0;
  }

  .app-header__link {
    height: 30px;
    padding: 0 5px;
    font-size: var(--lf-font-size-sm);
  }
}
</style>
