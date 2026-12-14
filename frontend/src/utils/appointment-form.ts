/**
 * 交接预约表单的字段、校验与 payload 组装（LF-027，需求 §5.1.8）
 *
 * 口径：
 * 1. 日期与时间段分开填，提交时拼成 ISO 8601 带 +08:00 偏移的两个时间点（03-api §3.4）；
 * 2. 时间段取整点（配置见 constants/config），两边说法一致，也便于排序；
 * 3. 校验与 mock/后端同一套规则，前端只做提前拦截，不替代服务端。
 *
 * 时间不做 Date 时区换算：接口给的就是 `YYYY-MM-DDTHH:mm:ss+08:00`，
 * 直接截字符串最稳，避免浏览器时区不是东八区时把日期算错一天。
 */
import type { CreateAppointmentPayload } from '@/api/types'
import {
  APPOINTMENT_HOUR_END,
  APPOINTMENT_HOUR_START,
  APPOINTMENT_NOTE_MAX,
  APPOINTMENT_PLACE_MAX,
  COLLEGE_TIMEZONE,
} from '@/constants/config'
import { MESSAGES } from '@/constants/messages'
import { getTodayDate } from '@/utils/time'

/** 预约表单字段：日期、起止时间、地点、备注 */
export interface AppointmentFormFields {
  /** YYYY-MM-DD */
  date: string
  /** HH:mm */
  startTime: string
  /** HH:mm */
  endTime: string
  place: string
  note: string
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

/** 空白表单：默认给明天 14:00–15:00，减少来回点选 */
export function createEmptyAppointmentForm(): AppointmentFormFields {
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  const pad = (value: number) => String(value).padStart(2, '0')
  const date = `${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}`

  return {
    date,
    startTime: '14:00',
    endTime: '15:00',
    place: '',
    note: '',
  }
}

/** 整点选项：08:00 ~ 21:00（含首尾），页面下拉直接用 */
export function appointmentHourOptions(): string[] {
  const options: string[] = []
  for (let hour = APPOINTMENT_HOUR_START; hour <= APPOINTMENT_HOUR_END; hour += 1) {
    options.push(`${String(hour).padStart(2, '0')}:00`)
  }
  return options
}

/** 返回具体原因，空串表示通过；顺序与页面字段顺序一致 */
export function validateAppointmentForm(fields: AppointmentFormFields): string {
  const date = fields.date.trim()
  if (!date) return MESSAGES.APPOINTMENT_DATE_REQUIRED
  if (!DATE_PATTERN.test(date)) return MESSAGES.APPOINTMENT_DATE_REQUIRED
  // 预约是往后约的事，早于今天一定是填错了
  if (date < getTodayDate()) return MESSAGES.APPOINTMENT_DATE_INVALID

  const start = fields.startTime.trim()
  const end = fields.endTime.trim()
  if (!start || !end) return MESSAGES.APPOINTMENT_TIME_REQUIRED
  if (!TIME_PATTERN.test(start) || !TIME_PATTERN.test(end)) {
    return MESSAGES.APPOINTMENT_TIME_REQUIRED
  }
  // HH:mm 定长字符串，字典序即时间序
  if (end <= start) return MESSAGES.APPOINTMENT_TIME_INVALID

  const place = fields.place.trim()
  if (!place) return MESSAGES.APPOINTMENT_PLACE_REQUIRED
  if ([...place].length > APPOINTMENT_PLACE_MAX) return MESSAGES.APPOINTMENT_PLACE_TOO_LONG

  const note = fields.note.trim()
  if ([...note].length > APPOINTMENT_NOTE_MAX) return MESSAGES.APPOINTMENT_NOTE_TOO_LONG

  return ''
}

/** 拼成接口要的两个时间点；偏移固定取东八区，与 06 §3 的展示口径一致 */
export function buildAppointmentPayload(fields: AppointmentFormFields): CreateAppointmentPayload {
  const date = fields.date.trim()
  const start = fields.startTime.trim()
  const end = fields.endTime.trim()
  const note = fields.note.trim()

  return {
    place: fields.place.trim(),
    startAt: `${date}T${start}:00${COLLEGE_TIMEZONE}`,
    endAt: `${date}T${end}:00${COLLEGE_TIMEZONE}`,
    ...(note ? { note } : {}),
  }
}

/** 从接口时间取日期部分：`2026-12-15T14:00:00+08:00` → `2026-12-15` */
export function appointmentDateOf(iso: string): string {
  return iso.slice(0, 10)
}

/** 从接口时间取 HH:mm：`2026-12-15T14:00:00+08:00` → `14:00` */
export function appointmentTimeOf(iso: string): string {
  return iso.slice(11, 16)
}

/** 用现有方案回填改约表单：改时间不改地点时不用重填 */
export function fillFormFromAppointment(appointment: {
  place: string
  startAt: string
  endAt: string
  note?: string | null
}): AppointmentFormFields {
  return {
    date: appointmentDateOf(appointment.startAt),
    startTime: appointmentTimeOf(appointment.startAt),
    endTime: appointmentTimeOf(appointment.endAt),
    place: appointment.place,
    note: appointment.note ?? '',
  }
}
