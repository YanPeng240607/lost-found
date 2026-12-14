/**
 * 交接单 mock 数据源（LF-028）
 *
 * 为什么单独一个文件：handovers.mock 要读写交接单，appointments.mock 在接受预约时
 * 也要生成一张交接单；单独放避免两个 mock 互相 import 成环。
 *
 * 存储口径：种子 + localStorage（key 带版本号）。交接码是现场双方共用的短时凭据，
 * 刷新页面就丢会让人以为码没生成成功，所以落盘。
 *
 * 种子只放「未开始」的一张：物品 3 的预约 501 已生效（发布者 1003、寻找者 1001），
 * 登录 2023123457（发布者）点「开始交接」才生成码，再用 2023123456（寻找者）核销，
 * 两个账号即可走通全链路。
 *
 * 状态不由枚举字段表达，按事实推导（04-status.md §10）：
 * 未开始 = startedAt 为空；待核销 = startedAt 有值且 redeemedAt 为空；已核销 = redeemedAt 有值。
 */
import type { Handover } from '@/api/types'

export interface CreateHandoverInput {
  itemId: number
  claimId: number
  appointmentId: number
  publisherId: number
  applicantId: number
}

const SEED_HANDOVERS: readonly Handover[] = [
  {
    id: 601,
    itemId: 3,
    claimId: 402,
    appointmentId: 501,
    publisherId: 1003,
    applicantId: 1001,
    startedAt: null,
    redeemedAt: null,
    createdAt: '2026-12-14T09:00:00+08:00',
  },
]

/** 结构变化时换 key，旧数据自然失效 */
const HANDOVERS_STORAGE_KEY = 'lf.mock.handovers.v1'

function isHandoverRecord(value: unknown): value is Handover {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Partial<Handover>
  return (
    typeof record.id === 'number' &&
    typeof record.itemId === 'number' &&
    typeof record.claimId === 'number' &&
    typeof record.appointmentId === 'number' &&
    typeof record.publisherId === 'number' &&
    typeof record.applicantId === 'number' &&
    typeof record.createdAt === 'string' &&
    (record.code === undefined || typeof record.code === 'string') &&
    (record.codeExpiresAt === undefined || typeof record.codeExpiresAt === 'string') &&
    (record.codeAttemptsLeft === undefined || typeof record.codeAttemptsLeft === 'number') &&
    (record.disputedAt === undefined || record.disputedAt === null || typeof record.disputedAt === 'string') &&
    (record.redeemedAt === undefined || record.redeemedAt === null || typeof record.redeemedAt === 'string')
  )
}

function loadHandovers(): Handover[] {
  try {
    const raw = window.localStorage.getItem(HANDOVERS_STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    if (Array.isArray(parsed)) {
      return parsed.filter(isHandoverRecord).map((record) => ({ ...record }))
    }
  } catch {
    // 存储被禁用或内容损坏：回到种子，不阻塞页面
  }
  return SEED_HANDOVERS.map((record) => ({ ...record }))
}

export const handovers: Handover[] = loadHandovers()

/** 自增 id：取现有最大值 +1，起点 700，刷新后不会发出重复 id */
let nextId = Math.max(700, ...handovers.map((record) => record.id)) + 1

export function nextHandoverId(): number {
  return nextId++
}

/** 写操作后落盘；写不进去只影响刷新后能否看到，当次会话不受影响 */
export function persistHandovers(): void {
  try {
    window.localStorage.setItem(HANDOVERS_STORAGE_KEY, JSON.stringify(handovers))
  } catch {
    // 忽略配额满或被禁用
  }
}

export function findHandover(id: number): Handover | undefined {
  return handovers.find((record) => record.id === id)
}

export function findHandoverByItem(itemId: number): Handover | undefined {
  // 一物品同时只有一张有效交接单：已核销的也保留，历史可查
  return handovers.find((record) => record.itemId === itemId)
}

export function findHandoverByAppointment(appointmentId: number): Handover | undefined {
  return handovers.find((record) => record.appointmentId === appointmentId)
}

export function createHandover(input: CreateHandoverInput): Handover {
  const created: Handover = {
    id: nextHandoverId(),
    itemId: input.itemId,
    claimId: input.claimId,
    appointmentId: input.appointmentId,
    publisherId: input.publisherId,
    applicantId: input.applicantId,
    startedAt: null,
    redeemedAt: null,
    createdAt: new Date().toISOString(),
  }
  handovers.unshift(created)
  persistHandovers()
  return created
}

/**
 * 作废未核销的交接单：预约被取消、或寻找者放弃认领后，这张单不该还留着可用的码。
 * 已核销的是完成记录，不动。
 */
export function voidHandoverByItem(itemId: number): boolean {
  const index = handovers.findIndex((record) => record.itemId === itemId && !record.redeemedAt)
  if (index < 0) return false
  handovers.splice(index, 1)
  persistHandovers()
  return true
}

/**
 * 标记争议（03-api §3.5 `disputedAt`）：一方提交交接异常后调用。
 *
 * 只置时间戳，不改物品与申请状态——「可能已交出」时不得自动恢复待认领（04-status §5 红线）。
 * 已核销的单不标：核销是终态事实，事后争议只能走举报与管理员更正。
 */
export function markHandoverDisputed(id: number): Handover | undefined {
  const record = findHandover(id)
  if (!record || record.redeemedAt) return undefined
  record.disputedAt = new Date().toISOString()
  persistHandovers()
  return record
}

/**
 * 解除争议冻结：管理员处理完交接异常后调用（03-api §3.6 `UNFREEZE_HANDOVER`）。
 *
 * 只清 `disputedAt`，物品状态与交接码一律不变——解冻的含义是「允许双方继续核销或换码」，
 * 不等于判定谁对谁错。已核销的单本来就是终态，不需要解冻。
 */
export function unmarkHandoverDisputed(id: number): Handover | undefined {
  const record = findHandover(id)
  if (!record || record.redeemedAt) return undefined
  record.disputedAt = null
  persistHandovers()
  return record
}
