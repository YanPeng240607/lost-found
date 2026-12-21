/**
 * 站内通知的跳转目标与类型标签解析（LF-075）
 *
 * 口径：
 * - MEETING_SOON 交接提醒：预约页按物品维度取一页（路由 `/appointments/:itemId`），
 *   页面内展示当前方案与交接入口；通知虽携带 appointmentId，前端预约页不按预约 id 直连。
 * - MATCH_FOUND 匹配命中：直达物品详情 `/items/:itemId`。
 * - 其余通知有关联物品时回落到物品详情；无关联物品不可跳转。
 */
import type { Notice } from '@/api/types'
import { NOTICE_TYPE_FALLBACK_LABEL, NOTICE_TYPE_LABEL, NoticeType } from '@/constants/enums'

/** 通知类型是否为交接前提醒（专属样式与醒目标记用） */
export function isMeetingSoon(notice: Notice): boolean {
  return notice.notifyType === NoticeType.MEETING_SOON
}

/** 通知类型是否为智能匹配命中 */
export function isMatchFound(notice: Notice): boolean {
  return notice.notifyType === NoticeType.MATCH_FOUND
}

/** 类型中文标签；未登记类型走兜底文案 */
export function noticeTypeLabel(notice: Notice): string {
  return NOTICE_TYPE_LABEL[notice.notifyType as NoticeType] ?? NOTICE_TYPE_FALLBACK_LABEL
}

/**
 * 解析通知点击后的跳转路由；不可跳转返回 null。
 * 返回 RouterLink 的 `to` 路径，由调用方在标已读后跳转。
 */
export function noticeLink(notice: Notice): string | null {
  if (notice.itemId == null) return null
  if (isMeetingSoon(notice)) return `/appointments/${notice.itemId}`
  return `/items/${notice.itemId}`
}
