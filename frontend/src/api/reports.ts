/**
 * 举报/异常/复核接口（03-api.md §3.6）
 */
import { http } from '@/utils/request'
import type { CreateReportPayload, Report } from './types'

/** 提交交接异常、虚假发布投诉、认领复核申请，说明与类型必填 */
export function submitReport(payload: CreateReportPayload): Promise<Report> {
  return http.post<Report>('/reports', payload)
}
