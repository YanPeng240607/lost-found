/**
 * 交接与核销接口（03-api.md §3.5）
 *
 * 核销必须幂等：key 由 utils/idempotency 生成并复用，request 统一写成
 * Idempotency-Key 头；同一 key 重复提交返回首次结果，不产生第二条交接记录。
 */
import { http } from '@/utils/request'
import type { RequestOptions } from '@/utils/request'
import { ErrorCode } from '@/constants/error-code'
import { getOrCreateIdempotencyKey } from '@/utils/idempotency'
import type { Handover, RedeemPayload } from './types'

/** 开始交接，生成一次性交接码（明文只对发布者返回） */
export function startHandover(
  handoverId: number | string,
  options: RequestOptions = {},
): Promise<Handover> {
  return http.post<Handover>(`/handovers/${handoverId}/start`, undefined, options)
}

/** 重新生成交接码，旧码立即失效（尝试次数同时重置） */
export function refreshHandoverCode(
  handoverId: number | string,
  options: RequestOptions = {},
): Promise<Handover> {
  return http.post<Handover>(`/handovers/${handoverId}/code`, undefined, options)
}

/** 查询当前状态与核销结果（页面卡住先查这里） */
export function fetchHandover(
  handoverId: number | string,
  options: RequestOptions = {},
): Promise<Handover> {
  return http.get<Handover>(`/handovers/${handoverId}`, undefined, options)
}

/**
 * 寻找者输入交接码并确认领取。
 *
 * 幂等：key 按「交接单 + 交接码」复用——连点、断网重试、页面卡住后重发
 * 都会带同一个 Idempotency-Key，服务端返回首次结果，不会产生第二条交接记录。
 * 成功**不清除** key：核销是一次性动作，重复提交应拿回首次结果而不是 30005。
 * 发布者重新生成交接码后 code 变化 → scope 变化 → 自动换新 key。
 *
 * 失败码需分别提示，禁止统一成「操作失败」：
 * 30004 码错误/已过期、30005 已核销、30006 存在未决争议、30009 次数用完。
 */
export function redeemHandover(
  payload: RedeemPayload,
  options: RequestOptions = {},
): Promise<Handover> {
  const idempotencyKey = getOrCreateIdempotencyKey(
    `handover:redeem:${payload.handoverId}:${payload.code}`,
  )
  return http.post<Handover>('/handovers/redeem', payload, { ...options, idempotencyKey })
}

/** 交接码失败原因 → 提示文案（页面兜底用；正常路径优先展示服务端 message） */
export const HANDOVER_ERROR_MESSAGE: Partial<Record<number, string>> = {
  [ErrorCode.HANDOVER_CODE_INVALID]: '交接码不正确或已过期，请向发布者确认最新交接码',
  [ErrorCode.HANDOVER_ALREADY_REDEEMED]: '该交接码已完成核销，无需重复操作',
  [ErrorCode.DISPUTE_BLOCKS_RESTORE]: '存在未决争议，当前无法完成交接',
  [ErrorCode.HANDOVER_CODE_LOCKED]: '尝试次数已用完，请联系发布者重新生成交接码',
}
