/**
 * 认领申请 mock（03-api.md §3.3，LF-025）
 *
 * 覆盖三个接口：
 * - POST  /items/:id/claims  提交申请：登录 + 非发布者 + 物品 AVAILABLE + 无有效申请
 * - GET   /claims/mine       我的申请（带物品标题，按时间倒序，分页）
 * - PATCH /claims/:id        在原申请内补充材料：仅申请人 + 状态 PENDING_SUPPLEMENT
 *
 * 与真实后端同构的失败口径：
 * - 未登录 20001、物品不存在 30001、自我认领 30002、重复申请 30003、状态不允许 10002、参数不合法 10001；
 * - `message` 必须说明具体原因，页面直接展示，不用笼统的「操作失败」。
 *
 * 数据在 claims.data.ts（模块级内存，刷新回到种子）；物品读 items.mock 的同一份内存。
 */
import type { ApiResponse, Claim, ClaimReasonPayload, CreateClaimPayload, ItemDetail, PageResult } from '@/api/types'
import {
  CLAIM_DESCRIPTION_MAX,
  CLAIM_LOST_PLACE_MAX,
  CLAIM_REASON_MAX,
  PAGE_SIZE_DEFAULT,
  PAGE_SIZE_MAX,
} from '@/constants/config'
import { UserRole } from '@/constants/enums'
import { ErrorCode } from '@/constants/error-code'
import { MESSAGES } from '@/constants/messages'
import { ClaimStatus, ItemStatus, canSubmitClaim } from '@/constants/status'
import { getSession } from '@/utils/session'
import { findMockUserNickname } from './auth.mock'
import { claims, findClaim, findEffectiveClaim, nextClaimId, persistClaims } from './claims.data'
import { findMockItem, setMockItemStatus } from './items.mock'
import { fail, ok, type MockRoute } from './index'

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

/** 只认三个必填字段，其余字段一律忽略（防止前端多传 hiddenFeature 之类的越权字段） */
function readClaimPayload(body: unknown): CreateClaimPayload | null {
  if (typeof body !== 'object' || body === null) return null
  const { lostDate, lostPlace, description } = body as Partial<CreateClaimPayload>
  if (typeof lostDate !== 'string' || typeof lostPlace !== 'string' || typeof description !== 'string') {
    return null
  }
  return { lostDate, lostPlace, description }
}

/** 返回具体原因，空串表示通过；顺序与页面的字段顺序一致 */
function validateClaimPayload(payload: CreateClaimPayload): string {
  const lostDate = payload.lostDate.trim()
  const lostPlace = payload.lostPlace.trim()
  const description = payload.description.trim()

  if (!lostDate) return MESSAGES.CLAIM_LOST_DATE_REQUIRED
  if (!DATE_PATTERN.test(lostDate)) return MESSAGES.CLAIM_LOST_DATE_INVALID
  // 遗失日期不能晚于今天：未来日期一定是填错了，放任会让核验失去意义
  const today = new Date().toISOString().slice(0, 10)
  if (lostDate > today) return MESSAGES.CLAIM_LOST_DATE_INVALID

  if (!lostPlace) return MESSAGES.CLAIM_LOST_PLACE_REQUIRED
  if ([...lostPlace].length > CLAIM_LOST_PLACE_MAX) return MESSAGES.CLAIM_LOST_PLACE_TOO_LONG

  if (!description) return MESSAGES.CLAIM_DESCRIPTION_REQUIRED
  if ([...description].length > CLAIM_DESCRIPTION_MAX) return MESSAGES.CLAIM_DESCRIPTION_TOO_LONG

  return ''
}

/** 列表里带上物品标题与封面，避免前端逐条拉详情 */
function toClaimView(claim: Claim): Claim {
  const item = findMockItem(claim.itemId)
  return {
    ...claim,
    itemTitle: item?.title ?? MESSAGES.MY_CLAIMS_ITEM_GONE,
    itemCoverImageUrl: item?.coverImageUrl ?? null,
  }
}

function submitClaim(ctx: { params: Record<string, string>; body: unknown }) {
  const viewer = getSession()?.user
  if (!viewer) return fail(ErrorCode.UNAUTHORIZED, '请先登录后再申请认领')

  const itemId = Number.parseInt(ctx.params.id ?? '', 10)
  const item = findMockItem(itemId)
  if (!item) return fail(ErrorCode.NOT_FOUND, '该物品不存在或已被发布者关闭')

  // 自我认领：按钮已隐藏，这里再拦一次，直调接口也拦得住
  if (item.publisherId === viewer.id) {
    return fail(ErrorCode.CLAIM_SELF, MESSAGES.CLAIM_SELF_FORBIDDEN)
  }
  if (!canSubmitClaim(item.itemStatus)) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, '该物品当前不接受新的认领申请')
  }
  if (findEffectiveClaim(item.id, viewer.id)) {
    return fail(ErrorCode.CLAIM_DUPLICATED, '你已申请过该物品，请到「我的认领」查看或补充材料')
  }

  const payload = readClaimPayload(ctx.body)
  if (!payload) return fail(ErrorCode.INVALID_PARAM, '请填写遗失日期、遗失地点和未公开特征说明')
  const invalid = validateClaimPayload(payload)
  if (invalid) return fail(ErrorCode.INVALID_PARAM, invalid)

  const created: Claim = {
    id: nextClaimId(),
    itemId: item.id,
    applicantId: viewer.id,
    applicantName: viewer.nickname,
    claimStatus: ClaimStatus.PENDING_VERIFY,
    createdAt: new Date().toISOString(),
    lostDate: payload.lostDate.trim(),
    lostPlace: payload.lostPlace.trim(),
    description: payload.description.trim(),
  }
  claims.unshift(created)
  persistClaims()
  return ok(created, MESSAGES.CLAIM_SUBMITTED)
}

function listMyClaims(ctx: { query: Record<string, string> }) {
  const viewer = getSession()?.user
  if (!viewer) return fail(ErrorCode.UNAUTHORIZED, '请先登录后查看我的认领')

  const mine = claims
    .filter((claim) => claim.applicantId === viewer.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  const page = Math.max(1, Number.parseInt(ctx.query.page ?? '', 10) || 1)
  const size = Math.min(
    Math.max(1, Number.parseInt(ctx.query.size ?? '', 10) || PAGE_SIZE_DEFAULT),
    PAGE_SIZE_MAX,
  )
  const start = (page - 1) * size

  const result: PageResult<Claim> = {
    list: mine.slice(start, start + size).map(toClaimView),
    total: mine.length,
    page,
    size,
  }
  return ok(result)
}

/** PATCH /claims/:id：只在原申请内改材料，不新建申请 */
function supplementClaim(ctx: { params: Record<string, string>; body: unknown }) {
  const viewer = getSession()?.user
  if (!viewer) return fail(ErrorCode.UNAUTHORIZED, '请先登录后再补充材料')

  const claim = findClaim(Number.parseInt(ctx.params.id ?? '', 10))
  if (!claim) return fail(ErrorCode.NOT_FOUND, '该申请不存在')
  if (claim.applicantId !== viewer.id) {
    return fail(ErrorCode.NOT_OWNER, '只有申请人本人可以补充材料')
  }
  if (claim.claimStatus !== ClaimStatus.PENDING_SUPPLEMENT) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, '只有待补充的申请可以补充材料')
  }

  const payload = readClaimPayload(ctx.body)
  if (!payload) return fail(ErrorCode.INVALID_PARAM, '请填写遗失日期、遗失地点和未公开特征说明')
  const invalid = validateClaimPayload(payload)
  if (invalid) return fail(ErrorCode.INVALID_PARAM, invalid)

  claim.lostDate = payload.lostDate.trim()
  claim.lostPlace = payload.lostPlace.trim()
  claim.description = payload.description.trim()
  // 补充后回到待核验，补充原因已处理完，清掉避免列表一直提示
  claim.claimStatus = ClaimStatus.PENDING_VERIFY
  claim.supplementReason = null
  persistClaims()

  return ok(toClaimView(claim), MESSAGES.MY_CLAIMS_SUPPLEMENT_DONE)
}

/* ---------- LF-026 发布者核验 ---------- */

/** 读核验原因：必填、去首尾空格、按码点限长（拒绝/要求补充/申请复核共用） */
function readReason(body: unknown): { reason: string; error?: string } {
  if (typeof body !== 'object' || body === null) {
    return { reason: '', error: MESSAGES.VERIFY_REASON_REQUIRED }
  }
  const { reason } = body as Partial<ClaimReasonPayload>
  const trimmed = typeof reason === 'string' ? reason.trim() : ''
  if (!trimmed) return { reason: '', error: MESSAGES.VERIFY_REASON_REQUIRED }
  if ([...trimmed].length > CLAIM_REASON_MAX) {
    return { reason: '', error: MESSAGES.VERIFY_REASON_TOO_LONG }
  }
  return { reason: trimmed }
}

/**
 * 核验前置：登录 + 申请存在 + 物品存在 + 是该物品发布者（管理员放行）。
 * 返回 `fail` 表示已拦下，调用方原样返回即可。
 */
function prepareVerify(
  claimIdText: string | undefined,
): { fail: ApiResponse<unknown> } | { claim: Claim; item: ItemDetail } {
  const viewer = getSession()?.user
  if (!viewer) return { fail: fail(ErrorCode.UNAUTHORIZED, '请先登录后再核验申请') }

  const claim = findClaim(Number.parseInt(claimIdText ?? '', 10))
  if (!claim) return { fail: fail(ErrorCode.NOT_FOUND, '该申请不存在') }

  const item = findMockItem(claim.itemId)
  if (!item) return { fail: fail(ErrorCode.NOT_FOUND, MESSAGES.VERIFY_ITEM_GONE) }

  const isAdmin = viewer.role === UserRole.ADMIN
  if (item.publisherId !== viewer.id && !isAdmin) {
    return { fail: fail(ErrorCode.NOT_OWNER, MESSAGES.VERIFY_ONLY_PUBLISHER) }
  }
  return { claim, item }
}

/** 发布者看到的申请：带申请人昵称；1002～1004 没有账号，用种子里的名字兜底 */
function toVerifyView(claim: Claim): Claim {
  return {
    ...claim,
    applicantName:
      findMockUserNickname(claim.applicantId) ??
      claim.applicantName ??
      MESSAGES.VERIFY_UNKNOWN_APPLICANT,
  }
}

/** GET /items/:id/claims：仅发布者/管理员，返回该物品全部申请 */
function listItemClaims(ctx: { params: Record<string, string> }) {
  const viewer = getSession()?.user
  if (!viewer) return fail(ErrorCode.UNAUTHORIZED, '请先登录后查看收到的申请')

  const itemId = Number.parseInt(ctx.params.id ?? '', 10)
  const item = findMockItem(itemId)
  if (!item) return fail(ErrorCode.NOT_FOUND, MESSAGES.VERIFY_ITEM_GONE)

  const isAdmin = viewer.role === UserRole.ADMIN
  if (item.publisherId !== viewer.id && !isAdmin) {
    return fail(ErrorCode.NOT_OWNER, MESSAGES.VERIFY_ONLY_PUBLISHER)
  }

  return ok(
    claims
      .filter((claim) => claim.itemId === item.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(toVerifyView),
  )
}

/** POST /claims/:id/request-supplement：待核验 → 待补充，物品须仍为待认领 */
function requestSupplement(ctx: { params: Record<string, string>; body: unknown }) {
  const guard = prepareVerify(ctx.params.id)
  if ('fail' in guard) return guard.fail
  const { claim, item } = guard

  if (!canSubmitClaim(item.itemStatus)) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, MESSAGES.VERIFY_ACTION_LOCKED)
  }
  if (claim.claimStatus !== ClaimStatus.PENDING_VERIFY) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, '只有待核验的申请可以要求补充')
  }

  const { reason, error } = readReason(ctx.body)
  if (error) return fail(ErrorCode.INVALID_PARAM, error)

  claim.claimStatus = ClaimStatus.PENDING_SUPPLEMENT
  claim.supplementReason = reason
  persistClaims()
  return ok(toVerifyView(claim), MESSAGES.VERIFY_SUPPLEMENT_DONE)
}

/** POST /claims/:id/approve：同一事务内把物品推进到 CLAIMING，其余有效申请转暂挂 */
function approveClaim(ctx: { params: Record<string, string> }) {
  const guard = prepareVerify(ctx.params.id)
  if ('fail' in guard) return guard.fail
  const { claim, item } = guard

  // 同时只能选定一人：物品已不处于待认领，说明已经通过过别的申请
  if (!canSubmitClaim(item.itemStatus)) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, MESSAGES.VERIFY_ACTION_LOCKED)
  }
  if (claim.claimStatus !== ClaimStatus.PENDING_VERIFY) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, '只有待核验的申请可以通过')
  }

  claim.claimStatus = ClaimStatus.SELECTED
  setMockItemStatus(item.id, ItemStatus.CLAIMING)

  // 其余「待核验 / 待补充」转暂挂（04-status.md §4：只从这两个状态进 SUSPENDED）
  for (const other of claims) {
    if (other.id === claim.id || other.itemId !== item.id) continue
    if (
      other.claimStatus === ClaimStatus.PENDING_VERIFY ||
      other.claimStatus === ClaimStatus.PENDING_SUPPLEMENT
    ) {
      other.claimStatus = ClaimStatus.SUSPENDED
    }
  }

  persistClaims()
  return ok(toVerifyView(claim), MESSAGES.VERIFY_APPROVED)
}

/** POST /claims/:id/reject：待核验/待补充 → 已拒绝，原因不得含隐藏特征 */
function rejectClaim(ctx: { params: Record<string, string>; body: unknown }) {
  const guard = prepareVerify(ctx.params.id)
  if ('fail' in guard) return guard.fail
  const { claim } = guard

  if (
    claim.claimStatus !== ClaimStatus.PENDING_VERIFY &&
    claim.claimStatus !== ClaimStatus.PENDING_SUPPLEMENT
  ) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, '只有待核验或待补充的申请可以拒绝')
  }

  const { reason, error } = readReason(ctx.body)
  if (error) return fail(ErrorCode.INVALID_PARAM, error)

  claim.claimStatus = ClaimStatus.REJECTED
  claim.rejectReason = reason
  persistClaims()
  return ok(toVerifyView(claim), MESSAGES.VERIFY_REJECTED)
}

/**
 * POST /claims/:id/appeal：申请人把已拒绝的申请送复核。
 * 每份只给一次（appealedAt 非空即拒绝），避免靠反复提交试出隐藏特征。
 */
function appealClaim(ctx: { params: Record<string, string>; body: unknown }) {
  const viewer = getSession()?.user
  if (!viewer) return fail(ErrorCode.UNAUTHORIZED, '请先登录后再申请复核')

  const claim = findClaim(Number.parseInt(ctx.params.id ?? '', 10))
  if (!claim) return fail(ErrorCode.NOT_FOUND, '该申请不存在')
  if (claim.applicantId !== viewer.id) {
    return fail(ErrorCode.NOT_OWNER, '只有申请人本人可以申请复核')
  }
  if (claim.appealedAt) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, MESSAGES.MY_CLAIMS_APPEAL_ONCE)
  }
  if (claim.claimStatus !== ClaimStatus.REJECTED) {
    return fail(ErrorCode.STATUS_NOT_ALLOWED, '只有已拒绝的申请可以申请复核')
  }

  const { reason, error } = readReason(ctx.body)
  if (error) return fail(ErrorCode.INVALID_PARAM, error)

  claim.claimStatus = ClaimStatus.UNDER_REVIEW
  claim.appealedAt = new Date().toISOString()
  claim.appealReason = reason
  persistClaims()
  return ok(claim, MESSAGES.MY_CLAIMS_APPEAL_DONE)
}

export const claimMockRoutes: MockRoute[] = [
  {
    module: 'claims',
    method: 'POST',
    path: '/items/:id/claims',
    description: '提交认领申请：POST /api/v1/items/:id/claims',
    handler: submitClaim,
  },
  {
    module: 'claims',
    method: 'GET',
    path: '/claims/mine',
    description: '我的认领：GET /api/v1/claims/mine（带物品标题，按时间倒序）',
    handler: listMyClaims,
  },
  {
    module: 'claims',
    method: 'PATCH',
    path: '/claims/:id',
    description: '在原申请内补充材料：PATCH /api/v1/claims/:id（仅 PENDING_SUPPLEMENT）',
    handler: supplementClaim,
  },
  {
    module: 'claims',
    method: 'GET',
    path: '/items/:id/claims',
    description: '发布者查看收到的申请：GET /api/v1/items/:id/claims（仅发布者/管理员）',
    handler: listItemClaims,
  },
  {
    module: 'claims',
    method: 'POST',
    path: '/claims/:id/request-supplement',
    description: '要求补充材料：POST /api/v1/claims/:id/request-supplement（PENDING_VERIFY → PENDING_SUPPLEMENT）',
    handler: requestSupplement,
  },
  {
    module: 'claims',
    method: 'POST',
    path: '/claims/:id/approve',
    description: '通过申请：POST /api/v1/claims/:id/approve（同一事务改物品与其他申请）',
    handler: approveClaim,
  },
  {
    module: 'claims',
    method: 'POST',
    path: '/claims/:id/reject',
    description: '拒绝申请：POST /api/v1/claims/:id/reject（原因必填）',
    handler: rejectClaim,
  },
  {
    module: 'claims',
    method: 'POST',
    path: '/claims/:id/appeal',
    description: '申请复核：POST /api/v1/claims/:id/appeal（REJECTED → UNDER_REVIEW，每份一次）',
    handler: appealClaim,
  },
]
