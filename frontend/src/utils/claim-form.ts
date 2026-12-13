/**
 * 认领申请表单：字段与校验口径（详情页申请、我的认领补充共用）
 *
 * 与 item-form.ts 同一思路：页面只管渲染，规则集中在这里；
 * 服务端（mock 与真实后端）按同一口径再校验一次，前端校验不算数。
 */
import type { Claim, CreateClaimPayload } from '@/api/types'
import { CLAIM_DESCRIPTION_MAX, CLAIM_LOST_PLACE_MAX } from '@/constants/config'
import { MESSAGES } from '@/constants/messages'

export interface ClaimFormValues {
  /** 遗失日期，YYYY-MM-DD */
  lostDate: string
  lostPlace: string
  description: string
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

export function emptyClaimForm(): ClaimFormValues {
  return { lostDate: '', lostPlace: '', description: '' }
}

/** 从已有申请回填（补充材料时用），旧数据缺字段按空串处理 */
export function claimToForm(claim: Claim): ClaimFormValues {
  return {
    lostDate: claim.lostDate ?? '',
    lostPlace: claim.lostPlace ?? '',
    description: claim.description ?? '',
  }
}

export function toClaimPayload(values: ClaimFormValues): CreateClaimPayload {
  return {
    lostDate: values.lostDate.trim(),
    lostPlace: values.lostPlace.trim(),
    description: values.description.trim(),
  }
}

/** 今天（YYYY-MM-DD），用于限制日期选择上限 */
export function todayString(): string {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** 返回具体原因，空串表示通过；顺序与页面字段顺序一致 */
export function validateClaimForm(values: ClaimFormValues): string {
  const lostDate = values.lostDate.trim()
  const lostPlace = values.lostPlace.trim()
  const description = values.description.trim()

  if (!lostDate) return MESSAGES.CLAIM_LOST_DATE_REQUIRED
  if (!DATE_PATTERN.test(lostDate) || lostDate > todayString()) {
    return MESSAGES.CLAIM_LOST_DATE_INVALID
  }
  if (!lostPlace) return MESSAGES.CLAIM_LOST_PLACE_REQUIRED
  // 按码点计长度，和注册昵称一致，避免中文被算成两个字符
  if ([...lostPlace].length > CLAIM_LOST_PLACE_MAX) return MESSAGES.CLAIM_LOST_PLACE_TOO_LONG
  if (!description) return MESSAGES.CLAIM_DESCRIPTION_REQUIRED
  if ([...description].length > CLAIM_DESCRIPTION_MAX) return MESSAGES.CLAIM_DESCRIPTION_TOO_LONG

  return ''
}
