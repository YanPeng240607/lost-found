/**
 * 顶栏未读通知计数的共享响应式状态（LF-075）
 *
 * 顶栏铃铛与通知页同源，避免两处各拉一份导致计数不一致：
 * - 进入前台壳 / 通知页标记已读后调用 `syncUnread` 或 `refreshUnread` 同步；
 * - 退出登录（clearSession）由调用方 `resetUnread` 清零。
 */
import { shallowRef } from 'vue'
import { fetchNotifications } from '@/api/notifications'
import { PAGE_SIZE_DEFAULT } from '@/constants/config'
import { isLoggedIn } from '@/utils/session'

export const unreadCount = shallowRef(0)

/** 直接写入未读数（通知页本地标已读时用） */
export function syncUnread(count: number): void {
  unreadCount.value = Math.max(0, count)
}

/** 清零（退出登录 / 会话失效时） */
export function resetUnread(): void {
  unreadCount.value = 0
}

/** 从服务端拉取最新未读数；未登录不发需登录接口，避免被未登录拦截跳走 */
export async function refreshUnread(): Promise<void> {
  if (!isLoggedIn()) {
    syncUnread(0)
    return
  }
  try {
    const result = await fetchNotifications(1, PAGE_SIZE_DEFAULT)
    syncUnread(result.unreadCount)
  } catch {
    // 网络异常时保留顶栏原有计数，不弹错误提示
  }
}
