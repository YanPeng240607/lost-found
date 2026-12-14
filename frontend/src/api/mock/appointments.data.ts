/**
 * 交接预约 mock 数据源（LF-027）
 *
 * 为什么单独一个文件：appointments.mock 要读写同一批预约，claims.mock 与
 * items.mock 不需要反向依赖它，单独放避免互相 import 成环。
 *
 * 存储口径：种子 + localStorage（key 带版本号）。预约是双方会反复回来看的东西，
 * 刷新就没了会让人以为方案没提交成功，所以落盘。
 *
 * 种子覆盖两种视角：
 * - 物品 3（发布者 1003，认领人 1001）已有一份「已生效」+ 一份「已失效」的历史，
 *   登录学号 2023123456 即可验证接受方视角的改约与取消；
 * - 物品 17（发布者 1002，认领人 1003）留一份「待回复」，用于验证只有非提出者能接受。
 *
 * 时间地点只对双方与管理员可见（《规格》§5.1.8 第 7 条），大厅接口不返回这些字段。
 */
import type { Appointment } from '@/api/types'
import { AppointmentStatus } from '@/constants/status'

const SEED_APPOINTMENTS: readonly Appointment[] = [
  {
    id: 501,
    itemId: 3,
    claimId: 402,
    publisherId: 1003,
    applicantId: 1001,
    proposerId: 1003,
    place: '图书馆一楼大厅借还机旁',
    startAt: '2026-12-15T14:00:00+08:00',
    endAt: '2026-12-15T15:00:00+08:00',
    note: '我会提前五分钟到，带一个布袋方便你装杯子',
    appointmentStatus: AppointmentStatus.CONFIRMED,
    handoverId: 601,
    createdAt: '2026-12-13T20:10:00+08:00',
  },
  {
    id: 502,
    itemId: 3,
    claimId: 402,
    publisherId: 1003,
    applicantId: 1001,
    proposerId: 1003,
    place: '一食堂门口',
    startAt: '2026-12-14T10:00:00+08:00',
    endAt: '2026-12-14T11:00:00+08:00',
    note: '',
    appointmentStatus: AppointmentStatus.SUPERSEDED,
    createdAt: '2026-12-12T18:30:00+08:00',
    cancelReason: '对方提出改约，原方案自动失效',
  },
  {
    id: 503,
    itemId: 17,
    claimId: 408,
    publisherId: 1002,
    applicantId: 1003,
    proposerId: 1002,
    place: '西球场入口',
    startAt: '2026-12-16T09:00:00+08:00',
    endAt: '2026-12-16T10:00:00+08:00',
    note: '护腕我用袋子装好带来',
    appointmentStatus: AppointmentStatus.PENDING_REPLY,
    createdAt: '2026-12-13T09:20:00+08:00',
  },
]

/** 结构变化时换 key，旧数据自然失效 */
const APPOINTMENTS_STORAGE_KEY = 'lf.mock.appointments.v1'

function isAppointmentRecord(value: unknown): value is Appointment {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Partial<Appointment>
  return (
    typeof record.id === 'number' &&
    typeof record.itemId === 'number' &&
    typeof record.claimId === 'number' &&
    typeof record.publisherId === 'number' &&
    typeof record.applicantId === 'number' &&
    typeof record.proposerId === 'number' &&
    typeof record.place === 'string' &&
    typeof record.startAt === 'string' &&
    typeof record.endAt === 'string' &&
    typeof record.appointmentStatus === 'string' &&
    typeof record.createdAt === 'string'
  )
}

function loadAppointments(): Appointment[] {
  try {
    const raw = window.localStorage.getItem(APPOINTMENTS_STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    if (Array.isArray(parsed)) {
      return parsed.filter(isAppointmentRecord).map((record) => ({ ...record }))
    }
  } catch {
    // 存储被禁用或内容损坏：回到种子，不阻塞页面
  }
  return SEED_APPOINTMENTS.map((record) => ({ ...record }))
}

export const appointments: Appointment[] = loadAppointments()

/** 自增 id：取现有最大值 +1，起点 600，刷新后不会发出重复 id */
let nextId = Math.max(600, ...appointments.map((record) => record.id)) + 1

export function nextAppointmentId(): number {
  return nextId++
}

/** 写操作后落盘；写不进去只影响刷新后能否看到，当次会话不受影响 */
export function persistAppointments(): void {
  try {
    window.localStorage.setItem(APPOINTMENTS_STORAGE_KEY, JSON.stringify(appointments))
  } catch {
    // 忽略配额满或被禁用
  }
}

export function findAppointment(id: number): Appointment | undefined {
  return appointments.find((record) => record.id === id)
}

/** 某物品上唯一一份待回复方案：同一物品同时只保留一份（《规格》§5.1.8 第 3 条） */
export function findPendingAppointment(itemId: number): Appointment | undefined {
  return appointments.find(
    (record) =>
      record.itemId === itemId && record.appointmentStatus === AppointmentStatus.PENDING_REPLY,
  )
}

/** 某物品上当前生效的预约：物品处于待交接时最多一份 */
export function findConfirmedAppointment(itemId: number): Appointment | undefined {
  return appointments.find(
    (record) =>
      record.itemId === itemId && record.appointmentStatus === AppointmentStatus.CONFIRMED,
  )
}

/** 某物品的全部预约，按创建时间倒序（最新方案在最前） */
export function listItemAppointments(itemId: number): Appointment[] {
  return appointments
    .filter((record) => record.itemId === itemId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/**
 * 作废某物品上所有未结束的预约：认领人放弃、发布者关闭发布时都走这里。
 * 只改状态与原因，不删记录——历史方案要留痕（04-status §8）。
 */
export function voidAppointmentsByItem(itemId: number, reason: string): void {
  for (const record of appointments) {
    if (record.itemId !== itemId) continue
    if (
      record.appointmentStatus === AppointmentStatus.PENDING_REPLY ||
      record.appointmentStatus === AppointmentStatus.CONFIRMED
    ) {
      record.appointmentStatus = AppointmentStatus.CANCELLED
      record.cancelReason = reason
    }
  }
  persistAppointments()
}
