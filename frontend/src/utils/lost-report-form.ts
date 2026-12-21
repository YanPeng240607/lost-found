/**
 * 寻物提醒（订阅）表单口径（LF-080）
 *
 * 关键词分隔符与后端 `match-keywords.splitKeywords` 对齐；提交时把原始文本交给后端拆分，
 * 回显时再把后端空格拼接的关键词拆回输入框。校验前端先拦一次，规则由服务端兜底。
 */
import type { LostReport, LostReportPayload } from '@/api/types'
import {
  LOST_REPORT_KEYWORD_MAX_COUNT,
  LOST_REPORT_KEYWORD_MAX_LENGTH,
} from '@/constants/config'
import { MESSAGES } from '@/constants/messages'
import { getTodayDate } from '@/utils/time'

/** 表单字段集合（与后端入参对应，关键词以文本态留在表单里） */
export interface LostReportFormValues {
  category: string
  locationCode: string
  keywordsText: string
  lostDate: string
}

const KEYWORD_SPLIT_RE = /[\s,，、;；。.！!？?:：/\\|()[\]【】\p{Quotation_Mark}]+/u

/** 拆分关键词（去重、去空），口径同后端 */
export function splitKeywords(text: string): string[] {
  const tokens = text
    .trim()
    .split(KEYWORD_SPLIT_RE)
    .map((token) => token.trim())
    .filter(Boolean)
  return [...new Set(tokens)]
}

export function createEmptyReportForm(): LostReportFormValues {
  return { category: '', locationCode: '', keywordsText: '', lostDate: '' }
}

/** 后端订阅回显到表单：关键词按空格拆分，用顿号拼回输入框 */
export function reportToForm(report: LostReport): LostReportFormValues {
  const keywords = report.keywords ? splitKeywords(report.keywords) : []
  return {
    category: report.category ?? '',
    locationCode: report.locationCode ?? '',
    keywordsText: keywords.join('、'),
    lostDate: report.lostDate ?? '',
  }
}

/** 校验表单，返回第一条失败原因；通过返回 null */
export function validateReportForm(values: LostReportFormValues): string | null {
  const category = values.category.trim()
  const keywords = splitKeywords(values.keywordsText)

  if (!category && keywords.length === 0) return MESSAGES.LOST_REPORT_CATEGORY_OR_KEYWORD_REQUIRED

  if (keywords.length > LOST_REPORT_KEYWORD_MAX_COUNT) {
    return MESSAGES.LOST_REPORT_KEYWORD_COUNT_LIMIT
  }
  const tooLong = keywords.find((token) => [...token].length > LOST_REPORT_KEYWORD_MAX_LENGTH)
  if (tooLong) return MESSAGES.LOST_REPORT_KEYWORD_LENGTH_LIMIT

  if (values.lostDate && values.lostDate > getTodayDate()) {
    return MESSAGES.LOST_REPORT_LOST_DATE_INVALID
  }
  return null
}

/** 组装提交体：空分类/地点/日期传 null，关键词交后端拆分 */
export function toReportPayload(values: LostReportFormValues): LostReportPayload {
  const keywords = splitKeywords(values.keywordsText)
  return {
    category: values.category.trim() || null,
    locationCode: values.locationCode || null,
    keywords: keywords.length ? keywords.join(' ') : null,
    lostDate: values.lostDate || null,
  }
}
