/**
 * 站内消息 mock（03-api.md §3.8）
 *
 * 覆盖三个接口：
 * - GET  /notifications       查看本人消息（分页、未读数）
 * - POST /notifications/read-all  全部标为已读
 * - POST /notifications/:id/read  单条标为已读
 *
 * 与真实后端同构：未登录返回 20001，页面请求层据此清会话并跳登录。
 */
import type { Notice, NotificationPage } from '@/api/types'
import { PAGE_SIZE_DEFAULT, PAGE_SIZE_MAX } from '@/constants/config'
import { ErrorCode } from '@/constants/error-code'
import { getSession } from '@/utils/session'
import { fail, ok, type MockRoute } from './index'

const SEED_NOTICES: Record<number, Notice[]> = {
  1001: [
    {
      id: 101,
      userId: 1001,
      itemId: 17,
      itemTitle: '体育馆捡到米色西装外套',
      notifyType: 'CLAIM_CREATED',
      content: '收到新认领申请，请对照实物核验。',
      isRead: false,
      createdAt: '2026-12-19T14:32:57+08:00',
    },
    {
      id: 102,
      userId: 1001,
      itemId: 10,
      itemTitle: '综合楼自习室捡到保温杯',
      notifyType: 'CLAIM_CREATED',
      content: '收到新认领申请，请对照实物核验。',
      isRead: false,
      createdAt: '2026-12-19T14:32:57+08:00',
    },
    {
      id: 103,
      userId: 1001,
      itemId: 5,
      itemTitle: '三教捡到一摞教材',
      notifyType: 'CLAIM_CREATED',
      content: '收到新认领申请，请对照实物核验。',
      isRead: false,
      createdAt: '2026-12-19T14:32:57+08:00',
    },
  ],
  1003: [
    {
      id: 201,
      userId: 1003,
      itemId: 3,
      itemTitle: '综合楼捡到棕色帆布托特包',
      notifyType: 'APPOINTMENT_CONFIRMED',
      content: '交接预约已确认，请按约见面并当面核验。',
      isRead: false,
      createdAt: '2026-12-19T14:32:57+08:00',
    },
    {
      id: 203,
      userId: 1003,
      itemId: 3,
      appointmentId: 12,
      itemTitle: '综合楼捡到棕色帆布托特包',
      notifyType: 'MEETING_SOON',
      content: '「综合楼捡到棕色帆布托特包」即将交接。时间：2026-12-19 15:30，地点：综合楼一楼大厅。',
      isRead: false,
      createdAt: '2026-12-19T15:01:10+08:00',
    },
    {
      id: 202,
      userId: 1003,
      itemId: 3,
      itemTitle: '综合楼捡到棕色帆布托特包',
      notifyType: 'HANDOVER_COMPLETED',
      content: '交接核销完成，物品已归还。',
      isRead: true,
      createdAt: '2026-12-19T14:32:57+08:00',
    },
  ],
  9001: [
    {
      id: 301,
      userId: 9001,
      itemId: 17,
      itemTitle: '体育馆捡到米色西装外套',
      notifyType: 'REPORT_HANDLED',
      content: '管理员已处理你提交的举报或申诉。',
      isRead: false,
      createdAt: '2026-12-19T14:32:57+08:00',
    },
  ],
}

const inbox = new Map<number, Notice[]>(
  Object.entries(SEED_NOTICES).map(([userId, notices]) => [
    Number(userId),
    notices.map((notice) => ({ ...notice })),
  ]),
)

function currentNotices(userId: number): Notice[] {
  if (!inbox.has(userId)) inbox.set(userId, [])
  return inbox.get(userId) ?? []
}

function parsePage(ctx: { query: Record<string, string> }): { page: number; size: number } {
  const page = Math.max(1, Number.parseInt(ctx.query.page ?? '', 10) || 1)
  const size = Math.min(
    Math.max(1, Number.parseInt(ctx.query.size ?? '', 10) || PAGE_SIZE_DEFAULT),
    PAGE_SIZE_MAX,
  )
  return { page, size }
}

function listNotifications(ctx: { query: Record<string, string> }) {
  const viewer = getSession()?.user
  if (!viewer) return fail(ErrorCode.UNAUTHORIZED, '请先登录后查看消息')

  const notices = currentNotices(viewer.id).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const { page, size } = parsePage(ctx)
  const start = (page - 1) * size
  const result: NotificationPage = {
    list: notices.slice(start, start + size),
    total: notices.length,
    page,
    size,
    unreadCount: notices.filter((notice) => !notice.isRead).length,
  }
  return ok(result)
}

function markAllRead() {
  const viewer = getSession()?.user
  if (!viewer) return fail(ErrorCode.UNAUTHORIZED, '请先登录后操作')

  const notices = currentNotices(viewer.id)
  let changed = 0
  for (const notice of notices) {
    if (!notice.isRead) {
      notice.isRead = true
      changed += 1
    }
  }
  return ok({ changed })
}

function markRead(ctx: { params: Record<string, string> }) {
  const viewer = getSession()?.user
  if (!viewer) return fail(ErrorCode.UNAUTHORIZED, '请先登录后操作')

  const noticeId = Number.parseInt(ctx.params.id ?? '', 10)
  const notice = currentNotices(viewer.id).find((item) => item.id === noticeId)
  if (!notice) return fail(ErrorCode.NOT_FOUND, '消息不存在或已不可查看')

  const changed = !notice.isRead
  notice.isRead = true
  return ok({ id: notice.id, isRead: true, changed })
}

export const notificationMockRoutes: MockRoute[] = [
  {
    module: 'notifications',
    method: 'GET',
    path: '/notifications',
    description: '查看本人站内消息：GET /api/v1/notifications',
    handler: listNotifications,
  },
  {
    module: 'notifications',
    method: 'POST',
    path: '/notifications/read-all',
    description: '全部标为已读：POST /api/v1/notifications/read-all',
    handler: markAllRead,
  },
  {
    module: 'notifications',
    method: 'POST',
    path: '/notifications/:id/read',
    description: '单条标为已读：POST /api/v1/notifications/:id/read',
    handler: markRead,
  },
]
