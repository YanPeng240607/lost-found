/**
 * 时间格式化工具（02-naming §2 工具清单 / 03-api §5）
 *
 * 规则（勿自行改写）：
 * 1. 入参出参一律 ISO 8601 带偏移；数据库存 UTC（前端不碰 DB）。
 * 2. 展示层默认按**浏览器本地时区**格式化；需要固定校准时区时显式改 options。
 * 3. 日期型字段（拾得日期 pickupDate）是 `YYYY-MM-DD`，只做校验/透传，**不参与时区换算**。
 * 4. 所有函数对非法输入返回空串或 false，不抛异常，避免一个坏时间戳把整页打崩。
 */
import { COLLEGE_TIMEZONE } from '@/constants/config'

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const OFFSET_PATTERN = /^([+-])(\d{2}):(\d{2})$/

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

function toDate(value: string | number | Date): Date | null {
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

/** 把 `+08:00` 这类固定偏移换算成分钟数；非法值按 0 处理 */
function parseOffsetMinutes(offset: string): number {
  const matched = OFFSET_PATTERN.exec(offset)
  if (!matched) return 0
  const sign = matched[1] === '-' ? -1 : 1
  return sign * (Number(matched[2]) * 60 + Number(matched[3]))
}

export interface FormatOptions {
  /** 是否显示秒，默认 false（列表/详情统一到分钟） */
  withSeconds?: boolean
}

/** 按浏览器本地时区格式化为 `YYYY-MM-DD HH:mm` */
export function formatDateTime(value: string | number | Date, options: FormatOptions = {}): string {
  const date = toDate(value)
  if (!date) return ''

  const day = `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
  const time = `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
  return options.withSeconds ? `${day} ${time}:${pad2(date.getSeconds())}` : `${day} ${time}`
}

/**
 * 按学院固定时区（COLLEGE_TIMEZONE，默认 +08:00）格式化，
 * 用于「不论学生电脑设成哪个时区，都按学校时间展示」的场景。
 */
export function formatDateTimeInCollegeTime(
  value: string | number | Date,
  options: FormatOptions = {},
): string {
  const date = toDate(value)
  if (!date) return ''

  const shifted = new Date(date.getTime() + parseOffsetMinutes(COLLEGE_TIMEZONE) * 60 * 1000)
  const day = `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`
  const time = `${pad2(shifted.getUTCHours())}:${pad2(shifted.getUTCMinutes())}`
  return options.withSeconds ? `${day} ${time}:${pad2(shifted.getUTCSeconds())}` : `${day} ${time}`
}

/**
 * 日期型字段格式化：`YYYY-MM-DD` 原样返回，不做任何时区换算。
 * 传入 ISO 时间戳时只截取日期部分（用于展示 "2026-12-01" 这类字段）。
 */
export function formatDate(value: string): string {
  const text = value.trim()
  if (DATE_ONLY_PATTERN.test(text)) return text
  const matched = /^(\d{4}-\d{2}-\d{2})T/.exec(text)
  return matched ? matched[1] : ''
}

/** 今天的 `YYYY-MM-DD`（本地时区），用于日期选择器上限/默认值 */
export function getTodayDate(): string {
  const now = new Date()
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`
}

/** 预约时间段展示：同日只显示一次日期，跨日全量显示 */
export function formatDateTimeRange(
  startAt: string,
  endAt: string,
  options: FormatOptions = {},
): string {
  const start = formatDateTime(startAt, options)
  const end = formatDateTime(endAt, options)
  if (!start || !end) return start || end

  const sameDay = start.slice(0, 10) === end.slice(0, 10)
  return sameDay ? `${start}–${end.slice(11)}` : `${start}–${end}`
}

/** 是否已过期（交接码、待回复方案等）；非法时间按「已过期」处理，宁可不放行 */
export function isExpired(value: string, now: number = Date.now()): boolean {
  const date = toDate(value)
  if (!date) return true
  return date.getTime() <= now
}

/** 距离目标时间还有多少分钟（负数表示已过），用于「建议 24 小时内回复」这类提示 */
export function minutesUntil(value: string, now: number = Date.now()): number {
  const date = toDate(value)
  if (!date) return 0
  return Math.round((date.getTime() - now) / 60_000)
}

/** 时间区间是否合法：两边都能解析且结束晚于开始 */
export function isValidTimeRange(startAt: string, endAt: string): boolean {
  const start = toDate(startAt)
  const end = toDate(endAt)
  if (!start || !end) return false
  return end.getTime() > start.getTime()
}

/** 日期型字段是否合法（`YYYY-MM-DD` 且真实存在，排除 2026-02-30 这类） */
export function isValidDateOnly(value: string): boolean {
  if (!DATE_ONLY_PATTERN.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
}
