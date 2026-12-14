/**
 * 操作记录 mock 数据源（LF-050，04-status.md §7）
 *
 * 口径：状态每变更一次追加一条（from_status / to_status / operator_id / reason / created_at），
 * **只增不改**——这里只提供 append 与读取，没有任何 update / delete 函数，
 * 后台页面也不给编辑入口（05-security-privacy.md「操作记录不可删」）。
 *
 * 存储口径：种子 + localStorage（key 带版本号）。记录是管理员复盘争议的依据，
 * 刷新就丢会让后台看起来像「什么都没发生过」，所以落盘。
 *
 * 为什么不 import items.mock：会形成 items → admin.data（记日志）→ items 的环。
 * 创建记录的种子回填放在 admin.mock 里做，那里本来就依赖 items。
 */
import type { OperationLog } from '@/api/types'
import type { ItemStatus } from '@/constants/status'

const LOGS_STORAGE_KEY = 'lf.mock.operation-logs.v1'

function isLogRecord(value: unknown): value is OperationLog {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Partial<OperationLog>
  return (
    typeof record.id === 'number' &&
    typeof record.itemId === 'number' &&
    (record.fromStatus === null || typeof record.fromStatus === 'string') &&
    typeof record.toStatus === 'string' &&
    typeof record.operatorId === 'number' &&
    typeof record.reason === 'string' &&
    typeof record.createdAt === 'string'
  )
}

function loadLogs(): OperationLog[] {
  try {
    const raw = window.localStorage.getItem(LOGS_STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    if (Array.isArray(parsed)) {
      return parsed.filter(isLogRecord).map((record) => ({ ...record }))
    }
  } catch {
    // 存储被禁用或内容损坏：从空开始，不阻塞后台
  }
  return []
}

export const operationLogs: OperationLog[] = loadLogs()

/** 自增 id：取现有最大值 +1，起点 900，刷新后不会发出重复 id */
let nextId = Math.max(900, ...operationLogs.map((record) => record.id)) + 1

export function nextOperationLogId(): number {
  return nextId++
}

/** 写操作后落盘；写不进去只影响刷新后能否复原，当次会话不受影响 */
export function persistOperationLogs(): void {
  try {
    window.localStorage.setItem(LOGS_STORAGE_KEY, JSON.stringify(operationLogs))
  } catch {
    // 忽略配额满或被禁用
  }
}

export interface AppendLogInput {
  itemId: number
  /** 创建记录传 null：物品没有任何前态 */
  fromStatus: ItemStatus | null
  toStatus: ItemStatus
  operatorId: number
  operatorName?: string
  reason: string
}

/** 追加一条记录。没有修改/删除入口，这是本模块唯一的写口 */
export function appendOperationLog(input: AppendLogInput): OperationLog {
  const record: OperationLog = {
    id: nextOperationLogId(),
    itemId: input.itemId,
    fromStatus: input.fromStatus,
    toStatus: input.toStatus,
    operatorId: input.operatorId,
    ...(input.operatorName ? { operatorName: input.operatorName } : {}),
    reason: input.reason,
    createdAt: new Date().toISOString(),
  }
  operationLogs.push(record)
  persistOperationLogs()
  return record
}

/** 某物品的全部记录，按时间正序（先发生的在上，读起来像流水账） */
export function listItemLogs(itemId: number): OperationLog[] {
  return operationLogs
    .filter((record) => record.itemId === itemId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id)
}

/** 是否已有记录：admin.mock 用它判断要不要补创建记录，避免每次刷新都重复回填 */
export function hasOperationLogs(): boolean {
  return operationLogs.length > 0
}
