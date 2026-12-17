/**
 * 认领申请接口（03-api.md §3.3）
 * 通过/拒绝/要求补充都必须带原因，前端只负责传参，规则由服务层兜底。
 */
import { http } from '@/utils/request'
import type { RequestOptions } from '@/utils/request'
import type { Claim, ClaimReasonPayload, CreateClaimPayload, PageResult } from './types'

/** 取消已选定申请。还没有预约时，寻找者也能从原申请放弃。 */
export function cancelClaim(
  claimId: number,
  payload: { reason: string; custodyConfirmed?: boolean },
  options: RequestOptions = {},
): Promise<Claim> {
  return http.post<Claim>(`/claims/${claimId}/cancel`, payload, options)
}

/** 提交认领申请：非发布者 + 物品 AVAILABLE + 无有效申请 */
export function submitClaim(
  itemId: number | string,
  payload: CreateClaimPayload,
  options: RequestOptions = {},
): Promise<Claim> {
  return http.post<Claim>(`/items/${itemId}/claims`, payload, options)
}

/** 发布者查看某物品收到的申请 */
export function fetchItemClaims(
  itemId: number | string,
  options: RequestOptions = {},
): Promise<Claim[]> {
  return http.get<Claim[]>(`/items/${itemId}/claims`, undefined, options)
}

/** 我的申请 */
export function fetchMyClaims(
  query: { page?: number; size?: number } = {},
  options: RequestOptions = {},
): Promise<PageResult<Claim>> {
  return http.get<PageResult<Claim>>('/claims/mine', query, options)
}

/** 在原申请内补充材料（不新建申请） */
export function supplementClaim(
  claimId: number | string,
  payload: CreateClaimPayload,
  options: RequestOptions = {},
): Promise<Claim> {
  return http.patch<Claim>(`/claims/${claimId}`, payload, options)
}

/** 要求补充材料 */
export function requestClaimSupplement(
  claimId: number | string,
  payload: ClaimReasonPayload,
  options: RequestOptions = {},
): Promise<Claim> {
  return http.post<Claim>(`/claims/${claimId}/request-supplement`, payload, options)
}

/** 通过申请：事务内同时改物品与其他申请状态 */
export function approveClaim(claimId: number | string, options: RequestOptions = {}): Promise<Claim> {
  return http.post<Claim>(`/claims/${claimId}/approve`, undefined, options)
}

/** 拒绝，原因不得包含隐藏核验信息 */
export function rejectClaim(
  claimId: number | string,
  payload: ClaimReasonPayload,
  options: RequestOptions = {},
): Promise<Claim> {
  return http.post<Claim>(`/claims/${claimId}/reject`, payload, options)
}

/** 申请复核：每份被拒申请只给一次机会 */
export function appealClaim(
  claimId: number | string,
  payload: ClaimReasonPayload,
  options: RequestOptions = {},
): Promise<Claim> {
  return http.post<Claim>(`/claims/${claimId}/appeal`, payload, options)
}
