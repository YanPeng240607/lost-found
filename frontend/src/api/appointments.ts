/**
 * 预约接口（03-api.md §3.4）
 * 同一物品同时只允许 1 条待回复方案；超时只让提案失效，不取消认领、不改物品状态。
 *
 * 每个接口都留 `options`：页面里多处并发请求，需要 `silent` 关掉统一报错提示，
 * 自己把原因显示在表单下方（与 claims.ts 一致）。
 */
import { http } from '@/utils/request'
import type { RequestOptions } from '@/utils/request'
import type { Appointment, ClaimReasonPayload, CreateAppointmentPayload } from './types'

/** 发布者提出预约方案 */
export function createAppointment(
  itemId: number | string,
  payload: CreateAppointmentPayload,
  options: RequestOptions = {},
): Promise<Appointment> {
  return http.post<Appointment>(`/items/${itemId}/appointments`, payload, options)
}

/** 查看当前方案与历史（仅双方与管理员） */
export function fetchAppointments(
  itemId: number | string,
  options: RequestOptions = {},
): Promise<Appointment[]> {
  return http.get<Appointment[]>(`/items/${itemId}/appointments`, undefined, options)
}

/** 接受预约，预约生效，物品进入 PENDING_HANDOVER */
export function acceptAppointment(
  appointmentId: number | string,
  options: RequestOptions = {},
): Promise<Appointment> {
  return http.post<Appointment>(`/appointments/${appointmentId}/accept`, undefined, options)
}

/** 改约：提交新方案，原待回复方案置为失效 */
export function rescheduleAppointment(
  appointmentId: number | string,
  payload: CreateAppointmentPayload,
  options: RequestOptions = {},
): Promise<Appointment> {
  return http.post<Appointment>(`/appointments/${appointmentId}/reschedule`, payload, options)
}

/** 取消已确认预约，须通知对方 */
export function cancelAppointment(
  appointmentId: number | string,
  payload: ClaimReasonPayload,
  options: RequestOptions = {},
): Promise<Appointment> {
  return http.post<Appointment>(`/appointments/${appointmentId}/cancel`, payload, options)
}

/** 寻找者放弃本次认领 */
export function abandonAppointment(
  appointmentId: number | string,
  payload: ClaimReasonPayload,
  options: RequestOptions = {},
): Promise<Appointment> {
  return http.post<Appointment>(`/appointments/${appointmentId}/abandon`, payload, options)
}
