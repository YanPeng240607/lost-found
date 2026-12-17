/**
 * 举报/异常/复核接口（03-api.md §3.6）
 *
 * 一个入口覆盖三种诉求，`reportType` 区分：
 * - `HANDOVER_ABNORMAL`：必须带 `handoverId` 与 `abnormalReason`，提交后该交接单冻结；
 * - `FAKE_PUBLISH` / `MALICIOUS_DELAY`：必须带 `itemId`，不能举报自己的发布；
 * - `CLAIM_APPEAL`：不从这里提，走原申请内的 `/claims/:id/appeal`（每份申请只给一次）。
 *
 * 举报只记录并转管理员核查，**不改物品状态**：不伪造成功、不自行开放认领。
 */
import { http } from '@/utils/request'
import type { RequestOptions } from '@/utils/request'
import type { CreateReportPayload, Report } from './types'

export function addStatement(reportId: number, description: string) {
  return http.post<{ reportId: number; submittedAt: string }>(
    `/reports/${reportId}/statement`, { description }, { silent: true },
  )
}

/** 提交交接异常、虚假发布投诉、恶意拖延举报，说明与类型必填 */
export function submitReport(
  payload: CreateReportPayload,
  options: RequestOptions = {},
): Promise<Report> {
  return http.post<Report>('/reports', payload, options)
}
