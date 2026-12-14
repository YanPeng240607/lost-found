/**
 * 交接预约 mock（03-api.md §3.4，LF-027）
 *
 * 覆盖六个接口：
 * - POST  /items/:id/appointments      发布者提出方案
 * - GET   /items/:id/appointments      查看当前方案与历史（仅双方与管理员）
 * - POST  /appointments/:id/accept     对方接受，物品进入待交接
 * - POST  /appointments/:id/reschedule 改约：新方案替换旧的待回复方案
 * - POST  /appointments/:id/cancel     取消，须填原因
 * - POST  /appointments/:id/abandon    寻找者放弃本次认领，须填原因
 *
 * 规则来源《规格》§5.1.8：
 * 1. 由发布者先提出；寻找者可以接受、改约或放弃本次认领；
 * 2. 同时只保留一份待回复方案，避免两份不同约定；
 * 3. 改约要对方接受才生效；接受前原预约仍有效；
 * 4. 超时只让该提案失效，不取消认领、不归还物品；
 * 5. 时间地点只对双方与管理员可见，不进入大厅。
 *
 * 数据在 appointments.data.ts；物品与申请读同一份内存，避免三份状态各说各话。
 */
import type {
  ApiResponse,
  Appointment,
  Claim,
  ClaimReasonPayload,
  CreateAppointmentPayload,
  ItemDetail,
} from '@/api/types'
import { APPOINTMENT_NOTE_MAX, APPOINTMENT_PLACE_MAX, APPOINTMENT_REASON_MAX } from '@/constants/config'
import { UserRole } from '@/constants/enums'
import { ErrorCode } from '@/constants/error-code'
import { MESSAGES } from '@/constants/messages'
import { AppointmentStatus, ClaimStatus, ItemStatus } from '@/constants/status'
import { getSession } from '@/utils/session'
import {
  appointments,
  findAppointment,
  findPendingAppointment,
  listItemAppointments,
  nextAppointmentId,
  persistAppointments,
  voidAppointmentsByItem,
} from './appointments.data'
import { claims, findClaim, persistClaims } from './claims.data'
import { hasOpenReportOfItem } from './reports.data'
import { findMockItem, setMockItemStatus } from './items.mock'
import {
  createHandover,
  findHandoverByItem,
  voidHandoverByItem,
} from './handovers.data'
import { fail, ok, type MockRoute } from './index'

const ISO_WITH_OFFSET = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d:[0-5]\d[+-]\d{2}:\d{2}$/

/** 只认三个必填 + 一个选填，其余字段一律忽略（防止前端多传状态之类的越权字段） */
function readAppointmentPayload(body: unknown): CreateAppointmentPayload | null {
  if (typeof body !== 'object' || body === null) return null
  const { place, startAt, endAt, note } = body as Partial<CreateAppointmentPayload>
  if (typeof place !== 'string' || typeof startAt !== 'string' || typeof endAt !== 'string') {
    return null
  }
  if (note !== undefined && typeof note !== 'string') return null
  return { place, startAt, endAt, ...(typeof note === 'string' ? { note } : {}) }
}

/** 返回具体原因，空串表示通过；顺序与页面的字段顺序一致 */
function validateAppointmentPayload(payload: CreateAppointmentPayload): string {
  const place = payload.place.trim()
  if (!place) return MESSAGES.APPOINTMENT_PLACE_REQUIRED
  if ([...place].length > APPOINTMENT_PLACE_MAX) return MESSAGES.APPOINTMENT_PLACE_TOO_LONG

  if (!ISO_WITH_OFFSET.test(payload.startAt) || !ISO_WITH_OFFSET.test(payload.endAt)) {
    return MESSAGES.APPOINTMENT_TIME_REQUIRED
  }
  // 同一偏移下的 ISO 字符串，字典序即时间序
  if (payload.endAt <= payload.startAt) return MESSAGES.APPOINTMENT_TIME_INVALID
  // 不能约在过去：起点早于当前时刻直接拒绝，避免造出「到点未交接」的假历史
  if (new Date(payload.startAt).getTime() <= Date.now()) return MESSAGES.APPOINTMENT_DATE_INVALID

  const note = payload.note?.trim() ?? ''
  if ([...note].length > APPOINTMENT_NOTE_MAX) return MESSAGES.APPOINTMENT_NOTE_TOO_LONG

  return ''
}

/** 读原因：取消与放弃都必填 */
function readReason(body: unknown): { reason: string; error?: string } {
  if (typeof body !== 'object' || body === null) {
    return { reason: '', error: MESSAGES.APPOINTMENT_REASON_REQUIRED }
  }
  const { reason } = body as Partial<ClaimReasonPayload>
  const trimmed = typeof reason === 'string' ? reason.trim() : ''
  if (!trimmed) return { reason: '', error: MESSAGES.APPOINTMENT_REASON_REQUIRED }
  if ([...trimmed].length > APPOINTMENT_REASON_MAX) {
    return { reason: '', error: MESSAGES.APPOINTMENT_REASON_TOO_LONG }
  }
  return { reason: trimmed }
}

/** 列表与单条都带上物品标题，避免前端为一条预约再拉一次详情 */
function toAppointmentView(record: Appointment): Appointment {
  const item = findMockItem(record.itemId)
  return { ...record, itemTitle: item?.title ?? MESSAGES.APPOINTMENT_ITEM_GONE }
}

/** 该物品当前被选定的申请：预约围绕它进行 */
function findSelectedClaim(itemId: number): Claim | undefined {
  return claims.find(
    (claim) => claim.itemId === itemId && claim.claimStatus === ClaimStatus.SELECTED,
  )
}

interface Access {
  viewerId: number
  isAdmin: boolean
  record: Appointment
  item: ItemDetail
}

/**
 * 单条预约的前置：登录 + 预约存在 + 物品存在 + 是双方之一（管理员放行）。
 * 返回 `fail` 表示已拦下，调用方原样返回。
 */
function prepareAppointment(
  appointmentIdText: string | undefined,
): { fail: ApiResponse<unknown> } | Access {
  const viewer = getSession()?.user
  if (!viewer) return { fail: fail(ErrorCode.UNAUTHORIZED, '请先登录后再操作预约') }

  const record = findAppointment(Number.parseInt(appointmentIdText ?? '', 10))
  if (!record) return { fail: fail(ErrorCode.NOT_FOUND, '该预约不存在或已被删除') }

  const item = findMockItem(record.itemId)
  if (!item) return { fail: fail(ErrorCode.NOT_FOUND, MESSAGES.APPOINTMENT_ITEM_GONE) }

  const isAdmin = viewer.role === UserRole.ADMIN
  const isParty = viewer.id === record.publisherId || viewer.id === record.applicantId
  if (!isParty && !isAdmin) {
    return { fail: fail(ErrorCode.NOT_OWNER, MESSAGES.APPOINTMENT_ONLY_BOTH) }
  }
  return { viewerId: viewer.id, isAdmin, record, item }
}

/** 只有「认领处理中」和「待交接」两种物品状态能谈预约 */
function canArrange(item: ItemDetail): boolean {
  return (
    item.itemStatus === ItemStatus.CLAIMING || item.itemStatus === ItemStatus.PENDING_HANDOVER
  )
}

/**
 * 争议冻结（LF-029，04-status §6 第 6 条）：
 * - 交接单已标 `disputedAt`：预约的所有写操作都停，等管理员核查；
 * - 物品上存在未决举报：不禁止提出/接受/改约，但禁止「恢复待认领」类流转
 *   （取消把待交接退回认领处理中、放弃把物品回待认领），按 `30006` 拒绝。
 * 页面侧同时隐藏按钮，这里是服务端兜底。
 */
function disputeGuard(item: ItemDetail, restoring: boolean): ApiResponse<unknown> | null {
  const handoverDisputed = Boolean(findHandoverByItem(item.id)?.disputedAt)
  if (restoring) {
    if (handoverDisputed || hasOpenReportOfItem(item.id)) {
      return fail(ErrorCode.DISPUTE_BLOCKS_RESTORE, MESSAGES.APPOINTMENT_DISPUTED_TIP)
    }
    return null
  }
  if (handoverDisputed) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, MESSAGES.APPOINTMENT_DISPUTED_TIP)
  }
  return null
}

/** POST /items/:id/appointments：由发布者先提出 */
function createAppointment(ctx: { params: Record<string, string>; body: unknown }) {
  const viewer = getSession()?.user
  if (!viewer) return fail(ErrorCode.UNAUTHORIZED, '请先登录后再提出预约')

  const item = findMockItem(Number.parseInt(ctx.params.id ?? '', 10))
  if (!item) return fail(ErrorCode.NOT_FOUND, MESSAGES.APPOINTMENT_ITEM_GONE)

  // 《规格》§5.1.8 第 1 条：由发布者先提出；管理员不代提
  if (item.publisherId !== viewer.id) {
    return fail(ErrorCode.NOT_OWNER, '只有发布者可以先提出预约方案')
  }
  if (!canArrange(item)) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, MESSAGES.APPOINTMENT_LOCKED)
  }
  const blocked = disputeGuard(item, false)
  if (blocked) return blocked

  const selected = findSelectedClaim(item.id)
  if (!selected) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, '这件物品还没有选定认领人，不能预约交接')
  }
  if (findPendingAppointment(item.id)) {
    return fail(ErrorCode.APPOINTMENT_PENDING_EXISTS, MESSAGES.APPOINTMENT_ALREADY_PENDING)
  }

  const payload = readAppointmentPayload(ctx.body)
  if (!payload) return fail(ErrorCode.INVALID_PARAM, '请填写日期、时间段和交接地点')
  const invalid = validateAppointmentPayload(payload)
  if (invalid) return fail(ErrorCode.INVALID_PARAM, invalid)

  const created: Appointment = {
    id: nextAppointmentId(),
    itemId: item.id,
    claimId: selected.id,
    publisherId: item.publisherId,
    applicantId: selected.applicantId,
    proposerId: viewer.id,
    place: payload.place.trim(),
    startAt: payload.startAt,
    endAt: payload.endAt,
    note: payload.note?.trim() ?? '',
    appointmentStatus: AppointmentStatus.PENDING_REPLY,
    createdAt: new Date().toISOString(),
  }
  appointments.unshift(created)
  persistAppointments()
  return ok(toAppointmentView(created), MESSAGES.APPOINTMENT_PROPOSED)
}

/** GET /items/:id/appointments：仅双方与管理员 */
function listAppointments(ctx: { params: Record<string, string> }) {
  const viewer = getSession()?.user
  if (!viewer) return fail(ErrorCode.UNAUTHORIZED, '请先登录后查看预约')

  const item = findMockItem(Number.parseInt(ctx.params.id ?? '', 10))
  if (!item) return fail(ErrorCode.NOT_FOUND, MESSAGES.APPOINTMENT_ITEM_GONE)

  const selected = findSelectedClaim(item.id)
  const isAdmin = viewer.role === UserRole.ADMIN
  const isParty =
    viewer.id === item.publisherId || (selected !== undefined && viewer.id === selected.applicantId)
  if (!isParty && !isAdmin) {
    return fail(ErrorCode.NOT_OWNER, MESSAGES.APPOINTMENT_ONLY_BOTH)
  }

  return ok(listItemAppointments(item.id).map(toAppointmentView))
}

/** POST /appointments/:id/accept：对方接受，物品进入待交接 */
function acceptAppointment(ctx: { params: Record<string, string> }) {
  const guard = prepareAppointment(ctx.params.id)
  if ('fail' in guard) return guard.fail
  const { viewerId, isAdmin, record, item } = guard

  // 管理员只读：04-status.md §9 的「另一方」不含管理员，否则可代替双方接受
  if (isAdmin) return fail(ErrorCode.FORBIDDEN, MESSAGES.APPOINTMENT_ADMIN_READONLY)

  // 《规格》§5.1.8 第 2 条：要对方接受才生效，不是谁最后改了听谁的
  if (record.proposerId === viewerId) {
    return fail(ErrorCode.NOT_OWNER, '不能接受自己提出的方案，请等对方回复')
  }
  if (record.appointmentStatus !== AppointmentStatus.PENDING_REPLY) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, '这份方案已经处理过，不能再接受')
  }
  if (!canArrange(item)) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, MESSAGES.APPOINTMENT_LOCKED)
  }
  const blocked = disputeGuard(item, false)
  if (blocked) return blocked

  record.appointmentStatus = AppointmentStatus.CONFIRMED
  // 同一物品同时只保留一份待回复方案：其余待回复（理论上没有）一并作废
  for (const other of appointments) {
    if (other.id === record.id || other.itemId !== record.itemId) continue
    if (other.appointmentStatus === AppointmentStatus.PENDING_REPLY) {
      other.appointmentStatus = AppointmentStatus.SUPERSEDED
      other.cancelReason = '已有新方案被接受，本方案失效'
    }
  }
  // 物品：认领处理中 → 待交接（04-status.md §2）；已经是待交接说明是改约被接受，保持不变
  if (item.itemStatus === ItemStatus.CLAIMING) {
    setMockItemStatus(item.id, ItemStatus.PENDING_HANDOVER)
  }

  // 生效即生成交接单（03-api §3.5）：交接页入口靠 handoverId，一物品只保留一张
  const existingHandover = findHandoverByItem(record.itemId)
  record.handoverId = existingHandover
    ? existingHandover.id
    : createHandover({
        itemId: record.itemId,
        claimId: record.claimId,
        appointmentId: record.id,
        publisherId: record.publisherId,
        applicantId: record.applicantId,
      }).id

  persistAppointments()
  return ok(toAppointmentView(record), MESSAGES.APPOINTMENT_ACCEPTED)
}

/** POST /appointments/:id/reschedule：提交新方案，旧方案按状态处理 */
function rescheduleAppointment(ctx: { params: Record<string, string>; body: unknown }) {
  const guard = prepareAppointment(ctx.params.id)
  if ('fail' in guard) return guard.fail
  const { viewerId, isAdmin, record, item } = guard

  // 管理员只读：改约会把管理员写成提出人，直接挡掉
  if (isAdmin) return fail(ErrorCode.FORBIDDEN, MESSAGES.APPOINTMENT_ADMIN_READONLY)

  if (
    record.appointmentStatus !== AppointmentStatus.PENDING_REPLY &&
    record.appointmentStatus !== AppointmentStatus.CONFIRMED
  ) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, '这份方案已经结束，不能再改约')
  }
  if (!canArrange(item)) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, MESSAGES.APPOINTMENT_LOCKED)
  }
  const blocked = disputeGuard(item, false)
  if (blocked) return blocked

  const payload = readAppointmentPayload(ctx.body)
  if (!payload) return fail(ErrorCode.INVALID_PARAM, '请填写日期、时间段和交接地点')
  const invalid = validateAppointmentPayload(payload)
  if (invalid) return fail(ErrorCode.INVALID_PARAM, invalid)

  // 改约前先把已有的待回复方案作废（同一物品只留一份待回复）
  for (const other of appointments) {
    if (other.id === record.id || other.itemId !== record.itemId) continue
    if (other.appointmentStatus === AppointmentStatus.PENDING_REPLY) {
      other.appointmentStatus = AppointmentStatus.SUPERSEDED
      other.cancelReason = '被新的改约方案替换'
    }
  }
  // 待回复的原方案被替换；已生效的原预约仍然有效，等新方案被接受再让位（§5.1.8 第 4 条）
  if (record.appointmentStatus === AppointmentStatus.PENDING_REPLY) {
    record.appointmentStatus = AppointmentStatus.SUPERSEDED
    record.cancelReason = '被新的改约方案替换'
  }

  const created: Appointment = {
    id: nextAppointmentId(),
    itemId: record.itemId,
    claimId: record.claimId,
    publisherId: record.publisherId,
    applicantId: record.applicantId,
    proposerId: viewerId,
    place: payload.place.trim(),
    startAt: payload.startAt,
    endAt: payload.endAt,
    note: payload.note?.trim() ?? '',
    appointmentStatus: AppointmentStatus.PENDING_REPLY,
    createdAt: new Date().toISOString(),
  }
  appointments.unshift(created)
  persistAppointments()
  return ok(toAppointmentView(created), MESSAGES.APPOINTMENT_RESCHEDULED)
}

/**
 * POST /appointments/:id/cancel：取消这次约定。
 * 取消只作废时间地点，认领关系不变；物品从待交接退回认领处理中，等重新约定。
 */
function cancelAppointment(ctx: { params: Record<string, string>; body: unknown }) {
  const guard = prepareAppointment(ctx.params.id)
  if ('fail' in guard) return guard.fail
  const { isAdmin, record, item } = guard

  // 管理员只读：取消会替双方作废约定，不能代做
  if (isAdmin) return fail(ErrorCode.FORBIDDEN, MESSAGES.APPOINTMENT_ADMIN_READONLY)

  if (
    record.appointmentStatus !== AppointmentStatus.CONFIRMED &&
    record.appointmentStatus !== AppointmentStatus.PENDING_REPLY
  ) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, '这份方案已经结束，不需要取消')
  }

  // 取消可能把待交接退回认领处理中，属于「恢复」类流转：有未决争议一律 30006
  const blocked = disputeGuard(item, true)
  if (blocked) return blocked

  const { reason, error } = readReason(ctx.body)
  if (error) return fail(ErrorCode.INVALID_PARAM, error)

  const wasConfirmed = record.appointmentStatus === AppointmentStatus.CONFIRMED
  record.appointmentStatus = AppointmentStatus.CANCELLED
  record.cancelReason = reason

  // 已生效的预约取消后，物品退回「认领处理中」：认领人没变，只是还没约好时间
  if (wasConfirmed && item.itemStatus === ItemStatus.PENDING_HANDOVER) {
    setMockItemStatus(item.id, ItemStatus.CLAIMING)
  }
  // 约定的这次交接作废：未核销的交接单与交接码不能留着还能用
  if (wasConfirmed) {
    voidHandoverByItem(item.id)
    record.handoverId = undefined
  }

  persistAppointments()
  return ok(toAppointmentView(record), MESSAGES.APPOINTMENT_CANCEL_DONE)
}

/**
 * POST /appointments/:id/abandon：寻找者放弃本次认领。
 * 认领申请转已结束、物品回到待认领，已确认的预约一并作废。
 */
function abandonAppointment(ctx: { params: Record<string, string>; body: unknown }) {
  const guard = prepareAppointment(ctx.params.id)
  if ('fail' in guard) return guard.fail
  const { viewerId, isAdmin, record, item } = guard

  // 先挡管理员：它不是认领人，否则会掉进下面「只有本人」的分支，错误原因就不准了
  if (isAdmin) return fail(ErrorCode.FORBIDDEN, MESSAGES.APPOINTMENT_ADMIN_READONLY)
  if (record.applicantId !== viewerId) {
    return fail(ErrorCode.NOT_OWNER, '只有认领人本人可以放弃本次认领')
  }
  if (
    record.appointmentStatus !== AppointmentStatus.CONFIRMED &&
    record.appointmentStatus !== AppointmentStatus.PENDING_REPLY
  ) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, '这份预约已经结束，无法放弃认领')
  }
  if (!canArrange(item)) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, MESSAGES.APPOINTMENT_LOCKED)
  }
  // 放弃会把物品直接回待认领，争议未决时禁止（04-status §6 第 6 条）
  const blocked = disputeGuard(item, true)
  if (blocked) return blocked

  const { reason, error } = readReason(ctx.body)
  if (error) return fail(ErrorCode.INVALID_PARAM, error)

  const claim = findClaim(record.claimId)
  if (!claim) return fail(ErrorCode.NOT_FOUND, '对应的认领申请不存在')

  claim.claimStatus = ClaimStatus.ENDED
  claim.endReason = reason
  persistClaims()

  // 物品回到待认领（04-status.md §2：CLAIMING / PENDING_HANDOVER → AVAILABLE）
  setMockItemStatus(item.id, ItemStatus.AVAILABLE)

  // 认领都结束了，未核销的交接单与码一并作废
  voidHandoverByItem(item.id)

  // 该物品上的预约全部作废，避免残留一份指向已结束认领的方案
  voidAppointmentsByItem(item.id, reason)
  return ok(toAppointmentView(record), MESSAGES.APPOINTMENT_ABANDON_DONE)
}

export const appointmentMockRoutes: MockRoute[] = [
  {
    module: 'appointments',
    method: 'POST',
    path: '/items/:id/appointments',
    description: '发布者提出预约方案：POST /api/v1/items/:id/appointments',
    handler: createAppointment,
  },
  {
    module: 'appointments',
    method: 'GET',
    path: '/items/:id/appointments',
    description: '查看当前方案与历史：GET /api/v1/items/:id/appointments（仅双方/管理员）',
    handler: listAppointments,
  },
  {
    module: 'appointments',
    method: 'POST',
    path: '/appointments/:id/accept',
    description: '接受预约：POST /api/v1/appointments/:id/accept（CLAIMING → PENDING_HANDOVER）',
    handler: acceptAppointment,
  },
  {
    module: 'appointments',
    method: 'POST',
    path: '/appointments/:id/reschedule',
    description: '改约：POST /api/v1/appointments/:id/reschedule（替换待回复方案）',
    handler: rescheduleAppointment,
  },
  {
    module: 'appointments',
    method: 'POST',
    path: '/appointments/:id/cancel',
    description: '取消预约：POST /api/v1/appointments/:id/cancel（原因必填）',
    handler: cancelAppointment,
  },
  {
    module: 'appointments',
    method: 'POST',
    path: '/appointments/:id/abandon',
    description: '放弃本次认领：POST /api/v1/appointments/:id/abandon（认领转已结束）',
    handler: abandonAppointment,
  },
]
