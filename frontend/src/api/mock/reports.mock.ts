/**
 * 举报 / 交接异常 mock（03-api.md §3.6，LF-029）
 *
 * 只实现 `POST /reports` 一个接口：后台 `/admin/reports` 与 `/admin/reports/:id/handle`
 * 留给 LF-050，接口签名已在 api/admin.ts 就绪，本轮不接半个后台页面。
 *
 * 规则来源《规格》§5.1.10 与 04-status.md §6：
 * 1. 举报只记录并转管理员核查，**不改物品、申请、预约状态**，不自行开放认领；
 * 2. 同一人对同一对象重复提交同类举报返回 `10002`，不新增错误码；
 * 3. `HANDOVER_ABNORMAL` 必须带 `handoverId` 与 `abnormalReason`，且只给交接双方提交；
 *    提交后该单写 `disputedAt` 冻结核销与重新生成码，物品保持 `PENDING_HANDOVER`，
 *    **不得**自动恢复待认领（可能已交出，证据不足）；
 * 4. `CLAIM_APPEAL` 不从这里提，走原申请内的 `/claims/:id/appeal`。
 */
import type { CreateReportPayload, Report } from '@/api/types'
import { REPORT_DESCRIPTION_MAX } from '@/constants/config'
import {
  HANDOVER_ABNORMAL_REASON_OPTIONS,
  ReportType,
  UserRole,
} from '@/constants/enums'
import { ErrorCode } from '@/constants/error-code'
import { MESSAGES } from '@/constants/messages'
import { getSession } from '@/utils/session'
import { findHandover, markHandoverDisputed } from './handovers.data'
import { findMockItem } from './items.mock'
import {
  findDuplicatedReport,
  hasOpenReportOfHandover,
  nextReportId,
  persistReports,
  reports,
} from './reports.data'
import { fail, ok, type MockRoute } from './index'

/** 能从 /reports 提交的类型；认领复核走 /claims/:id/appeal，不在此列 */
const SUBMITTABLE_TYPES: readonly ReportType[] = [
  ReportType.HANDOVER_ABNORMAL,
  ReportType.FAKE_PUBLISH,
  ReportType.MALICIOUS_DELAY,
]

/** 只认约定字段，其余一律忽略，防止前端多传 handled 之类的越权字段 */
function readPayload(body: unknown): CreateReportPayload | null {
  if (typeof body !== 'object' || body === null) return null
  const raw = body as Record<string, unknown>
  if (typeof raw.reportType !== 'string' || !SUBMITTABLE_TYPES.includes(raw.reportType as ReportType)) {
    return null
  }
  if (typeof raw.description !== 'string') return null
  if (raw.itemId !== undefined && typeof raw.itemId !== 'number') return null
  if (raw.handoverId !== undefined && typeof raw.handoverId !== 'number') return null
  if (raw.abnormalReason !== undefined && typeof raw.abnormalReason !== 'string') return null

  return {
    reportType: raw.reportType as ReportType,
    description: raw.description,
    ...(typeof raw.itemId === 'number' ? { itemId: raw.itemId } : {}),
    ...(typeof raw.handoverId === 'number' ? { handoverId: raw.handoverId } : {}),
    ...(typeof raw.abnormalReason === 'string'
      ? { abnormalReason: raw.abnormalReason as CreateReportPayload['abnormalReason'] }
      : {}),
  }
}

function submitReport(ctx: { body: unknown }) {
  const viewer = getSession()?.user
  if (!viewer) return fail(ErrorCode.UNAUTHORIZED, '请先登录后再提交')
  // 管理员的举报处理在后台，前台不该代双方提交（与预约、交接的只读口径一致）
  if (viewer.role === UserRole.ADMIN) {
    return fail(ErrorCode.FORBIDDEN, '管理员请到后台处理举报与交接异常')
  }

  const payload = readPayload(ctx.body)
  if (!payload) return fail(ErrorCode.INVALID_PARAM, '请选择类型并填写情况说明')

  const description = payload.description.trim()
  if (!description) {
    return fail(
      ErrorCode.INVALID_PARAM,
      payload.reportType === ReportType.HANDOVER_ABNORMAL
        ? MESSAGES.HANDOVER_ABNORMAL_NOTE_REQUIRED
        : MESSAGES.REPORT_DESCRIPTION_REQUIRED,
    )
  }
  if ([...description].length > REPORT_DESCRIPTION_MAX) {
    return fail(ErrorCode.INVALID_PARAM, MESSAGES.REPORT_DESCRIPTION_TOO_LONG)
  }

  let itemId: number | undefined
  let handoverId: number | undefined
  let abnormalReason: CreateReportPayload['abnormalReason']
  let doneMessage: string

  if (payload.reportType === ReportType.HANDOVER_ABNORMAL) {
    if (typeof payload.handoverId !== 'number') {
      return fail(ErrorCode.INVALID_PARAM, '请选择要上报的交接单')
    }
    if (!payload.abnormalReason || !HANDOVER_ABNORMAL_REASON_OPTIONS.includes(payload.abnormalReason)) {
      return fail(ErrorCode.INVALID_PARAM, MESSAGES.HANDOVER_ABNORMAL_REASON_REQUIRED)
    }

    const handover = findHandover(payload.handoverId)
    if (!handover) return fail(ErrorCode.NOT_FOUND, '该交接单不存在或已作废')
    if (handover.publisherId !== viewer.id && handover.applicantId !== viewer.id) {
      return fail(ErrorCode.NOT_OWNER, MESSAGES.HANDOVER_ABNORMAL_ONLY_BOTH)
    }
    if (handover.redeemedAt) {
      return fail(ErrorCode.STATUS_NOT_ALLOWED, MESSAGES.HANDOVER_ABNORMAL_REDEEMED)
    }
    // 一单只留一条未决异常：另一方也提交时不再重复冻结，直接提示正在处理
    if (hasOpenReportOfHandover(handover.id)) {
      return fail(ErrorCode.STATUS_NOT_ALLOWED, MESSAGES.HANDOVER_ABNORMAL_DUPLICATED)
    }

    itemId = handover.itemId
    handoverId = handover.id
    abnormalReason = payload.abnormalReason
    doneMessage = MESSAGES.HANDOVER_ABNORMAL_DONE
  } else {
    if (typeof payload.itemId !== 'number') {
      return fail(ErrorCode.INVALID_PARAM, '请选择要举报的物品')
    }
    const item = findMockItem(payload.itemId)
    if (!item) return fail(ErrorCode.NOT_FOUND, '该物品不存在或已被关闭')
    if (item.publisherId === viewer.id) {
      return fail(ErrorCode.STATUS_NOT_ALLOWED, MESSAGES.REPORT_SELF_FORBIDDEN)
    }
    if (
      findDuplicatedReport({
        reporterId: viewer.id,
        reportType: payload.reportType,
        itemId: item.id,
      })
    ) {
      return fail(ErrorCode.STATUS_NOT_ALLOWED, MESSAGES.REPORT_DUPLICATED)
    }

    itemId = item.id
    doneMessage = MESSAGES.REPORT_DONE
  }

  const record: Report = {
    id: nextReportId(),
    reportType: payload.reportType,
    ...(itemId !== undefined ? { itemId } : {}),
    ...(handoverId !== undefined ? { handoverId } : {}),
    ...(abnormalReason !== undefined ? { abnormalReason } : {}),
    description,
    reporterId: viewer.id,
    createdAt: new Date().toISOString(),
    handled: false,
  }
  reports.push(record)
  persistReports()

  // 冻结放在记录落盘之后：只写交接单时间，物品与申请状态一律不动（04-status §5 红线）
  if (handoverId !== undefined) markHandoverDisputed(handoverId)

  return ok(record, doneMessage)
}

export const reportMockRoutes: MockRoute[] = [
  {
    module: 'reports',
    method: 'POST',
    path: '/reports',
    description: '提交交接异常 / 虚假发布 / 恶意拖延：POST /api/v1/reports（只记录，不改物品状态）',
    handler: submitReport,
  },
]
