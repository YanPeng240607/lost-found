/**
 * 举报 / 交接异常 mock 数据源（LF-029，03-api §3.6）
 *
 * 为什么单独一个文件：reports.mock 需要读写同一批举报，items.mock 与 handovers.mock
 * 也可能要查「这件物品是否有未决争议」；放这里避免几个 mock 互相 import 成环。
 *
 * 存储口径：种子 + localStorage（key 带版本号）。举报是管理员后台要看的东西，
 * 刷新就丢会让人以为提交失败，所以落盘。种子留空——预置假举报会干扰后台列表，
 * 也容易被人当成真的争议。
 */
import type { Report } from '@/api/types'

const REPORTS_STORAGE_KEY = 'lf.mock.reports.v1'

function isReportRecord(value: unknown): value is Report {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Partial<Report>
  return (
    typeof record.id === 'number' &&
    typeof record.reportType === 'string' &&
    typeof record.description === 'string' &&
    typeof record.createdAt === 'string' &&
    typeof record.handled === 'boolean'
  )
}

function loadReports(): Report[] {
  try {
    const raw = window.localStorage.getItem(REPORTS_STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    if (Array.isArray(parsed)) {
      return parsed.filter(isReportRecord).map((record) => ({ ...record }))
    }
  } catch {
    // 存储被禁用或内容损坏：当作没有举报，不阻塞页面
  }
  return []
}

export const reports: Report[] = loadReports()

/** 自增 id：取现有最大值 +1，起点 800，刷新后不会发出重复 id */
let nextId = Math.max(800, ...reports.map((record) => record.id)) + 1

export function nextReportId(): number {
  return nextId++
}

/** 写操作后落盘；写不进去只影响刷新后能否看到，当次会话不受影响 */
export function persistReports(): void {
  try {
    window.localStorage.setItem(REPORTS_STORAGE_KEY, JSON.stringify(reports))
  } catch {
    // 忽略配额满或被禁用
  }
}

export function findReport(id: number): Report | undefined {
  return reports.find((record) => record.id === id)
}

/** 某物品上是否存在未决举报：用于「不得自动恢复待认领」的前置判断 */
export function hasOpenReportOfItem(itemId: number): boolean {
  return reports.some((record) => record.itemId === itemId && !record.handled)
}

/** 某张交接单上是否存在未决异常：争议冻结的口径与 handovers.disputedAt 互为印证 */
export function hasOpenReportOfHandover(handoverId: number): boolean {
  return reports.some((record) => record.handoverId === handoverId && !record.handled)
}

/**
 * 同一人对同一对象重复提交同类举报：返回已有那条。
 * 判重只看「未处理」，管理员处理完之后允许再报一次。
 */
export function findDuplicatedReport(input: {
  reporterId: number
  reportType: string
  itemId?: number
  handoverId?: number
}): Report | undefined {
  return reports.find(
    (record) =>
      !record.handled &&
      record.reporterId === input.reporterId &&
      record.reportType === input.reportType &&
      (input.handoverId !== undefined ? record.handoverId === input.handoverId : true) &&
      (input.itemId !== undefined ? record.itemId === input.itemId : true),
  )
}
