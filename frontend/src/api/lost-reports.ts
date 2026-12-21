/**
 * 寻物提醒（订阅）接口（03-api.md §3.7）
 *
 * 仅本人可查/改/关/重启；越权与有效订阅上限由服务端兜底，前端只传参与展示可读原因。
 * 路由：GET/POST `/lost-reports`，GET/PATCH `/lost-reports/:id`，
 * POST `/lost-reports/:id/close`、POST `/lost-reports/:id/reopen`。
 */
import { http } from '@/utils/request'
import type { RequestOptions } from '@/utils/request'
import type { LostReport, LostReportPayload, LostReportQuery, PageResult } from './types'

/** 我的订阅列表（可按状态筛） */
export function fetchLostReports(
  query: LostReportQuery = {},
  options: RequestOptions = {},
): Promise<PageResult<LostReport>> {
  return http.get<PageResult<LostReport>>('/lost-reports', query, options)
}

/** 订阅详情（仅本人） */
export function fetchLostReport(
  id: number | string,
  options: RequestOptions = {},
): Promise<LostReport> {
  return http.get<LostReport>(`/lost-reports/${id}`, undefined, options)
}

/** 新建订阅；分类与关键词至少一项 */
export function createLostReport(
  payload: LostReportPayload,
  options: RequestOptions = {},
): Promise<LostReport> {
  return http.post<LostReport>('/lost-reports', payload, options)
}

/** 编辑订阅（仅 ACTIVE 可改） */
export function updateLostReport(
  id: number | string,
  payload: LostReportPayload,
  options: RequestOptions = {},
): Promise<LostReport> {
  return http.patch<LostReport>(`/lost-reports/${id}`, payload, options)
}

/** 关闭订阅（CLOSED，不再参与匹配） */
export function closeLostReport(
  id: number | string,
  options: RequestOptions = {},
): Promise<LostReport> {
  return http.post<LostReport>(`/lost-reports/${id}/close`, undefined, options)
}

/** 重新开启（ACTIVE，受有效订阅上限约束） */
export function reopenLostReport(
  id: number | string,
  options: RequestOptions = {},
): Promise<LostReport> {
  return http.post<LostReport>(`/lost-reports/${id}/reopen`, undefined, options)
}
