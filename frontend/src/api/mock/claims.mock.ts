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
import type { Claim, CreateClaimPayload, PageResult } from '@/api/types'
import {
  CLAIM_DESCRIPTION_MAX,
  CLAIM_LOST_PLACE_MAX,
  PAGE_SIZE_DEFAULT,
  PAGE_SIZE_MAX,
} from '@/constants/config'
import { ErrorCode } from '@/constants/error-code'
import { MESSAGES } from '@/constants/messages'
import { ClaimStatus, canSubmitClaim } from '@/constants/status'
import { getSession } from '@/utils/session'
import { claims, findClaim, findEffectiveClaim, nextClaimId, persistClaims } from './claims.data'
import { findMockItem } from './items.mock'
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
]
