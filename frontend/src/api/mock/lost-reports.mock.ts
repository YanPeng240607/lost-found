/**
 * 寻物提醒（订阅）mock（03-api.md §3.7）
 *
 * 与真实后端同构：仅本人可查/改/关/重启，校验有效订阅上限与分类/关键词必填；
 * 未登录返回 20001，页面请求层据此清会话并跳登录。
 */
import type { LostReport } from '@/api/types'
import { PAGE_SIZE_DEFAULT, PAGE_SIZE_MAX } from '@/constants/config'
import { ErrorCode } from '@/constants/error-code'
import { LostReportStatus } from '@/constants/enums'
import { getSession } from '@/utils/session'
import { fail, ok, type MockRoute } from './index'

const SEED_REPORTS: Record<number, LostReport[]> = {
  1001: [
    {
      id: 401,
      category: '数码产品',
      locationCode: 'LIBRARY',
      keywords: '充电宝 数据线',
      lostDate: '2026-12-18',
      status: LostReportStatus.ACTIVE,
      createdAt: '2026-12-18T09:20:00+08:00',
      updatedAt: '2026-12-18T09:20:00+08:00',
    },
  ],
  1003: [
    {
      id: 402,
      category: '书籍资料',
      locationCode: null,
      keywords: '教材 课堂笔记',
      lostDate: null,
      status: LostReportStatus.CLOSED,
      createdAt: '2026-12-17T18:05:00+08:00',
      updatedAt: '2026-12-19T10:12:00+08:00',
    },
  ],
}

const inbox = new Map<number, LostReport[]>(
  Object.entries(SEED_REPORTS).map(([userId, reports]) => [
    Number(userId),
    reports.map((report) => ({ ...report })),
  ]),
)

const ACTIVE_LIMIT = 5
let nextId = 403

function currentReports(userId: number): LostReport[] {
  if (!inbox.has(userId)) inbox.set(userId, [])
  return inbox.get(userId) ?? []
}

function parsePage(query: Record<string, string>): { page: number; size: number } {
  const page = Math.max(1, Number.parseInt(query.page ?? '', 10) || 1)
  const size = Math.min(
    Math.max(1, Number.parseInt(query.size ?? '', 10) || PAGE_SIZE_DEFAULT),
    PAGE_SIZE_MAX,
  )
  return { page, size }
}

function parseBody(ctx: { body: unknown }): Record<string, unknown> {
  return typeof ctx.body === 'object' && ctx.body !== null ? (ctx.body as Record<string, unknown>) : {}
}

function validate(fields: { category: string | null; keywords: string | null }, activeCount: number): string | null {
  if (!fields.category && !fields.keywords) return '请至少选择一个类别或填写一个关键词'
  if (activeCount >= ACTIVE_LIMIT) return '生效中的提醒已达上限，请先关闭已有提醒'
  return null
}

function listReports(ctx: { query: Record<string, string> }) {
  const viewer = getSession()?.user
  if (!viewer) return fail(ErrorCode.UNAUTHORIZED, '请先登录后操作')

  const status = ctx.query.status
  const all = currentReports(viewer.id).filter(
    (report) => !status || report.status === status,
  )
  const { page, size } = parsePage(ctx.query)
  const start = (page - 1) * size
  return ok({
    list: all.slice(start, start + size),
    total: all.length,
    page,
    size,
  })
}

function findOwned(userId: number, id: number): LostReport | null {
  return currentReports(userId).find((report) => report.id === id) ?? null
}

function createReport(ctx: { body: unknown }) {
  const viewer = getSession()?.user
  if (!viewer) return fail(ErrorCode.UNAUTHORIZED, '请先登录后操作')

  const body = parseBody(ctx)
  const category = typeof body.category === 'string' && body.category.trim() ? body.category.trim() : null
  const locationCode = typeof body.locationCode === 'string' && body.locationCode ? body.locationCode : null
  const keywords = typeof body.keywords === 'string' && body.keywords.trim() ? body.keywords.trim() : null
  const lostDate = typeof body.lostDate === 'string' && body.lostDate ? body.lostDate : null

  const activeCount = currentReports(viewer.id).filter((r) => r.status === 'ACTIVE').length
  const invalid = validate({ category, keywords }, activeCount)
  if (invalid) return fail(ErrorCode.INVALID_PARAM, invalid)

  const now = new Date().toISOString()
  const report: LostReport = {
    id: nextId++,
    category,
    locationCode,
    keywords,
    lostDate,
    status: LostReportStatus.ACTIVE,
    createdAt: now,
    updatedAt: now,
  }
  currentReports(viewer.id).push(report)
  return ok(report)
}

function updateReport(ctx: { params: Record<string, string>; body: unknown }) {
  const viewer = getSession()?.user
  if (!viewer) return fail(ErrorCode.UNAUTHORIZED, '请先登录后操作')

  const id = Number.parseInt(ctx.params.id ?? '', 10)
  const report = findOwned(viewer.id, id)
  if (!report) return fail(ErrorCode.NOT_FOUND, '寻物提醒不存在或已不可查看')
  if (report.status !== 'ACTIVE') return fail(ErrorCode.STATUS_NOT_ALLOWED, '请先重新开启这条寻物提醒')

  const body = parseBody(ctx)
  const category = typeof body.category === 'string' && body.category.trim() ? body.category.trim() : null
  const locationCode = typeof body.locationCode === 'string' && body.locationCode ? body.locationCode : null
  const keywords = typeof body.keywords === 'string' && body.keywords.trim() ? body.keywords.trim() : null
  const lostDate = typeof body.lostDate === 'string' && body.lostDate ? body.lostDate : null

  if (!category && !keywords) return fail(ErrorCode.INVALID_PARAM, '请至少选择一个类别或填写一个关键词')

  Object.assign(report, { category, locationCode, keywords, lostDate, updatedAt: new Date().toISOString() })
  return ok(report)
}

function setStatus(ctx: { params: Record<string, string> }, status: LostReportStatus) {
  const viewer = getSession()?.user
  if (!viewer) return fail(ErrorCode.UNAUTHORIZED, '请先登录后操作')

  const id = Number.parseInt(ctx.params.id ?? '', 10)
  const report = findOwned(viewer.id, id)
  if (!report) return fail(ErrorCode.NOT_FOUND, '寻物提醒不存在或已不可查看')

  if (status === 'ACTIVE') {
    const activeCount = currentReports(viewer.id).filter((r) => r.status === 'ACTIVE').length
    if (activeCount >= ACTIVE_LIMIT) {
      return fail(ErrorCode.INVALID_PARAM, '生效中的提醒已达上限，请先关闭已有提醒')
    }
  }
  report.status = status
  report.updatedAt = new Date().toISOString()
  return ok(report)
}

export const lostReportMockRoutes: MockRoute[] = [
  {
    module: 'notifications',
    method: 'GET',
    path: '/lost-reports',
    description: '我的寻物提醒列表：GET /api/v1/lost-reports',
    handler: listReports,
  },
  {
    module: 'notifications',
    method: 'POST',
    path: '/lost-reports',
    description: '新建寻物提醒：POST /api/v1/lost-reports',
    handler: createReport,
  },
  {
    module: 'notifications',
    method: 'PATCH',
    path: '/lost-reports/:id',
    description: '编辑寻物提醒：PATCH /api/v1/lost-reports/:id',
    handler: updateReport,
  },
  {
    module: 'notifications',
    method: 'POST',
    path: '/lost-reports/:id/close',
    description: '关闭寻物提醒：POST /api/v1/lost-reports/:id/close',
    handler: (ctx) => setStatus(ctx, LostReportStatus.CLOSED),
  },
  {
    module: 'notifications',
    method: 'POST',
    path: '/lost-reports/:id/reopen',
    description: '重新开启寻物提醒：POST /api/v1/lost-reports/:id/reopen',
    handler: (ctx) => setStatus(ctx, LostReportStatus.ACTIVE),
  },
]
