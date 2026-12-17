/**
 * 交接与核销 mock（03-api.md §3.5，LF-028）
 *
 * 四个接口：
 * - POST /handovers/:id/start    发布者开始交接，生成一次性交接码（已是有效码则原样返回）
 * - POST /handovers/:id/code     重新生成，旧码立即失效、尝试次数重置
 * - GET  /handovers/:id          查询状态与核销结果（页面卡住先查这里）
 * - POST /handovers/redeem       寻找者输入交接码并确认领取
 *
 * 规则来源《规格》§5.1.9、§5.3.4：
 * 1. 交接码只对发布者展示明文，寻找者与管理员都拿不到；
 * 2. 过期或输错由发布者重新生成，旧码立即失效；限制尝试次数，成功后不能重复核销；
 * 3. 核销成功同事务改物品 `RETURNED`、该申请 `COMPLETED`、其余 `SUSPENDED` 申请转 `ENDED`；
 * 4. 幂等：同 Idempotency-Key 重发返回首次结果，不产生第二条交接记录；
 * 5. 失败原因必须分开：码错误/过期、已核销、次数超限（30004 / 30005 / 30009）。
 */
import type { ApiResponse, Handover, ItemDetail, RedeemPayload } from '@/api/types'
import {
  HANDOVER_CODE_LENGTH,
  HANDOVER_CODE_MAX_ATTEMPTS,
  HANDOVER_CODE_TTL_MINUTES,
} from '@/constants/config'
import { UserRole } from '@/constants/enums'
import { ErrorCode } from '@/constants/error-code'
import { MESSAGES } from '@/constants/messages'
import { ClaimStatus, ItemStatus } from '@/constants/status'
import { getSession } from '@/utils/session'
import { findAppointment } from './appointments.data'
import { claims, persistClaims } from './claims.data'
import { findHandover, persistHandovers } from './handovers.data'
import { findMockItem, setMockItemStatus } from './items.mock'
import { fail, ok, type MockRoute } from './index'

const CODE_TTL_MS = HANDOVER_CODE_TTL_MINUTES * 60 * 1000

/** 6 位数字：现场口述与输入用；不排除首位 0，按字符串比较 */
function randomCode(): string {
  const buffer = new Uint32Array(HANDOVER_CODE_LENGTH)
  crypto.getRandomValues(buffer)
  return Array.from(buffer, (value) => String(value % 10)).join('')
}

function isCodeValid(handover: Handover, now: number): boolean {
  return (
    typeof handover.code === 'string' &&
    handover.code.length === HANDOVER_CODE_LENGTH &&
    typeof handover.codeExpiresAt === 'string' &&
    Date.parse(handover.codeExpiresAt) > now
  )
}

/** 视图：带物品标题与约定时间地点；明文码只给发布者，核销后谁都不再看到 */
function toHandoverView(handover: Handover, viewerId: number): Handover {
  const item = findMockItem(handover.itemId)
  const appointment = findAppointment(handover.appointmentId)

  const view: Handover = {
    ...handover,
    itemTitle: item?.title,
    place: appointment?.place,
    startAt: appointment?.startAt,
    endAt: appointment?.endAt,
  }

  if (viewerId !== handover.publisherId || handover.redeemedAt) {
    delete view.code
  }
  return view
}

interface Access {
  viewerId: number
  isAdmin: boolean
  handover: Handover
  item: ItemDetail
}

/**
 * 单张交接单的前置：登录 + 单据存在 + 物品存在 + 是双方之一（管理员只读放行）。
 */
function prepareHandover(idText: string | undefined): { fail: ApiResponse<unknown> } | Access {
  const viewer = getSession()?.user
  if (!viewer) return { fail: fail(ErrorCode.UNAUTHORIZED, '请先登录后再操作交接') }

  const handover = findHandover(Number.parseInt(idText ?? '', 10))
  if (!handover) return { fail: fail(ErrorCode.NOT_FOUND, '该交接单不存在或已作废') }

  const item = findMockItem(handover.itemId)
  if (!item) return { fail: fail(ErrorCode.NOT_FOUND, MESSAGES.HANDOVER_ITEM_GONE) }

  const isAdmin = viewer.role === UserRole.ADMIN
  const isParty = viewer.id === handover.publisherId || viewer.id === handover.applicantId
  if (!isParty && !isAdmin) {
    return { fail: fail(ErrorCode.NOT_OWNER, MESSAGES.HANDOVER_ONLY_BOTH) }
  }

  return { viewerId: viewer.id, isAdmin, handover, item }
}

/** POST /handovers/:id/start：发布者开始交接，生成一次性交接码 */
function startHandover(ctx: { params: Record<string, string> }) {
  const guard = prepareHandover(ctx.params.id)
  if ('fail' in guard) return guard.fail
  const { viewerId, isAdmin, handover, item } = guard

  // 争议冻结（LF-029）：一方提交交接异常后，本单暂停核销与重新生成码，等管理员核查
  if (handover.disputedAt) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, MESSAGES.HANDOVER_DISPUTED)
  }

  // 管理员只读：交接码只给发布者，管理员连生成都不该代做（04-status §9）
  if (isAdmin) return fail(ErrorCode.FORBIDDEN, MESSAGES.HANDOVER_ADMIN_READONLY)
  if (viewerId !== handover.publisherId) {
    return fail(ErrorCode.NOT_OWNER, '只有发布者可以开始交接')
  }
  if (handover.redeemedAt) {
    return fail(ErrorCode.HANDOVER_ALREADY_REDEEMED, '这次交接已完成，不需要再生成交接码')
  }
  if (item.itemStatus !== ItemStatus.PENDING_HANDOVER) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, MESSAGES.HANDOVER_LOCKED)
  }

  const now = Date.now()
  // 重复点「开始交接」不换码：码还在有效期就原样返回，避免本人把已告知对方的码弄失效
  if (isCodeValid(handover, now) && (handover.codeAttemptsLeft ?? 0) > 0) {
    return ok(toHandoverView(handover, viewerId), MESSAGES.HANDOVER_STARTED)
  }

  handover.code = randomCode()
  handover.codeExpiresAt = new Date(now + CODE_TTL_MS).toISOString()
  handover.codeAttemptsLeft = HANDOVER_CODE_MAX_ATTEMPTS
  handover.startedAt = new Date(now).toISOString()
  persistHandovers()
  return ok(toHandoverView(handover, viewerId), MESSAGES.HANDOVER_STARTED)
}

/** POST /handovers/:id/code：重新生成，旧码立即失效 */
function refreshCode(ctx: { params: Record<string, string> }) {
  const guard = prepareHandover(ctx.params.id)
  if ('fail' in guard) return guard.fail
  const { viewerId, isAdmin, handover, item } = guard

  if (handover.disputedAt) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, MESSAGES.HANDOVER_DISPUTED)
  }

  if (isAdmin) return fail(ErrorCode.FORBIDDEN, MESSAGES.HANDOVER_ADMIN_READONLY)
  if (viewerId !== handover.publisherId) {
    return fail(ErrorCode.NOT_OWNER, '只有发布者可以重新生成交接码')
  }
  if (handover.redeemedAt) {
    return fail(ErrorCode.HANDOVER_ALREADY_REDEEMED, '这次交接已完成，交接码已失效')
  }
  if (item.itemStatus !== ItemStatus.PENDING_HANDOVER) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, MESSAGES.HANDOVER_LOCKED)
  }

  const now = Date.now()
  handover.code = randomCode()
  handover.codeExpiresAt = new Date(now + CODE_TTL_MS).toISOString()
  handover.codeAttemptsLeft = HANDOVER_CODE_MAX_ATTEMPTS
  handover.startedAt = handover.startedAt ?? new Date(now).toISOString()
  persistHandovers()
  return ok(toHandoverView(handover, viewerId), MESSAGES.HANDOVER_CODE_REFRESHED)
}

/** GET /handovers/:id：仅双方与管理员 */
function getHandover(ctx: { params: Record<string, string> }) {
  const guard = prepareHandover(ctx.params.id)
  if ('fail' in guard) return guard.fail
  const { viewerId, handover } = guard

  return ok(toHandoverView(handover, viewerId))
}

function readRedeemPayload(body: unknown): RedeemPayload | null {
  if (typeof body !== 'object' || body === null) return null
  const { handoverId, code, confirmedReceived } = body as Partial<RedeemPayload>
  if (typeof handoverId !== 'number' || typeof code !== 'string') return null
  if (confirmedReceived !== true) return null
  return { handoverId, code: code.trim(), confirmedReceived }
}

/**
 * 幂等记录：同一 Idempotency-Key 的首次成功响应。
 * 只缓存在内存里——它与业务数据同生命周期，刷新后重放会走正常流程并拿到 30005。
 */
const redeemedByKey = new Map<string, ApiResponse<Handover>>()

/** POST /handovers/redeem：寻找者输入交接码并确认领取 */
function redeemHandover(ctx: { headers: Record<string, string>; body: unknown }) {
  const viewer = getSession()?.user
  if (!viewer) return fail(ErrorCode.UNAUTHORIZED, '请先登录后再确认领取')

  const payload = readRedeemPayload(ctx.body)
  if (!payload) return fail(ErrorCode.INVALID_PARAM, '请提供交接单与交接码')

  const handover = findHandover(payload.handoverId)
  if (!handover) return fail(ErrorCode.NOT_FOUND, '该交接单不存在或已作废')

  // 争议冻结：未核销但已标争议的单禁止核销，物品状态保持 PENDING_HANDOVER
  if (handover.disputedAt) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, MESSAGES.HANDOVER_DISPUTED)
  }

  if (viewer.role === UserRole.ADMIN) {
    return fail(ErrorCode.FORBIDDEN, MESSAGES.HANDOVER_ADMIN_READONLY)
  }
  if (viewer.id !== handover.applicantId) {
    return fail(ErrorCode.NOT_OWNER, '只有认领人本人可以确认领取')
  }

  const idempotencyKey = ctx.headers['idempotency-key']
  const cached = idempotencyKey ? redeemedByKey.get(idempotencyKey) : undefined
  if (cached) return cached

  if (handover.redeemedAt) {
    return fail(ErrorCode.HANDOVER_ALREADY_REDEEMED, '该交接码已完成核销，无需重复操作')
  }

  const item = findMockItem(handover.itemId)
  if (!item) return fail(ErrorCode.NOT_FOUND, MESSAGES.HANDOVER_ITEM_GONE)
  if (item.itemStatus !== ItemStatus.PENDING_HANDOVER) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, MESSAGES.HANDOVER_LOCKED)
  }
  // 认领关系必须还在：申请已结束（放弃/关闭）时，这张单不该还能核销
  const selected = claims.find((claim) => claim.id === handover.claimId)
  if (!selected || selected.claimStatus !== ClaimStatus.SELECTED) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, '该认领申请已结束，不能再确认领取')
  }

  const now = Date.now()
  if (!handover.startedAt) {
    return fail(ErrorCode.HANDOVER_CODE_INVALID, MESSAGES.HANDOVER_NOT_STARTED_YET)
  }
  if (!isCodeValid(handover, now)) {
    return fail(ErrorCode.HANDOVER_CODE_INVALID, MESSAGES.HANDOVER_CODE_EXPIRED)
  }
  if ((handover.codeAttemptsLeft ?? 0) <= 0) {
    return fail(ErrorCode.HANDOVER_CODE_LOCKED, '尝试次数已用完，请联系发布者重新生成交接码')
  }

  if (payload.code !== handover.code) {
    handover.codeAttemptsLeft = (handover.codeAttemptsLeft ?? 0) - 1
    persistHandovers()
    if (handover.codeAttemptsLeft <= 0) {
      return fail(ErrorCode.HANDOVER_CODE_LOCKED, '尝试次数已用完，请联系发布者重新生成交接码')
    }
    return fail(
      ErrorCode.HANDOVER_CODE_INVALID,
      `交接码不正确，还剩 ${handover.codeAttemptsLeft} 次机会`,
    )
  }

  // 核销成功：三处状态同事务落库（04-status §7 第 3、4 条）
  const completedAt = new Date(now).toISOString()
  handover.redeemedAt = completedAt
  handover.code = undefined
  handover.codeExpiresAt = undefined
  persistHandovers()

  setMockItemStatus(item.id, ItemStatus.RETURNED)

  selected.claimStatus = ClaimStatus.COMPLETED
  selected.completedAt = completedAt
  for (const other of claims) {
    if (other.itemId !== item.id || other.id === handover.claimId) continue
    if (other.claimStatus === ClaimStatus.SUSPENDED) {
      other.claimStatus = ClaimStatus.ENDED
      other.endReason = '物品已归还'
    }
  }
  persistClaims()

  const response = ok(toHandoverView(handover, viewer.id), MESSAGES.HANDOVER_DONE)
  if (idempotencyKey) redeemedByKey.set(idempotencyKey, response)
  return response
}

export const handoverMockRoutes: MockRoute[] = [
  {
    module: 'handovers',
    method: 'POST',
    path: '/handovers/:id/start',
    description: '开始交接并生成交接码：POST /api/v1/handovers/:id/start（仅发布者）',
    handler: startHandover,
  },
  {
    module: 'handovers',
    method: 'POST',
    path: '/handovers/:id/code',
    description: '重新生成交接码：POST /api/v1/handovers/:id/code（旧码立即失效）',
    handler: refreshCode,
  },
  {
    module: 'handovers',
    method: 'GET',
    path: '/handovers/:id',
    description: '查询交接状态与核销结果：GET /api/v1/handovers/:id（仅双方/管理员）',
    handler: getHandover,
  },
  {
    module: 'handovers',
    method: 'POST',
    path: '/handovers/redeem',
    description: '核销交接码：POST /api/v1/handovers/redeem（寻找者 + 幂等 + 次数限制）',
    handler: redeemHandover,
  },
]
