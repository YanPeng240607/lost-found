/**
 * 发布/编辑表单的字段口径（需求 §5.1.3、W01、二期 §3.1.2）
 *
 * 页面不写校验规则、不拼提示语，全部收到这里，避免 `/publish` 与 `/items/:id/edit` 两套口径。
 * 字段长度上限来自 constants/config.ts（06 §3 暂定值）。
 *
 * 地点口径（二期 LF-073）：表单分「楼栋编码 locationCode」与「详细位置补充 pickupPlace」。
 * 落库文本由楼栋名 + 详细位置拼接；没有楼栋编码的旧数据才按文本反查。
 */
import type { CreateItemPayload, ItemFormFields } from '@/api/types'
import {
  ITEM_DESCRIPTION_MAX,
  ITEM_HIDDEN_FEATURE_MAX,
  ITEM_PLACE_MAX,
  ITEM_TITLE_MAX,
} from '@/constants/config'
import { getLocationByCode, OTHER_LOCATION_CODE, resolveLocationCode } from '@/constants/locations'
import { MESSAGES } from '@/constants/messages'
import { getTodayDate } from '@/utils/time'

const EMPTY_FIELDS: ItemFormFields = {
  title: '',
  category: '',
  pickupPlace: '',
  locationCode: '',
  pickupDate: '',
  description: '',
  hiddenFeature: '',
}

export function createEmptyItemFields(): ItemFormFields {
  return { ...EMPTY_FIELDS }
}

/** 各字段的字符上限，供输入框 maxlength 与计数共用，避免页面写死数字 */
export const ITEM_FIELD_LIMITS = {
  title: ITEM_TITLE_MAX,
  pickupPlace: ITEM_PLACE_MAX,
  description: ITEM_DESCRIPTION_MAX,
  hiddenFeature: ITEM_HIDDEN_FEATURE_MAX,
} as const

/**
 * 编辑回显以已保存的楼栋为准，同时保留一期的自由文本地点。
 */
export function splitPickupPlace(
  placeText: string,
  savedCode?: string | null,
): { locationCode: string; detailText: string } {
  const raw = placeText.trim()
  const location = getLocationByCode(savedCode) ?? getLocationByCode(resolveLocationCode(raw))
  if (!location || location.code === OTHER_LOCATION_CODE) {
    return { locationCode: raw || location ? OTHER_LOCATION_CODE : '', detailText: raw }
  }
  const detailText = raw.startsWith(location.name) ? raw.slice(location.name.length).trim() : raw
  return { locationCode: location.code, detailText }
}

/** 拼接落库地点文本：楼栋名在前，详细位置补充在后；选「其他」时只存详细位置 */
export function buildPickupPlace(locationCode: string, detailText: string): string {
  const detail = detailText.trim()
  if (locationCode === OTHER_LOCATION_CODE) return detail
  const name = getLocationByCode(locationCode)?.name ?? ''
  return detail ? `${name} ${detail}`.trim() : name
}

/**
 * 返回第一条校验失败的提示语，全部通过返回 null。
 * 提示语取自 messages.ts，页面不自己造句。
 */
export function validateItemFields(
  fields: ItemFormFields,
  pickupPlace = buildPickupPlace(fields.locationCode, fields.pickupPlace),
): string | null {
  if (!fields.category.trim()) return MESSAGES.PUBLISH_CATEGORY_REQUIRED
  if (!fields.title.trim()) return MESSAGES.PUBLISH_TITLE_REQUIRED
  // 楼栋必选；详细位置补充可选，选了楼栋但不填细节时楼栋名已足够定位
  if (!fields.locationCode || !pickupPlace) return MESSAGES.PUBLISH_PLACE_REQUIRED
  if (pickupPlace.length > ITEM_PLACE_MAX) return MESSAGES.PUBLISH_PLACE_TOO_LONG
  if (!fields.pickupDate.trim()) return MESSAGES.PUBLISH_DATE_REQUIRED
  // 填的是拾得日期，不可能晚于今天；后端同样会校验，前端先拦一次省一次往返
  if (fields.pickupDate > getTodayDate()) return MESSAGES.PUBLISH_DATE_INVALID
  if (!fields.description.trim()) return MESSAGES.PUBLISH_DESC_REQUIRED
  if (!fields.hiddenFeature.trim()) return MESSAGES.PUBLISH_HIDDEN_REQUIRED
  return null
}

/** 组装提交体：图片走「先建单后上传再回填」，建单时不带 images */
export function toCreatePayload(
  fields: ItemFormFields,
  photoMaskConfirmed: boolean,
): CreateItemPayload {
  return {
    title: fields.title.trim(),
    category: fields.category,
    pickupPlace: buildPickupPlace(fields.locationCode, fields.pickupPlace),
    locationCode: fields.locationCode || undefined,
    pickupDate: fields.pickupDate,
    description: fields.description.trim(),
    hiddenFeature: fields.hiddenFeature.trim(),
    photoMaskConfirmed,
  }
}
