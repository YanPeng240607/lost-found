/**
 * 后台管理 mock（LF-050，03-api.md §3.6）
 *
 * 与真实后端同构：管理员接口一律先校验角色（`requireAdmin`），再校验状态与必填原因，
 * 失败返回统一响应体，页面拿不到「静默成功」。
 *
 * 三条硬规则：
 * 1. 审核只走 `PENDING_AUDIT → AVAILABLE / SENT_BACK`，下架只到 `CLOSED`、
 *    异常关闭只到 `CLOSED_ABNORMAL`——绝不写 `RETURNED`（04-status §5 红线）；
 * 2. 关闭类动作要把申请、未核销交接单、未结束预约一并收尾，否则会留下
 *    「物品已关闭但申请还在等核验」的脏数据；
 * 3. 每次状态变更追加一条 operation_logs，只增不改，接口不提供任何改写入口。
 *
 * 举报处理只结案留结论，不直接改物品状态：物品结局统一走下架/异常关闭，
 * 避免两个入口写出两条互相矛盾的结论（与 LF-029 的口径一致）。
 */
import type { ApiResponse, ItemDetail, PageResult, Report } from '@/api/types'
import type { SessionUser } from '@/utils/session'
import { ClaimStatus, ItemStatus } from '@/constants/status'
import { ErrorCode } from '@/constants/error-code'
import { ADMIN_PAGE_SIZE, ADMIN_REASON_MAX, PAGE_SIZE_MAX } from '@/constants/config'
import {
  REPORT_HANDLE_ACTION_LABEL,
  REPORT_HANDLE_ACTIONS_BY_TYPE,
  ReportHandleAction,
  UserRole,
} from '@/constants/enums'
import { MESSAGES } from '@/constants/messages'
import { getSession } from '@/utils/session'
import { findMockUserNickname } from './auth.mock'
import { appendOperationLog, hasOperationLogs, listItemLogs } from './admin.data'
import { voidAppointmentsByItem } from './appointments.data'
import { claims, persistClaims } from './claims.data'
import {
  findHandover,
  findHandoverByItem,
  markHandoverDisputed,
  unmarkHandoverDisputed,
  voidHandoverByItem,
} from './handovers.data'
import { applyItemClosure, findMockItem, listMockItems, setMockItemStatus } from './items.mock'
import { findReport, persistReports, reports } from './reports.data'
import { fail, ok, type MockRoute } from './index'

/* ------------------------------------------------------------------ */
/* 公共校验                                                             */
/* ------------------------------------------------------------------ */

type AdminGuard = { error: ApiResponse<null> } | { viewer: SessionUser }

/** 后台接口的入口校验：未登录 20001，非管理员 20002 */
function requireAdmin(): AdminGuard {
  const viewer = getSession()?.user
  if (!viewer) return { error: fail(ErrorCode.UNAUTHORIZED, MESSAGES.SESSION_EXPIRED) }
  if (viewer.role !== UserRole.ADMIN) {
    return { error: fail(ErrorCode.FORBIDDEN, MESSAGES.ADMIN_ONLY) }
  }
  return { viewer }
}

/** 只认 `{ reason }`，其余字段忽略；空串与超长都在这里拦掉 */
function readReason(body: unknown): { reason: string } | { error: ApiResponse<null> } {
  if (typeof body !== 'object' || body === null) {
    return { error: fail(ErrorCode.INVALID_PARAM, MESSAGES.ADMIN_REASON_REQUIRED) }
  }
  const raw = (body as Record<string, unknown>).reason
  if (typeof raw !== 'string' || !raw.trim()) {
    return { error: fail(ErrorCode.INVALID_PARAM, MESSAGES.ADMIN_REASON_REQUIRED) }
  }
  const reason = raw.trim()
  if ([...reason].length > ADMIN_REASON_MAX) {
    return { error: fail(ErrorCode.INVALID_PARAM, MESSAGES.ADMIN_REASON_TOO_LONG) }
  }
  return { reason }
}

function parsePositiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? '', 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

function paginate<T>(list: T[], query: Record<string, string>): PageResult<T> {
  const page = parsePositiveInt(query.page, 1)
  const size = Math.min(parsePositiveInt(query.size, ADMIN_PAGE_SIZE), PAGE_SIZE_MAX)
  const start = (page - 1) * size
  return { list: list.slice(start, start + size), total: list.length, page, size }
}

/** 下架/异常关闭只从这三种状态出发；终态另行处理（幂等或拒绝） */
function canCloseFrom(status: ItemStatus): boolean {
  return (
    status === ItemStatus.AVAILABLE ||
    status === ItemStatus.CLAIMING ||
    status === ItemStatus.PENDING_HANDOVER
  )
}

/**
 * 关闭类动作的收尾：申请一律结束、未核销交接单作废、未结束预约作废。
 * 与前台关闭发布同一口径（LF-029），差别只在原因文案与是否声明已归还。
 */
function settleRelatedRecords(item: ItemDetail, endReason: string): void {
  for (const claim of claims) {
    if (claim.itemId !== item.id) continue
    if (claim.claimStatus === ClaimStatus.COMPLETED || claim.claimStatus === ClaimStatus.ENDED) continue
    claim.claimStatus = ClaimStatus.ENDED
    claim.endReason = endReason
  }
  persistClaims()
  voidHandoverByItem(item.id)
  voidAppointmentsByItem(item.id, endReason)
}

/* ------------------------------------------------------------------ */
/* 物品审核                                                             */
/* ------------------------------------------------------------------ */

function listAdminItems(ctx: { query: Record<string, string> }) {
  const guard = requireAdmin()
  if ('error' in guard) return guard.error

  const statusFilter = (ctx.query.itemStatus ?? '').trim()
  let list = listMockItems()
  if (statusFilter) {
    list = list.filter((item) => item.itemStatus === (statusFilter as ItemStatus))
  }

  // 待审核按提交时间正序（先来先审）；其余按最新在前，方便回看刚操作的记录
  if (statusFilter === ItemStatus.PENDING_AUDIT) {
    list.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id)
  } else {
    list.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)
  }

  // 发布者只给 id 的话，管理员没法判断「这个人是不是刚被举报过」；
  // 昵称查不到（脏数据或已注销）时留空，由页面回退成「用户 #id」
  const withNames = list.map((item) => {
    const name = findMockUserNickname(item.publisherId)
    return name ? { ...item, publisherName: name } : { ...item }
  })

  return ok(paginate(withNames, ctx.query))
}

function approveItem(ctx: { params: Record<string, string> }) {
  const guard = requireAdmin()
  if ('error' in guard) return guard.error

  const item = findMockItem(Number.parseInt(ctx.params.id ?? '', 10))
  if (!item) return fail(ErrorCode.NOT_FOUND, '该物品不存在')

  // 幂等：重复点「通过」不该报错（03-api §5）
  if (item.itemStatus === ItemStatus.AVAILABLE) return ok(item, MESSAGES.ADMIN_APPROVE_DONE)
  if (item.itemStatus !== ItemStatus.PENDING_AUDIT) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, MESSAGES.ADMIN_ACTION_LOCKED)
  }

  const fromStatus = item.itemStatus
  setMockItemStatus(item.id, ItemStatus.AVAILABLE)
  appendOperationLog({
    itemId: item.id,
    fromStatus,
    toStatus: ItemStatus.AVAILABLE,
    operatorId: guard.viewer.id,
    ...(guard.viewer.nickname ? { operatorName: guard.viewer.nickname } : {}),
    reason: MESSAGES.ADMIN_REASON_APPROVE,
  })
  return ok(item, MESSAGES.ADMIN_APPROVE_DONE)
}

function sendBackItem(ctx: { params: Record<string, string>; body: unknown }) {
  const guard = requireAdmin()
  if ('error' in guard) return guard.error

  const item = findMockItem(Number.parseInt(ctx.params.id ?? '', 10))
  if (!item) return fail(ErrorCode.NOT_FOUND, '该物品不存在')
  if (item.itemStatus !== ItemStatus.PENDING_AUDIT) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, MESSAGES.ADMIN_ACTION_LOCKED)
  }

  const read = readReason(ctx.body)
  if ('error' in read) return read.error

  const fromStatus = item.itemStatus
  setMockItemStatus(item.id, ItemStatus.SENT_BACK)
  // 退回原因只给发布者看（详情已按归属裁剪），页面据此提示改哪里
  item.sendBackReason = read.reason

  appendOperationLog({
    itemId: item.id,
    fromStatus,
    toStatus: ItemStatus.SENT_BACK,
    operatorId: guard.viewer.id,
    ...(guard.viewer.nickname ? { operatorName: guard.viewer.nickname } : {}),
    reason: `${MESSAGES.ADMIN_REASON_SEND_BACK}：${read.reason}`,
  })
  return ok(item, MESSAGES.ADMIN_SEND_BACK_DONE)
}

function takedownItem(ctx: { params: Record<string, string>; body: unknown }) {
  const guard = requireAdmin()
  if ('error' in guard) return guard.error

  const item = findMockItem(Number.parseInt(ctx.params.id ?? '', 10))
  if (!item) return fail(ErrorCode.NOT_FOUND, '该物品不存在')

  // 幂等：已经下架的再点一次返回成功，不重复写状态与记录
  if (item.itemStatus === ItemStatus.CLOSED) return ok(item, MESSAGES.ADMIN_TAKEDOWN_DONE)
  if (!canCloseFrom(item.itemStatus)) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, MESSAGES.ADMIN_ACTION_LOCKED)
  }

  // 有未决交接争议时不走下架：下架会作废交接单，等于把待核查的证据一起删掉
  if (findHandoverByItem(item.id)?.disputedAt) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, MESSAGES.ADMIN_TAKEDOWN_DISPUTED)
  }

  const read = readReason(ctx.body)
  if ('error' in read) return read.error

  const fromStatus = item.itemStatus
  const closeReason = `${MESSAGES.ADMIN_REASON_TAKEDOWN}：${read.reason}`
  const endReason = `物品被管理员下架：${read.reason}`
  // 下架只是不再展示，绝不声明「已归还」
  applyItemClosure(item.id, ItemStatus.CLOSED, closeReason, false)
  settleRelatedRecords(item, endReason)

  appendOperationLog({
    itemId: item.id,
    fromStatus,
    toStatus: ItemStatus.CLOSED,
    operatorId: guard.viewer.id,
    ...(guard.viewer.nickname ? { operatorName: guard.viewer.nickname } : {}),
    reason: closeReason,
  })
  return ok(item, MESSAGES.ADMIN_TAKEDOWN_DONE)
}

function closeItemAbnormally(ctx: { params: Record<string, string>; body: unknown }) {
  const guard = requireAdmin()
  if ('error' in guard) return guard.error

  const item = findMockItem(Number.parseInt(ctx.params.id ?? '', 10))
  if (!item) return fail(ErrorCode.NOT_FOUND, '该物品不存在')

  if (item.itemStatus === ItemStatus.CLOSED_ABNORMAL) {
    return ok(item, MESSAGES.ADMIN_CLOSE_ABNORMAL_DONE)
  }
  if (!canCloseFrom(item.itemStatus)) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, MESSAGES.ADMIN_ACTION_LOCKED)
  }

  const read = readReason(ctx.body)
  if ('error' in read) return read.error

  const fromStatus = item.itemStatus
  const closeReason = `${MESSAGES.ADMIN_REASON_CLOSE_ABNORMAL}：${read.reason}`
  const endReason = `物品被管理员异常关闭：${read.reason}`
  // 「可能已交出、证据不足」：只进异常关闭，不写 publisherDeclaredReturned，避免被读成已归还
  applyItemClosure(item.id, ItemStatus.CLOSED_ABNORMAL, closeReason, false)
  settleRelatedRecords(item, endReason)

  appendOperationLog({
    itemId: item.id,
    fromStatus,
    toStatus: ItemStatus.CLOSED_ABNORMAL,
    operatorId: guard.viewer.id,
    ...(guard.viewer.nickname ? { operatorName: guard.viewer.nickname } : {}),
    reason: closeReason,
  })
  return ok(item, MESSAGES.ADMIN_CLOSE_ABNORMAL_DONE)
}

function getItemLogs(ctx: { params: Record<string, string> }) {
  const guard = requireAdmin()
  if ('error' in guard) return guard.error

  const itemId = Number.parseInt(ctx.params.id ?? '', 10)
  if (!findMockItem(itemId)) return fail(ErrorCode.NOT_FOUND, '该物品不存在')

  // 旧记录里可能只存了 operatorId（早先版本落盘的），读出时按 id 补昵称，
  // 免得同一批记录一半显示人名、一半显示「用户 #id」
  const logs = listItemLogs(itemId).map((record) => {
    if (record.operatorName) return record
    const name = findMockUserNickname(record.operatorId)
    return name ? { ...record, operatorName: name } : record
  })
  return ok(logs)
}

/* ------------------------------------------------------------------ */
/* 举报处理                                                             */
/* ------------------------------------------------------------------ */

function listAdminReports(ctx: { query: Record<string, string> }) {
  const guard = requireAdmin()
  if ('error' in guard) return guard.error

  const handledFilter = (ctx.query.handled ?? '').trim()
  // 返回副本：页面拿到的是快照，不会顺着引用改到 mock 源数据。
  // 同时补提交人昵称——只给 id 的话，管理员处理争议时对应不到具体是谁提交的。
  let list: Report[] = reports.map((report) => {
    const name = typeof report.reporterId === 'number' ? findMockUserNickname(report.reporterId) : undefined
    return name ? { ...report, reporterName: name } : { ...report }
  })
  if (handledFilter === 'true') list = list.filter((report) => report.handled)
  else if (handledFilter === 'false') list = list.filter((report) => !report.handled)

  // 待处理的排前面，其余按提交时间倒序：管理员一进来先看没结案的
  list.sort(
    (a, b) => Number(a.handled) - Number(b.handled) || b.createdAt.localeCompare(a.createdAt),
  )
  return ok(paginate(list, ctx.query))
}

/** 限制账号时把「被举报的一方」记下来：物品举报是发布者，交接异常是对方 */
function resolveRestrictedUserId(report: Report): number | undefined {
  if (typeof report.itemId === 'number') {
    return findMockItem(report.itemId)?.publisherId
  }
  if (typeof report.handoverId === 'number') {
    const handover = findHandover(report.handoverId)
    if (!handover) return undefined
    return report.reporterId === handover.publisherId ? handover.applicantId : handover.publisherId
  }
  return undefined
}

function handleReport(ctx: { params: Record<string, string>; body: unknown }) {
  const guard = requireAdmin()
  if ('error' in guard) return guard.error

  const report = findReport(Number.parseInt(ctx.params.id ?? '', 10))
  if (!report) return fail(ErrorCode.NOT_FOUND, '该举报不存在或已被处理')
  if (report.handled) return fail(ErrorCode.STATUS_NOT_ALLOWED, MESSAGES.ADMIN_REPORT_ALREADY)

  const body = ctx.body
  if (typeof body !== 'object' || body === null) {
    return fail(ErrorCode.INVALID_PARAM, MESSAGES.ADMIN_REPORT_ACTION_REQUIRED)
  }
  const rawAction = (body as Record<string, unknown>).action
  const allowed = REPORT_HANDLE_ACTIONS_BY_TYPE[report.reportType] ?? []
  if (typeof rawAction !== 'string' || !allowed.includes(rawAction as ReportHandleAction)) {
    return fail(ErrorCode.INVALID_PARAM, MESSAGES.ADMIN_REPORT_ACTION_REQUIRED)
  }

  const action = rawAction as ReportHandleAction
  const read = readReason(body)
  if ('error' in read) return read.error

  // 冻结/解冻必须落在具体交接单上：没有 handoverId 的举报不该出现这两个动作
  if (
    action === ReportHandleAction.FREEZE_HANDOVER ||
    action === ReportHandleAction.UNFREEZE_HANDOVER
  ) {
    if (typeof report.handoverId !== 'number') {
      return fail(ErrorCode.INVALID_PARAM, MESSAGES.ADMIN_REPORT_NO_HANDOVER)
    }
    if (findHandover(report.handoverId)?.redeemedAt) {
      return fail(ErrorCode.STATUS_NOT_ALLOWED, MESSAGES.ADMIN_REPORT_HANDOVER_REDEEMED)
    }
    if (action === ReportHandleAction.FREEZE_HANDOVER) {
      markHandoverDisputed(report.handoverId)
    } else {
      unmarkHandoverDisputed(report.handoverId)
    }
  }

  report.handled = true
  report.handledAt = new Date().toISOString()
  report.handleAction = action
  report.handleReason = read.reason
  if (action === ReportHandleAction.RESTRICT_ACCOUNT) {
    const restricted = resolveRestrictedUserId(report)
    if (restricted !== undefined) report.restrictedUserId = restricted
  }
  persistReports()

  // 举报结案不改物品状态，因此不写 operation_logs；结论留在举报单上（handleAction/handleReason）
  return ok(report, `${MESSAGES.ADMIN_REPORT_DONE}：${REPORT_HANDLE_ACTION_LABEL[action]}`)
}

/* ------------------------------------------------------------------ */
/* 种子：为现有物品补一条创建记录（只回填一次）                           */
/* ------------------------------------------------------------------ */

/**
 * 为什么回填：种子物品是「已经存在」的演示数据，没有历史日志可读。
 * 补一条创建记录，后台点开任意物品都能看到记录区长什么样，而不是永远空白。
 * 若当前状态已不是待审核，再补一条到当前状态的记录，并明说是演示数据，
 * 免得把「没记录流转」写成「一次流转就到了终态」。
 */
function seedOperationLogs(): void {
  if (hasOperationLogs()) return
  for (const item of listMockItems()) {
    // 操作人也带昵称：只写 id 会让记录区显示一排「用户 #1001」，
    // 与列表里的发布者昵称对不上，看起来像两个人
    const operatorName = findMockUserNickname(item.publisherId)
    appendOperationLog({
      itemId: item.id,
      fromStatus: null,
      toStatus: ItemStatus.PENDING_AUDIT,
      operatorId: item.publisherId,
      ...(operatorName ? { operatorName } : {}),
      reason: MESSAGES.ADMIN_LOG_SEED_SUBMIT,
    })
    if (item.itemStatus !== ItemStatus.PENDING_AUDIT) {
      appendOperationLog({
        itemId: item.id,
        fromStatus: ItemStatus.PENDING_AUDIT,
        toStatus: item.itemStatus,
        operatorId: item.publisherId,
        ...(operatorName ? { operatorName } : {}),
        reason: MESSAGES.ADMIN_LOG_SEED_CURRENT,
      })
    }
  }
}

seedOperationLogs()

export const adminMockRoutes: MockRoute[] = [
  {
    module: 'admin',
    method: 'GET',
    path: '/admin/items',
    description: '后台物品列表（含隐藏核验信息）：GET /api/v1/admin/items',
    handler: listAdminItems,
  },
  {
    module: 'admin',
    method: 'POST',
    path: '/admin/items/:id/approve',
    description: '审核通过：PENDING_AUDIT → AVAILABLE',
    handler: approveItem,
  },
  {
    module: 'admin',
    method: 'POST',
    path: '/admin/items/:id/send-back',
    description: '退回：PENDING_AUDIT → SENT_BACK，原因必填',
    handler: sendBackItem,
  },
  {
    module: 'admin',
    method: 'POST',
    path: '/admin/items/:id/takedown',
    description: '下架：→ CLOSED，不写已归还',
    handler: takedownItem,
  },
  {
    module: 'admin',
    method: 'POST',
    path: '/admin/items/:id/close-abnormal',
    description: '异常关闭：→ CLOSED_ABNORMAL，不写已归还',
    handler: closeItemAbnormally,
  },
  {
    module: 'admin',
    method: 'GET',
    path: '/admin/items/:id/logs',
    description: '操作记录（只读）：GET /api/v1/admin/items/:id/logs',
    handler: getItemLogs,
  },
  {
    module: 'admin',
    method: 'GET',
    path: '/admin/reports',
    description: '举报列表：GET /api/v1/admin/reports',
    handler: listAdminReports,
  },
  {
    module: 'admin',
    method: 'POST',
    path: '/admin/reports/:id/handle',
    description: '处理举报：冻结/解冻/标记争议/更正结论/限制账号',
    handler: handleReport,
  },
]
