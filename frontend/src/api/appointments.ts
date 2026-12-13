/**
 * 预约接口（03-api.md §3.4）
 * 同一物品同时只允许 1 条待回复方案；超时只让提案失效，不取消认领、不改物品状态。
 */
import { http } from '@/utils/request'
import type { Appointment, ClaimReasonPayload, CreateAppointmentPayload } from './types'

/** 发布者提出预约方案 */
export function createAppointment(
  itemId: number | string,
  payload: CreateAppointmentPayload,
): Promise<Appointment> {
  return http.post<Appointment>(`/items/${itemId}/appointments`, payload)
}

/** 查看当前方案与历史（仅双方与管理员） */
export function fetchAppointments(itemId: number | string): Promise<Appointment[]> {
  return http.get<Appointment[]>(`/items/${itemId}/appointments`)
}

/** 接受预约，预约生效，物品进入 PENDING_HANDOVER */
export function acceptAppointment(appointmentId: number | string): Promise<Appointment> {
  return http.post<Appointment>(`/appointments/${appointmentId}/accept`)
}

/** 改约：提交新方案，原待回复方案置为失效 */
export function rescheduleAppointment(
  appointmentId: number | string,
  payload: CreateAppointmentPayload,
): Promise<Appointment> {
  return http.post<Appointment>(`/appointments/${appointmentId}/reschedule`, payload)
}

/** 取消已确认预约，须通知对方 */
export function cancelAppointment(
  appointmentId: number | string,
  payload: ClaimReasonPayload,
): Promise<Appointment> {
  return http.post<Appointment>(`/appointments/${appointmentId}/cancel`, payload)
}

/** 寻找者放弃本次认领 */
export function abandonAppointment(
  appointmentId: number | string,
  payload: ClaimReasonPayload,
): Promise<Appointment> {
  return http.post<Appointment>(`/appointments/${appointmentId}/abandon`, payload)
}
