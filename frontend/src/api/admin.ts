/**
 * 后台管理接口（03-api.md §3.6）
 * 全部走 requireAdmin，服务端二次校验角色；前端路由守卫只是体验层拦截。
 *
 * 两条红线（04-status.md §5、05-security-privacy.md）：
 * 1. 管理员不审批单次认领、不代替发布者做特征核验；
 * 2. 操作记录只增不改，前端只读，不提供任何编辑或删除入口。
 */
import { http } from '@/utils/request'
import type {
  AdminEvidence,
  Claim,
  AdminItemQuery,
  AdminReportQuery,
  HandleReportPayload,
  ItemDetail,
  OperationLog,
  PageResult,
  Report,
} from './types'

/** 待审核与全部物品（含隐藏核验信息） */
export function fetchAdminItems(query: AdminItemQuery = {}): Promise<PageResult<ItemDetail>> {
  return http.get<PageResult<ItemDetail>>('/admin/items', query)
}

/** 审核通过：PENDING_AUDIT → AVAILABLE */
export function approveItem(itemId: number | string): Promise<ItemDetail> {
  return http.post<ItemDetail>(`/admin/items/${itemId}/approve`)
}

/** 退回并给出原因：PENDING_AUDIT → SENT_BACK */
export function sendBackItem(itemId: number | string, reason: string): Promise<ItemDetail> {
  return http.post<ItemDetail>(`/admin/items/${itemId}/send-back`, { reason })
}

/** 下架：→ CLOSED，原因必填 */
export function takedownItem(itemId: number | string, reason: string): Promise<ItemDetail> {
  return http.post<ItemDetail>(`/admin/items/${itemId}/takedown`, { reason })
}

/** 异常关闭：→ CLOSED_ABNORMAL，不得判为已归还 */
export function closeItemAbnormally(itemId: number | string, reason: string): Promise<ItemDetail> {
  return http.post<ItemDetail>(`/admin/items/${itemId}/close-abnormal`, { reason })
}

/** 举报/复核/异常列表 */
export function fetchAdminReports(query: AdminReportQuery = {}): Promise<PageResult<Report>> {
  return http.get<PageResult<Report>>('/admin/reports', query)
}

/** 处理举报：冻结、标记争议、更正结果、限制账号 */
export function handleReport(reportId: number | string, payload: HandleReportPayload): Promise<Report> {
  return http.post<Report>(`/admin/reports/${reportId}/handle`, payload)
}

/** 只复核原拒绝，不替发布者选定认领人。 */
export function reviewClaim(claimId: number, action: 'MAINTAIN_REJECT' | 'REOPEN_VERIFY', reason: string) {
  return http.post<Claim>(`/admin/claims/${claimId}/review`, { action, reason }, { silent: true })
}

export function fetchEvidence(itemId: number): Promise<AdminEvidence> {
  return http.get<AdminEvidence>(`/admin/items/${itemId}`, {}, { silent: true })
}

export function unfreezeItem(itemId: number, reason: string, custodyConfirmed: boolean): Promise<AdminEvidence> {
  return http.post<AdminEvidence>(`/admin/items/${itemId}/unfreeze`, { reason, custodyConfirmed }, { silent: true })
}

/** 操作记录（只读，禁止前端改写历史结论） */
export function fetchItemLogs(itemId: number | string): Promise<OperationLog[]> {
  return http.get<OperationLog[]>(`/admin/items/${itemId}/logs`)
}
